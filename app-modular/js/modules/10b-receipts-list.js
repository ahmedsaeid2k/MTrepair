/* ---------------- Archive & Overdue Reminders ---------------- */
const STATUS_GROUPS = {
  all: {label:'الكل', statuses:null},
  needsAction: {label:'تحتاج إجراء ⚡', statuses:null},
  myActivities: {label:'أنشطتي ⏰', statuses:null},
  active: {label:'قيد العمل', statuses:['قيد الفحص','بانتظار موافقة العميل','بانتظار قطعة غيار','الصيانة','لدى ورشة خارجية','تسليم جزئي']},
  underCheck: {label:'قيد الفحص', statuses:['قيد الفحص']},
  quotationWaiting: {label:'بانتظار موافقة العميل', statuses:null},
  awaitParts: {label:'بانتظار قطعة غيار', statuses:['بانتظار قطعة غيار']},
  inRepair: {label:'الصيانة', statuses:['الصيانة']},
  outsourced: {label:'لدى ورشة خارجية', statuses:['لدى ورشة خارجية']},
  delayed48h: {label:'متأخرة بالورشة (+48 س)', statuses:null},
  done: {label:'جاهزة للاستلام', statuses:['مكتمل']},
  delivered: {label:'تم التسليم', statuses:['تم التسليم','تسليم جزئي']},
  overdue: {label:'متروكة +7 أيام', statuses:null},
  unclaimed: {label:'أجهزة لم تُطالَب (+30 يوم)', statuses:null},
  warranty: {label:'إصلاحات داخل الضمان', statuses:null},
  rejected: {label:'تعذرت / مرفوضة / ملغية', statuses:['رفض العميل','تعذرت الصيانة','ملغي']}
};

function getReceiptOverdueDays(r){
  if(!r || r.status !== 'مكتمل') return 0;
  const dStr = r.completedAt || r.updatedAt || r.receivedAt || r.date || r.Date || '';
  if(!dStr) return 0;
  const t = new Date(dStr).getTime();
  if(isNaN(t)) return 0;
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}

/* ---------------- Table & Cards Views with Unified Actions ---------------- */

function ensureArchiveViewDelegation(){
  if(typeof document === 'undefined' || typeof window === 'undefined' || window.__archiveViewDelegated) return;
  window.__archiveViewDelegated = true;

  document.addEventListener('click', (e) => {
    const viewRoot = e.target && e.target.closest && e.target.closest('[data-archive-view]');
    if(!viewRoot) return;

    const quickPhone = e.target.closest('[data-quick-add-phone]');
    if(quickPhone){
      e.stopPropagation();
      openQuickAddPhoneModal(
        quickPhone.dataset.custName || '',
        quickPhone.dataset.custTitle || '',
        quickPhone.dataset.receiptId || '',
        quickPhone.dataset.receiptNum || ''
      );
      return;
    }

    const quickStatus = e.target.closest('.btn-status-quick[data-receipt-id]');
    if(quickStatus){
      e.stopPropagation();
      openQuickStatusModalDirect(
        quickStatus.dataset.receiptId || '',
        quickStatus.dataset.receiptNum || ''
      );
      return;
    }

    if(e.target.closest('[data-stop-prop], .receipt-select-cb, a, button, input, select')){
      return;
    }

    const row = e.target.closest('tr.selectable-row[data-receipt-id]');
    if(row){
      handleReceiptRowClick(row.dataset.receiptId || '', row.dataset.receiptNum || '', e);
      return;
    }

    const card = e.target.closest('.smart-receipt-card[data-receipt-id]');
    if(card){
      handleReceiptCardClick(card.dataset.receiptId || '', card.dataset.receiptNum || '', e);
    }
  });

  document.addEventListener('dblclick', (e) => {
    const viewRoot = e.target && e.target.closest && e.target.closest('[data-archive-view]');
    if(!viewRoot) return;

    if(e.target.closest('[data-stop-prop], [data-quick-add-phone], .btn-status-quick, .receipt-select-cb, a, button, input, select')){
      return;
    }

    const targetEl = e.target.closest('tr.selectable-row[data-receipt-id], .smart-receipt-card[data-receipt-id]');
    if(targetEl){
      openReceiptDetailModal(targetEl.dataset.receiptId || '', targetEl.dataset.receiptNum || '');
    }
  });

  document.addEventListener('change', (e) => {
    const viewRoot = e.target && e.target.closest && e.target.closest('[data-archive-view]');
    if(!viewRoot) return;

    const selectAllCb = e.target.closest('#receiptSelectAllCb');
    if(selectAllCb){
      window.toggleSelectAllReceipts(selectAllCb.checked);
      return;
    }

    const cb = e.target.closest('.receipt-select-cb');
    if(cb){
      window.toggleReceiptMultiSelection(cb.value, cb.checked, e);
    }
  });
}

