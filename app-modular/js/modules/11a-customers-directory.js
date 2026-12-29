/* ---------------- Spotlight Search Normalization & Matching ---------------- */
function normalizeSearchText(str){
  if(!str) return '';
  return String(str)
    .replace(/[\u064B-\u065F\u0670]/g, '') // remove tashkeel
    .replace(/[أإآء]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ى]/g, 'ي')
    .replace(/[\u0660-\u0669]/g, d => String.fromCharCode(d.charCodeAt(0) - 0x0660 + 48))
    .replace(/[\u06F0-\u06F9]/g, d => String.fromCharCode(d.charCodeAt(0) - 0x06F0 + 48))
    .toLowerCase()
    .trim();
}

window.normalizeSearchText = normalizeSearchText;

function highlightSpotlightMatch(originalText, query){
  if(!originalText) return '';
  const raw = String(originalText);
  if(!query || !query.trim()) return escapeHtml(raw);
  const qClean = normalizeSearchText(query);
  if(!qClean) return escapeHtml(raw);

  const tokens = qClean.split(/\s+/).filter(Boolean);
  if(!tokens.length) return escapeHtml(raw);

  try {
    const pattern = tokens.map(tok => {
      let p = '';
      for(const ch of tok){
        if(ch === 'ا') p += '[اأإآء]';
        else if(ch === 'ه') p += '[هة]';
        else if(ch === 'ي') p += '[ييى]';
        else p += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }
      return p;
    }).join('|');
    const regex = new RegExp(pattern, 'gi');
    // Match against raw text FIRST, then escape each chunk separately so HTML entities are never split
    let out = '';
    let lastIndex = 0;
    let m;
    while((m = regex.exec(raw)) !== null){
      if(m[0].length === 0){ regex.lastIndex++; continue; }
      out += escapeHtml(raw.slice(lastIndex, m.index));
      out += '<mark class="spotlight-mark" style="background:#fef08a;color:#854d0e;padding:0 2px;border-radius:2px;font-weight:900;">' + escapeHtml(m[0]) + '</mark>';
      lastIndex = m.index + m[0].length;
    }
    out += escapeHtml(raw.slice(lastIndex));
    return out;
  } catch(e) {
    return escapeHtml(raw);
  }
}

