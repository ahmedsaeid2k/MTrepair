/* ---------------- Inventory Module Shared Helpers ---------------- */
function _invIsQueued(res){
  return !!(res && (res.queued || res.offline));
}
function _invToday(){
  if(typeof localDateStr === 'function') return localDateStr();
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function _invRound2(n){
  return typeof round2 === 'function' ? round2(n) : (Math.round((Number(n)||0) * 100) / 100);
}
function _invNormalizeSerialStatus(st){
  const s = String(st || 'In Stock').trim();
  if(s === 'مركب بمشروع' || s === 'مركب' || s.toLowerCase() === 'installed') return 'Installed';
  if(s === 'مباع' || s.toLowerCase() === 'sold') return 'Sold';
  if(s === 'مرتجع' || s.toLowerCase() === 'returned') return 'Returned';
  if(s === 'تحت الضمان' || s === 'rma' || s.toLowerCase() === 'rma') return 'RMA';
  return 'In Stock';
}
function _invGenerateEan13(){
  const base12 = '20' + String(Date.now()).slice(-7) + String(Math.floor(Math.random()*900 + 100));
  let sum = 0;
  for(let i = 0; i < 12; i++){
    const d = Number(base12[i]) || 0;
    sum += (i % 2 === 0) ? d : d * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return base12 + String(check);
}
function _invCheckDuplicateBarcodeSku(barcode, sku, excludeId){
  const bcLow = String(barcode || '').trim().toLowerCase();
  const skuLow = String(sku || '').trim().toLowerCase();
  const exId = String(excludeId || '');
  for(const x of (state.inventory || [])){
    if(String(x.ID || '') === exId) continue;
    if(bcLow && String(x.Barcode || '').trim().toLowerCase() === bcLow){
      return { field: 'Barcode', existing: x };
    }
    if(skuLow && String(x.SKU || '').trim().toLowerCase() === skuLow){
      return { field: 'SKU', existing: x };
    }
  }
  return null;
}
function _invCheckBomCycle(bundleItemId, componentItemId){
  const target = String(bundleItemId);
  const visited = new Set();
  const stack = [String(componentItemId)];
  while(stack.length > 0){
    const curr = stack.pop();
    if(curr === target) return true;
    if(visited.has(curr)) continue;
    visited.add(curr);
    for(const b of (state.bundleItems || [])){
      if(String(b.BundleItemID) === curr){
        stack.push(String(b.ComponentItemID));
      }
    }
  }
  return false;
}
function _invParseCsvRfc4180(text){
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const s = String(text || '').replace(/^\uFEFF/, '');
  for(let i = 0; i < s.length; i++){
    const ch = s[i];
    if(inQuotes){
      if(ch === '"'){
        if(s[i+1] === '"'){ field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else if(ch === '"'){
      inQuotes = true;
    } else if(ch === ','){
      row.push(field);
      field = '';
    } else if(ch === '\r'){
      if(s[i+1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if(ch === '\n'){
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if(field.length > 0 || row.length > 0){
    row.push(field);
    rows.push(row);
  }
  return rows;
}
function _invGetReservedQtyForItem(itemId){
  const idStr = String(itemId || '');
  if(!idStr) return 0;
  let reserved = 0;
  // Draft/pending held POS carts
  const held = Array.isArray(state.heldCarts) ? state.heldCarts : [];
  held.forEach(h => {
    (h.cart || []).forEach(c => {
      if(String(c.itemId || '') === idStr) reserved += Number(c.qty || 0);
    });
  });
  // Active repair receipts with un-deducted parts
  (state.receipts || []).forEach(r => {
    const st = String(r.status || '');
    if(st === 'تم التسليم' || st === 'ملغي' || st === 'مرفوض') return;
    (Array.isArray(r.partsList) ? r.partsList : []).forEach(p => {
      if(String(p.itemId || '') === idStr && !p.isStockDeducted){
        reserved += Number(p.qty || 1);
      }
    });
  });
  return _invRound2(reserved);
}

/* ---------------- Inventory Hub ---------------- */
function renderInventoryHubApp(app){
  if(!canUserAccessSection('inventory')){
    showToast('ليس لديك صلاحية للوصول إلى قسم المخزن والمشتريات', 'error');
    state.currentSection = null;
    return render();
  }
  if(!state.invHubTab) state.invHubTab = 'all';
  const hasQuickTools = canUserAccessSection('barcode') || canUserAccessSection('pos');

  app.innerHTML = `
    <div class="sidebar">
      ${brandHtml("المخزن والمشتريات")}
      ${sectionSwitcherHtml()}
      <div class="sidebar-nav-wrap">
        <div class="nav-section">المخزون والأصناف</div>
        <div class="nav-item ${state.invHubTab==='all'?'active':''}" data-invhubtab="all">
          <span class="nav-item-icon">${getSvgIcon('package', 16)}</span><span>كل الأصناف</span>
        </div>
        <div class="nav-item ${state.invHubTab==='صيانة'?'active':''}" data-invhubtab="صيانة">
          <span class="nav-item-icon">${getSvgIcon('maintenance', 16)}</span><span>قطع غيار الصيانة</span>
        </div>
        <div class="nav-item ${state.invHubTab==='كاميرات'?'active':''}" data-invhubtab="كاميرات">
          <span class="nav-item-icon">${getSvgIcon('cameras', 16)}</span><span>مهمات الكاميرات</span>
        </div>
        <div class="nav-item ${state.invHubTab==='كمبيوتر'?'active':''}" data-invhubtab="كمبيوتر">
          <span class="nav-item-icon">${getSvgIcon('laptop', 16)}</span><span>أجهزة الكمبيوتر</span>
        </div>
        <div class="nav-item ${state.invHubTab==='إكسسوار'?'active':''}" data-invhubtab="إكسسوار">
          <span class="nav-item-icon">${getSvgIcon('headphones', 16)}</span><span>الإكسسوارات</span>
        </div>
        <div class="nav-item ${state.invHubTab==='serials'?'active':''}" data-invhubtab="serials">
          <span class="nav-item-icon">${getSvgIcon('barcode', 16)}</span><span>الأرقام التسلسلية والضمان</span>
        </div>
        <div class="nav-item ${state.invHubTab==='stocktake'?'active':''}" data-invhubtab="stocktake">
          <span class="nav-item-icon">${getSvgIcon('receipt', 16)}</span><span>جلسات الجرد المخزني</span>
        </div>
        <div class="nav-item ${state.invHubTab==='bundles'?'active':''}" data-invhubtab="bundles">
          <span class="nav-item-icon">${getSvgIcon('package', 16)}</span><span>الأطقم والتجميعات (BOM)</span>
        </div>
        <div class="nav-item ${state.invHubTab==='smart_reorder'?'active':''}" data-invhubtab="smart_reorder">
          <span class="nav-item-icon">${getSvgIcon('trendUp', 16)}</span><span>إعادة الطلب الذكي (Min/Max)</span>
        </div>
        <div class="nav-item ${state.invHubTab==='rma_requests'?'active':''}" data-invhubtab="rma_requests">
          <span class="nav-item-icon">${getSvgIcon('refresh', 16)}</span><span>التالف (RMA) وطلبات القطع</span>
        </div>

        <div class="nav-section">المشتريات والموردين</div>
        <div class="nav-item ${state.invHubTab==='purchases'?'active':''}" data-invhubtab="purchases">
          <span class="nav-item-icon">${getSvgIcon('download', 16)}</span><span>فواتير الشراء</span>
        </div>
        <div class="nav-item ${state.invHubTab==='purchase_returns'?'active':''}" data-invhubtab="purchase_returns">
          <span class="nav-item-icon">${getSvgIcon('refresh', 16)}</span><span>مرتجعات المشتريات</span>
        </div>
        <div class="nav-item ${state.invHubTab==='suppliers'?'active':''}" data-invhubtab="suppliers">
          <span class="nav-item-icon">${getSvgIcon('users', 16)}</span><span>سجل الموردين</span>
        </div>

        ${hasQuickTools ? `
          <div class="nav-section">أدوات الربط السريع</div>
          ${canUserAccessSection('barcode') ? `
            <div class="nav-item" id="invToBarcodeNav">
              <span class="nav-item-icon">${getSvgIcon('barcode', 16)}</span><span>استوديو طباعة الباركود</span>
            </div>
          ` : ''}
          ${canUserAccessSection('pos') ? `
            <div class="nav-item" id="invToPosNav">
              <span class="nav-item-icon">${getSvgIcon('pos', 16)}</span><span>نقطة البيع (POS)</span>
            </div>
          ` : ''}
        ` : ''}
      </div>
      ${sidebarFootHtml()}
    </div>
    <main id="main"></main>
  `;
  const sw = document.getElementById('switchSectionBtn');
  if(sw) sw.onclick = ()=>{ state.currentSection = null; render(); };
  attachSidebarHandlers();

  document.querySelectorAll('[data-invhubtab]').forEach(el=>{
    el.onclick = ()=>{ state.invHubTab = el.dataset.invhubtab; renderInventoryHubApp(app); };
  });

  const goBar = document.getElementById('invToBarcodeNav');
  if(goBar) goBar.onclick = ()=>{ state.currentSection = 'barcode'; render(); };
  const goPos = document.getElementById('invToPosNav');
  if(goPos) goPos.onclick = ()=>{ state.currentSection = 'pos'; render(); };

  const main = document.getElementById('main');
  if(state.invHubTab==='purchases') renderPurchases(main);
  else if(state.invHubTab==='purchase_returns') renderPurchaseReturns(main);
  else if(state.invHubTab==='suppliers') renderSuppliers(main);
  else if(state.invHubTab==='serials') renderSerialsView(main);
  else if(state.invHubTab==='stocktake') renderStocktakeView(main);
  else if(state.invHubTab==='bundles') renderBundlesView(main);
  else if(state.invHubTab==='smart_reorder') (typeof renderSmartReorderView === 'function' ? renderSmartReorderView(main) : renderInventory(main, 'all', 'كل أصناف الشركة'));
  else if(state.invHubTab==='rma_requests') (typeof renderRmaAndPartRequestsView === 'function' ? renderRmaAndPartRequestsView(main) : renderInventory(main, 'all', 'كل أصناف الشركة'));
  else renderInventory(main, state.invHubTab, state.invHubTab==='all' ? 'كل أصناف الشركة' : `مخزون: ${state.invHubTab}`);
}

function refreshInventorySectionOrTab(){
  const main = document.getElementById('main');
  if(!main) return;
  if(state.currentSection === 'inventory'){
    if(state.invHubTab === 'purchases') renderPurchases(main);
    else if(state.invHubTab === 'purchase_returns') renderPurchaseReturns(main);
    else if(state.invHubTab === 'suppliers') renderSuppliers(main);
    else if(state.invHubTab === 'serials') renderSerialsView(main);
    else if(state.invHubTab === 'stocktake') renderStocktakeView(main);
    else if(state.invHubTab === 'bundles') renderBundlesView(main);
    else if(state.invHubTab === 'smart_reorder' && typeof renderSmartReorderView === 'function') renderSmartReorderView(main);
    else if(state.invHubTab === 'rma_requests' && typeof renderRmaAndPartRequestsView === 'function') renderRmaAndPartRequestsView(main);
    else renderInventory(main, state.invHubTab || 'all', (state.invHubTab === 'all' || !state.invHubTab) ? 'كل أصناف الشركة' : `مخزون: ${state.invHubTab}`);
  } else if(state.currentSection === 'maintenance' && state.tab === 'inventory'){
    renderInventory(main, 'صيانة', 'مخزن قطع الغيار');
  } else if(state.currentSection === 'maintenance'){
    renderMain();
  }
}

/* ---------------- Pro Inventory Master Screen (شاشة إدارة وأصناف المخزن المطورة) ---------------- */
function renderInventory(main, categoryFilter, titleOverride){
  if(!state.invSearchQ) state.invSearchQ = '';
  if(!state.invStockFilter) state.invStockFilter = 'all';
  if(!state.selectedWarehouseFilter) state.selectedWarehouseFilter = 'all';
  if(state.invGroupBy === undefined) state.invGroupBy = '';
  if(!state._invItemPager) state._invItemPager = { page: 1, pageSize: 40 };

  const activeEl = document.activeElement;
  const wasInvSearchActive = activeEl && activeEl.id === 'invSearchInput';
  const selStart = wasInvSearchActive ? activeEl.selectionStart : null;
  const selEnd = wasInvSearchActive ? activeEl.selectionEnd : null;

  const rawList = state.inventory || [];
  let list = categoryFilter === 'all' ? rawList : rawList.filter(it=>(it.Category||'صيانة')===categoryFilter);

  // Warehouse Filter
  if(state.selectedWarehouseFilter && state.selectedWarehouseFilter !== 'all'){
    list = list.filter(it => (it.Warehouse || 'المخزن الرئيسي') === state.selectedWarehouseFilter);
  }

  // Stock Filter (Low Stock / Out of Stock / In Stock / Zero Cost) [F4]
  if(state.invStockFilter === 'low'){
    list = list.filter(it => Number(it.Quantity||0) <= Number(it.MinStock||2));
  } else if(state.invStockFilter === 'out'){
    list = list.filter(it => Number(it.Quantity||0) <= 0);
  } else if(state.invStockFilter === 'available'){
    list = list.filter(it => Number(it.Quantity||0) > 0);
  } else if(state.invStockFilter === 'zero_cost'){
    list = list.filter(it => Number(it.PurchasePrice||0) <= 0);
  }

  // Text Search (Arabic normalized)
  const norm = (typeof normalizeSearchText === 'function') ? normalizeSearchText : (s => String(s || '').toLowerCase().trim());
  const q = norm(state.invSearchQ || '');
  if(q){
    list = list.filter(it =>
      norm(it.Name).includes(q) ||
      norm(it.Barcode).includes(q) ||
      norm(it.SKU).includes(q) ||
      norm(it.ShelfLocation).includes(q) ||
      norm(it.Warehouse||'المخزن الرئيسي').includes(q) ||
      norm(it.CompatibleModels).includes(q) ||
      norm(it.SubCategory).includes(q)
    );
  }

  // Calculations & KPIs
  const totalItemsCount = rawList.length;
  const totalCostValue = rawList.reduce((s,it)=>s + (Number(it.Quantity||0) * Number(it.PurchasePrice||0)), 0);
  const totalRetailValue = rawList.reduce((s,it)=>s + (Number(it.Quantity||0) * Number(it.SellPrice||it.PurchasePrice||0)), 0);
  const lowStockCount = rawList.filter(it=>Number(it.Quantity||0) <= Number(it.MinStock||2)).length;
  const zeroCostCount = rawList.filter(it=>Number(it.PurchasePrice||0) <= 0).length;
  const whNames = (state.warehouses || ['المخزن الرئيسي', 'المعرض', 'ورشة الصيانة', 'عهدة الفني الميداني']).map(w => typeof w === 'string' ? w : w.name);

  const pager = state._invItemPager;
  const totalPages = Math.max(1, Math.ceil(list.length / pager.pageSize));
  if(pager.page > totalPages) pager.page = totalPages;
  if(pager.page < 1) pager.page = 1;
  const startIdx = (pager.page - 1) * pager.pageSize;
  const endIdx = Math.min(list.length, startIdx + pager.pageSize);
  const pageSlice = list.slice(startIdx, endIdx);

  const INV_ITEM_COLS = [
    { key: 'name', label: 'الصنف والموديل' },
    { key: 'warehouse', label: 'المخزن / الفرع' },
    ...(categoryFilter === 'all' ? [{ key: 'category', label: 'القسم' }] : []),
    { key: 'shelf', label: 'مكان الرف', defaultVisible: false },
    { key: 'barcode', label: 'الباركود', defaultVisible: false },
    { key: 'qty', label: 'الكمية المتاحة' },
    { key: 'buy', label: 'سعر الشراء' },
    { key: 'sell', label: 'سعر البيع' },
    { key: 'wholesale', label: 'سعر الجملة', defaultVisible: false },
    { key: 'margin', label: 'هامش الربح' }
  ];
  const visCols = (typeof getOdooVisibleColumns === 'function') ? getOdooVisibleColumns('inventory_items', INV_ITEM_COLS) : {};
  const colStyle = (k) => (visCols[k] === false ? 'display:none;' : '');

  const stockLabels = { all: 'الكل', available: 'متوفر', low: 'نواقص وحد الأمان', out: 'رصيد صفري', zero_cost: 'تكلفة صفرية' };
  const gbLabels = { '': 'بدون تجميع', category: 'حسب القسم', warehouse: 'حسب المخزن' };
  const activeFacets = [];
  if(state.invStockFilter !== 'all') activeFacets.push({ key: 'stock', label: stockLabels[state.invStockFilter] || state.invStockFilter });
  if(state.selectedWarehouseFilter !== 'all') activeFacets.push({ key: 'wh', label: 'المخزن: ' + state.selectedWarehouseFilter });
  if(state.invGroupBy) activeFacets.push({ key: 'gb', label: 'تجميع: ' + (gbLabels[state.invGroupBy] || state.invGroupBy), isGroup: true });

  const renderItemRow = (it) => {
    const qty = Number(it.Quantity||0);
    const minStock = Number(it.MinStock||2);
    const buy = Number(it.PurchasePrice||0);
    const sell = Number(it.SellPrice||0);
    const wholesale = Number(it.WholesalePrice||0);
    const profitAmt = sell - buy;
    const profitMarginPct = sell > 0 ? Math.round((profitAmt / sell) * 100) : 0;
    const isLowStock = qty <= minStock;
    const whName = it.Warehouse || 'المخزن الرئيسي';
    const isSelected = String(it.ID) === String(state.selectedInventoryItemId);

    return `
      <tr class="selectable-row ${isSelected ? 'selected-row' : ''}" data-inv-id="${it.ID}" onclick="handleInventoryRowClick('${it.ID}', event)" ondblclick="openInventoryItemModalDirect('${it.ID}', false)" style="cursor:pointer;${isLowStock ? 'background:rgba(239,68,68,0.05);' : ''}" title="انقر لتحديد الصنف • نقر مزدوج للتعديل">
        <td data-col-key="name" style="${colStyle('name')}">
          <div style="display:flex;align-items:center;gap:6px;">
            <div style="font-weight:800;font-size:13px;color:var(--ink);">${escapeHtml(it.Name)}</div>
            ${isSelected ? '<span class="badge badge-primary selected-badge-indicator" style="font-size:9.5px;padding:1px 5px;">محدد</span>' : ''}
            <button type="button" class="btn btn-ghost btn-xs inv-split-btn" data-invitem-split="${escapeHtml(it.ID)}" data-inv-split="${escapeHtml(it.ID)}" onclick="event.stopPropagation();" title="معاينة جانبية (Split-View)" style="padding:1px 4px;margin-right:auto;color:var(--ink-secondary);">${getSvgIcon('eye', 11)}</button>
          </div>
          <div style="display:flex;gap:6px;align-items:center;font-size:11px;color:var(--ink-secondary);margin-top:2px;">
            ${it.SKU ? `<span class="mono" style="color:var(--primary);font-weight:700;">#${escapeHtml(it.SKU)}</span>` : ''}
            ${it.SubCategory ? `<span>• ${escapeHtml(it.SubCategory)}</span>` : ''}
            ${it.WarrantyMonths ? `<span>• ضمان ${it.WarrantyMonths} شهر</span>` : ''}
          </div>
          ${it.CompatibleModels ? `<div style="font-size:10.5px;color:var(--slate-500);margin-top:1px;">متوافق: ${escapeHtml(it.CompatibleModels)}</div>` : ''}
        </td>
        <td data-col-key="warehouse" style="${colStyle('warehouse')}">
          <span style="background:rgba(0,122,255,0.08);color:var(--primary);padding:3px 8px;border-radius:6px;font-size:11px;font-weight:800;white-space:nowrap;">${escapeHtml(whName)}</span>
        </td>
        ${categoryFilter==='all'?`<td data-col-key="category" style="text-align:center;${colStyle('category')}"><span class="status-badge st-check" style="font-size:10px;">${escapeHtml(it.Category||'صيانة')}</span></td>`:''}
        <td data-col-key="shelf" style="${colStyle('shelf')}">
          ${it.ShelfLocation ? `<span style="background:var(--paper3);border:1px solid var(--line-strong);padding:2px 7px;border-radius:4px;font-size:11px;font-weight:700;color:var(--ink);">${escapeHtml(it.ShelfLocation)}</span>` : '<span style="color:var(--slate-400);font-size:11px;">-</span>'}
        </td>
        <td data-col-key="barcode" style="${colStyle('barcode')}">
          ${it.Barcode ? `
            <div style="display:flex;align-items:center;gap:4px;">
              <span class="mono" style="font-size:11px;font-weight:700;color:var(--ink-secondary);">${escapeHtml(it.Barcode)}</span>
              <button class="btn btn-xs btn-amber" onclick="printInventoryStickerDirect('${it.ID}'); event.stopPropagation();" title="طباعة ملصق الباركود الحراري" style="padding:2px 5px;line-height:1;">${getSvgIcon('tag', 12)}</button>
            </div>
          ` : '<span style="color:var(--slate-400);font-size:11px;">بدون</span>'}
        </td>
        <td data-col-key="qty" style="text-align:center;${colStyle('qty')}">
          <div style="display:flex;align-items:center;justify-content:center;gap:4px;">
            <span class="mono" style="font-weight:900;font-size:13.5px;color:${isLowStock?'var(--red)':'var(--ink)'};">${qty}</span>
            <span style="font-size:11px;color:var(--ink-secondary);">${escapeHtml(it.Unit||'قطعة')}</span>
            ${isLowStock ? `<span title="الكمية وصلت لحد الأمان أو نفدت" style="color:var(--amber);display:inline-flex;">${getSvgIcon('alert', 12)}</span>` : ''}
          </div>
        </td>
        <td data-col-key="buy" class="mono font-bold" style="text-align:center;${colStyle('buy')}">
          ${buy > 0 ? `${buy.toLocaleString()} ج.م` : `<span class="badge" style="background:rgba(239,68,68,0.12);color:var(--red);font-size:10px;font-weight:800;padding:2px 6px;">بدون تكلفة (0)</span>`}
        </td>
        <td data-col-key="sell" class="mono font-bold" style="color:var(--green);text-align:center;${colStyle('sell')}">${sell.toLocaleString()} ج.م</td>
        <td data-col-key="wholesale" class="mono" style="text-align:center;${colStyle('wholesale')}">${wholesale ? wholesale.toLocaleString() + ' ج.م' : '<span style="color:var(--slate-400);">-</span>'}</td>
        <td data-col-key="margin" style="text-align:center;${colStyle('margin')}">
          <span class="mono font-bold" style="color:${profitAmt>=0?'var(--green-text)':'var(--red)'};font-size:11.5px;">
            ${profitAmt >= 0 ? '+' : ''}${profitAmt.toLocaleString()} ج.م (${profitMarginPct}%)
          </span>
        </td>
      </tr>
    `;
  };

  let tbodyHtml = '';
  const totalCols = categoryFilter === 'all' ? 10 : 9;
  if(state.invGroupBy){
    const map = new Map();
    pageSlice.forEach(it => {
      const gk = state.invGroupBy === 'warehouse' ? (it.Warehouse || 'المخزن الرئيسي') : (it.Category || 'صيانة');
      if(!map.has(gk)) map.set(gk, []);
      map.get(gk).push(it);
    });
    map.forEach((items, gk) => {
      const sumQty = items.reduce((s, x) => s + Number(x.Quantity || 0), 0);
      tbodyHtml += `<tr class="odoo-group-row"><td colspan="${totalCols}">${escapeHtml(gk)} <span class="badge mono" style="background:var(--primary-light);color:var(--primary-text);margin-right:6px;">${items.length} صنف • إجمالي الكمية: ${sumQty}</span></td></tr>`;
      tbodyHtml += items.map(renderItemRow).join('');
    });
  } else {
    tbodyHtml = pageSlice.map(renderItemRow).join('');
  }

  const fcpConfig = {
    idPrefix: 'invItemFcp',
    viewKey: 'inventory_items',
    icon: 'inventory',
    title: titleOverride || 'إدارة المخازن والأصناف',
    countText: `${list.length} / ${totalItemsCount} صنف`,
    breadcrumb: [
      { label: 'المركز الرئيسي', onClick: () => { state.currentSection = null; render(); } },
      { label: 'المخازن والأصناف' }
    ],
    primaryAction: { id: 'addNewItemMasterBtn', label: 'صنف جديد', icon: 'plus' },
    menuActions: [
      { id: 'btnManageWarehouses', key: 'wh', icon: 'store', label: `إدارة المخازن (${whNames.length})`, onClick: () => openWarehouseManagerModal() },
      { id: 'btnTransferWarehouses', key: 'transfer', icon: 'refresh', label: 'تحويل بين المخازن', onClick: () => openWarehouseTransferModal() },
      { id: 'exportInvExcelBtn', key: 'export', icon: 'download', label: 'تصدير CSV (Excel)', onClick: () => exportInventoryToExcel(list) },
      { id: 'importInvExcelBtn', key: 'import', icon: 'upload', label: 'استيراد من Excel', onClick: () => openInventoryImportModal() }
    ],
    searchInputId: 'invSearchInput',
    searchValue: state.invSearchQ,
    searchPlaceholder: 'بحث بالاسم، الباركود، SKU، المخزن، الرف، أو التوافق...',
    clearBtnId: 'clearInvFiltersBtn',
    activeFacets: activeFacets,
    filterOptions: [
      { key: 'all', label: 'كل مستويات المخزون', active: state.invStockFilter === 'all' },
      { key: 'available', label: 'متوفر بالمخزن', active: state.invStockFilter === 'available' },
      { key: 'low', label: `قارب على النفاد (${lowStockCount})`, active: state.invStockFilter === 'low' },
      { key: 'out', label: 'رصيد صفري (منتهي)', active: state.invStockFilter === 'out' },
      { key: 'zero_cost', label: `تكلفة صفرية (${zeroCostCount})`, active: state.invStockFilter === 'zero_cost' }
    ],
    popoverExtraHtml: `
      <div style="border-top:1px solid var(--line);margin-top:8px;padding-top:8px;">
        <label style="font-size:11px;margin-bottom:4px;color:var(--ink-secondary);">المخزن / الفرع:</label>
        <select id="invWarehouseFilterSelect" style="padding:5px 8px;font-size:12px;">
          <option value="all" ${state.selectedWarehouseFilter==='all'?'selected':''}>كل المخازن والفروع</option>
          ${whNames.map(w=>`<option value="${escapeHtml(w)}" ${state.selectedWarehouseFilter===w?'selected':''}>${escapeHtml(w)}</option>`).join('')}
        </select>
      </div>
    `,
    groupByOptions: [
      { key: '', label: 'بدون تجميع' },
      { key: 'category', label: 'تجميع حسب القسم' },
      { key: 'warehouse', label: 'تجميع حسب المخزن' }
    ],
    activeGroupBy: state.invGroupBy,
    columns: INV_ITEM_COLS,
    pager: { page: pager.page, totalPages, start: startIdx, end: endIdx, total: list.length },
    onFilterSelect: (k) => { state.invStockFilter = k; pager.page = 1; renderInventory(main, categoryFilter, titleOverride); },
    onGroupBySelect: (k) => { state.invGroupBy = k; renderInventory(main, categoryFilter, titleOverride); },
    onRemoveFacet: (k) => {
      if(k === 'stock') state.invStockFilter = 'all';
      if(k === 'wh') state.selectedWarehouseFilter = 'all';
      if(k === 'gb') state.invGroupBy = '';
      pager.page = 1;
      renderInventory(main, categoryFilter, titleOverride);
    },
    onPageChange: (p) => { pager.page = p; renderInventory(main, categoryFilter, titleOverride); },
    getFavoriteSnapshot: () => ({ stock: state.invStockFilter, wh: state.selectedWarehouseFilter, q: state.invSearchQ, gb: state.invGroupBy }),
    onApplyFavorite: (fav) => {
      if(fav && fav.filter){
        state.invStockFilter = fav.filter.stock || 'all';
        state.selectedWarehouseFilter = fav.filter.wh || 'all';
        state.invSearchQ = fav.filter.q || '';
        state.invGroupBy = fav.filter.gb || '';
      }
      pager.page = 1;
      renderInventory(main, categoryFilter, titleOverride);
    },
    onRerender: () => renderInventory(main, categoryFilter, titleOverride)
  };

  main.innerHTML = `
    ${typeof renderOdooListControlPanel === 'function' ? renderOdooListControlPanel(fcpConfig) : ''}

    <!-- Inventory KPIs -->
    <div class="stat-grid">
      <div class="stat-card blue">
        <div class="top-row"><span class="lbl">إجمالي الأصناف</span><div class="icon-box">${getSvgIcon('package', 16)}</div></div>
        <div class="num mono">${totalItemsCount}</div>
      </div>
      <div class="stat-card amber">
        <div class="top-row"><span class="lbl">قيمة المخزون (تكلفة)</span><div class="icon-box">${getSvgIcon('dollar', 16)}</div></div>
        <div class="num mono">${totalCostValue.toLocaleString()} <span style="font-size:12px;font-weight:600;">ج.م</span></div>
      </div>
      <div class="stat-card green">
        <div class="top-row"><span class="lbl">القيمة البيعية المتوقعة</span><div class="icon-box">${getSvgIcon('trendUp', 16)}</div></div>
        <div class="num mono">${totalRetailValue.toLocaleString()} <span style="font-size:12px;font-weight:600;">ج.م</span></div>
      </div>
      <div class="stat-card red">
        <div class="top-row"><span class="lbl">النواقص وحد الأمان</span><div class="icon-box">${getSvgIcon('alert', 16)}</div></div>
        <div class="num mono">${lowStockCount}</div>
      </div>
      ${zeroCostCount > 0 ? `
      <div class="stat-card red" style="cursor:pointer;border:1.5px solid var(--red);" id="kpiZeroCostBtn" title="انقر لتصفية الأصناف التي بدون سعر تكلفة">
        <div class="top-row"><span class="lbl" style="color:var(--red);font-weight:800;">تكلفة صفرية (تنبيه)</span><div class="icon-box" style="color:var(--red);">${getSvgIcon('alert', 16)}</div></div>
        <div class="num mono" style="color:var(--red);">${zeroCostCount}</div>
      </div>
      ` : ''}
    </div>

    <div id="unifiedSelectionTopSlot"></div>

    <div class="card">
      ${pageSlice.length===0 ? '<div class="empty">لا توجد أصناف مطابقة للبحث أو الفلتر المختار.</div>' : `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th data-col-key="name" style="min-width:200px;${colStyle('name')}">الصنف والموديل</th>
              <th data-col-key="warehouse" style="width:130px;${colStyle('warehouse')}">المخزن / الفرع</th>
              ${categoryFilter==='all'?`<th data-col-key="category" style="width:90px;text-align:center;${colStyle('category')}">القسم</th>`:''}
              <th data-col-key="shelf" style="width:100px;${colStyle('shelf')}">مكان الرف</th>
              <th data-col-key="barcode" style="width:125px;${colStyle('barcode')}">الباركود</th>
              <th data-col-key="qty" style="width:95px;text-align:center;${colStyle('qty')}">الكمية المتاحة</th>
              <th data-col-key="buy" style="width:105px;text-align:center;${colStyle('buy')}">سعر الشراء</th>
              <th data-col-key="sell" style="width:110px;text-align:center;${colStyle('sell')}">سعر البيع (قطاعي)</th>
              <th data-col-key="wholesale" style="width:105px;text-align:center;${colStyle('wholesale')}">سعر الجملة</th>
              <th data-col-key="margin" style="width:115px;text-align:center;${colStyle('margin')}">هامش الربح</th>
            </tr>
          </thead>
          <tbody>${tbodyHtml}</tbody>
        </table>
      </div>`}
    </div>
  `;

  if(typeof bindOdooListControlPanel === 'function') bindOdooListControlPanel(main, fcpConfig);
  if(typeof window.renderUnifiedSelectionBar === 'function'){
    window.renderUnifiedSelectionBar();
  }

  const searchInput = document.getElementById('invSearchInput');
  if(wasInvSearchActive && searchInput){
    searchInput.focus();
    try { searchInput.setSelectionRange(selStart, selEnd); } catch(err){ console.warn('[inventory] cursor restore:', err); }
  }
  if(searchInput) searchInput.oninput = (e)=>{ state.invSearchQ = e.target.value; pager.page = 1; renderInventory(main, categoryFilter, titleOverride); };

  const whFilterSelect = document.getElementById('invWarehouseFilterSelect');
  if(whFilterSelect) whFilterSelect.onchange = (e)=>{ state.selectedWarehouseFilter = e.target.value; pager.page = 1; renderInventory(main, categoryFilter, titleOverride); };

  const kpiZeroBtn = document.getElementById('kpiZeroCostBtn');
  if(kpiZeroBtn){
    kpiZeroBtn.onclick = () => {
      state.invStockFilter = 'zero_cost';
      pager.page = 1;
      renderInventory(main, categoryFilter, titleOverride);
    };
  }

  const clearBtn = document.getElementById('clearInvFiltersBtn');
  if(clearBtn) clearBtn.onclick = ()=>{
    state.invSearchQ = '';
    state.invStockFilter = 'all';
    state.selectedWarehouseFilter = 'all';
    state.invGroupBy = '';
    pager.page = 1;
    renderInventory(main, categoryFilter, titleOverride);
  };

  const addMasterBtn = document.getElementById('addNewItemMasterBtn');
  if(addMasterBtn) addMasterBtn.onclick = ()=>openInventoryItemModal(null, false, categoryFilter);

  main.querySelectorAll('.inv-split-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      if(typeof openInventorySplitPreview === 'function') openInventorySplitPreview(btn.dataset.invSplit, list);
    };
  });
}

/* ---------------- Pro Inventory Item Master Modal (نافذة إدخال وتعديل الصنف الاحترافية) ---------------- */
function openInventoryItemModal(editItem, cloneMode=false, defaultCategory='صيانة'){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const isEdit = !!editItem && !cloneMode;
  const isClone = cloneMode;

  const item = editItem ? {
    ID: isClone ? ('inv_' + Date.now()) : editItem.ID,
    Name: isClone ? `${editItem.Name} (نسخة)` : (editItem.Name || ''),
    Category: editItem.Category || defaultCategory || 'صيانة',
    SubCategory: editItem.SubCategory || '',
    SKU: isClone ? '' : (editItem.SKU || ''),
    Barcode: isClone ? '' : (editItem.Barcode || ''),
    ShelfLocation: editItem.ShelfLocation || '',
    Warehouse: editItem.Warehouse || 'المخزن الرئيسي',
    Quantity: isClone ? 0 : (editItem.Quantity || 0),
    MinStock: editItem.MinStock != null ? editItem.MinStock : 2,
    Unit: editItem.Unit || 'قطعة',
    PurchasePrice: editItem.PurchasePrice || 0,
    SellPrice: editItem.SellPrice || 0,
    WholesalePrice: editItem.WholesalePrice || 0,
    WarrantyMonths: editItem.WarrantyMonths || 0,
    CompatibleModels: editItem.CompatibleModels || '',
    ImageURL: editItem.ImageURL || ''
  } : {
    ID: 'inv_' + Date.now(),
    Name: '',
    Category: defaultCategory && defaultCategory!=='all' ? defaultCategory : 'صيانة',
    SubCategory: '',
    SKU: '',
    Barcode: '',
    ShelfLocation: '',
    Warehouse: (state.selectedWarehouseFilter && state.selectedWarehouseFilter!=='all') ? state.selectedWarehouseFilter : 'المخزن الرئيسي',
    Quantity: 0,
    MinStock: 2,
    Unit: 'قطعة',
    PurchasePrice: 0,
    SellPrice: 0,
    WholesalePrice: 0,
    WarrantyMonths: 0,
    CompatibleModels: '',
    ImageURL: ''
  };

  const UNITS = ['قطعة', 'طقم / Set', 'متر', 'رول', 'كرتونة', 'علبة', 'حبة'];
  const whNames = (state.warehouses || ['المخزن الرئيسي', 'المعرض', 'ورشة الصيانة', 'عهدة الفني الميداني']).map(w => typeof w === 'string' ? w : w.name);
  const COMMON_SUBCATS = {
    'صيانة': ['شاشات لابتوب', 'بطاريات لابتوب', 'شواحن وكابلات', 'كيبورد ومفصلات', 'سوكت شحن وباور', 'هاردات SSD/HDD', 'رامات RAM', 'أدوات وصيانة', 'أخرى'],
    'كاميرات': ['كاميرات مراقبة خارجية', 'كاميرات داخلية', 'أجهزة تسجيل DVR/NVR', 'هارد ديسك مراقبة', 'باور سبلاي وسويتشات', 'كابلات وإكسسوار', 'أخرى'],
    'كمبيوتر': ['أجهزة كمبيوتر كاملة', 'لابتوب', 'شاشات عرض', 'كروت شاشة GPU', 'لوحات أم Motherboard', 'معالجات CPU', 'كيسات وباور سبلاي', 'أخرى'],
    'إكسسوار': ['ماوس وكيبورد', 'سماعات وهيدسيت', 'فلاشات وكروت ميموري', 'مشتركات ووصلات', 'حقائب وجرابات', 'أخرى']
  };

  function renderModalHTML(){
    const onHandQty = Number(item.Quantity || 0);
    const reservedQty = isEdit ? _invGetReservedQtyForItem(item.ID) : 0;
    const availQty = Math.max(0, _invRound2(onHandQty - reservedQty));
    const serialsCount = isEdit ? (state.serials || []).filter(s => String(s.ItemID) === String(item.ID)).length : 0;
    const movesCount = isEdit ? (
      (state.warehouseTransfers || []).filter(t => String(t.itemId) === String(item.ID)).length +
      (state.stocktakeLines || []).filter(l => String(l.ItemID || l.itemId) === String(item.ID)).length
    ) : 0;
    const smartButtonsConfig = isEdit ? [
      { id: 'sbOnHand', icon: 'package', label: 'في اليد', value: String(onHandQty), tone: 'blue' },
      { id: 'sbReserved', icon: 'clock', label: 'محجوز', value: String(reservedQty), tone: reservedQty > 0 ? 'amber' : 'slate' },
      { id: 'sbAvailable', icon: 'check', label: 'المتاح', value: String(availQty), tone: availQty > 0 ? 'green' : 'red' },
      { id: 'sbSerials', icon: 'barcode', label: 'السيريالات', value: String(serialsCount), tone: 'purple' },
      { id: 'sbMoves', icon: 'refresh', label: 'حركات الصنف', value: String(movesCount), tone: 'slate' }
    ] : [];
    const smartButtonsHtml = isEdit ? (
      typeof renderOdooSmartButtons === 'function'
        ? renderOdooSmartButtons(smartButtonsConfig)
        : `<div class="odoo-smart-buttons" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:8px;margin-bottom:14px;">
            ${smartButtonsConfig.map(sb => `
              <button type="button" class="btn btn-ghost btn-sm" id="${sb.id}" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--paper2);gap:6px;">
                <span style="display:flex;align-items:center;gap:5px;font-size:11px;color:var(--ink-secondary);">${typeof getSvgIcon==='function'?getSvgIcon(sb.icon,13):''}${sb.label}</span>
                <b class="mono" style="font-size:13px;color:var(--ink);">${sb.value}</b>
              </button>
            `).join('')}
          </div>`
    ) : '';

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:760px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:900;">
              ${isEdit ? 'تعديل بيانات الصنف' : (isClone ? 'استنساخ صنف جديد' : 'إضافة صنف جديد للمخزن')}
            </h3>
            <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">
              ${isEdit ? `كود الصنف: <span class="mono font-bold" style="color:var(--primary);">${escapeHtml(item.ID)}</span>` : 'أدخل المواصفات والأسعار وموقع الرف وحد الأمان'}
            </div>
          </div>
          <button class="btn btn-ghost btn-xs" id="closeItemModal" aria-label="إغلاق">&times; إغلاق</button>
        </div>

        ${smartButtonsHtml}

        <!-- Section 1: Basic Product Identity -->
        <div class="card" style="padding:14px 16px;background:var(--paper3);border-color:var(--line-strong);margin-bottom:14px;">
          <h3 style="font-size:13.5px;margin-bottom:10px;">البيانات الأساسية والتصنيف</h3>
          <div class="grid3">
            <div class="field" style="grid-column: span 2;">
              <label>اسم الصنف والموديل *</label>
              <input id="mItemName" value="${escapeHtml(item.Name||'')}" placeholder="مثال: شاشة لابتوب 15.6 LED Slim 30 Pin FHD" autofocus>
            </div>
            <div class="field">
              <label>القسم الرئيسي *</label>
              <select id="mItemCategory">
                ${INVENTORY_CATEGORIES.map(c=>`<option ${c===item.Category?'selected':''}>${escapeHtml(c)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="grid3">
            <div class="field">
              <label>التصنيف الفرعي / النوع</label>
              <input id="mItemSubCat" value="${escapeHtml(item.SubCategory||'')}" list="subCatList" placeholder="اختر أو اكتب...">
              <datalist id="subCatList">
                ${(COMMON_SUBCATS[item.Category]||[]).map(sc=>`<option value="${escapeHtml(sc)}">`).join('')}
              </datalist>
            </div>
            <div class="field">
              <label>المخزن أو الفرع *</label>
              <select id="mItemWarehouse">
                ${whNames.map(w=>`<option value="${escapeHtml(w)}" ${(item.Warehouse||'المخزن الرئيسي')===w?'selected':''}>${escapeHtml(w)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>مكان التخزين والرف</label>
              <input id="mItemShelf" value="${escapeHtml(item.ShelfLocation||'')}" placeholder="مثال: رف A-2 / درج 4">
            </div>
          </div>

          <div class="grid2">
            <div class="field">
              <label>كود القطعة / SKU (اختياري)</label>
              <input id="mItemSKU" value="${escapeHtml(item.SKU||'')}" placeholder="مثال: NT156FHM-N61">
            </div>
            <div class="field">
              <label>الأجهزة والموديلات المتوافقة (Compatibility)</label>
              <input id="mItemCompat" value="${escapeHtml(item.CompatibleModels||'')}" placeholder="مثال: Dell G15 5515, HP 15-ec...">
            </div>
          </div>
        </div>

        <!-- Section 2: Barcode & Label -->
        <div class="card" style="padding:14px 16px;margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="font-size:13.5px;margin:0;">الباركود والملصقات</h3>
            <button class="btn btn-ghost btn-xs" id="genRandomBarcodeBtn" type="button">توليد باركود تلقائي</button>
          </div>
          <div class="grid2">
            <div class="field" style="margin-bottom:0;">
              <label>رقم الباركود (امسح بالليزر أو اكتب)</label>
              <input id="mItemBarcode" class="mono" value="${escapeHtml(item.Barcode||'')}" placeholder="6220000000000">
            </div>
            <div style="display:flex;align-items:flex-end;gap:8px;">
              <button class="btn btn-amber btn-sm" id="modalPrintStickerPreviewBtn" type="button" style="width:100%;">
                ${getSvgIcon('tag', 14)} طباعة ملصق باركود حراري
              </button>
            </div>
          </div>
        </div>

        <!-- Section 3: Smart Pricing & Profit Margin Calculator -->
        <div class="card" style="padding:14px 16px;margin-bottom:14px;background:var(--paper3);">
          <h3 style="font-size:13.5px;margin-bottom:10px;">التسعير وهوامش الربح</h3>
          <div class="grid3">
            <div class="field">
              <label>سعر التكلفة / الشراء (ج.م) *</label>
              <input id="mItemBuy" type="number" step="any" value="${item.PurchasePrice||''}" placeholder="0.00">
            </div>
            <div class="field">
              <label>سعر البيع قطاعي للجمهور (ج.م) *</label>
              <input id="mItemSell" type="number" step="any" value="${item.SellPrice||''}" placeholder="0.00" style="font-weight:800;color:var(--green);">
            </div>
            <div class="field">
              <label>سعر الجملة / للفنيين (ج.م)</label>
              <input id="mItemWholesale" type="number" step="any" value="${item.WholesalePrice||''}" placeholder="0.00">
            </div>
          </div>

          <!-- Real-Time Profit Calculation Box -->
          <div class="fin-box" id="profitCalcBox" style="margin-top:6px;">
            <div class="fin-cell">
              <div class="l">صافي الربح للقطعة</div>
              <div class="v mono" id="calcProfitAmt" style="color:var(--green-text);">0 ج.م</div>
            </div>
            <div class="fin-cell">
              <div class="l">نسبة هامش الربح (Margin %)</div>
              <div class="v mono" id="calcMarginPct">0%</div>
            </div>
            <div class="fin-cell">
              <div class="l">نسبة الزيادة (Markup %)</div>
              <div class="v mono" id="calcMarkupPct">0%</div>
            </div>
          </div>
        </div>

        <!-- Section 4: Stock Levels & Warranty -->
        <div class="card" style="padding:14px 16px;margin-bottom:14px;">
          <h3 style="font-size:13.5px;margin-bottom:10px;">المخزون وحد الأمان والضمان</h3>
          <div class="grid4">
            <div class="field">
              <label>الكمية الحالية *</label>
              <input id="mItemQty" type="number" step="any" value="${item.Quantity||0}" min="0">
            </div>
            <div class="field">
              <label>حد الأمان (تنبيه النواقص)</label>
              <input id="mItemMinStock" type="number" value="${item.MinStock||2}" min="0" title="عند وصول الكمية لهذا الحد يظهر تنبيه">
            </div>
            <div class="field">
              <label>وحدة القياس</label>
              <select id="mItemUnit">
                ${UNITS.map(u=>`<option ${u===item.Unit?'selected':''}>${u}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>فترة الضمان (بالأشهر)</label>
              <input id="mItemWarranty" type="number" value="${item.WarrantyMonths||0}" min="0" placeholder="0 = بدون">
            </div>
          </div>
        </div>

        <!-- Modal Actions -->
        <div class="actions-row" style="margin-top:16px;display:flex;justify-content:space-between;align-items:center;">
          <div style="display:flex;gap:6px;">
            <button class="btn btn-ghost" id="cancelItemModalBtn" type="button">إلغاء</button>
            ${isEdit ? `
              <button class="btn btn-purple btn-sm" id="modalOpenItemSerialsBtn" type="button">
                ${getSvgIcon('barcode', 14)} السيريالات (${(state.serials||[]).filter(s=>String(s.ItemID)===String(item.ID)).length})
              </button>
              <button class="btn btn-amber btn-sm" id="modalOpenItemBomBtn" type="button">
                ${getSvgIcon('package', 14)} مكونات BOM (${(state.bundleItems||[]).filter(b=>String(b.BundleItemID)===String(item.ID)).length})
              </button>
            ` : ''}
          </div>
          <div style="display:flex;gap:8px;">
            ${!isEdit ? `<button class="btn btn-green" id="saveAndNewItemBtn" type="button">${getSvgIcon('plus', 14)} حفظ وإضافة صنف آخر</button>` : ''}
            <button class="btn btn-primary" id="saveItemMasterBtn" type="button">${getSvgIcon('check', 14)} حفظ الصنف</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    // Close handlers
    overlay.querySelector('#closeItemModal').onclick = ()=>overlay.remove();
    overlay.querySelector('#cancelItemModalBtn').onclick = ()=>overlay.remove();

    const sbSerialsBtn = overlay.querySelector('#sbSerials');
    if(sbSerialsBtn){
      sbSerialsBtn.onclick = () => {
        overlay.remove();
        state.invHubTab = 'serials';
        state.serialsSearchQ = item.Name;
        refreshInventorySectionOrTab();
      };
    }
    const sbMovesBtn = overlay.querySelector('#sbMoves');
    if(sbMovesBtn){
      sbMovesBtn.onclick = () => {
        const transfers = (state.warehouseTransfers || []).filter(t => String(t.itemId) === String(item.ID));
        const stLines = (state.stocktakeLines || []).filter(l => String(l.ItemID || l.itemId) === String(item.ID));
        const totalM = transfers.length + stLines.length;
        showToast(totalM > 0 ? `سجل الحركات: ${transfers.length} تحويل مخزني، ${stLines.length} تسوية جرد` : 'لا توجد حركات تحويل أو جرد مسجلة لهذا الصنف بعد', 'info');
      };
    }

    const serBtn = overlay.querySelector('#modalOpenItemSerialsBtn');
    if(serBtn){
      serBtn.onclick = () => {
        overlay.remove();
        state.invHubTab = 'serials';
        state.serialsSearchQ = item.Name;
        refreshInventorySectionOrTab();
      };
    }
    const bomBtn = overlay.querySelector('#modalOpenItemBomBtn');
    if(bomBtn){
      bomBtn.onclick = () => {
        overlay.remove();
        openBundleComponentsModal(item);
      };
    }

    // Category change updates subcategory datalist
    overlay.querySelector('#mItemCategory').onchange = (e)=>{
      const cat = e.target.value;
      const dl = overlay.querySelector('#subCatList');
      dl.innerHTML = (COMMON_SUBCATS[cat]||[]).map(sc=>`<option value="${escapeHtml(sc)}">`).join('');
    };

    // Random barcode generator (valid EAN-13 with check digit, prefix 20)
    overlay.querySelector('#genRandomBarcodeBtn').onclick = ()=>{
      const rnd = _invGenerateEan13();
      overlay.querySelector('#mItemBarcode').value = rnd;
      showToast('تم توليد كود باركود EAN-13 فريد للصنف', 'info');
    };

    // Live Profit & Margin Calculation
    function updateProfitCalcs(){
      const buy = Number(overlay.querySelector('#mItemBuy').value)||0;
      const sell = Number(overlay.querySelector('#mItemSell').value)||0;
      const profit = sell - buy;
      const marginPct = sell > 0 ? Math.round((profit / sell) * 100) : 0;
      const markupPct = buy > 0 ? Math.round((profit / buy) * 100) : 0;

      const pAmtEl = overlay.querySelector('#calcProfitAmt');
      const pMargEl = overlay.querySelector('#calcMarginPct');
      const pMarkEl = overlay.querySelector('#calcMarkupPct');

      pAmtEl.textContent = `${profit.toLocaleString()} ج.م`;
      pAmtEl.style.color = profit >= 0 ? 'var(--green-text)' : 'var(--red)';
      pMargEl.textContent = `${marginPct}%`;
      pMarkEl.textContent = `${markupPct}%`;
    }

    overlay.querySelector('#mItemBuy').oninput = updateProfitCalcs;
    overlay.querySelector('#mItemSell').oninput = updateProfitCalcs;
    updateProfitCalcs();

    // Print sticker preview from inside modal
    overlay.querySelector('#modalPrintStickerPreviewBtn').onclick = ()=>{
      collectFormData();
      if(!item.Name){ showToast('يرجى كتابة اسم الصنف أولاً للمعاينة', 'error'); return; }
      openProductBarcodeSticker(item);
    };

    function collectFormData(){
      item.Name = overlay.querySelector('#mItemName').value.trim();
      item.Category = overlay.querySelector('#mItemCategory').value;
      item.SubCategory = overlay.querySelector('#mItemSubCat').value.trim();
      item.SKU = overlay.querySelector('#mItemSKU').value.trim();
      item.ShelfLocation = overlay.querySelector('#mItemShelf').value.trim();
      item.Warehouse = (overlay.querySelector('#mItemWarehouse') ? overlay.querySelector('#mItemWarehouse').value : null) || item.Warehouse || 'المخزن الرئيسي';
      item.CompatibleModels = overlay.querySelector('#mItemCompat').value.trim();
      item.Barcode = overlay.querySelector('#mItemBarcode').value.trim();
      item.PurchasePrice = Number(overlay.querySelector('#mItemBuy').value)||0;
      item.SellPrice = Number(overlay.querySelector('#mItemSell').value)||0;
      item.WholesalePrice = Number(overlay.querySelector('#mItemWholesale').value)||0;
      item.Quantity = Number(overlay.querySelector('#mItemQty').value)||0;
      item.MinStock = Number(overlay.querySelector('#mItemMinStock').value)||0;
      item.Unit = overlay.querySelector('#mItemUnit').value;
      item.WarrantyMonths = Number(overlay.querySelector('#mItemWarranty').value)||0;
    }

    async function handleSave(keepOpen){
      collectFormData();
      if(!item.Name){ showToast('اسم الصنف مطلوب', 'error'); return; }
      if(item.PurchasePrice < 0 || item.SellPrice < 0 || item.WholesalePrice < 0 || item.Quantity < 0){
        showToast('لا يمكن إدخال قيم سالبة للأسعار أو الكمية', 'error');
        return;
      }
      
      // Auto EAN-13 barcode if left empty
      if(!item.Barcode){
        item.Barcode = _invGenerateEan13();
      }

      // Barcode & SKU uniqueness check [Odoo 20]
      const dup = _invCheckDuplicateBarcodeSku(item.Barcode, item.SKU, item.ID);
      if(dup){
        const label = dup.field === 'Barcode' ? 'الباركود' : 'كود SKU';
        showToast(`تعذر الحفظ: ${label} مكرر ومرتبط بالفعل بالصنف "${dup.existing.Name}"`, 'error');
        return;
      }

      // Soft zero-cost guard to protect COGS accuracy
      if(Number(item.PurchasePrice || 0) <= 0 && Number(item.Quantity || 0) > 0){
        const proceedZero = await openConfirmModal({
          title: 'تنبيه: سعر التكلفة صفري (0)',
          message: `الصنف "${escapeHtml(item.Name)}" به كمية (${item.Quantity}) ولكن سعر الشراء / التكلفة = <b>0 ج.م</b>.<br>سيؤدي ذلك لتسجيل تكلفة البضاعة المباعة (COGS) بصفر وتضخيم الربح الظاهري.<br><br>هل تريد الحفظ مؤقتاً بدون تكلفة؟`,
          confirmText: 'حفظ بدون تكلفة',
          cancelText: 'العودة لإدخال التكلفة',
          confirmClass: 'btn-warning'
        });
        if(!proceedZero) return;
      }

      const saveBtn = overlay.querySelector('#saveItemMasterBtn');
      const saveNewBtn = overlay.querySelector('#saveAndNewItemBtn');
      const prevBtnHtml = saveBtn ? saveBtn.innerHTML : '';
      if(saveBtn){ saveBtn.disabled = true; saveBtn.textContent = 'جارٍ الحفظ...'; }
      if(saveNewBtn) saveNewBtn.disabled = true;

      try{
        const res = await saveInventoryItemRemote(item);
        if(res && res.ok === false && !_invIsQueued(res)){
          throw new Error(res.error || 'رفض الخادم حفظ الصنف');
        }
        if(_invIsQueued(res)){
          showToast(`حُفظ الصنف "${item.Name}" في طابور المزامنة (سيتم رفعه عند عودة الاتصال)`, 'warning');
        } else {
          showToast(`تم حفظ الصنف "${item.Name}" بنجاح`, 'success');
        }
        refreshInventorySectionOrTab();

        if(keepOpen){
          overlay.remove();
          openInventoryItemModal(null, false, item.Category);
        } else {
          overlay.remove();
        }
      }catch(e){
        showToast('تعذر حفظ الصنف: ' + (e && e.message ? e.message : e), 'error');
        if(saveBtn){ saveBtn.disabled = false; saveBtn.innerHTML = prevBtnHtml; }
        if(saveNewBtn) saveNewBtn.disabled = false;
      }
    }

    overlay.querySelector('#saveItemMasterBtn').onclick = ()=>handleSave(false);
    const saveAndNewBtn = overlay.querySelector('#saveAndNewItemBtn');
    if(saveAndNewBtn) saveAndNewBtn.onclick = ()=>handleSave(true);
  }

  renderModalHTML();
}

/* ---------------- Print Product Barcode Sticker (Multi-Size Responsive) ---------------- */
function openProductBarcodeSticker(item){
  if(!item) return;
  openStickerPrintModal({ type: 'product', data: item });
}

/* ---------------- Bulk Inventory Import Modal (استيراد جماعي من Excel/CSV) ---------------- */
function openInventoryImportModal(){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:650px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:16px;">
        <h3 style="margin:0;font-size:16px;">استيراد أصناف جماعي من ملف Excel / CSV</h3>
        <button class="btn btn-ghost btn-xs" id="closeImportModal" style="font-size:18px;line-height:1;" aria-label="إغلاق">&times;</button>
      </div>

      <div style="background:var(--paper3);border:1px solid var(--line);border-radius:var(--radius-sm);padding:14px;margin-bottom:16px;font-size:12.5px;line-height:1.7;">
        <b>تعليمات الاستيراد:</b>
        <ol style="margin-right:18px;margin-top:4px;">
          <li>يمكنك تنزيل النموذج الجاهز وتعبئته ببيانات أصنافك.</li>
          <li>الأعمدة المطلوبة: <b>الاسم، القسم، الباركود، الكمية، سعر الشراء، سعر البيع، مكان الرف</b>.</li>
          <li>يدعم الملفات بصيغة CSV المتوافقة مع معيار RFC-4180 أو Excel (.csv).</li>
        </ol>
        <button class="btn btn-ghost btn-xs" id="downloadImportTemplateBtn" style="margin-top:6px;">${getSvgIcon('download', 14)} تنزيل نموذج الاستيراد الفارغ (Template)</button>
      </div>

      <div class="field">
        <label>اختر ملف CSV / Excel من جهازك</label>
        <input type="file" id="csvFileInput" accept=".csv,text/csv" style="padding:7px;">
      </div>

      <div id="importPreviewMount" style="margin-top:12px;"></div>

      <div class="actions-row" style="margin-top:16px;">
        <button class="btn btn-ghost" id="cancelImportBtn">إلغاء</button>
        <button class="btn btn-primary" id="processImportBtn" disabled>${getSvgIcon('upload', 14)} استيراد الأصناف إلى المخزن</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  overlay.querySelector('#closeImportModal').onclick = ()=>overlay.remove();
  overlay.querySelector('#cancelImportBtn').onclick = ()=>overlay.remove();

  // Template download
  overlay.querySelector('#downloadImportTemplateBtn').onclick = ()=>{
    const headers = ['اسم الصنف','القسم','الباركود','الكمية','سعر الشراء','سعر البيع','سعر الجملة','مكان الرف','الموديلات المتوافقة'];
    const sampleRows = [
      ['شاشة لابتوب 15.6 LED FHD','صيانة','20260001',10,1200,1650,1450,'رف A-1','Dell G15, HP 15'],
      ['كاميرا مراقبة Hikvision 5MP','كاميرات','20260002',5,450,650,550,'رف C-3','-'],
      ['ماوس لاسلكي Logitech M170','إكسسوار','20260003',20,110,180,140,'رف E-2','-']
    ];
    downloadCSV('Inventory_Import_Template.csv', headers, sampleRows);
  };

  let parsedItems = [];
  const fileInput = overlay.querySelector('#csvFileInput');
  fileInput.onchange = (e)=>{
    const file = e.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = (evt)=>{
      const text = evt.target.result;
      const rows = typeof parseCSV === 'function' ? parseCSV(text) : _invParseCsvRfc4180(text);
      if(rows.length <= 1){ showToast('الملف فارغ أو لا يحتوي على بيانات كافية', 'error'); return; }

      parsedItems = [];
      const existingBarcodes = new Set((state.inventory || []).map(x => String(x.Barcode || '').trim().toLowerCase()).filter(Boolean));
      const existingSkus = new Set((state.inventory || []).map(x => String(x.SKU || '').trim().toLowerCase()).filter(Boolean));
      const batchBarcodes = new Set();
      const batchSkus = new Set();
      let duplicateBarcodeCount = 0;
      let duplicateSkuCount = 0;

      for(let i=1; i<rows.length; i++){
        const cols = (rows[i] || []).map(c => String(c || '').trim());
        const name = cols[0];
        if(!name) continue;

        let barcode = cols[2] || '';
        if(barcode){
          const bcLower = barcode.toLowerCase();
          if(existingBarcodes.has(bcLower) || batchBarcodes.has(bcLower)){
            duplicateBarcodeCount++;
            barcode = barcode + '-' + i;
          }
          batchBarcodes.add(barcode.toLowerCase());
        } else {
          barcode = _invGenerateEan13();
          while(existingBarcodes.has(barcode.toLowerCase()) || batchBarcodes.has(barcode.toLowerCase())){
            barcode = _invGenerateEan13();
          }
          batchBarcodes.add(barcode.toLowerCase());
        }

        let sku = cols[9] || '';
        if(sku){
          const skuLow = sku.toLowerCase();
          if(existingSkus.has(skuLow) || batchSkus.has(skuLow)){
            duplicateSkuCount++;
            sku = sku + '-' + i;
          }
          batchSkus.add(sku.toLowerCase());
        }

        parsedItems.push({
          ID: 'inv_' + Date.now() + '_' + i + '_' + Math.floor(Math.random()*100),
          Name: name,
          Category: cols[1] || 'صيانة',
          Barcode: barcode,
          SKU: sku,
          Quantity: Math.max(0, Number(cols[3]) || 0),
          PurchasePrice: Math.max(0, Number(cols[4]) || 0),
          SellPrice: Math.max(0, Number(cols[5]) || 0),
          WholesalePrice: Math.max(0, Number(cols[6]) || 0),
          ShelfLocation: cols[7] || '',
          CompatibleModels: cols[8] || '',
          Warehouse: (state.selectedWarehouseFilter && state.selectedWarehouseFilter !== 'all') ? state.selectedWarehouseFilter : 'المخزن الرئيسي',
          MinStock: 2,
          Unit: 'قطعة'
        });
      }

      const previewMount = overlay.querySelector('#importPreviewMount');
      let previewHtml = `
        <div style="background:var(--green-bg);color:var(--green-text);padding:8px 12px;border-radius:var(--radius-sm);font-size:12px;font-weight:700;margin-bottom:8px;">
          <span style="display:inline-flex;align-items:center;gap:4px;color:var(--green);">${getSvgIcon('check', 14)} تم قراءة <b>${parsedItems.length}</b> صنف بنجاح وجاهز للاستيراد.</span>
        </div>
      `;
      if(duplicateBarcodeCount > 0 || duplicateSkuCount > 0){
        previewHtml += `
          <div style="background:rgba(245,158,11,0.12);color:#b45309;padding:8px 12px;border-radius:var(--radius-sm);font-size:12px;font-weight:700;margin-bottom:8px;">
            <span style="display:inline-flex;align-items:center;gap:4px;">${getSvgIcon('alert', 14)} تنبيه: تم رصد <b>${duplicateBarcodeCount}</b> باركود مكرر و<b>${duplicateSkuCount}</b> كود SKU مكرر وتم تعديلها لتفادي التعارض.</span>
          </div>
        `;
      }
      previewMount.innerHTML = previewHtml;
      overlay.querySelector('#processImportBtn').disabled = parsedItems.length === 0;
    };
    reader.readAsText(file);
  };

  overlay.querySelector('#processImportBtn').onclick = async ()=>{
    const btn = overlay.querySelector('#processImportBtn');
    const cancelBtn = overlay.querySelector('#cancelImportBtn');
    btn.disabled = true; btn.textContent = 'جارٍ الاستيراد...';
    if(cancelBtn) cancelBtn.disabled = true;

    let succeeded = 0;
    let queued = 0;
    const failed = [];

    for(const it of parsedItems){
      try{
        const res = await saveInventoryItemRemote(it);
        if(res && res.ok === false && !_invIsQueued(res)){
          failed.push(`${it.Name}: ${res.error || 'خطأ غير معروف'}`);
        } else if(_invIsQueued(res)){
          queued++;
        } else {
          succeeded++;
        }
      }catch(e){
        failed.push(`${it.Name}: ${(e && e.message) || e}`);
      }
    }

    refreshInventorySectionOrTab();
    if(failed.length > 0){
      showToast(`اكتمل الاستيراد جزئياً — نجح: ${succeeded} | بالانتظار: ${queued} | فشل: ${failed.length}`, 'error', 6000);
      const previewMount = overlay.querySelector('#importPreviewMount');
      if(previewMount){
        previewMount.innerHTML += `<div style="background:#fee2e2;color:#991b1b;padding:8px 12px;border-radius:var(--radius-sm);font-size:11.5px;margin-top:6px;max-height:110px;overflow-y:auto;"><b>الأصناف الفاشلة (${failed.length}):</b><br>${failed.slice(0,15).map(x=>escapeHtml(x)).join('<br>')}</div>`;
      }
      btn.disabled = false;
      btn.textContent = 'إعادة المحاولة';
      if(cancelBtn) cancelBtn.disabled = false;
      return;
    }

    if(queued > 0){
      showToast(`تم حفظ ${succeeded} صنف ووضع ${queued} صنف في طابور المزامنة`, 'warning');
    } else {
      showToast(`تم استيراد ${succeeded} صنف بنجاح إلى المخزن`, 'success');
    }
    overlay.remove();
  };
}

/* ---------------- Multi-Warehouse Manager Modal (إدارة المخازن والفروع المتعددة) ---------------- */
function openWarehouseManagerModal(){
  const existing = document.getElementById('warehouseManagerModal');
  if(existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'warehouseManagerModal';

  function renderModal(){
    const rawWhs = state.warehouses || ['المخزن الرئيسي', 'مخزن المعرض / المحل', 'مخزن قطع الغيار'];
    const whList = rawWhs.map(w => typeof w === 'string' ? { name: w } : w);

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:680px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:12px;margin-bottom:16px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:36px;height:36px;border-radius:var(--radius-sm);background:var(--primary-light);display:flex;align-items:center;justify-content:center;color:var(--primary);border:1px solid var(--line);">
              ${getSvgIcon('store', 18)}
            </div>
            <div>
              <h3 style="margin:0;font-size:17px;font-weight:900;">إدارة المخازن والفروع المتعددة</h3>
              <div style="font-size:12px;color:var(--ink-secondary);">إضافة وحذف وتخصيص المخازن ونقاط التخزين للشركة</div>
            </div>
          </div>
          <button class="btn btn-ghost btn-xs" id="closeWhModal">&times; إغلاق</button>
        </div>

        <!-- Add New Warehouse Input -->
        <div class="card" style="padding:14px;background:var(--paper3);border:1px solid var(--line-strong);margin-bottom:16px;">
          <div style="font-weight:800;font-size:13px;margin-bottom:8px;color:var(--ink);">إنشاء مخزن أو نقطة توزيع جديدة</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" id="newWhNameInput" placeholder="اسم المخزن أو الفرع (مثال: مخزن فرع المعادي، مخزن الصيانة)..." style="flex:1;min-width:200px;">
            <button class="btn btn-primary" id="addNewWhBtn">${getSvgIcon('plus', 14)} إضافة المخزن</button>
          </div>
        </div>

        <!-- Existing Warehouses List -->
        <div style="font-weight:800;font-size:13.5px;margin-bottom:10px;color:var(--ink);">قائمة المخازن المسجلة حالياً (${whList.length}):</div>
        <div style="display:flex;flex-direction:column;gap:10px;max-height:360px;overflow-y:auto;padding-left:4px;">
          ${whList.map((w, idx) => {
            const wName = w.name;
            const itemsInWh = (state.inventory || []).filter(it => (it.Warehouse || 'المخزن الرئيسي') === wName);
            const totalUnits = itemsInWh.reduce((s, it) => s + Number(it.Quantity || 0), 0);
            const isMain = wName === 'المخزن الرئيسي' || idx === 0;

            return `
              <div style="display:flex;justify-content:space-between;align-items:center;background:var(--paper);border:1px solid var(--line);border-radius:var(--radius-sm);padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,0.03);">
                <div style="display:flex;align-items:center;gap:12px;">
                  <div style="width:32px;height:32px;border-radius:var(--radius-sm);background:var(--paper3);color:var(--primary);display:flex;align-items:center;justify-content:center;border:1px solid var(--line);">
                    ${getSvgIcon('store', 16)}
                  </div>
                  <div>
                    <div style="font-weight:800;font-size:13.5px;color:var(--ink);display:flex;align-items:center;gap:6px;">
                      ${escapeHtml(wName)}
                      ${isMain ? `<span class="status-badge st-check" style="font-size:10px;">الأساسي</span>` : ''}
                    </div>
                    <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">
                      <span>الأصناف المسجلة: <b class="mono" style="color:var(--ink);">${itemsInWh.length}</b> صنف</span> • 
                      <span>إجمالي القطع: <b class="mono" style="color:var(--ink);">${totalUnits}</b> قطعة</span>
                    </div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <button class="btn btn-xs btn-ghost" data-filterwh="${escapeHtml(wName)}" title="عرض أصناف هذا المخزن">${getSvgIcon('eye', 12)} استعراض</button>
                  ${!isMain ? `
                    <button class="btn btn-xs btn-red" data-delwh="${escapeHtml(wName)}" title="حذف المخزن">${getSvgIcon('trash', 12)} حذف</button>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="actions-row" style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px;">
          <button class="btn btn-ghost" id="closeWhModal2">إغلاق</button>
        </div>
      </div>
    `;

    // Handlers
    overlay.querySelector('#closeWhModal').onclick = ()=>overlay.remove();
    overlay.querySelector('#closeWhModal2').onclick = ()=>overlay.remove();

    overlay.querySelector('#addNewWhBtn').onclick = async ()=>{
      const val = (overlay.querySelector('#newWhNameInput').value || '').trim();
      if(!val){ showToast('يرجى إدخال اسم المخزن أولاً', 'error'); return; }
      const current = (state.warehouses || ['المخزن الرئيسي']).map(w => typeof w === 'string' ? w : w.name);
      if(current.includes(val)){ showToast('اسم المخزن موجود بالفعل', 'error'); return; }
      const prevWhs = current.slice();
      current.push(val);
      state.warehouses = current;
      setCache('warehouses', state.warehouses);
      let queued = false;
      try {
        if(typeof saveSettingRemote === 'function'){
          const res = await saveSettingRemote('warehouses', JSON.stringify(state.warehouses));
          if(_invIsQueued(res)) queued = true;
          else if(res && res.ok === false) throw new Error(res.error || 'تعذر مزامنة المخازن');
        }
      } catch(e){
        state.warehouses = prevWhs;
        setCache('warehouses', state.warehouses);
        showToast('تعذر حفظ المخزن: ' + ((e && e.message) || e), 'error');
        return;
      }
      recordAuditLog('إنشاء مخزن جديد', 'المخزن', `تم إنشاء مخزن جديد باسم: (${val})`, val);
      showToast(queued ? `حُفظ المخزن "${val}" في طابور المزامنة` : `تم إضافة المخزن "${val}" بنجاح`, queued ? 'warning' : 'success');
      renderModal();
      refreshInventorySectionOrTab();
    };

    overlay.querySelectorAll('[data-filterwh]').forEach(btn => {
      btn.onclick = ()=>{
        state.selectedWarehouseFilter = btn.dataset.filterwh;
        overlay.remove();
        if(state.currentSection !== 'inventory'){ state.currentSection = 'inventory'; render(); }
        else refreshInventorySectionOrTab();
      };
    });

    overlay.querySelectorAll('[data-delwh]').forEach(btn => {
      btn.onclick = async ()=>{
        const targetWh = btn.dataset.delwh;
        const current = (state.warehouses || ['المخزن الرئيسي']).map(w => typeof w === 'string' ? w : w.name);
        const hasItems = (state.inventory || []).some(it => (it.Warehouse || 'المخزن الرئيسي') === targetWh);
        if(hasItems){
          const ok = await openConfirmModal({
            title: 'حذف مخزن ونقل أصنافه',
            message: `تنبيه: يوجد أصناف مسجلة في "${escapeHtml(targetWh)}".<br><br>هل تريد بالتأكيد حذف المخزن ونقل أصنافه تلقائياً إلى "المخزن الرئيسي"؟`,
            confirmText: 'نقل وحذف',
            cancelText: 'إلغاء',
            confirmClass: 'btn-danger'
          });
          if(!ok) return;
          const movedItems = [];
          (state.inventory || []).forEach(it => {
            if((it.Warehouse || 'المخزن الرئيسي') === targetWh){
              it.Warehouse = 'المخزن الرئيسي';
              movedItems.push(it);
            }
          });
          setCache('inventory', state.inventory);
          let moveFailed = 0;
          let moveQueued = 0;
          for(const mv of movedItems){
            try {
              const r = await saveInventoryItemRemote(mv);
              if(r && r.ok === false && !_invIsQueued(r)) moveFailed++;
              else if(_invIsQueued(r)) moveQueued++;
            } catch(e){ moveFailed++; }
          }
          if(moveFailed > 0){
            showToast(`تم نقل الأصناف محلياً ولكن تعذر مزامنة ${moveFailed} صنف مع الخادم`, 'error');
          } else if(moveQueued > 0){
            showToast(`تم وضع تحديث ${moveQueued} صنف في طابور المزامنة`, 'warning');
          }
        } else {
          const ok = await openConfirmModal({
            title: 'حذف مخزن',
            message: `هل أنت متأكد من حذف المخزن "${escapeHtml(targetWh)}"؟`,
            confirmText: 'حذف المخزن',
            cancelText: 'إلغاء',
            confirmClass: 'btn-danger'
          });
          if(!ok) return;
        }
        state.warehouses = current.filter(w => w !== targetWh);
        setCache('warehouses', state.warehouses);
        let whQueued = false;
        try {
          if(typeof saveSettingRemote === 'function'){
            const wr = await saveSettingRemote('warehouses', JSON.stringify(state.warehouses));
            if(_invIsQueued(wr)) whQueued = true;
          }
        } catch(e){
          showToast('تم حذف المخزن محلياً ولكن تعذر مزامنة قائمة المخازن: ' + ((e && e.message) || e), 'warning');
        }
        recordAuditLog('حذف مخزن', 'المخزن', `تم حذف المخزن (${targetWh})`, targetWh);
        showToast(whQueued ? `حُذف المخزن "${targetWh}" (قائمة المخازن بطابور المزامنة)` : `تم حذف المخزن "${targetWh}" بنجاح`, whQueued ? 'warning' : 'info');
        renderModal();
        refreshInventorySectionOrTab();
      };
    });
  }

  renderModal();
  document.body.appendChild(overlay);
}

/* ---------------- Multi-Warehouse Transfer Modal (تحويل أرصدة بين المخازن والفروع) ---------------- */
function openWarehouseTransferModal(preselectedItem=null){
  const existing = document.getElementById('warehouseTransferModal');
  if(existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'warehouseTransferModal';

  const whs = (state.warehouses || ['المخزن الرئيسي', 'مخزن المعرض / المحل', 'مخزن قطع الغيار']).map(w => typeof w === 'string' ? w : w.name);
  if(whs.length < 2){
    showToast('يجب إنشاء مخزنين على الأقل لتنفيذ عمليات التحويل المخزني', 'error');
    openWarehouseManagerModal();
    return;
  }

  let selItem = preselectedItem || (state.inventory && state.inventory[0]) || null;
  let fromWh = selItem ? (selItem.Warehouse || 'المخزن الرئيسي') : whs[0];
  let toWh = whs.find(w => w !== fromWh) || whs[1];

  function renderModal(){
    const availQty = selItem ? Number(selItem.Quantity || 0) : 0;

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:640px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:12px;margin-bottom:16px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:36px;height:36px;border-radius:var(--radius-sm);background:var(--primary-light);display:flex;align-items:center;justify-content:center;color:var(--primary);border:1px solid var(--line);">
              ${getSvgIcon('refresh', 18)}
            </div>
            <div>
              <h3 style="margin:0;font-size:17px;font-weight:900;">تحويل أرصدة بين المخازن والفروع</h3>
              <div style="font-size:12px;color:var(--ink-secondary);">نقل كميات الأصناف وتحديث الأرصدة وسجل الحركات آلياً</div>
            </div>
          </div>
          <button class="btn btn-ghost btn-xs" id="closeWhTransModal" aria-label="إغلاق">&times; إغلاق</button>
        </div>

        <!-- Step 1: Select Item -->
        <div class="field" style="margin-bottom:14px;">
          <label>الصنف المراد تحويله *</label>
          <select id="transItemSelect" style="font-weight:700;font-size:13.5px;">
            ${(state.inventory || []).map(it => `
              <option value="${escapeHtml(it.ID)}" ${selItem && selItem.ID===it.ID ? 'selected' : ''}>
                ${escapeHtml(it.Name)} (${escapeHtml(it.Warehouse || 'المخزن الرئيسي')}) - الرصيد: ${it.Quantity} ${escapeHtml(it.Unit||'قطعة')}
              </option>
            `).join('')}
          </select>
        </div>

        ${selItem ? `
          <div style="background:var(--paper3);border:1px solid var(--line);border-radius:10px;padding:12px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-weight:800;font-size:13px;color:var(--ink);">${escapeHtml(selItem.Name)}</div>
              <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">
                ${selItem.Barcode ? `باركود: <span class="mono">${escapeHtml(selItem.Barcode)}</span> • ` : ''}
                القسم: ${escapeHtml(selItem.Category||'صيانة')}
              </div>
            </div>
            <div style="text-align:left;">
              <div style="font-size:11px;color:var(--ink-secondary);">الرصيد المتاح بالمخزن المصدر</div>
              <div class="mono font-bold" style="font-size:16px;color:${availQty>0?'var(--green-text)':'var(--red)'};">${availQty} <span style="font-size:11px;">${escapeHtml(selItem.Unit||'قطعة')}</span></div>
            </div>
          </div>
        ` : ''}

        <!-- Step 2: From Warehouse & To Warehouse -->
        <div class="grid2" style="margin-bottom:14px;">
          <div class="field">
            <label>من المخزن (المصدر) *</label>
            <select id="transFromWh">
              ${whs.map(w => `<option value="${escapeHtml(w)}" ${fromWh===w ? 'selected' : ''}>${escapeHtml(w)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>إلى المخزن (الوجهة) *</label>
            <select id="transToWh">
              ${whs.map(w => `<option value="${escapeHtml(w)}" ${toWh===w ? 'selected' : ''} ${fromWh===w ? 'disabled' : ''}>${escapeHtml(w)}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Step 3: Quantity & Notes -->
        <div class="grid2" style="margin-bottom:14px;">
          <div class="field">
            <label>الكمية المراد تحويلها *</label>
            <input type="number" id="transQty" value="1" min="0.01" step="any" max="${availQty}" style="font-weight:900;font-size:15px;color:var(--primary);">
          </div>
          <div class="field">
            <label>السبب / بيان التحويل (اختياري)</label>
            <input type="text" id="transNotes" placeholder="مثال: تموين فرع، صرف لمركز الصيانة...">
          </div>
        </div>

        <div class="actions-row" style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px;">
          <button class="btn btn-ghost" id="cancelWhTransBtn">إلغاء</button>
          <button class="btn btn-primary" id="confirmWhTransBtn" ${availQty<=0?'disabled':''}>${getSvgIcon('check', 14)} تنفيذ التحويل المخزني</button>
        </div>
      </div>
    `;

    // Handlers
    overlay.querySelector('#closeWhTransModal').onclick = ()=>overlay.remove();
    overlay.querySelector('#cancelWhTransBtn').onclick = ()=>overlay.remove();

    const itemSel = overlay.querySelector('#transItemSelect');
    if(itemSel){
      itemSel.onchange = (e)=>{
        selItem = (state.inventory || []).find(x => x.ID === e.target.value);
        if(selItem) fromWh = selItem.Warehouse || 'المخزن الرئيسي';
        if(toWh === fromWh) toWh = whs.find(w => w !== fromWh) || whs[0];
        renderModal();
      };
    }

    const fromSel = overlay.querySelector('#transFromWh');
    if(fromSel){
      fromSel.onchange = (e)=>{
        fromWh = e.target.value;
        if(toWh === fromWh) toWh = whs.find(w => w !== fromWh) || whs[0];
        renderModal();
      };
    }

    const toSel = overlay.querySelector('#transToWh');
    if(toSel){
      toSel.onchange = (e)=>{
        toWh = e.target.value;
      };
    }

    const confirmBtn = overlay.querySelector('#confirmWhTransBtn');
    if(confirmBtn){
      confirmBtn.onclick = async ()=>{
        if(!selItem){ showToast('يرجى اختيار الصنف أولاً', 'error'); return; }
        if(fromWh === toWh){ showToast('لا يمكن التحويل لنفس المخزن', 'error'); return; }
        
        const qty = Number(overlay.querySelector('#transQty').value) || 0;
        if(qty <= 0){ showToast('يرجى تحديد كمية صحيحة أكبر من صفر', 'error'); return; }
        if(qty > availQty){ showToast(`الكمية المطلوبة (${qty}) تتجاوز الرصيد المتاح (${availQty})`, 'error'); return; }

        const notes = (overlay.querySelector('#transNotes').value || '').trim();
        const prevBtnHtml = confirmBtn.innerHTML;
        confirmBtn.disabled = true; confirmBtn.textContent = 'جارٍ التنفيذ...';

        // Server-first atomic warehouse transfer with rollback on failure
        const clientRef = 'wht_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        let res = null;
        try {
          res = await apiPost('transferWarehouseStock', {
            clientRef,
            sourceId: selItem.ID,
            fromWarehouse: fromWh,
            toWarehouse: toWh,
            qty: qty,
            notes: notes,
            user: state.user ? state.user.name : ''
          });
          if(res && res.ok === false && !_invIsQueued(res)){
            throw new Error(res.error || 'فشل تنفيذ التحويل المخزني على الخادم');
          }
        } catch(e) {
          showToast('تعذر تنفيذ التحويل المخزني: ' + ((e && e.message) || e), 'error');
          confirmBtn.disabled = false;
          confirmBtn.innerHTML = prevBtnHtml;
          return;
        }

        // Apply local state only after server accepted or queued cleanly
        selItem.Quantity = Math.max(0, _invRound2(Number(selItem.Quantity || 0) - qty));
        selItem.Warehouse = fromWh;

        // Match destination warehouse item by Barcode, SKU, or Name
        let destItem = (state.inventory || []).find(x =>
          (x.Warehouse || 'المخزن الرئيسي') === toWh &&
          (
            (selItem.Barcode && String(x.Barcode || '').trim() === String(selItem.Barcode).trim()) ||
            (selItem.SKU && String(x.SKU || '').trim() === String(selItem.SKU).trim()) ||
            (String(x.Name || '').trim() === String(selItem.Name || '').trim())
          )
        );

        if(destItem){
          destItem.Quantity = _invRound2(Number(destItem.Quantity || 0) + qty);
        } else {
          destItem = {
            ...selItem,
            ID: (res && res.destId) ? res.destId : ('inv_' + Date.now() + '_' + Math.floor(Math.random()*1000)),
            Warehouse: toWh,
            Quantity: qty
          };
          state.inventory.push(destItem);
        }
        if(res && res.destId && destItem.ID !== res.destId){
          destItem.ID = res.destId;
        }

        const transferRecord = {
          id: clientRef,
          date: new Date().toISOString(),
          itemId: selItem.ID,
          destItemId: destItem.ID,
          itemName: selItem.Name,
          barcode: selItem.Barcode || '',
          unitCost: Number(selItem.PurchasePrice || 0),
          fromWarehouse: fromWh,
          toWarehouse: toWh,
          qty: qty,
          user: state.user ? state.user.name : 'مدير',
          notes: notes
        };

        if(!state.warehouseTransfers) state.warehouseTransfers = [];
        state.warehouseTransfers.unshift(transferRecord);
        setCache('warehouse_transfers', state.warehouseTransfers);
        setCache('inventory', state.inventory);

        recordAuditLog('تحويل مخزني', 'المخزن', `تم تحويل ${qty} من (${selItem.Name}) من [${fromWh}] إلى [${toWh}] - السبب: ${notes||'تحويل بضاعة'}`, transferRecord.id);

        if(_invIsQueued(res)){
          showToast(`تم وضع تحويل ${qty} من "${selItem.Name}" إلى ${toWh} في طابور المزامنة`, 'warning');
        } else {
          showToast(`تم تحويل ${qty} من "${selItem.Name}" إلى ${toWh} بنجاح`, 'success');
        }
        playNotificationChime();
        overlay.remove();
        refreshInventorySectionOrTab();
      };
    }
  }

  renderModal();
  document.body.appendChild(overlay);
}

/* ============================================================
   Serials & Warranty Tracking Views (U12)
   ============================================================ */
function renderSerialsView(main){
  if(!state.serialsSearchQ) state.serialsSearchQ = '';
  if(!state.serialsStatusFilter) state.serialsStatusFilter = 'all';

  const rawList = state.serials || [];
  const totalCount = rawList.length;
  const inStockCount = rawList.filter(s => _invNormalizeSerialStatus(s.Status) === 'In Stock').length;
  const soldCount = rawList.filter(s => _invNormalizeSerialStatus(s.Status) === 'Sold').length;
  const installedCount = rawList.filter(s => _invNormalizeSerialStatus(s.Status) === 'Installed').length;
  const returnedCount = rawList.filter(s => _invNormalizeSerialStatus(s.Status) === 'Returned').length;
  const rmaCount = rawList.filter(s => _invNormalizeSerialStatus(s.Status) === 'RMA').length;
  const activeWarrantyCount = rawList.filter(s => typeof isSerialUnderWarranty === 'function' && isSerialUnderWarranty(s)).length;

  const q = (state.serialsSearchQ || '').trim().toLowerCase();
  let list = rawList.filter(s => {
    const normSt = _invNormalizeSerialStatus(s.Status);
    if(state.serialsStatusFilter === 'In Stock') return normSt === 'In Stock';
    if(state.serialsStatusFilter === 'Sold') return normSt === 'Sold';
    if(state.serialsStatusFilter === 'Installed') return normSt === 'Installed';
    if(state.serialsStatusFilter === 'Returned') return normSt === 'Returned';
    if(state.serialsStatusFilter === 'RMA') return normSt === 'RMA';
    if(state.serialsStatusFilter === 'active_warranty') return typeof isSerialUnderWarranty === 'function' && isSerialUnderWarranty(s);
    if(state.serialsStatusFilter === 'expired_warranty') return typeof isSerialUnderWarranty === 'function' && !isSerialUnderWarranty(s);
    return true;
  });

  if(q){
    list = list.filter(s => 
      String(s.Serial||'').toLowerCase().includes(q) ||
      String(s.ItemName||'').toLowerCase().includes(q) ||
      String(s.SoldRef||'').toLowerCase().includes(q) ||
      String(s.Notes||'').toLowerCase().includes(q)
    );
  }

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">${getSvgIcon('barcode', 20)} تتبع الأرقام التسلسلية والضمان (Serials & Warranty)</h2>
        <div class="subtitle">إدارة وتتبع السيريالات، تاريخ انتهاء الضمان، وربط الأجهزة المباعة والمركبة بالمشاريع</div>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-ghost btn-sm" id="refreshSerialsBtn">${getSvgIcon('refresh', 14)} تحديث</button>
        <button class="btn btn-primary btn-sm" id="addNewSerialBtn">${getSvgIcon('plus', 14)} إضافة سيريال جديد</button>
      </div>
    </div>

    <!-- KPIs Row -->
    <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;margin-bottom:14px;">
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">إجمالي السيريالات المسجلة</div>
        <div style="font-size:22px;font-weight:900;color:var(--ink);">${totalCount.toLocaleString()}</div>
      </div>
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">متوفر بالمخزن (In Stock)</div>
        <div style="font-size:22px;font-weight:900;color:var(--blue);">${inStockCount.toLocaleString()}</div>
      </div>
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">مباع للعملاء (Sold)</div>
        <div style="font-size:22px;font-weight:900;color:var(--green);">${soldCount.toLocaleString()}</div>
      </div>
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">مركب بمشاريع كاميرات</div>
        <div style="font-size:22px;font-weight:900;color:var(--purple);">${installedCount.toLocaleString()}</div>
      </div>
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">ضمان ساري ونشط</div>
        <div style="font-size:22px;font-weight:900;color:var(--emerald, #059669);">${activeWarrantyCount.toLocaleString()}</div>
      </div>
    </div>

    <!-- Filter & Search Controls -->
    <div class="card" style="padding:12px 16px;margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span style="font-size:12px;font-weight:700;color:var(--ink-secondary);">الحالة:</span>
          ${[
            { id: 'all', label: 'الكل' },
            { id: 'In Stock', label: 'في المخزن' },
            { id: 'Sold', label: 'مباع' },
            { id: 'Installed', label: 'مركب بمشروع' },
            { id: 'Returned', label: `مرتجع (${returnedCount})` },
            { id: 'RMA', label: `ضمان/RMA (${rmaCount})` },
            { id: 'active_warranty', label: 'ضمان ساري 🛡️' },
            { id: 'expired_warranty', label: 'منتهي الضمان' }
          ].map(f => `
            <button class="btn btn-xs ${state.serialsStatusFilter===f.id?'btn-primary':'btn-ghost'}" data-serialfilter="${f.id}" style="font-size:11.5px;padding:3px 10px;">${f.label}</button>
          `).join('')}
        </div>
        <div style="display:flex;gap:8px;min-width:260px;">
          <input type="text" id="serialsSearchInp" value="${escapeHtml(state.serialsSearchQ)}" placeholder="بحث برقم السيريال، الصنف، مرجع البيع..." style="font-size:12.5px;padding:6px 12px;border:1px solid var(--line);border-radius:4px;flex:1;">
        </div>
      </div>
    </div>

    <!-- Serials Table -->
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 style="margin:0;font-size:14px;font-weight:800;">سجل السيريالات والضمان (${list.length})</h3>
      </div>
      ${list.length === 0 ? '<div class="empty">لا توجد أرقام تسلسلية مطابقة لشروط البحث.</div>' : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:160px;">الرقم التسلسلي (SN)</th>
                <th style="min-width:200px;">الصنف المرتبط</th>
                <th style="width:110px;text-align:center;">الحالة</th>
                <th style="width:140px;text-align:center;">فترة الضمان</th>
                <th style="width:130px;">تاريخ البيع / التركيب</th>
                <th style="width:140px;">مرجع العملية</th>
                <th style="width:110px;text-align:center;">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(s => {
                const isUnderWar = typeof isSerialUnderWarranty === 'function' ? isSerialUnderWarranty(s) : false;
                const normSt = _invNormalizeSerialStatus(s.Status);
                const statusBadge = normSt === 'Sold' 
                  ? '<span class="badge" style="background:#ecfdf5;color:#047857;font-weight:700;">مباع</span>'
                  : (normSt === 'Installed'
                    ? '<span class="badge" style="background:#f3e8ff;color:#7e22ce;font-weight:700;">مركب</span>'
                    : (normSt === 'Returned'
                      ? '<span class="badge" style="background:#fef3c7;color:#92400e;font-weight:700;">مرتجع</span>'
                      : (normSt === 'RMA'
                        ? '<span class="badge" style="background:#fee2e2;color:#991b1b;font-weight:700;">تحت الضمان / RMA</span>'
                        : '<span class="badge" style="background:#eff6ff;color:#1d4ed8;font-weight:700;">في المخزن</span>')));
                
                return `
                  <tr>
                    <td>
                      <div style="display:flex;align-items:center;gap:6px;">
                        <span class="mono font-bold" style="font-size:13px;letter-spacing:0.5px;color:var(--primary);">${escapeHtml(s.Serial||'')}</span>
                      </div>
                    </td>
                    <td>
                      <b style="font-size:13px;">${escapeHtml(s.ItemName||'')}</b>
                      ${s.Notes ? `<div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">${escapeHtml(s.Notes)}</div>` : ''}
                    </td>
                    <td style="text-align:center;">${statusBadge}</td>
                    <td style="text-align:center;">
                      ${s.WarrantyEnd ? `
                        <div style="font-size:11.5px;font-weight:700;color:${isUnderWar?'var(--emerald, #059669)':'var(--red)'};">
                          ${cleanDate(s.WarrantyEnd)}
                        </div>
                        <span class="badge" style="font-size:10px;padding:1px 6px;margin-top:2px;${isUnderWar?'background:#ecfdf5;color:#047857;':'background:#fee2e2;color:#991b1b;'}">
                          ${isUnderWar ? '🛡️ ضمان ساري' : 'منتهي الضمان'}
                        </span>
                      ` : (s.WarrantyMonths ? `<span style="font-size:12px;">${s.WarrantyMonths} شهور</span>` : '<span style="color:var(--ink-secondary);font-size:11px;">-</span>')}
                    </td>
                    <td style="font-size:12px;">${cleanDate(s.SoldDate)}</td>
                    <td style="font-size:12px;">
                      ${s.SoldRef ? `<span class="mono font-bold" style="background:var(--paper3);padding:2px 6px;border-radius:4px;">${escapeHtml(s.SoldRef)}</span>` : '<span style="color:var(--ink-secondary);">-</span>'}
                    </td>
                    <td style="text-align:center;">
                      <button class="btn btn-ghost btn-xs edit-serial-btn" data-serial-id="${escapeHtml(s.ID)}" title="تعديل بيانات السيريال">${getSvgIcon('edit', 13)} تعديل</button>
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

  // Attach Handlers
  document.querySelectorAll('[data-serialfilter]').forEach(b => {
    b.onclick = () => { state.serialsStatusFilter = b.dataset.serialfilter; renderSerialsView(main); };
  });

  const sInp = document.getElementById('serialsSearchInp');
  if(sInp){
    sInp.oninput = () => { state.serialsSearchQ = sInp.value; };
    sInp.onkeydown = (e) => { if(e.key === 'Enter') renderSerialsView(main); };
  }

  const addBtn = document.getElementById('addNewSerialBtn');
  if(addBtn) addBtn.onclick = () => openAddSerialModal();

  const refBtn = document.getElementById('refreshSerialsBtn');
  if(refBtn) refBtn.onclick = async () => {
    refBtn.disabled = true; refBtn.textContent = 'جارٍ التحديث...';
    await loadSerials();
    renderSerialsView(main);
  };

  main.querySelectorAll('.edit-serial-btn').forEach(btn => {
    btn.onclick = () => {
      const sObj = (state.serials || []).find(x => String(x.ID) === btn.dataset.serialId);
      if(sObj) openAddSerialModal(sObj);
    };
  });
}

function openAddSerialModal(editSerial = null){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const isEdit = !!editSerial;

  const itemOptions = (state.inventory || []).map(it => `
    <option value="${it.ID}" ${editSerial && String(editSerial.ItemID) === String(it.ID) ? 'selected' : ''}>
      ${escapeHtml(it.Name)} (${it.Category || ''}) - ${it.Quantity || 0} متوفر
    </option>
  `).join('');

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:560px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
        <h3 style="margin:0;font-size:16px;font-weight:900;">
          ${isEdit ? 'تعديل بيانات الرقم التسلسلي' : 'إضافة رقم تسلسلي جديد (Serial Number)'}
        </h3>
        <button class="btn btn-ghost btn-xs" id="closeSerialModal">&times; إغلاق</button>
      </div>

      <div class="field" style="margin-bottom:12px;">
        <label>الصنف المرتبط من المخزن *</label>
        <select id="modalSerialItemId">
          <option value="">-- اختر الصنف من المخزن --</option>
          ${itemOptions}
        </select>
      </div>

      <div class="field" style="margin-bottom:12px;">
        <label>الرقم التسلسلي (Serial Number / S/N) *</label>
        <div style="display:flex;gap:6px;">
          <input type="text" id="modalSerialValue" class="mono font-bold" value="${editSerial ? escapeHtml(editSerial.Serial||'') : ''}" placeholder="أدخل السيريال أو امسح الباركود..." style="flex:1;">
          <button type="button" class="btn btn-ghost btn-sm" id="genSerialValBtn" style="white-space:nowrap;">توليد آلي</button>
        </div>
      </div>

      <div class="grid2" style="margin-bottom:12px;">
        <div class="field">
          <label>مدة الضمان (بالشهور)</label>
          <input type="number" id="modalSerialWarrantyMonths" min="0" value="${editSerial ? (editSerial.WarrantyMonths||0) : 12}">
        </div>
        <div class="field">
          <label>تاريخ انتهاء الضمان (اختياري)</label>
          <input type="date" id="modalSerialWarrantyEnd" value="${editSerial ? (editSerial.WarrantyEnd||'') : ''}">
        </div>
      </div>

      <div class="grid2" style="margin-bottom:12px;">
        <div class="field">
          <label>حالة السيريال</label>
          <select id="modalSerialStatus">
            ${(function(){
              const norm = editSerial ? _invNormalizeSerialStatus(editSerial.Status) : 'In Stock';
              return `
                <option value="In Stock" ${norm === 'In Stock' ? 'selected' : ''}>في المخزن (In Stock)</option>
                <option value="Sold" ${norm === 'Sold' ? 'selected' : ''}>مباع (Sold)</option>
                <option value="Installed" ${norm === 'Installed' ? 'selected' : ''}>مركب بمشروع (Installed)</option>
                <option value="Returned" ${norm === 'Returned' ? 'selected' : ''}>مرتجع (Returned)</option>
                <option value="RMA" ${norm === 'RMA' ? 'selected' : ''}>تحت الضمان / RMA للمورد (RMA)</option>
              `;
            })()}
          </select>
        </div>
        <div class="field">
          <label>مرجع البيع / الفاتورة / المشروع</label>
          <input type="text" id="modalSerialSoldRef" value="${editSerial ? escapeHtml(editSerial.SoldRef||'') : ''}" placeholder="مثال: فاتورة #1042 أو مشروع #PRJ-5">
        </div>
      </div>

      <div class="field" style="margin-bottom:16px;">
        <label>ملاحظات إضافية</label>
        <input type="text" id="modalSerialNotes" value="${editSerial ? escapeHtml(editSerial.Notes||'') : ''}" placeholder="أي ملاحظات حول السيريال، موقع التركيب، المورد...">
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--line);padding-top:12px;">
        <button class="btn btn-ghost" id="cancelSerialModalBtn">إلغاء</button>
        <button class="btn btn-primary" id="saveSerialModalBtn">حفظ الرقم التسلسلي</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector('#closeSerialModal').onclick = close;
  overlay.querySelector('#cancelSerialModalBtn').onclick = close;

  const genBtn = overlay.querySelector('#genSerialValBtn');
  if(genBtn){
    genBtn.onclick = () => {
      const rnd = Math.floor(100000 + Math.random() * 900000);
      overlay.querySelector('#modalSerialValue').value = `SN-${new Date().getFullYear()}${String(new Date().getMonth()+1).padStart(2,'0')}-${rnd}`;
    };
  }

  // Auto-fill warranty months if item changes
  const itemSel = overlay.querySelector('#modalSerialItemId');
  itemSel.onchange = () => {
    const it = (state.inventory || []).find(x => String(x.ID) === itemSel.value);
    if(it && it.WarrantyMonths && !isEdit){
      overlay.querySelector('#modalSerialWarrantyMonths').value = it.WarrantyMonths;
    }
  };

  const saveBtn = overlay.querySelector('#saveSerialModalBtn');
  saveBtn.onclick = async () => {
    const itemId = itemSel.value;
    const serialVal = overlay.querySelector('#modalSerialValue').value.trim();
    if(!itemId){ showToast('يرجى اختيار الصنف المرتبط', 'error'); return; }
    if(!serialVal){ showToast('يرجى إدخال الرقم التسلسلي', 'error'); return; }

    // Enforce unique serial number across registry
    const dupSerial = (state.serials || []).find(s =>
      String(s.Serial || '').trim().toLowerCase() === serialVal.toLowerCase() &&
      (!editSerial || String(s.ID) !== String(editSerial.ID))
    );
    if(dupSerial){
      showToast(`الرقم التسلسلي (${serialVal}) مسجل بالفعل للصنف "${dupSerial.ItemName || dupSerial.ItemID}"`, 'error');
      return;
    }

    const it = (state.inventory || []).find(x => String(x.ID) === itemId);
    const itemName = it ? it.Name : '';

    saveBtn.disabled = true;
    saveBtn.textContent = 'جارٍ الحفظ...';

    const serialObj = {
      ID: editSerial ? editSerial.ID : ('sn_' + Date.now() + '_' + Math.floor(Math.random()*1000)),
      ItemID: itemId,
      ItemName: itemName,
      Serial: serialVal,
      WarrantyMonths: Number(overlay.querySelector('#modalSerialWarrantyMonths').value || 0),
      WarrantyEnd: overlay.querySelector('#modalSerialWarrantyEnd').value || '',
      Status: _invNormalizeSerialStatus(overlay.querySelector('#modalSerialStatus').value || 'In Stock'),
      SoldRef: overlay.querySelector('#modalSerialSoldRef').value.trim(),
      Notes: overlay.querySelector('#modalSerialNotes').value.trim()
    };

    try {
      const res = await saveSerialRemote(serialObj);
      if(res && res.ok === false && !_invIsQueued(res)){
        throw new Error(res.error || 'تعذر حفظ الرقم التسلسلي');
      }
      if(_invIsQueued(res)){
        showToast(`حُفظ السيريال (${serialVal}) في طابور المزامنة`, 'warning');
      } else {
        showToast(`تم حفظ السيريال (${serialVal}) بنجاح`, 'success');
      }
      overlay.remove();
      refreshInventorySectionOrTab();
    } catch(err){
      showToast('خطأ أثناء حفظ السيريال: ' + err.message, 'error');
      saveBtn.disabled = false;
      saveBtn.textContent = 'حفظ الرقم التسلسلي';
    }
  };
}

/* ============================================================
   Stocktake Sessions & Discrepancies View (U12)
   ============================================================ */
function renderStocktakeView(main){
  const sessions = state.stocktakeSessions || [];

  let totalDeficitCost = 0;
  let totalSurplusCost = 0;
  sessions.forEach(s => {
    const cost = Number(s.TotalDiscrepancyCost || 0);
    if(cost < 0) totalDeficitCost += Math.abs(cost);
    else if(cost > 0) totalSurplusCost += cost;
  });

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">${getSvgIcon('receipt', 20)} جلسات الجرد المخزني وتسوية الفروق (Stocktake Sessions)</h2>
        <div class="subtitle">مطابقة الرصيد الدفتري مع الجرد الفعلي للمخزن وتسوية العجز أو الفائض محاسبياً ومخزنياً</div>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-ghost btn-sm" id="refreshStocktakeBtn">${getSvgIcon('refresh', 14)} تحديث</button>
        <button class="btn btn-primary btn-sm" id="startNewStocktakeBtn">${getSvgIcon('plus', 14)} بدء جلسة جرد جديدة</button>
      </div>
    </div>

    <!-- KPIs Row -->
    <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px;margin-bottom:14px;">
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">إجمالي جلسات الجرد</div>
        <div style="font-size:22px;font-weight:900;color:var(--ink);">${sessions.length.toLocaleString()} جلسة</div>
      </div>
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">إجمالي عجز الجرد المسجل (حساب 5209)</div>
        <div style="font-size:22px;font-weight:900;color:var(--red);">${totalDeficitCost.toLocaleString()} ج.م</div>
      </div>
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">إجمالي فائض وزيادة الجرد (حساب 4201)</div>
        <div style="font-size:22px;font-weight:900;color:var(--green);">${totalSurplusCost.toLocaleString()} ج.م</div>
      </div>
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">آخر جلسة جرد</div>
        <div style="font-size:14px;font-weight:800;color:var(--ink);margin-top:6px;">
          ${sessions.length > 0 ? `${cleanDate(sessions[0].Date)} (${sessions[0].SessionNumber})` : 'لا يوجد جلسات سابقة'}
        </div>
      </div>
    </div>

    <!-- Sessions History Table -->
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 style="margin:0;font-size:14px;font-weight:800;">سجل جلسات الجرد المخزني</h3>
      </div>
      ${sessions.length === 0 ? `
        <div class="empty">
          لم يتم تنفيذ جلسات جرد سابقة بعد.<br>
          اضغط على <b>"بدء جلسة جرد جديدة"</b> لعد الأصناف وتعديل الأرصدة وترحيل الفروق آلياً.
        </div>
      ` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:140px;">رقم الجلسة</th>
                <th style="width:110px;">التاريخ</th>
                <th style="min-width:200px;">البيان والعنوان</th>
                <th style="width:120px;text-align:center;">الحالة</th>
                <th style="width:140px;text-align:center;">صافي الفروق المالية</th>
                <th style="width:120px;">المنفذ</th>
                <th style="width:100px;text-align:center;">التفاصيل</th>
              </tr>
            </thead>
            <tbody>
              ${sessions.map(s => {
                const diffCost = Number(s.TotalDiscrepancyCost || 0);
                const costBadge = diffCost === 0 
                  ? '<span class="badge" style="background:#f3f4f6;color:#374151;font-weight:700;">مطابقة تامة</span>'
                  : (diffCost < 0 
                    ? `<span class="badge" style="background:#fee2e2;color:#991b1b;font-weight:700;">عجز: ${Math.abs(diffCost).toLocaleString()} ج.م</span>`
                    : `<span class="badge" style="background:#ecfdf5;color:#047857;font-weight:700;">فائض: +${diffCost.toLocaleString()} ج.م</span>`);

                return `
                  <tr>
                    <td><span class="mono font-bold" style="color:var(--primary);">${escapeHtml(s.SessionNumber||s.ID)}</span></td>
                    <td>${cleanDate(s.Date)}</td>
                    <td>
                      <b>${escapeHtml(s.Title||'جلسة جرد')}</b>
                      ${s.Notes ? `<div style="font-size:11px;color:var(--ink-secondary);">${escapeHtml(s.Notes)}</div>` : ''}
                    </td>
                    <td style="text-align:center;">
                      <span class="badge" style="background:#ecfdf5;color:#047857;font-weight:700;">معتمدة ومرحلة</span>
                    </td>
                    <td style="text-align:center;">${costBadge}</td>
                    <td style="font-size:12px;">${escapeHtml(s.CommittedBy || s.CreatedBy || '')}</td>
                    <td style="text-align:center;">
                      <button class="btn btn-ghost btn-xs view-stocktake-btn" data-stk-id="${escapeHtml(s.ID)}" title="عرض بنود وتفاصيل الجلسة">
                        ${getSvgIcon('eye', 13)} تفاصيل
                      </button>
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

  const startBtn = document.getElementById('startNewStocktakeBtn');
  if(startBtn) startBtn.onclick = () => openStartStocktakeModal();

  const refBtn = document.getElementById('refreshStocktakeBtn');
  if(refBtn) refBtn.onclick = async () => {
    refBtn.disabled = true; refBtn.textContent = 'جارٍ التحديث...';
    await loadStocktakeSessions();
    renderStocktakeView(main);
  };

  main.querySelectorAll('.view-stocktake-btn').forEach(btn => {
    btn.onclick = () => {
      const sess = (state.stocktakeSessions || []).find(x => String(x.ID) === btn.dataset.stkId);
      if(sess) openViewStocktakeDetailsModal(sess);
    };
  });
}

function openStartStocktakeModal(){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const inventoryItems = (state.inventory || []).slice();
  if(!inventoryItems.length){
    showToast('المخزن فارغ حالياً، لا توجد أصناف لجردها', 'warning');
    return;
  }

  const whNames = (state.warehouses || ['المخزن الرئيسي', 'المعرض', 'ورشة الصيانة', 'عهدة الفني الميداني']).map(w => typeof w === 'string' ? w : w.name);
  let selectedWh = (state.selectedWarehouseFilter && state.selectedWarehouseFilter !== 'all') ? state.selectedWarehouseFilter : 'all';

  // Build draftLines per warehouse filter
  function buildLines(wh){
    const src = wh === 'all' ? inventoryItems : inventoryItems.filter(it => (it.Warehouse || 'المخزن الرئيسي') === wh);
    return src.map(it => ({
      itemId: it.ID,
      itemName: it.Name,
      warehouse: it.Warehouse || 'المخزن الرئيسي',
      barcode: it.Barcode || '',
      category: it.Category || '',
      expectedQty: Number(it.Quantity || 0),
      countedQty: Number(it.Quantity || 0),
      unitCost: Number(it.PurchasePrice || 0)
    }));
  }

  let draftLines = buildLines(selectedWh);

  function computeSummary(){
    let totalDeficit = 0;
    let totalSurplus = 0;
    let discrepancyItemsCount = 0;
    let zeroCostDiffCount = 0;
    draftLines.forEach(l => {
      const diff = _invRound2(l.countedQty - l.expectedQty);
      const diffCost = _invRound2(diff * l.unitCost);
      if(diff !== 0){
        discrepancyItemsCount++;
        if(l.unitCost <= 0) zeroCostDiffCount++;
      }
      if(diffCost < 0) totalDeficit += Math.abs(diffCost);
      else if(diffCost > 0) totalSurplus += diffCost;
    });
    return {
      itemsCount: draftLines.length,
      discrepancyItemsCount,
      zeroCostDiffCount,
      totalDeficit: _invRound2(totalDeficit),
      totalSurplus: _invRound2(totalSurplus),
      netImpact: _invRound2(totalSurplus - totalDeficit)
    };
  }

  function updateSummaryAndRowDOM(idx){
    const s = computeSummary();
    const dCountEl = overlay.querySelector('#stkDiscCount');
    const defEl = overlay.querySelector('#stkDeficitVal');
    const surEl = overlay.querySelector('#stkSurplusVal');
    const netEl = overlay.querySelector('#stkNetImpactBadge');
    const zWarnEl = overlay.querySelector('#stkZeroCostWarn');
    if(dCountEl){
      dCountEl.textContent = `${s.discrepancyItemsCount} صنف`;
      dCountEl.style.color = s.discrepancyItemsCount > 0 ? 'var(--amber)' : 'var(--green)';
    }
    if(defEl) defEl.textContent = `${s.totalDeficit.toLocaleString()} ج.م`;
    if(surEl) surEl.textContent = `${s.totalSurplus.toLocaleString()} ج.م`;
    if(netEl){
      netEl.textContent = s.netImpact > 0 ? `+${s.netImpact.toLocaleString()} ج.م (فائض)` : (s.netImpact < 0 ? `${s.netImpact.toLocaleString()} ج.م (عجز)` : '0 ج.م');
      netEl.style.background = s.netImpact < 0 ? '#fee2e2' : (s.netImpact > 0 ? '#ecfdf5' : '#f3f4f6');
      netEl.style.color = s.netImpact < 0 ? '#991b1b' : (s.netImpact > 0 ? '#047857' : '#374151');
    }
    if(zWarnEl){
      if(s.zeroCostDiffCount > 0){
        zWarnEl.style.display = 'block';
        zWarnEl.innerHTML = `⚠️ تنبيه: يوجد <b>${s.zeroCostDiffCount}</b> صنف بتكلفة صفرية (0 ج.م) به فرق كمية — لن يُرحّل له أثر مالي حتى تحديث سعر التكلفة!`;
      } else {
        zWarnEl.style.display = 'none';
      }
    }
    if(idx != null && draftLines[idx]){
      const l = draftLines[idx];
      const diff = _invRound2(l.countedQty - l.expectedQty);
      const diffCost = _invRound2(diff * l.unitCost);
      const tr = overlay.querySelector(`tr[data-stk-row="${idx}"]`);
      if(tr){
        tr.style.background = diff !== 0 ? 'rgba(245,158,11,0.05)' : '';
        const diffCell = tr.querySelector('.stk-diff-cell');
        if(diffCell){
          diffCell.innerHTML = diff === 0
            ? '<span style="color:var(--ink-secondary);font-weight:bold;">0</span>'
            : (diff < 0
              ? `<span class="badge" style="background:#fee2e2;color:#991b1b;font-weight:800;">${diff} (عجز)</span>`
              : `<span class="badge" style="background:#ecfdf5;color:#047857;font-weight:800;">+${diff} (زيادة)</span>`);
        }
        const costCell = tr.querySelector('.stk-cost-cell');
        if(costCell){
          costCell.textContent = diffCost !== 0 ? (diffCost > 0 ? `+${diffCost.toLocaleString()}` : diffCost.toLocaleString()) + ' ج.م' : '-';
          costCell.style.color = diffCost < 0 ? 'var(--red)' : (diffCost > 0 ? 'var(--green)' : 'inherit');
        }
      }
    }
  }

  function renderModal(){
    const s = computeSummary();

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:940px;max-height:92vh;display:flex;flex-direction:column;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;font-size:16px;font-weight:900;">
              بدء جلسة جرد مخزني وتسوية الفروق (Stocktake Execution)
            </h3>
            <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">
              أدخل الكميات الفعلية المحصورة لكل صنف. سيتم تعديل كميات المخزن فورياً وترحيل قيد تسوية العجز أو الزيادة آلياً.
            </div>
          </div>
          <button class="btn btn-ghost btn-xs" id="closeStkModal" aria-label="إغلاق">&times; إلغاء</button>
        </div>

        <div style="display:grid;grid-template-columns:1.5fr 1fr 1fr 1.2fr;gap:10px;margin-bottom:10px;">
          <div class="field">
            <label>عنوان الجلسة *</label>
            <input type="text" id="stkSessionTitle" value="جرد مخزني دوري - ${new Date().toLocaleDateString('ar-EG')}" style="font-weight:700;">
          </div>
          <div class="field">
            <label>المخزن المستهدف</label>
            <select id="stkWarehouseFilter" style="font-weight:700;">
              <option value="all" ${selectedWh==='all'?'selected':''}>كل المخازن</option>
              ${whNames.map(w => `<option value="${escapeHtml(w)}" ${selectedWh===w?'selected':''}>${escapeHtml(w)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>تاريخ الجلسة</label>
            <input type="date" id="stkSessionDate" value="${_invToday()}">
          </div>
          <div class="field">
            <label>ملاحظات الجلسة</label>
            <input type="text" id="stkSessionNotes" placeholder="سبب الجرد، القائمين بالجرد...">
          </div>
        </div>

        <div id="stkZeroCostWarn" style="display:${s.zeroCostDiffCount>0?'block':'none'};background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:7px 12px;border-radius:6px;font-size:11.5px;font-weight:700;margin-bottom:8px;"></div>

        <!-- Discrepancy KPI Summary Banner -->
        <div style="display:flex;gap:12px;padding:10px 14px;background:var(--paper3);border:1px solid var(--line);border-radius:6px;margin-bottom:12px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
          <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;">
            <div>
              <span style="font-size:11px;color:var(--ink-secondary);">إجمالي البنود:</span>
              <b style="margin-right:4px;">${s.itemsCount} صنف</b>
            </div>
            <div>
              <span style="font-size:11px;color:var(--ink-secondary);">الأصناف ذات الفروق:</span>
              <b id="stkDiscCount" style="margin-right:4px;color:${s.discrepancyItemsCount>0?'var(--amber)':'var(--green)'};">${s.discrepancyItemsCount} صنف</b>
            </div>
            <div>
              <span style="font-size:11px;color:var(--ink-secondary);">إجمالي العجز (مدين 5209):</span>
              <b id="stkDeficitVal" style="margin-right:4px;color:var(--red);">${s.totalDeficit.toLocaleString()} ج.م</b>
            </div>
            <div>
              <span style="font-size:11px;color:var(--ink-secondary);">إجمالي الفائض (دائن 4201):</span>
              <b id="stkSurplusVal" style="margin-right:4px;color:var(--green);">${s.totalSurplus.toLocaleString()} ج.م</b>
            </div>
          </div>
          <div>
            <span style="font-size:11px;color:var(--ink-secondary);">صافي الأثر المالي:</span>
            <span id="stkNetImpactBadge" class="badge" style="font-size:12px;font-weight:800;padding:2px 8px;${s.netImpact < 0 ? 'background:#fee2e2;color:#991b1b;' : (s.netImpact > 0 ? 'background:#ecfdf5;color:#047857;' : 'background:#f3f4f6;color:#374151;')}">
              ${s.netImpact > 0 ? `+${s.netImpact.toLocaleString()} ج.م (فائض)` : (s.netImpact < 0 ? `${s.netImpact.toLocaleString()} ج.م (عجز)` : '0 ج.م')}
            </span>
          </div>
        </div>

        <!-- Items Table Scrollable Area -->
        <div style="flex:1;overflow-y:auto;border:1px solid var(--line);border-radius:4px;margin-bottom:12px;">
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
            <thead style="position:sticky;top:0;background:var(--paper2);z-index:2;box-shadow:0 1px 2px rgba(0,0,0,0.05);">
              <tr>
                <th style="padding:8px 10px;text-align:right;">الصنف والباركود</th>
                <th style="padding:8px 10px;text-align:center;width:95px;">الرصيد الدفتري</th>
                <th style="padding:8px 10px;text-align:center;width:130px;">الرصيد الفعلي (العد)</th>
                <th style="padding:8px 10px;text-align:center;width:90px;">الفرق</th>
                <th style="padding:8px 10px;text-align:center;width:95px;">سعر التكلفة</th>
                <th style="padding:8px 10px;text-align:center;width:115px;">أثر الفرق المالي</th>
              </tr>
            </thead>
            <tbody>
              ${draftLines.length === 0 ? '<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--ink-secondary);">لا توجد أصناف في هذا المخزن.</td></tr>' : draftLines.map((l, idx) => {
                const diff = _invRound2(l.countedQty - l.expectedQty);
                const diffCost = _invRound2(diff * l.unitCost);
                const diffBadge = diff === 0
                  ? '<span style="color:var(--ink-secondary);font-weight:bold;">0</span>'
                  : (diff < 0 
                    ? `<span class="badge" style="background:#fee2e2;color:#991b1b;font-weight:800;">${diff} (عجز)</span>`
                    : `<span class="badge" style="background:#ecfdf5;color:#047857;font-weight:800;">+${diff} (زيادة)</span>`);
                
                return `
                  <tr data-stk-row="${idx}" style="border-bottom:1px solid var(--line);${diff!==0?'background:rgba(245,158,11,0.04);':''}">
                    <td style="padding:8px 10px;">
                      <b>${escapeHtml(l.itemName)}</b>
                      <div style="font-size:10.5px;color:var(--ink-secondary);">
                        ${escapeHtml(l.warehouse)} ${l.barcode ? `• <span class="mono">[${escapeHtml(l.barcode)}]</span>` : ''}
                      </div>
                    </td>
                    <td style="padding:8px 10px;text-align:center;" class="mono font-bold">${l.expectedQty}</td>
                    <td style="padding:6px 10px;text-align:center;">
                      <div style="display:flex;align-items:center;justify-content:center;gap:4px;">
                        <button type="button" class="btn btn-ghost btn-xs stk-dec-btn" data-idx="${idx}" style="padding:1px 6px;">-</button>
                        <input type="number" step="any" min="0" class="stk-count-inp mono font-bold" data-idx="${idx}" value="${l.countedQty}" style="width:68px;text-align:center;padding:4px;border:1px solid var(--line);border-radius:4px;">
                        <button type="button" class="btn btn-ghost btn-xs stk-inc-btn" data-idx="${idx}" style="padding:1px 6px;">+</button>
                      </div>
                    </td>
                    <td class="stk-diff-cell" style="padding:8px 10px;text-align:center;">${diffBadge}</td>
                    <td style="padding:8px 10px;text-align:center;" class="mono">${l.unitCost > 0 ? `${l.unitCost.toLocaleString()} ج.م` : '<span style="color:var(--red);font-weight:800;">0</span>'}</td>
                    <td class="stk-cost-cell mono font-bold" style="padding:8px 10px;text-align:center;color:${diffCost<0?'var(--red)':(diffCost>0?'var(--green)':'inherit')};">
                      ${diffCost !== 0 ? (diffCost > 0 ? `+${diffCost.toLocaleString()}` : diffCost.toLocaleString()) + ' ج.م' : '-'}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding-top:12px;">
          <div style="font-size:12px;color:var(--ink-secondary);display:flex;align-items:center;gap:6px;">
            <span>ℹ️</span>
            <span>سيتم تسجيل قيد يومية آلي تحت مرجع Stocktake_Adjustment</span>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-ghost" id="cancelStkModalBtn">إلغاء</button>
            <button class="btn btn-primary" id="commitStkModalBtn" ${draftLines.length===0?'disabled':''}>
              ${getSvgIcon('check', 14)} اعتماد وترحيل الجلسة محاسبياً ومخزنياً
            </button>
          </div>
        </div>
      </div>
    `;

    overlay.querySelector('#closeStkModal').onclick = () => overlay.remove();
    overlay.querySelector('#cancelStkModalBtn').onclick = () => overlay.remove();

    const whSel = overlay.querySelector('#stkWarehouseFilter');
    if(whSel){
      whSel.onchange = (e) => {
        selectedWh = e.target.value;
        draftLines = buildLines(selectedWh);
        renderModal();
      };
    }

    // In-place DOM updates preserve input focus!
    overlay.querySelectorAll('.stk-count-inp').forEach(inp => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.idx);
        const val = parseFloat(inp.value);
        draftLines[idx].countedQty = Number.isFinite(val) && val >= 0 ? val : 0;
        updateSummaryAndRowDOM(idx);
      };
    });

    overlay.querySelectorAll('.stk-dec-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.idx);
        draftLines[idx].countedQty = Math.max(0, _invRound2(draftLines[idx].countedQty - 1));
        const inp = overlay.querySelector(`.stk-count-inp[data-idx="${idx}"]`);
        if(inp) inp.value = draftLines[idx].countedQty;
        updateSummaryAndRowDOM(idx);
      };
    });

    overlay.querySelectorAll('.stk-inc-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.idx);
        draftLines[idx].countedQty = _invRound2(draftLines[idx].countedQty + 1);
        const inp = overlay.querySelector(`.stk-count-inp[data-idx="${idx}"]`);
        if(inp) inp.value = draftLines[idx].countedQty;
        updateSummaryAndRowDOM(idx);
      };
    });

    const commitBtn = overlay.querySelector('#commitStkModalBtn');
    commitBtn.onclick = async () => {
      const title = overlay.querySelector('#stkSessionTitle').value.trim();
      const date = overlay.querySelector('#stkSessionDate').value || _invToday();
      const notes = overlay.querySelector('#stkSessionNotes').value.trim();
      const curSummary = computeSummary();

      if(!title){ showToast('يرجى إدخال عنوان جلسة الجرد', 'error'); return; }

      const confirmMsg = `هل أنت متأكد من رغبتك في اعتماد وترحيل جلسة الجرد (${escapeHtml(selectedWh === 'all' ? 'كل المخازن' : selectedWh)})؟<br><br>` +
        `• سيتم تعديل كميات الأصناف بالمخزن إلى الرصيد الفعلي فورياً.<br>` +
        `• سيتم إنشاء قيد تسوية فروق الجرد (مدين 5209 / دائن 4201).<br>` +
        `• صافي الأثر المالي: <strong>${curSummary.netImpact.toLocaleString()} ج.م</strong>` +
        (curSummary.zeroCostDiffCount > 0 ? `<br><br><span style="color:#dc2626;font-weight:bold;">⚠️ تحذير: ${curSummary.zeroCostDiffCount} صنف بتكلفة صفرية (0) لن ينتج عنه أثر مالي!</span>` : '');

      const ok = await openConfirmModal({
        title: 'اعتماد وترحيل جلسة الجرد',
        message: confirmMsg,
        confirmText: 'اعتماد وترحيل',
        cancelText: 'إلغاء',
        confirmClass: 'btn-primary'
      });
      if(!ok) return;

      commitBtn.disabled = true;
      commitBtn.textContent = 'جارٍ الاعتماد والترحيل...';

      // Snapshot for rollback on hard server error
      const invBackup = JSON.parse(JSON.stringify(state.inventory || []));
      const sessBackup = JSON.parse(JSON.stringify(state.stocktakeSessions || []));
      const linesBackup = JSON.parse(JSON.stringify(state.stocktakeLines || []));
      const jeBackup = JSON.parse(JSON.stringify(state.journalEntries || []));

      const sessionData = {
        title,
        date,
        warehouse: selectedWh,
        notes,
        lines: draftLines.map(l => ({
          itemId: l.itemId,
          itemName: l.itemName,
          expectedQty: l.expectedQty,
          countedQty: l.countedQty,
          differenceQty: _invRound2(l.countedQty - l.expectedQty),
          unitCost: l.unitCost,
          totalDifferenceCost: _invRound2((l.countedQty - l.expectedQty) * l.unitCost)
        }))
      };

      try {
        const res = await commitStocktakeSessionRemote(sessionData);
        if(res && res.ok === false && !_invIsQueued(res)){
          throw new Error(res.error || 'فشل اعتماد جلسة الجرد على الخادم');
        }
        if(_invIsQueued(res)){
          showToast('تم اعتماد جلسة الجرد ووضعها في طابور المزامنة', 'warning');
        } else {
          showToast('تم اعتماد جلسة الجرد وتسوية المخزون والقيد المحاسبي بنجاح', 'success');
        }
        playNotificationChime();
        overlay.remove();
        refreshInventorySectionOrTab();
      } catch(err){
        state.inventory = invBackup; setCache('inventory', state.inventory);
        state.stocktakeSessions = sessBackup; setCache('stocktake_sessions', state.stocktakeSessions);
        state.stocktakeLines = linesBackup; setCache('stocktake_lines', state.stocktakeLines);
        state.journalEntries = jeBackup; setCache('journal', state.journalEntries);
        showToast('خطأ أثناء اعتماد جلسة الجرد (تم التراجع عن التغييرات المحلية): ' + ((err && err.message) || err), 'error');
        commitBtn.disabled = false;
        commitBtn.textContent = 'اعتماد وترحيل الجلسة محاسبياً ومخزنياً';
      }
    };
  }

  renderModal();
  document.body.appendChild(overlay);
}

function openViewStocktakeDetailsModal(session){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const sessionLines = (state.stocktakeLines || []).filter(l => String(l.SessionID) === String(session.ID));

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:820px;max-height:90vh;display:flex;flex-direction:column;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
        <div>
          <h3 style="margin:0;font-size:16px;font-weight:900;">
            تفاصيل جلسة الجرد: ${escapeHtml(session.SessionNumber || session.ID)}
          </h3>
          <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">
            تاريخ الجلسة: ${cleanDate(session.Date)} | المعتمد: ${escapeHtml(session.CommittedBy || session.CreatedBy || '')}
          </div>
        </div>
        <button class="btn btn-ghost btn-xs" id="closeStkDetailsModal">&times; إغلاق</button>
      </div>

      <div class="card" style="padding:10px 14px;background:var(--paper3);border:1px solid var(--line);margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div><b>العنوان:</b> ${escapeHtml(session.Title || 'جلسة جرد')}</div>
          <div>
            <b>صافي الفروق:</b> 
            <span class="mono font-bold" style="color:${Number(session.TotalDiscrepancyCost)<0?'var(--red)':'var(--green)'};">
              ${Number(session.TotalDiscrepancyCost || 0).toLocaleString()} ج.م
            </span>
          </div>
          <div><b>الحالة:</b> <span class="badge" style="background:#ecfdf5;color:#047857;font-weight:700;">معتمدة</span></div>
        </div>
        ${session.Notes ? `<div style="font-size:12px;color:var(--ink-secondary);margin-top:6px;"><b>ملاحظات:</b> ${escapeHtml(session.Notes)}</div>` : ''}
      </div>

      <div style="flex:1;overflow-y:auto;border:1px solid var(--line);border-radius:4px;">
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead style="position:sticky;top:0;background:var(--paper2);z-index:2;">
            <tr>
              <th style="padding:8px 10px;text-align:right;">الصنف</th>
              <th style="padding:8px 10px;text-align:center;width:90px;">الرصيد الدفتري</th>
              <th style="padding:8px 10px;text-align:center;width:90px;">الرصيد الفعلي</th>
              <th style="padding:8px 10px;text-align:center;width:80px;">الفرق</th>
              <th style="padding:8px 10px;text-align:center;width:95px;">سعر التكلفة</th>
              <th style="padding:8px 10px;text-align:center;width:110px;">أثر الفرق المالي</th>
            </tr>
          </thead>
          <tbody>
            ${sessionLines.length === 0 ? '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--ink-secondary);">لا توجد بنود تفصيلية مسجلة لهذه الجلسة.</td></tr>' : sessionLines.map(l => {
              const diff = Number(l.DifferenceQty || 0);
              const cost = Number(l.TotalDifferenceCost || 0);
              return `
                <tr style="border-bottom:1px solid var(--line);">
                  <td style="padding:8px 10px;"><b>${escapeHtml(l.ItemName || l.ItemID)}</b></td>
                  <td style="padding:8px 10px;text-align:center;" class="mono">${l.ExpectedQty || 0}</td>
                  <td style="padding:8px 10px;text-align:center;" class="mono font-bold">${l.CountedQty || 0}</td>
                  <td style="padding:8px 10px;text-align:center;">
                    ${diff === 0 ? '0' : (diff < 0 ? `<span class="badge" style="background:#fee2e2;color:#991b1b;font-weight:700;">${diff}</span>` : `<span class="badge" style="background:#ecfdf5;color:#047857;font-weight:700;">+${diff}</span>`)}
                  </td>
                  <td style="padding:8px 10px;text-align:center;" class="mono">${Number(l.UnitCost || 0).toLocaleString()} ج.م</td>
                  <td style="padding:8px 10px;text-align:center;" class="mono font-bold" style="color:${cost<0?'var(--red)':(cost>0?'var(--green)':'inherit')};">
                    ${cost !== 0 ? (cost > 0 ? `+${cost.toLocaleString()}` : cost.toLocaleString()) + ' ج.م' : '-'}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <div style="display:flex;justify-content:flex-end;border-top:1px solid var(--line);padding-top:12px;margin-top:12px;">
        <button class="btn btn-ghost" id="closeStkDetailsBtn">إغلاق</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  overlay.querySelector('#closeStkDetailsModal').onclick = () => overlay.remove();
  overlay.querySelector('#closeStkDetailsBtn').onclick = () => overlay.remove();
}

/* ============================================================
   BOM Bundles & Kits Management View (U12)
   ============================================================ */
function renderBundlesView(main){
  const bundlesList = state.bundleItems || [];
  
  // Group bundle items by BundleItemID
  const bundleMap = {};
  bundlesList.forEach(b => {
    if(!bundleMap[b.BundleItemID]) bundleMap[b.BundleItemID] = [];
    bundleMap[b.BundleItemID].push(b);
  });

  const bundleIds = Object.keys(bundleMap);

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">${getSvgIcon('package', 20)} الأطقم والتجميعات المركبة (Bill of Materials - BOM)</h2>
        <div class="subtitle">تعريف الأطقم والمجموعات، واحتساب تكلفتها تلقائياً من مكوناتها، وخصم المكونات آلياً عند البيع بالـ POS</div>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-ghost btn-sm" id="refreshBundlesBtn">${getSvgIcon('refresh', 14)} تحديث</button>
        <button class="btn btn-primary btn-sm" id="createBundleBtn">${getSvgIcon('plus', 14)} تكوين طقم / تجميعة جديدة</button>
      </div>
    </div>

    <!-- Explanatory Banner -->
    <div class="card" style="padding:12px 16px;background:var(--paper3);border:1px solid var(--line-strong);margin-bottom:14px;">
      <div style="display:flex;align-items:flex-start;gap:10px;">
        <div style="font-size:20px;">📦</div>
        <div>
          <b style="font-size:13.5px;color:var(--ink);">كيف تعمل تجميعات الـ BOM في ميكروتك؟</b>
          <div style="font-size:12px;color:var(--ink-secondary);line-height:1.6;margin-top:3px;">
            عند اختيار صنف من المخزن ليكون <b>"طقم مجمع"</b> (مثل: طقم كاميرات هيكفيجن 4 قنوات، كيسة جيمنج مجمعة)، يمكنك ربط مكوناته الفردية وكمية كل مكون. يقوم النظام بحساب سعر تكلفة الطقم فورياً من مجموع أسعار شراء مكوناته. وعند إتمام بيع الطقم عبر الـ POS، يتم خصم المكونات الفردية تلقائياً من أرصدتها بالمخزن.
          </div>
        </div>
      </div>
    </div>

    <!-- Bundles List -->
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h3 style="margin:0;font-size:14px;font-weight:800;">الأطقم المعرفة (${bundleIds.length})</h3>
      </div>
      ${bundleIds.length === 0 ? `
        <div class="empty">
          لا توجد أطقم مجمعة معرفة بعد.<br>
          اضغط على <b>"تكوين طقم / تجميعة جديدة"</b> لاختيار صنف وربط مكوناته.
        </div>
      ` : `
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(360px, 1fr));gap:14px;">
          ${bundleIds.map(bId => {
            const parentItem = (state.inventory || []).find(x => String(x.ID) === String(bId));
            const components = bundleMap[bId] || [];
            const bomCost = typeof calculateBundleCost === 'function' ? calculateBundleCost(bId) : 0;
            const sellPrice = parentItem ? Number(parentItem.SellPrice || 0) : 0;
            const margin = sellPrice > 0 ? round2(sellPrice - bomCost) : 0;
            const marginPct = sellPrice > 0 ? Math.round((margin / sellPrice) * 100) : 0;
            const maxBuildableQty = components.length > 0 ? Math.min(...components.map(comp => {
              const ci = (state.inventory || []).find(x => String(x.ID) === String(comp.ComponentItemID));
              const req = Number(comp.Quantity || 1);
              return req > 0 ? Math.floor((Number(ci ? ci.Quantity : 0)) / req) : 0;
            })) : 0;

            return `
              <div class="card" style="border:1.5px solid var(--line);background:var(--paper2);padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between;">
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">
                    <div>
                      <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">
                        <span class="badge badge-primary" style="font-size:10.5px;padding:1px 6px;">طقم مجمع (BOM)</span>
                        <span class="badge" style="font-size:10px;padding:1px 6px;background:${maxBuildableQty>0?'#ecfdf5':'#fee2e2'};color:${maxBuildableQty>0?'#047857':'#991b1b'};font-weight:800;">قابل للتجميع: ${maxBuildableQty}</span>
                      </div>
                      <h4 style="margin:4px 0 0;font-size:15px;font-weight:800;">${escapeHtml(parentItem ? parentItem.Name : bId)}</h4>
                      <div style="font-size:11px;color:var(--ink-secondary);">كود الصنف: <span class="mono">${bId}</span></div>
                    </div>
                    <button class="btn btn-ghost btn-xs manage-bundle-btn" data-bundle-id="${escapeHtml(bId)}" title="إدارة المكونات">
                      ${getSvgIcon('edit', 13)} تعديل المكونات
                    </button>
                  </div>

                  <!-- Financial Metrics -->
                  <div style="display:flex;gap:10px;padding:8px 10px;background:var(--paper3);border-radius:4px;margin:8px 0 12px;font-size:12px;justify-content:space-between;">
                    <div>
                      <span style="color:var(--ink-secondary);font-size:10.5px;">تكلفة المكونات:</span>
                      <div class="mono font-bold" style="color:var(--primary);">${bomCost.toLocaleString()} ج.م</div>
                    </div>
                    <div>
                      <span style="color:var(--ink-secondary);font-size:10.5px;">سعر البيع:</span>
                      <div class="mono font-bold" style="color:var(--green);">${sellPrice.toLocaleString()} ج.م</div>
                    </div>
                    <div>
                      <span style="color:var(--ink-secondary);font-size:10.5px;">هامش الربح:</span>
                      <div class="mono font-bold" style="color:${margin>=0?'var(--emerald, #059669)':'var(--red)'};">${margin.toLocaleString()} ج.م (${marginPct}%)</div>
                    </div>
                  </div>

                  <!-- Components Table -->
                  <div style="font-size:11.5px;font-weight:700;color:var(--ink);margin-bottom:4px;">المكونات الفردية (${components.length}):</div>
                  <div style="border:1px solid var(--line);border-radius:4px;overflow:hidden;background:var(--surface);">
                    <table style="width:100%;font-size:11.5px;border-collapse:collapse;">
                      <tbody>
                        ${components.map(comp => {
                          const compInv = (state.inventory || []).find(x => String(x.ID) === String(comp.ComponentItemID));
                          const compCost = compInv ? Number(compInv.PurchasePrice || 0) : 0;
                          return `
                            <tr style="border-bottom:1px solid var(--line);">
                              <td style="padding:5px 8px;"><b>${escapeHtml(comp.ComponentName || (compInv ? compInv.Name : comp.ComponentItemID))}</b></td>
                              <td style="padding:5px 8px;text-align:center;" class="mono font-bold">× ${comp.Quantity || 1}</td>
                              <td style="padding:5px 8px;text-align:center;" class="mono text-muted">${compCost.toLocaleString()} ج.م</td>
                              <td style="padding:5px 8px;text-align:center;">
                                <button type="button" class="btn btn-ghost btn-xs del-bundle-comp-btn" data-comp-id="${escapeHtml(comp.ID)}" style="color:var(--red);padding:1px 5px;" title="حذف المكون">&times;</button>
                              </td>
                            </tr>
                          `;
                        }).join('')}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div style="margin-top:12px;border-top:1px solid var(--line);padding-top:8px;display:flex;justify-content:flex-end;">
                  <button class="btn btn-outline btn-xs manage-bundle-btn" data-bundle-id="${escapeHtml(bId)}">
                    ${getSvgIcon('plus', 12)} إضافة مكون جديد للطقم
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;

  const createBtn = document.getElementById('createBundleBtn');
  if(createBtn) createBtn.onclick = () => openCreateBundleModal();

  const refBtn = document.getElementById('refreshBundlesBtn');
  if(refBtn) refBtn.onclick = async () => {
    refBtn.disabled = true; refBtn.textContent = 'جارٍ التحديث...';
    await loadBundleItems();
    renderBundlesView(main);
  };

  main.querySelectorAll('.manage-bundle-btn').forEach(btn => {
    btn.onclick = () => {
      const bId = btn.dataset.bundleId;
      const parentItem = (state.inventory || []).find(x => String(x.ID) === bId) || { ID: bId, Name: bId };
      openBundleComponentsModal(parentItem);
    };
  });

  main.querySelectorAll('.del-bundle-comp-btn').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      const ok = await openConfirmModal({
        title: 'حذف مكون من الطقم',
        message: 'هل أنت متأكد من حذف هذا المكون من الطقم؟',
        confirmText: 'حذف المكون',
        cancelText: 'إلغاء',
        confirmClass: 'btn-danger'
      });
      if(!ok) return;
      await deleteBundleItemRemote(btn.dataset.compId);
      showToast('تم حذف المكون من الطقم بنجاح', 'info');
      refreshInventorySectionOrTab();
    };
  });
}

function openCreateBundleModal(){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const inventoryOptions = (state.inventory || []).map(it => `
    <option value="${it.ID}">${escapeHtml(it.Name)} (${it.Category || ''}) - سعر بيع: ${it.SellPrice || 0} ج.م</option>
  `).join('');

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:520px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
        <h3 style="margin:0;font-size:16px;font-weight:900;">اختيار صنف ليكون طقماً مجمعاً (BOM Kit)</h3>
        <button class="btn btn-ghost btn-xs" id="closeCreateBundleModal">&times; إغلاق</button>
      </div>

      <div class="field" style="margin-bottom:14px;">
        <label>اختر الصنف من المخزن لتعريفه كطقم مجمع *</label>
        <select id="selectParentBundleItem">
          <option value="">-- اختر الصنف --</option>
          ${inventoryOptions}
        </select>
        <div style="font-size:11px;color:var(--ink-secondary);margin-top:4px;">
          ملاحظة: يمكنك لاحقاً إضافة مكونات هذا الطقم وتحديد الكمية المطلوبة من كل مكون.
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--line);padding-top:12px;">
        <button class="btn btn-ghost" id="cancelCreateBundleBtn">إلغاء</button>
        <button class="btn btn-primary" id="confirmCreateBundleBtn">متابعة وإضافة المكونات</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector('#closeCreateBundleModal').onclick = close;
  overlay.querySelector('#cancelCreateBundleBtn').onclick = close;

  overlay.querySelector('#confirmCreateBundleBtn').onclick = () => {
    const selId = overlay.querySelector('#selectParentBundleItem').value;
    if(!selId){ showToast('يرجى اختيار صنف أولاً', 'error'); return; }
    const parentItem = (state.inventory || []).find(x => String(x.ID) === selId);
    overlay.remove();
    openBundleComponentsModal(parentItem);
  };
}

function openBundleComponentsModal(parentItem){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  function renderInner(){
    const currentComponents = (state.bundleItems || []).filter(b => String(b.BundleItemID) === String(parentItem.ID));
    const bomCost = typeof calculateBundleCost === 'function' ? calculateBundleCost(parentItem.ID) : 0;

    // Available components to add (excluding the parent item itself)
    const availableComponentOptions = (state.inventory || [])
      .filter(it => String(it.ID) !== String(parentItem.ID))
      .map(it => `
        <option value="${it.ID}">
          ${escapeHtml(it.Name)} - سعر تكلفة: ${it.PurchasePrice || 0} ج.م (متوفر: ${it.Quantity || 0})
        </option>
      `).join('');

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:680px;max-height:90vh;display:flex;flex-direction:column;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;font-size:16px;font-weight:900;">
              إدارة مكونات الطقم: ${escapeHtml(parentItem.Name)}
            </h3>
            <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">
              تكلفة المكونات المحسوبة: <b class="mono" style="color:var(--primary);">${bomCost.toLocaleString()} ج.م</b>
            </div>
          </div>
          <button class="btn btn-ghost btn-xs" id="closeBundleModal">&times; إغلاق</button>
        </div>

        <!-- Add Component Form Card -->
        <div class="card" style="padding:12px 14px;background:var(--paper3);border:1px solid var(--line);margin-bottom:14px;">
          <h4 style="margin:0 0 10px;font-size:13px;font-weight:800;">إضافة مكون جديد لهذا الطقم</h4>
          <div style="display:grid;grid-template-columns:1.8fr 100px 1fr auto;gap:8px;align-items:end;">
            <div class="field">
              <label>الصنف المكون *</label>
              <select id="newCompItemId">
                <option value="">-- اختر الصنف --</option>
                ${availableComponentOptions}
              </select>
            </div>
            <div class="field">
              <label>الكمية للطقم *</label>
              <input type="number" id="newCompQty" min="0.01" step="any" value="1" class="mono font-bold">
            </div>
            <div class="field">
              <label>ملاحظات (اختياري)</label>
              <input type="text" id="newCompNotes" placeholder="ملاحظة...">
            </div>
            <button class="btn btn-primary btn-sm" id="addNewCompBtn" style="height:36px;">
              ${getSvgIcon('plus', 14)} إضافة
            </button>
          </div>
        </div>

        <!-- Current Components List -->
        <div style="flex:1;overflow-y:auto;border:1px solid var(--line);border-radius:4px;margin-bottom:12px;">
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead style="position:sticky;top:0;background:var(--paper2);z-index:2;">
              <tr>
                <th style="padding:8px 10px;text-align:right;">اسم المكون</th>
                <th style="padding:8px 10px;text-align:center;width:90px;">الكمية المطلوبة</th>
                <th style="padding:8px 10px;text-align:center;width:100px;">تكلفة الوحدة</th>
                <th style="padding:8px 10px;text-align:center;width:110px;">إجمالي التكلفة</th>
                <th style="padding:8px 10px;text-align:center;width:60px;">حذف</th>
              </tr>
            </thead>
            <tbody>
              ${currentComponents.length === 0 ? `
                <tr><td colspan="5" style="text-align:center;padding:24px;color:var(--ink-secondary);">لا توجد مكونات مرتبطة بهذا الطقم بعد. استخدم النموذج أعلاه لإضافة مكونات.</td></tr>
              ` : currentComponents.map(comp => {
                const compInv = (state.inventory || []).find(x => String(x.ID) === String(comp.ComponentItemID));
                const unitCost = compInv ? Number(compInv.PurchasePrice || 0) : 0;
                const totCost = unitCost * Number(comp.Quantity || 1);
                return `
                  <tr style="border-bottom:1px solid var(--line);">
                    <td style="padding:8px 10px;"><b>${escapeHtml(comp.ComponentName || (compInv ? compInv.Name : comp.ComponentItemID))}</b></td>
                    <td style="padding:8px 10px;text-align:center;" class="mono font-bold">× ${comp.Quantity || 1}</td>
                    <td style="padding:8px 10px;text-align:center;" class="mono">${unitCost.toLocaleString()} ج.م</td>
                    <td style="padding:8px 10px;text-align:center;" class="mono font-bold" style="color:var(--primary);">${totCost.toLocaleString()} ج.م</td>
                    <td style="padding:8px 10px;text-align:center;">
                      <button type="button" class="btn btn-ghost btn-xs remove-comp-btn" data-comp-id="${escapeHtml(comp.ID)}" style="color:var(--red);" title="حذف">&times;</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:flex-end;border-top:1px solid var(--line);padding-top:12px;">
          <button class="btn btn-primary" id="finishBundleModalBtn">تم وإغلاق</button>
        </div>
      </div>
    `;

    overlay.querySelector('#closeBundleModal').onclick = () => { overlay.remove(); refreshInventorySectionOrTab(); };
    overlay.querySelector('#finishBundleModalBtn').onclick = () => { overlay.remove(); refreshInventorySectionOrTab(); };

    overlay.querySelector('#addNewCompBtn').onclick = async () => {
      const cItemId = overlay.querySelector('#newCompItemId').value;
      const cQty = Number(overlay.querySelector('#newCompQty').value || 0);
      const cNotes = overlay.querySelector('#newCompNotes').value.trim();

      if(!cItemId){ showToast('يرجى اختيار الصنف المكون', 'error'); return; }
      if(cQty <= 0){ showToast('الكمية يجب أن تكون أكبر من صفر', 'error'); return; }
      if(_invCheckBomCycle(parentItem.ID, cItemId)){
        showToast('لا يمكن إضافة هذا المكون لأنه ينشئ حلقة دائرية في شجرة الـ BOM', 'error');
        return;
      }

      const cInv = (state.inventory || []).find(x => String(x.ID) === cItemId);
      const compObj = {
        BundleItemID: parentItem.ID,
        ComponentItemID: cItemId,
        ComponentName: cInv ? cInv.Name : '',
        Quantity: cQty,
        Notes: cNotes
      };

      try {
        const res = await saveBundleItemRemote(compObj);
        if(res && res.ok === false && !_invIsQueued(res)){
          throw new Error(res.error || 'تعذر حفظ المكون');
        }
        showToast(_invIsQueued(res) ? `حُفظ (${compObj.ComponentName}) في طابور المزامنة` : `تمت إضافة (${compObj.ComponentName}) إلى الطقم`, _invIsQueued(res) ? 'warning' : 'success');
        renderInner();
      } catch(err){
        showToast('خطأ أثناء إضافة المكون: ' + err.message, 'error');
      }
    };

    overlay.querySelectorAll('.remove-comp-btn').forEach(btn => {
      btn.onclick = async () => {
        const ok = await openConfirmModal({
          title: 'حذف مكون من الطقم',
          message: 'هل تريد حذف هذا المكون من الطقم؟',
          confirmText: 'حذف المكون',
          cancelText: 'إلغاء',
          confirmClass: 'btn-danger'
        });
        if(!ok) return;
        try {
          await deleteBundleItemRemote(btn.dataset.compId);
          showToast('تم حذف المكون', 'info');
          renderInner();
        } catch(err){
          showToast('خطأ أثناء حذف المكون: ' + err.message, 'error');
        }
      };
    });
  }

  renderInner();
  document.body.appendChild(overlay);
}

/* ============================================================
   Purchase Returns Views (U12)
   ============================================================ */
function renderPurchaseReturns(main){
  const returns = state.purchaseReturns || [];

  let totalReturnsAmt = 0;
  returns.forEach(r => totalReturnsAmt += Number(r.Total || 0));

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">${getSvgIcon('refresh', 20)} مرتجعات المشتريات إلى الموردين (Purchase Returns)</h2>
        <div class="subtitle">إعادة بضاعة تالفة أو غير مطابقة إلى المورد، خصم المخزون، واسترداد النقدية أو تسوية حساب المورد</div>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-ghost btn-sm" id="refreshPRBtn">${getSvgIcon('refresh', 14)} تحديث</button>
        <button class="btn btn-primary btn-sm" id="newPurchaseReturnBtn">${getSvgIcon('plus', 14)} تسجيل مرتجع مشتريات جديد</button>
      </div>
    </div>

    <!-- KPIs Row -->
    <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px;margin-bottom:14px;">
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">إجمالي عمليات المرتجع</div>
        <div style="font-size:22px;font-weight:900;color:var(--ink);">${returns.length.toLocaleString()} عملية</div>
      </div>
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">إجمالي مبالغ المرتجعات المستردة</div>
        <div style="font-size:22px;font-weight:900;color:var(--red);">${totalReturnsAmt.toLocaleString()} ج.م</div>
      </div>
      <div class="card" style="padding:12px 14px;background:var(--paper2);border:1px solid var(--line);">
        <div style="font-size:11.5px;color:var(--ink-secondary);">آخر مرتجع مشتريات</div>
        <div style="font-size:14px;font-weight:800;color:var(--ink);margin-top:6px;">
          ${returns.length > 0 ? `${cleanDate(returns[0].Date)} (${returns[0].ReturnNumber})` : 'لا يوجد مرتجعات'}
        </div>
      </div>
    </div>

    <!-- Returns Table -->
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 style="margin:0;font-size:14px;font-weight:800;">سجل مرتجعات المشتريات</h3>
      </div>
      ${returns.length === 0 ? `
        <div class="empty">
          لا توجد مرتجعات مشتريات مسجلة بعد.<br>
          اضغط على <b>"تسجيل مرتجع مشتريات جديد"</b> لإرجاع بضاعة إلى مورد.
        </div>
      ` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:140px;">رقم المرتجع</th>
                <th style="width:110px;">التاريخ</th>
                <th style="width:160px;">المورد</th>
                <th style="min-width:220px;">الأصناف المرتجعة</th>
                <th style="width:120px;text-align:center;">إجمالي المبلغ</th>
                <th style="width:130px;text-align:center;">طريقة الرد</th>
                <th style="width:110px;">المسجل</th>
              </tr>
            </thead>
            <tbody>
              ${returns.map(r => {
                const methodBadge = (r.RefundMethod === 'نقدي') 
                  ? '<span class="badge" style="background:#ecfdf5;color:#047857;font-weight:700;">نقدي (خزينة)</span>'
                  : ((r.RefundMethod === 'بنكي' || r.RefundMethod === 'شبكة')
                    ? '<span class="badge" style="background:#eff6ff;color:#1d4ed8;font-weight:700;">بنكي / محفظة</span>'
                    : '<span class="badge" style="background:#fef3c7;color:#92400e;font-weight:700;">خصم رصيد مورد</span>');

                return `
                  <tr>
                    <td><span class="mono font-bold" style="color:var(--primary);">${escapeHtml(r.ReturnNumber||r.ID)}</span></td>
                    <td>${cleanDate(r.Date)}</td>
                    <td><b>${escapeHtml(r.SupplierName||'')}</b></td>
                    <td style="font-size:12px;color:var(--ink-secondary);">${escapeHtml(r.ItemsSummary||'')}</td>
                    <td style="text-align:center;" class="mono font-bold" style="color:var(--red);">
                      ${Number(r.Total||0).toLocaleString()} ج.م
                    </td>
                    <td style="text-align:center;">${methodBadge}</td>
                    <td style="font-size:12px;">${escapeHtml(r.By||'')}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>
  `;

  const newBtn = document.getElementById('newPurchaseReturnBtn');
  if(newBtn) newBtn.onclick = () => openPurchaseReturnModal();

  const refBtn = document.getElementById('refreshPRBtn');
  if(refBtn) refBtn.onclick = async () => {
    refBtn.disabled = true; refBtn.textContent = 'جارٍ التحديث...';
    await loadPurchaseReturns();
    renderPurchaseReturns(main);
  };
}

function openPurchaseReturnModal(optionalPurchase = null){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  function _getPurchaseItems(pur){
    if(!pur) return [];
    let raw = pur.Items || [];
    if(!raw.length && pur.ItemsJSON){
      raw = (typeof window !== 'undefined' && typeof window.tryParseJsonArray === 'function')
        ? window.tryParseJsonArray(pur.ItemsJSON)
        : (function(){ try { const x = JSON.parse(pur.ItemsJSON); return Array.isArray(x)?x:[]; } catch(e){ console.warn('[openPurchaseReturnModal] parse error:', e); return []; } })();
    }
    return raw.map(it => {
      const id = it.itemId || it.ItemID || '';
      const inv = (state.inventory || []).find(x => String(x.ID) === String(id));
      const origQty = Number(it.qty || it.Qty || 0);
      // Subtract previously returned qty against this purchase
      const prevRet = (state.purchaseReturns || []).filter(r => String(r.PurchaseID) === String(pur.ID)).reduce((s, r) => {
        let rItems = [];
        try { rItems = typeof r.ItemsJSON === 'string' ? JSON.parse(r.ItemsJSON || '[]') : (r.Items || []); } catch(e){ console.warn('[openPurchaseReturnModal] invalid ItemsJSON:', e); }
        return s + (Array.isArray(rItems) ? rItems.filter(ri => String(ri.itemId) === String(id)).reduce((a, ri) => a + Number(ri.qty || 0), 0) : 0);
      }, 0);
      const maxRet = Math.max(0, _invRound2(origQty - prevRet));
      return {
        itemId: id,
        itemName: it.name || it.Name || (inv ? inv.Name : ''),
        qty: maxRet > 0 ? Math.min(maxRet, Number(inv ? inv.Quantity : maxRet)) : 0,
        maxPoQty: maxRet,
        price: Number(it.purchasePrice != null ? it.purchasePrice : (it.price != null ? it.price : (inv ? inv.PurchasePrice : 0)))
      };
    }).filter(x => x.itemId && x.maxPoQty > 0);
  }

  let selectedPurchaseId = optionalPurchase ? String(optionalPurchase.ID) : '';
  let selectedSupplier = optionalPurchase ? (optionalPurchase.Supplier || '') : '';
  let selectedDate = _invToday();
  let selectedMethod = 'نقدي';
  let enteredNotes = '';
  let linkedTaxRatio = 0;

  if(optionalPurchase && Number(optionalPurchase.TaxAmount || 0) > 0 && Number(optionalPurchase.Total || 0) > 0){
    const sub = Math.max(0.01, Number(optionalPurchase.Total) - Number(optionalPurchase.TaxAmount));
    linkedTaxRatio = Number(optionalPurchase.TaxAmount) / sub;
  }

  let returnItems = optionalPurchase ? _getPurchaseItems(optionalPurchase) : [];
  if(!returnItems.length){
    returnItems = [{ itemId: '', itemName: '', qty: 1, price: 0, maxPoQty: null }];
  }

  function renderInner(){
    const subtotal = _invRound2(returnItems.reduce((acc, it) => acc + (Number(it.qty||0) * Number(it.price||0)), 0));
    const estTax = linkedTaxRatio > 0 ? _invRound2(subtotal * linkedTaxRatio) : 0;
    const grandTotal = _invRound2(subtotal + estTax);

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:740px;max-height:90vh;display:flex;flex-direction:column;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:16px;font-weight:900;">
            تسجيل مرتجع مشتريات إلى مورد (Return to Supplier)
          </h3>
          <button class="btn btn-ghost btn-xs" id="closePRModal" aria-label="إغلاق">&times; إغلاق</button>
        </div>

        <div class="grid3" style="gap:10px;margin-bottom:12px;">
          <div class="field">
            <label>المورد *</label>
            <select id="prSupplierSelect">
              <option value="">-- اختر المورد --</option>
              ${(state.suppliers || []).map(s => `<option value="${escapeHtml(s.Name)}" ${selectedSupplier === s.Name ? 'selected' : ''}>${escapeHtml(s.Name)} ${s.Phone ? `(${escapeHtml(s.Phone)})` : ''}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>فاتورة الشراء الأصلية (اختياري)</label>
            <select id="prPurchaseSelect">
              <option value="">-- بدون ربط بفاتورة شراء محددة --</option>
              ${(state.purchases || []).map(p => `<option value="${escapeHtml(p.ID)}" ${selectedPurchaseId === String(p.ID) ? 'selected' : ''}>${escapeHtml(p.ID)} - ${cleanDate(p.Date)} - ${escapeHtml(p.Supplier||'')} (${Number(p.Total||0).toLocaleString()} ج.م)</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>تاريخ المرتجع</label>
            <input type="date" id="prDateInput" value="${escapeHtml(selectedDate)}">
          </div>
        </div>

        <div class="grid2" style="gap:10px;margin-bottom:14px;">
          <div class="field">
            <label>طريقة استرداد القيمة *</label>
            <select id="prRefundMethod">
              <option value="نقدي" ${selectedMethod==='نقدي'?'selected':''}>نقدي (رد للخزينة الرئيسية 1101)</option>
              <option value="بنكي" ${selectedMethod==='بنكي'?'selected':''}>بنكي / محفظة إلكترونية (1102)</option>
              <option value="آجل" ${selectedMethod==='آجل'?'selected':''}>خصم من رصيد المورد / آجل (2101)</option>
            </select>
          </div>
          <div class="field">
            <label>ملاحظات وسبب الارتجاع</label>
            <input type="text" id="prNotesInput" value="${escapeHtml(enteredNotes)}" placeholder="تلف بالبضاعة، خطأ في المواصفات...">
          </div>
        </div>

        <!-- Items Table -->
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <h4 style="margin:0;font-size:13px;font-weight:800;">الأصناف المرتجعة من المخزن</h4>
          <button type="button" class="btn btn-ghost btn-xs" id="addPrItemRowBtn">
            ${getSvgIcon('plus', 13)} إضافة صنف آخر
          </button>
        </div>

        <div style="flex:1;overflow-y:auto;border:1px solid var(--line);border-radius:4px;margin-bottom:12px;">
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead style="position:sticky;top:0;background:var(--paper2);z-index:2;">
              <tr>
                <th style="padding:6px 8px;text-align:right;">الصنف</th>
                <th style="padding:6px 8px;text-align:center;width:105px;">الكمية</th>
                <th style="padding:6px 8px;text-align:center;width:110px;">سعر الوحدة</th>
                <th style="padding:6px 8px;text-align:center;width:120px;">الإجمالي</th>
                <th style="padding:6px 8px;text-align:center;width:50px;">حذف</th>
              </tr>
            </thead>
            <tbody>
              ${returnItems.map((it, idx) => {
                const invObj = (state.inventory || []).find(x => String(x.ID) === String(it.itemId));
                const maxStock = invObj ? Number(invObj.Quantity || 0) : null;
                const effectiveMax = (it.maxPoQty != null && maxStock != null) ? Math.min(it.maxPoQty, maxStock) : (it.maxPoQty != null ? it.maxPoQty : maxStock);
                return `
                <tr style="border-bottom:1px solid var(--line);">
                  <td style="padding:6px 8px;">
                    <select class="pr-item-sel" data-idx="${idx}" style="width:100%;padding:4px;font-size:12px;">
                      <option value="">-- اختر الصنف --</option>
                      ${(state.inventory || []).map(inv => `
                        <option value="${escapeHtml(inv.ID)}" ${String(it.itemId)===String(inv.ID)?'selected':''}>${escapeHtml(inv.Name)} (رصيد: ${inv.Quantity||0})</option>
                      `).join('')}
                    </select>
                    ${effectiveMax != null ? `<div style="font-size:10px;color:var(--ink-secondary);margin-top:2px;">الحد الأقصى المتاح للمرتجع: <b>${effectiveMax}</b></div>` : ''}
                  </td>
                  <td style="padding:6px 8px;text-align:center;">
                    <input type="number" min="0.01" step="any" ${effectiveMax != null ? `max="${effectiveMax}"` : ''} class="pr-qty-inp mono font-bold" data-idx="${idx}" value="${it.qty}" style="width:72px;text-align:center;padding:3px;">
                  </td>
                  <td style="padding:6px 8px;text-align:center;">
                    <input type="number" min="0" step="any" class="pr-price-inp mono" data-idx="${idx}" value="${it.price||0}" style="width:85px;text-align:center;padding:3px;">
                  </td>
                  <td style="padding:6px 8px;text-align:center;color:var(--red);" class="mono font-bold">
                    ${_invRound2((it.qty||0) * (it.price||0)).toLocaleString()} ج.م
                  </td>
                  <td style="padding:6px 8px;text-align:center;">
                    ${returnItems.length > 1 ? `
                      <button type="button" class="btn btn-ghost btn-xs del-pr-row" data-idx="${idx}" style="color:var(--red);">&times;</button>
                    ` : ''}
                  </td>
                </tr>
              `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <!-- Total Summary Footer -->
        <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding-top:12px;">
          <div>
            <span style="font-size:12px;color:var(--ink-secondary);">إجمالي قيمة المرتجع${estTax > 0 ? ` (شامل ضريبة مدخلات ${estTax.toLocaleString()} ج.م)` : ''}:</span>
            <span class="mono font-bold" style="font-size:17px;color:var(--red);margin-right:6px;">
              ${grandTotal.toLocaleString()} ج.م
            </span>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-ghost" id="cancelPRModalBtn">إلغاء</button>
            <button class="btn btn-primary" id="savePRModalBtn">
              ${getSvgIcon('check', 14)} حفظ وترحيل المرتجع
            </button>
          </div>
        </div>
      </div>
    `;

    overlay.querySelector('#closePRModal').onclick = () => overlay.remove();
    overlay.querySelector('#cancelPRModalBtn').onclick = () => overlay.remove();

    overlay.querySelector('#prSupplierSelect').onchange = (e) => { selectedSupplier = e.target.value; };
    overlay.querySelector('#prDateInput').onchange = (e) => { selectedDate = e.target.value; };
    overlay.querySelector('#prRefundMethod').onchange = (e) => { selectedMethod = e.target.value; };
    overlay.querySelector('#prNotesInput').oninput = (e) => { enteredNotes = e.target.value; };

    overlay.querySelector('#prPurchaseSelect').onchange = (e) => {
      selectedPurchaseId = e.target.value;
      const pur = (state.purchases || []).find(p => String(p.ID) === selectedPurchaseId);
      if(pur){
        if(pur.Supplier) selectedSupplier = pur.Supplier;
        if(Number(pur.TaxAmount || 0) > 0 && Number(pur.Total || 0) > 0){
          const sub = Math.max(0.01, Number(pur.Total) - Number(pur.TaxAmount));
          linkedTaxRatio = Number(pur.TaxAmount) / sub;
        } else {
          linkedTaxRatio = 0;
        }
        const prefilled = _getPurchaseItems(pur);
        if(prefilled.length > 0) returnItems = prefilled;
      } else {
        linkedTaxRatio = 0;
      }
      renderInner();
    };

    overlay.querySelector('#addPrItemRowBtn').onclick = () => {
      returnItems.push({ itemId: '', itemName: '', qty: 1, price: 0, maxPoQty: null });
      renderInner();
    };

    overlay.querySelectorAll('.pr-item-sel').forEach(sel => {
      sel.onchange = () => {
        const idx = Number(sel.dataset.idx);
        const inv = (state.inventory || []).find(x => String(x.ID) === sel.value);
        if(inv){
          returnItems[idx].itemId = inv.ID;
          returnItems[idx].itemName = inv.Name;
          returnItems[idx].price = Number(inv.PurchasePrice || 0);
          returnItems[idx].maxPoQty = null;
        }
        renderInner();
      };
    });

    overlay.querySelectorAll('.pr-qty-inp').forEach(inp => {
      inp.onchange = () => {
        const idx = Number(inp.dataset.idx);
        const val = parseFloat(inp.value);
        returnItems[idx].qty = Number.isFinite(val) && val > 0 ? val : 0.01;
        renderInner();
      };
    });

    overlay.querySelectorAll('.pr-price-inp').forEach(inp => {
      inp.onchange = () => {
        const idx = Number(inp.dataset.idx);
        const val = parseFloat(inp.value);
        returnItems[idx].price = Number.isFinite(val) && val >= 0 ? val : 0;
        renderInner();
      };
    });

    overlay.querySelectorAll('.del-pr-row').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.idx);
        returnItems.splice(idx, 1);
        renderInner();
      };
    });

    overlay.querySelector('#savePRModalBtn').onclick = async () => {
      const supName = (overlay.querySelector('#prSupplierSelect').value || '').trim();
      if(!supName){ showToast('يرجى اختيار المورد', 'error'); return; }

      const validItems = returnItems.filter(it => it.itemId && Number(it.qty) > 0);
      if(!validItems.length){ showToast('يرجى اختيار صنف واحد على الأقل للمرتجع', 'error'); return; }

      // Validate stock & linked PO remaining qty
      for(const it of validItems){
        const inv = (state.inventory || []).find(x => String(x.ID) === String(it.itemId));
        const stock = inv ? Number(inv.Quantity || 0) : 0;
        if(Number(it.qty) > stock + 0.0001){
          showToast(`الكمية المرتجعة من "${it.itemName}" (${it.qty}) تتجاوز الرصيد المتاح بالمخزن (${stock})`, 'error');
          return;
        }
        if(it.maxPoQty != null && Number(it.qty) > it.maxPoQty + 0.0001){
          showToast(`الكمية المرتجعة من "${it.itemName}" (${it.qty}) تتجاوز المتبقي من فاتورة الشراء (${it.maxPoQty})`, 'error');
          return;
        }
      }

      const supObj = (state.suppliers || []).find(s => s.Name === supName);
      const subAmt = _invRound2(validItems.reduce((acc, it) => acc + (Number(it.qty) * Number(it.price)), 0));
      const taxAmt = linkedTaxRatio > 0 ? _invRound2(subAmt * linkedTaxRatio) : 0;
      const totalAmt = _invRound2(subAmt + taxAmt);
      const method = overlay.querySelector('#prRefundMethod').value;
      const purId = overlay.querySelector('#prPurchaseSelect').value;
      const date = overlay.querySelector('#prDateInput').value || _invToday();
      const notes = overlay.querySelector('#prNotesInput').value.trim();

      const itemsSummary = validItems.map(it => `${it.itemName} × ${it.qty}`).join('، ');

      const pret = {
        PurchaseID: purId || '',
        SupplierID: supObj ? supObj.ID : '',
        SupplierName: supName,
        Date: date,
        ItemsSummary: itemsSummary,
        Total: totalAmt,
        TaxAmount: taxAmt,
        RefundMethod: method,
        Notes: notes
      };

      const saveBtn = overlay.querySelector('#savePRModalBtn');
      saveBtn.disabled = true;
      saveBtn.textContent = 'جارٍ الحفظ والترحيل...';

      // Snapshot for rollback on hard server error
      const invBackup = JSON.parse(JSON.stringify(state.inventory || []));
      const prBackup = JSON.parse(JSON.stringify(state.purchaseReturns || []));
      const supBackup = JSON.parse(JSON.stringify(state.suppliers || []));
      const jeBackup = JSON.parse(JSON.stringify(state.journalEntries || []));

      try {
        const res = await savePurchaseReturnRemote(pret, validItems);
        if(res && res.ok === false && !_invIsQueued(res)){
          throw new Error(res.error || 'فشل تسجيل مرتجع المشتريات على الخادم');
        }
        if(_invIsQueued(res)){
          showToast('تم حفظ مرتجع المشتريات في طابور المزامنة', 'warning');
        } else {
          showToast('تم تسجيل وترحيل مرتجع المشتريات بنجاح', 'success');
        }
        playNotificationChime();
        overlay.remove();
        refreshInventorySectionOrTab();
      } catch(err){
        state.inventory = invBackup; setCache('inventory', state.inventory);
        state.purchaseReturns = prBackup; setCache('purchase_returns', state.purchaseReturns);
        state.suppliers = supBackup; setCache('suppliers', state.suppliers);
        state.journalEntries = jeBackup; setCache('journal', state.journalEntries);
        showToast('خطأ أثناء حفظ المرتجع (تم التراجع محلياً): ' + ((err && err.message) || err), 'error');
        saveBtn.disabled = false;
        saveBtn.textContent = 'حفظ وترحيل المرتجع';
      }
    };
  }

  renderInner();
  document.body.appendChild(overlay);
}
