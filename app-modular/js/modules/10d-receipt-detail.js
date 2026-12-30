/* ---------------- Receipt Detail & Full Edit ---------------- */
async function openReceiptDetail(rawR){
  if(!rawR){
    showToast('لم يتم العثور على الإيصال المطلوب', 'error');
    return;
  }
  try {
    const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
    const initialStatus = r.status;
    const initialReceiptSnap = JSON.parse(JSON.stringify({
      status: r.status,
      technician: r.technician,
      cost: r.cost,
      partsCost: r.partsCost,
      binLocation: r.binLocation || '',
      priority: r.priority || 'normal',
      team: r.team || '',
      isUnderWarranty: Boolean(r.isUnderWarranty),
      deliveryDate: r.deliveryDate || ''
    }));
    const activeBenchTimer = (typeof getActiveBenchTimer === 'function') ? getActiveBenchTimer() : null;
    const isTimerRunningHere = Boolean(activeBenchTimer && String(activeBenchTimer.receiptId) === String(r.id || r.receiptNumber));
    const pinnedEvents = (Array.isArray(r.chatterEvents) ? r.chatterEvents : []).filter(ev => ev && ev.pinned);
    const totalSessionMins = (Array.isArray(r.workSessions) ? r.workSessions : []).reduce((s, w) => s + (Number(w.minutes) || 0), 0);
    const repairTeams = (typeof DEFAULT_REPAIR_TEAMS !== 'undefined') ? DEFAULT_REPAIR_TEAMS : [];
    const remaining = (typeof getReceiptRemaining === 'function') ? getReceiptRemaining(r) : Math.max(0, Number(r.cost||0)+Number(r.partsCost||0)+Number(r.otherAccountAmount||0)-Number(r.deposit||0)+Number(r.refunded||0));
    const existing = document.getElementById('receiptDetailModalOverlay');
    if(existing) existing.remove();
    const overlay = document.createElement('div');
    overlay.id = 'receiptDetailModalOverlay';
    overlay.className = 'modal-overlay';

    const curTitle = extractCustomerTitle(r) || (r.customer && r.customer.title) || '';
    const curName = extractCustomerName(r) || (r.customer && r.customer.name) || '';
    const titleOptions = [''].concat(CUSTOMER_TITLES).map(t=>`<option value="${escapeHtml(t)}" ${curTitle===t?'selected':''}>${t ? escapeHtml(t) : '-- بدون لقب --'}</option>`).join('');

    overlay.innerHTML = `
    <div class="modal-content" style="max-width:790px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:17px;display:flex;align-items:center;gap:6px;">${getSvgIcon("tool", 18)} إيصال صيانة: <span class="mono" style="color:var(--primary);">${escapeHtml(r.receiptNumber)}</span></h3>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-xs ${isTimerRunningHere ? 'btn-red' : 'btn-green'}" id="detailBenchTimerBtn" style="font-weight:800;display:inline-flex;align-items:center;gap:4px;" title="مؤقت طاولة الصيانة الفعلي">
            ${isTimerRunningHere ? '⏸ إيقاف المؤقت' : '▶ مؤقت العمل'}${totalSessionMins > 0 ? ` (${totalSessionMins} د)` : ''}
          </button>
          <button type="button" class="btn btn-ghost btn-xs" id="detailHandoffBtn" style="border:1px solid var(--line);font-weight:700;" title="تحويل الجهاز لفني آخر مع تقسيم العمولة">
            ${getSvgIcon('users', 13)} تحويل لفني
          </button>
          <button type="button" class="btn btn-ghost btn-xs" id="detailOutsourceBtn" style="border:1px solid #fbbf24;color:#b45309;font-weight:700;" title="توجيه الجهاز لورشة خارجية">
            ${getSvgIcon('truck', 13)} ورشة خارجية
          </button>
          <button type="button" class="btn btn-xs" id="detailAiDiagBtn" style="background:linear-gradient(135deg,#7c3aed,#a855f7);color:#fff;border:none;border-radius:6px;font-weight:700;display:inline-flex;align-items:center;gap:4px;box-shadow:0 2px 5px rgba(124,58,237,0.25);cursor:pointer;" title="المساعد الذكي لتشخيص العطل واقتراح القياسات والمقايسة">
            <span>${getSvgIcon('chart', 14)}</span> وكيل AI والتشخيص
          </button>
          <button class="btn btn-ghost btn-xs" id="closeDetailBtn">إغلاق</button>
        </div>
      </div>

      ${pinnedEvents.length > 0 ? `
        <div class="mpro-pinned-banner" id="detailPinnedNotesBanner">
          <div style="font-weight:900;font-size:11.5px;color:#92400e;margin-bottom:4px;">📌 ملاحظات مثبتة هامة للفريق:</div>
          ${pinnedEvents.map(ev => `<div style="font-size:11.5px;color:var(--ink);">• ${escapeHtml(ev.text)} <span style="color:var(--ink-secondary);font-size:10px;">(${escapeHtml(ev.author || '')})</span></div>`).join('')}
        </div>
      ` : ''}

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        ${r.qcReport && r.qcReport.passed ? `<span class="badge" style="background:#dcfce7;color:#166534;font-weight:800;font-size:11px;">✓ اجتاز فحص الجودة QC (${escapeHtml(r.qcReport.checkedBy || '')})</span>` : ''}
        ${r.isUnderWarranty ? `<span class="badge" style="background:#fef3c7;color:#92400e;font-weight:800;font-size:11px;">🛡 صيانة تحت الضمان (فاتورة العميل 0 ج.م)</span>` : ''}
        ${r.outsource && r.outsource.vendorName ? `<span class="badge" style="background:#ffedd5;color:#9a3412;font-weight:800;font-size:11px;">🚚 ورشة خارجية: ${escapeHtml(r.outsource.vendorName)} (${Number(r.outsource.outsourceCost || 0).toLocaleString()} ج.م)</span>` : ''}
        ${Array.isArray(r.techHandoffs) && r.techHandoffs.length ? `<span class="badge" style="background:#ede9fe;color:#5b21b6;font-weight:800;font-size:11px;">🔁 تحويلات فنيين: ${r.techHandoffs.length}</span>` : ''}
        ${totalSessionMins > 0 ? `<span class="badge" style="background:#e0f2fe;color:#0369a1;font-weight:800;font-size:11px;">⏱ وقت العمل المسجل: ${totalSessionMins} دقيقة</span> <button type="button" class="btn btn-xs btn-ghost" id="detailConvertTimerBtn" style="font-size:10.5px;padding:1px 7px;border:1px solid #38bdf8;color:#0369a1;">+ تحويل الوقت لبند خدمة</button>` : ''}
      </div>

      <div style="background:var(--paper2);border:1px solid var(--line);border-radius:var(--radius-sm);padding:7px 12px;margin-bottom:10px;font-size:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <div><b>تاريخ ووقت الاستلام:</b> <span class="mono">${cleanDate(r.date)}</span> <b class="mono" style="color:var(--primary);margin-right:4px;">${escapeHtml(formatReceiptTime(r) || r.time || 'غير محدد')}</b></div>
        ${r.createdBy ? `<div style="color:var(--ink-secondary);font-size:11.5px;">الموظف المستلم: <b>${escapeHtml(r.createdBy)}</b></div>` : ''}
      </div>

      <!-- Odoo 20 Interactive Smart Stat Buttons & Clickable Chevron Statusbar -->
      <div class="odoo-smart-buttons" style="margin-bottom:10px;">
        <button type="button" class="odoo-smart-btn" id="smartJumpPayments">
          <span class="odoo-smart-icon">${getSvgIcon('creditCard', 16)}</span>
          <span class="odoo-smart-meta">
            <span class="odoo-smart-val mono">${(typeof getReceiptPayments==='function'?getReceiptPayments(r).length:0)} (${Number(r.deposit||0).toLocaleString()} ج.م)</span>
            <span class="odoo-smart-lbl">الدفعات المسجلة</span>
          </span>
        </button>
        <button type="button" class="odoo-smart-btn" id="smartJumpParts">
          <span class="odoo-smart-icon">${getSvgIcon('package', 16)}</span>
          <span class="odoo-smart-meta">
            <span class="odoo-smart-val mono">${(r.partsList||[]).length}</span>
            <span class="odoo-smart-lbl">قطع الغيار</span>
          </span>
        </button>
        <button type="button" class="odoo-smart-btn" id="smartJumpPhotos">
          <span class="odoo-smart-icon">${getSvgIcon('camera', 16)}</span>
          <span class="odoo-smart-meta">
            <span class="odoo-smart-val mono">${(r.photos||[]).length}</span>
            <span class="odoo-smart-lbl">صور التوثيق</span>
          </span>
        </button>
        <button type="button" class="odoo-smart-btn" id="smartJumpWarranty">
          <span class="odoo-smart-icon">${getSvgIcon('shield', 16)}</span>
          <span class="odoo-smart-meta">
            <span class="odoo-smart-val">${Number(r.warrantyMonths||0)>0 ? escapeHtml(String(r.warrantyMonths))+' ش' : 'بدون'}</span>
            <span class="odoo-smart-lbl">الضمان المعتمد</span>
          </span>
        </button>
        <button type="button" class="odoo-smart-btn" id="smartJumpCustomer">
          <span class="odoo-smart-icon">${getSvgIcon('users', 16)}</span>
          <span class="odoo-smart-meta">
            <span class="odoo-smart-val">CRM</span>
            <span class="odoo-smart-lbl">ملف العميل</span>
          </span>
        </button>
      </div>
      <div class="odoo-chevron-bar" id="detailChevronStatusbar" role="group" aria-label="مراحل صيانة الجهاز">
        ${(() => {
          const stages = ['قيد الفحص','بانتظار موافقة العميل','بانتظار قطعة غيار','الصيانة','مكتمل','تم التسليم'];
          const curIdx = stages.indexOf(r.status);
          return stages.map((stName, idx) => {
            const cls = idx === curIdx ? 'active' : (curIdx > idx ? 'done' : '');
            return `<button type="button" class="odoo-chevron-step ${cls}" data-chev-stage="${escapeHtml(stName)}" title="تغيير الحالة إلى: ${escapeHtml(stName)}">${curIdx > idx ? getSvgIcon('check', 11) : ''}<span>${escapeHtml(stName)}</span></button>`;
          }).join('');
        })()}
      </div>

      ${r.previousReceiptNumber ? `
        <div style="background:rgba(245,158,11,0.1);border:1px solid var(--amber);border-radius:var(--radius-sm);padding:8px 12px;margin-bottom:12px;font-size:12px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <span style="display:inline-flex;margin-left:4px;">${getSvgIcon("refresh", 14)}</span>
            <b>دورة صيانة ${r.serviceCycle || 2}:</b> مرتبط بالإيصال السابق <b class="mono">#${escapeHtml(r.previousReceiptNumber)}</b> <span style="color:var(--ink-secondary);font-size:11.5px;">${r.reIntakeReason ? '— ' + escapeHtml(r.reIntakeReason) : ''}</span>
          </div>
          <button type="button" class="btn btn-amber btn-xs view-hist-receipt-btn" data-histnum="${escapeHtml(r.previousReceiptNumber)}">عرض الإيصال السابق ↗</button>
        </div>
      ` : ''}

      ${r.nextReceiptNumber ? `
        <div style="background:rgba(59,130,246,0.1);border:1px solid var(--primary);border-radius:var(--radius-sm);padding:8px 12px;margin-bottom:12px;font-size:12px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <span style="font-size:15px;margin-left:4px;">ℹ️</span>
            <b>تمت إعادة إدخال الجهاز للصيانة لاحقاً:</b> برقم إيصال جديد <b class="mono">#${escapeHtml(r.nextReceiptNumber)}</b>
          </div>
          <button type="button" class="btn btn-blue btn-xs view-hist-receipt-btn" data-histnum="${escapeHtml(r.nextReceiptNumber)}">عرض الإيصال الجديد ↗</button>
        </div>
      ` : ''}

      <div style="display:grid;grid-template-columns:140px 1fr 1fr;gap:10px;">
        <div class="field">
          <label>اللقب (اختياري)</label>
          <select id="eTitle">
            ${titleOptions}
          </select>
        </div>
        <div class="field"><label>اسم العميل</label><input id="eName" value="${escapeHtml(curName)}"></div>
        <div class="field"><label>رقم هاتف العميل</label><input id="ePhone" value="${escapeHtml(r.customer.phone||'')}"></div>
      </div>

      ${(Array.isArray(r.devices) && r.devices.length > 1) ? `
        <div style="background:var(--paper2);border:1px solid var(--line);border-radius:var(--radius-sm);padding:8px 10px;margin-bottom:12px;">
          <div style="font-size:11.5px;font-weight:800;color:var(--ink-secondary);margin-bottom:6px;">
            أجهزة هذا الإيصال (${r.devices.length} أجهزة) — اضغط للتبديل وتعديل بيانات كل جهاز وأعطاله:
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;" id="detailDevTabsBar">
            ${r.devices.map((dv, idx) => {
              const isAct = idx === 0;
              const b = dv.brand === 'أخرى' ? dv.brandOther : (dv.brand || '');
              const t = `${dv.category || 'جهاز'} ${b} ${dv.model || ''}`.trim() || `جهاز #${idx+1}`;
              const dSt = dv.status || r.status || 'قيد الفحص';
              const isDel = dSt === 'تم التسليم';
              const stCls = (STATUSES.find(s=>s.v===dSt)||{}).cls || 'st-check';
              return `
                <button type="button" class="btn btn-xs ${isAct ? 'btn-primary' : 'btn-ghost'} detail-dev-tab-btn" data-didx="${idx}" style="font-size:12px;display:inline-flex;align-items:center;gap:5px;">
                  <span>${isDel ? '✅' : '🔧'} ${escapeHtml(t)}</span>
                  <span class="status-badge ${stCls}" style="font-size:9.5px;padding:1px 5px;">${escapeHtml(dSt)}</span>
                </button>
              `;
            }).join('')}
          </div>
          <div id="activeDevStatusBanner" style="margin-top:10px;"></div>
        </div>
      ` : ''}
      <div class="grid4">
        <div class="field"><label>فئة الجهاز</label><input id="eCat" value="${escapeHtml(r.device.category||'')}"></div>
        <div class="field"><label>الماركة</label><input id="eBrand" value="${escapeHtml(r.device.brand||'')}"></div>
        <div class="field"><label>الموديل</label><input id="eModel" value="${escapeHtml(r.device.model||'')}"></div>
        <div class="field"><label>كلمة السر (اختياري)</label><input id="ePassword" value="${escapeHtml((r.device && r.device.password) || r.password || '')}" placeholder="باسورد الجهاز إن وجد"></div>
      </div>
      <div class="field"><label>الأعطال</label>
        <div class="chip-group" id="editFaultChips">
          ${getCommonFaults().map(f=>`<div class="chip ${(r.faults||[]).includes(f)?'sel':''}" data-f="${escapeHtml(f)}">${escapeHtml(f)}</div>`).join('')}
        </div>
      </div>
      <div class="field"><label>ملاحظات التشخيص والفحص</label><textarea id="eFaultNotes">${escapeHtml(r.faultNotes||'')}</textarea></div>
      
      <div class="grid2">
        <div class="field"><label>الفني المسؤول</label>
          <select id="eTech"><option value="">--</option>${(Array.isArray(state.technicians)?state.technicians:[]).map(t=>`<option ${t===r.technician?'selected':''}>${escapeHtml(t)}</option>`).join('')}</select>
        </div>
        <div class="field"><label>حالة الجهاز</label>
          <select id="eStatus">${STATUSES.map(s=>`<option ${s.v===r.status?'selected':''}>${s.icon} ${escapeHtml(s.v)}</option>`).join('')}</select>
        </div>
    </div>

    <!-- بيانات التنظيم والأولوية والفريق والضمان المجاني -->
    <div class="grid4" style="gap:8px;margin-top:6px;">
      <div class="field" style="margin-bottom:0;">
        <label style="font-size:11px;">موقع التخزين (Bin / Shelf)</label>
        <input type="text" id="eBinLocation" class="mono" value="${escapeHtml(r.binLocation || '')}" placeholder="A-12 / S-04">
      </div>
      <div class="field" style="margin-bottom:0;">
        <label style="font-size:11px;">الأولوية</label>
        <select id="ePriority">
          <option value="normal" ${(r.priority || 'normal') === 'normal' ? 'selected' : ''}>عادي</option>
          <option value="urgent" ${r.priority === 'urgent' ? 'selected' : ''}>مستعجل ⚡</option>
          <option value="vip" ${r.priority === 'vip' ? 'selected' : ''}>VIP ⭐</option>
        </select>
      </div>
      <div class="field" style="margin-bottom:0;">
        <label style="font-size:11px;">فريق الصيانة</label>
        <select id="eRepairTeam">
          <option value="">-- تلقائي --</option>
          ${repairTeams.map(tm => `<option value="${escapeHtml(tm.id)}" ${r.team === tm.id ? 'selected' : ''}>${escapeHtml(tm.name)}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="margin-bottom:0;">
        <label style="font-size:11px;">الوقت التقديري (ساعة)</label>
        <input type="number" id="eEstHours" min="0.5" max="48" step="0.5" class="mono" value="${Number(r.estimatedHours || 2)}">
      </div>
    </div>

    <div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.3);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
      <label style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:800;color:var(--amber-text);cursor:pointer;margin:0;">
        <input type="checkbox" id="eIsUnderWarranty" ${r.isUnderWarranty ? 'checked' : ''} style="width:16px;height:16px;margin:0;">
        <span>صيانة تحت الضمان (تصفير المستحق على العميل مع تتبع تكلفة القطع على حساب 5103)</span>
      </label>
      <span id="eWarrantyAbsorbHint" class="mono" style="font-size:11px;font-weight:800;color:#b45309;${r.isUnderWarranty ? '' : 'display:none;'}">تكلفة ممتصة: ${Number(r.partsBuyCost || 0).toLocaleString()} ج.م</span>
    </div>

    ${(r.device && r.device.lockPattern && typeof renderPatternLockSvg === 'function') ? `
      <div style="margin-top:8px;padding:8px 12px;border-radius:8px;background:var(--paper2);border:1px solid var(--line);display:flex;align-items:center;gap:12px;">
        <div>${renderPatternLockSvg(r.device.lockPattern, 74)}</div>
        <div style="font-size:11.5px;">
          <b style="color:var(--primary);">نمط قفل الشاشة (للفني فقط):</b>
          <div class="mono" style="font-weight:800;margin-top:2px;">${escapeHtml(String(r.device.lockPattern).replace(/-/g, ' → '))}</div>
          <div style="font-size:10.5px;color:var(--ink-secondary);">مخفي عن نسخة العميل ويُمسح تلقائياً فور التسليم.</div>
        </div>
      </div>
    ` : ''}

    <!-- سجل الصيانة الفني المتخصص (Bench Log) -->
    <details id="detailBenchLogCard" class="card" style="background:var(--paper3);padding:10px 12px;border-radius:var(--radius-sm);margin-top:10px;border:1px solid var(--line);" ${(r.device && r.device.benchLog && Object.values(r.device.benchLog).some(Boolean)) ? 'open' : ''}>
      <summary style="cursor:pointer;font-size:13px;font-weight:800;color:var(--primary);display:flex;align-items:center;justify-content:space-between;">
        <span>🔬 سجل الصيانة الفني المتخصص (Board / PSU / IC / BIOS — داخلي للفنيين)</span>
        <span style="font-size:10.5px;color:var(--ink-secondary);">لا يظهر للعميل</span>
      </summary>
      <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">
        <div class="grid4" style="gap:8px;">
          <div class="field" style="margin:0;"><label style="font-size:11px;">كود البوردة (Board Code)</label><input type="text" id="eBenchBoard" class="mono" value="${escapeHtml((r.device && r.device.benchLog && r.device.benchLog.boardCode) || '')}" placeholder="LA-K091P / 820-01700"></div>
          <div class="field" style="margin:0;"><label style="font-size:11px;">سحب الباور قبل (PSU Before)</label><input type="text" id="eBenchPsuBefore" class="mono" value="${escapeHtml((r.device && r.device.benchLog && r.device.benchLog.psuBefore) || '')}" placeholder="0.00A / 19V 0.45A"></div>
          <div class="field" style="margin:0;"><label style="font-size:11px;">سحب الباور بعد (PSU After)</label><input type="text" id="eBenchPsuAfter" class="mono" value="${escapeHtml((r.device && r.device.benchLog && r.device.benchLog.psuAfter) || '')}" placeholder="19V 1.8A Boot"></div>
          <div class="field" style="margin:0;"><label style="font-size:11px;">الخط / الشورت (Rail/Line)</label><input type="text" id="eBenchRail" class="mono" value="${escapeHtml((r.device && r.device.benchLog && r.device.benchLog.shortedRail) || '')}" placeholder="PPBUS_G3H / 3VALW"></div>
        </div>
        <div class="grid2" style="gap:8px;">
          <div class="field" style="margin:0;"><label style="font-size:11px;">IC / المكثفات المستبدلة</label><input type="text" id="eBenchIc" value="${escapeHtml((r.device && r.device.benchLog && r.device.benchLog.icReplaced) || '')}" placeholder="مثال: BQ24780S + مكثف PC402"></div>
          <div class="field" style="margin:0;"><label style="font-size:11px;">إصدار البايوس / السوفتوير</label><input type="text" id="eBenchBios" value="${escapeHtml((r.device && r.device.benchLog && r.device.benchLog.biosFirmware) || '')}" placeholder="Clean ME / iOS 18.2"></div>
        </div>
        <div class="field" style="margin:0;"><label style="font-size:11px;">الإجراء الفني المنفّذ والتقرير الداخلي</label><input type="text" id="eBenchAction" value="${escapeHtml((r.device && r.device.benchLog && r.device.benchLog.actionTaken) || '')}" placeholder="تفاصيل العمل الدقيق كمرجع في حالة عودة الجهاز مستقبلاً"></div>
      </div>
    </details>

    <!-- كارت توثيق موافقة العميل وفترة الضمان -->
    <div class="card" style="background:var(--paper3);padding:12px;border-radius:var(--radius-sm);margin-top:10px;border:1px solid var(--line);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
        <div style="font-size:13px;font-weight:700;display:flex;align-items:center;gap:6px;">
          <span>${r.customerApproval && r.customerApproval.approved ? '✅' : '⚠️'}</span>
          <span>توثيق موافقة العميل على الصيانة:</span>
          ${r.customerApproval && r.customerApproval.approved ?
            `<span class="badge" style="background:var(--green-bg);color:var(--green-text);font-weight:700;font-size:11px;">معتمد (${escapeHtml(r.customerApproval.channel || 'موثق')})</span>` :
            `<span class="badge" style="background:var(--amber-bg);color:var(--amber-text);font-weight:700;font-size:11px;">غير معتمد بعد</span>`
          }
        </div>
        <button type="button" class="btn btn-ghost btn-xs" id="detailCustomerApprovalBtn" style="border:1px solid var(--line);background:var(--surface);font-weight:700;">
          ${r.customerApproval && r.customerApproval.approved ? 'تعديل بيانات الموافقة' : 'تسجيل موافقة العميل الآن'}
        </button>
      </div>
      ${r.customerApproval && r.customerApproval.approved ? `
        <div style="font-size:11.5px;color:var(--ink-secondary);line-height:1.6;background:var(--surface);padding:6px 10px;border-radius:6px;border:1px dashed var(--line);margin-bottom:8px;">
          <b>المعتمد:</b> ${escapeHtml(r.customerApproval.approverName || '-')} | 
          <b>القناة:</b> ${escapeHtml(r.customerApproval.channel || '-')} | 
          <b>التكلفة المعتمدة:</b> <b class="mono" style="color:var(--green);">${Number(r.customerApproval.approvedCost||0).toLocaleString()} ج.م</b> | 
          <b>التاريخ:</b> ${cleanDate(r.customerApproval.approvedAt)}
          ${r.customerApproval.notes ? `<br><b>ملاحظات:</b> ${escapeHtml(r.customerApproval.notes)}` : ''}
        </div>
      ` : ''}

      <!-- حقول مدة الضمان وتاريخ الانتهاء -->
      <div class="grid2" style="margin-top:6px;gap:8px;">
        <div class="field" style="margin-bottom:0;">
          <label style="font-size:11.5px;font-weight:700;">مدة الضمان بعد الإصلاح:</label>
          <select id="eWarrantyMonths" style="font-weight:700;padding:5px 8px;font-size:12px;">
            <option value="0" ${Number(r.warrantyMonths)===0 || r.warrantyMonths == null ? 'selected' : ''}>بدون ضمان (الافتراضي)</option>
            <option value="1" ${Number(r.warrantyMonths)===1 ? 'selected' : ''}>شهر واحد (30 يوم)</option>
            <option value="3" ${Number(r.warrantyMonths)===3 ? 'selected' : ''}>3 شهور</option>
            <option value="6" ${Number(r.warrantyMonths)===6 ? 'selected' : ''}>6 شهور</option>
            <option value="12" ${Number(r.warrantyMonths)===12 ? 'selected' : ''}>سنة كاملة (12 شهر)</option>
          </select>
        </div>
        <div class="field" style="margin-bottom:0;">
          <label style="font-size:11.5px;font-weight:700;">تاريخ انتهاء الضمان المعتمد:</label>
          <input type="text" id="eWarrantyEnd" value="${escapeHtml(r.warrantyEnd || ((Number(r.warrantyMonths) > 0 && typeof computeWarrantyEndDate === 'function') ? computeWarrantyEndDate(r.date, r.warrantyMonths) : ''))}" placeholder="YYYY-MM-DD" style="font-family:monospace;font-size:12px;font-weight:700;">
        </div>
      </div>
    </div>

    <!-- توثيق صور وفيديوهات حالة الجهاز (الاستلام والتسليم) -->
    <div class="card" style="background:var(--paper3);padding:12px;border-radius:var(--radius-sm);margin-top:10px;border:1px solid var(--line);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
        <div>
          <h4 style="margin:0;font-size:13.5px;display:flex;align-items:center;gap:6px;">
            <span>${getSvgIcon("camera", 16)}</span>
            <span>توثيق صور حالة الجهاز (الاستلام والتسليم)</span>
            <span class="badge" id="detailPhotosCountBadge" style="background:var(--primary-bg);color:var(--primary);font-size:11px;font-weight:800;">
              ${(r.photos || []).length} صور
            </span>
          </h4>
          <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">
            صور فحص الجهاز عند الاستلام (شاشة، خدوش، كسور) وصور ما بعد الصيانة عند التسليم
          </div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <input type="file" id="detailCameraInput" accept="image/*" capture="environment" style="display:none;">
          <input type="file" id="detailGalleryInput" accept="image/*" multiple style="display:none;">
          
          <select id="detailPhotoStageSelect" style="padding:4px 8px;font-size:11px;font-weight:700;">
            <option value="intake">عند الاستلام</option>
            <option value="delivery">عند التسليم بعد الإصلاح</option>
          </select>

          <select id="detailPhotoAngleSelect" style="padding:4px 8px;font-size:11px;">
            <option value="الشاشة والواجهة">الشاشة والواجهة</option>
            <option value="ظهر وسيريال الجهاز">ظهر وسيريال الجهاز</option>
            <option value="خدوش وكسور سابقة">خدوش وكسور سابقة</option>
            <option value="الشاحن والملحقات">الشاحن والملحقات</option>
            <option value="تم الإصلاح والشاشة تعمل">تم الإصلاح والشاشة تعمل</option>
            <option value="عام">عام</option>
          </select>

          <button type="button" class="btn btn-primary btn-xs" id="detailAddPhotoCameraBtn">${getSvgIcon("camera", 14)} تصوير</button>
          <button type="button" class="btn btn-ghost btn-xs" id="detailAddPhotoGalleryBtn" style="border:1px solid var(--line);background:var(--surface);">${getSvgIcon("folder", 13)} رفع صورة</button>
        </div>
      </div>

      <!-- Stage Filter Tabs: All / Intake / Delivery -->
      <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;font-size:11.5px;border-top:1px dashed var(--line);padding-top:8px;">
        <span style="font-weight:700;color:var(--ink-secondary);">تصفية الصور:</span>
        <button type="button" class="btn btn-xs btn-blue photo-filter-tab" data-stage="all">الكل</button>
        <button type="button" class="btn btn-xs btn-ghost photo-filter-tab" data-stage="intake">عند الاستلام (فحص البداية)</button>
        <button type="button" class="btn btn-xs btn-ghost photo-filter-tab" data-stage="delivery">عند التسليم (بعد الإصلاح)</button>
      </div>

      <!-- Photo Thumbnails Grid -->
      <div id="detailPhotosGrid" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(110px, 1fr));gap:8px;margin-top:6px;">
      </div>
    </div>

    <!-- بنود الصيانة المستحقة على الجهاز -->
    <div class="card" style="background:var(--paper3);padding:12px;border-radius:var(--radius-sm);margin-top:10px;border:1px solid var(--line);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <div>
          <h4 style="margin:0;font-size:13.5px;display:flex;align-items:center;gap:6px;">
            <span>${getSvgIcon("tool", 16)}</span>
            <span>بنود الصيانة المستحقة في الجهاز</span>
          </h4>
          <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">حدد تفاصيل كل خدمة مع تكلفتها، وتجمع تلقائياً في تكلفة صيانة الجهاز</div>
        </div>
        <button type="button" class="btn btn-primary btn-xs" id="detailAddServiceItemBtn">+ إضافة بند صيانة</button>
      </div>
      <div id="detailServiceItemsList" style="display:flex;flex-direction:column;gap:6px;">
        <!-- dynamic items rendered here -->
      </div>
    </div>

    <!-- قطع الغيار ومستلزمات الصيانة المستهلكة من المخزن -->
    <div class="card" style="background:var(--paper3);padding:12px;border-radius:var(--radius-sm);margin-top:10px;border:1px solid var(--line);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
        <div>
          <h4 style="margin:0;font-size:13.5px;display:flex;align-items:center;gap:6px;">
            <span>${getSvgIcon("tool", 16)}</span>
            <span>قطع الغيار ومستلزمات الصيانة المستهلكة</span>
            <span class="badge" id="detailPartsCountBadge" style="background:var(--primary-bg);color:var(--primary);font-size:11px;font-weight:800;">
              ${(r.partsList||[]).length} قطع
            </span>
          </h4>
          <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">
            اختر القطعة من المخزن لخصمها آلياً، أو أضف قطعة خارجية يدوياً مع الضمان
          </div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-xs" id="detailAddInventoryPartBtn">${getSvgIcon("package", 14)} إضافة من المخزن</button>
          <button type="button" class="btn btn-ghost btn-xs" id="detailAddCustomPartBtn" style="border:1px solid var(--line);background:var(--paper2);">+ قطعة خارجية / فك / تدوير</button>
          <button type="button" class="btn btn-amber btn-xs" id="detailRequestPartRfqBtn" title="طلب شراء قطعة غيار من المورد أو المشتريات">${getSvgIcon("download", 13)} طلب قطعة (RFQ)</button>
        </div>
      </div>
      <div id="detailSparePartsList" style="display:flex;flex-direction:column;gap:6px;">
        <!-- dynamic spare parts rendered here -->
      </div>
      <div id="detailPartsSummaryBox" style="margin-top:8px;padding:8px 12px;background:rgba(59,130,246,0.06);border-radius:8px;border:1px solid rgba(59,130,246,0.2);display:flex;justify-content:space-between;align-items:center;font-size:12px;flex-wrap:wrap;gap:6px;">
        <div>
          <span style="color:var(--ink-secondary);">إجمالي قطع الغيار:</span>
          <b class="mono" id="detailPartsSellTotalDisplay" style="color:var(--primary);font-size:13px;margin-right:4px;">${Number(r.partsCost||0).toLocaleString()} ج.م</b>
          <span style="font-size:10.5px;color:var(--ink-secondary);margin-right:8px;">(تكلفة المحل: <span class="mono" id="detailPartsCostTotalDisplay">${Number(r.partsBuyCost||0).toLocaleString()}</span> ج.م)</span>
        </div>
        <div id="detailPartsStockNotice" style="font-size:11px;color:var(--green);font-weight:700;">
          يتم خصم الكميات من رصيد المخزن تلقائياً
        </div>
      </div>
    </div>

    <!-- حساب آخر على العميل -->
    <div class="card" style="background:var(--paper3);padding:12px;border-radius:var(--radius-sm);margin-top:10px;border:1px solid var(--line);">
      <h4 style="margin:0 0 8px 0;font-size:13.5px;display:flex;align-items:center;gap:6px;">
        <span>${getSvgIcon("wallet", 16)}</span>
        <span>حساب آخر / رصيد إضافي على نفس العميل</span>
      </h4>
      <div class="grid2">
        <div class="field" style="margin-bottom:0;">
          <label>وصف الحساب الآخر (مثلاً: رصيد سابق، جهاز آخر، مستلزمات)</label>
          <input id="eOtherDesc" value="${escapeHtml(r.otherAccountDesc || '')}" placeholder="وصف الحساب الإضافي إن وجد...">
        </div>
        <div class="field" style="margin-bottom:0;">
          <label>المبلغ المستحق للحساب الآخر (ج.م)</label>
          <input id="eOtherAmount" type="number" min="0" step="any" value="${r.otherAccountAmount || 0}" placeholder="0">
        </div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(115px, 1fr));gap:8px;margin-top:10px;">
      <div class="field"><label>أجور الصيانة (ج.م)</label><input id="eCost" type="text" inputmode="decimal" class="mono" style="font-weight:700;" value="${r.cost||0}"></div>
      <div class="field"><label>قطع الغيار (ج.م)</label><input id="ePartsCost" type="text" value="${r.partsCost||0}" disabled style="background:var(--paper3);font-weight:bold;color:var(--purple);" class="mono"></div>
      <div class="field"><label>حساب إضافي (ج.م)</label><input id="eOtherDisplay" type="text" value="${r.otherAccountAmount||0}" disabled style="background:var(--paper3);" class="mono"></div>
      <div class="field"><label>إجمالي المدفوع (ج.م)</label><input id="eDeposit" type="text" value="${r.deposit||0}" disabled style="background:var(--paper3);" class="mono"></div>
      <div class="field"><label>مسترد سابقاً (ج.م)</label><input id="eRefundedDisplay" type="text" value="${r.refunded||0}" disabled style="background:var(--paper3);color:var(--red);font-weight:bold;" class="mono"></div>
      <div class="field"><label>المتبقي المطلوب (ج.م)</label><input id="eRem" type="text" value="${remaining}" disabled style="background:var(--paper3);font-weight:bold;color:var(--primary);" class="mono"></div>
    </div>

    <div class="card" style="background:var(--paper3);padding:12px;border-radius:var(--radius-sm);margin-top:8px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <h3 style="font-size:13.5px;margin:0;">سجل الدفعات والمردودات</h3>
        <button type="button" class="btn btn-red btn-xs" id="detailCardRefundBtn" style="font-weight:700;">
          ${getSvgIcon('arrowLeft', 13)} استرداد نقدي (مردودات)
        </button>
      </div>
      <div id="paymentsList" style="font-size:12px;margin-bottom:10px;">جارٍ التحميل...</div>
      <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;">
        <div class="field" style="flex:1;min-width:110px;margin-bottom:0;">
          <label>مبلغ دفعة جديدة</label>
          <input id="newPayAmt" type="text" inputmode="decimal" placeholder="0" class="mono" style="font-weight:700;">
          <div id="newPayAmtHint" style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">الحد الأقصى: <b class="mono">${remaining}</b> ج.م</div>
        </div>
        <div class="field" style="flex:1.3;min-width:150px;margin-bottom:0;">
          <label>طريقة الدفع</label>
          <select id="newPayMethod" style="font-weight:700;">
            ${getActivePaymentMethods().map(pm => `<option value="${escapeHtml(pm.name)}">${escapeHtml(pm.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field" style="flex:2;min-width:160px;margin-bottom:0;"><label>ملاحظة</label><input id="newPayNote" placeholder="دفعة تحت الحساب..."></div>
        <button class="btn btn-green btn-sm" id="addPayBtn" ${remaining<=0?'disabled':''}>تسجيل دفعة</button>
      </div>
    </div>

    ${renderDeviceHistoryCard(r)}

    <!-- Odoo 20 Interactive Filterable Chatter, Activities, Field Diffs & Pinning -->
    <div class="odoo-chatter" id="detailChatterBox" style="margin-top:12px;">
      <div class="odoo-chatter-tabs" style="flex-wrap:wrap;">
        <span style="font-weight:800;font-size:12px;display:inline-flex;align-items:center;gap:5px;">${getSvgIcon('message', 13)} سجل النشاط (Chatter)</span>
        <button type="button" class="odoo-chatter-tab active" data-chatter-filter="all">الكل</button>
        <button type="button" class="odoo-chatter-tab" data-chatter-filter="notes">ملاحظات داخلية</button>
        <button type="button" class="odoo-chatter-tab" data-chatter-filter="diff">تعديلات الحقول</button>
        <button type="button" class="odoo-chatter-tab" data-chatter-filter="activity">أنشطة مجدولة</button>
        <button type="button" class="odoo-chatter-tab" data-chatter-filter="system">تحديثات وواتساب</button>
        <button type="button" class="btn btn-xs btn-primary" id="detailScheduleActBtn" style="margin-right:auto;font-size:10.5px;padding:2px 8px;">+ جدولة نشاط</button>
      </div>
      <div id="detailChatterFeed" style="padding:10px 12px;display:flex;flex-direction:column;gap:6px;max-height:210px;overflow-y:auto;font-size:11.5px;">
        ${typeof formatWaLastNotificationLine === 'function' ? `<div class="chatter-ev" data-ev-cat="system" id="detailWaChatterLine" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;"><span>${formatWaLastNotificationLine(r.id)}</span>${(typeof getLastWaNotificationFor==='function' && typeof confirmLastWaNotificationSent==='function' && (()=>{ const l = getLastWaNotificationFor(r.id); return l && (l.deliveryState||'opened')!=='confirmed'; })()) ? `<button type="button" class="btn btn-xs btn-ghost" id="detailConfirmWaSentBtn" style="color:#047857;border:1px solid #86efac;padding:1px 7px;font-size:10px;font-weight:700;">تأكيد تم الإرسال ✓</button>` : ''}</div>` : ''}
        ${r.customerApproval && r.customerApproval.approved ? `<div class="chatter-ev" data-ev-cat="system" style="color:#047857;">✅ موافقة عميل موثقة: <b>${escapeHtml(r.customerApproval.approverName||'')}</b> (${escapeHtml(r.customerApproval.channel||'')}) — ${Number(r.customerApproval.approvedCost||0).toLocaleString()} ج.م</div>` : ''}
        ${r.completedAt ? `<div class="chatter-ev" data-ev-cat="system" style="color:var(--primary);">✔ اكتمل الإصلاح في: <span class="mono">${cleanDate(r.completedAt)}</span></div>` : ''}
        ${(Array.isArray(r.activities) ? r.activities.filter(a => a && !a.done) : []).map(a => `
          <div class="chatter-ev" data-ev-cat="activity" style="display:flex;justify-content:space-between;align-items:center;gap:6px;background:rgba(113,75,103,0.06);border:1px solid rgba(113,75,103,0.2);padding:5px 8px;border-radius:6px;">
            <span>⏰ <b>${escapeHtml(a.title)}</b> — الموعد: <span class="mono">${escapeHtml(a.dueDate)}</span> (${escapeHtml(a.assignee || '')})</span>
            <button type="button" class="btn btn-xs btn-green detail-chatter-act-done" data-aid="${escapeHtml(a.id)}" style="padding:1px 7px;font-size:10px;">تم ✓</button>
          </div>
        `).join('')}
        ${(Array.isArray(r.chatterEvents) ? r.chatterEvents : []).map(ev => {
          const catMap = ev.cat === 'note' ? 'notes' : (ev.cat === 'diff' ? 'diff' : (ev.cat === 'activity' ? 'activity' : 'system'));
          return `
            <div class="chatter-ev" data-ev-cat="${catMap}" style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;padding:4px 6px;border-radius:5px;background:${ev.pinned ? 'rgba(245,158,11,0.1)' : 'transparent'};border-bottom:1px dashed var(--line);">
              <div>
                <span style="font-size:10px;color:var(--ink-secondary);" class="mono">${cleanDate(ev.at)}</span>
                <b style="margin:0 4px;">${escapeHtml(ev.author || '')}:</b>
                <span>${escapeHtml(ev.text || '')}</span>
              </div>
              <button type="button" class="btn btn-ghost btn-xs detail-chatter-pin-btn" data-evid="${escapeHtml(ev.id)}" title="${ev.pinned ? 'إلغاء التثبيت' : 'تثبيت الملاحظة أعلى الإيصال'}" style="padding:0 5px;font-size:11px;opacity:${ev.pinned ? '1' : '0.45'};">📌</button>
            </div>
          `;
        }).join('')}
        <div class="chatter-ev" data-ev-cat="notes" id="detailChatterNotesBlock" style="color:var(--ink-secondary);border-top:1px dashed var(--line);padding-top:5px;white-space:pre-wrap;${r.notes ? '' : 'display:none;'}"><b>ملاحظات إضافية:</b>\n${escapeHtml(r.notes || '')}</div>
      </div>
      <div class="odoo-chatter-composer">
        <input type="text" id="detailChatterNoteInp" placeholder="أضف ملاحظة داخلية للفريق (تُحفظ باسمك وتاريخ اليوم)...">
        <button type="button" class="btn btn-primary btn-xs" id="detailChatterSendBtn" style="white-space:nowrap;">تسجيل ملاحظة</button>
      </div>
    </div>

    <div class="actions-row" style="flex-wrap:wrap;margin-top:16px;">
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-whatsapp btn-xs" id="detailCostEstimateBtn" title="عرض ومقايسة التكلفة للعميل عبر واتساب (موافقة/رفض)">مقايسة التكلفة (واتساب)</button>
        <button class="btn btn-whatsapp btn-xs" id="detailWaNotifyBtn" title="إرسال إشعار واتساب للعميل">${WA_ICON} إشعار واتساب</button>
        <button class="btn btn-amber btn-xs" id="reIntakeDeviceDetailBtn" title="إعادة إدخال نفس الجهاز للصيانة بدورة جديدة">${getSvgIcon("refresh", 13)} إعادة صيانة الجهاز</button>
        <button class="btn btn-blue btn-xs" id="convertReceiptToInvoiceBtn" title="إصدار فاتورة ضريبية رسمية للعميل">${getSvgIcon("invoices", 13)} تحويل لفاتورة رسمية</button>
        <button class="btn btn-red btn-xs" id="detailRefundActionBtn" title="استرداد نقدي أو عربون للعميل">${getSvgIcon("arrowLeft", 13)} استرداد نقدي</button>
        ${!r.paid ? `<button class="btn btn-green btn-xs" id="payBtn">${getSvgIcon("check", 13)} سداد المتبقي</button>` : `<button class="btn btn-blue btn-xs" id="invBtn">${getSvgIcon("printer", 13)} طباعة إيصال نهائي</button>`}
        <div style="display:inline-flex;border-radius:6px;overflow:hidden;box-shadow:0 1px 2px rgba(0,0,0,0.05);align-items:stretch;">
          <button class="btn btn-amber btn-xs" id="detailStickerBtn" title="طباعة ملصق الصيانة فوراً (وضع الكيوسك)">${getSvgIcon("tag", 13)} ملصق باركود</button>
          <button class="btn btn-amber btn-xs" id="detailStickerOptsBtn" style="padding:2px 6px;border-right:1px solid rgba(255,255,255,0.35);" title="تعديل خيارات ومعاينة الملصق">${getSvgIcon("settings", 13)}</button>
        </div>
        <button class="btn btn-ghost btn-xs" id="workOrderBtn">أمر شغل</button>
      </div>
      <div style="display:flex;gap:6px;">
        <button class="btn btn-ghost btn-sm" id="closeModalBtn">إلغاء</button>
        <button class="btn btn-primary" id="saveEditBtn" style="font-weight:800;padding:7px 18px;box-shadow:0 2px 8px var(--primary-focus);">${getSvgIcon("check", 14)} حفظ التعديلات</button>
      </div>
    </div>
  </div>`;

  document.body.appendChild(overlay);

  // Odoo 20 Smart Stat Buttons Jump Handlers
  const scrollTarget = (sel) => {
    const el = overlay.querySelector(sel);
    if(el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const sjPay = overlay.querySelector('#smartJumpPayments');
  if(sjPay) sjPay.onclick = () => scrollTarget('#paymentsList');
  const sjParts = overlay.querySelector('#smartJumpParts');
  if(sjParts) sjParts.onclick = () => scrollTarget('#detailSparePartsList');
  const sjPhotos = overlay.querySelector('#smartJumpPhotos');
  if(sjPhotos) sjPhotos.onclick = () => scrollTarget('#detailPhotosGrid');
  const sjWar = overlay.querySelector('#smartJumpWarranty');
  if(sjWar) sjWar.onclick = () => scrollTarget('#eWarrantyMonths');
  const sjCust = overlay.querySelector('#smartJumpCustomer');
  if(sjCust) sjCust.onclick = () => {
    overlay.remove();
    state.currentSection = 'maintenance';
    state.tab = 'customers';
    state.custSearch = curName || (r.customer && r.customer.phone) || '';
    renderMain();
  };

  // Odoo 20 Interactive Clickable Chevron Statusbar Sync with #eStatus
  const syncChevronVisual = (statusVal) => {
    const stages = ['قيد الفحص','بانتظار موافقة العميل','بانتظار قطعة غيار','الصيانة','مكتمل','تم التسليم'];
    const idx = stages.indexOf(statusVal);
    overlay.querySelectorAll('#detailChevronStatusbar .odoo-chevron-step').forEach((btn, i) => {
      btn.classList.toggle('active', i === idx);
      btn.classList.toggle('done', idx > i);
    });
  };
  const eStatusSel = overlay.querySelector('#eStatus');
  if(eStatusSel){
    eStatusSel.addEventListener('change', () => {
      const cleanSt = eStatusSel.value.replace(/^[^\s]+\s/, '').trim();
      syncChevronVisual(cleanSt);
    });
  }
  overlay.querySelectorAll('#detailChevronStatusbar [data-chev-stage]').forEach(btn => {
    btn.onclick = () => {
      const targetStage = btn.dataset.chevStage;
      const curSt = eStatusSel ? eStatusSel.value.replace(/^[^\s]+\s/, '').trim() : r.status;
      if(targetStage === curSt) return;
      if(typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.canTransitionReceiptStatus === 'function'){
        if(!FinanceEngine.canTransitionReceiptStatus(curSt, targetStage)){
          showToast(`الانتقال المباشر من "${curSt}" إلى "${targetStage}" غير مسموح وفق دورة الصيانة`, 'warning', 3000);
          return;
        }
      }
      if(eStatusSel){
        const matchingOpt = Array.from(eStatusSel.options).find(o => o.value.replace(/^[^\s]+\s/, '').trim() === targetStage);
        if(matchingOpt){
          eStatusSel.value = matchingOpt.value;
          eStatusSel.dispatchEvent(new Event('change'));
          showToast(`تم تحديد المرحلة: ${targetStage} (اضغط حفظ التعديلات للاعتماد)`, 'info', 2200);
        }
      }
    };
  });

  // Odoo 20 Chatter Filter Tabs & Quick Internal Note Composer
  overlay.querySelectorAll('#detailChatterBox [data-chatter-filter]').forEach(tab => {
    tab.onclick = () => {
      const flt = tab.dataset.chatterFilter;
      overlay.querySelectorAll('#detailChatterBox [data-chatter-filter]').forEach(t => t.classList.toggle('active', t === tab));
      overlay.querySelectorAll('#detailChatterFeed .chatter-ev').forEach(ev => {
        if(ev.id === 'detailChatterNotesBlock' && !r.notes){
          ev.style.display = 'none';
          return;
        }
        ev.style.display = (flt === 'all' || ev.dataset.evCat === flt) ? '' : 'none';
      });
    };
  });
  const sendNoteBtn = overlay.querySelector('#detailChatterSendBtn');
  const noteInp = overlay.querySelector('#detailChatterNoteInp');
  const submitChatterNote = async () => {
    const txt = noteInp ? noteInp.value.trim() : '';
    if(!txt) return;
    const author = (state.user && state.user.name) || 'موظف';
    if (typeof appendChatterEvent === 'function') {
      appendChatterEvent(r, { cat: 'note', author, text: txt, pinned: false });
    } else {
      const stamp = new Date().toLocaleDateString('ar-EG') + ' ' + new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      const line = `[${stamp} — ${author}]: ${txt}`;
      r.notes = r.notes ? (r.notes + '\n' + line) : line;
    }
    r.updatedBy = author;
    r.updatedAt = new Date().toISOString();
    noteInp.value = '';
    try {
      await saveReceiptRemote(r);
      showToast('تم حفظ الملاحظة الداخلية في سجل النشاط', 'success', 2000);
      overlay.remove();
      openReceiptDetail(r);
    } catch(err){
      showToast('حُفظت الملاحظة محلياً (سيتم مزامنتها لاحقاً)', 'warning', 2200);
    }
  };
  if(sendNoteBtn) sendNoteBtn.onclick = submitChatterNote;
  if(noteInp){
    noteInp.onkeydown = (e) => {
      if(e.key === 'Enter'){ e.preventDefault(); submitChatterNote(); }
    };
  }

  // Schedule Activity, Complete Activity, Pin Chatter Note, Timer, Handoff, Outsource, Convert Time
  const schedActBtn = overlay.querySelector('#detailScheduleActBtn');
  if (schedActBtn && typeof openActivitySchedulerModal === 'function') {
    schedActBtn.onclick = () => openActivitySchedulerModal(r, () => { overlay.remove(); openReceiptDetail(r); });
  }
  overlay.querySelectorAll('.detail-chatter-act-done').forEach(btn => {
    btn.onclick = async () => {
      const target = (r.activities || []).find(a => a.id === btn.dataset.aid);
      if (target) {
        target.done = true;
        target.doneAt = new Date().toISOString();
        target.doneBy = (state.user && state.user.name) || 'موظف';
        if (typeof appendChatterEvent === 'function') {
          appendChatterEvent(r, { cat: 'activity', author: target.doneBy, text: `تم إنجاز النشاط: ${target.title}` });
        }
        await saveReceiptRemote(r);
        showToast('تم إغلاق النشاط بنجاح', 'success');
        overlay.remove();
        openReceiptDetail(r);
      }
    };
  });
  overlay.querySelectorAll('.detail-chatter-pin-btn').forEach(btn => {
    btn.onclick = async () => {
      const ev = (r.chatterEvents || []).find(e => e.id === btn.dataset.evid);
      if (ev) {
        ev.pinned = !ev.pinned;
        await saveReceiptRemote(r);
        showToast(ev.pinned ? 'تم تثبيت الملاحظة أعلى الإيصال' : 'تم إلغاء تثبيت الملاحظة', 'info', 1800);
        overlay.remove();
        openReceiptDetail(r);
      }
    };
  });
  const benchTimerBtn = overlay.querySelector('#detailBenchTimerBtn');
  if (benchTimerBtn && typeof toggleBenchTimer === 'function') {
    benchTimerBtn.onclick = () => toggleBenchTimer(r, () => { overlay.remove(); openReceiptDetail(r); });
  }
  const handoffBtn = overlay.querySelector('#detailHandoffBtn');
  if (handoffBtn && typeof openTechHandoffModal === 'function') {
    handoffBtn.onclick = () => openTechHandoffModal(r, () => { overlay.remove(); openReceiptDetail(r); });
  }
  const outsourceBtn = overlay.querySelector('#detailOutsourceBtn');
  if (outsourceBtn && typeof openOutsourceRepairModal === 'function') {
    outsourceBtn.onclick = () => openOutsourceRepairModal(r, () => { overlay.remove(); openReceiptDetail(r); });
  }
  const convertTimerBtn = overlay.querySelector('#detailConvertTimerBtn');
  if (convertTimerBtn) {
    convertTimerBtn.onclick = () => {
      const hourlyRate = Number((state.settings && state.settings.defaultHourlyLaborRate) || 150);
      const hrs = Math.max(0.25, Math.round((totalSessionMins / 60) * 4) / 4);
      const computedPrice = Math.round(hrs * hourlyRate);
      detailServiceItems.push({ desc: `أجور عمل فني (${totalSessionMins} دقيقة × ${hourlyRate} ج.م/ساعة)`, price: computedPrice });
      renderDetailServiceItems();
      recalcDetailFinances('serviceItem');
      showToast(`تمت إضافة بند خدمة بقيمة ${computedPrice.toLocaleString()} ج.م — اضغط حفظ للاعتماد`, 'success');
    };
  }

  function renderPaymentsList(){
    const box = overlay.querySelector('#paymentsList');
    const payments = getReceiptPayments(r);
    const rRefunds = (Array.isArray(r.refunds) && r.refunds.length > 0) ? r.refunds : (Number(r.refunded || 0) > 0 ? [{
      amount: Number(r.refunded),
      method: r.refundMethod || 'نقدي (كاش)',
      reason: r.refundReason || 'مبالغ مستردة',
      date: cleanDate(r.refundDate || r.updatedAt || r.date),
      by: r.updatedBy || 'كاشير'
    }] : []);

    if(!payments.length && !rRefunds.length){
      box.innerHTML = '<span style="color:var(--ink-secondary);">لا توجد دفعات أو مردودات مسجلة لهذا الإيصال بعد.</span>';
      return;
    }

    const payHtml = payments.map(p=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--line);">
      <span>
        <b class="mono" style="font-size:11.5px;color:var(--ink-secondary);">${cleanDate(p.Date)}</b>
        ${getPaymentMethodBadge(p.PaymentMethod || 'نقدي (كاش)')}
        ${p.Note?'— '+escapeHtml(p.Note):''}
        <span style="color:var(--slate-400);font-size:11px;">(${escapeHtml(p.By||'نظام')})</span>
      </span>
      <span class="mono" style="font-weight:800;color:var(--green-text);">${Number(p.Amount||0).toLocaleString()} ج.م</span>
    </div>`).join('');

    const refHtml = rRefunds.map(ref=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 8px;border-bottom:1px solid #fecaca;background:#fff5f5;margin:3px 0;border-radius:4px;">
      <span>
        <b class="mono" style="font-size:11.5px;color:#991b1b;">${cleanDate(ref.date)}</b>
        <span class="badge" style="background:#fee2e2;color:#b91c1c;font-size:10px;font-weight:bold;margin:0 4px;">استرداد نقدي ↩️</span>
        ${getPaymentMethodBadge(ref.method || 'نقدي (كاش)')}
        ${ref.reason ? '— ' + escapeHtml(ref.reason) : ''}
        <span style="color:#7f1d1d;font-size:11px;">(${escapeHtml(ref.by || 'كاشير')})</span>
      </span>
      <span class="mono" style="font-weight:800;color:#dc2626;">-${Number(ref.amount || 0).toLocaleString()} ج.م</span>
    </div>`).join('');

    box.innerHTML = payHtml + refHtml;
  }
  renderPaymentsList();

  // Detail Service Items Handling
  let detailServiceItems = Array.isArray(r.serviceItems) && r.serviceItems.length ? JSON.parse(JSON.stringify(r.serviceItems)) : [];
  if(!detailServiceItems.length && Number(r.cost || 0) > 0){
    detailServiceItems.push({ desc: (Array.isArray(r.faults) && r.faults.length ? r.faults.join('، ') : 'أجور وخدمات صيانة'), price: Number(r.cost) });
  }

  function renderDetailServiceItems(){
    const list = overlay.querySelector('#detailServiceItemsList');
    if(!list) return;
    if(!detailServiceItems.length){
      list.innerHTML = `
        <div style="text-align:center;padding:10px;background:var(--paper2);border-radius:var(--radius-xs);color:var(--ink-secondary);font-size:12px;">
          لا توجد بنود صيانة منفصلة مسجلة. اضغط <b>+ إضافة بند صيانة</b> لتفصيل بنود الصيانة وأسعارها.
        </div>`;
      return;
    }
    list.innerHTML = detailServiceItems.map((item, idx) => `
      <div style="display:flex;gap:8px;align-items:center;background:var(--paper2);padding:6px 8px;border-radius:var(--radius-xs);border:1px solid var(--line);">
        <span style="font-size:11.5px;color:var(--ink-secondary);font-weight:bold;width:20px;text-align:center;">${idx + 1}</span>
        <input type="text" class="detail-svc-desc" data-idx="${idx}" value="${escapeHtml(item.desc || '')}" placeholder="وصف بند الصيانة (مثلاً: تغيير شاشة، تنظيف باور، صيانة بوردة...)" style="flex:3;padding:6px 9px;font-size:12.5px;">
        <div style="display:flex;align-items:center;gap:4px;flex:1.5;">
          <input type="number" min="0" step="any" class="detail-svc-price" data-idx="${idx}" value="${item.price != null ? item.price : ''}" placeholder="السعر" style="width:100%;padding:6px 9px;font-size:12.5px;font-weight:bold;">
          <span style="font-size:11px;color:var(--ink-secondary);">ج.م</span>
        </div>
        <button type="button" class="btn btn-ghost btn-xs detail-svc-del-btn" data-idx="${idx}" title="حذف هذا البند" style="color:var(--red);padding:4px 8px;">&times;</button>
      </div>
    `).join('');

    attachDetailServiceItemEvents();
  }

  function attachDetailServiceItemEvents(){
    overlay.querySelectorAll('.detail-svc-desc').forEach(inp => {
      inp.oninput = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailServiceItems[idx]){
          detailServiceItems[idx].desc = e.target.value;
        }
      };
    });
    overlay.querySelectorAll('.detail-svc-price').forEach(inp => {
      inp.oninput = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailServiceItems[idx]){
          detailServiceItems[idx].price = parseFloat(toEngDigits(e.target.value)) || 0;
          recalcDetailFinances('serviceItem');
        }
      };
    });
    overlay.querySelectorAll('.detail-svc-del-btn').forEach(btn => {
      btn.onclick = (e) => {
        const idx = Number(btn.dataset.idx);
        detailServiceItems.splice(idx, 1);
        renderDetailServiceItems();
        recalcDetailFinances('serviceItem');
      };
    });
  }

  // Detail Spare Parts State
  let detailSpareParts = (Array.isArray(r.partsList) && r.partsList.length)
    ? JSON.parse(JSON.stringify(r.partsList))
    : [];

  function recalcDetailFinances(fromSource){
    const sumSvc = detailServiceItems.reduce((acc, cur) => acc + (parseFloat(toEngDigits(cur.price)) || 0), 0);
    const costInput = overlay.querySelector('#eCost');
    if(fromSource === 'serviceItem' && costInput){
      costInput.value = sumSvc;
    }
    const costVal = parseFloat(toEngDigits(costInput ? costInput.value : '0')) || 0;
    if(fromSource === 'costInput' && detailServiceItems.length === 1){
      detailServiceItems[0].price = costVal;
      const firstPriceInp = overlay.querySelector('.detail-svc-price[data-idx="0"]');
      if(firstPriceInp && String(firstPriceInp.value) !== String(costVal)){
        firstPriceInp.value = costVal;
      }
    }
    const otherVal = parseFloat(toEngDigits(overlay.querySelector('#eOtherAmount')?.value || '0')) || 0;

    // Tri-Mode Spare Parts Calculation (add bills customer; remove/recycle = 0 customer charge)
    const partsTotals = (typeof computeReceiptPartsTotals === 'function')
      ? computeReceiptPartsTotals(detailSpareParts)
      : {
        sellTotal: detailSpareParts.reduce((acc, cur) => {
          if (cur.opType === 'remove' || cur.opType === 'recycle') return acc;
          const sp = (cur.sellPrice != null && cur.sellPrice !== '') ? parseFloat(toEngDigits(cur.sellPrice)) : (parseFloat(toEngDigits(cur.costPrice || cur.purchasePrice)) || 0);
          return acc + ((isNaN(sp) ? 0 : sp) * (Number(cur.qty || 1)));
        }, 0),
        buyCostTotal: detailSpareParts.reduce((acc, cur) => {
          if (cur.opType === 'remove' || cur.opType === 'recycle') return acc;
          const cp = parseFloat(toEngDigits(cur.costPrice != null ? cur.costPrice : cur.purchasePrice)) || 0;
          return acc + (cp * (Number(cur.qty || 1)));
        }, 0),
        recycledValue: 0
      };
    const partsSellTotal = partsTotals.sellTotal;
    const partsCostTotal = partsTotals.buyCostTotal;
    r.partsCost = partsSellTotal;
    r.partsBuyCost = partsCostTotal;

    const partsCostInp = overlay.querySelector('#ePartsCost');
    if(partsCostInp) partsCostInp.value = partsSellTotal;

    const partsSellDisp = overlay.querySelector('#detailPartsSellTotalDisplay');
    if(partsSellDisp) partsSellDisp.innerText = `${partsSellTotal.toLocaleString()} ج.م`;
    const partsCostDisp = overlay.querySelector('#detailPartsCostTotalDisplay');
    if(partsCostDisp) partsCostDisp.innerText = partsCostTotal.toLocaleString();

    const partsBadge = overlay.querySelector('#detailPartsCountBadge');
    if(partsBadge) partsBadge.innerText = `${detailSpareParts.length} قطع`;

    const depositVal = Number(r.deposit || 0);
    const refundedVal = Number(r.refunded || 0);

    const otherDisplay = overlay.querySelector('#eOtherDisplay');
    if(otherDisplay) otherDisplay.value = otherVal;

    const isWarrantyChecked = Boolean(overlay.querySelector('#eIsUnderWarranty')?.checked);
    const absorbHint = overlay.querySelector('#eWarrantyAbsorbHint');
    if(absorbHint){
      absorbHint.style.display = isWarrantyChecked ? '' : 'none';
      absorbHint.textContent = `تكلفة ممتصة (5103): ${partsCostTotal.toLocaleString()} ج.م`;
    }

    const totalDue = isWarrantyChecked ? 0 : (costVal + partsSellTotal + otherVal);
    const effectivePaid = Math.max(0, depositVal - refundedVal);
    const currentRem = Math.max(0, (typeof round2 === 'function' ? round2(totalDue - effectivePaid) : (totalDue - effectivePaid)));

    const remInput = overlay.querySelector('#eRem');
    if(remInput) remInput.value = currentRem;

    const newPayAmt = overlay.querySelector('#newPayAmt');
    if(newPayAmt) newPayAmt.max = currentRem;
    const newPayHint = overlay.querySelector('#newPayAmtHint');
    if(newPayHint) newPayHint.innerHTML = `الحد الأقصى: <b class="mono">${currentRem}</b> ج.م`;
    const addPayBtn = overlay.querySelector('#addPayBtn');
    if(addPayBtn) addPayBtn.disabled = (currentRem <= 0);
  }

  function renderDetailSpareParts(){
    const list = overlay.querySelector('#detailSparePartsList');
    const summaryBox = overlay.querySelector('#detailPartsSummaryBox');
    if(!list) return;

    if(!detailSpareParts.length){
      list.innerHTML = `
        <div style="text-align:center;padding:12px;background:var(--paper2);border-radius:var(--radius-xs);color:var(--ink-secondary);font-size:12px;">
          لا توجد قطع غيار مسجلة لهذا الجهاز. اضغط <b>${getSvgIcon("package", 14)} إضافة من المخزن</b> لاختيار قطع من رصيد المحل، أو <b>+ قطعة خارجية يدوية</b>.
        </div>`;
      if(summaryBox) summaryBox.style.display = 'none';
      recalcDetailFinances();
      return;
    }

    if(summaryBox) summaryBox.style.display = 'flex';

    list.innerHTML = detailSpareParts.map((part, idx) => {
      const opType = part.opType || 'add';
      const invItem = part.itemId ? (state.inventory || []).find(x => x.ID === part.itemId) : null;
      const currentStock = invItem ? Number(invItem.Quantity || 0) : null;
      const stockBadge = opType === 'recycle'
        ? `<span class="badge" style="background:#dcfce7;color:#166534;font-size:10px;padding:2px 6px;">♻️ تدوير للمخزن</span>`
        : (opType === 'remove'
          ? `<span class="badge" style="background:#fef3c7;color:#92400e;font-size:10px;padding:2px 6px;">🔧 فك فقط</span>`
          : ((currentStock !== null)
            ? `<span class="badge" style="background:${currentStock > 0 ? '#dcfce7' : '#fee2e2'};color:${currentStock > 0 ? '#166534' : '#991b1b'};font-size:10.5px;padding:2px 6px;">مخزن: ${currentStock}</span>`
            : `<span class="badge" style="background:#f1f5f9;color:#475569;font-size:10.5px;padding:2px 6px;">قطعة خارجية</span>`));

      const partSellUnit = (part.sellPrice != null && part.sellPrice !== '') ? Number(part.sellPrice) : Number(part.costPrice || part.purchasePrice || 0);
      const partTotal = opType === 'add' ? (Number(part.qty || 1) * partSellUnit) : 0;

      return `
        <div style="display:flex;gap:6px;align-items:center;background:var(--paper2);padding:7px 10px;border-radius:var(--radius-xs);border:1px solid ${opType==='recycle'?'#86efac':(opType==='remove'?'#fde68a':'var(--line)')};flex-wrap:wrap;">
          <span style="font-size:11px;color:var(--ink-secondary);font-weight:bold;width:18px;text-align:center;">${idx + 1}</span>
          <select class="detail-part-optype" data-idx="${idx}" style="padding:4px 4px;font-size:11px;font-weight:800;max-width:108px;" title="نوع حركة القطعة (Odoo 20 Tri-Mode)">
            <option value="add" ${opType==='add'?'selected':''}>➕ تركيب (Add)</option>
            <option value="remove" ${opType==='remove'?'selected':''}>➖ فك (Remove)</option>
            <option value="recycle" ${opType==='recycle'?'selected':''}>♻️ تدوير (Recycle)</option>
          </select>
          <div style="flex:2.6;min-width:160px;display:flex;align-items:center;gap:5px;">
            <input type="text" class="detail-part-name" data-idx="${idx}" value="${escapeHtml(part.name || '')}" placeholder="اسم القطعة وموديلها..." style="flex:1;padding:5px 8px;font-size:12px;font-weight:700;">
            ${stockBadge}
          </div>
          <input type="text" class="detail-part-serial mono" data-idx="${idx}" value="${escapeHtml(part.partSerial || '')}" placeholder="سيريال/دفعة القطعة" style="width:115px;padding:4px 6px;font-size:11px;" title="سيريال القطعة لمطابقة الضمان">
          <div style="display:flex;align-items:center;gap:3px;min-width:85px;">
            <select class="detail-part-tier" data-idx="${idx}" style="padding:4px 3px;font-size:11px;font-weight:700;" title="جودة القطعة">
              ${['أصلي','وكالة','فرز أول','تجاري','مستعمل تقطيع'].map(tr => `<option value="${escapeHtml(tr)}" ${(part.qualityTier||'فرز أول')===tr?'selected':''}>${escapeHtml(tr)}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;align-items:center;gap:3px;width:68px;">
            <label style="font-size:10px;color:var(--ink-secondary);">كمية:</label>
            <input type="number" min="1" step="1" class="detail-part-qty" data-idx="${idx}" value="${part.qty || 1}" style="width:100%;padding:5px 4px;text-align:center;font-size:12px;font-weight:bold;">
          </div>
          ${opType === 'add' ? `
            <div style="display:flex;align-items:center;gap:3px;width:94px;">
              <label style="font-size:10px;color:var(--ink-secondary);">بيع:</label>
              <input type="number" min="0" step="any" class="detail-part-price" data-idx="${idx}" value="${partSellUnit}" placeholder="0" style="width:100%;padding:5px 4px;font-size:12px;font-weight:bold;color:var(--primary);">
            </div>
            <div style="display:flex;align-items:center;gap:3px;width:104px;">
              <select class="detail-part-warranty" data-idx="${idx}" style="width:100%;padding:4px 3px;font-size:11px;font-weight:700;">
                <option value="0" ${Number(part.warrantyDays) === 0 ? 'selected' : ''}>بدون ضمان</option>
                <option value="14" ${Number(part.warrantyDays) === 14 ? 'selected' : ''}>14 يوم تجربة</option>
                <option value="30" ${Number(part.warrantyDays) === 30 || !part.warrantyDays ? 'selected' : ''}>شهر (30 يوم)</option>
                <option value="90" ${Number(part.warrantyDays) === 90 ? 'selected' : ''}>3 أشهر</option>
                <option value="180" ${Number(part.warrantyDays) === 180 ? 'selected' : ''}>6 أشهر</option>
                <option value="365" ${Number(part.warrantyDays) === 365 ? 'selected' : ''}>سنة كاملة</option>
              </select>
            </div>
          ` : (opType === 'recycle' ? `
            <div style="display:flex;align-items:center;gap:3px;width:115px;">
              <label style="font-size:10px;color:#166534;">قيمة تقديرية:</label>
              <input type="number" min="0" step="any" class="detail-part-cost" data-idx="${idx}" value="${Number(part.costPrice || 0)}" placeholder="0" style="width:100%;padding:4px;font-size:11.5px;font-weight:700;color:#166534;">
            </div>
          ` : `
            <select class="detail-part-disp" data-idx="${idx}" style="padding:4px;font-size:11px;font-weight:700;">
              <option value="return_to_customer" ${(part.removeDisposition||'return_to_customer')==='return_to_customer'?'selected':''}>تسليم التالف للعميل</option>
              <option value="scrap" ${part.removeDisposition==='scrap'?'selected':''}>خردة / إعدام بالورشة</option>
            </select>
          `)}
          <div style="font-size:11.5px;font-weight:800;color:${opType==='add'?'var(--green)':'var(--ink-secondary)'};min-width:60px;text-align:left;">
            ${opType === 'add' ? `${partTotal.toLocaleString()} ج.م` : '0 ج.م'}
          </div>
          <button type="button" class="btn btn-ghost btn-xs detail-part-del-btn" data-idx="${idx}" title="حذف أو تحويل لمرتجع تالف RMA" style="color:var(--red);padding:4px 6px;">&times;</button>
        </div>
      `;
    }).join('');

    attachDetailSparePartEvents();
    recalcDetailFinances();
  }

  function attachDetailSparePartEvents(){
    overlay.querySelectorAll('.detail-part-name').forEach(inp => {
      inp.oninput = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailSpareParts[idx]) detailSpareParts[idx].name = e.target.value;
      };
    });
    overlay.querySelectorAll('.detail-part-qty').forEach(inp => {
      inp.onchange = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailSpareParts[idx]){
          detailSpareParts[idx].qty = Math.max(1, Number(e.target.value || 1));
          renderDetailSpareParts();
        }
      };
    });
    overlay.querySelectorAll('.detail-part-price').forEach(inp => {
      inp.oninput = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailSpareParts[idx]){
          detailSpareParts[idx].sellPrice = Number(e.target.value || 0);
          recalcDetailFinances();
        }
      };
    });
    overlay.querySelectorAll('.detail-part-tier').forEach(sel => {
      sel.onchange = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailSpareParts[idx]) detailSpareParts[idx].qualityTier = e.target.value;
      };
    });
    overlay.querySelectorAll('.detail-part-optype').forEach(sel => {
      sel.onchange = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailSpareParts[idx]){
          detailSpareParts[idx].opType = e.target.value;
          if(e.target.value !== 'add') detailSpareParts[idx].sellPrice = 0;
          renderDetailSpareParts();
        }
      };
    });
    overlay.querySelectorAll('.detail-part-serial').forEach(inp => {
      inp.oninput = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailSpareParts[idx]) detailSpareParts[idx].partSerial = e.target.value;
      };
    });
    overlay.querySelectorAll('.detail-part-cost').forEach(inp => {
      inp.oninput = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailSpareParts[idx]){
          detailSpareParts[idx].costPrice = Number(e.target.value || 0);
          recalcDetailFinances();
        }
      };
    });
    overlay.querySelectorAll('.detail-part-disp').forEach(sel => {
      sel.onchange = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailSpareParts[idx]) detailSpareParts[idx].removeDisposition = e.target.value;
      };
    });
    overlay.querySelectorAll('.detail-part-warranty').forEach(sel => {
      sel.onchange = (e) => {
        const idx = Number(e.target.dataset.idx);
        if(detailSpareParts[idx]) detailSpareParts[idx].warrantyDays = Number(e.target.value);
      };
    });
    overlay.querySelectorAll('.detail-part-del-btn').forEach(btn => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.idx);
        const removed = detailSpareParts[idx];
        if(!removed) return;
        const doRemove = async (dest) => {
          if(dest === 'restock' && removed.isStockDeducted && removed.itemId && (removed.opType || 'add') === 'add'){
            try {
              const rRes = await adjustInventoryQtyRemote(removed.itemId, Number(removed.qty || 1));
              removed.isStockDeducted = false;
              if(rRes && (rRes.queued || rRes.offline)){
                showToast(`تمت جدولة إعادة ${removed.qty} من (${removed.name}) في طابور المزامنة`, 'warning');
              } else {
                showToast(`تمت إعادة ${removed.qty} من (${removed.name}) إلى رصيد المخزن`, 'info');
              }
            } catch(err){
              console.error('Restock failed on part remove:', err);
              showToast(`تعذرت إعادة (${removed.name}) للمخزن — لم يتم حذف البند`, 'error');
              return;
            }
          } else if (dest === 'rma') {
            removed._removedAsRma = true;
            if (typeof appendChatterEvent === 'function') {
              appendChatterEvent(r, { cat: 'comm', author: (state.user && state.user.name) || 'نظام', text: `تم تحويل القطعة (${removed.name}) إلى صندوق التالف / مرتجع مورد (DOA/RMA) دون إعادتها للمخزن السليم.` });
            }
            showToast(`تم تحويل (${removed.name}) لصندوق التالف ومرتجعات الموردين (RMA)`, 'warning');
          }
          detailSpareParts.splice(idx, 1);
          renderDetailSpareParts();
        };
        if((removed.opType || 'add') === 'add' && (removed.isStockDeducted || removed.itemId) && typeof openPartRemoveOrRmaModal === 'function'){
          openPartRemoveOrRmaModal(removed, r, doRemove);
        } else {
          await doRemove('restock');
        }
      };
    });
  }

  renderDetailServiceItems();
  renderDetailSpareParts();

  const addSvcBtn = overlay.querySelector('#detailAddServiceItemBtn');
  if(addSvcBtn){
    addSvcBtn.onclick = () => {
      detailServiceItems.push({ desc: '', price: 0 });
      renderDetailServiceItems();
      const lastDesc = overlay.querySelector(`.detail-svc-desc[data-idx="${detailServiceItems.length - 1}"]`);
      if(lastDesc) lastDesc.focus();
    };
  }

  const addInvPartBtn = overlay.querySelector('#detailAddInventoryPartBtn');
  if(addInvPartBtn){
    addInvPartBtn.onclick = () => {
      openInventoryPartPickerModal((item) => {
        const existing = detailSpareParts.find(p => p.itemId === item.ID);
        if(existing){
          existing.qty = Number(existing.qty || 1) + 1;
          showToast(`تم زيادة كمية (${item.Name}) إلى ${existing.qty} `, 'info');
        } else {
          const partWarrantyMonths = Number(item.WarrantyMonths || 0);
          const partWarrantyDays = partWarrantyMonths * 30;
          detailSpareParts.push({
            id: 'part_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            itemId: item.ID,
            barcode: item.Barcode || '',
            name: item.Name,
            qty: 1,
            costPrice: Number(item.PurchasePrice || 0),
            sellPrice: Number(item.SellPrice || item.PurchasePrice || 0),
            warrantyDays: partWarrantyDays,
            isStockDeducted: false
          });

          if(partWarrantyMonths > 0){
            const wM = overlay.querySelector('#eWarrantyMonths');
            const wE = overlay.querySelector('#eWarrantyEnd');
            if(wM && (!wM.value || Number(wM.value) < partWarrantyMonths)){
              let matched = Array.from(wM.options).some(opt => Number(opt.value) === partWarrantyMonths);
              if(!matched){
                const opt = document.createElement('option');
                opt.value = String(partWarrantyMonths);
                opt.textContent = `${partWarrantyMonths} شهور (ضمان القطعة)`;
                wM.appendChild(opt);
              }
              wM.value = String(partWarrantyMonths);
              if(wE && typeof computeWarrantyEndDate === 'function'){
                wE.value = computeWarrantyEndDate(r.date || new Date().toISOString().slice(0,10), partWarrantyMonths);
              }
            }
          }

          showToast(`تمت إضافة (${item.Name}) بنجاح`, 'success');
        }
        renderDetailSpareParts();
      });
    };
  }

  const addCustomPartBtn = overlay.querySelector('#detailAddCustomPartBtn');
  if(addCustomPartBtn){
    addCustomPartBtn.onclick = () => {
      detailSpareParts.push({
        id: 'part_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        itemId: '',
        barcode: '',
        name: '',
        qty: 1,
        costPrice: 0,
        sellPrice: 0,
        warrantyDays: 0,
        isStockDeducted: false
      });
      renderDetailSpareParts();
      const lastPartName = overlay.querySelector(`.detail-part-name[data-idx="${detailSpareParts.length - 1}"]`);
      if(lastPartName) lastPartName.focus();
    };
  }

  const reqRfqBtn = overlay.querySelector('#detailRequestPartRfqBtn');
  if(reqRfqBtn && typeof openPartRfqModal === 'function'){
    reqRfqBtn.onclick = () => openPartRfqModal(null, r, () => { overlay.remove(); openReceiptDetail(r); });
  }

  const eCostInp = overlay.querySelector('#eCost');
  if(eCostInp) eCostInp.oninput = () => recalcDetailFinances('costInput');
  const eOtherInp = overlay.querySelector('#eOtherAmount');
  if(eOtherInp) eOtherInp.oninput = () => recalcDetailFinances('otherInput');
  const eWarChk = overlay.querySelector('#eIsUnderWarranty');
  if(eWarChk) eWarChk.onchange = () => recalcDetailFinances('warrantyToggle');

  const custApprBtn = overlay.querySelector('#detailCustomerApprovalBtn');
  if(custApprBtn){
    custApprBtn.onclick = ()=>{
      openCustomerApprovalModal(r, (newAppr)=>{
        showToast('تم تسجيل وتحديث موافقة العميل بنجاح', 'success');
        overlay.remove();
        openReceiptDetail(r);
      });
    };
  }

  const wMonthsInp = overlay.querySelector('#eWarrantyMonths');
  const wEndInp = overlay.querySelector('#eWarrantyEnd');
  if(wMonthsInp && wEndInp){
    wMonthsInp.onchange = ()=>{
      const m = Number(wMonthsInp.value || 0);
      if(m <= 0){
        wEndInp.value = '';
      } else {
        wEndInp.value = typeof computeWarrantyEndDate === 'function' ? computeWarrantyEndDate(r.date, m) : '';
      }
    };
  }

  // Detail Photos (Intake & Delivery) State & Handlers
  let detailPhotos = Array.isArray(r.photos) && r.photos.length 
    ? JSON.parse(JSON.stringify(r.photos)) 
    : (Array.isArray(r.devices) ? r.devices.flatMap(x => x.photos || []) : []);
  let currentPhotoFilterStage = 'all';

  function renderDetailPhotosGallery(){
    const grid = overlay.querySelector('#detailPhotosGrid');
    const badge = overlay.querySelector('#detailPhotosCountBadge');
    if(badge) badge.innerText = `${detailPhotos.length} صور`;
    if(!grid) return;

    let filtered = detailPhotos;
    if(currentPhotoFilterStage === 'intake'){
      filtered = detailPhotos.filter(p => p.stage !== 'delivery');
    } else if(currentPhotoFilterStage === 'delivery'){
      filtered = detailPhotos.filter(p => p.stage === 'delivery');
    }

    renderDevicePhotosThumbnails(filtered, grid, {
      canDelete: true,
      onChanged: () => {
        const remainingIds = new Set(filtered.map(p => p.id || p.url));
        detailPhotos = detailPhotos.filter(p => {
          const inThisStage = (currentPhotoFilterStage === 'all') ||
            (currentPhotoFilterStage === 'intake' && p.stage !== 'delivery') ||
            (currentPhotoFilterStage === 'delivery' && p.stage === 'delivery');
          if(inThisStage){
            return remainingIds.has(p.id || p.url);
          }
          return true;
        });
        if(badge) badge.innerText = `${detailPhotos.length} صور`;
      }
    });
  }

  overlay.querySelectorAll('.photo-filter-tab').forEach(tab => {
    tab.onclick = () => {
      currentPhotoFilterStage = tab.dataset.stage;
      overlay.querySelectorAll('.photo-filter-tab').forEach(t => {
        if(t.dataset.stage === currentPhotoFilterStage){
          t.className = 'btn btn-xs btn-blue photo-filter-tab';
        } else {
          t.className = 'btn btn-xs btn-ghost photo-filter-tab';
        }
      });
      renderDetailPhotosGallery();
    };
  });

  const detCamInp = overlay.querySelector('#detailCameraInput');
  const detGalInp = overlay.querySelector('#detailGalleryInput');
  const detCamBtn = overlay.querySelector('#detailAddPhotoCameraBtn');
  const detGalBtn = overlay.querySelector('#detailAddPhotoGalleryBtn');

  async function handleDetailFilesSelected(files){
    if(!files || !files.length) return;
    if(detailPhotos.length >= 6){
      showToast('⚠️ الحد الأقصى للصور هو 6 صور للجهاز الواحد', 'warning');
      return;
    }
    const stage = overlay.querySelector('#detailPhotoStageSelect')?.value || 'intake';
    const angle = overlay.querySelector('#detailPhotoAngleSelect')?.value || 'عام';
    const badge = overlay.querySelector('#detailPhotosCountBadge');
    if(badge) badge.innerText = 'جارٍ الضغط والرفع...';
    try {
      let added = 0;
      for(let i = 0; i < files.length; i++){
        if(detailPhotos.length >= 6){
          showToast('تم الوصول للحد الأقصى (6 صور) وتجاوز الصور الإضافية', 'info');
          break;
        }
        const file = files[i];
        if(!file.type.startsWith('image/')) continue;
        const compressedUrl = await compressImageFile(file, 900, 900, 0.72);
        const photoId = 'p_' + Date.now() + '_' + Math.floor(Math.random() * 10000);

        // Save to durable local IndexedDB
        savePhotoToIndexedDB(photoId, compressedUrl);

        let finalUrl = compressedUrl;
        let driveInfo = null;
        let backupStatus = 'local_only';
        if(navigator.onLine){
          driveInfo = await uploadPhotoToServer(compressedUrl, r.receiptNumber || 'rec', file.name || 'photo.jpg');
          if(driveInfo && driveInfo.url){
            finalUrl = driveInfo.url;
            backupStatus = 'synced';
          } else {
            backupStatus = 'failed';
          }
        }

        detailPhotos.push({
          id: photoId,
          url: finalUrl,
          thumb: compressedUrl,
          fileId: driveInfo ? driveInfo.fileId : null,
          backupStatus,
          angle: angle,
          stage: stage,
          timestamp: new Date().toISOString()
        });
        added++;
      }
      if(added > 0){
        const unsynced = detailPhotos.filter(p => p.backupStatus && p.backupStatus !== 'synced').length;
        if(unsynced > 0){
          showToast(`تم حفظ ${added} صور محلياً فقط (${unsynced} غير مرفوعة على Google Drive)`, 'warning');
        } else {
          showToast(`تمت إضافة ${added} صور موثقة ورفعها بنجاح`, 'success');
        }
      }
      renderDetailPhotosGallery();
    } catch(err){
      showToast('خطأ أثناء معالجة الصور: ' + err.message, 'error');
      renderDetailPhotosGallery();
    }
  }

  if(detCamBtn && detCamInp){
    detCamBtn.onclick = () => detCamInp.click();
    detCamInp.onchange = (e) => handleDetailFilesSelected(e.target.files);
  }
  if(detGalBtn && detGalInp){
    detGalBtn.onclick = () => detGalInp.click();
    detGalInp.onchange = (e) => handleDetailFilesSelected(e.target.files);
  }

  renderDetailPhotosGallery();

  let currentEditDevIdx = 0;
  const hasMultipleDevices = Array.isArray(r.devices) && r.devices.length > 1;

  function syncCurrentDevToDom(idx){
    const dev = (hasMultipleDevices && r.devices[idx]) ? r.devices[idx] : r.device;
    if(!dev) return;
    const catInp = overlay.querySelector('#eCat');
    if(catInp) catInp.value = dev.category || '';
    const brandInp = overlay.querySelector('#eBrand');
    if(brandInp) brandInp.value = (dev.brand === 'أخرى' ? dev.brandOther : dev.brand) || '';
    const modelInp = overlay.querySelector('#eModel');
    if(modelInp) modelInp.value = dev.model || '';
    const passInp = overlay.querySelector('#ePassword');
    if(passInp) passInp.value = dev.password || '';
    const notesInp = overlay.querySelector('#eFaultNotes');
    if(notesInp) notesInp.value = (hasMultipleDevices ? dev.faultNotes : r.faultNotes) || '';

    // Update chips
    const devFaults = hasMultipleDevices ? (dev.faults || []) : (r.faults || []);
    overlay.querySelectorAll('#editFaultChips .chip').forEach(c => {
      const f = c.dataset.f;
      if(devFaults.includes(f)) c.classList.add('sel');
      else c.classList.remove('sel');
    });

    // Update active tab styling & badges
    overlay.querySelectorAll('.detail-dev-tab-btn').forEach(btn => {
      const bIdx = Number(btn.dataset.didx);
      const bDev = r.devices[bIdx] || {};
      const bSt = bDev.status || r.status || 'قيد الفحص';
      const bDel = bSt === 'تم التسليم';
      const bStCls = (STATUSES.find(s=>s.v===bSt)||{}).cls || 'st-check';
      const bBrand = bDev.brand === 'أخرى' ? bDev.brandOther : (bDev.brand || '');
      const bTitle = `${bDev.category || 'جهاز'} ${bBrand} ${bDev.model || ''}`.trim() || `جهاز #${bIdx+1}`;

      btn.className = `btn btn-xs ${bIdx === idx ? 'btn-primary' : 'btn-ghost'} detail-dev-tab-btn`;
      btn.innerHTML = `<span>${bDel ? '✅' : '🔧'} ${escapeHtml(bTitle)}</span><span class="status-badge ${bStCls}" style="font-size:9.5px;padding:1px 5px;">${escapeHtml(bSt)}</span>`;
    });

    // Render active device delivery banner
    const bannerEl = overlay.querySelector('#activeDevStatusBanner');
    if(bannerEl && hasMultipleDevices){
      const dSt = dev.status || r.status || 'قيد الفحص';
      const isDel = dSt === 'تم التسليم';
      const stCls = (STATUSES.find(s=>s.v===dSt)||{}).cls || 'st-check';
      if(isDel){
        bannerEl.innerHTML = `
          <div style="background:#ecfdf5;border:1px solid #10b981;border-radius:var(--radius-sm);padding:8px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div>
              <div style="color:#047857;font-weight:700;font-size:12px;">✅ تم تسليم هذا الجهاز للعميل</div>
              <div style="color:#065f46;font-size:11px;">
                ${dev.deliveredAt ? `تاريخ التسليم: ${new Date(dev.deliveredAt).toLocaleDateString('ar-EG')}` : ''}
                ${dev.deliveredBy ? ` • المسؤول: ${escapeHtml(dev.deliveredBy)}` : ''}
                ${dev.deliveryNotes ? ` • ملاحظات: ${escapeHtml(dev.deliveryNotes)}` : ''}
              </div>
            </div>
            <button type="button" class="btn btn-xs btn-ghost" style="color:var(--red);border-color:var(--red);" id="activeDevRevertBtn">
              تراجع عن تسليم هذا الجهاز
            </button>
          </div>
        `;
        const revBtn = bannerEl.querySelector('#activeDevRevertBtn');
        if(revBtn){
          revBtn.onclick = async () => {
            const ok = await openConfirmModal({
              title: 'تراجع عن تسليم جهاز',
              message: 'هل أنت متأكد من التراجع عن تسليم هذا الجهاز وإعادته للورشة؟',
              confirmText: 'نعم، إعادة للورشة',
              confirmClass: 'btn-danger',
              icon: 'refresh'
            });
            if(!ok) return;
            dev.status = 'مكتمل';
            dev.deliveredAt = '';
            dev.deliveredBy = '';
            dev.deliveryNotes = '';
            if(typeof computeReceiptOverallStatus === 'function'){
              r.status = computeReceiptOverallStatus(r);
            }
            if(r.status === 'مكتمل' && !r.completedAt) r.completedAt = new Date().toISOString();
            syncCurrentDevToDom(idx);
            showToast('تم التراجع عن تسليم الجهاز — اضغط حفظ لتأكيد التعديل', 'info');
          };
        }
      } else {
        bannerEl.innerHTML = `
          <div style="background:#f0fdf4;border:1px dashed #22c55e;border-radius:var(--radius-sm);padding:8px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div>
              <div style="font-size:12px;color:#15803d;font-weight:700;">
                📦 تسليم مستقل: يمكنك تسليم هذا الجهاز للعميل الآن مع إمكانية تحصيل دفعة نقدية
              </div>
              <div style="font-size:11px;color:#166534;">
                حالة هذا الجهاز الحالية: <span class="status-badge ${stCls}">${escapeHtml(dSt)}</span>
              </div>
            </div>
            <button type="button" class="btn btn-xs btn-primary" id="activeDevDeliverBtn" style="background:#16a34a;border-color:#16a34a;font-weight:700;">
              تسليم هذا الجهاز للعميل
            </button>
          </div>
        `;
        const delBtn = bannerEl.querySelector('#activeDevDeliverBtn');
        if(delBtn){
          delBtn.onclick = () => {
            saveDomToCurrentDev(idx);
            if(typeof window.openDeliverDeviceModalDirect === 'function'){
              window.openDeliverDeviceModalDirect(r.id || r.receiptNumber, r.receiptNumber, idx);
            }
          };
        }
      }
    }
  }

  function saveDomToCurrentDev(idx){
    if(!hasMultipleDevices) return;
    const dev = r.devices[idx];
    if(!dev) return;
    dev.category = (overlay.querySelector('#eCat')?.value || '').trim();
    dev.brand = (overlay.querySelector('#eBrand')?.value || '').trim();
    dev.model = (overlay.querySelector('#eModel')?.value || '').trim();
    dev.password = (overlay.querySelector('#ePassword')?.value || '').trim();
    dev.faultNotes = (overlay.querySelector('#eFaultNotes')?.value || '').trim();
    // Preserve existing accessories & per-device photos on tab switch
    if(dev.accessories == null) dev.accessories = '';
  }

  if(hasMultipleDevices){
    overlay.querySelectorAll('.detail-dev-tab-btn').forEach(btn => {
      btn.onclick = () => {
        saveDomToCurrentDev(currentEditDevIdx);
        currentEditDevIdx = Number(btn.dataset.didx);
        syncCurrentDevToDom(currentEditDevIdx);
      };
    });
    syncCurrentDevToDom(0);
  }

  overlay.querySelectorAll('#editFaultChips .chip').forEach(c=>{
    c.onclick = ()=>{
      const f = c.dataset.f;
      if(hasMultipleDevices && r.devices[currentEditDevIdx]){
        const dev = r.devices[currentEditDevIdx];
        if(!Array.isArray(dev.faults)) dev.faults = [];
        const idx = dev.faults.indexOf(f);
        if(idx > -1) dev.faults.splice(idx, 1);
        else dev.faults.push(f);
      } else {
        if(!Array.isArray(r.faults)) r.faults = [];
        const idx = r.faults.indexOf(f);
        if(idx > -1) r.faults.splice(idx, 1);
        else r.faults.push(f);
      }
      c.classList.toggle('sel');
    };
  });

  const closeDetBtn = overlay.querySelector('#closeDetailBtn');
  if(closeDetBtn) closeDetBtn.onclick = ()=>overlay.remove();
  const closeModBtn = overlay.querySelector('#closeModalBtn');
  if(closeModBtn) closeModBtn.onclick = ()=>overlay.remove();

  const detailAiDiagBtn = overlay.querySelector('#detailAiDiagBtn');
  if(detailAiDiagBtn) detailAiDiagBtn.onclick = () => openAiDiagnosisModal(r);

  const detailConfirmWaBtn = overlay.querySelector('#detailConfirmWaSentBtn');
  if(detailConfirmWaBtn && typeof confirmLastWaNotificationSent === 'function'){
    detailConfirmWaBtn.onclick = () => {
      confirmLastWaNotificationSent(r.id);
      const waLine = overlay.querySelector('#detailWaChatterLine');
      if(waLine && typeof formatWaLastNotificationLine === 'function'){
        waLine.innerHTML = `<span>${formatWaLastNotificationLine(r.id)}</span>`;
      }
      showToast('تم تأكيد إرسال رسالة واتساب بنجاح', 'success');
    };
  }

  function collectEdits(){
    const selectedTitle = (overlay.querySelector('#eTitle')?.value || '').trim();
    const rawNameVal = overlay.querySelector('#eName').value.trim();
    const parsedName = parseCustomerTitleAndName(rawNameVal);
    r.customer.title = selectedTitle || parsedName.title || '';
    r.customer.name = (parsedName.title && !selectedTitle) ? parsedName.name : (parsedName.name || rawNameVal);
    r.CustomerTitle = r.customer.title;
    r.CustomerName = r.customer.name;
    r.customer.phone = overlay.querySelector('#ePhone').value.trim();
    r.CustomerPhone = r.customer.phone;

    if(hasMultipleDevices){
      saveDomToCurrentDev(currentEditDevIdx);
      r.password = (r.devices[0] && r.devices[0].password) || '';
      r.faults = Array.from(new Set(r.devices.flatMap(x => x.faults || [])));
      r.faultNotes = (r.devices[0] && r.devices[0].faultNotes) || '';
    } else {
      r.device.category = overlay.querySelector('#eCat').value.trim();
      r.device.brand = overlay.querySelector('#eBrand').value.trim();
      r.device.model = overlay.querySelector('#eModel').value.trim();
      r.device.password = (overlay.querySelector('#ePassword')?.value || '').trim();
      r.password = r.device.password;
      r.faultNotes = overlay.querySelector('#eFaultNotes').value.trim();
    }

    r.technician = overlay.querySelector('#eTech').value;
    const formStatus = overlay.querySelector('#eStatus').value.replace(/^[^\s]+\s/, '');
    if(hasMultipleDevices){
      if(formStatus === 'تم التسليم'){
        r.devices.forEach(d => {
          d.status = 'تم التسليم';
          if(!d.deliveredAt) d.deliveredAt = new Date().toISOString();
        });
        r.status = 'تم التسليم';
      } else {
        // Respect manual status dropdown changes if not partially delivered
        const computed = (typeof computeReceiptOverallStatus === 'function') ? computeReceiptOverallStatus(r) : formStatus;
        r.status = (computed === 'تسليم جزئي') ? computed : formStatus;
      }
    } else {
      r.status = formStatus;
    }
    if(r.status === 'مكتمل' && initialStatus !== 'مكتمل' && !r.completedAt){
      r.completedAt = new Date().toISOString();
    }
    r.photos = detailPhotos;
    // Isolate per-device photos on multi-device receipts instead of overwriting one device with flattened photos
    if(!hasMultipleDevices && Array.isArray(r.devices) && r.devices.length === 1){
      r.devices[0].photos = detailPhotos;
    }
    r.serviceItems = detailServiceItems.filter(it => (it.desc && it.desc.trim()) || Number(it.price) > 0);
    r.partsList = detailSpareParts;
    const pTotals = (typeof computeReceiptPartsTotals === 'function')
      ? computeReceiptPartsTotals(detailSpareParts)
      : {
        sellTotal: detailSpareParts.reduce((sum, p) => (p.opType === 'remove' || p.opType === 'recycle') ? sum : sum + (((p.sellPrice != null && p.sellPrice !== '') ? Number(p.sellPrice) : Number(p.costPrice || p.purchasePrice || 0)) * Number(p.qty || 1)), 0),
        buyCostTotal: detailSpareParts.reduce((sum, p) => (p.opType === 'remove' || p.opType === 'recycle') ? sum : sum + (Number(p.costPrice != null ? p.costPrice : p.purchasePrice || 0) * Number(p.qty || 1)), 0)
      };
    r.partsCost = pTotals.sellTotal;
    r.partsBuyCost = pTotals.buyCostTotal;
    r.partsUsed = detailSpareParts.map(p => `${p.name} (x${p.qty||1})${p.opType==='recycle'?' [تدوير]':(p.opType==='remove'?' [فك]':'')}`).join('، ');
    r.otherAccountDesc = (overlay.querySelector('#eOtherDesc')?.value || '').trim();
    r.otherAccountAmount = parseFloat(toEngDigits(overlay.querySelector('#eOtherAmount')?.value || '0')) || 0;
    r.cost = parseFloat(toEngDigits(overlay.querySelector('#eCost')?.value || '0')) || 0;
    r.binLocation = (overlay.querySelector('#eBinLocation')?.value || '').trim();
    r.priority = overlay.querySelector('#ePriority')?.value || 'normal';
    r.team = overlay.querySelector('#eRepairTeam')?.value || '';
    r.estimatedHours = Math.max(0.5, Number(overlay.querySelector('#eEstHours')?.value) || 2);
    r.isUnderWarranty = Boolean(overlay.querySelector('#eIsUnderWarranty')?.checked);
    // Collect Technical Bench Log
    const benchLogObj = {
      boardCode: (overlay.querySelector('#eBenchBoard')?.value || '').trim(),
      psuBefore: (overlay.querySelector('#eBenchPsuBefore')?.value || '').trim(),
      psuAfter: (overlay.querySelector('#eBenchPsuAfter')?.value || '').trim(),
      shortedRail: (overlay.querySelector('#eBenchRail')?.value || '').trim(),
      icReplaced: (overlay.querySelector('#eBenchIc')?.value || '').trim(),
      biosFirmware: (overlay.querySelector('#eBenchBios')?.value || '').trim(),
      actionTaken: (overlay.querySelector('#eBenchAction')?.value || '').trim()
    };
    if(r.device) r.device.benchLog = benchLogObj;
    if(Array.isArray(r.devices) && r.devices[currentEditDevIdx]) r.devices[currentEditDevIdx].benchLog = benchLogObj;
    const wMonthsVal = Number(overlay.querySelector('#eWarrantyMonths')?.value != null ? overlay.querySelector('#eWarrantyMonths').value : 0);
    r.warrantyMonths = wMonthsVal;
    r.warrantyEnd = wMonthsVal > 0 ? (overlay.querySelector('#eWarrantyEnd')?.value || '') : '';
    if(wMonthsVal > 0){
      r.warranty = `${wMonthsVal} شهور ضد عيوب الصناعة`;
    } else {
      r.warranty = 'بدون ضمان';
    }
    r.updatedBy = state.user.name;
    r.updatedAt = new Date().toISOString();
  }

  const runSaveEdit = async (skipApprovalCheck = false, skipQcCheck = false, skipDeliveryProtocol = false) => {
    collectEdits();

    const _canTransition = (typeof window !== 'undefined' && typeof window.canTransitionReceiptStatus === 'function')
      ? window.canTransitionReceiptStatus
      : ((typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.canTransitionReceiptStatus === 'function') ? FinanceEngine.canTransitionReceiptStatus : null);
    if(r.status !== initialStatus && _canTransition && !_canTransition(initialStatus, r.status)){
      showToast(`انتقال غير مسموح به من «${initialStatus}» إلى «${r.status}» حسب سياسة الصيانة`, 'warning');
      return;
    }

    // التحقق: منع التحويل إلى الصيانة أو مكتمل أو تم التسليم بدون توثيق موافقة العميل
    if(!skipApprovalCheck && (r.status === 'الصيانة' || r.status === 'مكتمل' || r.status === 'تم التسليم') && (!r.customerApproval || !r.customerApproval.approved)){
      openCustomerApprovalModal(r, async (appr)=>{
        recordAuditLog('اعتماد موافقة العميل', 'صيانة', `تم تسجيل موافقة العميل (${appr.approverName}) عبر [${appr.channel}] بتكلفة ${appr.approvedCost} ج.م للإيصال #${r.receiptNumber}`, r.id);
        showToast('تم تسجيل موافقة العميل بنجاح، جاري استكمال الحفظ...', 'info');
        await runSaveEdit(true, skipQcCheck, skipDeliveryProtocol);
      }, ()=>{
        showToast(`لا يمكن تحويل الجهاز إلى «${r.status}» دون توثيق موافقة العميل المعتمدة`, 'warning');
      });
      return;
    }

    // بوابة فحص الجودة الإلزامية قبل التحويل إلى «مكتمل» (Post-Repair QC Gate)
    if(!skipQcCheck && r.status === 'مكتمل' && initialStatus !== 'مكتمل' && (!r.qcReport || !r.qcReport.passed) && typeof openPostRepairQcModal === 'function'){
      openPostRepairQcModal(r, async () => {
        await runSaveEdit(true, true, skipDeliveryProtocol);
      }, () => {
        showToast('لم يتم اعتماد فحص الجودة — أُلغي تحويل الإيصال إلى مكتمل', 'info');
      });
      return;
    }

    // بروتوكول التسليم الآمن + مسح كلمة المرور + بدء الضمان من تاريخ التسليم الفعلي
    if(!skipDeliveryProtocol && r.status === 'تم التسليم' && initialStatus !== 'تم التسليم' && typeof openSecureDeliveryProtocolModal === 'function'){
      openSecureDeliveryProtocolModal(r, async () => {
        await runSaveEdit(true, true, true);
      });
      return;
    }

    // Record Field Audit Diffs & Stage Transition History
    if(typeof computeReceiptFieldDiffs === 'function' && typeof appendChatterEvent === 'function'){
      const diffs = computeReceiptFieldDiffs(initialReceiptSnap, r);
      diffs.forEach(d => {
        appendChatterEvent(r, {
          cat: 'diff',
          author: (state.user && state.user.name) || 'نظام',
          text: `تعديل ${d.label}: ${d.from} ← ${d.to}`
        });
      });
    }
    if(r.status !== initialStatus && typeof recordReceiptStageTransition === 'function'){
      recordReceiptStageTransition(r, r.status, (state.user && state.user.name) || 'نظام');
    }
    if(r.status === 'تم التسليم' && initialStatus !== 'تم التسليم'){
      if(typeof wipeReceiptCredentialsOnDelivery === 'function') wipeReceiptCredentialsOnDelivery(r);
      if(typeof anchorWarrantyFromDelivery === 'function') anchorWarrantyFromDelivery(r);
    }

    // Tri-Mode Inventory Sync (add -> deduct, remove -> skip, recycle -> add to recycled warehouse)
    let stockFailed = 0;
    for(const p of detailSpareParts){
      const opType = p.opType || 'add';
      if(opType === 'add' && p.itemId && !p.isStockDeducted){
        try {
          await adjustInventoryQtyRemote(p.itemId, -Number(p.qty || 1));
          p.isStockDeducted = true;
        } catch(e){
          stockFailed++;
          console.warn('Error deducting stock for part:', p.name, e);
        }
      } else if(opType === 'recycle' && !p.isStockDeducted){
        try {
          if(p.itemId){
            await adjustInventoryQtyRemote(p.itemId, Number(p.qty || 1));
          } else if(typeof saveInventoryItemRemote === 'function'){
            const recItem = {
              ID: 'rec_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
              Name: (p.name || 'قطعة تقطيع') + ' (تدوير)',
              Category: 'صيانة',
              Warehouse: 'قطع مستعملة / تدوير',
              Quantity: Number(p.qty || 1),
              MinQty: 0,
              PurchasePrice: Number(p.costPrice || 0),
              SellPrice: Number(p.sellPrice || p.costPrice || 0),
              Barcode: p.partSerial || ('RCY-' + Date.now().toString().slice(-5)),
              Notes: `تدوير من إيصال #${r.receiptNumber}`
            };
            if(Array.isArray(state.inventory)) state.inventory.push(recItem);
            await saveInventoryItemRemote(recItem);
            p.itemId = recItem.ID;
          }
          p.isStockDeducted = true;
        } catch(e){
          stockFailed++;
          console.warn('Error recycling part into stock:', p.name, e);
        }
      }
    }
    // Note: removed parts were already explicitly handled via Safe Restock vs RMA modal during deletion,
    // so we do NOT blindly restock removed DOA parts here!
    if(stockFailed > 0){
      showToast(`تحذير: تعذرت مزامنة رصيد المخزن لـ (${stockFailed}) قطعة غيار`, 'warning');
    }

    const totalDue = (typeof getReceiptTotalDue === 'function') ? getReceiptTotalDue(r) : (Number(r.cost||0) + Number(r.partsCost||0) + Number(r.otherAccountAmount||0));
    const totalPaid = Number(r.deposit||0);

    if(totalDue > 0 && totalPaid > totalDue){
      const refundDue = totalPaid - totalDue - Number(r.refunded || 0);
      if(refundDue > 0){
        showToast(`تنبيه: المبلغ المدفوع (${totalPaid.toLocaleString()} ج.م) أكبر من التكلفة المطلوبة (${totalDue.toLocaleString()} ج.م). متبقي للعميل رصيد استرداد: ${refundDue.toLocaleString()} ج.م.`, 'warning');
      }
    }

    const remainingNow = (typeof getReceiptRemaining === 'function') ? getReceiptRemaining(r) : Math.max(0, totalDue - Math.max(0, totalPaid - Number(r.refunded||0)));
    const statusChanged = (initialStatus !== r.status);

    if(r.status === 'تم التسليم' && remainingNow > 0){
      promptDeliveryRemainingPayment(r, remainingNow, async (shouldPay, payMethodName)=>{
        const prevStatus = r.status;
        const prevDeposit = Number(r.deposit || 0);
        const prevPaid = r.paid;
        const totalCostDue = (typeof getReceiptTotalDue === 'function') ? getReceiptTotalDue(r) : (Number(r.cost||0) + Number(r.partsCost||0) + Number(r.otherAccountAmount||0));
        const depositBefore = Math.min(totalCostDue, prevDeposit);
        const remainingDebt = Math.max(0, totalCostDue - depositBefore);

        if(shouldPay){
          r.deposit = prevDeposit + remainingNow;
          r.paid = true;
        }

        r.updatedBy = (state.user && state.user.name) || 'نظام';
        r.updatedAt = new Date().toISOString();
        r._localModifiedAt = Date.now();

        let anyQueued = false;
        try {
          // Single source of AR truth: postReceiptDeliveryRevenue debits 1103 & clears 2102
          await postReceiptDeliveryRevenue(r, depositBefore, remainingDebt);
          if(shouldPay){
            const pRes = await savePaymentRemote(r.id, remainingNow, 'سداد المتبقي عند التسليم', payMethodName || 'نقدي (كاش)');
            if(pRes && (pRes.queued || pRes.offline)) anyQueued = true;
            if(typeof refreshPayments === 'function') await refreshPayments();
          }
          const rRes = await saveReceiptRemote(r);
          if(rRes && (rRes.queued || rRes.offline)) anyQueued = true;
        } catch(err){
          r.status = prevStatus;
          r.deposit = prevDeposit;
          r.paid = prevPaid;
          console.error('Delivery save error:', err);
          showToast('تعذر حفظ تسليم الجهاز: ' + (err.message || err), 'error');
          return;
        }

        const targetId = String(r.id || '');
        const targetNum = String(r.receiptNumber || '');
        const idx = (state.receipts || []).findIndex(x => x && (
          (targetId && (String(x.id) === targetId || String(x.receiptNumber) === targetId)) ||
          (targetNum && (String(x.id) === targetNum || String(x.receiptNumber) === targetNum))
        ));
        if(idx > -1) state.receipts[idx] = r;
        setCache('receipts', state.receipts);
        if(typeof safeLocalStorageSet === 'function') safeLocalStorageSet('microerp_cache_receipts', state.receipts);
        if(typeof markReceiptOptimisticallyUpdated === 'function'){
          markReceiptOptimisticallyUpdated(r.id || r.receiptNumber, 'تم التسليم');
        }

        overlay.remove();
        if(typeof window.updateReceiptStatusDOM === 'function'){
          window.updateReceiptStatusDOM(r.id || r.receiptNumber, 'تم التسليم');
        }
        if(typeof window.updateArchiveListOnly === 'function'){
          window.updateArchiveListOnly();
        } else if(typeof renderMain === 'function' && state.currentSection === 'maintenance'){
          renderMain();
        }

        if(anyQueued){
          showToast('تم تسجيل التسليم في طابور المزامنة (بانتظار الاتصال بالخادم)', 'warning');
        } else {
          showToast(shouldPay ? `✅ تم سداد ${remainingNow.toLocaleString()} ج.م وتسليم الجهاز بنجاح` : '✅ تم تسليم الجهاز بنجاح (المتبقي آجل)', 'success');
        }
        if(initialStatus !== 'تم التسليم'){
          setTimeout(()=>{ openWhatsappStatusNotificationModal(r, 'تم التسليم'); }, 350);
        }
      });
      return;
    }

    r.updatedBy = (state.user && state.user.name) || 'نظام';
    r.updatedAt = new Date().toISOString();
    r._localModifiedAt = Date.now();

    let saveRes = null;
    try {
      if(r.status === 'تم التسليم' && initialStatus !== 'تم التسليم' && typeof postReceiptDeliveryRevenue === 'function'){
        const depBefore = Math.min(totalDue, Number(r.deposit || 0));
        await postReceiptDeliveryRevenue(r, depBefore, Math.max(0, totalDue - depBefore));
      }
      saveRes = await saveReceiptRemote(r);
    } catch(err){
      console.error('Receipt save error:', err);
      showToast('تعذر حفظ تعديلات الإيصال: ' + (err.message || err), 'error');
      return;
    }

    const targetId = String(r.id || '');
    const targetNum = String(r.receiptNumber || '');
    const idx = (state.receipts || []).findIndex(x => x && (
      (targetId && (String(x.id) === targetId || String(x.receiptNumber) === targetId)) ||
      (targetNum && (String(x.id) === targetNum || String(x.receiptNumber) === targetNum))
    ));
    if(idx > -1) state.receipts[idx] = r; else if(Array.isArray(state.receipts)) state.receipts.push(r);
    setCache('receipts', state.receipts);
    if(typeof safeLocalStorageSet === 'function') safeLocalStorageSet('microerp_cache_receipts', state.receipts);
    if(typeof markReceiptOptimisticallyUpdated === 'function'){
      markReceiptOptimisticallyUpdated(r.id || r.receiptNumber, r.status);
    }

    recordAuditLog('تعديل إيصال صيانة', 'صيانة', `تم تعديل بيانات الإيصال #${r.receiptNumber}`, r.id);

    overlay.remove();
    if(saveRes && (saveRes.queued || saveRes.offline)){
      showToast('تم حفظ تعديلات الإيصال في طابور المزامنة (بانتظار الاتصال)', 'warning');
    } else {
      showToast('✅ تم حفظ وتحديث بيانات الإيصال بنجاح', 'success');
    }

    if(typeof window.updateReceiptStatusDOM === 'function'){
      window.updateReceiptStatusDOM(r.id || r.receiptNumber, r.status);
    }
    if(typeof window.updateArchiveListOnly === 'function'){
      window.updateArchiveListOnly();
    } else if(typeof renderMain === 'function' && state.currentSection === 'maintenance'){
      renderMain();
    }

    if(statusChanged){
      setTimeout(()=>{ openWhatsappStatusNotificationModal(r, r.status); }, 350);
    }
  };
  overlay.querySelector('#saveEditBtn').onclick = () => runSaveEdit(false);

  let isAddPaySubmitting = false;
  overlay.querySelector('#addPayBtn').onclick = async ()=>{
    if(isAddPaySubmitting) return;
    const addPayBtn = overlay.querySelector('#addPayBtn');
    const amt = parseFloat(toEngDigits(overlay.querySelector('#newPayAmt')?.value || '0')) || 0;
    const note = overlay.querySelector('#newPayNote').value.trim();
    const payMethodInp = overlay.querySelector('#newPayMethod');
    const chosenMethod = payMethodInp ? payMethodInp.value : 'نقدي (كاش)';
    if(!amt || amt<=0){ showToast('أدخل مبلغاً صحيحاً', 'error'); return; }

    const totalDue = (typeof getReceiptTotalDue === 'function') ? getReceiptTotalDue(r) : (Number(r.cost||0) + Number(r.partsCost||0) + Number(r.otherAccountAmount||0));
    const remainingBefore = (typeof getReceiptRemaining === 'function') ? getReceiptRemaining(r) : Math.max(0, totalDue - Number(r.deposit||0) + Number(r.refunded||0));

    // منع دفع مبلغ أكبر من حساب الجهاز المتبقي نهائياً
    if(amt > remainingBefore){
      showToast(`عفواً: لا يمكن دفع مبلغ (${amt.toLocaleString()} ج.م) أكبر من الحساب المتبقي (${remainingBefore.toLocaleString()} ج.م)`, 'error');
      const payInp = overlay.querySelector('#newPayAmt');
      if(payInp){
        payInp.value = remainingBefore;
        payInp.focus();
      }
      return;
    }

    isAddPaySubmitting = true;
    if(addPayBtn){ addPayBtn.disabled = true; addPayBtn.textContent = 'جارٍ التسجيل...'; }

    // إذا كانت الدفعة تغطي المبلغ المتبقي بالكامل والحالة لم تسلم بعد
    if(amt >= remainingBefore && r.status !== 'تم التسليم'){
      promptPaymentDeliveryStatus(r, amt, async (shouldDeliver, payMethodName)=>{
        try{
          const methodToUse = chosenMethod || payMethodName || 'نقدي (كاش)';
          const depBefore = Math.min(totalDue, Number(r.deposit || 0));
          const pRes = await savePaymentRemote(r.id, amt, note || (shouldDeliver ? 'سداد المتبقي عند التسليم' : 'سداد الدفعة المتبقية'), methodToUse);
          r.deposit = Number(r.deposit||0) + amt;
          if(r.deposit >= totalDue) r.paid = true;
          if(shouldDeliver){
            r.status = 'تم التسليم';
            if(typeof postReceiptDeliveryRevenue === 'function'){
              await postReceiptDeliveryRevenue(r, depBefore, Math.max(0, totalDue - depBefore));
            }
          }
          r.updatedBy = state.user ? state.user.name : 'نظام';
          r.updatedAt = new Date().toISOString();

          const rRes = await saveReceiptRemote(r);
          await refreshPayments();
          overlay.remove();
          if((pRes && (pRes.queued || pRes.offline)) || (rRes && (rRes.queued || rRes.offline))){
            showToast('تم تسجيل السداد في طابور المزامنة (بانتظار الاتصال)', 'warning');
          } else {
            showToast(shouldDeliver ? 'تم سداد كامل المبلغ وتحديث الحالة إلى تم التسليم' : 'تم سداد كامل المبلغ وتحديث الحسابات بنجاح', 'success');
          }
          renderMain();
        }catch(e){
          showToast('تعذر تسجيل الدفعة: ' + (e.message || e), 'error');
          isAddPaySubmitting = false;
          if(addPayBtn){ addPayBtn.disabled = false; addPayBtn.textContent = 'تسجيل دفعة'; }
        }
      });
      return;
    }

    try{
      const pRes = await savePaymentRemote(r.id, amt, note, chosenMethod);
      r.deposit = Number(r.deposit||0) + amt;
      if(r.deposit >= totalDue) r.paid = true;
      const newRem = (typeof getReceiptRemaining === 'function') ? getReceiptRemaining(r) : Math.max(0, totalDue - Math.max(0, Number(r.deposit||0) - Number(r.refunded||0)));
      const remInp = overlay.querySelector('#eRem');
      if(remInp) remInp.value = newRem;
      const depInp = overlay.querySelector('#eDeposit');
      if(depInp) depInp.value = r.deposit;
      overlay.querySelector('#newPayAmt').value = '';
      overlay.querySelector('#newPayNote').value = '';
      const rRes = await saveReceiptRemote(r);
      renderPaymentsList();
      await refreshPayments();
      if((pRes && (pRes.queued || pRes.offline)) || (rRes && (rRes.queued || rRes.offline))){
        showToast('تم تسجيل الدفعة في طابور المزامنة (بانتظار الاتصال)', 'warning');
      } else {
        showToast('تم تسجيل الدفعة بنجاح', 'success');
      }
      renderMain();
    }catch(e){
      showToast('تعذر تسجيل الدفعة: ' + (e.message || e), 'error');
    }finally{
      isAddPaySubmitting = false;
      if(addPayBtn){ addPayBtn.disabled = false; addPayBtn.textContent = 'تسجيل دفعة'; }
    }
  };

  let isPayBtnSubmitting = false;
  const payBtn = overlay.querySelector('#payBtn');
  if(payBtn) payBtn.onclick = async ()=>{
    if(isPayBtnSubmitting) return;
    const totalDue = (typeof getReceiptTotalDue === 'function') ? getReceiptTotalDue(r) : (Number(r.cost||0) + Number(r.partsCost||0) + Number(r.otherAccountAmount||0));
    const remainingNow = (typeof getReceiptRemaining === 'function') ? getReceiptRemaining(r) : Math.max(0, totalDue - Math.max(0, Number(r.deposit||0) - Number(r.refunded||0)));
    if(remainingNow <= 0){
      showToast('الإيصال مسدد بالكامل بالفعل', 'info');
      return;
    }

    isPayBtnSubmitting = true;
    payBtn.disabled = true;
    payBtn.textContent = 'جارٍ السداد...';

    promptPaymentDeliveryStatus(r, remainingNow, async (shouldDeliver, payMethodName)=>{
      try{
        const depBefore = Math.min(totalDue, Number(r.deposit || 0));
        const pRes = await savePaymentRemote(r.id, remainingNow, shouldDeliver ? 'سداد المتبقي عند التسليم' : 'سداد المتبقي بالكامل', payMethodName || 'نقدي (كاش)');
        r.deposit = Number(r.deposit||0) + remainingNow;
        r.paid = true;
        if(shouldDeliver){
          r.status = 'تم التسليم';
          if(typeof postReceiptDeliveryRevenue === 'function'){
            await postReceiptDeliveryRevenue(r, depBefore, Math.max(0, totalDue - depBefore));
          }
        } else if(r.status === 'قيد الفحص' || r.status === 'الصيانة'){
          r.status = 'مكتمل';
          if(!r.completedAt) r.completedAt = new Date().toISOString();
        }
        r.updatedBy = state.user ? state.user.name : 'نظام';
        r.updatedAt = new Date().toISOString();

        const rRes = await saveReceiptRemote(r);
        await refreshPayments();
        overlay.remove();
        if((pRes && (pRes.queued || pRes.offline)) || (rRes && (rRes.queued || rRes.offline))){
          showToast('تم تسجيل السداد في طابور المزامنة (بانتظار الاتصال)', 'warning');
        } else {
          showToast(shouldDeliver ? 'تم سداد المتبقي بالكامل وتحديث الحالة إلى "تم التسليم"' : 'تم سداد المتبقي بنجاح وتحديث الحسابات', 'success');
        }
        renderMain();
      }catch(e){
        showToast('تعذر إتمام السداد: ' + (e.message || e), 'error');
        payBtn.disabled = false;
        payBtn.textContent = 'سداد المتبقي';
        isPayBtnSubmitting = false;
      }
    });
  };

  const convInvBtn = overlay.querySelector('#convertReceiptToInvoiceBtn');
  if(convInvBtn) convInvBtn.onclick = ()=>{ overlay.remove(); convertReceiptToInvoice(r.id); };

  const invBtn = overlay.querySelector('#invBtn');
  if(invBtn) invBtn.onclick = ()=>{ overlay.remove(); openReceiptPrint(r,'invoice'); };
  
  const woBtn = overlay.querySelector('#workOrderBtn');
  if(woBtn) woBtn.onclick = ()=>{ overlay.remove(); openReceiptPrint(r,'workorder'); };

  const cardRefundBtn = overlay.querySelector('#detailCardRefundBtn');
  if(cardRefundBtn) cardRefundBtn.onclick = ()=>{ overlay.remove(); if(typeof openReceiptRefundModal==='function') openReceiptRefundModal(r.id || r.receiptNumber, r.receiptNumber); };

  const actRefundBtn = overlay.querySelector('#detailRefundActionBtn');
  if(actRefundBtn) actRefundBtn.onclick = ()=>{ overlay.remove(); if(typeof openReceiptRefundModal==='function') openReceiptRefundModal(r.id || r.receiptNumber, r.receiptNumber); };

  const costEstBtn = overlay.querySelector('#detailCostEstimateBtn');
  if(costEstBtn) costEstBtn.onclick = ()=>{ overlay.remove(); openCostEstimateModal(r); };

  const detWaNotifyBtn = overlay.querySelector('#detailWaNotifyBtn');
  if(detWaNotifyBtn) detWaNotifyBtn.onclick = ()=>{ overlay.remove(); openWhatsappChoice(r); };

  const detStickerBtn = overlay.querySelector('#detailStickerBtn');
  if(detStickerBtn) detStickerBtn.onclick = ()=>{ overlay.remove(); openStickerPrint(r); };

  const detStickerOptsBtn = overlay.querySelector('#detailStickerOptsBtn');
  if(detStickerOptsBtn) detStickerOptsBtn.onclick = ()=>{ overlay.remove(); openStickerPrint(r, true); };

  const reIntakeBtn = overlay.querySelector('#reIntakeDeviceDetailBtn');
  if(reIntakeBtn) reIntakeBtn.onclick = ()=>{ overlay.remove(); openReIntakeDeviceModal(r); };

  const histReIntakeBtn = overlay.querySelector('#historyReIntakeBtn');
  if(histReIntakeBtn) histReIntakeBtn.onclick = ()=>{ overlay.remove(); openReIntakeDeviceModal(r); };

  overlay.querySelectorAll('.view-hist-receipt-btn').forEach(b => {
    b.onclick = ()=>{
      const targetId = b.dataset.histid;
      const targetNum = b.dataset.histnum;
      const target = findReceiptByIdOrNum(targetId || targetNum);
      if(target){
        overlay.remove();
        openReceiptDetail(target);
      } else {
        showToast('لم يتم العثور على الإيصال المطلوب', 'error');
      }
    };
  });
  } catch(err){
    console.error('openReceiptDetail error:', err);
    showToast('حدث خطأ أثناء فتح الإيصال: ' + (err.message || err), 'error');
  }
}