function filterCustomersSpotlight(allCusts, searchStr){
  if(!searchStr || !searchStr.trim()) return allCusts;
  const qClean = normalizeSearchText(searchStr);
  const tokens = qClean.split(/\s+/).filter(Boolean);

  const scored = [];

  allCusts.forEach(c => {
    const cName = extractCustomerName(c) || '';
    const cPhone = extractCustomerPhone(c) || '';
    const cNotes = c.notes || c.Notes || c.email || c.address || '';
    
    const isValidRealPhone = cPhone && cPhone !== '0000000000';
    const clientReceipts = (state.receipts||[]).filter(r => {
      const rName = extractCustomerName(r);
      const rPhone = extractCustomerPhone(r);
      const phoneMatch = isValidRealPhone && rPhone && rPhone !== '0000000000' && rPhone === cPhone;
      const nameMatch = rName && rName.toLowerCase() === cName.toLowerCase();
      return nameMatch || phoneMatch;
    });

    const normName = normalizeSearchText(cName);
    const normPhone = normalizeSearchText(cPhone);
    const normNotes = normalizeSearchText(cNotes);

    const devStrings = clientReceipts.map(r => {
      const d = r.device || (r.devices && r.devices[0]) || {};
      return normalizeSearchText(`${d.category || ''} ${d.brand || ''} ${d.model || ''} ${r.receiptNumber || ''}`);
    }).join(' ');

    const fullTarget = `${normName} ${normPhone} ${normNotes} ${devStrings}`;

    // 1. All tokens match target
    const allTokensMatch = tokens.every(tok => fullTarget.includes(tok));

    // 2. Sequential letters match (Spotlight: "مح عل" matches "محمد علي")
    let seqMatch = false;
    if(qClean.length >= 2){
      let idx = 0;
      for(let i = 0; i < normName.length && idx < qClean.length; i++){
        if(normName[i] === qClean[idx] || (qClean[idx] === ' ' && normName[i] === ' ')) idx++;
      }
      if(idx === qClean.length) seqMatch = true;
    }

    if(!allTokensMatch && !seqMatch) return;

    let score = 10;
    if(normName === qClean) score += 100;
    else if(normName.startsWith(qClean)) score += 80;
    else if(normName.includes(qClean)) score += 60;
    else if(allTokensMatch) score += 50;
    if(seqMatch) score += 35;

    if(normPhone.startsWith(qClean)) score += 75;
    else if(normPhone.includes(qClean)) score += 45;

    scored.push({ customer: c, score });
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map(x => x.customer);
}

/* ---------------- Customer Directory & Phone Management Hub ---------------- */
function renderCustomersPage(main){
  if(!state.custSearch) state.custSearch = '';
  if(!state.custFilter) state.custFilter = 'all';
  if(state.custGroupBy === undefined) state.custGroupBy = '';
  if(!state._custPager) state._custPager = { page: 1, pageSize: 35 };

  // Auto reconcile
  recoverAndSyncAllCustomerPhones(false);

  const allCusts = state.customers || [];
  const withPhones = allCusts.filter(c => c.phone && c.phone.trim() !== '' && c.phone !== '0000000000');
  const missingPhones = allCusts.filter(c => !c.phone || c.phone.trim() === '' || c.phone === '0000000000');

  let filtered = filterCustomersSpotlight(allCusts, state.custSearch);

  // Odoo 20 Facet Filters
  if(state.custFilter === 'debtors'){
    filtered = filtered.filter(c => {
      const cn = extractCustomerName(c) || '';
      const cp = extractCustomerPhone(c) || '';
      const bal = typeof getCustomerLiveBalance === 'function' ? getCustomerLiveBalance(cn, cp !== '0000000000' ? cp : '') : Number(c.Debt || c.debt || 0);
      return bal > 0.01;
    });
  } else if(state.custFilter === 'no_phone'){
    filtered = filtered.filter(c => !c.phone || !c.phone.trim() || c.phone === '0000000000');
  } else if(state.custFilter === 'has_devices'){
    filtered = filtered.filter(c => {
      const cn = (extractCustomerName(c) || '').toLowerCase();
      const cp = extractCustomerPhone(c) || '';
      return (state.receipts || []).some(r => (extractCustomerName(r) || '').toLowerCase() === cn || (cp && cp !== '0000000000' && extractCustomerPhone(r) === cp));
    });
  }

  const pager = state._custPager;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pager.pageSize));
  if(pager.page > totalPages) pager.page = totalPages;
  if(pager.page < 1) pager.page = 1;
  const startIdx = (pager.page - 1) * pager.pageSize;
  const endIdx = Math.min(filtered.length, startIdx + pager.pageSize);
  const pageSlice = filtered.slice(startIdx, endIdx);

  const CUST_COLS = [
    { key: 'name', label: 'اسم العميل' },
    { key: 'phone', label: 'الهاتف والاتصال' },
    { key: 'devices', label: 'أجهزة الصيانة' },
    { key: 'balance', label: 'الرصيد المالي' },
    { key: 'notes', label: 'البريد / الملاحظات' }
  ];
  const visCols = (typeof getOdooVisibleColumns === 'function') ? getOdooVisibleColumns('customers_list', CUST_COLS) : {};
  const colStyle = (k) => (visCols[k] === false ? 'display:none;' : '');

  const fltLabels = { all: 'الكل', debtors: 'لديهم مديونية', no_phone: 'بدون هاتف', has_devices: 'لديهم أجهزة صيانة' };
  const gbLabels = { '': 'بدون تجميع', balance: 'حسب حالة الرصيد', title: 'حسب اللقب' };
  const activeFacets = [];
  if(state.custFilter !== 'all') activeFacets.push({ key: 'flt', label: fltLabels[state.custFilter] || state.custFilter });
  if(state.custGroupBy) activeFacets.push({ key: 'gb', label: 'تجميع: ' + (gbLabels[state.custGroupBy] || state.custGroupBy), isGroup: true });

  const renderCustRow = (c) => {
    const cTitle = extractCustomerTitle(c);
    const cName = extractCustomerName(c) || 'عميل';
    const cPhone = extractCustomerPhone(c);
    const isWalkIn = cPhone === '0000000000' || cName === 'عميل زائر';
    const isValidRealPhone = cPhone && cPhone !== '0000000000';
    const clientReceipts = (state.receipts||[]).filter(r => {
      const rName = extractCustomerName(r);
      const rPhone = extractCustomerPhone(r);
      const phoneMatch = isValidRealPhone && rPhone && rPhone !== '0000000000' && rPhone === cPhone;
      const nameMatch = rName && rName.toLowerCase() === cName.toLowerCase();
      return nameMatch || phoneMatch;
    });
    const isSelectedCust = String(cName) === String(state.selectedCustomerId);
    const liveBal = typeof getCustomerLiveBalance === 'function' ? getCustomerLiveBalance(cName, isValidRealPhone ? cPhone : '') : 0;

    return `
      <tr class="selectable-row ${isSelectedCust ? 'selected-row' : ''}" data-cust-name="${escapeHtml(cName)}" data-cust-phone="${escapeHtml(cPhone||'')}" style="cursor:pointer;">
        <td data-col-key="name" style="${colStyle('name')}">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${isSelectedCust ? `<span class="selected-badge-indicator">${getSvgIcon('check', 11)}</span>` : ''}
            ${cTitle ? `<span class="badge" style="background:var(--paper2);color:var(--primary);font-size:11px;font-weight:700;border:1px solid var(--line);padding:1px 6px;border-radius:4px;white-space:nowrap;">${escapeHtml(cTitle)}</span>` : ''}
            ${isWalkIn ? `<span class="badge" style="background:var(--paper3);color:var(--ink-secondary);font-size:10px;border:1px solid var(--line);padding:1px 5px;">زائر/نقدي</span>` : ''}
            <span style="font-weight:800;font-size:13.5px;color:var(--ink);">${highlightSpotlightMatch(cName, state.custSearch)}</span>
            <button type="button" class="btn btn-ghost btn-xs cust-split-btn" data-cust-split="${escapeHtml(cName)}" title="معاينة ملف العميل 360°" style="padding:1px 5px;margin-right:auto;color:var(--ink-secondary);">${getSvgIcon('eye', 12)}</button>
          </div>
        </td>
        <td data-col-key="phone" style="${colStyle('phone')}">
          ${isValidRealPhone ? `
            <div style="display:inline-flex;align-items:center;gap:6px;">
              <span class="mono font-bold" style="font-size:13px;direction:ltr;unicode-bidi:isolate;">${highlightSpotlightMatch(cPhone, state.custSearch)}</span>
              <a href="tel:${escapeHtml(cPhone)}" class="btn btn-ghost btn-xs" style="padding:2px 6px;" title="اتصال هاتفي" onclick="event.stopPropagation();">${getSvgIcon("phone", 13)}</a>
              <a href="https://wa.me/${escapeHtml(normalizePhoneForWa(cPhone))}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-xs" style="padding:2px 6px;color:#22c55e;" title="محادثة واتساب" onclick="event.stopPropagation();">${getSvgIcon("message", 13)}</a>
            </div>
          ` : (isWalkIn ? `<span style="color:var(--ink-secondary);font-size:11.5px;">عميل نقدي بدون هاتف</span>` : `
            <button class="btn btn-ghost btn-xs edit-cust-quick-phone-btn" data-cust-name="${escapeHtml(cName)}" data-cust-title="${escapeHtml(cTitle||'')}" style="color:var(--amber-text);border-color:var(--amber);font-weight:700;" title="إضافة رقم هاتف للعميل">
              ${getSvgIcon("alert", 12)} إضافة رقم الهاتف
            </button>
          `)}
        </td>
        <td data-col-key="devices" style="text-align:center;${colStyle('devices')}">
          ${clientReceipts.length > 0 ? `
            <button class="btn btn-ghost btn-xs view-cust-receipts-btn" data-cust-name="${escapeHtml(cName)}" style="font-weight:800;color:var(--primary);" title="استعراض أجهزة العميل بالأرشيف">
              ${getSvgIcon("maintenance", 12)} ${clientReceipts.length} جهاز
            </button>
          ` : `<span style="color:var(--ink-secondary);font-size:11px;">-</span>`}
        </td>
        <td data-col-key="balance" style="text-align:center;${colStyle('balance')}">
          ${liveBal > 0 ? `
            <span class="badge" style="background:#fee2e2;color:#991b1b;font-weight:800;font-size:11px;" title="مستحق على العميل (مدين)">مدين: ${liveBal.toLocaleString()} ج.م</span>
          ` : liveBal < 0 ? `
            <span class="badge" style="background:#dcfce7;color:#166534;font-weight:800;font-size:11px;" title="رصيد لصالح العميل (دائن)">دائن: ${Math.abs(liveBal).toLocaleString()} ج.م</span>
          ` : `
            <span class="badge" style="background:var(--paper2);color:var(--ink-secondary);font-size:11px;">خالص (0)</span>
          `}
        </td>
        <td data-col-key="notes" style="font-size:11.5px;color:var(--ink-secondary);${colStyle('notes')}">
          ${highlightSpotlightMatch(c.email || c.address || '-', state.custSearch)}
        </td>
      </tr>
    `;
  };

  let tbodyHtml = '';
  if(state.custGroupBy){
    const map = new Map();
    pageSlice.forEach(c => {
      let gk = 'أخرى';
      if(state.custGroupBy === 'title') gk = extractCustomerTitle(c) || 'بدون لقب';
      else if(state.custGroupBy === 'balance'){
        const cn = extractCustomerName(c) || '';
        const cp = extractCustomerPhone(c) || '';
        const bal = typeof getCustomerLiveBalance === 'function' ? getCustomerLiveBalance(cn, cp !== '0000000000' ? cp : '') : Number(c.Debt || 0);
        gk = bal > 0.01 ? 'عملاء مدينون (عليهم مستحقات)' : (bal < -0.01 ? 'عملاء دائنون (لهم رصيد)' : 'حساب خالص (0)');
      }
      if(!map.has(gk)) map.set(gk, []);
      map.get(gk).push(c);
    });
    map.forEach((items, gk) => {
      tbodyHtml += `<tr class="odoo-group-row"><td colspan="5">${escapeHtml(gk)} <span class="badge mono" style="background:var(--primary-light);color:var(--primary-text);margin-right:6px;">${items.length}</span></td></tr>`;
      tbodyHtml += items.map(renderCustRow).join('');
    });
  } else {
    tbodyHtml = pageSlice.map(renderCustRow).join('');
  }

  const fcpConfig = {
    idPrefix: 'custFcp',
    viewKey: 'customers_list',
    icon: 'users',
    title: 'دليل وسجل العملاء (CRM)',
    countText: `${filtered.length} عميل`,
    breadcrumb: [
      { label: 'المركز الرئيسي', onClick: () => { state.currentSection = null; render(); } },
      { label: 'الصيانة', onClick: () => { state.tab = 'dashboard'; renderMain(); } },
      { label: 'دليل العملاء' }
    ],
    primaryAction: { id: 'addNewCustModalBtn', label: 'عميل جديد', icon: 'plus' },
    menuActions: [
      { id: 'custRecoverBtn', key: 'recover', icon: 'refresh', label: 'فحص واسترداد الأرقام المفقودة', onClick: () => { recoverAndSyncAllCustomerPhones(true); renderCustomersPage(main); } },
      { id: 'exportCustsExcelBtn', key: 'export', icon: 'download', label: 'تصدير CSV (Excel)', onClick: () => exportCustomersToExcel(allCusts) }
    ],
    searchInputId: 'custSearchInput',
    searchValue: state.custSearch,
    searchPlaceholder: 'بحث فوري Spotlight (اسم، أجزاء حروف مثل: مح عل، هاتف، أو جهاز)...',
    clearBtnId: 'resetCustSearchBtn',
    activeFacets: activeFacets,
    filterOptions: [
      { key: 'all', label: 'كل العملاء', active: state.custFilter === 'all' },
      { key: 'debtors', label: 'لديهم مديونية مستحقة', active: state.custFilter === 'debtors' },
      { key: 'has_devices', label: 'لديهم أجهزة صيانة', active: state.custFilter === 'has_devices' },
      { key: 'no_phone', label: 'عملاء بدون رقم هاتف', active: state.custFilter === 'no_phone' }
    ],
    groupByOptions: [
      { key: '', label: 'بدون تجميع' },
      { key: 'balance', label: 'تجميع حسب حالة الرصيد' },
      { key: 'title', label: 'تجميع حسب اللقب' }
    ],
    activeGroupBy: state.custGroupBy,
    columns: CUST_COLS,
    pager: { page: pager.page, totalPages, start: startIdx, end: endIdx, total: filtered.length },
    onFilterSelect: (k) => { state.custFilter = k; pager.page = 1; renderCustomersPage(main); },
    onGroupBySelect: (k) => { state.custGroupBy = k; renderCustomersPage(main); },
    onRemoveFacet: (k) => {
      if(k === 'flt') state.custFilter = 'all';
      if(k === 'gb') state.custGroupBy = '';
      pager.page = 1;
      renderCustomersPage(main);
    },
    onPageChange: (p) => { pager.page = p; renderCustomersPage(main); },
    getFavoriteSnapshot: () => ({ filter: state.custFilter, q: state.custSearch, groupBy: state.custGroupBy }),
    onApplyFavorite: (fav) => {
      if(fav && fav.filter){
        state.custFilter = fav.filter.filter || 'all';
        state.custSearch = fav.filter.q || '';
        state.custGroupBy = fav.filter.groupBy || '';
      }
      pager.page = 1;
      renderCustomersPage(main);
    },
    onRerender: () => renderCustomersPage(main)
  };

  main.innerHTML = `
    ${typeof renderOdooListControlPanel === 'function' ? renderOdooListControlPanel(fcpConfig) : ''}

    <!-- KPI Metric Cards -->
    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:10px;margin-bottom:14px;">
      <div class="card" style="padding:12px;margin:0;border-right:3.5px solid var(--primary);">
        <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">إجمالي العملاء</div>
        <div class="num mono font-bold" style="font-size:18px;margin-top:2px;">${allCusts.length}</div>
      </div>
      <div class="card" style="padding:12px;margin:0;border-right:3.5px solid var(--green);">
        <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">أرقام هواتف مسجلة ومؤكدة</div>
        <div class="num mono font-bold" style="font-size:18px;margin-top:2px;color:var(--green-text);">${withPhones.length}</div>
      </div>
      <div class="card" style="padding:12px;margin:0;border-right:3.5px solid ${missingPhones.length>0?'var(--amber)':'var(--line)'};">
        <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">عملاء بدون هاتف</div>
        <div class="num mono font-bold" style="font-size:18px;margin-top:2px;color:${missingPhones.length>0?'var(--amber-text)':'var(--ink)'};">${missingPhones.length}</div>
      </div>
    </div>

    <div id="unifiedSelectionTopSlot"></div>

    <!-- Customers Table -->
    ${pageSlice.length === 0 ? '<div class="card empty" style="padding:30px;text-align:center;">لا يوجد عملاء مطابقين لبحث Spotlight أو الفلتر المختار.</div>' : `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th data-col-key="name" style="text-align:right;width:28%;${colStyle('name')}">اسم العميل</th>
              <th data-col-key="phone" style="text-align:right;width:22%;${colStyle('phone')}">رقم الهاتف والاتصال</th>
              <th data-col-key="devices" style="text-align:center;width:12%;${colStyle('devices')}">أجهزة الصيانة</th>
              <th data-col-key="balance" style="text-align:center;width:16%;${colStyle('balance')}">الرصيد المالي</th>
              <th data-col-key="notes" style="text-align:right;width:22%;${colStyle('notes')}">البريد / الملاحظات</th>
            </tr>
          </thead>
          <tbody>${tbodyHtml}</tbody>
        </table>
      </div>
    `}
  `;

  if(typeof bindOdooListControlPanel === 'function') bindOdooListControlPanel(main, fcpConfig);

  // Attach search events with debounce to avoid full re-render on every keystroke
  const sInput = document.getElementById('custSearchInput');
  if(sInput){
    sInput.oninput = (e)=>{
      state.custSearch = e.target.value;
      pager.page = 1;
      const start = e.target.selectionStart;
      const end = e.target.selectionEnd;
      if(window._custSearchDebounceTimer) clearTimeout(window._custSearchDebounceTimer);
      window._custSearchDebounceTimer = setTimeout(() => {
        renderCustomersPage(main);
        const reInput = document.getElementById('custSearchInput');
        if(reInput){
          reInput.focus();
          try { reInput.setSelectionRange(start, end); } catch(err){ console.warn('[customers] cursor restore:', err); }
        }
      }, 180);
    };
  }
  const resetBtn = document.getElementById('resetCustSearchBtn');
  if(resetBtn){
    resetBtn.onclick = ()=>{
      state.custSearch = '';
      state.custFilter = 'all';
      state.custGroupBy = '';
      pager.page = 1;
      renderCustomersPage(main);
      const reInput = document.getElementById('custSearchInput');
      if(reInput) reInput.focus();
    };
  }

  // Add New Customer Modal Button
  const addCustBtn = document.getElementById('addNewCustModalBtn');
  if(addCustBtn) addCustBtn.onclick = ()=>openEditCustomerModal(null);

  // Bound event handlers for customer rows and action buttons
  main.querySelectorAll('.cust-split-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      if(typeof openCustomerSplitPreview === 'function') openCustomerSplitPreview(btn.dataset.custSplit, filtered);
    };
  });
  main.querySelectorAll('tr.selectable-row').forEach(tr => {
    tr.onclick = (e) => {
      handleCustomerRowClick(tr.dataset.custName, tr.dataset.custPhone, e);
    };
  });
  main.querySelectorAll('.edit-cust-quick-phone-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      openQuickAddPhoneModal(btn.dataset.custName, btn.dataset.custTitle);
    };
  });
  main.querySelectorAll('.view-cust-receipts-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      viewCustomerReceiptsInArchive(btn.dataset.custName);
    };
  });

  if(typeof window.renderUnifiedSelectionBar === 'function'){
    window.renderUnifiedSelectionBar();
  }
}