function archiveTable(list){
  ensureArchiveViewDelegation();
  const selIds = state.selectedReceiptIds || [];
  const allSelected = list.length > 0 && list.every(rawR => {
    const sId = String(rawR.id != null ? rawR.id : (rawR.ID != null ? rawR.ID : rawR.receiptNumber));
    return selIds.includes(sId);
  });
  const groupBy = (state.archiveFilter && state.archiveFilter.groupBy) || '';
  if(!state._collapsedArchiveGroups) state._collapsedArchiveGroups = {};

  const ARCH_COL_DEFS = [
    { key: 'receipt', label: 'رقم الإيصال والتاريخ' },
    { key: 'customer', label: 'العميل والهاتف' },
    { key: 'device', label: 'الأجهزة والعطل' },
    { key: 'tech', label: 'الفني المسؤول' },
    { key: 'status', label: 'الحالة والضمان' },
    { key: 'cost', label: 'التكلفة' },
    { key: 'paid', label: 'المدفوع' },
    { key: 'remaining', label: 'المتبقي' }
  ];
  const visCols = (typeof getOdooVisibleColumns === 'function')
    ? getOdooVisibleColumns('maintenance_archive', ARCH_COL_DEFS)
    : {};
  const colStyle = (k) => (visCols[k] === false ? 'display:none;' : '');

  function renderReceiptRow(rawR){
    const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
    if(!r) return '';
    const st = STATUSES.find(s=>s.v===r.status) || STATUSES[0];
    const otherAmt = Number(r.otherAccountAmount || 0);
    const totalDue = Number(r.cost||0) + Number(r.partsCost||0) + otherAmt;
    const deposit = Number(r.deposit||0);
    const remaining = (typeof getReceiptRemaining === 'function')
      ? getReceiptRemaining(r)
      : Math.max(0, totalDue - Math.max(0, deposit - Number(r.refunded||0)));
    const overdueDays = getReceiptOverdueDays(r);
    const isOverdue = overdueDays > 7;
    const cTitle = extractCustomerTitle(r);
    const cName = extractCustomerName(r) || 'عميل';
    const cPhone = extractCustomerPhone(r);
    const dCat = escapeHtml((r.device && r.device.category) || 'جهاز');
    const dBrand = escapeHtml(r.device ? (r.device.brand==='أخرى' ? r.device.brandOther : r.device.brand) : '');
    const dModel = escapeHtml((r.device && r.device.model) || '');
    const rId = escapeHtml(String(r.id != null ? r.id : (r.ID != null ? r.ID : '')));
    const rNum = escapeHtml(String(r.receiptNumber || r.ReceiptNumber || ''));
    const safeTargetId = rId || rNum;
    const isChecked = selIds.includes(String(safeTargetId));
    const isSelected = isChecked || (String(safeTargetId) === String(state.selectedReceiptId));
    const kState = r.kanbanState || 'normal';
    const actSt = (typeof getReceiptActivityStatus === 'function') ? getReceiptActivityStatus(r) : { status: 'none', count: 0 };
    const prioBadge = r.priority === 'vip'
      ? '<span class="badge" style="background:#fef3c7;color:#92400e;font-size:9.5px;padding:1px 5px;font-weight:800;">VIP ⭐</span>'
      : (r.priority === 'urgent' ? '<span class="badge" style="background:#fee2e2;color:#b91c1c;font-size:9.5px;padding:1px 5px;font-weight:800;">مستعجل ⚡</span>' : '');
    const binBadge = r.binLocation ? `<span class="badge mono" style="background:var(--paper2);color:var(--primary);border:1px solid var(--line);font-size:9.5px;padding:0 5px;">رف: ${escapeHtml(r.binLocation)}</span>` : '';

    const isMultiDev = Array.isArray(r.devices) && r.devices.length > 1;
    const deviceHtml = isMultiDev ? `
      <div>
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
          <span class="badge" style="background:#e0e7ff;color:#3730a3;font-size:10px;font-weight:800;padding:1px 5px;border-radius:4px;">${r.devices.length} أجهزة</span>
          <b style="font-size:12px;color:var(--ink);">${escapeHtml(r.devices[0].category || 'جهاز')} ${escapeHtml(r.devices[0].brand === 'أخرى' ? r.devices[0].brandOther : (r.devices[0].brand || ''))}</b>
          <span class="status-badge ${(STATUSES.find(s=>s.v===(r.devices[0].status||r.status))||{}).cls||'st-check'}" style="font-size:9.5px;padding:0 4px;">${escapeHtml(r.devices[0].status || r.status || 'قيد الفحص')}</span>
        </div>
        <div style="font-size:11px;color:var(--ink-secondary);margin-top:3px;display:flex;flex-direction:column;gap:2px;">
          ${r.devices.slice(1).map(d => {
            const dSt = (STATUSES.find(s=>s.v===(d.status||r.status))||{}).cls || 'st-check';
            const dName = (d.category || 'جهاز') + ' ' + (d.brand === 'أخرى' ? d.brandOther : (d.brand || '')) + ' ' + (d.model || '');
            return `<div style="display:flex;align-items:center;gap:4px;">
              <span>• ${escapeHtml(dName)}</span>
              <span class="status-badge ${dSt}" style="font-size:9px;padding:0 3px;">${escapeHtml(d.status || r.status || 'قيد الفحص')}</span>
            </div>`;
          }).join('')}
        </div>
      </div>
    ` : `
      <div>${dCat} - ${dBrand} <span style="color:var(--ink-secondary);">${dModel}</span></div>
    `;

    return `<tr class="selectable-row ${isSelected ? 'selected-row' : ''}" data-receipt-id="${safeTargetId}" data-receipt-num="${rNum}" style="cursor:pointer;${isOverdue?'background:rgba(245,158,11,0.08);':''}" title="نقر لتحديد الإيصال • نقر مزدوج لفتح بطاقة الصيانة">
      <td style="text-align:center;" data-stop-prop="1">
        <input type="checkbox" class="receipt-select-cb" value="${safeTargetId}" ${isChecked ? 'checked' : ''} style="cursor:pointer;width:16px;height:16px;" />
      </td>
      <td data-col-key="receipt" style="${colStyle('receipt')}">
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
          ${isSelected ? `<span class="selected-badge-indicator" title="إيصال محدد">${getSvgIcon('check', 11)}</span>` : ''}
          <button type="button" class="mpro-kanban-state-dot ks-${escapeHtml(kState)}" data-stop-prop="1" data-kstate-toggle="${safeTargetId}" title="حالة التقدم: ${kState==='ready'?'جاهز للمرحلة التالية':(kState==='blocked'?'متوقف/معطل':'قيد العمل')} (انقر للتبديل)"></button>
          <span class="mono" style="font-weight:800;font-size:13px;color:var(--primary);direction:ltr;unicode-bidi:isolate;display:inline-block;">${rNum}</span>
          <button type="button" class="mpro-activity-dot act-${escapeHtml(actSt.status)}" data-stop-prop="1" data-act-pop="${safeTargetId}" title="${actSt.next ? 'النشاط القادم: ' + escapeHtml(actSt.next.title) + ' (' + escapeHtml(actSt.next.dueDate) + ')' : 'جدولة نشاط تالٍ (Odoo 20)'}">⏰${actSt.count > 0 ? actSt.count : ''}</button>
          <button type="button" class="btn btn-ghost btn-xs" data-stop-prop="1" data-rcpt-split="${safeTargetId}" title="معاينة جانبية سريعة (Split-View)" style="padding:1px 4px;margin-right:auto;color:var(--ink-secondary);">${getSvgIcon('eye', 11)}</button>
        </div>
        ${(prioBadge || binBadge) ? `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:2px;">${prioBadge}${binBadge}</div>` : ''}
        ${r.previousReceiptNumber ? `<div style="font-size:10px;color:#b45309;font-weight:700;margin-top:1px;direction:ltr;unicode-bidi:isolate;">صيانة راجعة (#${escapeHtml(r.previousReceiptNumber)})</div>` : ''}
        <div style="color:var(--ink-secondary);font-size:11px;display:flex;align-items:center;gap:4px;margin-top:2px;">
          <span>${getSvgIcon("calendar", 11)} ${cleanDate(r.receivedAt || r.date || r.Date)}</span>
          ${(formatReceiptTime(r) || r.time || (r.receivedAt ? cleanTime(r.receivedAt) : '')) ? `<span class="mono" style="color:var(--primary);font-size:10px;font-weight:600;direction:ltr;unicode-bidi:isolate;">${getSvgIcon("clock", 11)} ${escapeHtml(formatReceiptTime(r) || r.time || cleanTime(r.receivedAt))}</span>` : ''}
        </div>
      </td>
      <td data-col-key="customer" style="${colStyle('customer')}">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          ${cTitle ? `<span class="badge" style="background:var(--paper2);color:var(--primary);font-size:10.5px;font-weight:700;border:1px solid var(--line);padding:1px 6px;border-radius:4px;white-space:nowrap;">${escapeHtml(cTitle)}</span>` : ''}
          <b style="font-size:13px;color:var(--ink);">${escapeHtml(cName)}</b>
        </div>
        ${cPhone && cPhone !== '0000000000' ? `
          <div style="color:var(--ink-secondary);font-size:11.5px;display:flex;align-items:center;gap:4px;margin-top:2px;" class="mono">
            <span dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(cPhone)}</span>
            <a href="https://wa.me/${escapeHtml(normalizePhoneForWa(cPhone))}" target="_blank" rel="noopener noreferrer" data-stop-prop="1" style="color:#22c55e;text-decoration:none;font-size:12px;" title="محادثة واتساب">${getSvgIcon('message', 12)}</a>
          </div>
        ` : `
          <div data-quick-add-phone="1" data-cust-name="${escapeHtml(cName)}" data-cust-title="${escapeHtml(cTitle)}" data-receipt-id="${safeTargetId}" data-receipt-num="${rNum}" style="color:var(--amber-text);font-size:10.5px;font-weight:700;cursor:pointer;margin-top:2px;">هاتف غير مسجل (اضغط للإضافة)</div>
        `}
      </td>
      <td data-col-key="device" style="${colStyle('device')}">${deviceHtml}</td>
      <td data-col-key="tech" style="${colStyle('tech')}">${r.technician ? `<span style="font-weight:600;">${escapeHtml(r.technician)}</span>` : '<span style="color:var(--slate-400);">-</span>'}</td>
      <td data-col-key="status" style="text-align:center;${colStyle('status')}">
        <button class="btn-status-quick" data-receipt-id="${safeTargetId}" data-receipt-num="${rNum}" title="اضغط لتغيير حالة الجهاز فورًا"><span class="status-badge ${st.cls}">${escapeHtml(r.status)}</span></button>
        ${isOverdue ? `<div style="font-size:9.5px;color:#b45309;font-weight:800;margin-top:2px;">متأخر ${overdueDays} يوم</div>` : ''}
        ${(r.customerApproval && r.customerApproval.approved) ? `<div style="font-size:10px;color:#7c3aed;font-weight:700;margin-top:2px;" title="موافقة معتمدة من ${escapeHtml(r.customerApproval.approverName)}">✅ معتمد (${Number(r.customerApproval.approvedCost||r.cost).toLocaleString()} ج.م)</div>` : ''}
        ${(r.warrantyEnd && r.warrantyEnd >= (typeof localDateStr === 'function' ? localDateStr() : new Date().toISOString().slice(0,10))) ? `<div style="font-size:9.5px;color:#047857;font-weight:700;margin-top:2px;" title="ضمان ساري حتى ${cleanDate(r.warrantyEnd)}">🛡️ ضمان: ${cleanDate(r.warrantyEnd)}</div>` : ''}
      </td>
      <td data-col-key="cost" class="mono" style="font-weight:700;color:var(--ink);text-align:center;${colStyle('cost')}">
        ${totalDue.toLocaleString()} ج.م
        ${otherAmt>0 ? `<div style="font-size:9.5px;color:var(--amber-text);font-weight:700;">(+${otherAmt} إضافي)</div>` : ''}
      </td>
      <td data-col-key="paid" class="mono" style="font-weight:700;color:var(--green);text-align:center;${colStyle('paid')}">
        ${deposit.toLocaleString()} ج.م
      </td>
      <td data-col-key="remaining" class="mono" style="font-weight:800;text-align:center;${remaining>0?'color:var(--red);':'color:var(--green);'}${colStyle('remaining')}">
        ${remaining.toLocaleString()} ج.م
      </td>
    </tr>`;
  }

  let tbodyHtml = '';
  if(groupBy){
    const groupsMap = new Map();
    list.forEach(rawR => {
      const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
      if(!r) return;
      let gKey = 'غير مصنف';
      if(groupBy === 'status') gKey = r.status || 'قيد الفحص';
      else if(groupBy === 'tech') gKey = r.technician || 'بدون فني محدد';
      else if(groupBy === 'category') gKey = (r.device && r.device.category) || 'أخرى';
      else if(groupBy === 'date') gKey = cleanDate(r.receivedAt || r.date || r.Date) || 'بدون تاريخ';
      if(!groupsMap.has(gKey)) groupsMap.set(gKey, []);
      groupsMap.get(gKey).push(r);
    });

    groupsMap.forEach((items, gKey) => {
      const gId = groupBy + '::' + gKey;
      const isCollapsed = !!state._collapsedArchiveGroups[gId];
      const sumDue = items.reduce((s, x) => s + Number(x.cost||0) + Number(x.partsCost||0) + Number(x.otherAccountAmount||0), 0);
      const sumPaid = items.reduce((s, x) => s + Number(x.deposit||0), 0);
      const sumRem = items.reduce((s, x) => s + ((typeof getReceiptRemaining === 'function') ? getReceiptRemaining(x) : Math.max(0, Number(x.cost||0)+Number(x.partsCost||0)-Number(x.deposit||0))), 0);

      tbodyHtml += `
        <tr class="odoo-group-row ${isCollapsed ? 'collapsed' : ''}" data-group-toggle="${escapeHtml(gId)}" title="انقر للطي/الفتح • Alt+نقر لطي أو فتح جميع المجموعات">
          <td colspan="6">
            <span class="odoo-group-caret">▾</span>
            <span>${escapeHtml(gKey)}</span>
            <span class="badge mono" style="background:var(--primary-light);color:var(--primary-text);font-size:10.5px;margin-right:8px;padding:1px 7px;border-radius:999px;">${items.length}</span>
          </td>
          <td class="mono" style="text-align:center;font-size:11.5px;">${sumDue.toLocaleString()} ج.م</td>
          <td class="mono" style="text-align:center;font-size:11.5px;color:var(--green);">${sumPaid.toLocaleString()} ج.م</td>
          <td class="mono" style="text-align:center;font-size:11.5px;color:${sumRem>0?'var(--red)':'var(--green)'};">${sumRem.toLocaleString()} ج.م</td>
        </tr>
      `;
      if(!isCollapsed){
        tbodyHtml += items.map(renderReceiptRow).join('');
      }
    });
  } else {
    tbodyHtml = list.map(renderReceiptRow).join('');
  }

  return `<div class="table-wrap" data-archive-view="1"><table><thead><tr>
    <th style="width:36px;text-align:center;">
      <input type="checkbox" id="receiptSelectAllCb" ${allSelected ? 'checked' : ''} title="تحديد الكل" style="cursor:pointer;width:16px;height:16px;" />
    </th>
    <th data-col-key="receipt" style="width:13%;${colStyle('receipt')}">رقم الإيصال</th>
    <th data-col-key="customer" style="width:16%;${colStyle('customer')}">العميل</th>
    <th data-col-key="device" style="width:21%;${colStyle('device')}">الأجهزة والعطل</th>
    <th data-col-key="tech" style="width:10%;${colStyle('tech')}">الفني</th>
    <th data-col-key="status" style="width:11%;text-align:center;${colStyle('status')}">الحالة</th>
    <th data-col-key="cost" style="width:9%;text-align:center;${colStyle('cost')}">التكلفة</th>
    <th data-col-key="paid" style="width:9%;text-align:center;${colStyle('paid')}">المدفوع</th>
    <th data-col-key="remaining" style="width:11%;text-align:center;${colStyle('remaining')}">المتبقي</th>
  </tr></thead><tbody>${tbodyHtml}</tbody></table></div>`;
}

function archiveCards(list){
  ensureArchiveViewDelegation();
  const selIds = state.selectedReceiptIds || [];
  return `<div class="smart-cards-grid" data-archive-view="1">
  ${list.map(rawR=>{
    const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
    if(!r) return '';
    const st = STATUSES.find(s=>s.v===r.status) || STATUSES[0];
    const otherAmt = Number(r.otherAccountAmount || 0);
    const totalDue = Number(r.cost||0) + Number(r.partsCost||0) + otherAmt;
    const deposit = Number(r.deposit||0);
    const remaining = (typeof getReceiptRemaining === 'function')
      ? getReceiptRemaining(r)
      : Math.max(0, totalDue - Math.max(0, deposit - Number(r.refunded||0)));
    const overdueDays = getReceiptOverdueDays(r);
    const isOverdue = overdueDays > 7;
    const cTitle = extractCustomerTitle(r);
    const cName = extractCustomerName(r) || 'عميل';
    const cPhone = extractCustomerPhone(r);
    const dCat = escapeHtml((r.device && r.device.category) || 'جهاز');
    const dBrand = escapeHtml(r.device ? (r.device.brand==='أخرى' ? r.device.brandOther : r.device.brand) : '');
    const dModel = escapeHtml((r.device && r.device.model) || '');
    const rId = escapeHtml(String(r.id != null ? r.id : (r.ID != null ? r.ID : '')));
    const rNum = escapeHtml(String(r.receiptNumber || r.ReceiptNumber || ''));
    const safeTargetId = rId || rNum;
    const isChecked = selIds.includes(String(safeTargetId));
    const isSelected = isChecked || (String(safeTargetId) === String(state.selectedReceiptId));
    const kState = r.kanbanState || 'normal';
    const actSt = (typeof getReceiptActivityStatus === 'function') ? getReceiptActivityStatus(r) : { status: 'none', count: 0 };
    const prioBadge = r.priority === 'vip'
      ? '<span class="badge" style="background:#fef3c7;color:#92400e;font-size:9.5px;padding:1px 5px;font-weight:800;">VIP ⭐</span>'
      : (r.priority === 'urgent' ? '<span class="badge" style="background:#fee2e2;color:#b91c1c;font-size:9.5px;padding:1px 5px;font-weight:800;">مستعجل ⚡</span>' : '');
    const binBadge = r.binLocation ? `<span class="badge mono" style="background:var(--paper2);color:var(--primary);border:1px solid var(--line);font-size:9.5px;padding:0 5px;">رف: ${escapeHtml(r.binLocation)}</span>` : '';

    const isMultiDev = Array.isArray(r.devices) && r.devices.length > 1;

    return `<div class="smart-receipt-card ${isSelected ? 'selected-card' : ''}" data-receipt-id="${safeTargetId}" data-receipt-num="${rNum}" style="cursor:pointer;${isOverdue?'border-right: 4px solid var(--amber);background:rgba(245,158,11,0.03);':''}" title="نقر لتحديد الإيصال • نقر مزدوج لفتح بطاقة الصيانة">
      <div>
        <div class="smart-card-header">
          <div style="display:flex;align-items:flex-start;gap:8px;">
            <input type="checkbox" class="receipt-select-cb" value="${safeTargetId}" ${isChecked ? 'checked' : ''} style="cursor:pointer;width:18px;height:18px;margin-top:2px;" />
            <div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                ${isSelected ? `<span class="selected-badge-indicator">${getSvgIcon('check', 11)} محدد</span>` : ''}
                <button type="button" class="mpro-kanban-state-dot ks-${escapeHtml(kState)}" data-stop-prop="1" data-kstate-toggle="${safeTargetId}" title="تبديل حالة التقدم"></button>
                <span class="badge" style="background:var(--paper2);color:var(--primary);font-size:11.5px;font-weight:800;border:1px solid var(--line);padding:2px 8px;border-radius:4px;">
                  إيصال <span class="mono" style="direction:ltr;unicode-bidi:isolate;display:inline-block;font-size:12.5px;">${rNum}</span>
                </span>
                <button type="button" class="mpro-activity-dot act-${escapeHtml(actSt.status)}" data-stop-prop="1" data-act-pop="${safeTargetId}" title="${actSt.next ? escapeHtml(actSt.next.title) : 'جدولة نشاط'}">⏰${actSt.count > 0 ? actSt.count : ''}</button>
                ${prioBadge}${binBadge}
                ${isMultiDev ? `<span class="badge" style="background:#e0e7ff;color:#3730a3;font-size:10px;font-weight:800;">${r.devices.length} أجهزة</span>` : ''}
                ${r.previousReceiptNumber ? `<span class="badge" style="background:#fef3c7;color:#b45309;font-size:10px;font-weight:700;">صيانة راجعة (<span class="mono" style="direction:ltr;unicode-bidi:isolate;display:inline-block;">${escapeHtml(r.previousReceiptNumber)}</span>)</span>` : ''}
              </div>
              <div style="color:var(--ink-secondary);font-size:11px;display:flex;align-items:center;gap:6px;margin-top:3px;">
                <span>${getSvgIcon("calendar", 11)} ${cleanDate(r.receivedAt || r.date || r.Date)}</span>
                ${(formatReceiptTime(r) || r.time || (r.receivedAt ? cleanTime(r.receivedAt) : '')) ? `<span class="mono" style="color:var(--primary);font-size:10.5px;font-weight:600;">${getSvgIcon("clock", 11)} ${escapeHtml(formatReceiptTime(r) || r.time || cleanTime(r.receivedAt))}</span>` : ''}
              </div>
            </div>
          </div>
          <button class="btn-status-quick" data-receipt-id="${safeTargetId}" data-receipt-num="${rNum}" title="اضغط لتغيير حالة الجهاز فوراً" style="margin:0;"><span class="status-badge ${st.cls}">${escapeHtml(r.status)}</span></button>
        </div>

        <div style="margin-top:10px;">
          ${isMultiDev ? `
            <div class="smart-card-device">
              <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                <b>${escapeHtml(r.devices[0].category || 'جهاز')} ${escapeHtml(r.devices[0].brand === 'أخرى' ? r.devices[0].brandOther : (r.devices[0].brand || ''))}</b> <span style="color:var(--ink-secondary);font-weight:500;">${escapeHtml(r.devices[0].model || '')}</span>
                <span class="status-badge ${(STATUSES.find(s=>s.v===(r.devices[0].status||r.status))||{}).cls||'st-check'}" style="font-size:9.5px;padding:0 4px;">${escapeHtml(r.devices[0].status || r.status || 'قيد الفحص')}</span>
              </div>
              <div style="font-size:11px;color:var(--ink-secondary);margin-top:3px;display:flex;flex-direction:column;gap:2px;">
                ${r.devices.slice(1).map(d => {
                  const dSt = (STATUSES.find(s=>s.v===(d.status||r.status))||{}).cls || 'st-check';
                  const dName = (d.category || 'جهاز') + ' ' + (d.brand === 'أخرى' ? d.brandOther : (d.brand || '')) + ' ' + (d.model || '');
                  return `<div style="display:flex;align-items:center;gap:4px;">
                    <span>• ${escapeHtml(dName)}</span>
                    <span class="status-badge ${dSt}" style="font-size:9px;padding:0 3px;">${escapeHtml(d.status || r.status || 'قيد الفحص')}</span>
                  </div>`;
                }).join('')}
              </div>
            </div>
          ` : `
            <div class="smart-card-device">${dCat} - ${dBrand} <span style="color:var(--ink-secondary);font-weight:500;">${dModel}</span></div>
          `}
          <div class="smart-card-customer">
            ${cTitle ? `<span class="badge" style="background:var(--paper2);color:var(--primary);font-size:10px;font-weight:700;border:1px solid var(--line);padding:1px 5px;border-radius:4px;">${escapeHtml(cTitle)}</span>` : ''}
            <b style="color:var(--ink);">${escapeHtml(cName)}</b>
            ${cPhone && cPhone !== '0000000000' ? `
              <span class="mono" style="color:var(--ink-secondary);font-size:11.5px;display:inline-flex;align-items:center;gap:3px;margin-right:auto;">
                <span dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(cPhone)}</span>
                <a href="https://wa.me/${escapeHtml(normalizePhoneForWa(cPhone))}" target="_blank" rel="noopener noreferrer" style="color:#22c55e;text-decoration:none;font-size:13px;" title="واتساب">${getSvgIcon('message', 12)}</a>
              </span>
            ` : `
              <span data-quick-add-phone="1" data-cust-name="${escapeHtml(cName)}" data-cust-title="${escapeHtml(cTitle)}" data-receipt-id="${safeTargetId}" data-receipt-num="${rNum}" style="color:var(--amber-text);font-size:10.5px;font-weight:700;cursor:pointer;margin-right:auto;">هاتف غير مسجل</span>
            `}
          </div>
          <div style="font-size:11px;color:var(--ink-secondary);margin-top:5px;display:flex;align-items:center;gap:4px;">
            <span>${getSvgIcon("user", 12)} الفني المسؤول:</span>
            <b>${r.technician ? escapeHtml(r.technician) : '<span style="color:var(--slate-400);font-weight:normal;">غير محدد</span>'}</b>
          </div>
        </div>
      </div>

      <div>
        <div class="smart-card-finance-bar">
          <div class="smart-card-finance-item">
            <span class="lbl">التكلفة الإجمالية</span>
            <span class="val mono" style="color:var(--ink);">${totalDue.toLocaleString()} <small style="font-size:9.5px;">ج.م</small></span>
          </div>
          <div class="smart-card-finance-item" style="border-right:1px solid var(--line);border-left:1px solid var(--line);">
            <span class="lbl">المدفوع / المسدد</span>
            <span class="val mono" style="color:var(--green);">${deposit.toLocaleString()} <small style="font-size:9.5px;">ج.م</small></span>
          </div>
          <div class="smart-card-finance-item">
            <span class="lbl">المتبقي</span>
            <span class="val mono" style="${remaining>0?'color:var(--red);':'color:var(--green);'}">${remaining.toLocaleString()} <small style="font-size:9.5px;">ج.م</small></span>
          </div>
        </div>
      </div>
    </div>`;
  }).join('')}
  </div>`;
}

function archiveKanban(list){
  ensureArchiveViewDelegation();
  const cols = [
    { status: 'قيد الفحص', label: 'قيد الفحص', accent: '#1d4ed8' },
    { status: 'بانتظار موافقة العميل', label: 'بانتظار موافقة', accent: '#6d28d9' },
    { status: 'بانتظار قطعة غيار', label: 'بانتظار قطعة', accent: '#0e7490' },
    { status: 'الصيانة', label: 'الصيانة', accent: '#b45309' },
    { status: 'مكتمل', label: 'جاهز للاستلام', accent: '#047857' },
    { status: 'تم التسليم', label: 'تم التسليم', accent: '#714B67' }
  ];
  const byStatus = {};
  cols.forEach(c => byStatus[c.status] = []);
  list.forEach(rawR => {
    const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
    if(!r) return;
    if(byStatus[r.status]) byStatus[r.status].push(r);
  });
  const totalCount = Math.max(1, list.length);

  return `<div class="odoo-kanban" data-archive-view="1" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;align-items:start;">
    ${cols.map(col => {
      const items = byStatus[col.status] || [];
      const st = STATUSES.find(s => s.v === col.status) || STATUSES[0];
      const colRem = items.reduce((s, x) => s + ((typeof getReceiptRemaining === 'function') ? getReceiptRemaining(x) : 0), 0);
      const pct = Math.min(100, Math.round((items.length / totalCount) * 100));
      return `<div class="odoo-kanban-col" data-kanban-stage="${escapeHtml(col.status)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span class="status-badge ${st.cls}" style="font-size:11px;">${escapeHtml(col.label)}</span>
          <span class="mono" style="font-size:11.5px;font-weight:800;color:var(--ink);">${items.length}</span>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;color:var(--ink-secondary);margin-top:4px;">
          <span>المتبقي بالمرحلة</span>
          <b class="mono" style="color:${colRem > 0 ? 'var(--ink)' : 'var(--green)'};">${colRem.toLocaleString()} ج.م</b>
        </div>
        <div class="odoo-kanban-stage-bar"><div class="odoo-kanban-stage-fill" style="width:${pct}%;background:${col.accent};"></div></div>
        <div style="display:flex;flex-direction:column;gap:7px;">
          ${items.length === 0 ? `<div style="font-size:11px;color:var(--ink-secondary);text-align:center;padding:22px 6px;border:1px dashed var(--line);border-radius:6px;">اسحب بطاقة هنا لنقلها لهذه المرحلة</div>` : items.map(r => {
            const safeTargetId = escapeHtml(String(r.id != null ? r.id : (r.ID != null ? r.ID : '')));
            const rNum = escapeHtml(String(r.receiptNumber || r.ReceiptNumber || ''));
            const cName = escapeHtml(extractCustomerName(r) || 'عميل');
            const dCat = escapeHtml((r.device && r.device.category) || 'جهاز');
            const dBrand = escapeHtml(r.device ? (r.device.brand === 'أخرى' ? r.device.brandOther : r.device.brand) : '');
            const dModel = escapeHtml((r.device && r.device.model) || '');
            const remaining = (typeof getReceiptRemaining === 'function') ? getReceiptRemaining(r) : 0;
            const overdueDays = getReceiptOverdueDays(r);
            const kState = r.kanbanState || 'normal';
            const actSt = (typeof getReceiptActivityStatus === 'function') ? getReceiptActivityStatus(r) : { status: 'none', count: 0 };
            return `<div class="smart-receipt-card odoo-kanban-card" draggable="true" data-receipt-id="${safeTargetId || rNum}" data-receipt-num="${rNum}" data-stage="${escapeHtml(col.status)}" tabindex="0" role="button" style="padding:10px;margin:0;${overdueDays > 7 ? 'border-right:3px solid var(--amber);' : (r.priority === 'vip' ? 'border-right:3px solid #f59e0b;' : (r.priority === 'urgent' ? 'border-right:3px solid #ef4444;' : ''))}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;margin-bottom:4px;">
                <div style="display:flex;align-items:center;gap:5px;">
                  <button type="button" class="mpro-kanban-state-dot ks-${escapeHtml(kState)}" data-stop-prop="1" data-kstate-toggle="${safeTargetId || rNum}" title="تبديل حالة التقدم (عادي/جاهز/متوقف)"></button>
                  <b class="mono" style="color:var(--primary);font-size:12px;direction:ltr;unicode-bidi:isolate;">#${rNum}</b>
                </div>
                <div style="display:flex;align-items:center;gap:4px;">
                  <button type="button" class="mpro-activity-dot act-${escapeHtml(actSt.status)}" data-stop-prop="1" data-act-pop="${safeTargetId || rNum}" title="${actSt.next ? escapeHtml(actSt.next.title) : 'جدولة نشاط'}">⏰${actSt.count > 0 ? actSt.count : ''}</button>
                  ${overdueDays > 7 ? `<span class="badge" style="background:#fef3c7;color:#92400e;font-size:9.5px;padding:1px 5px;">متأخر ${overdueDays}ي</span>` : `<span style="font-size:10px;color:var(--ink-muted);" class="mono">${cleanDate(r.receivedAt || r.date)}</span>`}
                </div>
              </div>
              ${(r.binLocation || r.priority === 'vip' || r.priority === 'urgent') ? `
                <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:4px;">
                  ${r.priority === 'vip' ? '<span class="badge" style="background:#fef3c7;color:#92400e;font-size:9px;padding:1px 5px;">VIP ⭐</span>' : ''}
                  ${r.priority === 'urgent' ? '<span class="badge" style="background:#fee2e2;color:#b91c1c;font-size:9px;padding:1px 5px;">مستعجل ⚡</span>' : ''}
                  ${r.binLocation ? `<span class="badge mono" style="background:var(--paper2);color:var(--primary);border:1px solid var(--line);font-size:9px;padding:0 5px;">رف: ${escapeHtml(r.binLocation)}</span>` : ''}
                </div>
              ` : ''}
              <div style="font-size:12.5px;font-weight:800;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${cName}</div>
              <div style="font-size:11px;color:var(--ink-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${dCat} ${dBrand} ${dModel}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;padding-top:5px;border-top:1px dashed var(--line);font-size:11px;">
                <span style="color:var(--ink-secondary);">${r.technician ? escapeHtml(r.technician) : 'بدون فني'}</span>
                <span class="mono font-bold" style="color:${remaining > 0 ? 'var(--red)' : 'var(--green)'};">${remaining.toLocaleString()} ج.م</span>
              </div>
              <div class="odoo-kanban-quick-row" data-stop-prop="1">
                <button type="button" class="btn btn-ghost btn-xs" style="flex:1;padding:2px 5px;font-size:10.5px;" data-kb-split="${safeTargetId || rNum}" title="معاينة جانبية">معاينة</button>
                <button type="button" class="btn btn-ghost btn-xs" style="flex:1;padding:2px 5px;font-size:10.5px;" data-kb-open="${safeTargetId || rNum}" data-kb-num="${rNum}">فتح</button>
                <button type="button" class="btn btn-ghost btn-xs" style="padding:2px 6px;color:#16a34a;" data-kb-wa="${safeTargetId || rNum}" data-kb-num="${rNum}" title="واتساب">${getSvgIcon('message', 11)}</button>
                <button type="button" class="btn btn-ghost btn-xs" style="padding:2px 6px;" data-kb-print="${safeTargetId || rNum}" data-kb-num="${rNum}" title="طباعة">${getSvgIcon('printer', 11)}</button>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

function attachKanbanDragDropHandlers(rootEl, onUpdated){
  if(!rootEl) return;

  // Kanban State Dot toggle (normal -> ready -> blocked -> normal)
  rootEl.querySelectorAll('[data-kstate-toggle]').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(btn.dataset.kstateToggle) : null;
      if(!rec) return;
      const order = ['normal', 'ready', 'blocked'];
      const curIdx = order.indexOf(rec.kanbanState || 'normal');
      const next = order[(curIdx + 1) % order.length];
      rec.kanbanState = next;
      rec.updatedAt = new Date().toISOString();
      rec.updatedBy = (state.user && state.user.name) || 'نظام';
      if(typeof onUpdated === 'function') onUpdated();
      await saveReceiptRemote(rec);
      const lbl = next === 'ready' ? 'جاهز للمرحلة التالية 🟢' : (next === 'blocked' ? 'متوقف / معطل 🔴' : 'قيد العمل الطبيعي ⚪');
      showToast(`إيصال #${rec.receiptNumber}: ${lbl}`, 'info', 1800);
    };
  });

  // Next Activity Quick Popover
  rootEl.querySelectorAll('[data-act-pop]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(btn.dataset.actPop) : null;
      if(rec && typeof openQuickActivityPopover === 'function'){
        openQuickActivityPopover(rec, () => { if(typeof onUpdated === 'function') onUpdated(); });
      }
    };
  });

  // Gantt handlers if Gantt view is active
  if(typeof attachOdooGanttHandlers === 'function' && rootEl.querySelector('.mpro-gantt-wrap')){
    attachOdooGanttHandlers(rootEl, onUpdated);
  }

  // Split-View preview buttons (Table + Kanban)
  rootEl.querySelectorAll('[data-rcpt-split], [data-kb-split]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const targetId = btn.dataset.rcptSplit || btn.dataset.kbSplit;
      if(typeof openReceiptSplitPreview === 'function') openReceiptSplitPreview(targetId);
    };
  });

  // Quick card buttons inside Kanban
  rootEl.querySelectorAll('[data-kb-open]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      if(typeof openReceiptDetailModal === 'function') openReceiptDetailModal(btn.dataset.kbOpen, btn.dataset.kbNum);
    };
  });
  rootEl.querySelectorAll('[data-kb-wa]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      if(typeof openWhatsappDirect === 'function') openWhatsappDirect(btn.dataset.kbWa, btn.dataset.kbNum);
    };
  });
  rootEl.querySelectorAll('[data-kb-print]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      if(typeof openReceiptPrintDirect === 'function') openReceiptPrintDirect(btn.dataset.kbPrint, btn.dataset.kbNum, 'receipt');
    };
  });

  // Collapsible Group By header clicks (click = toggle one, Alt+click = toggle all)
  rootEl.querySelectorAll('.odoo-group-row[data-group-toggle]').forEach(row => {
    row.onclick = (e) => {
      const gid = row.dataset.groupToggle;
      if(!state._collapsedArchiveGroups) state._collapsedArchiveGroups = {};
      if(e.altKey){
        const willCollapse = !state._collapsedArchiveGroups[gid];
        rootEl.querySelectorAll('.odoo-group-row[data-group-toggle]').forEach(r2 => {
          state._collapsedArchiveGroups[r2.dataset.groupToggle] = willCollapse;
        });
      } else {
        state._collapsedArchiveGroups[gid] = !state._collapsedArchiveGroups[gid];
      }
      if(typeof onUpdated === 'function') onUpdated();
    };
  });

  // Drag & Drop Kanban cards across stages
  let draggedReceiptId = '';
  let draggedReceiptNum = '';
  rootEl.querySelectorAll('.odoo-kanban-card[draggable="true"]').forEach(card => {
    card.ondragstart = (e) => {
      draggedReceiptId = card.dataset.receiptId || '';
      draggedReceiptNum = card.dataset.receiptNum || '';
      card.classList.add('dragging');
      if(e.dataTransfer){
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggedReceiptId || draggedReceiptNum);
      }
    };
    card.ondragend = () => {
      card.classList.remove('dragging');
      rootEl.querySelectorAll('.odoo-kanban-col.drag-over').forEach(c => c.classList.remove('drag-over'));
    };
  });

  rootEl.querySelectorAll('.odoo-kanban-col[data-kanban-stage]').forEach(col => {
    col.ondragover = (e) => {
      e.preventDefault();
      if(e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      col.classList.add('drag-over');
    };
    col.ondragleave = (e) => {
      if(!col.contains(e.relatedTarget)) col.classList.remove('drag-over');
    };
    col.ondrop = async (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const targetStage = col.dataset.kanbanStage;
      const rId = draggedReceiptId || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
      if(!rId || !targetStage) return;
      const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(rId, draggedReceiptNum) : null;
      if(!rec || rec.status === targetStage) return;

      if(typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.canTransitionReceiptStatus === 'function'){
        if(!FinanceEngine.canTransitionReceiptStatus(rec.status, targetStage)){
          showToast(`لا يمكن نقل الإيصال مباشرة من "${rec.status}" إلى "${targetStage}"`, 'warning', 3200);
          return;
        }
      }
      if(targetStage === 'مكتمل' && (!rec.qcReport || !rec.qcReport.passed) && typeof openPostRepairQcModal === 'function'){
        openPostRepairQcModal(rec, async () => {
          rec.status = 'مكتمل';
          if(!rec.completedAt) rec.completedAt = new Date().toISOString();
          if(typeof recordReceiptStageTransition === 'function') recordReceiptStageTransition(rec, 'مكتمل', (state.user && state.user.name) || 'نظام');
          rec.updatedAt = new Date().toISOString();
          rec.updatedBy = (state.user && state.user.name) || 'نظام';
          if(typeof onUpdated === 'function') onUpdated();
          await saveReceiptRemote(rec);
          showToast(`تم اجتياز فحص الجودة ونقل #${rec.receiptNumber} إلى «مكتمل»`, 'success');
        });
        return;
      }
      if(targetStage === 'تم التسليم'){
        if(typeof openDeliverDeviceModalDirect === 'function'){
          openDeliverDeviceModalDirect(rec.id || rec.receiptNumber, rec.receiptNumber);
          return;
        }
      }
      const prevStage = rec.status;
      // Multi-record Kanban Drag & Drop if dragged card is part of a multi-selection
      const selIds = Array.isArray(state.selectedReceiptIds) ? state.selectedReceiptIds : [];
      const recKey = String(rec.id || rec.receiptNumber);
      const batchTargets = (selIds.length > 1 && selIds.includes(recKey))
        ? selIds.map(id => (typeof findReceiptByIdOrNum === 'function' ? findReceiptByIdOrNum(id) : null)).filter(x => x && x.status !== targetStage)
        : [rec];
      const validTargets = batchTargets.filter(item => {
        if(typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.canTransitionReceiptStatus === 'function'){
          return FinanceEngine.canTransitionReceiptStatus(item.status, targetStage);
        }
        return true;
      });
      if(!validTargets.length){
        showToast(`لا يمكن نقل العناصر المحددة إلى "${targetStage}"`, 'warning');
        return;
      }
      const snapshot = validTargets.map(item => ({ item, prev: item.status }));
      validTargets.forEach(item => {
        item.status = targetStage;
        if(targetStage === 'مكتمل' && !item.completedAt) item.completedAt = new Date().toISOString();
        if(typeof recordReceiptStageTransition === 'function') recordReceiptStageTransition(item, targetStage, (state.user && state.user.name) || 'نظام');
        if(typeof appendChatterEvent === 'function') appendChatterEvent(item, { cat: 'diff', author: (state.user && state.user.name) || 'نظام', text: `نقل كانبان إلى مرحلة: ${targetStage}` });
        item.updatedBy = state.user ? state.user.name : 'نظام';
        item.updatedAt = new Date().toISOString();
      });
      if(typeof onUpdated === 'function') onUpdated();
      try {
        await Promise.all(validTargets.map(item => saveReceiptRemote(item)));
        const msg = validTargets.length > 1
          ? `تم نقل ${validTargets.length} إيصالات إلى مرحلة "${targetStage}"`
          : `تم نقل الإيصال #${rec.receiptNumber} إلى مرحلة "${targetStage}"`;
        if(typeof showUndoToast === 'function'){
          showUndoToast(msg, async () => {
            snapshot.forEach(s => { s.item.status = s.prev; });
            if(typeof onUpdated === 'function') onUpdated();
            await Promise.all(snapshot.map(s => saveReceiptRemote(s.item)));
            showToast('تم التراجع عن نقل المرحلة', 'info', 2000);
          });
        } else {
          showToast(msg, 'success', 2400);
        }
      } catch(err){
        snapshot.forEach(s => { s.item.status = s.prev || prevStage; });
        if(typeof onUpdated === 'function') onUpdated();
        showToast('تعذر تحديث حالة الإيصال: ' + ((err && err.message) || err), 'error');
      }
    };
  });
}

