/* ---------------- Finance Section ---------------- */
function renderFinanceSectionApp(app){
  if(!canUserAccessSection('finance')){
    showToast('ليس لديك صلاحية للوصول إلى القسم المالي والمحاسبي', 'error');
    state.currentSection = null;
    return render();
  }
  if(!state.financeTab) state.financeTab = 'overview';
  if(state.financeTab === 'users' && !canUserAccessSection('users')) state.financeTab = 'overview';
  if(state.financeTab === 'daily' && !canUserAccessSection('daily')) state.financeTab = 'overview';
  if(state.financeTab === 'cashdrawer' && !canUserAccessSection('cashdrawer')) state.financeTab = 'overview';

  app.innerHTML = `
    <div class="sidebar">
      ${brandHtml("القسم المالي والمحاسبي")}
      ${sectionSwitcherHtml()}
      <div class="sidebar-nav-wrap">
        <div class="nav-section">التقارير والمؤشرات المالية</div>
        <div class="nav-item ${state.financeTab==='overview'?'active':''}" data-fintab="overview">
          <span class="nav-item-icon">${getSvgIcon("chart", 16)}</span><span>نظرة مالية عامة</span>
        </div>
        <div class="nav-item ${state.financeTab==='income'?'active':''}" data-fintab="income">
          <span class="nav-item-icon">${getSvgIcon("trendUp", 16)}</span><span>تقرير الدخل والأرباح</span>
        </div>
        <div class="nav-item ${state.financeTab==='trialbalance'?'active':''}" data-fintab="trialbalance">
          <span class="nav-item-icon">${getSvgIcon("scale", 16)}</span><span>ميزان المراجعة العام</span>
        </div>

        <div class="nav-section">دفاتر المحاسبة والخزينة</div>
        ${canUserAccessSection('daily') ? `
          <div class="nav-item ${state.financeTab==='daily'?'active':''}" data-fintab="daily">
            <span class="nav-item-icon">${getSvgIcon("daily", 16)}</span><span>دفتر اليومية العامة</span>
          </div>
        ` : ''}
        ${canUserAccessSection('cashdrawer') ? `
          <div class="nav-item ${state.financeTab==='cashdrawer'?'active':''}" data-fintab="cashdrawer">
            <span class="nav-item-icon">${getSvgIcon("cashdrawer", 16)}</span><span>حركة الخزينة والدرج</span>
          </div>
        ` : ''}
        ${canUserAccessSection('invoices') ? `
          <div class="nav-item ${state.financeTab==='invoices'?'active':''}" data-fintab="invoices">
            <span class="nav-item-icon">${getSvgIcon("invoices", 16)}</span><span>الفواتير وعروض الأسعار</span>
          </div>
        ` : ''}
        <div class="nav-item ${state.financeTab==='accounts'?'active':''}" data-fintab="accounts">
          <span class="nav-item-icon">${getSvgIcon("folder", 16)}</span><span>شجرة الحسابات والدليل</span>
        </div>
        <div class="nav-item ${state.financeTab==='journal'?'active':''}" data-fintab="journal">
          <span class="nav-item-icon">${getSvgIcon("fileText", 16)}</span><span>دفتر القيود اليومية</span>
        </div>

        <div class="nav-section">الموارد البشرية والرواتب</div>
        <div class="nav-item ${state.financeTab==='advances'?'active':''}" data-fintab="advances">
          <span class="nav-item-icon">${getSvgIcon("creditCard", 16)}</span><span>سلف ومشتريات الموظفين</span>
        </div>
        <div class="nav-item ${state.financeTab==='payroll'?'active':''}" data-fintab="payroll">
          <span class="nav-item-icon">${getSvgIcon("checkCircle", 16)}</span><span>مسير وصرف الرواتب</span>
        </div>

        <div class="nav-section">المكافآت والتهيئة</div>
        <div class="nav-item ${state.financeTab==='bonus'?'active':''}" data-fintab="bonus">
          <span class="nav-item-icon">${getSvgIcon("tag", 16)}</span><span>مكافآت ونسب الفنيين</span>
        </div>
        ${canUserAccessSection('users') ? `
          <div class="nav-item ${state.financeTab==='users'?'active':''}" data-fintab="users">
            <span class="nav-item-icon">${getSvgIcon("users", 16)}</span><span>المستخدمين والصلاحيات</span>
          </div>
        ` : ''}
        ${canUserAccessSection('settings') ? `
          <div class="nav-item" id="finToSettingsNav">
            <span class="nav-item-icon">${getSvgIcon("settings", 16)}</span><span>مركز الإعدادات</span>
          </div>
        ` : ''}
      </div>
      ${sidebarFootHtml()}
    </div>
    <main id="main"></main>
  `;
  const sw = document.getElementById('switchSectionBtn');
  if(sw) sw.onclick = ()=>{ state.currentSection = null; render(); };
  attachSidebarHandlers();

  document.querySelectorAll('[data-fintab]').forEach(el=>{
    el.onclick = ()=>{
      state.financeTab = el.dataset.fintab;
      if(state.financeTab === 'advances') state.hrTab = 'advances';
      else if(state.financeTab === 'payroll') state.hrTab = 'payroll';
      renderFinanceSectionApp(app);
    };
  });

  const fSet = document.getElementById('finToSettingsNav');
  if(fSet) fSet.onclick = ()=>{ state.currentSection = 'settings'; render(); };

  const main = document.getElementById('main');
  if(state.financeTab==='overview') renderFinanceOverview(main);
  else if((state.financeTab==='daily' || state.financeTab==='expenses') && canUserAccessSection('daily')) renderDailyJournalPage(main);
  else if(state.financeTab==='cashdrawer' && canUserAccessSection('cashdrawer')) renderCashDrawerPage(main);
  else if(state.financeTab==='invoices') renderInvoicesPage(main);
  else if(state.financeTab==='accounts') renderChartOfAccounts(main);
  else if(state.financeTab==='journal') renderJournalEntries(main);
  else if(state.financeTab==='trialbalance') renderTrialBalance(main);
  else if(state.financeTab==='income') renderFinanceReportPage(main);
  else if(state.financeTab==='advances' || state.financeTab==='payroll') {
    if(state.financeTab === 'payroll') state.hrTab = 'payroll';
    else if(!state.hrTab) state.hrTab = 'advances';
    if(typeof renderEmployeeAdvancesPage === 'function') renderEmployeeAdvancesPage(main);
  }
  else if(state.financeTab==='users' && canUserAccessSection('users')) renderUsersManagementPage(main);
  else renderBonusPage(main);
}