function openQuickAddPhoneModal(customerName, customerTitle='', targetReceiptId='', targetReceiptNum=''){
  let existing = null;
  if(typeof findCustomerInDirectory === 'function'){
    existing = findCustomerInDirectory(customerName);
  }
  if(!existing && typeof state !== 'undefined' && Array.isArray(state.customers)){
    const cleanNorm = typeof normalizeCustomerSearchName === 'function' ? normalizeCustomerSearchName(customerName) : (customerName||'').trim().toLowerCase();
    existing = state.customers.find(c => {
      const cn = (c.name || '').trim().toLowerCase();
      if(cn === (customerName || '').trim().toLowerCase()) return true;
      if(typeof normalizeCustomerSearchName === 'function' && normalizeCustomerSearchName(cn) === cleanNorm) return true;
      return false;
    });
  }

  let targetReceipt = null;
  if(typeof state !== 'undefined' && Array.isArray(state.receipts) && (targetReceiptId || targetReceiptNum)){
    targetReceipt = state.receipts.find(r =>
      (targetReceiptId && (r.id === targetReceiptId || r.ID === targetReceiptId)) ||
      (targetReceiptNum && (r.receiptNumber === targetReceiptNum || r.ReceiptNumber === targetReceiptNum))
    );
  }

  const initialTitle = (existing && existing.title) || customerTitle || (targetReceipt ? extractCustomerTitle(targetReceipt) : '');
  const initialName = (existing && existing.name) || customerName || (targetReceipt ? extractCustomerName(targetReceipt) : '');
  const initialPhone = (existing && existing.phone) || (targetReceipt ? extractCustomerPhone(targetReceipt) : '');
  const initialEmail = (existing && existing.email) || (targetReceipt ? extractCustomerEmail(targetReceipt) : '');

  openEditCustomerModal({
    title: initialTitle,
    name: initialName,
    phone: initialPhone,
    email: initialEmail
  }, targetReceiptId, targetReceiptNum);
}

