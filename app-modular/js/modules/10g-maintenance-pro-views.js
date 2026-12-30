/* ============================================================
   microERP — Maintenance Pro Dedicated Views (Phase 1, 2 & 3)
   File: app-modular/js/modules/10g-maintenance-pro-views.js
   Provides:
   1. renderMyBenchView(main)             — Technician My Bench Screen
   2. renderMaintenanceAnalyticsPro(main) — CMMS Analytics & True Profitability (Fixes Bug #1)
   3. renderWorkshopEquipmentCmms(main)   — Workshop Tools/Equipment CMMS (COA 1201/5206)
   4. renderSmartReorderView(main)        — Smart Min/Max Reordering (Odoo 20 Forecasted)
   5. renderRmaAndPartRequestsView(main)  — Defective DOA/RMA Box & Technician Part Requests
   ============================================================ */

(function initMaintenanceProViews() {
  'use strict';

  function _todayIso() {
    return (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10);
  }

  function _addDaysIso(baseIso, days) {
    const dt = new Date((baseIso || _todayIso()) + 'T12:00:00');
    if (isNaN(dt.getTime())) return _todayIso();
    dt.setDate(dt.getDate() + Number(days || 0));
    return dt.toISOString().slice(0, 10);
  }

  /* ============================================================
     1. MY BENCH — Technician Daily Workstation View
     ============================================================ */
  function renderMyBenchView(main) {
    main = main || document.getElementById('main');
    if (!main) return;

    const user = state.user || {};
    const isAdmin = user.role === 'admin' || !!user.superuser || !!user.Superuser;
    const isTechRole = String(user.role || '').toLowerCase() === 'technician';
    const techs = Array.isArray(state.technicians) ? state.technicians : [];

    if (!state._benchSelectedTech) {
      const matchedSelf = techs.find(t => String(t).trim().toLowerCase() === String(user.name || '').trim().toLowerCase());
      state._benchSelectedTech = matchedSelf || (isAdmin ? '__ALL__' : (user.name || '__ALL__'));
    }
    const selTech = state._benchSelectedTech;
    const activeTimer = (typeof getActiveBenchTimer === 'function') ? getActiveBenchTimer() : null;

    const activeStatuses = ['قيد الفحص', 'بانتظار موافقة العميل', 'بانتظار قطعة غيار', 'الصيانة', 'لدى ورشة خارجية'];
    let benchList = (state.receipts || [])
      .map(raw => (typeof normalizeReceipt === 'function') ? (normalizeReceipt(raw) || raw) : raw)
      .filter(r => r && activeStatuses.includes(r.status));

    if (selTech && selTech !== '__ALL__') {
      benchList = benchList.filter(r => String(r.technician || '').trim() === selTech);
    }

    // Priority ranking: VIP > Urgent > Warranty Return > Delayed 48h+ > Normal
    const scorePriority = (r) => {
      let sc = 0;
      if (r.priority === 'vip') sc += 100;
      else if (r.priority === 'urgent') sc += 60;
      if (r.isUnderWarranty || r.previousReceiptId) sc += 40;
      const ageHrs = r.receivedAt ? (Date.now() - new Date(r.receivedAt).getTime()) / 3600000 : 0;
      if (ageHrs >= 48) sc += 30;
      if (r.status === 'الصيانة') sc += 10;
      return sc;
    };
    benchList.sort((a, b) => scorePriority(b) - scorePriority(a));

    const totalHoursEst = benchList.reduce((s, r) => s + (Number(r.estimatedHours) || 2), 0);
    const blockedCount = benchList.filter(r => r.kanbanState === 'blocked' || r.status === 'بانتظار قطعة غيار').length;

    main.innerHTML = `
      <div class="top-header" style="flex-wrap:wrap;gap:10px;">
        <div>
          <h2 class="page-title" style="display:flex;align-items:center;gap:8px;">
            ${getSvgIcon('tool', 22)} طاولة الفني (My Bench)
          </h2>
          <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">
            طابور العمل اليومي مرتّب تلقائياً بالأولوية: VIP ← مستعجل ← راجع ضمان ← متأخر +48 ساعة
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <select id="benchTechFilterSel" style="width:auto;font-weight:700;padding:6px 10px;">
            ${isAdmin ? `<option value="__ALL__" ${selTech === '__ALL__' ? 'selected' : ''}>كل الفنيين بالورشة</option>` : ''}
            ${techs.map(t => `<option value="${escapeHtml(t)}" ${selTech === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="benchNewReceiptBtn">${getSvgIcon('plus', 14)} استلام جهاز جديد</button>
        </div>
      </div>

      <div class="stat-grid" style="margin-bottom:14px;">
        <div class="stat-card blue"><div class="num mono">${benchList.length}</div><div class="lbl">أجهزة نشطة على الطاولة</div></div>
        <div class="stat-card purple"><div class="num mono">${totalHoursEst} ساعة</div><div class="lbl">إجمالي ساعات العمل التقديرية</div></div>
        <div class="stat-card amber"><div class="num mono">${blockedCount}</div><div class="lbl">بانتظار قطع أو متوقفة</div></div>
        <div class="stat-card green"><div class="num mono">${activeTimer ? '#' + escapeHtml(activeTimer.receiptNumber) : 'متوقف'}</div><div class="lbl">المؤقت النشط الآن</div></div>
      </div>

      ${benchList.length === 0 ? `
        <div class="card empty" style="padding:40px;text-align:center;">
          🎉 لا توجد أجهزة نشطة معلّقة على طاولة العمل حالياً!
        </div>
      ` : `
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(330px, 1fr));gap:12px;">
          ${benchList.map(r => {
            const rId = escapeHtml(String(r.id || r.receiptNumber));
            const rNum = escapeHtml(String(r.receiptNumber || r.id));
            const st = (typeof STATUSES !== 'undefined' ? STATUSES.find(s => s.v === r.status) : null) || { cls: 'st-check' };
            const devTitle = r.device ? `${r.device.category || ''} ${r.device.brand === 'أخرى' ? r.device.brandOther : (r.device.brand || '')} ${r.device.model || ''}`.trim() : 'جهاز';
            const faultsStr = (Array.isArray(r.faults) ? r.faults.join('، ') : String(r.faults || '-')) || '-';
            const isTimerHere = Boolean(activeTimer && String(activeTimer.receiptId) === String(r.id || r.receiptNumber));
            const minsLogged = (Array.isArray(r.workSessions) ? r.workSessions : []).reduce((s, w) => s + (Number(w.minutes) || 0), 0);
            const ageHrs = r.receivedAt ? Math.round((Date.now() - new Date(r.receivedAt).getTime()) / 3600000) : 0;
            const totalDue = (typeof getReceiptTotalDue === 'function') ? getReceiptTotalDue(r) : (Number(r.cost || 0) + Number(r.partsCost || 0));

            return `
              <div class="card" style="padding:14px;border-right:4px solid ${r.priority === 'vip' ? '#f59e0b' : (r.priority === 'urgent' ? '#ef4444' : (isTimerHere ? '#059669' : 'var(--primary)'))};display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                  <div>
                    <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                      <b class="mono" style="font-size:14px;color:var(--primary);">#${rNum}</b>
                      ${r.priority === 'vip' ? '<span class="badge" style="background:#fef3c7;color:#92400e;font-size:10px;font-weight:800;">VIP ⭐</span>' : ''}
                      ${r.priority === 'urgent' ? '<span class="badge" style="background:#fee2e2;color:#b91c1c;font-size:10px;font-weight:800;">مستعجل ⚡</span>' : ''}
                      ${r.isUnderWarranty ? '<span class="badge" style="background:#ecfeff;color:#0e7490;font-size:10px;font-weight:800;">🛡 ضمان</span>' : ''}
                      ${r.binLocation ? `<span class="badge mono" style="background:var(--paper2);border:1px solid var(--line);font-size:10px;">رف: ${escapeHtml(r.binLocation)}</span>` : ''}
                    </div>
                    <div style="font-size:13px;font-weight:800;color:var(--ink);margin-top:3px;">${escapeHtml(devTitle)}</div>
                  </div>
                  <span class="status-badge ${st.cls}" style="font-size:10.5px;">${escapeHtml(r.status)}</span>
                </div>

                <div style="font-size:11.5px;color:var(--ink-secondary);background:var(--paper2);padding:7px 9px;border-radius:6px;border:1px solid var(--line);">
                  <b>العطل:</b> ${escapeHtml(faultsStr)}
                  ${r.faultNotes ? `<div style="margin-top:2px;font-size:11px;">${escapeHtml(r.faultNotes.slice(0, 110))}</div>` : ''}
                </div>

                <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--ink-secondary);flex-wrap:wrap;gap:6px;">
                  <span>👤 ${escapeHtml(r.technician || 'غير مسند')} • ⏱ ${minsLogged} د / ${Number(r.estimatedHours || 2)}س</span>
                  <span class="mono" style="color:${ageHrs >= 48 ? 'var(--red)' : 'var(--ink-secondary)'};font-weight:700;">منذ ${ageHrs} س</span>
                  ${!isTechRole ? `<b class="mono" style="color:var(--green);">${totalDue.toLocaleString()} ج.م</b>` : ''}
                </div>

                <div style="display:flex;gap:5px;flex-wrap:wrap;padding-top:6px;border-top:1px dashed var(--line);">
                  <button type="button" class="btn btn-xs ${isTimerHere ? 'btn-red' : 'btn-green'} bench-timer-btn" data-rid="${rId}" style="font-weight:800;">
                    ${isTimerHere ? '⏸ إيقاف المؤقت' : '▶ ابدأ العمل'}
                  </button>
                  <button type="button" class="btn btn-xs btn-primary bench-open-btn" data-rid="${rId}">بطاقة + Bench Log</button>
                  <button type="button" class="btn btn-xs btn-ghost bench-qc-btn" data-rid="${rId}" style="border:1px solid #86efac;color:#047857;font-weight:700;">✓ إنهاء (QC)</button>
                  <button type="button" class="btn btn-xs btn-ghost bench-handoff-btn" data-rid="${rId}" style="border:1px solid var(--line);" title="تحويل لفني آخر">تحويل</button>
                  <button type="button" class="btn btn-xs btn-ghost bench-wo-btn" data-rid="${rId}" style="border:1px solid var(--line);" title="طباعة أمر شغل فني">أمر شغل</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;

    const techSel = main.querySelector('#benchTechFilterSel');
    if (techSel) techSel.onchange = () => { state._benchSelectedTech = techSel.value; renderMyBenchView(main); };
    const newBtn = main.querySelector('#benchNewReceiptBtn');
    if (newBtn) newBtn.onclick = () => { state.tab = 'new'; if (typeof startNewDraft === 'function') startNewDraft(); };

    main.querySelectorAll('.bench-timer-btn').forEach(btn => {
      btn.onclick = () => {
        const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(btn.dataset.rid) : null;
        if (rec && typeof toggleBenchTimer === 'function') toggleBenchTimer(rec, () => renderMyBenchView(main));
      };
    });
    main.querySelectorAll('.bench-open-btn').forEach(btn => {
      btn.onclick = () => {
        const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(btn.dataset.rid) : null;
        if (rec && typeof openReceiptDetail === 'function') openReceiptDetail(rec);
      };
    });
    main.querySelectorAll('.bench-handoff-btn').forEach(btn => {
      btn.onclick = () => {
        const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(btn.dataset.rid) : null;
        if (rec && typeof openTechHandoffModal === 'function') openTechHandoffModal(rec, () => renderMyBenchView(main));
      };
    });
    main.querySelectorAll('.bench-wo-btn').forEach(btn => {
      btn.onclick = () => {
        const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(btn.dataset.rid) : null;
        if (rec && typeof openReceiptPrint === 'function') openReceiptPrint(rec, 'workorder');
      };
    });
    main.querySelectorAll('.bench-qc-btn').forEach(btn => {
      btn.onclick = () => {
        const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(btn.dataset.rid) : null;
        if (!rec) return;
        const finishIt = async () => {
          rec.status = 'مكتمل';
          if (!rec.completedAt) rec.completedAt = new Date().toISOString();
          if (typeof recordReceiptStageTransition === 'function') recordReceiptStageTransition(rec, 'مكتمل', user.name || 'نظام');
          await saveReceiptRemote(rec);
          showToast(`تم إنهاء #${rec.receiptNumber} وتحويله إلى «مكتمل»`, 'success');
          renderMyBenchView(main);
        };
        if (typeof openPostRepairQcModal === 'function') openPostRepairQcModal(rec, finishIt);
        else finishIt();
      };
    });
  }

  /* ============================================================
     2. CMMS ANALYTICS & TRUE PROFITABILITY DASHBOARD (Fixes Bug #1)
     ============================================================ */
  function renderMaintenanceAnalyticsPro(main) {
    main = main || document.getElementById('main');
    if (!main) return;

    if (!state._analyticsRange) state._analyticsRange = 'all';
    const range = state._analyticsRange;

    const allReceipts = (state.receipts || []).map(x => (typeof normalizeReceipt === 'function') ? (normalizeReceipt(x) || x) : x).filter(Boolean);
    const nowMs = Date.now();
    const cutoffDays = range === '7d' ? 7 : (range === '30d' ? 30 : (range === '90d' ? 90 : 0));
    const filtered = cutoffDays > 0
      ? allReceipts.filter(r => {
        const t = new Date(r.receivedAt || r.date || '').getTime();
        return !isNaN(t) && (nowMs - t) <= cutoffDays * 86400000;
      })
      : allReceipts;

    const m = (typeof computeMaintenanceCmmsMetrics === 'function')
      ? computeMaintenanceCmmsMetrics(filtered)
      : {
        totalReceipts: filtered.length,
        completedCount: 0,
        completionRatePct: 0,
        laborRevenue: 0,
        partsRevenue: 0,
        partsBuyCost: 0,
        partsMargin: 0,
        outsourceCost: 0,
        warrantyAbsorbedCost: 0,
        grossRevenue: 0,
        trueNetProfit: 0,
        avgMttrHours: 0,
        avgTatHours: 0,
        ftfrPct: 100,
        comebackRatePct: 0,
        quoteApprovalPct: 0,
        csatAvg: 0,
        csatCount: 0,
        stageBottlenecks: [],
        techStats: {}
      };

    const catCounts = {};
    filtered.forEach(x => {
      const c = (x.device && x.device.category) || 'أخرى';
      catCounts[c] = (catCounts[c] || 0) + 1;
    });

    const maxBottleneckHrs = Math.max(1, ...(m.stageBottlenecks || []).map(b => b.avgHours || 0));

    main.innerHTML = `
      <div class="top-header" style="flex-wrap:wrap;gap:10px;">
        <div>
          <h2 class="page-title" style="display:flex;align-items:center;gap:8px;">
            ${getSvgIcon('trendUp', 22)} تقارير وتحليلات الصيانة والربحية الحقيقية (Odoo 20 CMMS)
          </h2>
          <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">
            صافي الربح الحقيقي (أجور + هامش قطع − ورش خارجية − تكلفة الضمان 5103) + مؤشرات MTTR و FTFR واختناقات المراحل
          </div>
        </div>
        <div class="view-mode-toggle">
          ${[['7d', 'آخر 7 أيام'], ['30d', 'آخر 30 يوم'], ['90d', 'آخر 90 يوم'], ['all', 'الكل']].map(([k, lbl]) => `
            <button type="button" class="view-mode-btn ${range === k ? 'active' : ''}" data-an-range="${k}">${lbl}</button>
          `).join('')}
        </div>
      </div>

      <!-- True Financial KPIs (Bug #1 Permanently Fixed) -->
      <div class="stat-grid" style="margin-bottom:12px;">
        <div class="stat-card green">
          <div class="num mono">${m.trueNetProfit.toLocaleString()} ج.م</div>
          <div class="lbl">صافي الربح الحقيقي للصيانة</div>
        </div>
        <div class="stat-card blue">
          <div class="num mono">${m.grossRevenue.toLocaleString()} ج.م</div>
          <div class="lbl">إجمالي الإيراد (أجور ${m.laborRevenue.toLocaleString()} + قطع ${m.partsRevenue.toLocaleString()})</div>
        </div>
        <div class="stat-card purple">
          <div class="num mono">${m.partsMargin.toLocaleString()} ج.م</div>
          <div class="lbl">هامش ربح القطع (شراء: ${m.partsBuyCost.toLocaleString()} ج.م)</div>
        </div>
        <div class="stat-card amber">
          <div class="num mono">${(m.warrantyAbsorbedCost + m.outsourceCost).toLocaleString()} ج.م</div>
          <div class="lbl">تكلفة ضمان 5103 (${m.warrantyAbsorbedCost.toLocaleString()}) + خارجي (${m.outsourceCost.toLocaleString()})</div>
        </div>
      </div>

      <!-- CMMS Operational KPIs -->
      <div class="stat-grid" style="margin-bottom:14px;">
        <div class="stat-card green">
          <div class="num mono">${m.ftfrPct}%</div>
          <div class="lbl">نسبة النجاح من أول مرة (FTFR) • عودة: ${m.comebackRatePct}%</div>
        </div>
        <div class="stat-card blue">
          <div class="num mono">${m.avgMttrHours} س / ${m.avgTatHours} س</div>
          <div class="lbl">متوسط زمن الإصلاح (MTTR) / دورة التسليم (TAT)</div>
        </div>
        <div class="stat-card purple">
          <div class="num mono">${m.completionRatePct}%</div>
          <div class="lbl">نسبة الإنجاز (${m.completedCount} / ${m.totalReceipts}) • موافقة المقايسة: ${m.quoteApprovalPct}%</div>
        </div>
        <div class="stat-card amber">
          <div class="num mono">${m.csatCount > 0 ? m.csatAvg + ' / 5 ⭐' : '—'}</div>
          <div class="lbl">رضا العملاء CSAT (${m.csatCount} تقييم)</div>
        </div>
      </div>

      <div class="grid2" style="margin-bottom:14px;">
        <!-- Stage Bottlenecks Chart -->
        <div class="card">
          <h3 style="margin:0 0 10px 0;font-size:14px;">⏱ تحليل اختناقات المراحل (متوسط الساعات بكل مرحلة)</h3>
          ${(m.stageBottlenecks || []).length === 0 ? `
            <div style="font-size:12px;color:var(--ink-secondary);padding:18px 0;text-align:center;">سيتم حساب أزمنة الاختناق تلقائياً مع حركة انتقال الإيصالات بين المراحل.</div>
          ` : m.stageBottlenecks.map(b => {
            const pct = Math.min(100, Math.round((b.avgHours / maxBottleneckHrs) * 100));
            return `
              <div style="margin-bottom:10px;">
                <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:3px;">
                  <span>${escapeHtml(b.stage)}</span>
                  <span class="mono" style="color:${b.avgHours >= 24 ? 'var(--red)' : 'var(--primary)'};">${b.avgHours} ساعة (${b.samples} حركة)</span>
                </div>
                <div style="background:var(--paper3);border-radius:4px;height:8px;overflow:hidden;">
                  <div style="background:${b.avgHours >= 24 ? '#dc2626' : '#714B67'};width:${pct}%;height:100%;border-radius:4px;"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- Device Categories -->
        <div class="card">
          <h3 style="margin:0 0 10px 0;font-size:14px;">📱 فئات الأجهزة الأكثر استلاماً</h3>
          ${Object.keys(catCounts).length === 0 ? '<div class="empty">لا توجد بيانات في الفترة المحددة.</div>' : Object.entries(catCounts).sort((a, b) => b[1] - a[1]).map(([cat, count]) => {
            const pct = filtered.length ? Math.round((count / filtered.length) * 100) : 0;
            return `
              <div style="margin-bottom:10px;">
                <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:3px;">
                  <span>${escapeHtml(cat)}</span><span class="mono">${count} جهاز (${pct}%)</span>
                </div>
                <div style="background:var(--paper3);border-radius:4px;height:8px;overflow:hidden;">
                  <div style="background:var(--primary);width:${pct}%;height:100%;border-radius:4px;"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Upgraded Technician Scorecard -->
      <div class="card">
        <h3 style="margin:0 0 10px 0;font-size:14px;">👨‍🔧 بطاقة أداء وجودة وربحية الفنيين</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>الفني</th>
                <th style="text-align:center;">المسند</th>
                <th style="text-align:center;">المكتمل</th>
                <th style="text-align:center;">نجاح أول مرة FTFR</th>
                <th style="text-align:center;">مرتجع فني</th>
                <th style="text-align:center;">متوسط MTTR</th>
                <th style="text-align:center;">صافي الربح المحقق</th>
              </tr>
            </thead>
            <tbody>
              ${Object.entries(m.techStats || {}).length === 0 ? '<tr><td colspan="7" class="empty">لا توجد بيانات فنيين بعد.</td></tr>' : Object.entries(m.techStats).map(([tech, st]) => {
                const techFtfr = st.done > 0 ? Math.max(0, Math.round(((st.done - st.comebacks) / st.done) * 100)) : 100;
                const avgM = st.mttrCount > 0 ? Math.round((st.mttrSum / st.mttrCount) * 10) / 10 : 0;
                return `
                  <tr>
                    <td><b>${escapeHtml(tech)}</b></td>
                    <td class="mono" style="text-align:center;">${st.total}</td>
                    <td class="mono font-bold" style="text-align:center;color:var(--green);">${st.done}</td>
                    <td class="mono font-bold" style="text-align:center;color:${techFtfr >= 90 ? '#047857' : (techFtfr >= 75 ? '#d97706' : '#dc2626')};">${techFtfr}%</td>
                    <td class="mono" style="text-align:center;color:${st.comebacks > 0 ? 'var(--red)' : 'var(--ink-secondary)'};">${st.comebacks}</td>
                    <td class="mono" style="text-align:center;">${avgM ? avgM + ' س' : '-'}</td>
                    <td class="mono font-bold" style="text-align:center;color:var(--primary);">${Math.round(st.netProfit || 0).toLocaleString()} ج.م</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    main.querySelectorAll('[data-an-range]').forEach(btn => {
      btn.onclick = () => { state._analyticsRange = btn.dataset.anRange; renderMaintenanceAnalyticsPro(main); };
    });
  }

  /* ============================================================
     3. WORKSHOP EQUIPMENT CMMS (Assets COA 1201 + PM Expenses 5206)
     ============================================================ */
  function renderWorkshopEquipmentCmms(main) {
    main = main || document.getElementById('main');
    if (!main) return;

    if (!Array.isArray(state.workshopEquipment)) state.workshopEquipment = getCache('workshop_equipment', []) || [];
    const list = state.workshopEquipment;
    const today = _todayIso();
    const soonIso = _addDaysIso(today, 7);

    const overdueCnt = list.filter(eq => eq.nextPmDate && eq.nextPmDate < today).length;
    const dueSoonCnt = list.filter(eq => eq.nextPmDate && eq.nextPmDate >= today && eq.nextPmDate <= soonIso).length;
    const totalVal = list.reduce((s, eq) => s + (Number(eq.purchaseCost) || 0), 0);

    main.innerHTML = `
      <div class="top-header" style="flex-wrap:wrap;gap:10px;">
        <div>
          <h2 class="page-title" style="display:flex;align-items:center;gap:8px;">
            ${getSvgIcon('settings', 22)} معدات الورشة والصيانة الوقائية (Equipment CMMS)
          </h2>
          <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">
            متابعة أجهزة الورشة (هوت إير، ميكروسكوب، باور سبلاي، ماكينات ليزر) — مربوطة محاسبياً بالأصول (1201) ومصروف الصيانة (5206)
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="addWorkshopEqBtn">${getSvgIcon('plus', 14)} إضافة معدة جديدة</button>
      </div>

      <div class="stat-grid" style="margin-bottom:14px;">
        <div class="stat-card blue"><div class="num mono">${list.length}</div><div class="lbl">إجمالي معدات الورشة</div></div>
        <div class="stat-card green"><div class="num mono">${totalVal.toLocaleString()} ج.م</div><div class="lbl">القيمة الدفترية (ح/ 1201)</div></div>
        <div class="stat-card amber"><div class="num mono">${dueSoonCnt}</div><div class="lbl">معايرة مستحقة خلال 7 أيام</div></div>
        <div class="stat-card red"><div class="num mono">${overdueCnt}</div><div class="lbl">صيانة وقائية متأخرة</div></div>
      </div>

      <div class="card">
        ${list.length === 0 ? `
          <div class="empty" style="padding:36px;">
            لا توجد معدات مسجلة بعد. اضغط <b>+ إضافة معدة جديدة</b> لتسجيل الهوت إير، الميكروسكوب، الباور سبلاي، أو طابعة الباركود وجدولة معايرتها الوقائية.
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>المعدة والموديل</th>
                  <th>السيريال</th>
                  <th>العهدة (الفني)</th>
                  <th style="text-align:center;">دورية الفحص</th>
                  <th style="text-align:center;">موعد الصيانة القادمة</th>
                  <th style="text-align:center;">الحالة</th>
                  <th style="text-align:center;">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                ${list.map(eq => {
                  const isOver = eq.nextPmDate && eq.nextPmDate < today;
                  const isSoon = eq.nextPmDate && eq.nextPmDate >= today && eq.nextPmDate <= soonIso;
                  const pmBadge = isOver
                    ? '<span class="badge" style="background:#fee2e2;color:#b91c1c;font-weight:800;">متأخرة 🔴</span>'
                    : (isSoon ? '<span class="badge" style="background:#fef3c7;color:#92400e;font-weight:800;">قريبة 🟡</span>' : '<span class="badge" style="background:#dcfce7;color:#166534;font-weight:800;">سليمة 🟢</span>');
                  return `
                    <tr>
                      <td>
                        <b>${escapeHtml(eq.name || '')}</b>
                        <div style="font-size:11px;color:var(--ink-secondary);">${escapeHtml(eq.category || 'أداة ورشة')} • قيمة: <span class="mono">${Number(eq.purchaseCost || 0).toLocaleString()} ج.م</span></div>
                      </td>
                      <td class="mono">${escapeHtml(eq.serial || '-')}</td>
                      <td>${escapeHtml(eq.custodian || 'عام للورشة')}</td>
                      <td class="mono" style="text-align:center;">كل ${Number(eq.pmIntervalDays || 90)} يوم</td>
                      <td class="mono" style="text-align:center;font-weight:800;color:${isOver ? 'var(--red)' : 'var(--ink)'};">${escapeHtml(eq.nextPmDate || '-')}</td>
                      <td style="text-align:center;">${pmBadge}</td>
                      <td style="text-align:center;">
                        <button type="button" class="btn btn-xs btn-green eq-log-pm-btn" data-eqid="${escapeHtml(eq.id)}">تسجيل صيانة/معايرة</button>
                        <button type="button" class="btn btn-xs btn-ghost eq-del-btn" data-eqid="${escapeHtml(eq.id)}" style="color:var(--red);">&times;</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    main.querySelector('#addWorkshopEqBtn').onclick = () => openEquipmentModal(null, () => renderWorkshopEquipmentCmms(main));
    main.querySelectorAll('.eq-log-pm-btn').forEach(btn => {
      btn.onclick = () => {
        const eq = list.find(x => x.id === btn.dataset.eqid);
        if (eq) openLogEquipmentPmModal(eq, () => renderWorkshopEquipmentCmms(main));
      };
    });
    main.querySelectorAll('.eq-del-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = list.findIndex(x => x.id === btn.dataset.eqid);
        if (idx > -1) {
          list.splice(idx, 1);
          setCache('workshop_equipment', list);
          showToast('تم حذف المعدة من السجل', 'info');
          renderWorkshopEquipmentCmms(main);
        }
      };
    });
  }

  function openEquipmentModal(existing, onSaved) {
    const prev = document.getElementById('eqFormModal');
    if (prev) prev.remove();
    const techs = Array.isArray(state.technicians) ? state.technicians : [];
    const overlay = document.createElement('div');
    overlay.id = 'eqFormModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '12600';
    overlay.innerHTML = `
      <div class="modal-content" style="max-width:500px;padding:20px;border-radius:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;font-weight:900;">إضافة معدة ورشة (CMMS — ح/ 1201)</h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closeEqM">&times;</button>
        </div>
        <div class="field"><label>اسم المعدة / الجهاز *</label><input type="text" id="eqName" placeholder="مثال: هوت إير Quick 861DW / ميكروسكوب Mechanic"></div>
        <div class="grid2" style="gap:8px;">
          <div class="field">
            <label>التصنيف</label>
            <select id="eqCat">
              <option value="لحام وهوت إير">لحام وهوت إير</option>
              <option value="قياس وباور سبلاي">قياس وباور سبلاي</option>
              <option value="ميكروسكوب وبصريات">ميكروسكوب وبصريات</option>
              <option value="ماكينة ليزر / باغة">ماكينة ليزر / باغة</option>
              <option value="طابعة وباركود">طابعة وباركود</option>
            </select>
          </div>
          <div class="field"><label>السيريال</label><input type="text" id="eqSerial" class="mono" placeholder="اختياري"></div>
        </div>
        <div class="grid3" style="gap:8px;">
          <div class="field">
            <label>العهدة (الفني)</label>
            <select id="eqCustodian">
              <option value="عام للورشة">عام للورشة</option>
              ${techs.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>القيمة الشرائية (ج.م)</label><input type="number" id="eqCost" min="0" value="0" class="mono"></div>
          <div class="field"><label>دورية المعايرة (يوم)</label><input type="number" id="eqInterval" min="7" value="90" class="mono"></div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;border-top:1px solid var(--line);padding-top:10px;">
          <button type="button" class="btn btn-ghost btn-sm" id="cancelEqM">إلغاء</button>
          <button type="button" class="btn btn-primary btn-sm" id="saveEqM" style="font-weight:800;">حفظ المعدة</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#closeEqM').onclick = () => overlay.remove();
    overlay.querySelector('#cancelEqM').onclick = () => overlay.remove();
    overlay.querySelector('#saveEqM').onclick = () => {
      const name = overlay.querySelector('#eqName').value.trim();
      if (!name) { showToast('أدخل اسم المعدة', 'warning'); return; }
      const interval = Math.max(7, Number(overlay.querySelector('#eqInterval').value) || 90);
      const eq = {
        id: 'eq_' + Date.now(),
        name,
        category: overlay.querySelector('#eqCat').value,
        serial: overlay.querySelector('#eqSerial').value.trim(),
        custodian: overlay.querySelector('#eqCustodian').value,
        purchaseCost: Math.max(0, Number(overlay.querySelector('#eqCost').value) || 0),
        pmIntervalDays: interval,
        lastPmDate: _todayIso(),
        nextPmDate: _addDaysIso(_todayIso(), interval),
        logs: []
      };
      if (!Array.isArray(state.workshopEquipment)) state.workshopEquipment = [];
      state.workshopEquipment.unshift(eq);
      setCache('workshop_equipment', state.workshopEquipment);
      overlay.remove();
      showToast(`تم تسجيل المعدة (${name}) بنجاح`, 'success');
      if (typeof onSaved === 'function') onSaved();
    };
  }

  function openLogEquipmentPmModal(eq, onSaved) {
    const prev = document.getElementById('eqPmModal');
    if (prev) prev.remove();
    const overlay = document.createElement('div');
    overlay.id = 'eqPmModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '12650';
    overlay.innerHTML = `
      <div class="modal-content" style="max-width:460px;padding:20px;border-radius:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;font-weight:900;">تسجيل صيانة / معايرة: ${escapeHtml(eq.name)}</h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closePmM">&times;</button>
        </div>
        <div class="grid2" style="gap:8px;">
          <div class="field">
            <label>النوع</label>
            <select id="pmKind"><option value="preventive">صيانة وقائية / معايرة</option><option value="corrective">إصلاح عطل طارئ</option></select>
          </div>
          <div class="field"><label>التكلفة (ح/ 5206)</label><input type="number" id="pmCost" min="0" value="0" class="mono"></div>
        </div>
        <div class="field"><label>تفاصيل الإجراء</label><input type="text" id="pmNote" placeholder="مثال: تنظيف فلاتر + معايرة حرارة الهوت إير"></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;border-top:1px solid var(--line);padding-top:10px;">
          <button type="button" class="btn btn-ghost btn-sm" id="cancelPmM">إلغاء</button>
          <button type="button" class="btn btn-green btn-sm" id="savePmM" style="font-weight:800;">اعتماد وتحديث الموعد القادم</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#closePmM').onclick = () => overlay.remove();
    overlay.querySelector('#cancelPmM').onclick = () => overlay.remove();
    overlay.querySelector('#savePmM').onclick = async () => {
      const cost = Math.max(0, Number(overlay.querySelector('#pmCost').value) || 0);
      const note = overlay.querySelector('#pmNote').value.trim() || 'معايرة دورية';
      const kind = overlay.querySelector('#pmKind').value;
      const today = _todayIso();
      if (!Array.isArray(eq.logs)) eq.logs = [];
      eq.logs.unshift({ date: today, kind, cost, note, by: (state.user && state.user.name) || 'نظام' });
      eq.lastPmDate = today;
      eq.nextPmDate = _addDaysIso(today, Number(eq.pmIntervalDays || 90));
      setCache('workshop_equipment', state.workshopEquipment);

      if (cost > 0 && typeof saveExpenseRemote === 'function') {
        try {
          await saveExpenseRemote({
            ID: 'exp_cmms_' + Date.now(),
            Date: today,
            Title: `صيانة معدة ورشة: ${eq.name}`,
            Amount: cost,
            Category: 'صيانة وأدوات الورشة',
            Type: 'out',
            AccountCode: '5206',
            PaymentMethod: 'نقدي (الخزينة الرئيسية)',
            Notes: note
          });
        } catch (e) { console.warn('CMMS expense save warning:', e); }
      }
      overlay.remove();
      showToast(`تم تسجيل الصيانة وتحديث الموعد القادم إلى ${eq.nextPmDate}`, 'success');
      if (typeof onSaved === 'function') onSaved();
    };
  }

  /* ============================================================
     4. SMART MIN/MAX REORDERING VIEW (Odoo 20 Forecasted Stock)
     ============================================================ */
  function renderSmartReorderView(main) {
    main = main || document.getElementById('main');
    if (!main) return;

    const suggestions = (typeof computeSmartReorderSuggestions === 'function')
      ? computeSmartReorderSuggestions(state, { windowDays: 30, leadTimeDays: 5, onlyNeedsReorder: true })
      : [];
    const totalEstCost = suggestions.reduce((s, x) => s + (Number(x.estimatedCost) || 0), 0);

    main.innerHTML = `
      <div class="top-header" style="flex-wrap:wrap;gap:10px;">
        <div>
          <h2 class="page-title" style="display:flex;align-items:center;gap:8px;">
            ${getSvgIcon('trendUp', 22)} إعادة الطلب الذكي لقطع الغيار (Odoo 20 Smart Min/Max)
          </h2>
          <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">
            يحسب الرصيد المتوقع (المتوفر − المحجوز بالورشة) ومعدل السحب اليومي لاقتراح كمية الطلب المثالية لكل قطعة
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="applySmartMinBtn" ${suggestions.length === 0 ? 'disabled' : ''}>اعتماد حدود Min المقترحة للكل</button>
          <button type="button" class="btn btn-whatsapp btn-sm" id="sendSmartReorderWaBtn" ${suggestions.length === 0 ? 'disabled' : ''}>${WA_ICON} إرسال قائمة النواقص واتساب</button>
        </div>
      </div>

      <div class="stat-grid" style="margin-bottom:14px;">
        <div class="stat-card red"><div class="num mono">${suggestions.length}</div><div class="lbl">أصناف وصلت لنقطة إعادة الطلب</div></div>
        <div class="stat-card amber"><div class="num mono">${suggestions.reduce((s, x) => s + x.orderQty, 0)}</div><div class="lbl">إجمالي الكميات المقترح شراؤها</div></div>
        <div class="stat-card blue"><div class="num mono">${totalEstCost.toLocaleString()} ج.م</div><div class="lbl">الميزانية التقديرية للتوريد</div></div>
      </div>

      <div class="card">
        ${suggestions.length === 0 ? `
          <div class="empty" style="padding:36px;">✅ جميع أصناف وقطع الغيار أعلى من حد الأمان المتوقع حالياً!</div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>الصنف</th>
                  <th style="text-align:center;">المتوفر</th>
                  <th style="text-align:center;">محجوز</th>
                  <th style="text-align:center;">المتوقع (Forecast)</th>
                  <th style="text-align:center;">الحد الحالي / المقترح</th>
                  <th style="text-align:center;">معدل السحب/يوم</th>
                  <th style="text-align:center;">الكمية المطلوبة</th>
                  <th>المورد المفضل</th>
                </tr>
              </thead>
              <tbody>
                ${suggestions.map(s => `
                  <tr>
                    <td><b>${escapeHtml(s.name)}</b><div style="font-size:10.5px;color:var(--ink-secondary);">${escapeHtml(s.category)}</div></td>
                    <td class="mono" style="text-align:center;">${s.onHand}</td>
                    <td class="mono" style="text-align:center;color:var(--amber-text);">${s.reserved}</td>
                    <td class="mono font-bold" style="text-align:center;color:${s.forecasted <= 0 ? 'var(--red)' : 'var(--ink)'};">${s.forecasted}</td>
                    <td class="mono" style="text-align:center;">${s.currentMin} → <b style="color:var(--primary);">${s.suggestedMin}</b> (Max: ${s.suggestedMax})</td>
                    <td class="mono" style="text-align:center;">${s.dailyBurn}</td>
                    <td class="mono font-bold" style="text-align:center;color:#047857;">+${s.orderQty} <small>(${s.estimatedCost.toLocaleString()} ج.م)</small></td>
                    <td>${escapeHtml(s.preferredSupplier || 'غير محدد')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    const applyBtn = main.querySelector('#applySmartMinBtn');
    if (applyBtn) {
      applyBtn.onclick = async () => {
        let updated = 0;
        for (const s of suggestions) {
          const it = (state.inventory || []).find(x => String(x.ID) === String(s.itemId));
          if (it) {
            it.MinStock = s.suggestedMin;
            if (typeof saveInventoryItemRemote === 'function') {
              try { await saveInventoryItemRemote(it); } catch (e) { /* queued */ }
            }
            updated++;
          }
        }
        setCache('inventory', state.inventory);
        showToast(`تم تحديث حدود الأمان (MinStock) لعدد ${updated} صنف بنجاح`, 'success');
        renderSmartReorderView(main);
      };
    }

    const waBtn = main.querySelector('#sendSmartReorderWaBtn');
    if (waBtn) {
      waBtn.onclick = () => {
        const lines = suggestions.slice(0, 25).map((s, i) => `${i + 1}. ${s.name} — كمية مقترحة: *${s.orderQty}* (المتوفر: ${s.onHand})`).join('\n');
        const txt = `*طلب توريد نواقص قطع الغيار (${_todayIso()}):*\n${lines}\n\nإجمالي تقديري: ${totalEstCost.toLocaleString()} ج.م`;
        const phone = (state.settings && state.settings.shopPhone) || '';
        if (typeof openWhatsappChat === 'function' && phone) {
          openWhatsappChat(phone, txt, { receiptId: 'reorder:' + Date.now(), key: 'reorder', label: 'قائمة نواقص المخزن' });
        } else if (navigator.clipboard) {
          navigator.clipboard.writeText(txt).then(() => showToast('تم نسخ قائمة النواقص للحافظة لإرسالها للمورد', 'success'));
        }
      };
    }
  }

  /* ============================================================
     5. DEFECTIVE DOA/RMA BOX & TECHNICIAN PART REQUESTS
     ============================================================ */
  function renderRmaAndPartRequestsView(main) {
    main = main || document.getElementById('main');
    if (!main) return;

    if (!Array.isArray(state.rmaParts)) state.rmaParts = getCache('rma_parts', []) || [];
    if (!Array.isArray(state.partRequests)) state.partRequests = getCache('part_requests', []) || [];

    const rmas = state.rmaParts;
    const reqs = state.partRequests;
    const today = _todayIso();

    main.innerHTML = `
      <div class="top-header" style="flex-wrap:wrap;gap:10px;">
        <div>
          <h2 class="page-title" style="display:flex;align-items:center;gap:8px;">
            ${getSvgIcon('refresh', 22)} صندوق التالف ومرتجعات الموردين (RMA) وطلبات القطع
          </h2>
          <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">
            حماية المخزن من القطع التالفة (DOA) ومتابعة استبدالها قبل انتهاء المهلة + طابور طلبات الفنيين للمشتريات
          </div>
        </div>
      </div>

      <div class="grid2" style="gap:14px;align-items:start;">
        <!-- RMA Box -->
        <div class="card">
          <h3 style="margin:0 0 10px 0;font-size:14px;color:#b91c1c;">📦 صندوق التالف ومرتجعات الموردين (DOA / RMA) — (${rmas.length})</h3>
          ${rmas.length === 0 ? '<div class="empty">لا توجد قطع تالفة معلقة للاستبدال حالياً.</div>' : `
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${rmas.map(rm => {
                const expired = rm.deadlineDate && rm.deadlineDate < today && rm.status === 'معلق للاستبدال';
                return `
                  <div style="padding:10px;border:1px solid ${expired ? '#fca5a5' : 'var(--line)'};border-radius:8px;background:var(--paper2);font-size:12px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <b>${escapeHtml(rm.name)} (×${Number(rm.qty || 1)})</b>
                      <span class="badge" style="background:${rm.status === 'معلق للاستبدال' ? '#fef3c7' : '#dcfce7'};color:${rm.status === 'معلق للاستبدال' ? '#92400e' : '#166534'};font-size:10.5px;">${escapeHtml(rm.status)}</span>
                    </div>
                    <div style="font-size:11px;color:var(--ink-secondary);margin-top:4px;">
                      المورد: <b>${escapeHtml(rm.supplier || '-')}</b> • الإيصال: <span class="mono">#${escapeHtml(rm.receiptNumber || '-')}</span> • مهلة الاستبدال: <b class="mono" style="color:${expired ? 'var(--red)' : 'var(--ink)'};">${escapeHtml(rm.deadlineDate || '-')}</b>
                    </div>
                    <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">السبب: ${escapeHtml(rm.reason || '-')}</div>
                    ${rm.status === 'معلق للاستبدال' ? `
                      <div style="display:flex;gap:6px;margin-top:8px;">
                        <button type="button" class="btn btn-xs btn-green rma-resolve-btn" data-rmaid="${escapeHtml(rm.id)}" data-st="تم الاستبدال">تم الاستبدال ✓</button>
                        <button type="button" class="btn btn-xs btn-blue rma-resolve-btn" data-rmaid="${escapeHtml(rm.id)}" data-st="تم رد القيمة">تم رد القيمة</button>
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <!-- Technician Part Requests Queue -->
        <div class="card">
          <h3 style="margin:0 0 10px 0;font-size:14px;color:var(--primary);">🛒 طابور طلبات قطع الغيار من الفنيين (RFQ) — (${reqs.length})</h3>
          ${reqs.length === 0 ? '<div class="empty">لا توجد طلبات قطع غيار معلقة من الفنيين.</div>' : `
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${reqs.map(rq => `
                <div style="padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--paper2);font-size:12px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <b>${escapeHtml(rq.partName)} (×${Number(rq.qty || 1)})</b>
                    <span class="badge" style="background:${rq.status === 'وصلت للورشة' ? '#dcfce7' : (rq.status === 'تم الطلب' ? '#e0f2fe' : '#fef3c7')};color:${rq.status === 'وصلت للورشة' ? '#166534' : (rq.status === 'تم الطلب' ? '#0369a1' : '#92400e')};font-size:10.5px;">${escapeHtml(rq.status)}</span>
                  </div>
                  <div style="font-size:11px;color:var(--ink-secondary);margin-top:4px;">
                    إيصال: <b class="mono">#${escapeHtml(rq.receiptNumber || '-')}</b> (${escapeHtml(rq.device || '-')}) • المورد: <b>${escapeHtml(rq.supplier || '-')}</b>
                  </div>
                  ${rq.notes ? `<div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">ملاحظات: ${escapeHtml(rq.notes)}</div>` : ''}
                  <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
                    ${rq.status === 'مطلوبة' ? `<button type="button" class="btn btn-xs btn-blue preq-adv-btn" data-rqid="${escapeHtml(rq.id)}" data-st="تم الطلب">تحديد: تم الطلب</button>` : ''}
                    ${rq.status !== 'وصلت للورشة' ? `<button type="button" class="btn btn-xs btn-green preq-adv-btn" data-rqid="${escapeHtml(rq.id)}" data-st="وصلت للورشة">وصلت للورشة ✓</button>` : ''}
                    ${rq.receiptId ? `<button type="button" class="btn btn-xs btn-ghost preq-open-rcpt" data-rid="${escapeHtml(rq.receiptId)}">فتح الإيصال ↗</button>` : ''}
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>
    `;

    main.querySelectorAll('.rma-resolve-btn').forEach(btn => {
      btn.onclick = () => {
        const target = rmas.find(x => x.id === btn.dataset.rmaid);
        if (target) {
          target.status = btn.dataset.st;
          target.resolvedAt = new Date().toISOString();
          setCache('rma_parts', rmas);
          showToast(`تم تحديث حالة المرتجع إلى: ${target.status}`, 'success');
          renderRmaAndPartRequestsView(main);
        }
      };
    });
    main.querySelectorAll('.preq-adv-btn').forEach(btn => {
      btn.onclick = () => {
        const target = reqs.find(x => x.id === btn.dataset.rqid);
        if (target) {
          target.status = btn.dataset.st;
          setCache('part_requests', reqs);
          showToast(`تم تحديث طلب القطعة إلى: ${target.status}`, 'success');
          renderRmaAndPartRequestsView(main);
        }
      };
    });
    main.querySelectorAll('.preq-open-rcpt').forEach(btn => {
      btn.onclick = () => {
        const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(btn.dataset.rid) : null;
        if (rec && typeof openReceiptDetail === 'function') openReceiptDetail(rec);
      };
    });
  }

  window.renderMyBenchView = renderMyBenchView;
  window.renderMaintenanceAnalyticsPro = renderMaintenanceAnalyticsPro;
  window.renderWorkshopEquipmentCmms = renderWorkshopEquipmentCmms;
  window.renderSmartReorderView = renderSmartReorderView;
  window.renderRmaAndPartRequestsView = renderRmaAndPartRequestsView;
})();
