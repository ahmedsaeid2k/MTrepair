/* ============================================================
   microERP — Odoo 20 Interactive Calendar & Schedule Side Panel
   File: app-modular/js/modules/09d-odoo20-calendar.js
   Features:
   - Monthly scheduling calendar for Maintenance delivery dates,
     CCTV service visits, and Maintenance contract renewals
   - Unscheduled / Active side panel with Drag-and-Drop onto any day
   - Reschedule existing events by dragging between calendar days
   - Instant remote persistence + Undo Toast rollback
   ============================================================ */

(function initOdoo20Calendar() {
  'use strict';

  const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const AR_DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

  function pad2(n) { return String(n).padStart(2, '0'); }
  function toIsoDate(y, m0, d) { return `${y}-${pad2(m0 + 1)}-${pad2(d)}`; }

  function collectCalendarEvents(scopeFilter) {
    const events = [];
    const unscheduled = [];
    const todayIso = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10);

    // 1. Maintenance Receipts
    if ((scopeFilter === 'all' || scopeFilter === 'maintenance') && (typeof canUserAccessSection !== 'function' || canUserAccessSection('maintenance'))) {
      (state.receipts || []).forEach(r => {
        if (!r || r.status === 'تم التسليم' || r.status === 'ملغي' || r.status === 'رفض العميل') return;
        const cName = (typeof extractCustomerName === 'function') ? extractCustomerName(r) : ((r.customer && r.customer.name) || 'عميل');
        const rNum = String(r.receiptNumber || r.id || '');
        const deliv = cleanDate(r.deliveryDate || '');
        const item = {
          uid: 'rcpt::' + (r.id || rNum),
          kind: 'maintenance',
          id: String(r.id || rNum),
          receiptNumber: rNum,
          date: deliv,
          title: `#${rNum} ${cName}`,
          sub: `${(r.device && r.device.brand) || ''} ${(r.device && r.device.model) || ''} • ${r.status || ''}`.trim(),
          tone: (deliv && deliv < todayIso && r.status !== 'مكتمل') ? 'red' : (r.status === 'مكتمل' ? 'green' : 'primary'),
          raw: r
        };
        if (deliv && /^\d{4}-\d{2}-\d{2}$/.test(deliv)) events.push(item);
        else unscheduled.push(item);
      });
    }

    // 2. CCTV Service Visits
    if ((scopeFilter === 'all' || scopeFilter === 'cctv') && (typeof canUserAccessSection !== 'function' || canUserAccessSection('cameras'))) {
      (state.cctvVisits || []).forEach(v => {
        if (!v || v.Status === 'ملغاة') return;
        const dt = cleanDate(v.ScheduledDate || v.VisitDate || '');
        const item = {
          uid: 'visit::' + v.ID,
          kind: 'visit',
          id: String(v.ID),
          date: dt,
          title: `زيارة: ${v.CustomerName || v.SiteName || v.Title || v.ID}`,
          sub: `${v.VisitType || 'صيانة ميدانية'} • ${v.Technician || 'غير محدد'}`,
          tone: v.Status === 'مكتملة' ? 'green' : 'blue',
          raw: v
        };
        if (dt && /^\d{4}-\d{2}-\d{2}$/.test(dt)) events.push(item);
        else unscheduled.push(item);
      });

      // 3. CCTV Maintenance Contracts Expiring
      (state.cctvContracts || []).forEach(mc => {
        if (!mc || !mc.EndDate) return;
        const dt = cleanDate(mc.EndDate);
        if (/^\d{4}-\d{2}-\d{2}$/.test(dt)) {
          events.push({
            uid: 'contract::' + mc.ID,
            kind: 'contract',
            id: String(mc.ID),
            date: dt,
            title: `انتهاء عقد: ${mc.CustomerName || mc.ContractNumber || mc.ID}`,
            sub: `عقد صيانة كاميرات • ${mc.Status || 'ساري'}`,
            tone: 'amber',
            raw: mc
          });
        }
      });
    }

    // 4. Workshop Equipment Preventive Maintenance (CMMS)
    if (scopeFilter === 'all' || scopeFilter === 'equipment') {
      const eqList = (Array.isArray(state.workshopEquipment) && state.workshopEquipment.length)
        ? state.workshopEquipment
        : (typeof getCache === 'function' ? (getCache('workshop_equipment', []) || []) : []);
      eqList.forEach(eq => {
        if (!eq) return;
        const dt = cleanDate(eq.nextPmDate || '');
        const item = {
          uid: 'equip::' + eq.id,
          kind: 'equipment',
          id: String(eq.id),
          date: dt,
          title: `معايرة معدة: ${eq.name || eq.id}`,
          sub: `${eq.category || 'ورشة'} • العهدة: ${eq.custodian || 'عام'}`,
          tone: (dt && dt < todayIso) ? 'red' : 'amber',
          raw: eq
        };
        if (dt && /^\d{4}-\d{2}-\d{2}$/.test(dt)) events.push(item);
        else unscheduled.push(item);
      });
    }

    return { events, unscheduled };
  }

  function openOdooCalendarDrawer(initialScope) {
    const existing = document.getElementById('odooCalendarOverlay');
    if (existing) { existing.remove(); return; }

    const now = new Date();
    let curYear = now.getFullYear();
    let curMonth = now.getMonth(); // 0..11
    let activeScope = initialScope || 'all';
    const todayIso = (typeof localDateStr === 'function') ? localDateStr() : now.toISOString().slice(0, 10);

    const overlay = document.createElement('div');
    overlay.id = 'odooCalendarOverlay';
    overlay.className = 'odoo-drawer-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'تقويم الجدولة ومواعيد التسليم — أودو 20');

    overlay.innerHTML = `<div class="odoo-cal-dialog" id="odooCalDialog"></div>`;
    document.body.appendChild(overlay);

    const dialog = overlay.querySelector('#odooCalDialog');

    const closeFn = () => {
      overlay.remove();
      document.removeEventListener('keydown', escFn);
    };
    const escFn = (e) => { if (e.key === 'Escape') closeFn(); };
    document.addEventListener('keydown', escFn);
    overlay.onclick = (e) => { if (e.target === overlay) closeFn(); };

    async function rescheduleEvent(uid, targetDateIso) {
      if (!uid || !targetDateIso) return;
      const parts = uid.split('::');
      const kind = parts[0];
      const recId = parts[1];

      if (kind === 'rcpt') {
        const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(recId) : (state.receipts || []).find(x => String(x.id) === recId || String(x.receiptNumber) === recId);
        if (!rec || cleanDate(rec.deliveryDate) === targetDateIso) return;
        const prevDate = rec.deliveryDate || '';
        rec.deliveryDate = targetDateIso;
        rec.updatedAt = new Date().toISOString();
        rec.updatedBy = state.user ? state.user.name : 'نظام';
        draw();
        await saveReceiptRemote(rec);
        if (typeof showUndoToast === 'function') {
          showUndoToast(`تمت جدولة تسليم #${rec.receiptNumber} ليوم ${targetDateIso}`, async () => {
            rec.deliveryDate = prevDate;
            await saveReceiptRemote(rec);
            if (document.getElementById('odooCalendarOverlay')) draw();
          });
        }
      } else if (kind === 'visit') {
        const vis = (state.cctvVisits || []).find(v => String(v.ID) === recId);
        if (!vis || cleanDate(vis.ScheduledDate) === targetDateIso) return;
        const prevDate = vis.ScheduledDate || '';
        vis.ScheduledDate = targetDateIso;
        draw();
        if (typeof saveServiceVisitRemote === 'function') await saveServiceVisitRemote(vis);
        if (typeof showUndoToast === 'function') {
          showUndoToast(`تمت جدولة الزيارة الميدانية ليوم ${targetDateIso}`, async () => {
            vis.ScheduledDate = prevDate;
            if (typeof saveServiceVisitRemote === 'function') await saveServiceVisitRemote(vis);
            if (document.getElementById('odooCalendarOverlay')) draw();
          });
        }
      } else if (kind === 'equip') {
        const eqList = Array.isArray(state.workshopEquipment) ? state.workshopEquipment : [];
        const eq = eqList.find(x => String(x.id) === recId);
        if (!eq || cleanDate(eq.nextPmDate) === targetDateIso) return;
        const prevDate = eq.nextPmDate || '';
        eq.nextPmDate = targetDateIso;
        setCache('workshop_equipment', eqList);
        draw();
        if (typeof showUndoToast === 'function') {
          showUndoToast(`تمت جدولة معايرة المعدة (${eq.name}) ليوم ${targetDateIso}`, () => {
            eq.nextPmDate = prevDate;
            setCache('workshop_equipment', eqList);
            if (document.getElementById('odooCalendarOverlay')) draw();
          });
        }
      }
    }

    function draw() {
      const { events, unscheduled } = collectCalendarEvents(activeScope);
      const eventsByDate = {};
      events.forEach(ev => {
        if (!eventsByDate[ev.date]) eventsByDate[ev.date] = [];
        eventsByDate[ev.date].push(ev);
      });

      const firstDayJs = new Date(curYear, curMonth, 1).getDay(); // 0=Sun..6=Sat
      const satOffset = (firstDayJs + 1) % 7; // Saturday = 0
      const daysInMonth = new Date(curYear, curMonth + 1, 0).getDate();
      const totalCells = Math.ceil((satOffset + daysInMonth) / 7) * 7;

      const cellsHtml = [];
      for (let i = 0; i < totalCells; i++) {
        const dayNum = i - satOffset + 1;
        if (dayNum < 1 || dayNum > daysInMonth) {
          cellsHtml.push('<div class="odoo-cal-cell muted"></div>');
          continue;
        }
        const iso = toIsoDate(curYear, curMonth, dayNum);
        const dayEvs = eventsByDate[iso] || [];
        const isToday = iso === todayIso;
        cellsHtml.push(`
          <div class="odoo-cal-cell ${isToday ? 'today' : ''}" data-cal-date="${iso}">
            <div class="odoo-cal-day-num">
              <span class="mono">${dayNum}</span>
              ${dayEvs.length ? `<span class="odoo-cal-day-cnt mono">${dayEvs.length}</span>` : ''}
            </div>
            <div class="odoo-cal-evs">
              ${dayEvs.slice(0, 3).map(ev => `
                <div class="odoo-cal-pill tone-${escapeHtml(ev.tone)}" draggable="${ev.kind !== 'contract' ? 'true' : 'false'}" data-cal-ev="${escapeHtml(ev.uid)}" title="${escapeHtml(ev.title + ' — ' + ev.sub)}">
                  ${escapeHtml(ev.title)}
                </div>
              `).join('')}
              ${dayEvs.length > 3 ? `<div style="font-size:10px;color:var(--primary);font-weight:800;padding-right:4px;">+${dayEvs.length - 3} أخرى</div>` : ''}
            </div>
          </div>
        `);
      }

      // Active scheduled items in this month also listed if unscheduled is empty
      const sideItems = unscheduled.length ? unscheduled : events.filter(e => e.kind !== 'contract').slice(0, 12);

      dialog.innerHTML = `
        <div class="odoo-cal-head">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <h3 style="margin:0;font-size:16px;font-weight:800;display:flex;align-items:center;gap:7px;">
              ${getSvgIcon('calendar', 17)} <span>تقويم الجدولة ومواعيد التسليم</span>
            </h3>
            <div class="odoo-pager">
              <button type="button" class="odoo-pager-btn" id="calPrevMonth" title="الشهر السابق">‹</button>
              <span style="min-width:110px;text-align:center;font-weight:800;color:var(--ink);">${AR_MONTHS[curMonth]} ${curYear}</span>
              <button type="button" class="odoo-pager-btn" id="calNextMonth" title="الشهر التالي">›</button>
              <button type="button" class="btn btn-ghost btn-xs" id="calTodayBtn">اليوم</button>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" class="odoo-scope-tab ${activeScope === 'all' ? 'active' : ''}" data-cal-scope="all">الكل</button>
            <button type="button" class="odoo-scope-tab ${activeScope === 'maintenance' ? 'active' : ''}" data-cal-scope="maintenance">الصيانة</button>
            <button type="button" class="odoo-scope-tab ${activeScope === 'cctv' ? 'active' : ''}" data-cal-scope="cctv">زيارات الكاميرات</button>
            <button type="button" class="odoo-scope-tab ${activeScope === 'equipment' ? 'active' : ''}" data-cal-scope="equipment">معدات الورشة</button>
            <button type="button" class="btn btn-ghost btn-xs" id="calCloseBtn" style="font-size:17px;line-height:1;">&times;</button>
          </div>
        </div>

        <div class="odoo-cal-layout">
          <div class="odoo-cal-main">
            <div class="odoo-cal-weekdays">
              ${AR_DAYS.map(d => `<div>${d}</div>`).join('')}
            </div>
            <div class="odoo-cal-grid">${cellsHtml.join('')}</div>
          </div>

          <aside class="odoo-cal-side">
            <div style="font-size:12px;font-weight:800;color:var(--ink);margin-bottom:4px;display:flex;align-items:center;justify-content:space-between;">
              <span>${unscheduled.length ? 'غير مجدول (اسحب على التقويم)' : 'أجهزة وزيارات نشطة (اسحب لإعادة الجدولة)'}</span>
              <span class="mono" style="color:var(--primary);">${sideItems.length}</span>
            </div>
            <div style="font-size:11px;color:var(--ink-secondary);margin-bottom:10px;">اسحب أي بطاقة وأفلتها فوق أي يوم في التقويم لتحديث موعد التسليم أو الزيارة فوراً.</div>
            <div class="odoo-cal-side-list">
              ${sideItems.length === 0 ? '<div style="text-align:center;padding:24px 8px;font-size:12px;color:var(--ink-secondary);">لا توجد عناصر مفتوحة حالياً.</div>' : sideItems.map(item => `
                <div class="odoo-cal-side-card" draggable="true" data-cal-ev="${escapeHtml(item.uid)}">
                  <div style="font-size:12px;font-weight:800;color:var(--ink);">${escapeHtml(item.title)}</div>
                  <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">${escapeHtml(item.sub)}</div>
                  <div style="font-size:10px;color:var(--primary);font-weight:700;margin-top:4px;" class="mono">${item.date ? 'الموعد: ' + item.date : 'بدون موعد تسليم'}</div>
                </div>
              `).join('')}
            </div>
          </aside>
        </div>
      `;

      dialog.querySelector('#calCloseBtn').onclick = closeFn;
      dialog.querySelector('#calPrevMonth').onclick = () => {
        curMonth--;
        if (curMonth < 0) { curMonth = 11; curYear--; }
        draw();
      };
      dialog.querySelector('#calNextMonth').onclick = () => {
        curMonth++;
        if (curMonth > 11) { curMonth = 0; curYear++; }
        draw();
      };
      dialog.querySelector('#calTodayBtn').onclick = () => {
        const t = new Date();
        curYear = t.getFullYear();
        curMonth = t.getMonth();
        draw();
      };
      dialog.querySelectorAll('[data-cal-scope]').forEach(btn => {
        btn.onclick = () => { activeScope = btn.dataset.calScope; draw(); };
      });

      // Drag & Drop scheduling
      let draggedUid = '';
      dialog.querySelectorAll('[data-cal-ev]').forEach(el => {
        el.ondragstart = (e) => {
          draggedUid = el.dataset.calEv || '';
          el.classList.add('dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', draggedUid);
          }
        };
        el.ondragend = () => {
          el.classList.remove('dragging');
          dialog.querySelectorAll('.odoo-cal-cell.drag-over').forEach(c => c.classList.remove('drag-over'));
        };
        el.onclick = () => {
          const uid = el.dataset.calEv || '';
          const [kind, recId] = uid.split('::');
          if (kind === 'rcpt') {
            closeFn();
            if (typeof openReceiptSplitPreview === 'function') openReceiptSplitPreview(recId);
            else if (typeof openReceiptDetailModal === 'function') openReceiptDetailModal(recId);
          } else if (kind === 'visit' || kind === 'contract') {
            closeFn();
            state.currentSection = 'cameras';
            render();
          }
        };
      });

      dialog.querySelectorAll('.odoo-cal-cell[data-cal-date]').forEach(cell => {
        cell.ondragover = (e) => {
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          cell.classList.add('drag-over');
        };
        cell.ondragleave = (e) => {
          if (!cell.contains(e.relatedTarget)) cell.classList.remove('drag-over');
        };
        cell.ondrop = async (e) => {
          e.preventDefault();
          cell.classList.remove('drag-over');
          const uid = draggedUid || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
          await rescheduleEvent(uid, cell.dataset.calDate);
        };
      });
    }

    draw();
  }

  window.openOdooCalendarDrawer = openOdooCalendarDrawer;
})();
