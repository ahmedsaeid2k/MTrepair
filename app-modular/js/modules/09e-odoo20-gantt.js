/* ============================================================
   microERP — Odoo 20 Technician Capacity Gantt Planning View
   File: app-modular/js/modules/09e-odoo20-gantt.js
   Provides:
   - Weekly / Biweekly visual schedule across Technicians + Unassigned lane
   - Per-day workload capacity bars (Green <80%, Amber 80-100%, Red >100%)
   - Drag-and-drop reassignment across technician lanes & delivery dates
   - Instant Undo Toast rollback + Split-View preview on click
   ============================================================ */

(function initOdoo20Gantt() {
  'use strict';

  const GANTT_STATE = {
    offsetDays: 0,
    spanDays: 7
  };

  function _isoAddDays(baseDate, delta) {
    const d = new Date(baseDate.getTime());
    d.setDate(d.getDate() + delta);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function _todayIso() {
    return (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10);
  }

  function _getTechCapacity(techName) {
    const profiles = (typeof state !== 'undefined' && state && state.settings && state.settings.techProfiles) || {};
    const prof = profiles[techName];
    return (prof && Number(prof.dailyHours) > 0) ? Number(prof.dailyHours) : 8;
  }

  function _getReceiptScheduledDate(r) {
    const raw = r.deliveryDate || r.expectedDate || r.date || r.receivedAt || _todayIso();
    const s = String(raw).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : _todayIso();
  }

  function renderOdooMaintenanceGantt(list) {
    const today = _todayIso();
    const startBase = new Date();
    startBase.setHours(12, 0, 0, 0);
    startBase.setDate(startBase.getDate() + GANTT_STATE.offsetDays);

    const days = [];
    const arDayNames = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
    for (let i = 0; i < GANTT_STATE.spanDays; i++) {
      const iso = _isoAddDays(startBase, i);
      const dt = new Date(iso + 'T12:00:00');
      days.push({
        iso,
        dayName: arDayNames[dt.getDay()] || '',
        shortDate: iso.slice(5),
        isToday: iso === today
      });
    }

    const activeList = (Array.isArray(list) ? list : []).filter(r => {
      const st = r && r.status;
      return st && st !== 'تم التسليم' && st !== 'ملغي' && st !== 'رفض العميل' && st !== 'تعذرت الصيانة';
    });

    const techs = Array.isArray(state.technicians) ? state.technicians : [];
    const lanes = [
      { key: '', label: 'غير مسند (بانتظار التوزيع)', capacity: 16, isUnassigned: true },
      ...techs.map(t => ({ key: t, label: t, capacity: _getTechCapacity(t), isUnassigned: false }))
    ];

    const extraTechs = new Set();
    activeList.forEach(r => {
      if (r.technician && !techs.includes(r.technician)) extraTechs.add(r.technician);
    });
    extraTechs.forEach(t => lanes.push({ key: t, label: t, capacity: _getTechCapacity(t), isUnassigned: false }));

    const daySet = new Set(days.map(d => d.iso));

    return `
      <div class="mpro-gantt-wrap" data-archive-view="1">
        <div class="mpro-gantt-toolbar">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <b style="font-size:13px;color:var(--ink);display:inline-flex;align-items:center;gap:5px;">${getSvgIcon('calendar', 15)} مخطط طاقة الفنيين والجدولة (Odoo 20 Gantt)</b>
            <span class="badge" style="background:var(--paper2);color:var(--ink-secondary);font-size:10.5px;">اسحب أي جهاز لتغيير الفني أو موعد التسليم</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-ghost btn-xs" id="ganttPrevBtn">‹ السابق</button>
            <button type="button" class="btn btn-ghost btn-xs" id="ganttTodayBtn">اليوم</button>
            <button type="button" class="btn btn-ghost btn-xs" id="ganttNextBtn">التالي ›</button>
            <div class="view-mode-toggle" style="margin-right:4px;">
              <button type="button" class="view-mode-btn ${GANTT_STATE.spanDays === 7 ? 'active' : ''}" id="ganttSpan7Btn">أسبوع (7 أيام)</button>
              <button type="button" class="view-mode-btn ${GANTT_STATE.spanDays === 14 ? 'active' : ''}" id="ganttSpan14Btn">أسبوعان (14 يوم)</button>
            </div>
          </div>
        </div>

        <div class="mpro-gantt-scroll">
          <table class="mpro-gantt-table">
            <thead>
              <tr>
                <th class="mpro-gantt-lane-head">الفني / السعة اليومية</th>
                ${days.map(d => `
                  <th class="mpro-gantt-day-head ${d.isToday ? 'is-today' : ''}">
                    <div>${d.dayName}</div>
                    <div class="mono" style="font-size:10.5px;">${d.shortDate}</div>
                  </th>
                `).join('')}
              </tr>
            </thead>
            <tbody>
              ${lanes.map(lane => {
                const laneItems = activeList.filter(r => (lane.isUnassigned ? !r.technician : r.technician === lane.key));
                const laneTotalHours = laneItems.reduce((s, r) => s + (Number(r.estimatedHours) || 2), 0);
                return `
                  <tr>
                    <td class="mpro-gantt-lane-cell ${lane.isUnassigned ? 'is-unassigned' : ''}">
                      <div style="font-weight:800;font-size:12px;color:var(--ink);">${escapeHtml(lane.label)}</div>
                      <div style="font-size:10.5px;color:var(--ink-secondary);margin-top:2px;">
                        ${laneItems.length} جهاز • <span class="mono">${laneTotalHours}س</span>
                        ${!lane.isUnassigned ? ` (سعة ${lane.capacity}س/يوم)` : ''}
                      </div>
                    </td>
                    ${days.map((d, dIdx) => {
                      const cellItems = laneItems.filter(r => {
                        const sched = _getReceiptScheduledDate(r);
                        if (daySet.has(sched)) return sched === d.iso;
                        // Place overdue / earlier items into the first visible column
                        return dIdx === 0 && sched < days[0].iso;
                      });
                      const usedHours = cellItems.reduce((s, r) => s + (Number(r.estimatedHours) || 2), 0);
                      const ratio = lane.capacity > 0 ? usedHours / lane.capacity : 0;
                      const capColor = ratio > 1 ? '#dc2626' : (ratio >= 0.8 ? '#d97706' : '#059669');
                      const capPct = Math.min(100, Math.round(ratio * 100));
                      return `
                        <td class="mpro-gantt-cell ${d.isToday ? 'is-today' : ''}" data-gantt-tech="${escapeHtml(lane.key)}" data-gantt-date="${escapeHtml(d.iso)}">
                          ${!lane.isUnassigned && usedHours > 0 ? `
                            <div class="mpro-gantt-cap-bar" title="الحمل: ${usedHours}س / ${lane.capacity}س (${capPct}%)">
                              <div style="width:${capPct}%;background:${capColor};height:100%;border-radius:3px;"></div>
                            </div>
                          ` : ''}
                          <div class="mpro-gantt-bars">
                            ${cellItems.map(r => {
                              const rId = escapeHtml(String(r.id || r.receiptNumber));
                              const rNum = escapeHtml(String(r.receiptNumber || r.id));
                              const hrs = Number(r.estimatedHours) || 2;
                              const pCls = r.priority === 'vip' ? 'prio-vip' : (r.priority === 'urgent' ? 'prio-urgent' : '');
                              const devName = r.device ? `${r.device.brand === 'أخرى' ? r.device.brandOther : (r.device.brand || '')} ${r.device.model || ''}`.trim() : '';
                              return `
                                <div class="mpro-gantt-bar ${pCls}" draggable="true" data-gantt-rid="${rId}" data-gantt-rnum="${rNum}" title="#${rNum} — ${escapeHtml(devName)} (${hrs}س) — ${escapeHtml(r.status || '')}">
                                  <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                                    <b class="mono" style="font-size:10.5px;">#${rNum}</b>
                                    <span class="mono" style="font-size:9.5px;opacity:0.85;">${hrs}س</span>
                                  </div>
                                  <div style="font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(devName || 'جهاز')}</div>
                                  ${r.binLocation ? `<div class="mono" style="font-size:9px;opacity:0.8;">رف: ${escapeHtml(r.binLocation)}</div>` : ''}
                                </div>
                              `;
                            }).join('')}
                          </div>
                        </td>
                      `;
                    }).join('')}
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function attachOdooGanttHandlers(rootEl, onUpdated) {
    if (!rootEl) return;
    const prevBtn = rootEl.querySelector('#ganttPrevBtn');
    const todayBtn = rootEl.querySelector('#ganttTodayBtn');
    const nextBtn = rootEl.querySelector('#ganttNextBtn');
    const span7 = rootEl.querySelector('#ganttSpan7Btn');
    const span14 = rootEl.querySelector('#ganttSpan14Btn');

    if (prevBtn) prevBtn.onclick = () => { GANTT_STATE.offsetDays -= GANTT_STATE.spanDays; if (onUpdated) onUpdated(); };
    if (todayBtn) todayBtn.onclick = () => { GANTT_STATE.offsetDays = 0; if (onUpdated) onUpdated(); };
    if (nextBtn) nextBtn.onclick = () => { GANTT_STATE.offsetDays += GANTT_STATE.spanDays; if (onUpdated) onUpdated(); };
    if (span7) span7.onclick = () => { GANTT_STATE.spanDays = 7; if (onUpdated) onUpdated(); };
    if (span14) span14.onclick = () => { GANTT_STATE.spanDays = 14; if (onUpdated) onUpdated(); };

    let dragId = '';
    let dragNum = '';

    rootEl.querySelectorAll('.mpro-gantt-bar').forEach(bar => {
      bar.onclick = (e) => {
        e.stopPropagation();
        if (typeof openReceiptSplitPreview === 'function') {
          openReceiptSplitPreview(bar.dataset.ganttRid || bar.dataset.ganttRnum);
        }
      };
      bar.ondragstart = (e) => {
        dragId = bar.dataset.ganttRid || '';
        dragNum = bar.dataset.ganttRnum || '';
        bar.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', dragId || dragNum);
        }
      };
      bar.ondragend = () => {
        bar.classList.remove('dragging');
        rootEl.querySelectorAll('.mpro-gantt-cell.drag-over').forEach(c => c.classList.remove('drag-over'));
      };
    });

    rootEl.querySelectorAll('.mpro-gantt-cell').forEach(cell => {
      cell.ondragover = (e) => {
        e.preventDefault();
        cell.classList.add('drag-over');
      };
      cell.ondragleave = (e) => {
        if (!cell.contains(e.relatedTarget)) cell.classList.remove('drag-over');
      };
      cell.ondrop = async (e) => {
        e.preventDefault();
        cell.classList.remove('drag-over');
        const targetTech = cell.dataset.ganttTech || '';
        const targetDate = cell.dataset.ganttDate || '';
        const rId = dragId || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
        if (!rId || !targetDate) return;
        const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(rId, dragNum) : null;
        if (!rec) return;

        const prevTech = rec.technician || '';
        const prevDate = rec.deliveryDate || '';
        if (prevTech === targetTech && prevDate === targetDate) return;

        rec.technician = targetTech;
        if (rec.device) rec.device.technician = targetTech;
        rec.deliveryDate = targetDate;
        rec.updatedAt = new Date().toISOString();
        rec.updatedBy = (state.user && state.user.name) || 'نظام';

        if (typeof appendChatterEvent === 'function') {
          appendChatterEvent(rec, {
            cat: 'diff',
            author: rec.updatedBy,
            text: `جدولة جانت: الفني (${prevTech || 'غير مسند'} ← ${targetTech || 'غير مسند'}) | الموعد (${prevDate || '-'} ← ${targetDate})`
          });
        }
        if (onUpdated) onUpdated();
        try {
          await saveReceiptRemote(rec);
          if (typeof showUndoToast === 'function') {
            showUndoToast(`تمت جدولة #${rec.receiptNumber} (${targetTech || 'غير مسند'} — ${targetDate})`, async () => {
              rec.technician = prevTech;
              if (rec.device) rec.device.technician = prevTech;
              rec.deliveryDate = prevDate;
              await saveReceiptRemote(rec);
              if (onUpdated) onUpdated();
              showToast('تم التراجع عن إعادة الجدولة', 'info', 2000);
            });
          } else {
            showToast(`تمت جدولة #${rec.receiptNumber} بنجاح`, 'success');
          }
        } catch (err) {
          rec.technician = prevTech;
          rec.deliveryDate = prevDate;
          if (onUpdated) onUpdated();
          showToast('تعذر حفظ الجدولة: ' + ((err && err.message) || err), 'error');
        }
      };
    });
  }

  window.renderOdooMaintenanceGantt = renderOdooMaintenanceGantt;
  window.attachOdooGanttHandlers = attachOdooGanttHandlers;
})();