function openEditCustomerModal(c, targetReceiptId='', targetReceiptNum=''){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const isEdit = !!(c && c.name);
  const curTitle = (c && (c.title || c.Title)) || '';
  const titleOptions = [''].concat(CUSTOMER_TITLES).map(t=>`<option value="${escapeHtml(t)}" ${curTitle===t?'selected':''}>${t ? escapeHtml(t) : '-- بدون لقب --'}</option>`).join('');

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:480px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
        <h3 style="margin:0;font-size:16px;font-weight:900;">${isEdit ? 'تعديل بيانات العميل وربط الإيصالات' : 'إضافة عميل جديد'}</h3>
        <button class="btn btn-ghost btn-xs" id="closeCustModalBtn">&times;</button>
      </div>
      <div style="display:grid;grid-template-columns:140px 1fr;gap:10px;">
        <div class="field">
          <label>اللقب (اختياري)</label>
          <select id="editCustTitle">
            ${titleOptions}
          </select>
        </div>
        <div class="field"><label>اسم العميل / الشركة *</label><input id="editCustName" value="${escapeHtml(c ? c.name : '')}" placeholder="الاسم ثلاثي"></div>
      </div>
      <div class="field"><label>رقم الهاتف *</label><input id="editCustPhone" value="${escapeHtml(c ? c.phone : '')}" placeholder="01xxxxxxxxx" class="mono"></div>
      <div class="field"><label>البريد الإلكتروني (اختياري)</label><input id="editCustEmail" value="${escapeHtml(c ? c.email : '')}" placeholder="example@mail.com"></div>
      <div style="display:flex;justify-content:space-between;margin-top:14px;">
        <button class="btn btn-ghost" id="cancelCustModalBtn">إلغاء</button>
        <button class="btn btn-primary" id="saveCustModalBtn">${getSvgIcon("check", 14)} حفظ ومزامنة البيانات</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  document.getElementById('closeCustModalBtn').onclick = ()=>overlay.remove();
  document.getElementById('cancelCustModalBtn').onclick = ()=>overlay.remove();

  document.getElementById('saveCustModalBtn').onclick = async ()=>{
    const title = document.getElementById('editCustTitle').value.trim();
    const name = document.getElementById('editCustName').value.trim();
    const phone = document.getElementById('editCustPhone').value.trim();
    const email = document.getElementById('editCustEmail').value.trim();

    if(!name){ showToast('يرجى إدخال اسم العميل', 'error'); return; }

    const oldName = c ? (c.name || '').trim() : null;
    const oldPhone = c ? (c.phone || '').trim() : '';
    const saveBtn = document.getElementById('saveCustModalBtn');
    if(saveBtn){ saveBtn.disabled = true; saveBtn.textContent = 'جارٍ الحفظ والمزامنة...'; }

    // 1. Save customer to directory server-first (abort local mutations on hard error)
    let custSaveRes = null;
    try {
      custSaveRes = await saveCustomerRemote({ title, name, phone, email }, oldName);
    } catch(custErr){
      if(saveBtn){ saveBtn.disabled = false; saveBtn.textContent = 'حفظ ومزامنة البيانات'; }
      showToast('تعذر حفظ بيانات العميل: ' + (custErr.message || custErr), 'error');
      return;
    }

    // 2. Identify and update ONLY receipts strictly matching this customer (NO fuzzy Levenshtein reassignment!)
    const updatedReceipts = [];
    const nameNorm = typeof normalizeCustomerSearchName === 'function' ? normalizeCustomerSearchName(name) : name.toLowerCase();
    const oldNameNorm = (oldName && typeof normalizeCustomerSearchName === 'function') ? normalizeCustomerSearchName(oldName) : (oldName ? oldName.toLowerCase() : '');
    const isRealOldPhone = oldPhone && oldPhone !== '0000000000';
    const isRealNewPhone = phone && phone !== '0000000000';

    (state.receipts || []).forEach(r => {
      const rName = extractCustomerName(r);
      const rPhone = extractCustomerPhone(r);
      const rNameNorm = typeof normalizeCustomerSearchName === 'function' ? normalizeCustomerSearchName(rName) : (rName||'').toLowerCase();

      // Explicit target receipt always matches
      const isTargetReceipt = (targetReceiptId && (r.id === targetReceiptId || r.ID === targetReceiptId)) ||
                              (targetReceiptNum && (r.receiptNumber === targetReceiptNum || r.ReceiptNumber === targetReceiptNum));

      // Exact normalized name match only (prevents hijacking distinct Arabic names like حسن/حسين)
      const nameMatch = rName && (
        rName.toLowerCase() === name.toLowerCase() ||
        (oldName && rName.toLowerCase() === oldName.toLowerCase()) ||
        rNameNorm === nameNorm ||
        (oldNameNorm && rNameNorm === oldNameNorm)
      );

      const phoneMatch = !isRealOldPhone || !rPhone || rPhone === '0000000000' || rPhone === oldPhone || (isRealNewPhone && rPhone === phone);

      if(isTargetReceipt || (nameMatch && phoneMatch)){
        if(!r.customer) r.customer = { title, name, phone, email };
        else {
          r.customer.title = title;
          r.customer.name = name;
          r.customer.phone = phone;
          r.customer.email = email;
        }
        r.CustomerName = name;
        r.CustomerTitle = title;
        r.CustomerPhone = phone;
        r.CustomerEmail = email;
        if(!updatedReceipts.includes(r)) updatedReceipts.push(r);
      }
    });

    setCache('receipts', state.receipts);

    // 3. Update customers list in local state
    if (oldName) {
      const cust = (state.customers || []).find(c =>
        (c.name && c.name.toLowerCase() === oldName.toLowerCase()) ||
        (typeof normalizeCustomerSearchName === 'function' && normalizeCustomerSearchName(c.name) === oldNameNorm)
      );
      if (cust) {
        cust.title = title;
        cust.name = name;
        cust.phone = phone;
        cust.email = email;
      } else {
        state.customers.push({ title, name, phone, email });
      }
    } else {
      const existingInState = (state.customers || []).find(c =>
        (c.name && c.name.toLowerCase() === name.toLowerCase()) ||
        (typeof normalizeCustomerSearchName === 'function' && normalizeCustomerSearchName(c.name) === nameNorm)
      );
      if(existingInState){
        existingInState.title = title;
        existingInState.name = name;
        existingInState.phone = phone;
        existingInState.email = email;
      } else {
        state.customers.push({ title, name, phone, email });
      }
    }
    deduplicateCustomerDirectory();
    setCache('customers', state.customers);

    // 4. Persist each updated receipt & track failures/queued honestly
    let failedReceipts = 0;
    let queuedReceipts = (custSaveRes && (custSaveRes.queued || custSaveRes.offline)) ? 1 : 0;
    for(const ur of updatedReceipts){
      try {
        const urRes = await saveReceiptRemote(ur);
        if(urRes && (urRes.queued || urRes.offline)) queuedReceipts++;
      } catch(eReceipt){
        failedReceipts++;
        console.warn('Sync receipt to cloud warning:', eReceipt);
      }
    }

    if(failedReceipts > 0){
      showToast(`تم حفظ العميل (${name}) لكن تعذرت مزامنة ${failedReceipts} إيصال — راجع الاتصال`, 'warning');
    } else if(queuedReceipts > 0){
      showToast(`تم حفظ بيانات (${name}) و${updatedReceipts.length} إيصال في طابور المزامنة`, 'warning');
    } else {
      showToast(`تم حفظ وتحديث بيانات (${name}) وتحديث ${updatedReceipts.length} إيصال بنجاح`, 'success');
    }
    overlay.remove();

    // Re-render UI immediately
    renderMain();
  };
}

function exportCustomersToExcel(list){
  const headers = ['اللقب', 'اسم العميل', 'رقم الهاتف', 'البريد الإلكتروني'];
  const rows = (list || []).map(c => [c.title||'', c.name||'', c.phone||'', c.email||'']);
  downloadCSV(`customers_directory_${new Date().toISOString().slice(0,10)}.csv`, headers, rows);
}