function _coaEsc(v){
  return (typeof escapeHtml === 'function') ? escapeHtml(String(v == null ? '' : v)) : String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function _coaCsvCell(v){
  if(typeof csvSafe === 'function') return csvSafe(v);
  const s = String(v == null ? '' : v);
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function _coaParseLines(je){
  if(!je) return [];
  if(Array.isArray(je.Lines)) return je.Lines;
  if(typeof tryParseJsonArray === 'function') return tryParseJsonArray(je.LinesJSON);
  try {
    const parsed = JSON.parse(je.LinesJSON || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch(e){
    console.warn('[COA] Failed to parse LinesJSON:', je.ID || je.EntryNumber, e);
    return [];
  }
}

function _coaAccountHasJournalLines(code){
  const target = String(code || '').trim();
  return (state.journalEntries || []).some(je =>
    _coaParseLines(je).some(l => String(l.AccountCode || '').trim() === target)
  );
}

function renderFinanceOverview(main){
  // Source KPIs strictly from the General Ledger (Single Source of Truth)
  let totalRevenue = 0;
  let totalExpenses = 0;
  let netProfit = 0;
  let isBalanced = true;

  if(typeof getIncomeStatementData === 'function'){
    const isData = getIncomeStatementData('2000-01-01', '2099-12-31');
    totalRevenue = Number(isData.totalRevenue || 0);
    totalExpenses = Number((isData.totalCOGS || 0) + (isData.totalOperatingExpenses || 0));
    netProfit = Number(isData.netOperatingProfit || 0);
    isBalanced = Boolean(isData.isLedgerBalanced);
  } else {
    const revStats = getAccountStats('4');
    const expStats = getAccountStats('5');
    totalRevenue = Number(revStats.netBalance || 0);
    totalExpenses = Number(expStats.netBalance || 0);
    netProfit = totalRevenue - totalExpenses;
  }

  const cashBal = Number((getAccountStats('1101') || {}).netBalance || 0);
  const bankBal = Number((getAccountStats('1102') || {}).netBalance || 0);
  const arBal = Number((getAccountStats('1103') || {}).netBalance || 0);
  const apBal = Number((getAccountStats('2101') || {}).netBalance || 0);
  const maintRevBal = Number((getAccountStats('4101') || {}).netBalance || 0);
  const salesRevBal = Number((getAccountStats('4102') || {}).netBalance || 0);
  const inputVatBal = Number((getAccountStats('1105') || {}).netBalance || 0);
  const outputVatBal = Number((getAccountStats('2104') || {}).netBalance || 0);
  const netVatBal = (typeof round2 === 'function') ? round2(outputVatBal - inputVatBal) : Math.round((outputVatBal - inputVatBal) * 100) / 100;

  const maintenanceDue = (state.receipts || []).reduce((s, r) => {
    const rem = (typeof getReceiptRemaining === 'function')
      ? Number(getReceiptRemaining(r) || 0)
      : Math.max(0, Number(r.cost || 0) + Number(r.partsCost || 0) + Number(r.otherAccountAmount || 0) - Number(r.deposit || 0) + Number(r.refunded || 0));
    return s + Math.max(0, rem);
  }, 0);

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">${getSvgIcon("chart", 22)} لوحة المحاسبة والنظرة المالية العامة</h2>
        <div class="subtitle" style="font-size:12px;color:var(--ink-secondary);">أرصدة مستخرجة مباشرة من دفتر الأستاذ العام (General Ledger)</div>
      </div>
      <span class="status-badge ${isBalanced ? 'st-done' : 'st-warning'}">${isBalanced ? 'الدفتر متزن' : 'يحتاج مراجعة اتزان'}</span>
    </div>

    <div class="stat-grid">
      <div class="stat-card green"><div class="num mono">${totalRevenue.toLocaleString()} ج.م</div><div class="lbl">إجمالي الإيرادات (ح/ 4)</div></div>
      <div class="stat-card red"><div class="num mono">${totalExpenses.toLocaleString()} ج.م</div><div class="lbl">إجمالي التكاليف والمصروفات (ح/ 5)</div></div>
      <div class="stat-card purple"><div class="num mono" style="color:${netProfit>=0?'inherit':'var(--red)'};">${netProfit.toLocaleString()} ج.م</div><div class="lbl">صافي الأرباح (من دفتر الأستاذ)</div></div>
      <div class="stat-card amber"><div class="num mono">${maintenanceDue.toLocaleString()} ج.م</div><div class="lbl">مستحقات متبقية على إيصالات الصيانة</div></div>
    </div>

    <!-- Odoo 20 Journal Cards -->
    <div class="odoo-journal-cards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-bottom:16px;">
      <div class="card odoo-journal-card" style="padding:14px;border-top:3px solid #059669;margin:0;">
        <div style="font-size:12px;font-weight:800;color:#047857;">الخزينة النقدية (1101)</div>
        <div class="mono font-bold" style="font-size:18px;margin:6px 0;">${cashBal.toLocaleString()} ج.م</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${canUserAccessSection('cashdrawer') ? `<button class="btn btn-xs btn-ghost" onclick="state.financeTab='cashdrawer';renderFinanceSectionApp(document.getElementById('app'));">حركة الدرج</button>` : ''}
          <button class="btn btn-xs btn-primary" onclick="if(typeof openRecordTransactionModal==='function')openRecordTransactionModal('in');">تسجيل حركة</button>
        </div>
      </div>
      <div class="card odoo-journal-card" style="padding:14px;border-top:3px solid #2563eb;margin:0;">
        <div style="font-size:12px;font-weight:800;color:#1d4ed8;">البنك وإنستاباي (1102)</div>
        <div class="mono font-bold" style="font-size:18px;margin:6px 0;">${bankBal.toLocaleString()} ج.م</div>
        <button class="btn btn-xs btn-ghost" onclick="state.financeTab='accounts';state.accountSearchQuery='1102';renderFinanceSectionApp(document.getElementById('app'));">كشف الحساب</button>
      </div>
      <div class="card odoo-journal-card" style="padding:14px;border-top:3px solid #7c3aed;margin:0;">
        <div style="font-size:12px;font-weight:800;color:#6d28d9;">المبيعات والفواتير (4102 / 1103)</div>
        <div class="mono font-bold" style="font-size:16px;margin:6px 0;">${salesRevBal.toLocaleString()} ج.م <span style="font-size:11px;color:var(--ink-secondary);">(مدينون: ${arBal.toLocaleString()})</span></div>
        <button class="btn btn-xs btn-ghost" onclick="state.financeTab='invoices';renderFinanceSectionApp(document.getElementById('app'));">إدارة الفواتير</button>
      </div>
      <div class="card odoo-journal-card" style="padding:14px;border-top:3px solid #ea580c;margin:0;">
        <div style="font-size:12px;font-weight:800;color:#c2410c;">المشتريات والموردون (2101)</div>
        <div class="mono font-bold" style="font-size:18px;margin:6px 0;">${apBal.toLocaleString()} ج.م</div>
        <button class="btn btn-xs btn-ghost" onclick="state.financeTab='accounts';state.accountSearchQuery='2101';renderFinanceSectionApp(document.getElementById('app'));">ذمم الموردين</button>
      </div>
      <div class="card odoo-journal-card" style="padding:14px;border-top:3px solid #0284c7;margin:0;">
        <div style="font-size:12px;font-weight:800;color:#0369a1;">الصيانة والورش (4101)</div>
        <div class="mono font-bold" style="font-size:18px;margin:6px 0;">${maintRevBal.toLocaleString()} ج.م</div>
        <button class="btn btn-xs btn-ghost" onclick="state.financeTab='income';renderFinanceSectionApp(document.getElementById('app'));">قائمة الدخل</button>
      </div>
      <div class="card odoo-journal-card" style="padding:14px;border-top:3px solid #0d9488;margin:0;">
        <div style="font-size:12px;font-weight:800;color:#0f766e;">ضريبة القيمة المضافة (1105 / 2104)</div>
        <div class="mono font-bold" style="font-size:16px;margin:6px 0;color:${netVatBal>0?'#b91c1c':'#0f766e'};">${netVatBal.toLocaleString()} ج.م</div>
        <div style="font-size:10.5px;color:var(--ink-secondary);">مخرجات: ${outputVatBal.toLocaleString()} | مدخلات: ${inputVatBal.toLocaleString()}</div>
      </div>
    </div>

    <div class="grid2">
      <div class="card">
        <h3>${getSvgIcon("folder", 16)} ملخص الحسابات الرئيسية</h3>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">
          ${['1','2','3','4','5'].map(code=>{
            const acc = (state.accounts || []).find(a=>String(a.Code)===code);
            if(!acc) return '';
            const stats = getAccountStats(code);
            return `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--paper3);border-radius:var(--radius-sm);border:1px solid var(--line);">
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="account-code mono">${_coaEsc(acc.Code)}</span>
                <b>${_coaEsc(acc.Name)}</b>
                <span class="nature-pill ${stats.nature==='مدين'?'debit':'credit'}">${_coaEsc(stats.nature)}</span>
              </div>
              <span class="mono font-bold" style="font-size:14px;color:var(--primary);">${stats.netBalance.toLocaleString()} ج.م</span>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="card">
        <h3>وصول سريع للعمليات المحاسبية</h3>
        <div style="display:flex;flex-direction:column;gap:10px;margin-top:12px;">
          <button class="btn btn-primary" onclick="state.financeTab='accounts';renderFinanceSectionApp(document.getElementById('app'));">${getSvgIcon('folder', 14)} استعراض شجرة الحسابات الكاملة</button>
          <button class="btn btn-ghost" onclick="state.financeTab='income';renderFinanceSectionApp(document.getElementById('app'));">${getSvgIcon('trendUp', 14)} تقرير الدخل والأرباح الشامل</button>
          <button class="btn btn-ghost" onclick="state.financeTab='cashdrawer';renderFinanceSectionApp(document.getElementById('app'));">${getSvgIcon('cashdrawer', 14)} حركة الخزينة والسيولة النقدية</button>
          <button class="btn btn-ghost" onclick="state.financeTab='advances';state.hrTab='advances';renderFinanceSectionApp(document.getElementById('app'));">${getSvgIcon('creditCard', 14)} سلف ومشتريات الموظفين</button>
          <button class="btn btn-ghost" onclick="state.financeTab='payroll';state.hrTab='payroll';renderFinanceSectionApp(document.getElementById('app'));">${getSvgIcon('checkCircle', 14)} مسير وصرف الرواتب الشهرية</button>
          <button class="btn btn-ghost" onclick="state.financeTab='journal';renderFinanceSectionApp(document.getElementById('app'));">${getSvgIcon('fileText', 14)} دفتر القيود اليومية (+ قيد يدوي)</button>
          <button class="btn btn-ghost" onclick="state.financeTab='trialbalance';renderFinanceSectionApp(document.getElementById('app'));">${getSvgIcon('scale', 14)} عرض ميزان المراجعة العام</button>
        </div>
      </div>
    </div>
  `;
}

/* ---------------- Chart of Accounts View ---------------- */
function renderChartOfAccounts(main){
  let searchQ = (state.accountSearchQuery||'').trim().toLowerCase();

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">${getSvgIcon("folder", 22)} شجرة ودليل الحسابات (Chart of Accounts)</h2>
              </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-ghost btn-sm" id="exportAccountsExcelBtn">${getSvgIcon("download", 14)} تصدير الدليل Excel</button>
        <button class="btn btn-ghost btn-sm" id="openOpeningBalancesBtn">${getSvgIcon("scale", 14)} الأرصدة الافتتاحية</button>
        <button class="btn btn-primary btn-sm" id="addNewAccountRootBtn">${getSvgIcon("plus", 14)} إضافة حساب جديد</button>
      </div>
    </div>

    <div class="filters-bar" style="margin-bottom:14px;">
      <input id="accSearchInput" placeholder="بحث بكود الحساب أو اسم الحساب..." value="${state.accountSearchQuery||''}" style="flex:1;">
      ${searchQ ? `<button class="btn btn-ghost btn-sm" id="clearAccSearchBtn">مسح</button>` : ''}
    </div>

    <div class="card">
      <div class="tree-wrap" id="accountsTreeMount"></div>
    </div>
  `;

  document.getElementById('addNewAccountRootBtn').onclick = ()=>openAccountModal();
  document.getElementById('exportAccountsExcelBtn').onclick = ()=>exportAccountsToExcel();
  const opBalBtn = document.getElementById('openOpeningBalancesBtn');
  if(opBalBtn) opBalBtn.onclick = ()=>openOpeningBalancesModal();
  const searchInp = document.getElementById('accSearchInput');
  searchInp.oninput = (e)=>{ state.accountSearchQuery = e.target.value; renderChartOfAccounts(main); };
  const clearBtn = document.getElementById('clearAccSearchBtn');
  if(clearBtn) clearBtn.onclick = ()=>{ state.accountSearchQuery = ''; renderChartOfAccounts(main); };

  const mount = document.getElementById('accountsTreeMount');
  renderTreeNodes(mount, searchQ);
}

function renderTreeNodes(mount, filterQ){
  const accounts = [...state.accounts].sort((a,b)=>String(a.Code).localeCompare(String(b.Code), undefined, {numeric:true}));
  
  function getLevel(code){
    const len = String(code).length;
    if(len===1) return 1;
    if(len===2) return 2;
    if(len<=4) return 3;
    return 4;
  }

  let visible = accounts;
  if(filterQ){
    visible = accounts.filter(a=>String(a.Code).includes(filterQ) || a.Name.toLowerCase().includes(filterQ));
  }

  if(!visible.length){
    mount.innerHTML = '<div class="empty">لا توجد حسابات مطابقة للبحث.</div>';
    return;
  }

  mount.innerHTML = visible.map(acc=>{
    const lvl = getLevel(acc.Code);
    const stats = getAccountStats(acc.Code);
    const hasChildren = accounts.some(a=>String(a.ParentCode)===String(acc.Code));
    const hasLines = !hasChildren && _coaAccountHasJournalLines(acc.Code);

    return `
      <div class="tree-node level-${lvl}">
        <div class="tree-node-title">
          <span style="display:inline-flex;color:var(--ink-secondary);">${lvl===1 ? getSvgIcon('folder', 14) : (hasChildren ? getSvgIcon('folder', 14) : getSvgIcon('fileText', 14))}</span>
          <span class="account-code mono">${_coaEsc(acc.Code)}</span>
          <span style="font-weight:${lvl<=2?'800':'600'};font-size:13px;color:var(--ink);">${_coaEsc(acc.Name)}</span>
          <span class="nature-pill ${stats.nature==='مدين'?'debit':'credit'}">${_coaEsc(stats.nature)}</span>
          ${acc.Description ? `<span style="font-size:11px;color:var(--ink-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px;">(${_coaEsc(acc.Description)})</span>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:12px;">
          <span class="mono font-bold" style="font-size:13.5px;color:${stats.netBalance<0?'var(--red)':'var(--ink)'};">${stats.netBalance.toLocaleString()} ج.م</span>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-xs btn-blue" data-accledger="${_coaEsc(acc.Code)}" title="كشف الحساب">${getSvgIcon('chart', 12)} كشف</button>
            <button class="btn btn-xs btn-ghost" data-accsub="${_coaEsc(acc.Code)}" title="إضافة حساب فرعي">${getSvgIcon('plus', 12)} فرعي</button>
            <button class="btn btn-xs btn-ghost" data-accedit="${_coaEsc(acc.Code)}" title="تعديل">${getSvgIcon('edit', 12)}</button>
            ${(!hasChildren && !hasLines && state.user && state.user.role==='admin') ? `<button class="btn btn-xs btn-red" data-accdel="${_coaEsc(acc.Code)}" title="حذف">${getSvgIcon('trash', 12)}</button>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');

  mount.querySelectorAll('[data-accledger]').forEach(btn=>{
    btn.onclick = ()=>{
      const acc = state.accounts.find(a=>String(a.Code)===btn.dataset.accledger);
      if(acc) openAccountLedgerModal(acc);
    };
  });
  mount.querySelectorAll('[data-accsub]').forEach(btn=>{
    btn.onclick = ()=>{ openAccountModal(btn.dataset.accsub); };
  });
  mount.querySelectorAll('[data-accedit]').forEach(btn=>{
    btn.onclick = ()=>{
      const acc = state.accounts.find(a=>String(a.Code)===btn.dataset.accedit);
      if(acc) openAccountModal(null, acc);
    };
  });
  mount.querySelectorAll('[data-accdel]').forEach(btn=>{
    btn.onclick = async ()=>{
      const code = btn.dataset.accdel;
      if(_coaAccountHasJournalLines(code)){
        showToast(`لا يمكن حذف الحساب (${code}) لوجود قيود يومية مرحّلة عليه`, 'error');
        return;
      }
      const ok = await openConfirmModal({
        title: 'حذف الحساب المالي',
        message: `هل تريد بالتأكيد حذف الحساب (${code}) من دليل الحسابات؟`,
        confirmText: 'حذف الحساب',
        confirmClass: 'btn-danger',
        icon: 'trash'
      });
      if(!ok) return;
      try{
        const res = await deleteAccountRemote(code);
        if(res && (res.queued || res.offline)){
          showToast('أُرسل طلب حذف الحساب لطابور المزامنة', 'warning');
        } else {
          showToast('تم حذف الحساب بنجاح', 'success');
        }
        renderChartOfAccounts(document.getElementById('main'));
      }catch(e){ showToast('تعذر الحذف: '+(e.message||e), 'error'); }
    };
  });
}

function openAccountModal(parentCode, editAcc){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const isEdit = !!editAcc;

  // Auto suggest next code
  let suggestedCode = '';
  let parentAcc = null;
  if(parentCode){
    parentAcc = state.accounts.find(a=>String(a.Code)===String(parentCode));
    const siblings = state.accounts.filter(a=>String(a.ParentCode)===String(parentCode));
    suggestedCode = String(parentCode) + (siblings.length < 9 ? '0' + (siblings.length+1) : (siblings.length+1));
  }

  const types = ['الأصول', 'الخصوم', 'حقوق الملكية', 'الإيرادات', 'المصروفات'];

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:500px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
        <h3 style="margin:0;font-size:16px;">${isEdit ? 'تعديل الحساب: '+_coaEsc(editAcc.Name) : 'إضافة حساب جديد للدليل'}</h3>
        <button class="btn btn-ghost btn-xs" id="closeAccModal" aria-label="إغلاق">&times;</button>
      </div>

      <div class="field"><label>الحساب الرئيسي التابع له</label>
        <select id="mAccParent" ${isEdit?'disabled':''}>
          <option value="">-- حساب جذري رئيسي --</option>
          ${state.accounts.map(a=>`<option value="${_coaEsc(a.Code)}" ${(String(parentCode)===String(a.Code) || (editAcc && String(editAcc.ParentCode)===String(a.Code)))?'selected':''}>${_coaEsc(a.Code)} - ${_coaEsc(a.Name)} (${_coaEsc(a.Type)})</option>`).join('')}
        </select>
      </div>

      <div class="grid2">
        <div class="field"><label>كود الحساب *</label><input id="mAccCode" value="${isEdit?_coaEsc(editAcc.Code):_coaEsc(suggestedCode)}" placeholder="مثال: 1105" ${isEdit?'disabled':''}></div>
        <div class="field"><label>نوع الحساب</label>
          <select id="mAccType">
            ${types.map(t=>`<option ${(parentAcc && parentAcc.Type===t)||(editAcc && editAcc.Type===t)?'selected':''}>${_coaEsc(t)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="field"><label>اسم الحساب *</label><input id="mAccName" value="${isEdit?_coaEsc(editAcc.Name):''}" placeholder="مثال: البنك الأهلي المصري"></div>

      <div class="grid2">
        <div class="field"><label>طبيعة الحساب</label>
          <select id="mAccNature">
            <option value="مدين" ${(editAcc && editAcc.Nature==='مدين')?'selected':''}>مدين (Debit)</option>
            <option value="دائن" ${(editAcc && editAcc.Nature==='دائن')?'selected':''}>دائن (Credit)</option>
          </select>
        </div>
        <div class="field">
          <label>الرصيد الافتتاحي (ج.م)</label>
          <div style="display:flex;gap:6px;">
            <input id="mAccBal" type="number" value="${isEdit?(editAcc.Balance||0):0}" readonly style="background:var(--paper2);cursor:not-allowed;" title="يتم تحديد الأرصدة الافتتاحية مركزياً عبر شاشة الأرصدة الافتتاحية لضمان توازن القيد المزدوج">
            <button type="button" class="btn btn-ghost btn-xs" id="openOpBalFromAccModalBtn" style="white-space:nowrap;font-size:11px;" title="فتح شاشة الأرصدة الافتتاحية">${getSvgIcon("scale", 12)} القيد الافتتاحي</button>
          </div>
          <div style="font-size:10px;color:var(--ink-secondary);margin-top:2px;">يتم ضبط وتعديل الأرصدة الافتتاحية عبر شاشة الأرصدة الافتتاحية لضمان توازن القيد المزدوج</div>
        </div>
      </div>

      <div class="field"><label>وصف / ملاحظات</label><input id="mAccDesc" value="${isEdit?_coaEsc(editAcc.Description||''):''}" placeholder="وصف الحساب أو الغرض منه..."></div>

      <div class="actions-row">
        <button class="btn btn-ghost" id="cancelAccModal">إلغاء</button>
        <button class="btn btn-primary" id="saveAccModalBtn">${getSvgIcon("check", 14)} حفظ الحساب</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  overlay.querySelector('#closeAccModal').onclick = ()=>overlay.remove();
  overlay.querySelector('#cancelAccModal').onclick = ()=>overlay.remove();
  const opBalFromAccBtn = overlay.querySelector('#openOpBalFromAccModalBtn');
  if(opBalFromAccBtn){
    opBalFromAccBtn.onclick = ()=>{ overlay.remove(); openOpeningBalancesModal(); };
  }

  overlay.querySelector('#mAccParent').onchange = (e)=>{
    const p = state.accounts.find(a=>String(a.Code)===e.target.value);
    if(p){
      overlay.querySelector('#mAccType').value = p.Type;
      overlay.querySelector('#mAccNature').value = p.Nature;
      const sibs = state.accounts.filter(a=>String(a.ParentCode)===String(p.Code));
      overlay.querySelector('#mAccCode').value = String(p.Code) + (sibs.length < 9 ? '0' + (sibs.length+1) : (sibs.length+1));
    }
  };

  overlay.querySelector('#saveAccModalBtn').onclick = async ()=>{
    const code = overlay.querySelector('#mAccCode').value.trim();
    const name = overlay.querySelector('#mAccName').value.trim();
    const parent = overlay.querySelector('#mAccParent').value;
    const type = overlay.querySelector('#mAccType').value;
    const nature = overlay.querySelector('#mAccNature').value;
    const balance = isEdit ? Number(editAcc.Balance || 0) : 0;
    const desc = overlay.querySelector('#mAccDesc').value.trim();

    if(!code || !name){ showToast('يرجى كتابة كود الحساب واسم الحساب', 'error'); return; }
    const accObj = {Code:code, Name:name, ParentCode:parent, Type:type, Nature:nature, Balance:balance, Description:desc};

    try{
      const res = await saveAccountRemote(accObj);
      overlay.remove();
      if(res && (res.queued || res.offline)){
        showToast('حُفظ الحساب في طابور المزامنة وسيُرفع عند عودة الاتصال', 'warning');
      } else {
        showToast('تم حفظ الحساب بنجاح', 'success');
      }
      renderChartOfAccounts(document.getElementById('main'));
    }catch(e){
      showToast('تعذر حفظ الحساب: '+(e.message||e), 'error');
    }
  };
}

/* ---------------- Account Ledger (كشف الحساب) ---------------- */
function openAccountLedgerModal(acc){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  // Gather all descendant codes if this account has sub-accounts
  function getAllSubAccountCodes(code){
    const res = [String(code).trim()];
    (state.accounts || []).forEach(a => {
      if(String(a.ParentCode).trim() === String(code).trim()){
        res.push(...getAllSubAccountCodes(a.Code));
      }
    });
    return res;
  }
  const targetCodes = new Set(getAllSubAccountCodes(acc.Code));

  // Gather all transactions (safe JSON parse for LinesJSON fallback)
  const hasOpeningEntry = (state.journalEntries || []).some(je => je.ReferenceType === 'Opening_Balance');
  const lines = [];
  (state.journalEntries||[]).forEach(je=>{
    _coaParseLines(je).forEach(l=>{
      if(targetCodes.has(String(l.AccountCode).trim())){
        lines.push({
          date: cleanDate(je.Date),
          entryNum: je.EntryNumber||je.ID,
          accountCode: l.AccountCode,
          accountName: l.AccountName,
          desc: l.Notes || l.Description || je.Description,
          debit: Number(l.Debit||0),
          credit: Number(l.Credit||0)
        });
      }
    });
  });

  lines.sort((a,b)=>String(a.date).localeCompare(String(b.date)));

  // Only include legacy acc.Balance when no Opening_Balance JE exists (avoids double-count vs getAccountStats)
  const initialBal = hasOpeningEntry ? 0 : Number(acc.Balance || 0);
  let runningBal = initialBal;
  const rowsWithBal = lines.map(l=>{
    if(acc.Nature==='مدين') runningBal += (l.debit - l.credit);
    else runningBal += (l.credit - l.debit);
    runningBal = (typeof round2 === 'function') ? round2(runningBal) : Math.round(runningBal * 100) / 100;
    return {...l, runningBal};
  });

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:750px;" role="dialog" aria-modal="true">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
        <div>
          <h3 style="margin:0;font-size:16px;display:flex;align-items:center;gap:6px;">${getSvgIcon("chart", 16)} كشف حساب: <span style="color:var(--primary);">${_coaEsc(acc.Name)}</span> (<span class="mono">${_coaEsc(acc.Code)}</span>)</h3>
          <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">طبيعة الحساب: <b>${_coaEsc(acc.Nature)}</b> | الرصيد الافتتاحي المعتمد: <span class="mono font-bold">${initialBal.toLocaleString()} ج.م</span></div>
        </div>
        <button class="btn btn-ghost btn-xs" id="closeLedgerModal" aria-label="إغلاق">إغلاق</button>
      </div>

      <div class="stat-grid" style="grid-template-columns: repeat(3, 1fr);margin-bottom:14px;">
        <div class="stat-card blue"><div class="num mono">${lines.reduce((s,l)=>s+l.debit,0).toLocaleString()} ج.م</div><div class="lbl">إجمالي حركات المدين</div></div>
        <div class="stat-card green"><div class="num mono">${lines.reduce((s,l)=>s+l.credit,0).toLocaleString()} ج.م</div><div class="lbl">إجمالي حركات الدائن</div></div>
        <div class="stat-card purple"><div class="num mono">${runningBal.toLocaleString()} ج.م</div><div class="lbl">الرصيد الختامي الحالي</div></div>
      </div>

      ${rowsWithBal.length===0 ? '<div class="empty">لا توجد حركات مسجلة على هذا الحساب بعد.</div>' : `
      <div class="table-wrap" style="max-height:380px;">
        <table>
          <thead><tr><th>التاريخ</th><th>رقم القيد</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد التراكمي</th></tr></thead>
          <tbody>
            ${rowsWithBal.map(r=>`<tr>
              <td>${_coaEsc(r.date)}</td>
              <td class="mono font-bold" style="color:var(--primary);">${_coaEsc(r.entryNum)}</td>
              <td>${_coaEsc(r.desc)}</td>
              <td class="mono ${r.debit>0?'font-bold':''}" style="color:${r.debit>0?'var(--blue)':'inherit'};">${r.debit||'-'}</td>
              <td class="mono ${r.credit>0?'font-bold':''}" style="color:${r.credit>0?'var(--green)':'inherit'};">${r.credit||'-'}</td>
              <td class="mono font-bold">${r.runningBal.toLocaleString()} ج.م</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`}

      <div class="actions-row" style="margin-top:14px;">
        <button class="btn btn-ghost btn-sm" id="exportLedgerExcelBtn">${getSvgIcon("download", 14)} تصدير كشف الحساب Excel</button>
        <button class="btn btn-primary btn-sm" id="doneLedgerBtn">تم</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  overlay.querySelector('#closeLedgerModal').onclick = ()=>overlay.remove();
  overlay.querySelector('#doneLedgerBtn').onclick = ()=>overlay.remove();
  overlay.querySelector('#exportLedgerExcelBtn').onclick = ()=>{
    const headers = ['التاريخ','رقم القيد','البيان','مدين','دائن','الرصيد'];
    const rows = rowsWithBal.map(r=>[_coaCsvCell(r.date), _coaCsvCell(r.entryNum), _coaCsvCell(r.desc), r.debit, r.credit, r.runningBal]);
    downloadCSV(`Ledger_${acc.Code}_${acc.Name}.csv`, headers, rows);
  };
}

function exportAccountsToExcel(){
  const headers = ['كود الحساب','اسم الحساب','النوع','الحساب الرئيسي','الطبيعة','الرصيد الحالي','الوصف'];
  const rows = state.accounts.map(a=>{
    const stats = getAccountStats(a.Code);
    return [_coaCsvCell(a.Code), _coaCsvCell(a.Name), _coaCsvCell(a.Type), _coaCsvCell(a.ParentCode||'-'), _coaCsvCell(a.Nature), stats.netBalance, _coaCsvCell(a.Description||'')];
  });
  const today = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0,10);
  downloadCSV(`Chart_Of_Accounts_${today}.csv`, headers, rows);
}