function renderMaintenanceView(list){
  const mode = state.maintenanceViewMode || 'table';
  if(mode === 'gantt' && typeof renderOdooMaintenanceGantt === 'function') return renderOdooMaintenanceGantt(list);
  if(mode === 'cards') return archiveCards(list);
  if(mode === 'kanban') return archiveKanban(list);
  return archiveTable(list);
}

function getFilteredArchiveReceipts(){
  const f = state.archiveFilter;
  if(!f.group) f.group = 'all';
  let list = [...state.receipts];

  if(f.group==='needsAction'){
    list = list.filter(r => (typeof doesReceiptNeedAction === 'function') ? doesReceiptNeedAction(r) : false);
  } else if(f.group==='myActivities'){
    const me = (state.user && state.user.name) || '';
    list = list.filter(r => Array.isArray(r.activities) && r.activities.some(a => a && !a.done && (!me || a.assignee === me || a.assigneeType === 'role')));
  } else if(f.group==='overdue'){
    list = list.filter(r => getReceiptOverdueDays(r) > 7);
  } else if(f.group==='delayed48h'){
    list = list.filter(r=>{
      if(r.status==='مكتمل' || r.status==='تم التسليم' || r.status==='ملغي' || r.status==='تعذرت الصيانة' || r.status==='رفض العميل') return false;
      const dStr = r.receivedAt || r.date || r.Date || '';
      if(!dStr) return false;
      const t = new Date(dStr).getTime();
      return !isNaN(t) && (Date.now() - t) / 3600000 >= 48;
    });
  } else if(f.group==='unclaimed'){
    list = list.filter(r=>{
      if(r.status==='تم التسليم' || r.status==='ملغي') return false;
      const dStr = r.completedAt || r.updatedAt || r.deliveryDate || r.receivedAt || r.date || r.Date || '';
      if(!dStr) return false;
      const t = new Date(dStr).getTime();
      return !isNaN(t) && (Date.now() - t) / 86400000 > 30;
    });
  } else if(f.group==='quotationWaiting'){
    list = list.filter(r => (r.quotationStatus === 'sent' || r.status === 'بانتظار موافقة العميل') && r.quotationStatus !== 'approved' && r.quotationStatus !== 'rejected');
  } else if(f.group==='warranty'){
    const todayStr = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10);
    list = list.filter(r => r.previousReceiptId || r.reIntakeReason || (r.warrantyEnd && r.warrantyEnd >= todayStr) || r.isUnderWarranty);
  } else {
    const groupStatuses = STATUS_GROUPS[f.group] ? STATUS_GROUPS[f.group].statuses : null;
    if(groupStatuses) list = list.filter(r=>groupStatuses.includes(r.status));
  }

  if(f.q) {
    const norm = (typeof normalizeSearchText === 'function') ? normalizeSearchText : (s => String(s || '').toLowerCase().trim());
    const qTerm = norm(f.q);
    const qDigits = qTerm.replace(/\D/g, '');
    list = list.filter(r => {
      const rNum = norm(r.receiptNumber||'');
      const rName = norm(extractCustomerName(r));
      const rTitle = norm(extractCustomerTitle(r));
      const rPhoneRaw = extractCustomerPhone(r);
      const rPhone = norm(rPhoneRaw);
      const rPhoneDigits = rPhone.replace(/\D/g, '');
      const rModel = norm(r.device && r.device.model ? r.device.model : '');
      const rBrand = norm(r.device && r.device.brand ? (r.device.brand==='أخرى' ? r.device.brandOther : r.device.brand) : '');
      const rImei = norm((r.device && r.device.imei) || '');
      return rNum.includes(qTerm) || rName.includes(qTerm) || rTitle.includes(qTerm) || rPhone.includes(qTerm) || (qDigits.length >= 3 && rPhoneDigits.includes(qDigits)) || rModel.includes(qTerm) || rBrand.includes(qTerm) || (rImei && rImei.includes(qTerm));
    });
  }
  if(f.status) list = list.filter(r=>r.status===f.status);
  if(f.tech) list = list.filter(r=>r.technician===f.tech);
  if(f.team) {
    list = list.filter(r => {
      const rTeam = r.team || ((typeof inferRepairTeam === 'function') ? inferRepairTeam(r) : '');
      return rTeam === f.team;
    });
  }

  return list;
}