function attachRowActions(root){
  if(!root) return;
  root.querySelectorAll('[data-act]').forEach(btn=>{
    btn.onclick = (e)=>{
      if(e) e.stopPropagation();
      const targetId = btn.dataset.id;
      const targetNum = btn.dataset.num;
      const act = btn.dataset.act;
      try{
        if(act==='reintake') openReIntakeModalDirect(targetId, targetNum);
        else if(act==='invoice') convertReceiptToInvoiceDirect(targetId, targetNum);
        else if(act==='view') openReceiptDetailModal(targetId, targetNum);
        else if(act==='wa') openWhatsappDirect(targetId, targetNum);
        else if(act==='print') openReceiptPrintDirect(targetId, targetNum, 'receipt');
        else if(act==='sticker') openStickerPrintDirect(targetId, targetNum, e);
        else if(act==='del') deleteReceiptDirect(targetId, targetNum);
      }catch(err){
        console.error('Error executing row action:', act, err);
        showToast('حدث خطأ أثناء فتح الإجراء: ' + (err.message || err), 'error');
      }
    };
  });

  root.querySelectorAll('[data-quickstatus]').forEach(btn=>{
    btn.onclick = (e)=>{
      if(e) e.stopPropagation();
      const targetId = btn.dataset.quickstatus || btn.dataset.id;
      const targetNum = btn.dataset.num;
      openQuickStatusModalDirect(targetId, targetNum);
    };
  });
}

/* ---------------- Smart Status & Payment Handshake Prompts ---------------- */
/**
 * نافذة تأكيد سداد المتبقي عند تغيير الحالة إلى "تم التسليم"
 */
function promptDeliveryRemainingPayment(r, remaining, onProceed){
  const pOverlay = document.createElement('div');
  pOverlay.className = 'modal-overlay';
  pOverlay.style.zIndex = '11500';
  let curMethod = 'cash';

  const custName = (r && r.customer && r.customer.name) || (r && r.customerName) || 'عميل';
  const devName = (r && r.device) ? `${r.device.category || ''} ${r.device.brand || ''}`.trim() : ((r && r.devices && r.devices[0]) ? `${r.devices[0].category || ''} ${r.devices[0].brand || ''}`.trim() : '');
  const rNum = (r && r.receiptNumber) ? `(إيصال #${escapeHtml(r.receiptNumber)})` : '';

  pOverlay.innerHTML = `
    <div class="modal-content" style="max-width:460px;text-align:center;padding:22px;border-top:4px solid var(--amber);">
      <div style="display:inline-flex;padding:12px;border-radius:50%;background:rgba(59,130,246,0.1);color:var(--primary);margin-bottom:8px;">${getSvgIcon("pos", 28)}</div>
      <h3 style="margin:0 0 6px;font-size:16.5px;color:var(--ink);">تسليم الجهاز للعميل ${rNum}</h3>
      <div style="font-size:12.5px;color:var(--ink-secondary);margin-bottom:12px;">العميل: <b>${escapeHtml(custName)}</b> ${devName ? '| الجهاز: ' + escapeHtml(devName) : ''}</div>
      
      <div style="background:var(--amber-bg);border:1.5px solid var(--amber);border-radius:var(--radius-sm);padding:12px;margin-bottom:14px;text-align:right;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:900;color:var(--amber-text);margin-bottom:4px;">
          <span>المبلغ المتبقي على الإيصال:</span>
          <span class="mono" style="font-size:16.5px;color:#b45309;">${Number(remaining).toLocaleString()} ج.م</span>
        </div>
        <div style="font-size:11.5px;color:var(--ink);line-height:1.45;">
          الجهاز عليه مبلغ غير مسدد. اختر طريقة تحصيل وسداد المبلغ المتبقي، أو اختر تسليم الجهاز فقط على الحساب (آجل):
        </div>
      </div>

      <!-- خيارات طريقة الدفع المتطابقة مع POS -->
      <div style="text-align:right;margin-bottom:14px;">
        <label style="font-size:11.5px;font-weight:800;color:var(--ink);display:flex;align-items:center;gap:5px;margin-bottom:6px;">${getSvgIcon("creditCard", 14)} طريقة التحصيل / السداد:</label>
        <div class="pos-pay-grid" id="delPromptPayGrid">
          ${getActivePaymentMethods().map(pm => `
            <div class="pos-pay-btn ${pm.id==='cash'?'selected':''}" data-delpm="${escapeHtml(pm.id)}" role="button" tabindex="0">
              <span>${escapeHtml(pm.name)}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;">
        <button class="btn btn-green" id="promptBtnPayAndDeliver" style="justify-content:center;font-weight:800;padding:10px;">
          ${getSvgIcon("check", 14)} تحصيل نقدي (${Number(remaining).toLocaleString()} ج.م) وتسليم الجهاز
        </button>
        <button class="btn btn-ghost" id="promptBtnDeliverOnly" style="justify-content:center;font-weight:700;border-color:var(--line);">
          تسليم الجهاز فقط (تأجيل السداد / آجل)
        </button>
        <button class="btn btn-ghost btn-sm" id="promptBtnCancel" style="justify-content:center;color:var(--ink-secondary);margin-top:4px;">
          إلغاء التغيير
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(pOverlay);

  pOverlay.querySelectorAll('#delPromptPayGrid .pos-pay-btn').forEach(btn => {
    btn.onclick = () => {
      pOverlay.querySelectorAll('#delPromptPayGrid .pos-pay-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      curMethod = btn.dataset.delpm;
      const pmObj = getActivePaymentMethods().find(x=>x.id===curMethod) || {name:'نقدي'};
      if(curMethod === 'credit'){
        pOverlay.querySelector('#promptBtnPayAndDeliver').textContent = `تسليم الجهاز على الحساب (آجل)`;
      } else {
        pOverlay.querySelector('#promptBtnPayAndDeliver').textContent = `تحصيل ${pmObj.name} (${Number(remaining).toLocaleString()} ج.م) وتسليم الجهاز`;
      }
    };
  });

  let isHandshakeHandled = false;
  pOverlay.querySelector('#promptBtnPayAndDeliver').onclick = ()=>{
    if(isHandshakeHandled) return;
    isHandshakeHandled = true;
    const btn = pOverlay.querySelector('#promptBtnPayAndDeliver');
    if(btn){ btn.disabled = true; btn.textContent = 'جارٍ التحصيل والتسليم...'; }
    pOverlay.querySelectorAll('button').forEach(b => b.disabled = true);
    setTimeout(() => pOverlay.remove(), 100);
    const pmObj = getActivePaymentMethods().find(x=>x.id===curMethod) || {name:'نقدي (كاش)'};
    if(curMethod === 'credit'){
      onProceed(false, 'آجل / على الحساب');
    } else {
      onProceed(true, pmObj.name);
    }
  };
  pOverlay.querySelector('#promptBtnDeliverOnly').onclick = ()=>{
    if(isHandshakeHandled) return;
    isHandshakeHandled = true;
    pOverlay.querySelectorAll('button').forEach(b => b.disabled = true);
    setTimeout(() => pOverlay.remove(), 100);
    onProceed(false, 'آجل / على الحساب');
  };
  pOverlay.querySelector('#promptBtnCancel').onclick = ()=>{
    if(isHandshakeHandled) return;
    isHandshakeHandled = true;
    pOverlay.remove();
  };
}

/**
 * نافذة تأكيد سداد المبلغ المتبقي واختيار طريقة الدفع
 */
function promptPaymentDeliveryStatus(r, amt, onProceed){
  const pOverlay = document.createElement('div');
  pOverlay.className = 'modal-overlay';
  pOverlay.style.zIndex = '11500';
  let curMethod = 'cash';

  const custName = (r && r.customer && r.customer.name) || (r && r.customerName) || 'عميل';
  const rNum = (r && r.receiptNumber) ? `#${escapeHtml(r.receiptNumber)}` : '';

  pOverlay.innerHTML = `
    <div class="modal-content" style="max-width:460px;text-align:center;padding:22px;border-top:4px solid var(--green);">
      <div style="display:inline-flex;padding:12px;border-radius:50%;background:rgba(16,185,129,0.1);color:var(--green);margin-bottom:8px;">${getSvgIcon("dollar", 28)}</div>
      <h3 style="margin:0 0 6px;font-size:16.5px;color:var(--ink);">سداد المبلغ المتبقي (${Number(amt).toLocaleString()} ج.م)</h3>
      <div style="font-size:12.5px;color:var(--ink-secondary);margin-bottom:12px;">الإيصال: <b class="mono">${rNum}</b> | العميل: <b>${escapeHtml(custName)}</b></div>

      <div style="background:var(--green-bg);border:1.5px solid var(--green);border-radius:var(--radius-sm);padding:12px;margin-bottom:14px;text-align:right;">
        <div style="font-size:12.5px;font-weight:900;color:var(--green-text);margin-bottom:4px;">
          سيتم تسجيل إتمام سداد المبلغ كاملاً وإيداعه في الخزينة والحسابات.
        </div>
        <div style="font-size:12px;color:var(--ink);margin-top:4px;line-height:1.4;">
          اختر طريقة التحصيل وتحديد حالة الجهاز:
        </div>
      </div>

      <!-- خيارات طريقة الدفع -->
      <div style="text-align:right;margin-bottom:14px;">
        <label style="font-size:11.5px;font-weight:800;color:var(--ink);display:flex;align-items:center;gap:5px;margin-bottom:6px;">${getSvgIcon("creditCard", 14)} اختر طريقة التحصيل:</label>
        <div class="pos-pay-grid" id="statusPromptPayGrid">
          ${getActivePaymentMethods().filter(p=>p.id!=='credit').map(pm => `
            <div class="pos-pay-btn ${pm.id==='cash'?'selected':''}" data-statuspm="${escapeHtml(pm.id)}" role="button" tabindex="0">
              <span>${escapeHtml(pm.name)}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;">
        <button class="btn btn-green" id="promptBtnDeliver" style="justify-content:center;font-weight:800;padding:10px;">
          ${getSvgIcon("check", 14)} نعم، سداد وتغيير الحالة إلى "تم التسليم"
        </button>
        <button class="btn btn-primary" id="promptBtnKeepStatus" style="justify-content:center;font-weight:700;padding:9px;">
          سداد المبلغ فقط دون تسليم (الاحتفاظ بالحالة)
        </button>
        <button class="btn btn-ghost btn-sm" id="promptBtnCancelPay" style="justify-content:center;color:var(--ink-secondary);margin-top:4px;">
          إلغاء
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(pOverlay);

  pOverlay.querySelectorAll('#statusPromptPayGrid .pos-pay-btn').forEach(btn => {
    btn.onclick = () => {
      pOverlay.querySelectorAll('#statusPromptPayGrid .pos-pay-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      curMethod = btn.dataset.statuspm;
    };
  });

  let isPayStatusHandled = false;
  pOverlay.querySelector('#promptBtnDeliver').onclick = ()=>{
    if(isPayStatusHandled) return;
    isPayStatusHandled = true;
    const btn = pOverlay.querySelector('#promptBtnDeliver');
    if(btn){ btn.disabled = true; btn.textContent = 'جارٍ تسجيل السداد والتسليم...'; }
    pOverlay.querySelectorAll('button').forEach(b => b.disabled = true);
    setTimeout(() => pOverlay.remove(), 100);
    const pmObj = getActivePaymentMethods().find(x=>x.id===curMethod) || {name:'نقدي (كاش)'};
    onProceed(true, pmObj.name); // true = تغيير الحالة لتم التسليم
  };
  pOverlay.querySelector('#promptBtnKeepStatus').onclick = ()=>{
    if(isPayStatusHandled) return;
    isPayStatusHandled = true;
    const btn = pOverlay.querySelector('#promptBtnKeepStatus');
    if(btn){ btn.disabled = true; btn.textContent = 'جارٍ تسجيل السداد...'; }
    pOverlay.querySelectorAll('button').forEach(b => b.disabled = true);
    setTimeout(() => pOverlay.remove(), 100);
    const pmObj = getActivePaymentMethods().find(x=>x.id===curMethod) || {name:'نقدي (كاش)'};
    onProceed(false, pmObj.name); // false = سداد فقط مع إبقاء الحالة
  };
  pOverlay.querySelector('#promptBtnCancelPay').onclick = ()=>{
    if(isPayStatusHandled) return;
    isPayStatusHandled = true;
    pOverlay.remove();
  };
}

/* ---------------- Customer Approval Modal ---------------- */
function openCustomerApprovalModal(rawR, onApproved, onCancelled){
  if(!rawR) return;
  const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'customerApprovalModalOverlay';
  overlay.style.zIndex = '10005';

  const cFullName = (typeof formatCustomerFullName === 'function') ? formatCustomerFullName(r) : ((r.customer && r.customer.name) || extractCustomerName(r) || 'العميل');
  const dCat = escapeHtml((r.device && r.device.category) || 'جهاز');
  const dBrand = escapeHtml(r.device ? (r.device.brand==='أخرى' ? r.device.brandOther : r.device.brand) : '');
  const dModel = escapeHtml((r.device && r.device.model) || '');
  const rNum = escapeHtml(String(r.receiptNumber || ''));

  const currentApproval = r.customerApproval || {};
  const defApprover = currentApproval.approverName || cFullName;
  const defChannel = currentApproval.channel || 'واتساب';
  const defCost = currentApproval.approvedCost != null ? Number(currentApproval.approvedCost) : ((typeof getReceiptTotalDue === 'function') ? getReceiptTotalDue(r) : (Number(r.cost||0) + Number(r.partsCost||0) + Number(r.otherAccountAmount||0)));
  const defNotes = currentApproval.notes || (r.faultNotes || '');

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:480px;padding:22px;border-radius:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
        <h3 style="margin:0;font-size:16px;display:flex;align-items:center;gap:7px;color:#047857;">
          <span>${getSvgIcon('check', 16)}</span> <span>توثيق واعتماد موافقة العميل على الصيانة</span>
        </h3>
        <button class="btn btn-ghost btn-xs" id="closeCustApprovalModal" style="font-size:16px;line-height:1;padding:4px 8px;">&times;</button>
      </div>

      <div style="background:var(--paper3);padding:10px 12px;border-radius:var(--radius-sm);margin-bottom:14px;font-size:12.5px;line-height:1.6;">
        <div><b>الإيصال:</b> <span class="mono" style="color:var(--primary);font-weight:700;">#${rNum}</span> | <b>العميل:</b> ${escapeHtml(cFullName)}</div>
        <div><b>الجهاز:</b> ${dCat} - ${dBrand} ${dModel}</div>
        <div style="margin-top:4px;color:#b45309;font-weight:700;font-size:11.5px;">
          ⚠️ يشترط توثيق موافقة العميل وقناة التواصل والتكلفة المتفق عليها قبل الانتقال لمرحلة "الصيانة".
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:12px;margin-bottom:16px;">
        <div class="field" style="margin-bottom:0;">
          <label style="font-weight:700;font-size:12px;">اسم صاحب الموافقة / المستلم:</label>
          <input type="text" id="custApprovalApprover" value="${escapeHtml(defApprover)}" placeholder="اسم العميل أو الشخص المعتمد" style="font-weight:700;">
        </div>

        <div class="grid2" style="gap:10px;">
          <div class="field" style="margin-bottom:0;">
            <label style="font-weight:700;font-size:12px;">قناة التواصل / الاعتماد:</label>
            <select id="custApprovalChannel" style="font-weight:700;">
              <option value="واتساب" ${defChannel==='واتساب'?'selected':''}>واتساب (محادثة موثقة)</option>
              <option value="مكالمة هاتفية" ${defChannel==='مكالمة هاتفية'?'selected':''}>مكالمة هاتفية مسجلة</option>
              <option value="حضور شخصي بالمركز" ${defChannel==='حضور شخصي بالمركز'?'selected':''}>حضور شخصي بالمركز</option>
              <option value="اعتماد مقايسة النظام (واتساب)" ${defChannel==='اعتماد مقايسة النظام (واتساب)'?'selected':''}>اعتماد مقايسة النظام (واتساب)</option>
              <option value="أخرى" ${defChannel==='أخرى'?'selected':''}>أخرى</option>
            </select>
          </div>
          <div class="field" style="margin-bottom:0;">
            <label style="font-weight:700;font-size:12px;">التكلفة المعتمدة (ج.م):</label>
            <input type="number" id="custApprovalCost" value="${defCost}" min="0" step="10" placeholder="0" style="font-weight:800;color:#047857;">
          </div>
        </div>

        <div class="field" style="margin-bottom:0;">
          <label style="font-weight:700;font-size:12px;">ملاحظات وشروط الموافقة:</label>
          <textarea id="custApprovalNotes" rows="2" placeholder="أي تفاصيل اتفق عليها مع العميل (نوع القطع، المهلة...)" style="font-size:12px;">${escapeHtml(defNotes)}</textarea>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding-top:12px;">
        <button class="btn btn-ghost btn-sm" id="cancelCustApprovalModal">إلغاء</button>
        <button class="btn btn-green btn-sm" id="confirmCustApprovalBtn" style="font-weight:800;padding:7px 16px;">
          ${getSvgIcon('check', 14)} تأكيد واعتماد الموافقة
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = ()=>{ overlay.remove(); };

  overlay.querySelector('#closeCustApprovalModal').onclick = ()=>{
    close();
    if(typeof onCancelled === 'function') onCancelled();
  };
  overlay.querySelector('#cancelCustApprovalModal').onclick = ()=>{
    close();
    if(typeof onCancelled === 'function') onCancelled();
  };

  overlay.querySelector('#confirmCustApprovalBtn').onclick = ()=>{
    const approverName = (overlay.querySelector('#custApprovalApprover').value || '').trim() || cFullName;
    const channel = overlay.querySelector('#custApprovalChannel').value;
    const approvedCost = Number(overlay.querySelector('#custApprovalCost').value || 0);
    const notes = (overlay.querySelector('#custApprovalNotes').value || '').trim();

    const approvalData = {
      approved: true,
      approverName,
      channel,
      approvedCost,
      approvedAt: new Date().toISOString(),
      recordedBy: (state.user && state.user.name) || 'نظام',
      notes
    };

    r.customerApproval = approvalData;
    if(approvedCost > 0 && Number(r.cost || 0) === 0 && Number(r.partsCost || 0) === 0){
      r.cost = approvedCost;
    }

    close();
    if(typeof onApproved === 'function') onApproved(approvalData);
  };
}

/* ---------------- Quick Status Changer Modal ---------------- */
function openQuickStatusModal(rawR){
  if(!rawR) return;
  const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const cName = escapeHtml(extractCustomerName(r) || 'عميل');
  const dCat = escapeHtml((r.device && r.device.category) || 'جهاز');
  const dBrand = escapeHtml(r.device ? (r.device.brand==='أخرى' ? r.device.brandOther : r.device.brand) : '');
  const dModel = escapeHtml((r.device && r.device.model) || '');
  const rNum = escapeHtml(String(r.receiptNumber || ''));

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:460px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
        <h3 style="margin:0;font-size:16px;">تغيير حالة الجهاز السريع</h3>
        <button class="btn btn-ghost btn-xs" id="closeStatusModal">إغلاق</button>
      </div>

      <div style="background:var(--paper3);padding:10px 12px;border-radius:var(--radius-sm);margin-bottom:14px;font-size:12.5px;line-height:1.6;">
        <div><b>الإيصال:</b> <span class="mono" style="color:var(--primary);font-weight:700;">${rNum}</span> | <b>العميل:</b> ${cName}</div>
        <div><b>الجهاز:</b> ${dCat} - ${dBrand} ${dModel}</div>
        <div><b>الحالة الحالية:</b> <span class="status-badge ${(STATUSES.find(s=>s.v===r.status)||{}).cls||'st-check'}">${escapeHtml(r.status)}</span></div>
      </div>

      ${(Array.isArray(r.devices) && r.devices.length > 1) ? `
        <div style="background:#e0f2fe;border:1px solid #7dd3fc;border-radius:var(--radius-sm);padding:10px 12px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div>
            <div style="font-size:12px;font-weight:700;color:#0369a1;">📦 إيصال متعدد (${r.devices.length} أجهزة)</div>
            <div style="font-size:11px;color:#075985;">يمكنك تسليم جهاز واحد محدد للعميل دون باقي الأجهزة</div>
          </div>
          <button type="button" class="btn btn-xs" style="background:#0284c7;color:#fff;border:none;font-weight:700;padding:6px 12px;border-radius:var(--radius-sm);" id="quickDeliverSingleDevBtn">
            تسليم جهاز محدد
          </button>
        </div>
      ` : ''}

      <label style="margin-bottom:8px;font-size:12.5px;">اختر الحالة الجديدة للجهاز:</label>
      <div style="display:flex;flex-direction:column;gap:7px;margin-bottom:16px;">
        ${STATUSES.map(s=>`
          <button class="btn btn-ghost" data-setstatus="${escapeHtml(s.v)}" style="justify-content:space-between;padding:10px 14px;text-align:right;${r.status===s.v?'border-color:var(--primary);background:var(--primary-light);font-weight:800;':''}">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:16px;">${escapeHtml(s.icon)}</span>
              <div>
                <div style="font-size:13px;color:var(--ink);">${escapeHtml(s.v)}</div>
                <div style="font-size:10.5px;color:var(--ink-secondary);font-weight:normal;">${escapeHtml(s.desc)}</div>
              </div>
            </div>
            ${r.status===s.v ? '<span style="color:var(--primary);font-size:11.5px;">(الحالية)</span>' : ''}
          </button>
        `).join('')}
      </div>

      <div class="field"><label>الفني المسؤول</label>
        <select id="quickTechSelect">
          <option value="">-- بدون تحديد --</option>
          ${state.technicians.map(t=>`<option ${t===r.technician?'selected':''}>${escapeHtml(t)}</option>`).join('')}
        </select>
      </div>

      <div style="background:var(--green-bg);border:1px solid var(--green);padding:9px 12px;border-radius:var(--radius-sm);margin-bottom:14px;">
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--green-text);cursor:pointer;margin:0;">
          <input type="checkbox" id="sendWaAfterStatus" checked style="width:auto;"> إرسال رسالة واتساب للعميل لإشعاره بتحديث الحالة فورًا
        </label>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <button class="btn btn-whatsapp btn-xs" id="quickStatusCostEstBtn" type="button" style="padding:6px 12px;font-weight:700;">${getSvgIcon("wallet", 13)} عرض ومقايسة التكلفة للعميل</button>
        <button class="btn btn-ghost btn-sm" id="cancelQuickStatus">إلغاء</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  overlay.querySelector('#closeStatusModal').onclick = ()=>overlay.remove();
  overlay.querySelector('#cancelQuickStatus').onclick = ()=>overlay.remove();
  const quickStatusCostEstBtn = overlay.querySelector('#quickStatusCostEstBtn');
  if(quickStatusCostEstBtn) quickStatusCostEstBtn.onclick = ()=>{ overlay.remove(); openCostEstimateModal(r); };
  const quickDeliverSingleDevBtn = overlay.querySelector('#quickDeliverSingleDevBtn');
  if(quickDeliverSingleDevBtn){
    quickDeliverSingleDevBtn.onclick = () => {
      overlay.remove();
      if(typeof window.openDeliverDeviceModalDirect === 'function'){
        window.openDeliverDeviceModalDirect(r.id || r.receiptNumber, r.receiptNumber);
      }
    };
  }

  let isQuickStatusBusy = false;

  async function applyQuickStatusChange(statusToSet, techToSet, shouldSendWa){
    const prevStatus = r.status;
    const prevTech = r.technician;
    const prevCompletedAt = r.completedAt;
    r.status = statusToSet;
    if(statusToSet === 'مكتمل' && prevStatus !== 'مكتمل'){
      r.completedAt = new Date().toISOString();
    }
    if(statusToSet === 'تم التسليم' && Array.isArray(r.devices)){
      r.devices.forEach(d => {
        d.status = 'تم التسليم';
        if(!d.deliveredAt) d.deliveredAt = new Date().toISOString();
        if(!d.deliveredBy) d.deliveredBy = (state.user && state.user.name) || 'نظام';
      });
    }
    if(techToSet) r.technician = techToSet;
    r.updatedBy = (state.user && state.user.name) || 'نظام';
    r.updatedAt = new Date().toISOString();
    r._localModifiedAt = Date.now();

    let saveRes = null;
    try {
      if(statusToSet === 'تم التسليم' && typeof postReceiptDeliveryRevenue === 'function'){
        const totalCostDue = (typeof getReceiptTotalDue === 'function') ? getReceiptTotalDue(r) : (Number(r.cost||0)+Number(r.partsCost||0)+Number(r.otherAccountAmount||0));
        const depBefore = Math.min(totalCostDue, Number(r.deposit || 0));
        await postReceiptDeliveryRevenue(r, depBefore, Math.max(0, totalCostDue - depBefore));
      }
      saveRes = await saveReceiptRemote(r);
    } catch(e){
      r.status = prevStatus;
      r.technician = prevTech;
      r.completedAt = prevCompletedAt;
      showToast('تعذر حفظ تغيير الحالة: ' + (e.message || e), 'error');
      return;
    }

    // Ensure state.receipts is accurately updated
    const targetId = String(r.id || '');
    const targetNum = String(r.receiptNumber || '');
    const idx = (state.receipts || []).findIndex(x => x && (
      (targetId && (String(x.id) === targetId || String(x.receiptNumber) === targetId)) ||
      (targetNum && (String(x.id) === targetNum || String(x.receiptNumber) === targetNum))
    ));
    if(idx > -1) state.receipts[idx] = r;
    else if(Array.isArray(state.receipts)) state.receipts.push(r);

    setCache('receipts', state.receipts);
    if(typeof safeLocalStorageSet === 'function'){
      safeLocalStorageSet('microerp_cache_receipts', state.receipts);
    }
    if(typeof markReceiptOptimisticallyUpdated === 'function'){
      markReceiptOptimisticallyUpdated(r.id || r.receiptNumber, statusToSet);
    }

    recordAuditLog('تغيير حالة جهاز', 'صيانة', `تم تغيير حالة الجهاز للإيصال #${r.receiptNumber} إلى "${statusToSet}" للعميل (${r.customer ? r.customer.name : extractCustomerName(r)})`, r.id);

    overlay.remove();
    if(typeof window.updateReceiptStatusDOM === 'function'){
      window.updateReceiptStatusDOM(r.id || r.receiptNumber, statusToSet);
    }
    if(typeof window.updateArchiveListOnly === 'function'){
      window.updateArchiveListOnly();
    } else if(typeof renderMain === 'function' && state.currentSection === 'maintenance'){
      renderMain();
    }

    if(saveRes && (saveRes.queued || saveRes.offline)){
      showToast(`تم تحديث حالة الإيصال #${r.receiptNumber} إلى "${statusToSet}" في طابور المزامنة`, 'warning');
    } else {
      showToast(`✅ تم تحديث حالة الإيصال #${r.receiptNumber} إلى "${statusToSet}" بنجاح`, 'success');
    }

    if(shouldSendWa){
      setTimeout(()=>sendWhatsappByStatus(r, statusToSet), 400);
    }
  }

  overlay.querySelectorAll('[data-setstatus]').forEach(btn=>{
    btn.onclick = async ()=>{
      if(isQuickStatusBusy) return;
      const newStatus = btn.dataset.setstatus;
      const _canTransition = (typeof window !== 'undefined' && typeof window.canTransitionReceiptStatus === 'function')
        ? window.canTransitionReceiptStatus
        : ((typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.canTransitionReceiptStatus === 'function') ? FinanceEngine.canTransitionReceiptStatus : null);
      if(newStatus !== r.status && _canTransition && !_canTransition(r.status, newStatus)){
        showToast(`انتقال غير مسموح به من «${r.status}» إلى «${newStatus}» حسب سياسة الصيانة`, 'warning');
        return;
      }
      if(newStatus === 'تسليم جزئي'){
        overlay.remove();
        if(typeof window.openDeliverDeviceModalDirect === 'function'){
          window.openDeliverDeviceModalDirect(r.id || r.receiptNumber, r.receiptNumber);
        }
        return;
      }
      const newTech = overlay.querySelector('#quickTechSelect').value;
      const sendWa = overlay.querySelector('#sendWaAfterStatus').checked;
      const remaining = (typeof getReceiptRemaining === 'function') ? getReceiptRemaining(r) : Math.max(0, (Number(r.cost||0) + Number(r.partsCost||0) + Number(r.otherAccountAmount||0)) - Math.max(0, Number(r.deposit||0) - Number(r.refunded||0)));

      // منع الانتقال إلى الصيانة/مكتمل/تم التسليم بدون توثيق موافقة العميل
      if((newStatus === 'الصيانة' || newStatus === 'مكتمل' || newStatus === 'تم التسليم') && (!r.customerApproval || !r.customerApproval.approved)){
        openCustomerApprovalModal(r, async (approval)=>{
          recordAuditLog('اعتماد موافقة العميل', 'صيانة', `تم تسجيل موافقة العميل (${approval.approverName}) عبر [${approval.channel}] بتكلفة ${approval.approvedCost} ج.م للإيصال #${r.receiptNumber}`, r.id);
          await applyQuickStatusChange(newStatus, newTech, sendWa);
        }, ()=>{
          showToast(`تم إلغاء الانتقال إلى «${newStatus}» لعدم توثيق موافقة العميل`, 'warning');
        });
        return;
      }

      // إذا كان التغيير إلى "تم التسليم" وهناك مبلغ متبقي غير مسدد
      if(newStatus === 'تم التسليم' && remaining > 0){
        isQuickStatusBusy = true;
        overlay.querySelectorAll('[data-setstatus]').forEach(b => b.disabled = true);
        promptDeliveryRemainingPayment(r, remaining, async (shouldPay, payMethodName)=>{
          const prevStatus = r.status;
          const prevDeposit = Number(r.deposit || 0);
          const prevPaid = r.paid;
          const totalCostDue = (typeof getReceiptTotalDue === 'function') ? getReceiptTotalDue(r) : (Number(r.cost||0) + Number(r.partsCost||0) + Number(r.otherAccountAmount||0));
          const depositBefore = Math.min(totalCostDue, prevDeposit);
          const remainingDebt = Math.max(0, totalCostDue - depositBefore);

          if(newTech) r.technician = newTech;
          r.status = 'تم التسليم';
          if(Array.isArray(r.devices)){
            r.devices.forEach(d => {
              d.status = 'تم التسليم';
              if(!d.deliveredAt) d.deliveredAt = new Date().toISOString();
              if(!d.deliveredBy) d.deliveredBy = (state.user && state.user.name) || 'نظام';
            });
          }
          if(shouldPay){
            r.deposit = prevDeposit + remaining;
            r.paid = true;
          }
          r.updatedBy = (state.user && state.user.name) || 'نظام';
          r.updatedAt = new Date().toISOString();
          r._localModifiedAt = Date.now();

          let anyQueued = false;
          try {
            // Post revenue recognition (Dr 2102 deposit / Dr 1103 AR / Cr 4101 revenue) — single source of AR truth
            await postReceiptDeliveryRevenue(r, depositBefore, remainingDebt);
            if(shouldPay){
              const pRes = await savePaymentRemote(r.id, remaining, 'سداد المتبقي عند التسليم', payMethodName || 'نقدي (كاش)');
              if(pRes && (pRes.queued || pRes.offline)) anyQueued = true;
              if(typeof refreshPayments === 'function') await refreshPayments();
            }
            const rRes = await saveReceiptRemote(r);
            if(rRes && (rRes.queued || rRes.offline)) anyQueued = true;
          } catch(e){
            r.status = prevStatus;
            r.deposit = prevDeposit;
            r.paid = prevPaid;
            isQuickStatusBusy = false;
            showToast('تعذر حفظ التسليم: ' + (e.message || e), 'error');
            return;
          }

          recordAuditLog('تسليم جهاز', 'صيانة', `تم تسليم الجهاز للإيصال #${r.receiptNumber} للعميل (${r.customer.name})` + (shouldPay ? ` مع سداد كامل المتبقي (${remaining} ج.م) بواسطة [${payMethodName||'نقدي'}]` : ' (المتبقي آجل)'), r.id);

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
            showToast('تم تسجيل التسليم في طابور المزامنة (بانتظار الاتصال)', 'warning');
          } else {
            showToast(shouldPay ? `✅ تم سداد ${remaining.toLocaleString()} ج.م وتسليم الجهاز بنجاح` : '✅ تم تسليم الجهاز بنجاح (المتبقي آجل)', 'success');
          }
          if(sendWa){
            setTimeout(()=>sendWhatsappByStatus(r, 'تم التسليم'), 400);
          }
        });
        return;
      }

      await applyQuickStatusChange(newStatus, newTech, sendWa);
    };
  });
}