function renderArchive(main){
  main = main || document.getElementById('main');
  if(!main) return;
  const f = state.archiveFilter;
  if(!f.group) f.group = 'all';
  if(f.groupBy === undefined) f.groupBy = '';
  if(!state._archivePager) state._archivePager = { page: 1, pageSize: 40 };

  // Preserve focus & cursor position if fq input was active prior to full re-render
  const activeEl = document.activeElement;
  const wasFqActive = (activeEl && activeEl.id === 'fq');
  const selStart = wasFqActive ? activeEl.selectionStart : null;
  const selEnd = wasFqActive ? activeEl.selectionEnd : null;

  const list = getFilteredArchiveReceipts();
  const ordered = list.slice().reverse();
  const isKanban = state.maintenanceViewMode === 'kanban' || state.maintenanceViewMode === 'gantt';
  const pager = state._archivePager;
  const totalCount = ordered.length;
  const effectivePageSize = (isKanban || pager.pageSize === 0) ? Math.max(totalCount, 1) : pager.pageSize;
  const totalPages = Math.max(1, Math.ceil(totalCount / effectivePageSize));
  if(pager.page > totalPages) pager.page = totalPages;
  if(pager.page < 1) pager.page = 1;
  const startIdx = (pager.page - 1) * effectivePageSize;
  const endIdx = Math.min(totalCount, startIdx + effectivePageSize);
  const pageSlice = ordered.slice(startIdx, endIdx);

  const GROUP_BY_OPTIONS = [
    { key: '', label: 'بدون تجميع' },
    { key: 'status', label: 'تجميع حسب الحالة' },
    { key: 'tech', label: 'تجميع حسب الفني' },
    { key: 'category', label: 'تجميع حسب فئة الجهاز' },
    { key: 'date', label: 'تجميع حسب التاريخ' }
  ];

  function buildActiveFacetsHtml(){
    const pills = [];
    if(f.group && f.group !== 'all'){
      const gLbl = (STATUS_GROUPS[f.group] && STATUS_GROUPS[f.group].label) || f.group;
      pills.push(`<span class="odoo-facet-pill"><span>${escapeHtml(gLbl)}</span><button type="button" class="odoo-facet-remove" data-rm-facet="group" title="إزالة الفلتر">&times;</button></span>`);
    }
    if(f.status){
      pills.push(`<span class="odoo-facet-pill"><span>الحالة: ${escapeHtml(f.status)}</span><button type="button" class="odoo-facet-remove" data-rm-facet="status" title="إزالة">&times;</button></span>`);
    }
    if(f.tech){
      pills.push(`<span class="odoo-facet-pill"><span>الفني: ${escapeHtml(f.tech)}</span><button type="button" class="odoo-facet-remove" data-rm-facet="tech" title="إزالة">&times;</button></span>`);
    }
    if(f.groupBy){
      const gbLbl = (GROUP_BY_OPTIONS.find(x => x.key === f.groupBy) || {}).label || f.groupBy;
      pills.push(`<span class="odoo-facet-pill facet-group"><span>${escapeHtml(gbLbl)}</span><button type="button" class="odoo-facet-remove" data-rm-facet="groupBy" title="إلغاء التجميع">&times;</button></span>`);
    }
    if(f.team){
      const tObj = (typeof DEFAULT_REPAIR_TEAMS !== 'undefined' ? DEFAULT_REPAIR_TEAMS : []).find(x => x.id === f.team);
      pills.push(`<span class="odoo-facet-pill"><span>الفريق: ${escapeHtml((tObj && tObj.name) || f.team)}</span><button type="button" class="odoo-facet-remove" data-rm-facet="team" title="إزالة">&times;</button></span>`);
    }
    return pills.join('');
  }

  function buildSearchPopoverHtml(){
    const favs = (typeof getSavedSearchFavorites === 'function') ? getSavedSearchFavorites('maintenance_archive') : [];
    const quickGroups = ['all', 'active', 'underCheck', 'quotationWaiting', 'awaitParts', 'inRepair', 'delayed48h', 'done', 'delivered', 'overdue', 'unclaimed', 'warranty', 'rejected'];
    return `
      <div class="odoo-search-popover" id="archSearchPopover" style="display:none;">
        <div class="odoo-sp-col">
          <div class="odoo-sp-col-title">${getSvgIcon('filter', 12)} <span>تصفية</span></div>
          ${quickGroups.map(gk => {
            const g = STATUS_GROUPS[gk];
            if(!g) return '';
            return `<button type="button" class="odoo-sp-opt ${f.group===gk?'active':''}" data-pop-group="${escapeHtml(gk)}"><span>${escapeHtml(g.label)}</span>${f.group===gk?getSvgIcon('check', 12):''}</button>`;
          }).join('')}
        </div>
        <div class="odoo-sp-col">
          <div class="odoo-sp-col-title">${getSvgIcon('layers', 12)} <span>تجميع حسب</span></div>
          ${GROUP_BY_OPTIONS.map(opt => `
            <button type="button" class="odoo-sp-opt ${f.groupBy===opt.key?'active':''}" data-pop-groupby="${escapeHtml(opt.key)}">
              <span>${escapeHtml(opt.label)}</span>${f.groupBy===opt.key?getSvgIcon('check', 12):''}
            </button>
          `).join('')}
          <div style="border-top:1px solid var(--line);margin-top:8px;padding-top:8px;">
            <label style="font-size:11px;margin-bottom:4px;color:var(--ink-secondary);">تصفية حسب الفني:</label>
            <select id="ftech" style="padding:5px 8px;font-size:12px;"><option value="">كل الفنيين</option>${state.technicians.map(t=>`<option ${f.tech===t?'selected':''}>${escapeHtml(t)}</option>`).join('')}</select>
            <label style="font-size:11px;margin:8px 0 4px;color:var(--ink-secondary);">حالة محددة:</label>
            <select id="fstatus" style="padding:5px 8px;font-size:12px;"><option value="">كل الحالات</option>${STATUSES.map(s=>`<option ${f.status===s.v?'selected':''}>${escapeHtml(s.icon)} ${escapeHtml(s.v)}</option>`).join('')}</select>
          </div>
        </div>
        <div class="odoo-sp-col">
          <div class="odoo-sp-col-title">${getSvgIcon('star', 12)} <span>المفضلة</span></div>
          <div style="display:flex;gap:4px;margin-bottom:6px;">
            <input type="text" id="archFavNameInp" placeholder="اسم البحث..." style="padding:5px 7px;font-size:11.5px;min-width:0;">
            <button type="button" class="btn btn-primary btn-xs" id="archSaveFavBtn" style="white-space:nowrap;">حفظ</button>
          </div>
          <div id="archFavsList" style="display:flex;flex-direction:column;gap:3px;max-height:220px;overflow-y:auto;">
            ${favs.length === 0 ? '<div style="font-size:11px;color:var(--ink-secondary);padding:6px;">لا توجد عمليات بحث محفوظة بعد.</div>' : favs.map(fv => `
              <div style="display:flex;align-items:center;gap:4px;">
                <button type="button" class="odoo-sp-opt" style="flex:1;" data-apply-fav="${escapeHtml(fv.id)}">${escapeHtml(fv.label)}</button>
                <button type="button" class="btn btn-ghost btn-xs" data-del-fav="${escapeHtml(fv.id)}" style="color:var(--red);padding:2px 5px;" title="حذف">&times;</button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  main.innerHTML = `
    <div class="odoo-fcp">
      <div class="odoo-fcp-row1">
        <div class="odoo-fcp-left">
          <div>
            <nav class="odoo-fcp-breadcrumb" aria-label="مسار التنقل">
              <button type="button" class="odoo-fcp-bc-link" id="archBcHub">المركز الرئيسي</button>
              <span>/</span>
              <button type="button" class="odoo-fcp-bc-link" id="archBcDash">الصيانة</button>
              <span>/</span>
              <b>أرشيف الإيصالات</b>
            </nav>
            <div style="display:flex;align-items:center;gap:10px;margin-top:2px;">
              <h2 class="odoo-fcp-title">${getSvgIcon("archive", 19)} أرشيف الصيانة</h2>
              <span class="mono" id="archCountBadge" style="font-size:11.5px;font-weight:700;color:var(--ink-secondary);background:var(--paper3);padding:2px 8px;border-radius:999px;border:1px solid var(--line);">${totalCount} إيصال</span>
            </div>
          </div>
          <button class="btn btn-primary btn-sm" id="archNewReceiptBtn" style="font-weight:800;">${getSvgIcon("plus", 14)} جديد</button>
          <div class="odoo-actions-menu-wrap">
            <button type="button" class="btn btn-ghost btn-sm" id="archActionsMenuBtn">${getSvgIcon("sliders", 13)} إجراءات ▾</button>
            <div class="odoo-actions-dropdown" id="archActionsDropdown" style="display:none;">
              <button type="button" id="archOpenCalendarBtn">${getSvgIcon("calendar", 13)} تقويم مواعيد التسليم (Alt+C)</button>
              <button type="button" id="archBulkOverdueBtn">${WA_ICON} تذكير المتروكة (+7 أيام)</button>
              <button type="button" id="archBulkUnclaimedBtn" style="color:var(--amber-text);">${WA_ICON} غير المطالب بها (+30 يوم)</button>
              <button type="button" id="archRecoverPhonesBtn">${getSvgIcon("refresh", 13)} استرداد الهواتف التائهة</button>
              <button type="button" id="archGotoCustBtn">${getSvgIcon("users", 13)} دليل وسجل العملاء</button>
              <button type="button" id="exportArchiveExcelBtn">${getSvgIcon("download", 13)} تصدير CSV (Excel)</button>
            </div>
          </div>
        </div>

        <!-- Odoo 20 Faceted Search Omnibox -->
        <div class="odoo-fcp-search-wrap">
          <div class="odoo-facet-box" id="archFacetBox">
            <div class="odoo-facet-main">
              <span style="color:var(--ink-secondary);display:inline-flex;flex-shrink:0;">${getSvgIcon("search", 14)}</span>
              <span id="archFacetsSlot" style="display:inline-flex;flex-wrap:wrap;gap:4px;">${buildActiveFacetsHtml()}</span>
              <input id="fq" class="odoo-facet-input" placeholder="ابحث برقم الإيصال، العميل، الهاتف، الموديل، IMEI..." value="${escapeHtml(f.q || '')}">
            </div>
            <div class="odoo-facet-controls">
              <span id="clearFiltersSlot">${(f.q||f.status||f.tech||f.group!=='all'||f.groupBy) ? `<button type="button" class="odoo-facet-remove" id="clearFiltersBtn" title="مسح جميع الفلاتر" style="font-size:15px;padding:0 4px;">&times;</button>` : ''}</span>
              <button type="button" class="odoo-facet-drop-btn" id="archPopoverToggleBtn" title="تصفية، تجميع حسب، والمفضلة (Odoo 20)">▾</button>
            </div>
          </div>
          ${buildSearchPopoverHtml()}
        </div>

        <div class="odoo-fcp-right">
          <div class="odoo-pager" id="archPagerBox">
            <span class="mono" id="archPagerLabel">${totalCount === 0 ? '0' : `${startIdx + 1}-${endIdx} / ${totalCount}`}</span>
            <button type="button" class="odoo-pager-btn" id="archPagerPrev" ${pager.page <= 1 ? 'disabled' : ''} title="الصفحة السابقة">‹</button>
            <button type="button" class="odoo-pager-btn" id="archPagerNext" ${pager.page >= totalPages ? 'disabled' : ''} title="الصفحة التالية">›</button>
          </div>
          <div class="odoo-actions-menu-wrap">
            <button type="button" class="btn btn-ghost btn-sm" id="archColsBtn" title="إظهار وإخفاء أعمدة الجدول">${getSvgIcon("sliders", 13)} الأعمدة ▾</button>
            <div class="odoo-actions-dropdown" id="archColsDropdown" style="display:none;min-width:190px;padding:8px;">
              <div style="font-size:11px;font-weight:800;color:var(--ink-secondary);padding:2px 4px 6px;border-bottom:1px solid var(--line);margin-bottom:4px;">أعمدة الجدول</div>
              ${(() => {
                const cols = [
                  { key: 'receipt', label: 'رقم الإيصال والتاريخ' },
                  { key: 'customer', label: 'العميل والهاتف' },
                  { key: 'device', label: 'الأجهزة والعطل' },
                  { key: 'tech', label: 'الفني المسؤول' },
                  { key: 'status', label: 'الحالة والضمان' },
                  { key: 'cost', label: 'التكلفة' },
                  { key: 'paid', label: 'المدفوع' },
                  { key: 'remaining', label: 'المتبقي' }
                ];
                const vis = (typeof getOdooVisibleColumns === 'function') ? getOdooVisibleColumns('maintenance_archive', cols) : {};
                return cols.map(c => `
                  <label style="display:flex;align-items:center;gap:8px;padding:4px 6px;margin:0;cursor:pointer;font-size:12px;font-weight:600;">
                    <input type="checkbox" data-arch-col="${c.key}" ${vis[c.key] !== false ? 'checked' : ''} style="width:14px;height:14px;margin:0;">
                    <span>${c.label}</span>
                  </label>
                `).join('');
              })()}
            </div>
          </div>
          <div class="view-mode-toggle">
            <button type="button" class="view-mode-btn ${(!state.maintenanceViewMode || state.maintenanceViewMode==='table')?'active':''}" id="archViewTableBtn" title="عرض جدول">${getSvgIcon("fileText", 13)} جدول</button>
            <button type="button" class="view-mode-btn ${state.maintenanceViewMode==='kanban'?'active':''}" id="archViewKanbanBtn" title="لوحة كانبان التفاعلية (سحب وإفلات)">${getSvgIcon("layers", 13)} كانبان</button>
            <button type="button" class="view-mode-btn ${state.maintenanceViewMode==='gantt'?'active':''}" id="archViewGanttBtn" title="مخطط جانت لتوزيع طاقة الفنيين (Odoo 20)">${getSvgIcon("calendar", 13)} جانت</button>
            <button type="button" class="view-mode-btn ${state.maintenanceViewMode==='cards'?'active':''}" id="archViewCardsBtn" title="عرض بطاقات ذكية">${getSvgIcon("folder", 13)} بطاقات</button>
          </div>
        </div>
      </div>

      <!-- Quick Status Chips Ribbon -->
      <div class="chip-group" id="groupTabs" style="gap:5px;">
        ${['all','needsAction','myActivities','active','underCheck','quotationWaiting','awaitParts','inRepair','outsourced','delayed48h','done','delivered','overdue','warranty','rejected'].map(k => {
          const g = STATUS_GROUPS[k];
          if(!g) return '';
          return `<div class="chip ${f.group===k?'sel':''}" data-g="${escapeHtml(k)}" role="button" tabindex="0" style="padding:4px 10px;font-size:11.5px;">${escapeHtml(g.label)}</div>`;
        }).join('')}
      </div>

      <!-- Repair Teams Filter Bar (Odoo 20 Teams) -->
      ${(typeof DEFAULT_REPAIR_TEAMS !== 'undefined' && DEFAULT_REPAIR_TEAMS.length) ? `
        <div class="chip-group" id="teamTabs" style="gap:5px;margin-top:5px;padding-top:5px;border-top:1px dashed var(--line);">
          <span style="font-size:11px;font-weight:800;color:var(--ink-secondary);align-self:center;margin-left:4px;">الفرق:</span>
          <div class="chip ${!f.team ? 'sel' : ''}" data-team="" role="button" tabindex="0" style="padding:2px 9px;font-size:11px;">كل الفرق</div>
          ${DEFAULT_REPAIR_TEAMS.map(tm => `<div class="chip ${f.team === tm.id ? 'sel' : ''}" data-team="${escapeHtml(tm.id)}" role="button" tabindex="0" style="padding:2px 9px;font-size:11px;">${escapeHtml(tm.name)}</div>`).join('')}
        </div>
      ` : ''}
    </div>

    <div id="archBatchActionSlot"></div>
    <div id="unifiedSelectionTopSlot"></div>

    <div id="archListContainer">
      ${pageSlice.length===0 ? '<div class="empty">لا توجد نتائج مطابقة لخيارات البحث.</div>' : renderMaintenanceView(pageSlice)}
    </div>
  `;

  // Restore focus if fq input was active prior to full re-render
  if(wasFqActive){
    const restoredFq = document.getElementById('fq');
    if(restoredFq){
      restoredFq.focus();
      try { restoredFq.setSelectionRange(selStart, selEnd); } catch(err){ console.warn('[archive] selection restore failed:', err); }
    }
  }

  // Live in-place update function: updates ONLY the list, facets, pager & counter without destroying #fq
  const updateListOnly = () => {
    const container = document.getElementById('archListContainer');
    const badge = document.getElementById('archCountBadge');
    const clearSlot = document.getElementById('clearFiltersSlot');
    const facetsSlot = document.getElementById('archFacetsSlot');
    const pagerLbl = document.getElementById('archPagerLabel');
    const pagerPrev = document.getElementById('archPagerPrev');
    const pagerNext = document.getElementById('archPagerNext');
    if(!container){
      renderArchive(main);
      return;
    }
    const filteredList = getFilteredArchiveReceipts().slice().reverse();
    const tCount = filteredList.length;
    const isKb = state.maintenanceViewMode === 'kanban' || state.maintenanceViewMode === 'gantt';
    const effSize = (isKb || pager.pageSize === 0) ? Math.max(tCount, 1) : pager.pageSize;
    const tPages = Math.max(1, Math.ceil(tCount / effSize));
    if(pager.page > tPages) pager.page = tPages;
    if(pager.page < 1) pager.page = 1;
    const sIdx = (pager.page - 1) * effSize;
    const eIdx = Math.min(tCount, sIdx + effSize);
    const slice = filteredList.slice(sIdx, eIdx);

    if(badge) badge.textContent = `${tCount} إيصال`;
    if(pagerLbl) pagerLbl.textContent = tCount === 0 ? '0' : `${sIdx + 1}-${eIdx} / ${tCount}`;
    if(pagerPrev) pagerPrev.disabled = pager.page <= 1;
    if(pagerNext) pagerNext.disabled = pager.page >= tPages;
    if(facetsSlot){
      facetsSlot.innerHTML = buildActiveFacetsHtml();
      bindFacetRemovers();
    }

    container.innerHTML = slice.length === 0
      ? '<div class="empty">لا توجد نتائج مطابقة لخيارات البحث.</div>'
      : renderMaintenanceView(slice);

    if(clearSlot){
      clearSlot.innerHTML = (f.q || f.status || f.tech || f.group !== 'all' || f.groupBy)
        ? '<button type="button" class="odoo-facet-remove" id="clearFiltersBtn" title="مسح جميع الفلاتر" style="font-size:15px;padding:0 4px;">&times;</button>'
        : '';
      const newClearBtn = document.getElementById('clearFiltersBtn');
      if(newClearBtn) newClearBtn.onclick = handleClearFilters;
    }

    attachRowActions(container);
    attachKanbanDragDropHandlers(container, updateListOnly);
    if(typeof window.renderUnifiedSelectionBar === 'function'){
      window.renderUnifiedSelectionBar();
    }
  };

  function bindFacetRemovers(){
    document.querySelectorAll('[data-rm-facet]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const k = btn.dataset.rmFacet;
        if(k === 'group'){
          f.group = 'all';
          document.querySelectorAll('#groupTabs .chip').forEach(ch => ch.classList.toggle('sel', ch.dataset.g === 'all'));
        } else if(k === 'status'){
          f.status = '';
          const el = document.getElementById('fstatus');
          if(el) el.value = '';
        } else if(k === 'tech'){
          f.tech = '';
          const el = document.getElementById('ftech');
          if(el) el.value = '';
        } else if(k === 'groupBy'){
          f.groupBy = '';
        } else if(k === 'team'){
          f.team = '';
          document.querySelectorAll('#teamTabs .chip').forEach(ch => ch.classList.toggle('sel', !ch.dataset.team));
        }
        pager.page = 1;
        updateListOnly();
      };
    });
  }

  window.updateArchiveListOnly = updateListOnly;
  window.updateReceiptStatusDOM = function(receiptIdOrNum, newStatus){
    if(!receiptIdOrNum || !newStatus) return;
    const qStr = String(receiptIdOrNum).trim().toLowerCase();
    const st = STATUSES.find(s => s.v === newStatus) || STATUSES[0];
    const elements = Array.from(document.querySelectorAll('[data-receipt-id], [data-receipt-num]')).filter(el => {
      const id = String(el.dataset.receiptId || '').trim().toLowerCase();
      const num = String(el.dataset.receiptNum || '').trim().toLowerCase();
      return id === qStr || num === qStr;
    });
    elements.forEach(el => {
      const badge = el.querySelector('.status-badge');
      if(badge){
        badge.className = `status-badge ${st.cls}`;
        badge.textContent = newStatus;
      }
    });
  };

  const handleClearFilters = () => {
    f.q = '';
    f.status = '';
    f.tech = '';
    f.team = '';
    f.group = 'all';
    f.groupBy = '';
    pager.page = 1;
    const fqEl = document.getElementById('fq');
    if(fqEl) fqEl.value = '';
    const fstEl = document.getElementById('fstatus');
    if(fstEl) fstEl.value = '';
    const ftEl = document.getElementById('ftech');
    if(ftEl) ftEl.value = '';
    document.querySelectorAll('#groupTabs .chip').forEach(ch => {
      ch.classList.toggle('sel', ch.dataset.g === 'all');
    });
    document.querySelectorAll('#teamTabs .chip').forEach(ch => {
      ch.classList.toggle('sel', !ch.dataset.team);
    });
    updateListOnly();
    if(fqEl) fqEl.focus();
  };

  // Breadcrumb navigation
  const bcHub = document.getElementById('archBcHub');
  if(bcHub) bcHub.onclick = () => { state.currentSection = null; render(); };
  const bcDash = document.getElementById('archBcDash');
  if(bcDash) bcDash.onclick = () => { state.tab = 'dashboard'; renderMain(); };

  // Actions dropdown toggle
  const actBtn = document.getElementById('archActionsMenuBtn');
  const actMenu = document.getElementById('archActionsDropdown');
  const popBtn = document.getElementById('archPopoverToggleBtn');
  const popEl = document.getElementById('archSearchPopover');
  if(actBtn && actMenu){
    actBtn.onclick = (e) => {
      e.stopPropagation();
      const willOpen = actMenu.style.display === 'none';
      const colsM = document.getElementById('archColsDropdown');
      if(colsM) colsM.style.display = 'none';
      if(popEl) popEl.style.display = 'none';
      if(popBtn) popBtn.classList.remove('open');
      actMenu.style.display = willOpen ? 'flex' : 'none';
    };
  }

  // Odoo 20 3-Column Search Popover toggle & handlers
  if(popBtn && popEl){
    popBtn.onclick = (e) => {
      e.stopPropagation();
      const willOpen = popEl.style.display === 'none';
      const colsM = document.getElementById('archColsDropdown');
      if(colsM) colsM.style.display = 'none';
      if(actMenu) actMenu.style.display = 'none';
      popEl.style.display = willOpen ? 'grid' : 'none';
      popBtn.classList.toggle('open', willOpen);
    };
    popEl.onclick = (e) => e.stopPropagation();
    popEl.querySelectorAll('[data-pop-group]').forEach(btn => {
      btn.onclick = () => {
        f.group = btn.dataset.popGroup;
        pager.page = 1;
        document.querySelectorAll('#groupTabs .chip').forEach(ch => ch.classList.toggle('sel', ch.dataset.g === f.group));
        popEl.querySelectorAll('[data-pop-group]').forEach(b2 => b2.classList.toggle('active', b2.dataset.popGroup === f.group));
        updateListOnly();
      };
    });
    popEl.querySelectorAll('[data-pop-groupby]').forEach(btn => {
      btn.onclick = () => {
        f.groupBy = btn.dataset.popGroupby;
        if(f.groupBy && state.maintenanceViewMode !== 'table'){
          state.maintenanceViewMode = 'table';
        }
        popEl.querySelectorAll('[data-pop-groupby]').forEach(b2 => b2.classList.toggle('active', b2.dataset.popGroupby === f.groupBy));
        updateListOnly();
      };
    });
    const saveFavBtn = popEl.querySelector('#archSaveFavBtn');
    if(saveFavBtn){
      saveFavBtn.onclick = () => {
        const nameInp = popEl.querySelector('#archFavNameInp');
        const lbl = (nameInp ? nameInp.value.trim() : '') || (STATUS_GROUPS[f.group] ? STATUS_GROUPS[f.group].label : 'بحث مخصص');
        if(typeof saveSearchFavorite === 'function'){
          const archColDefs = [{key:'receipt'},{key:'customer'},{key:'device'},{key:'tech'},{key:'status'},{key:'cost'},{key:'paid'},{key:'remaining'}];
          const colsSnap = (typeof getOdooVisibleColumns === 'function') ? getOdooVisibleColumns('maintenance_archive', archColDefs) : null;
          saveSearchFavorite('maintenance_archive', { label: lbl, filter: Object.assign({}, f, { columns: colsSnap }), groupBy: f.groupBy, viewMode: state.maintenanceViewMode });
          showToast('تم حفظ البحث والأعمدة في المفضلة بنجاح', 'success', 2000);
          renderArchive(main);
        }
      };
    }
    popEl.querySelectorAll('[data-apply-fav]').forEach(btn => {
      btn.onclick = () => {
        const favs = (typeof getSavedSearchFavorites === 'function') ? getSavedSearchFavorites('maintenance_archive') : [];
        const found = favs.find(x => x.id === btn.dataset.applyFav);
        if(found && found.filter){
          if(found.filter.columns && typeof setOdooVisibleColumns === 'function'){
            setOdooVisibleColumns('maintenance_archive', found.filter.columns);
          }
          Object.assign(f, found.filter);
          if(found.viewMode) state.maintenanceViewMode = found.viewMode;
          pager.page = 1;
          renderArchive(main);
        }
      };
    });
    popEl.querySelectorAll('[data-del-fav]').forEach(btn => {
      btn.onclick = () => {
        if(typeof deleteSearchFavorite === 'function'){
          deleteSearchFavorite('maintenance_archive', btn.dataset.delFav);
          renderArchive(main);
        }
      };
    });
  }

  const archColsBtn = document.getElementById('archColsBtn');
  const archColsMenu = document.getElementById('archColsDropdown');
  if(archColsBtn && archColsMenu){
    archColsBtn.onclick = (e) => {
      e.stopPropagation();
      const willOpen = archColsMenu.style.display === 'none';
      if(actMenu) actMenu.style.display = 'none';
      if(popEl) popEl.style.display = 'none';
      if(popBtn) popBtn.classList.remove('open');
      archColsMenu.style.display = willOpen ? 'block' : 'none';
    };
    archColsMenu.onclick = (e) => e.stopPropagation();
    archColsMenu.querySelectorAll('[data-arch-col]').forEach(cb => {
      cb.onchange = () => {
        const defs = [{key:'receipt'},{key:'customer'},{key:'device'},{key:'tech'},{key:'status'},{key:'cost'},{key:'paid'},{key:'remaining'}];
        if(typeof getOdooVisibleColumns === 'function' && typeof setOdooVisibleColumns === 'function'){
          const cur = getOdooVisibleColumns('maintenance_archive', defs);
          cur[cb.dataset.archCol] = cb.checked;
          setOdooVisibleColumns('maintenance_archive', cur);
          if(typeof applyTableColumnVisibility === 'function'){
            applyTableColumnVisibility(document.getElementById('archListContainer'), cur);
          }
        }
      };
    });
  }

  const archCalBtn = document.getElementById('archOpenCalendarBtn');
  if(archCalBtn) archCalBtn.onclick = () => {
    closePopovers();
    if(typeof openOdooCalendarDrawer === 'function') openOdooCalendarDrawer('maintenance');
  };

  // Batch Action Bar helper (for multi-selected receipts)
  const renderBatchBar = () => {
    const slot = document.getElementById('archBatchActionSlot');
    if(!slot) return;
    const ids = Array.isArray(state.selectedReceiptIds) ? state.selectedReceiptIds : [];
    if(ids.length < 2){ slot.innerHTML = ''; return; }
    slot.innerHTML = `
      <div class="odoo-batch-bar">
        <div style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:800;">
          ${getSvgIcon('checkCircle', 15)}
          <span>تم تحديد <span class="mono">${ids.length}</span> إيصالات للعمليات الجماعية</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <select id="archBatchStatusSel" style="width:auto;padding:4px 8px;font-size:12px;font-weight:700;">
            <option value="">تغيير الحالة إلى...</option>
            ${['قيد الفحص','بانتظار موافقة العميل','بانتظار قطعة غيار','الصيانة','مكتمل'].map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
          </select>
          <select id="archBatchTechSel" style="width:auto;padding:4px 8px;font-size:12px;font-weight:700;">
            <option value="">تعيين فني...</option>
            ${(state.technicians || []).map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-primary btn-xs" id="archBatchApplyBtn">تطبيق على الكل</button>
          <button type="button" class="btn btn-ghost btn-xs" id="archBatchClearBtn">إلغاء التحديد</button>
        </div>
      </div>
    `;
    const clearBatch = slot.querySelector('#archBatchClearBtn');
    if(clearBatch) clearBatch.onclick = () => { state.selectedReceiptIds = []; renderBatchBar(); updateListOnly(); };
    const applyBatch = slot.querySelector('#archBatchApplyBtn');
    if(applyBatch) applyBatch.onclick = async () => {
      const newStatus = slot.querySelector('#archBatchStatusSel')?.value || '';
      const newTech = slot.querySelector('#archBatchTechSel')?.value || '';
      if(!newStatus && !newTech){ showToast('اختر حالة أو فنياً للتطبيق الجماعي', 'info'); return; }
      const targets = ids.map(id => (typeof findReceiptByIdOrNum === 'function' ? findReceiptByIdOrNum(id) : null)).filter(Boolean);
      const snap = targets.map(r => ({ r, status: r.status, tech: r.technician }));
      targets.forEach(r => {
        if(newStatus && (typeof FinanceEngine === 'undefined' || !FinanceEngine.canTransitionReceiptStatus || FinanceEngine.canTransitionReceiptStatus(r.status, newStatus))){
          r.status = newStatus;
          if(newStatus === 'مكتمل' && !r.completedAt) r.completedAt = new Date().toISOString();
        }
        if(newTech) r.technician = newTech;
        r.updatedAt = new Date().toISOString();
        r.updatedBy = state.user ? state.user.name : 'نظام';
      });
      state.selectedReceiptIds = [];
      state.selectedReceiptId = null;
      updateListOnly();
      renderBatchBar();
      if(typeof window.renderUnifiedSelectionBar === 'function') window.renderUnifiedSelectionBar();
      await Promise.all(targets.map(r => saveReceiptRemote(r)));
      if(typeof showUndoToast === 'function'){
        showUndoToast(`تم تحديث ${targets.length} إيصالات دفعة واحدة`, async () => {
          snap.forEach(s => { s.r.status = s.status; s.r.technician = s.tech; });
          updateListOnly();
          await Promise.all(snap.map(s => saveReceiptRemote(s.r)));
          showToast('تم التراجع عن التحديث الجماعي', 'info', 2000);
        });
      }
    };
  };
  renderBatchBar();
  window.renderArchiveBatchBar = renderBatchBar;
  const origArchUpdate = updateListOnly;
  window.updateArchiveListOnly = () => { origArchUpdate(); renderBatchBar(); };

  // Close popovers on outside click
  const closePopovers = () => {
    if(actMenu) actMenu.style.display = 'none';
    if(archColsMenu) archColsMenu.style.display = 'none';
    if(popEl) popEl.style.display = 'none';
    if(popBtn) popBtn.classList.remove('open');
  };
  main.onclick = (e) => {
    if(!e.target.closest('.odoo-actions-menu-wrap') && !e.target.closest('.odoo-fcp-search-wrap')){
      closePopovers();
    }
  };

  // Pager buttons
  const prevBtn = document.getElementById('archPagerPrev');
  const nextBtn = document.getElementById('archPagerNext');
  if(prevBtn) prevBtn.onclick = () => { if(pager.page > 1){ pager.page--; updateListOnly(); } };
  if(nextBtn) nextBtn.onclick = () => { pager.page++; updateListOnly(); };

  const btnTable = document.getElementById('archViewTableBtn');
  const btnCards = document.getElementById('archViewCardsBtn');
  const btnKanban = document.getElementById('archViewKanbanBtn');
  const btnGantt = document.getElementById('archViewGanttBtn');
  const setMaintViewMode = (mode) => {
    state.maintenanceViewMode = mode;
    try{ localStorage.setItem('microerp_maint_view_mode', mode); }catch(e){ console.warn('[archive] save mode failed:', e); }
    if(btnTable) btnTable.classList.toggle('active', mode === 'table');
    if(btnCards) btnCards.classList.toggle('active', mode === 'cards');
    if(btnKanban) btnKanban.classList.toggle('active', mode === 'kanban');
    if(btnGantt) btnGantt.classList.toggle('active', mode === 'gantt');
    updateListOnly();
  };
  if(btnTable) btnTable.onclick = () => setMaintViewMode('table');
  if(btnCards) btnCards.onclick = () => setMaintViewMode('cards');
  if(btnKanban) btnKanban.onclick = () => setMaintViewMode('kanban');
  if(btnGantt) btnGantt.onclick = () => setMaintViewMode('gantt');

  document.querySelectorAll('#teamTabs .chip').forEach(c => {
    const activateTeam = () => {
      f.team = c.dataset.team || '';
      pager.page = 1;
      document.querySelectorAll('#teamTabs .chip').forEach(ch => ch.classList.toggle('sel', (ch.dataset.team || '') === f.team));
      updateListOnly();
    };
    c.onclick = activateTeam;
    c.onkeydown = (e) => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); activateTeam(); } };
  });

  const archBulkWa = document.getElementById('archBulkOverdueBtn');
  if(archBulkWa) archBulkWa.onclick = ()=>{ closePopovers(); openBulkOverdueWhatsappModal(7); };

  const archBulkUncl = document.getElementById('archBulkUnclaimedBtn');
  if(archBulkUncl) archBulkUncl.onclick = ()=>{
    closePopovers();
    if(typeof openBulkOverdueWhatsappModal === 'function') openBulkOverdueWhatsappModal(30);
  };

  document.getElementById('archNewReceiptBtn').onclick = ()=>{ state.tab='new'; startNewDraft(); };
  document.getElementById('exportArchiveExcelBtn').onclick = ()=>{ closePopovers(); exportReceiptsToExcel(getFilteredArchiveReceipts()); };
  document.getElementById('archRecoverPhonesBtn').onclick = ()=>{
    closePopovers();
    recoverAndSyncAllCustomerPhones(true);
    updateListOnly();
  };
  document.getElementById('archGotoCustBtn').onclick = ()=>{
    closePopovers();
    state.tab = 'customers';
    renderMain();
  };

  document.querySelectorAll('#groupTabs .chip').forEach(c=>{
    const activateChip = () => {
      f.group = c.dataset.g;
      pager.page = 1;
      document.querySelectorAll('#groupTabs .chip').forEach(ch => {
        ch.classList.toggle('sel', ch.dataset.g === f.group);
      });
      updateListOnly();
    };
    c.onclick = activateChip;
    c.onkeydown = (e) => {
      if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); activateChip(); }
    };
  });

  const fqInput = document.getElementById('fq');
  if(fqInput){
    fqInput.oninput = e => {
      f.q = e.target.value;
      pager.page = 1;
      updateListOnly();
    };
  }

  const fStatusEl = document.getElementById('fstatus');
  if(fStatusEl){
    fStatusEl.onchange = e => {
      f.status = e.target.value.replace(/^[^\s]+\s/, '');
      pager.page = 1;
      updateListOnly();
    };
  }

  const fTechEl = document.getElementById('ftech');
  if(fTechEl){
    fTechEl.onchange = e => {
      f.tech = e.target.value;
      pager.page = 1;
      updateListOnly();
    };
  }

  const clearBtn = document.getElementById('clearFiltersBtn');
  if(clearBtn) clearBtn.onclick = handleClearFilters;

  bindFacetRemovers();
  attachRowActions(main);
  attachKanbanDragDropHandlers(document.getElementById('archListContainer'), updateListOnly);
  if(typeof window.renderUnifiedSelectionBar === 'function'){
    window.renderUnifiedSelectionBar();
  }
}
