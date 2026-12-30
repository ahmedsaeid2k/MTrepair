/* ---------------- Sync v3 Reactive Cross-Section Refresh Engine ---------------- */
let _syncV3Subscribed = false;
let _syncV3RefreshTimer = null;
let _syncV3PendingCollections = new Set();
let _syncV3LastConflictToastAt = 0;
let _syncV3ActivityBound = false;

const _SYNC_SECTION_COLLECTIONS = {
  maintenance: ['receipts', 'customers', 'technicians', 'payments', 'inventory', 'invoices', 'quotations', 'services', 'settings', 'users', 'authRequests'],
  pos: ['sales', 'returns', 'inventory', 'customers', 'shifts', 'payments', 'serials', 'bundleItems', 'settings'],
  invoices: ['invoices', 'quotations', 'customers', 'receipts', 'payments', 'sales', 'inventory', 'settings'],
  cameras: ['cctvSites', 'cctvProjects', 'cctvDevices', 'cctvVisits', 'cctvContracts', 'cctvMilestones', 'customers', 'inventory', 'quotations'],
  inventory: ['inventory', 'purchases', 'purchaseReturns', 'suppliers', 'supplierPayments', 'serials', 'bundleItems', 'stocktakeSessions', 'stocktakeLines', 'warehouseTransfers'],
  barcode: ['inventory', 'receipts'],
  cashdrawer: ['payments', 'expenses', 'sales', 'returns', 'shifts', 'receipts', 'employeeAdvances', 'employeeAdvanceRepayments'],
  daily: ['payments', 'expenses', 'sales', 'returns', 'purchases', 'purchaseReturns', 'journalEntries', 'receipts', 'invoices', 'employeeAdvances', 'employeeAdvanceRepayments', 'payrollRuns'],
  finance: ['accounts', 'journalEntries', 'payments', 'expenses', 'sales', 'returns', 'purchases', 'purchaseReturns', 'invoices', 'suppliers', 'supplierPayments', 'employeeAdvances', 'employeeAdvanceRepayments', 'payrollRuns', 'customers', 'inventory'],
  audit: ['authRequests', 'users'],
  users: ['users', 'authRequests'],
  settings: ['settings', 'technicians', 'services', 'users']
};

function _isUserActivelyEditingOrModalOpen() {
  if (typeof state !== 'undefined' && state && state.draft) return true;
  if (typeof document === 'undefined') return false;
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) {
    return true;
  }
  const modalOpen = !!document.querySelector('.modal-overlay, .modal-backdrop, .modal, .odoo-bm-overlay, .cmd-palette-overlay, [id*="Modal"]');
  return modalOpen;
}

function _sectionCaresAboutCollections(section, changedSet) {
  if (!changedSet || changedSet.size === 0) return false;
  if (!section) return true; // Hub dashboard KPIs care about any major operational change
  const list = _SYNC_SECTION_COLLECTIONS[section];
  if (!list) return false;
  for (const col of changedSet) {
    if (list.includes(col)) return true;
    if (section === 'cameras' && String(col).startsWith('cctv')) return true;
  }
  return false;
}

function _flushReactiveSectionRefresh() {
  _syncV3RefreshTimer = null;
  const changed = new Set(_syncV3PendingCollections);
  _syncV3PendingCollections.clear();

  if (!state || !state.user || state.isLocked) return;
  if (_isUserActivelyEditingOrModalOpen()) return;
  if (!_sectionCaresAboutCollections(state.currentSection, changed)) return;

  // Never interrupt a cashier actively ringing up a POS cart
  if (state.currentSection === 'pos' && state.posTab === 'sell' && Array.isArray(state.cart) && state.cart.length > 0) {
    return;
  }

  try {
    if (state.currentSection === 'maintenance') {
      if (state.tab === 'new') return; // Do not wipe active intake form
      if (state.tab === 'archive' && typeof window.updateArchiveListOnly === 'function') {
        window.updateArchiveListOnly();
      } else if (typeof renderMain === 'function') {
        renderMain();
      }
      return;
    }

    // Preserve scroll position on cross-section reactive refresh
    const scrollY = (typeof window !== 'undefined' && typeof window.scrollY === 'number') ? window.scrollY : 0;
    const mainEl = typeof document !== 'undefined' ? document.getElementById('main') : null;
    const mainScrollTop = mainEl ? mainEl.scrollTop : 0;

    if (typeof render === 'function') {
      render();
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function' && scrollY > 0) {
        window.scrollTo(0, scrollY);
      }
      const nextMain = typeof document !== 'undefined' ? document.getElementById('main') : null;
      if (nextMain && mainScrollTop > 0) nextMain.scrollTop = mainScrollTop;
    }
  } catch (refreshErr) {
    console.warn('[sync-v3] reactive section refresh error:', refreshErr);
  }
}

function _extractChangedCollectionsFromEvent(evt) {
  if (!evt || typeof evt !== 'object') return [];
  if (Array.isArray(evt.changedCollections)) return evt.changedCollections;
  if (Array.isArray(evt.collections)) return evt.collections;
  if (evt.deltas && typeof evt.deltas === 'object') return Object.keys(evt.deltas);
  if (evt.collection) return [String(evt.collection)];
  return [];
}

function _handleSyncV3Event(evt) {
  if (!evt || typeof evt !== 'object') return;
  if (typeof updateSyncStatusPill === 'function') {
    try { updateSyncStatusPill(); } catch (pillErr) { console.warn('[sync-v3] pill update:', pillErr); }
  }

  const changed = _extractChangedCollectionsFromEvent(evt);

  if (changed.includes('authRequests') || evt.type === 'bootstrap') {
    if (typeof updateNotificationBellBadge === 'function') {
      try { updateNotificationBellBadge(); } catch (bellErr) { console.warn('[sync-v3] bell update:', bellErr); }
    }
  }

  if (changed.includes('receipts') || changed.includes('customers') || evt.type === 'bootstrap') {
    if (typeof recoverAndSyncAllCustomerPhones === 'function') {
      try { recoverAndSyncAllCustomerPhones(false, true); } catch (phErr) { console.warn('[sync-v3] phone reconcile:', phErr); }
    }
  }

  if (evt.type === 'conflict' && Date.now() - _syncV3LastConflictToastAt > 15000) {
    _syncV3LastConflictToastAt = Date.now();
    if (typeof showToast === 'function') {
      showToast('تم رصد تعارض مزامنة بين التعديلات المحلية و Google Sheets — افتح مركز التزامن لمراجعته', 'warning', 5500);
    }
  }

  if (changed.length > 0 || evt.type === 'bootstrap' || evt.type === 'provisional_remapped' || evt.type === 'conflict_resolved') {
    if (changed.length > 0) {
      changed.forEach(c => _syncV3PendingCollections.add(c));
    } else if (evt.type === 'bootstrap' || evt.type === 'provisional_remapped' || evt.type === 'conflict_resolved') {
      ['receipts', 'customers', 'sales', 'inventory', 'payments', 'invoices', 'expenses', 'journalEntries', 'authRequests', 'shifts', 'employeeAdvances', 'payrollRuns'].forEach(c => _syncV3PendingCollections.add(c));
    }

    if (!_syncV3RefreshTimer) {
      _syncV3RefreshTimer = setTimeout(_flushReactiveSectionRefresh, 250);
    }
  }
}

function _initSyncEngineV3Bridge() {
  if (typeof SyncEngineV3 === 'undefined' || !SyncEngineV3 || typeof SyncEngineV3.init !== 'function') {
    return false;
  }

  if (!_syncV3Subscribed && typeof SyncEngineV3.subscribe === 'function') {
    SyncEngineV3.subscribe(_handleSyncV3Event);
    _syncV3Subscribed = true;
  }

  try {
    const initResult = SyncEngineV3.init({
      state,
      getApiUrl: typeof getApiUrl === 'function' ? getApiUrl : undefined,
      getSessionToken: typeof getSessionToken === 'function' ? getSessionToken : undefined,
      getDeviceId: typeof getDeviceId === 'function' ? getDeviceId : undefined,
      onSessionExpired: typeof handleSessionExpired === 'function' ? handleSessionExpired : undefined
    });
    if (initResult && typeof initResult.catch === 'function') {
      initResult.catch(err => console.warn('[sync-v3] SyncEngineV3.init rejected:', err));
    }
  } catch (e) {
    console.warn('[sync-v3] SyncEngineV3.init failed:', e);
    return false;
  }

  if (!_syncV3ActivityBound && typeof window !== 'undefined' && typeof SyncEngineV3.markUserActivity === 'function') {
    _syncV3ActivityBound = true;
    let lastActivityPing = 0;
    const pingActivity = () => {
      const now = Date.now();
      if (now - lastActivityPing > 10000) {
        lastActivityPing = now;
        try { SyncEngineV3.markUserActivity(); } catch (actErr) { console.warn('[sync-v3] markUserActivity:', actErr); }
      }
    };
    window.addEventListener('pointerdown', pingActivity, { passive: true });
    window.addEventListener('keydown', pingActivity, { passive: true });
  }

  return true;
}

/* ---------------- Init ---------------- */
async function init(){
  if(checkCustomerTrackingURL()) return;

  // Hydrate from IndexedDB store if available (non-blocking race so boot never white-screens)
  if(typeof hydrateStateFromIdb === 'function'){
    try {
      await Promise.race([
        hydrateStateFromIdb(),
        new Promise(resolve => setTimeout(resolve, 120))
      ]);
    } catch(idbErr){
      console.warn('[init] IDB hydration skipped:', idbErr);
    }
  }

  // Instant load from cache first for zero-wait UI (preserves hydrated IDB data if already non-empty)
  const syncCachePairs = [
    ['users', 'users'],
    ['receipts', 'receipts'],
    ['customers', 'customers'],
    ['technicians', 'technicians'],
    ['settings', 'settings'],
    ['payments', 'payments'],
    ['inventory', 'inventory'],
    ['sales', 'sales'],
    ['returns', 'returns'],
    ['quotations', 'quotations'],
    ['services', 'services'],
    ['purchases', 'purchases'],
    ['purchaseReturns', 'purchase_returns'],
    ['suppliers', 'suppliers'],
    ['expenses', 'expenses'],
    ['accounts', 'accounts'],
    ['journalEntries', 'journal'],
    ['invoices', 'invoices'],
    ['shifts', 'shifts'],
    ['authRequests', 'auth_requests'],
    ['warehouseTransfers', 'warehouse_transfers'],
    ['employeeAdvances', 'employee_advances'],
    ['employeeAdvanceRepayments', 'employee_advance_repayments'],
    ['payrollRuns', 'payroll_runs']
  ];
  for (const [stateKey, cacheKey] of syncCachePairs) {
    const existing = state[stateKey];
    const hasExistingData = Array.isArray(existing) ? existing.length > 0 : (existing && typeof existing === 'object' && Object.keys(existing).length > 0);
    if (!hasExistingData || stateKey === 'settings') {
      state[stateKey] = getCache(cacheKey, state[stateKey]);
    }
  }

  // Recover and reconcile customer phones from cache
  recoverAndSyncAllCustomerPhones(false, true);

  render();
  updateSyncStatusPill();
  if(typeof updateNotificationBellBadge === 'function') updateNotificationBellBadge();
  if(typeof checkStorageQuotaStatus === 'function') checkStorageQuotaStatus();

  // Initialize Sync Engine v3 (Delta Sync + Leader Election + Adaptive Polling + Cross-Section Subscription)
  const syncV3Ready = _initSyncEngineV3Bridge();

  // If online and authenticated, fetch fresh updates in background via unified bootstrap
  if(navigator.onLine && state.user){
    try {
      const currentTok = getSessionToken();
      if(!currentTok || String(currentTok).startsWith('offline_token_')){
        if(typeof trySilentReauth === 'function') await trySilentReauth();
      }

      // Flush offline sync queue BEFORE bootstrap so unsynced edits are not overwritten
      if(typeof syncOfflineQueue === 'function'){
        try {
          await syncOfflineQueue(false);
        } catch(qErr){
          console.warn('[init] Pre-bootstrap syncOfflineQueue failed:', qErr);
        }
      }

      let bOk = await fetchBootstrapData();
      if(!bOk){
        // Retry once before falling back to individual requests
        console.warn('[init] Bootstrap failed, retrying once...');
        await new Promise(r => setTimeout(r, 1500));
        bOk = await fetchBootstrapData();
      }
      if(!bOk){
        // Final fallback: individual requests (keep cached data on rejection/empty error)
        console.warn('[init] Bootstrap retry failed, loading essential data individually');
        const essResults = await Promise.allSettled([
          loadReceipts(), loadCustomers(), loadPayments(), loadInventory()
        ]);
        const essKeys = ['receipts', 'customers', 'payments', 'inventory'];
        essResults.forEach((res, idx) => {
          if(res.status === 'fulfilled' && Array.isArray(res.value) && res.value.length > 0){
            state[essKeys[idx]] = res.value;
          } else if(res.status === 'rejected'){
            console.warn('[init] Essential loader failed:', essKeys[idx], res.reason);
          }
        });
        // Load remaining data non-blocking
        Promise.allSettled([
          loadUsers(), loadTechnicians(), loadSettings(), loadSales(),
          loadQuotations(), loadServices(), loadPurchases(), loadSuppliers(),
          loadExpenses(), loadAccounts(), loadJournalEntries(), loadInvoices()
        ]).then((results) => {
          const restKeys = ['users','technicians','settings','sales','quotations','services','purchases','suppliers','expenses','accounts','journalEntries','invoices'];
          let updated = false;
          results.forEach((res, idx) => {
            if(res.status === 'fulfilled' && res.value != null){
              const val = res.value;
              if(restKeys[idx] === 'settings' && (typeof val !== 'object' || Array.isArray(val))) return;
              state[restKeys[idx]] = val;
              updated = true;
            } else if(res.status === 'rejected'){
              console.warn('[init] Background loader failed:', restKeys[idx], res.reason);
            }
          });
          if(updated){
            recoverAndSyncAllCustomerPhones(false, true);
            if(!_isUserActivelyEditingOrModalOpen()) render();
          }
        }).catch(err => console.warn('[init] Background batch error:', err));
      }
      recoverAndSyncAllCustomerPhones(false, true);
      if(state.user) normalizeUserSections(state.user);
      if(typeof updateNotificationBellBadge === 'function') updateNotificationBellBadge();
      if(!_isUserActivelyEditingOrModalOpen()) render();
      updateSyncStatusPill();
    } catch(e) {
      console.warn('Init background fetch failed, keeping local cache:', e);
    }
  }

  // Always trigger sequential receipts reconciliation when SyncEngineV3 is not managing deltas
  if (!syncV3Ready && state.user && navigator.onLine && typeof syncMissingReceiptsFromCloud === 'function') {
    syncMissingReceiptsFromCloud().then(added => {
      if (added > 0) {
        recoverAndSyncAllCustomerPhones(false, true);
        console.info(`[init] Reconciled ${added} missing receipts from cloud.`);
        if (typeof renderMain === 'function' && state.currentSection === 'maintenance' && !_isUserActivelyEditingOrModalOpen()) {
          renderMain();
        }
      }
    }).catch(err => console.warn('[init] syncMissingReceiptsFromCloud failed:', err));
  }

  // Graceful fallback ONLY when SyncEngineV3 is absent (e.g. isolated unit tests or legacy mode)
  if (!syncV3Ready) {
    setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!navigator.onLine) return;
      const pendingItems = getSyncQueue().filter(i => i.status !== 'failed_terminal');
      if (pendingItems.length > 0 && typeof syncOfflineQueue === 'function') {
        try { await syncOfflineQueue(); } catch (qErr) { console.warn('[sync:fallback] queue flush error:', qErr); }
      }
      if (!_isUserActivelyEditingOrModalOpen()) {
        try {
          const [freshReceipts, freshCustomers] = await Promise.all([
            loadReceipts({ _force: true }), loadCustomers({ _force: true })
          ]);
          if (freshReceipts && freshReceipts.length) {
            state.receipts = (typeof mergeCloudReceiptsWithLocal === 'function')
              ? mergeCloudReceiptsWithLocal(freshReceipts, state.receipts)
              : freshReceipts;
          }
          if (freshCustomers && freshCustomers.length) {
            state.customers = freshCustomers;
          }
          recoverAndSyncAllCustomerPhones(false, true);
          if (state.currentSection === 'maintenance') {
            if (state.tab === 'archive' && typeof window.updateArchiveListOnly === 'function') {
              window.updateArchiveListOnly();
            } else {
              renderMain();
            }
          }
        } catch (syncErr) {
          console.warn('[sync:fallback] periodic refresh error:', syncErr);
        }
      }
    }, 180000);
  }
}
async function refreshPayments(){ state.payments = await loadPayments(); }

function canUserAccessSection(sec, user = state.user){
  if(!user) return false;
  // Strict Security: Settings section is strictly exclusive to Admin (المدير العام حصراً)
  if(sec === 'settings') return user.role === 'admin';
  if(user.role === 'admin') return true;
  if(sec === 'users' || sec === 'audit') return !!user.superuser || !!user.Superuser;
  const secs = Array.isArray(user.sections) ? user.sections : String(user.sections||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(sec === 'cameras_projects' || sec === 'cameras_visits' || sec === 'cameras_contracts'){
    if(secs.includes('cameras')) return true;
  }
  return secs.includes(sec);
}

function normalizeUserSections(u){
  if(!u) return;
  const allAdminSections = ['maintenance', 'pos', 'invoices', 'cameras', 'cameras_projects', 'cameras_visits', 'cameras_contracts', 'cashdrawer', 'daily', 'finance', 'inventory', 'barcode', 'audit', 'users', 'settings'];

  const role = String(u.role || '').toLowerCase();
  if(role === 'admin'){
    u.sections = allAdminSections;
  } else if(!!u.superuser || !!u.Superuser){
    // Superuser gets all operational & audit/users sections, NEVER 'settings' (strictly admin-only)
    u.sections = allAdminSections.filter(s => s !== 'settings');
  } else {
    let secs = Array.isArray(u.sections) ? u.sections : String(u.sections||'').split(',').map(s=>s.trim()).filter(Boolean);
    // Settings is strictly forbidden for non-admin accounts
    secs = secs.filter(s => s !== 'settings');
    if(!secs.length) secs = ['pos'];
    u.sections = secs;
  }
}

/* ---------------- Unified Fixed Top Taskbar ---------------- */
function getActiveTopbarGroup(){
  const sec = state.currentSection;
  if(!sec) return 'hub';
  if(sec === 'maintenance'){
    if(state.tab === 'users' || state.tab === 'audit' || state.tab === 'settings') return 'admin';
    if(state.tab === 'invoices') return 'sales';
    if(state.tab === 'inventory') return 'inventory';
    return 'maintenance';
  }
  if(sec === 'pos' || sec === 'invoices' || sec === 'cameras') return 'sales';
  if(sec === 'inventory' || sec === 'barcode') return 'inventory';
  if(sec === 'finance' || sec === 'cashdrawer' || sec === 'daily') return 'finance';
  if(sec === 'audit' || sec === 'users' || sec === 'settings') return 'admin';
  return 'hub';
}

function getUnifiedTopbarSubtitle(){
  const sec = state.currentSection;
  if(!sec) return 'نظام إدارة المؤسسة الموحد';
  if(sec === 'maintenance'){
    const tabLabels = {
      dashboard: 'قسم الصيانة • لوحة التحكم',
      bench: 'قسم الصيانة • طاولة الفني (My Bench)',
      new: 'قسم الصيانة • استلام جهاز',
      archive: 'قسم الصيانة • الأرشيف',
      customers: 'قسم الصيانة • العملاء',
      invoices: 'الفواتير وعروض الأسعار',
      analytics: 'قسم الصيانة • تحليلات CMMS والربحية',
      equipment: 'قسم الصيانة • معدات الورشة CMMS',
      inventory: 'قطع غيار الصيانة',
      audit: 'الرقابة وسجل العمليات',
      users: 'المستخدمين والصلاحيات',
      settings: 'مركز الإعدادات'
    };
    return tabLabels[state.tab] || 'قسم الصيانة';
  }
  return (SECTION_INFO[sec] && SECTION_INFO[sec].label) || 'نظام إدارة المؤسسة الموحد';
}

function buildUnifiedTopbarHtml(){
  const rawLogo = state.settings && state.settings.logoUrl;
  const safeLogo = rawLogo
    ? (typeof safeImageUrl === 'function' ? safeImageUrl(rawLogo) : escapeHtml(rawLogo))
    : '';
  const shopName = escapeHtml((state.settings && state.settings.shopName) || 'MicroTech ERP');
  const subtitle = escapeHtml(getUnifiedTopbarSubtitle());
  const activeGroup = getActiveTopbarGroup();
  const pendingAuthsCount = (state.authRequests || []).filter(r => r.status === 'pending').length;
  const userName = (state.user && state.user.name) || 'U';
  const userRoleLabel = (state.user && state.user.role === 'admin') ? 'مدير عام' : 'موظف';

  const isFocusOn = !!(state && state._odooFocusMode);
  const bmCount = (typeof getOdooBookmarks === 'function') ? getOdooBookmarks().length : 0;
  const appGridIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="3" width="4.5" height="4.5" rx="1"/><rect x="16.5" y="3" width="4.5" height="4.5" rx="1"/><rect x="3" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="16.5" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="3" y="16.5" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="16.5" width="4.5" height="4.5" rx="1"/><rect x="16.5" y="16.5" width="4.5" height="4.5" rx="1"/></svg>';

  return `
    <header class="unified-topbar" id="unifiedTopbar" role="banner" aria-label="شريط المهام العلوي">
      <div class="utb-start">
        <button type="button" class="utb-apps-btn" id="unifiedAppSwitcherBtn" title="تطبيقات النظام (Alt+A)" aria-label="تطبيقات النظام">
          ${appGridIcon}
        </button>
        <button type="button" class="utb-icon-btn" id="unifiedMenuBtn" title="إظهار / طي القائمة الجانبية (Ctrl+B)" aria-label="إظهار أو طي القائمة الجانبية">
          ${getSvgIcon('menu', 16)}
        </button>
        <button type="button" class="utb-brand" id="unifiedBrandHome" title="الرجوع إلى المركز الرئيسي">
          <span class="utb-brand-logo">
            ${safeLogo ? `<img src="${escapeHtml(safeLogo)}" alt="" style="width:100%;height:100%;object-fit:contain;">` : getSvgIcon('logo', 18)}
          </span>
          <span class="utb-brand-text">
            <span class="utb-brand-name">${shopName}</span>
            <span class="utb-brand-sub" id="unifiedTopbarSubtitle">${subtitle}</span>
          </span>
        </button>
      </div>

      <nav class="utb-nav" aria-label="أقسام النظام الرئيسية">
        <button type="button" class="utb-pill ${activeGroup==='hub'?'active':''}" data-utb-group="hub">${getSvgIcon('dashboard', 13)}<span>الرئيسية</span></button>
        ${canUserAccessSection('maintenance') ? `<button type="button" class="utb-pill ${activeGroup==='maintenance'?'active':''}" data-utb-group="maintenance">${getSvgIcon('maintenance', 13)}<span>الصيانة</span></button>` : ''}
        ${(canUserAccessSection('pos') || canUserAccessSection('invoices') || canUserAccessSection('cameras')) ? `<button type="button" class="utb-pill ${activeGroup==='sales'?'active':''}" data-utb-group="sales">${getSvgIcon('pos', 13)}<span>المبيعات</span></button>` : ''}
        ${(canUserAccessSection('inventory') || canUserAccessSection('barcode')) ? `<button type="button" class="utb-pill ${activeGroup==='inventory'?'active':''}" data-utb-group="inventory">${getSvgIcon('inventory', 13)}<span>المخزن</span></button>` : ''}
        ${(canUserAccessSection('finance') || canUserAccessSection('cashdrawer') || canUserAccessSection('daily')) ? `<button type="button" class="utb-pill ${activeGroup==='finance'?'active':''}" data-utb-group="finance">${getSvgIcon('finance', 13)}<span>المالية</span></button>` : ''}
        ${(canUserAccessSection('audit') || canUserAccessSection('users') || canUserAccessSection('settings')) ? `<button type="button" class="utb-pill ${activeGroup==='admin'?'active':''}" data-utb-group="admin">${getSvgIcon('audit', 13)}<span>الإدارة</span></button>` : ''}
      </nav>

      <div class="utb-end">
        <button type="button" class="utb-search-omnibar" id="unifiedSearchBtn" title="محرك البحث الشامل والأوامر (Ctrl+K أو /)" aria-label="محرك البحث الشامل">
          ${getSvgIcon('search', 14)}
          <span class="utb-search-placeholder">بحث شامل...</span>
          <span class="utb-kbd-group">
            <span class="utb-kbd">⌘K</span>
            <span class="utb-kbd">/</span>
          </span>
        </button>
        <button type="button" class="utb-icon-btn" id="unifiedCalendarBtn" title="تقويم الجدولة ومواعيد التسليم والزيارات (Alt+C)" aria-label="التقويم والجدولة">
          ${getSvgIcon('calendar', 15)}
        </button>
        <button type="button" class="utb-icon-btn" id="unifiedBookmarksBtn" title="المفضلة والاختصارات المحفوظة (Alt+B)" aria-label="المفضلة">
          ${getSvgIcon('star', 15)}
          ${bmCount > 0 ? `<span class="utb-badge mono" style="background:#d97706;">${bmCount}</span>` : ''}
        </button>
        <button type="button" class="utb-icon-btn ${isFocusOn ? 'active-toggle' : ''}" id="unifiedFocusBtn" title="وضع التركيز الكامل (Shift+F)" aria-label="وضع التركيز">
          ${getSvgIcon('layers', 15)}
        </button>
        <div id="unifiedSyncPill" class="sync-pill online synced" data-sync-pill="unified" role="button" tabindex="0" title="حالة المزامنة السحابية">
          <span class="sync-dot"></span><span>متصل ومتزامن</span>
        </div>
        ${canUserAccessSection('audit') ? `
          <button type="button" class="utb-icon-btn" id="unifiedNotifBtn" title="مركز التنبيهات وتصاريح الحذف" aria-label="التنبيهات والتصاريح">
            ${getSvgIcon('bell', 15)}
            <span class="utb-badge notification-bell-badge mono" style="${pendingAuthsCount > 0 ? '' : 'display:none;'}">${pendingAuthsCount}</span>
          </button>
        ` : ''}
        <button type="button" class="utb-icon-btn" id="unifiedThemeBtn" title="تبديل المظهر الفاتح/الليلي" aria-label="تبديل المظهر">
          ${state.theme === 'dark' ? getSvgIcon('sun', 15) : getSvgIcon('moon', 15)}
        </button>
        <button type="button" class="utb-user-btn" id="unifiedUserBtn" title="${escapeHtml(userName)} (${escapeHtml(userRoleLabel)})">
          <span class="utb-user-avatar">${escapeHtml(String(userName).slice(0, 2).toUpperCase())}</span>
          <span class="utb-user-name">${escapeHtml(userName)}</span>
        </button>
        <button type="button" class="utb-icon-btn danger" id="unifiedLogoutBtn" title="تسجيل الخروج" aria-label="تسجيل الخروج">
          ${getSvgIcon('logout', 15)}
        </button>
      </div>
    </header>
  `;
}

function updateUnifiedTopbarActivePill(){
  const bar = document.getElementById('unifiedTopbar');
  if(!bar) return;
  const activeGroup = getActiveTopbarGroup();
  bar.querySelectorAll('.utb-pill[data-utb-group]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.utbGroup === activeGroup);
  });
  const subEl = document.getElementById('unifiedTopbarSubtitle');
  if(subEl) subEl.textContent = getUnifiedTopbarSubtitle();
}

function attachUnifiedTopbarHandlers(scopeEl){
  const root = (scopeEl && typeof scopeEl.querySelector === 'function') ? scopeEl : document;
  const bar = (root.id === 'unifiedTopbar' ? root : (root.querySelector ? root.querySelector('#unifiedTopbar') : null))
    || document.getElementById('unifiedTopbar');
  if(!bar) return;

  const menuBtn = bar.querySelector('#unifiedMenuBtn');
  if(menuBtn){
    menuBtn.onclick = () => {
      if(state.currentSection === null){
        toggleDockExpanded();
      } else if(typeof toggleSidebar === 'function'){
        toggleSidebar();
      }
    };
  }

  const brandHome = bar.querySelector('#unifiedBrandHome');
  if(brandHome){
    brandHome.onclick = async () => {
      if(typeof confirmDiscardDirtyChanges === 'function' && !(await confirmDiscardDirtyChanges())) return;
      state.currentSection = null;
      render();
    };
  }

  bar.querySelectorAll('.utb-pill[data-utb-group]').forEach(btn => {
    btn.onclick = async () => {
      const grp = btn.dataset.utbGroup;
      let targetSec = null;
      if(grp === 'hub') targetSec = null;
      else if(grp === 'maintenance') targetSec = 'maintenance';
      else if(grp === 'sales'){
        targetSec = canUserAccessSection('pos') ? 'pos' : (canUserAccessSection('invoices') ? 'invoices' : 'cameras');
      } else if(grp === 'inventory'){
        targetSec = canUserAccessSection('inventory') ? 'inventory' : 'barcode';
      } else if(grp === 'finance'){
        targetSec = canUserAccessSection('finance') ? 'finance' : (canUserAccessSection('cashdrawer') ? 'cashdrawer' : 'daily');
      } else if(grp === 'admin'){
        targetSec = canUserAccessSection('audit') ? 'audit' : (canUserAccessSection('users') ? 'users' : 'settings');
      }

      if(targetSec && !canUserAccessSection(targetSec)){
        showToast('ليس لديك صلاحية للوصول لهذا القسم', 'error');
        return;
      }
      if(targetSec === state.currentSection && !(targetSec === 'maintenance' && (state.tab === 'users' || state.tab === 'audit' || state.tab === 'settings' || state.tab === 'invoices' || state.tab === 'inventory'))){
        return;
      }
      if(typeof confirmDiscardDirtyChanges === 'function' && !(await confirmDiscardDirtyChanges())) return;
      if(targetSec === 'maintenance') state.tab = 'dashboard';
      state.currentSection = targetSec;
      render();
    };
  });

  const appSwitcherBtn = bar.querySelector('#unifiedAppSwitcherBtn');
  if(appSwitcherBtn) appSwitcherBtn.onclick = () => (typeof openOdooAppDrawer === 'function' ? openOdooAppDrawer() : openAppSwitcherModal());

  const searchBtn = bar.querySelector('#unifiedSearchBtn');
  if(searchBtn) searchBtn.onclick = () => openCommandPalette();

  const calBtn = bar.querySelector('#unifiedCalendarBtn');
  if(calBtn) calBtn.onclick = () => { if(typeof openOdooCalendarDrawer === 'function') openOdooCalendarDrawer(); };

  const bmBtn = bar.querySelector('#unifiedBookmarksBtn');
  if(bmBtn) bmBtn.onclick = () => { if(typeof openOdooBookmarksDrawer === 'function') openOdooBookmarksDrawer(); };

  const focusBtn = bar.querySelector('#unifiedFocusBtn');
  if(focusBtn) focusBtn.onclick = () => { if(typeof toggleOdooFocusMode === 'function') toggleOdooFocusMode(); };

  const notifBtn = bar.querySelector('#unifiedNotifBtn');
  if(notifBtn) notifBtn.onclick = () => openNotificationCenterModal();

  if(typeof syncFocusModeUI === 'function') syncFocusModeUI();
  if(typeof syncBenchTimerTopbarPill === 'function') syncBenchTimerTopbarPill();

  const themeBtn = bar.querySelector('#unifiedThemeBtn');
  if(themeBtn){
    themeBtn.onclick = () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      render();
    };
  }

  const userBtn = bar.querySelector('#unifiedUserBtn');
  if(userBtn){
    userBtn.onclick = (e) => {
      e.stopPropagation();
      if(typeof openUserAccountPopover === 'function'){
        openUserAccountPopover();
      } else if(canUserAccessSection('settings')){
        state.currentSection = 'settings';
        render();
      } else {
        showToast(`المستخدم الحالي: ${state.user ? state.user.name : ''}`, 'info');
      }
    };
  }

  const logoutBtn = bar.querySelector('#unifiedLogoutBtn');
  if(logoutBtn) logoutBtn.onclick = logout;

  if(typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
}

function mountUnifiedTopbar(app){
  if(typeof document !== 'undefined' && document.body && document.body.classList){
    document.body.classList.add('has-unified-topbar');
  }
  if(!app) return;
  const existing = (typeof app.querySelector === 'function') ? app.querySelector('#unifiedTopbar') : null;
  if(existing) existing.remove();
  if(typeof app.insertAdjacentHTML === 'function'){
    app.insertAdjacentHTML('afterbegin', buildUnifiedTopbarHtml());
  }
  attachUnifiedTopbarHandlers(app);
}

/* ---------------- Render Root ---------------- */
function render(){
  const app = document.getElementById('app');
  if(!state.user){
    if(typeof hideInlineReauthBanner === 'function') hideInlineReauthBanner();
    if(typeof document !== 'undefined' && document.body && document.body.classList){
      document.body.classList.remove('has-unified-topbar');
    }
    app.innerHTML = loginScreen();
    attachLogin();
    return;
  }
  if(state.isLocked && typeof renderLockScreen === 'function'){
    renderLockScreen();
    return;
  }

  // Check and display banner if an incomplete intake draft exists
  if(typeof checkAndShowDraftBootBanner === 'function'){
    checkAndShowDraftBootBanner();
  }

  if(!state.currentSection){
    return renderSectionPicker(app);
  }

  // Strict RBAC Security Gate: Check if user is allowed to access requested section
  if(!canUserAccessSection(state.currentSection)){
    const secName = (SECTION_INFO[state.currentSection] && SECTION_INFO[state.currentSection].label) || state.currentSection;
    try {
      recordAuditLog('محاولة وصول محظورة', state.currentSection, `المستخدم (${state.user.name}) حاول الدخول إلى قسم (${secName}) دون تصريح مسبق`, '', 'محظور');
    } catch(auditErr){ console.warn('[rbac] audit log warning:', auditErr); }
    showToast(`تم حظر الوصول: ليس لديك صلاحية لدخول قسم (${secName})`, 'error');
    state.currentSection = null;
    return renderSectionPicker(app);
  }

  let res;
  if(state.currentSection==='maintenance') res = renderMaintenanceApp(app);
  else if(state.currentSection==='pos') res = renderPosApp(app);
  else if(state.currentSection==='inventory') res = renderInventoryHubApp(app);
  else if(state.currentSection==='cameras') res = renderCamerasApp(app);
  else if(state.currentSection==='barcode') res = renderBarcodeStudioApp(app);
  else if(state.currentSection==='cashdrawer') res = renderCashDrawerSectionApp(app);
  else if(state.currentSection==='daily') res = renderDailyJournalSectionApp(app);
  else if(state.currentSection==='invoices') res = renderInvoicesSectionApp(app);
  else if(state.currentSection==='finance') res = renderFinanceSectionApp(app);
  else if(state.currentSection==='audit') res = renderAuditSectionApp(app);
  else if(state.currentSection==='users') res = renderUsersSectionApp(app);
  else if(state.currentSection==='settings') res = renderSettingsSectionApp(app);
  else return renderSectionPicker(app);

  mountUnifiedTopbar(app);
  return res;
}
window.__appRenderer = render;
window.render = render;

const SECTION_INFO = {
  // 1. العمليات التشغيلية (Core Operations)
  maintenance: {label:'الصيانة والتصليح', iconName:'maintenance', icon: getSvgIcon('maintenance', 16), gradient:'var(--primary)', desc:'استلام وتسليم الأجهزة، أوامر الشغل، وتتبع الحالات', group:'ops', groupTitle:'العمليات التشغيلية (Operations)'},
  pos: {label:'نقطة البيع (POS)', iconName:'pos', icon: getSvgIcon('pos', 16), gradient:'#10b981', desc:'كاشير سريع، مبيعات بالباركود، الفاتورة الفورية وضمان المنتجات', group:'ops', groupTitle:'العمليات التشغيلية (Operations)'},
  invoices: {label:'الفواتير وعروض الأسعار', iconName:'invoices', icon: getSvgIcon('invoices', 16), gradient:'#d97706', desc:'إصدار الفواتير، عروض الأسعار، المطالبات، ومتابعة التحصيل', group:'ops', groupTitle:'العمليات التشغيلية (Operations)'},
  cameras: {label:'كاميرات المراقبة', iconName:'cameras', icon: getSvgIcon('cameras', 16), gradient:'#0284c7', desc:'كتالوج الكاميرات وعروض أسعار التركيب والمشاريع الأمنية', group:'ops', groupTitle:'العمليات التشغيلية (Operations)'},

  // 2. القسم المالي والخزينة (Finance & Treasury)
  cashdrawer: {label:'حركة الخزينة والدرج', iconName:'cashdrawer', icon: getSvgIcon('cashdrawer', 16), gradient:'#059669', desc:'إدارة درج الكاشير، مقبوضات ومدفوعات النقدية، العهد، وتقفيل الوردية', group:'finance', groupTitle:'القسم المالي والخزينة (Finance)'},
  daily: {label:'دفتر اليومية العامة', iconName:'daily', icon: getSvgIcon('daily', 16), gradient:'#4f46e5', desc:'سجل القيود وحركات العمليات اليومية الشاملة والمصروفات الإدارية', group:'finance', groupTitle:'القسم المالي والخزينة (Finance)'},
  finance: {label:'الحسابات والميزانية', iconName:'finance', icon: getSvgIcon('finance', 16), gradient:'#7c3aed', desc:'شجرة الحسابات، قيود اليومية، ميزان المراجعة، ومكافآت الفنيين', group:'finance', groupTitle:'القسم المالي والخزينة (Finance)'},

  // 3. المخازن والمشتريات (Inventory & Warehouses)
  inventory: {label:'المخزن العام والمخازن المتعددة', iconName:'inventory', icon: getSvgIcon('inventory', 16), gradient:'#ea580c', desc:'الأصناف، فروع المخازن، والتحويلات المخزنية والمشتريات', group:'inventory', groupTitle:'المخازن والمشتريات (Inventory)'},
  barcode: {label:'استوديو طباعة الباركود', iconName:'barcode', icon: getSvgIcon('barcode', 16), gradient:'#0891b2', desc:'طباعة ملصقات الباركود للأصناف والأجهزة بكافة المقاسات', group:'inventory', groupTitle:'المخازن والمشتريات (Inventory)'},

  // 4. الإدارة والرقابة (Management & Control)
  audit: {label:'الرقابة وتصاريح العمليات', iconName:'audit', icon: getSvgIcon('audit', 16), gradient:'#dc2626', desc:'سجل الرقابة الشامل وصندوق تصاريح واعتماد الحذف', group:'admin', groupTitle:'الإدارة والرقابة (Management & Control)'},
  users: {label:'المستخدمين والصلاحيات', iconName:'users', icon: getSvgIcon('users', 16), gradient:'#475569', desc:'تخصيص الشاشات والأقسام لكل مستخدم وصلاحية Superuser', group:'admin', groupTitle:'الإدارة والرقابة (Management & Control)'},

  // 5. النظام والإعدادات (Settings & System)
  settings: {label:'الإعدادات وتخصيص النظام', iconName:'settings', icon: getSvgIcon('settings', 16), gradient:'#64748b', desc:'بيانات المحل، المظهر، رسائل واتساب، وبنود الضمان (متاح حصراً للمدير العام)', group:'settings', groupTitle:'النظام والإعدادات (Settings)'}
};
const INVENTORY_CATEGORIES = ['صيانة','كاميرات','كمبيوتر','إكسسوار'];

/* ---------------- 5 Re-Organized Master Modules (Enterprise Core Architecture) ---------------- */
const MASTER_MODULES = [
  {
    id: 'maintenance',
    title: 'مركز الصيانة',
    enTitle: 'Maintenance Center',
    iconName: 'maintenance',
    gradient: 'var(--primary)',
    desc: 'إدارة أجهزة الصيانة، فحص وتتبع دورة الإصلاح، كروت الشغل، وضمانات الأجهزة المسلمة.',
    sec: 'maintenance',
    chips: [
      { label: 'استلام جهاز جديد', action: 'new_receipt' },
      { label: 'أجهزة قيد العمل', action: 'filter_active' },
      { label: 'جاهز للتسليم', action: 'filter_ready' },
      { label: 'استوديو الباركود', sec: 'barcode' }
    ]
  },
  {
    id: 'sales',
    title: 'المبيعات ونقطة البيع (POS)',
    enTitle: 'Sales, POS & Invoicing',
    iconName: 'pos',
    gradient: '#10b981',
    desc: 'كاشير باركود سريع، الفواتير الفورية وعروض الأسعار، وتجهيز كاميرات المراقبة والمشاريع.',
    sec: 'pos',
    chips: [
      { label: 'الكاشير و POS', sec: 'pos' },
      { label: 'الفواتير وعروض الأسعار', sec: 'invoices' },
      { label: 'فاتورة جديدة', action: 'new_invoice', sec: 'invoices' },
      { label: 'كاميرات المراقبة', sec: 'cameras' }
    ]
  },
  {
    id: 'inventory',
    title: 'المخازن والمشتريات والباركود',
    enTitle: 'Stock & Barcode Studio',
    iconName: 'inventory',
    gradient: '#0284c7',
    desc: 'شجرة الأصناف والكميات، إدارة الفروع والمخازن المتعددة، التحويلات، واستوديو طباعة الباركود.',
    sec: 'inventory',
    chips: [
      { label: 'المخزن العام', sec: 'inventory' },
      { label: 'استوديو الباركود', sec: 'barcode' },
      { label: 'تحويل مخزني', action: 'transfer_modal' },
      { label: 'الفروع والمخازن', action: 'warehouses_modal' }
    ]
  },
  {
    id: 'finance',
    title: 'المالية والخزينة والحسابات',
    enTitle: 'Finance & Treasury',
    iconName: 'finance',
    gradient: '#7c3aed',
    desc: 'دفتر اليومية وحركة السيولة النقدية، مقبوضات ومصروفات، شجرة الحسابات، ومكافآت الفنيين.',
    sec: 'finance',
    chips: [
      { label: 'نظرة مالية عامة', sec: 'finance', tab: 'overview' },
      { label: 'حركة الخزينة والدرج', sec: 'cashdrawer' },
      { label: 'دفتر اليومية العامة', sec: 'daily' },
      { label: 'شجرة الحسابات', sec: 'finance', tab: 'accounts' },
      { label: 'سلف الموظفين', sec: 'finance', tab: 'advances' },
      { label: 'مسير الرواتب', sec: 'finance', tab: 'payroll' },
      { label: 'مكافآت الفنيين', sec: 'finance', tab: 'bonus' }
    ]
  },
  {
    id: 'admin',
    title: 'الإدارة والرقابة والنظام',
    enTitle: 'Admin & System Control',
    iconName: 'audit',
    gradient: '#475569',
    desc: 'سجل الرقابة الشامل وتصاريح الحذف، إدارة المستخدمين وصلاحيات الشاشات، وإعدادات المظهر والواتساب.',
    sec: 'audit',
    chips: [
      { label: 'الرقابة والتصاريح', sec: 'audit' },
      { label: 'المستخدمين والصلاحيات', sec: 'users' },
      { label: 'إعدادات النظام', sec: 'settings' }
    ]
  }
];

/* ---------------- Universal Command Palette (Cmd + K / Odoo 20 Global Search) ---------------- */
function openCommandPalette(initialQuery=''){
  if(typeof openOdooGlobalSearch === 'function'){
    return openOdooGlobalSearch(initialQuery);
  }
  const existing = document.getElementById('cmdPaletteModal');
  if(existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'cmd-palette-overlay';
  overlay.id = 'cmdPaletteModal';

  overlay.innerHTML = `
    <div class="cmd-palette-box">
      <div class="cmd-palette-header">
        <span style="font-size:18px;color:var(--primary);display:inline-flex;align-items:center;">${getSvgIcon('search', 18)}</span>
        <input type="text" class="cmd-palette-input" id="cmdSearchInput" placeholder="ابحث في الإيصالات، العملاء، الفواتير، الأصناف، أو الشاشات..." value="${escapeHtml(initialQuery)}" autofocus>
        <span class="kbd-shortcut">ESC للخروج</span>
      </div>
      <div class="cmd-palette-results" id="cmdResultsBox">
        <div style="text-align:center;padding:24px;color:var(--ink-secondary);font-size:12.5px;">
          اكتب كلمة البحث للوصول الفوري لأي إيصال، عميل، صنف، فاتورة أو شاشة في النظام
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const input = overlay.querySelector('#cmdSearchInput');
  const resultsBox = overlay.querySelector('#cmdResultsBox');

  overlay.onclick = (e)=>{ if(e.target === overlay) overlay.remove(); };
  document.addEventListener('keydown', function escHandler(e){
    if(e.key === 'Escape' && document.getElementById('cmdPaletteModal')){
      overlay.remove();
      document.removeEventListener('keydown', escHandler);
    }
  });

  function performSearch(q){
    const clean = String(q||'').trim().toLowerCase();
    if(!clean){
      resultsBox.innerHTML = `
        <div class="cmd-group-title">إجراءات سريعة واختصارات التنقل</div>
        <div class="cmd-item" data-cmd="act_new_receipt">
          <div class="cmd-item-left"><div class="cmd-item-icon">${getSvgIcon('plus', 16)}</div><div><div class="cmd-item-title">استلام جهاز صيانة جديد</div><div class="cmd-item-sub">فتح إيصال استلام وفحص جديد</div></div></div>
          <span class="cmd-item-badge">صيانة</span>
        </div>
        <div class="cmd-item" data-cmd="act_pos">
          <div class="cmd-item-left"><div class="cmd-item-icon">${getSvgIcon('pos', 16)}</div><div><div class="cmd-item-title">نقطة البيع السريعة (POS)</div><div class="cmd-item-sub">شاشة الكاشير والباركود</div></div></div>
          <span class="cmd-item-badge">مبيعات</span>
        </div>
        <div class="cmd-item" data-cmd="act_barcode">
          <div class="cmd-item-left"><div class="cmd-item-icon">${getSvgIcon('barcode', 16)}</div><div><div class="cmd-item-title">استوديو طباعة الباركود والملصقات</div><div class="cmd-item-sub">طباعة استيكر للأصناف وأجهزة الصيانة</div></div></div>
          <span class="cmd-item-badge">باركود</span>
        </div>
        <div class="cmd-item" data-cmd="act_new_daily">
          <div class="cmd-item-left"><div class="cmd-item-icon">${getSvgIcon('daily', 16)}</div><div><div class="cmd-item-title">تسجيل حركة نقدية باليومية</div><div class="cmd-item-sub">تسجيل وارد، منصرف، أو نثريات بالخزينة</div></div></div>
          <span class="cmd-item-badge">يومية</span>
        </div>
        <div class="cmd-item" data-cmd="act_new_invoice">
          <div class="cmd-item-left"><div class="cmd-item-icon">${getSvgIcon('invoices', 16)}</div><div><div class="cmd-item-title">إصدار فاتورة ضريبية أو بيان سعر</div><div class="cmd-item-sub">إنشاء فاتورة رسمية أو عرض أسعار للعميل</div></div></div>
          <span class="cmd-item-badge">فواتير</span>
        </div>
        <div class="cmd-item" data-cmd="act_new_item">
          <div class="cmd-item-left"><div class="cmd-item-icon">${getSvgIcon('package', 16)}</div><div><div class="cmd-item-title">إضافة صنف جديد بالمخزن</div><div class="cmd-item-sub">تسجيل منتج أو قطعة غيار بالباركود</div></div></div>
          <span class="cmd-item-badge">مخزن</span>
        </div>
        <div class="cmd-item" data-cmd="act_settings">
          <div class="cmd-item-left"><div class="cmd-item-icon">${getSvgIcon('settings', 16)}</div><div><div class="cmd-item-title">الإعدادات وتخصيص النظام</div><div class="cmd-item-sub">المظهر، الثيمات، تصنيفات الأجهزة، رسائل واتساب، وبنود الضمان</div></div></div>
          <span class="cmd-item-badge">إعدادات</span>
        </div>
      `;
      attachCmdClicks();
      return;
    }

    // Receipts Match
    const receipts = (state.receipts || []).filter(r => 
      String(r.receiptNumber||'').toLowerCase().includes(clean) ||
      String((r.customer||{}).name||'').toLowerCase().includes(clean) ||
      String((r.customer||{}).phone||'').toLowerCase().includes(clean) ||
      String((r.device||{}).category||'').toLowerCase().includes(clean) ||
      String((r.device||{}).brand||'').toLowerCase().includes(clean) ||
      String((r.device||{}).model||'').toLowerCase().includes(clean) ||
      (r.faults||[]).some(f=>String(f).toLowerCase().includes(clean))
    ).slice(0, 6);

    // Invoices Match
    const invoices = (state.invoices || []).filter(i => 
      String(i.invoiceNumber||'').toLowerCase().includes(clean) ||
      String(i.customerName||'').toLowerCase().includes(clean) ||
      String(i.customerPhone||'').toLowerCase().includes(clean)
    ).slice(0, 4);

    // Inventory Match
    const items = (state.inventory || []).filter(i => 
      String(i.Name||'').toLowerCase().includes(clean) ||
      String(i.Barcode||'').toLowerCase().includes(clean) ||
      String(i.Category||'').toLowerCase().includes(clean)
    ).slice(0, 5);

    // Sections Match
    const matchedSections = Object.entries(SECTION_INFO).filter(([k, info]) => 
      info.label.toLowerCase().includes(clean) || info.desc.toLowerCase().includes(clean)
    );

    let html = '';

    if(receipts.length > 0){
      html += `<div class="cmd-group-title">إيصالات الصيانة والأجهزة (${receipts.length})</div>`;
      html += receipts.map(r => {
        const st = STATUSES.find(s=>s.v===r.status) || STATUSES[0];
        const rem = Number(r.cost||0)+Number(r.partsCost||0)-Number(r.deposit||0)+Number(r.refunded||0);
        return `
          <div class="cmd-item" data-cmd="open_receipt" data-id="${escapeHtml(r.id)}">
            <div class="cmd-item-left">
              <div class="cmd-item-icon">${getSvgIcon('maintenance', 16)}</div>
              <div>
                <div class="cmd-item-title">${escapeHtml(r.receiptNumber)} — ${escapeHtml(r.customer?.name || '')} <span style="font-weight:normal;color:var(--ink-secondary);">(${escapeHtml(r.device?.category || '')} ${escapeHtml(r.device?.brand || '')})</span></div>
                <div class="cmd-item-sub">العطل: ${escapeHtml((r.faults||[]).join('، ')||'-')} • المتبقي: ${rem.toLocaleString()} ج.م</div>
              </div>
            </div>
            <span class="status-badge ${escapeHtml(st.cls)}">${escapeHtml(r.status)}</span>
          </div>
        `;
      }).join('');
    }

    if(invoices.length > 0){
      html += `<div class="cmd-group-title">الفواتير وعروض الأسعار (${invoices.length})</div>`;
      html += invoices.map(i => `
        <div class="cmd-item" data-cmd="open_invoice" data-id="${escapeHtml(i.id)}">
          <div class="cmd-item-left">
            <div class="cmd-item-icon">${getSvgIcon('invoices', 16)}</div>
            <div>
              <div class="cmd-item-title">${escapeHtml(i.invoiceNumber)} — ${escapeHtml(i.customerName)}</div>
              <div class="cmd-item-sub">الإجمالي: ${Number(i.netTotal||i.total||0).toLocaleString()} ج.م • ${escapeHtml(cleanDate(i.date))}</div>
            </div>
          </div>
          <span class="cmd-item-badge">${i.isPaid ? 'مسددة' : 'معلقة'}</span>
        </div>
      `).join('');
    }

    if(items.length > 0){
      html += `<div class="cmd-group-title">المخزن والأصناف (${items.length})</div>`;
      html += items.map(item => `
        <div class="cmd-item" data-cmd="open_item" data-name="${escapeHtml(item.Name)}">
          <div class="cmd-item-left">
            <div class="cmd-item-icon">${getSvgIcon('package', 16)}</div>
            <div>
              <div class="cmd-item-title">${escapeHtml(item.Name)}</div>
              <div class="cmd-item-sub">الكمية: ${Number(item.Quantity||0)} • السعر: ${Number(item.SellPrice||item.Price||0)} ج.م ${item.Barcode?'• باركود: '+escapeHtml(item.Barcode):''}</div>
            </div>
          </div>
          <span class="cmd-item-badge">${escapeHtml(item.Category||'عام')}</span>
        </div>
      `).join('');
    }

    if(matchedSections.length > 0){
      html += `<div class="cmd-group-title">شاشات وأقسام النظام (${matchedSections.length})</div>`;
      html += matchedSections.map(([k, info]) => `
        <div class="cmd-item" data-cmd="goto_sec" data-sec="${k}">
          <div class="cmd-item-left">
            <div class="cmd-item-icon">${info.icon}</div>
            <div>
              <div class="cmd-item-title">${info.label}</div>
              <div class="cmd-item-sub">${info.desc}</div>
            </div>
          </div>
          <span class="cmd-item-badge">انتقال</span>
        </div>
      `).join('');
    }

    if(!html){
      html = `<div style="text-align:center;padding:30px;color:var(--ink-secondary);">لم يتم العثور على نتائج مطابقة لـ "<b>${escapeHtml(q)}</b>"</div>`;
    }

    resultsBox.innerHTML = html;
    attachCmdClicks();
  }

  function attachCmdClicks(){
    resultsBox.querySelectorAll('[data-cmd]').forEach(item => {
      item.onclick = ()=>{
        const cmd = item.dataset.cmd;
        overlay.remove();
        if(cmd === 'act_new_receipt'){
          state.currentSection = 'maintenance';
          state.tab = 'new';
          render();
          startNewDraft();
        } else if(cmd === 'act_pos'){
          state.currentSection = 'pos';
          render();
        } else if(cmd === 'act_barcode'){
          state.currentSection = 'barcode';
          render();
        } else if(cmd === 'act_new_daily'){
          state.currentSection = 'daily';
          render();
          openDailyEntryModal();
        } else if(cmd === 'act_new_invoice'){
          state.currentSection = 'invoices';
          render();
          openInvoiceModal();
        } else if(cmd === 'act_new_item'){
          state.currentSection = 'inventory';
          render();
          openItemModal();
        } else if(cmd === 'goto_sec'){
          state.currentSection = item.dataset.sec;
          render();
        } else if(cmd === 'open_receipt'){
          const r = findReceiptByIdOrNum(item.dataset.id);
          if(r){
            state.currentSection = 'maintenance';
            render();
            openReceiptDetail(r);
          }
        } else if(cmd === 'open_invoice'){
          const inv = state.invoices.find(x => x.id === item.dataset.id);
          if(inv){
            openInvoicePrint(inv, 'invoice');
          }
        } else if(cmd === 'open_item'){
          state.currentSection = 'inventory';
          render();
        } else if(cmd === 'act_settings'){
          state.currentSection = 'settings';
          render();
        }
      };
    });
  }

  input.oninput = (e)=>performSearch(e.target.value);
  performSearch(initialQuery);
}

function openDailyEntryModal(defaultType = 'expense'){
  return openRecordTransactionModal(defaultType);
}

function openItemModal(editItem = null, cloneMode = false, defaultCategory = 'صيانة'){
  return openInventoryItemModal(editItem, cloneMode, defaultCategory);
}

// Global Keyboard Shortcut listener (Cmd+K / Ctrl+K / Ctrl+B / F6 / F7)
if(!window.__globalShortcutsRegistered){
  window.__globalShortcutsRegistered = true;
  window.__sidebarShortcutRegistered = true;
  window.addEventListener('keydown', (e)=>{
    if((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K' || e.key === 'ك')){
      e.preventDefault();
      openCommandPalette();
    } else if((e.metaKey || e.ctrlKey) && (e.key === 'b' || e.key === 'B' || e.key === 'لا')){
      const tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      if(tag !== 'input' && tag !== 'textarea' && !(document.activeElement && document.activeElement.isContentEditable)){
        e.preventDefault();
        if(state.currentSection === null){
          toggleDockExpanded();
        } else if(typeof toggleSidebar === 'function'){
          toggleSidebar();
        }
      }
    } else if(e.key === 'F6' && state.currentSection === 'pos'){
      e.preventDefault();
      if(typeof holdCurrentCart === 'function') holdCurrentCart();
    } else if(e.key === 'F7' && state.currentSection === 'pos'){
      e.preventDefault();
      if(typeof openHeldCartsModal === 'function') openHeldCartsModal();
    }
  });
}

/* ---------------- Executive Command Center (Enterprise Core Modern Emerald Hub) ---------------- */
function renderExecutiveCommandCenter(app){
  const expandBtn = document.getElementById("sidebarExpandBtn");
  if(expandBtn) expandBtn.classList.remove("visible");
  if(state.dockExpanded === undefined){
    state.dockExpanded = localStorage.getItem('microerp_dock_expanded') === 'true';
  }
  normalizeUserSections(state.user);
  const today = new Date().toISOString().slice(0, 10);

  // Operational telemetry
  const allTx = (typeof getUnifiedDailyTransactions === 'function' ? getUnifiedDailyTransactions() : []);
  const todayIncome = (state.payments || []).filter(p => String(p.Date||'').slice(0,10) === today).reduce((s,p) => s + Number(p.Amount||0), 0);
  const todayExpenses = (state.expenses || []).filter(e => String(e.Date||'').slice(0,10) === today).reduce((s,e) => s + Number(e.Amount||0), 0);
  const netCashToday = todayIncome - todayExpenses;
  const currentDrawerCash = allTx.length ? allTx[allTx.length - 1].runningBalance : (netCashToday > 0 ? netCashToday : 0);

  const inProgressRepairs = (state.receipts || []).filter(r => r.status === 'قيد الفحص' || r.status === 'الصيانة').length;
  const readyRepairs = (state.receipts || []).filter(r => r.status === 'مكتمل').length;
  const deliveredToday = (state.receipts || []).filter(r => r.status === 'تم التسليم' && String(r.updatedAt||r.date||'').slice(0,10) === today).length;

  const todaySales = (state.sales || []).filter(s => String(s.Date||'').slice(0,10) === today);
  const todaySalesTotal = todaySales.reduce((s,x) => s + Number(x.Total||0), 0);

  const unpaidInvoices = (state.invoices || []).filter(i => !i.isPaid);
  const receivablesTotal = unpaidInvoices.reduce((s, i) => s + (Number(i.total||i.Total||0) - Number(i.paidAmount||0)), 0);
  const pendingAuthsCount = (state.authRequests || []).filter(r => r.status === 'pending').length;

  // 7-day operational activity for Engagement Bar Chart
  const dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const weekData = [];
  for(let i = 6; i >= 0; i--){
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const name = dayNames[d.getDay()];
    const rCount = (state.receipts||[]).filter(r => String(r.date||r.createdAt||'').slice(0,10) === iso).length;
    const sCount = (state.sales||[]).filter(s => String(s.Date||'').slice(0,10) === iso).length;
    weekData.push({ iso, name, count: rCount + sCount, rCount, sCount });
  }

  // Unified recent operations history filtered by permissions (normalized schema keys)
  const opsList = [];
  if(canUserAccessSection('maintenance')){
    (state.receipts || []).slice(-12).forEach(r => {
      const rNum = r.receiptNumber || r.ReceiptNumber || r.id || '';
      const cName = (r.customer && r.customer.name) || r.customerName || r.CustomerName || 'عميل';
      const dLabel = r.device ? [r.device.category, r.device.brand, r.device.model].filter(Boolean).join(' ') : (r.deviceType || 'جهاز');
      const totalAmt = Number(r.cost || 0) + Number(r.partsCost || 0);
      opsList.push({
        type: 'receipt',
        icon: getSvgIcon('maintenance', 18),
        title: `إيصال صيانة #${rNum}`,
        sub: `${cName} — ${dLabel || 'جهاز'}`,
        section: 'صيانة',
        sectionColor: '#059669',
        date: r.date || r.Date || r.createdAt || today,
        status: r.status || 'قيد العمل',
        statusClass: (r.status === 'تم التسليم' || r.status === 'مكتمل') ? 'hub-badge-green' : 'status-badge st-info',
        amount: totalAmt,
        raw: r
      });
    });
  }
  if(canUserAccessSection('pos') || canUserAccessSection('invoices')){
    (state.sales || []).slice(-12).forEach(s => {
      const sNum = s.ID || s.id || s.InvoiceNum || '';
      const sCust = s.CustomerName || s.customerName || s.Customer || 'عميل نقدي';
      const sSummary = s.ItemsSummary || s.itemsSummary || (Array.isArray(s.Items) ? `${s.Items.length} أصناف` : '');
      opsList.push({
        type: 'sale',
        icon: getSvgIcon('pos', 18),
        title: `مبيعات كاشير #${sNum}`,
        sub: `${sCust}${sSummary ? ` (${sSummary})` : ''}`,
        section: 'مبيعات',
        sectionColor: '#10b981',
        date: s.Date || s.date || today,
        status: 'تم البيع',
        statusClass: 'hub-badge-green',
        amount: Number(s.Total || s.total || 0),
        raw: s
      });
    });
  }
  if(canUserAccessSection('daily') || canUserAccessSection('finance')){
    (state.payments || []).slice(-8).forEach(p => {
      const pRef = p.ReceiptNumber ? `إيصال #${p.ReceiptNumber}` : (p.Notes || p.Description || p.Customer || 'سند نقدية بالخزينة');
      opsList.push({
        type: 'payment',
        icon: getSvgIcon('finance', 18),
        title: `توريد / سند قبض نقدية`,
        sub: `${pRef}`,
        section: 'خزينة',
        sectionColor: '#0284c7',
        date: p.Date || p.date || today,
        status: 'تم الإيداع',
        statusClass: 'hub-badge-green',
        amount: Number(p.Amount || p.amount || 0),
        raw: p
      });
    });
    (state.expenses || []).slice(-8).forEach(e => {
      opsList.push({
        type: 'expense',
        icon: getSvgIcon('trendDown', 18),
        title: `سند صرف / نثريات`,
        sub: `${e.Title || e.Description || e.Category || 'مصروف عام'}`,
        section: 'خزينة',
        sectionColor: '#ef4444',
        date: e.Date || e.date || today,
        status: 'تم الصرف',
        statusClass: 'status-badge st-warning',
        amount: -Number(e.Amount || e.amount || 0),
        raw: e
      });
    });
  }
  opsList.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const recentOps = opsList.slice(0, 6);

  // Render full Enterprise Core canvas with unified fixed topbar
  if(typeof document !== 'undefined' && document.body && document.body.classList){
    document.body.classList.add('has-unified-topbar');
  }
  app.innerHTML = `
    <div class="hub-canvas">
      ${buildUnifiedTopbarHtml()}

      <!-- Main Shell (Dock + Workspace) -->
      <div class="hub-shell">
        <div class="hub-dock-backdrop" id="hubDockBackdrop"></div>
        
        <!-- Side Dock Rail -->
        <aside class="hub-dock ${state.dockExpanded ? 'expanded' : ''}" id="hubDock">
          <button class="hub-dock-btn active" id="dockHome" title="لوحة القيادة (تبديل عرض القائمة Ctrl+B)">${getSvgIcon('dashboard', 18)}<span class="hub-dock-label">الرئيسية</span></button>
          ${canUserAccessSection('maintenance') ? `<button class="hub-dock-btn" id="dockMaint" title="مركز الصيانة">${getSvgIcon('maintenance', 18)}<span class="hub-dock-label">مركز الصيانة</span></button>` : ''}
          ${canUserAccessSection('pos') ? `<button class="hub-dock-btn" id="dockPos" title="نقطة البيع (POS)">${getSvgIcon('pos', 18)}<span class="hub-dock-label">نقطة البيع</span></button>` : ''}
          ${canUserAccessSection('inventory') ? `<button class="hub-dock-btn" id="dockInv" title="المخزن العام">${getSvgIcon('inventory', 18)}<span class="hub-dock-label">المخزن العام</span></button>` : ''}
          ${canUserAccessSection('barcode') ? `<button class="hub-dock-btn" id="dockBarcode" title="استوديو الباركود">${getSvgIcon('barcode', 18)}<span class="hub-dock-label">استوديو الباركود</span></button>` : ''}
          ${canUserAccessSection('finance') ? `<button class="hub-dock-btn" id="dockFinance" title="القسم المالي والمحاسبي">${getSvgIcon('finance', 18)}<span class="hub-dock-label">القسم المالي</span></button>` : ''}
          ${canUserAccessSection('cashdrawer') ? `<button class="hub-dock-btn" id="dockCashdrawer" title="حركة الخزينة والدرج">${getSvgIcon('cashdrawer', 18)}<span class="hub-dock-label">حركة الخزينة</span></button>` : ''}
          ${canUserAccessSection('daily') ? `<button class="hub-dock-btn" id="dockDaily" title="دفتر اليومية العامة">${getSvgIcon('daily', 18)}<span class="hub-dock-label">اليومية العامة</span></button>` : ''}
          ${canUserAccessSection('invoices') ? `<button class="hub-dock-btn" id="dockInvoice" title="الفواتير وعروض الأسعار">${getSvgIcon('invoices', 18)}<span class="hub-dock-label">الفواتير</span></button>` : ''}
          ${canUserAccessSection('cameras') ? `<button class="hub-dock-btn" id="dockCameras" title="كاميرات المراقبة">${getSvgIcon('cameras', 18)}<span class="hub-dock-label">كاميرات المراقبة</span></button>` : ''}
          ${canUserAccessSection('audit') ? `<button class="hub-dock-btn" id="dockAudit" title="الرقابة والتصاريح">${getSvgIcon('audit', 18)}<span class="hub-dock-label">الرقابة</span></button>` : ''}
          ${canUserAccessSection('settings') ? `<button class="hub-dock-btn" id="dockSettings" title="الإعدادات">${getSvgIcon('settings', 18)}<span class="hub-dock-label">الإعدادات</span></button>` : ''}
          <div style="flex:1;"></div>
          <button class="hub-dock-btn" id="dockLogout" style="color:#ef4444;" title="تسجيل الخروج">${getSvgIcon('logout', 18)}<span class="hub-dock-label">تسجيل الخروج</span></button>
        </aside>

        <!-- Workspace Area -->
        <main class="hub-workspace">
          
          <!-- Greeting Hero Row + Odoo 20 Omnibar -->
          <div class="hub-hero">
            <div>
              <h1 class="hub-hero-title">مرحباً بعودتك، ${escapeHtml(state.user.name)}</h1>
              <div class="hub-hero-sub">${new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div>
            </div>
            <button type="button" class="hub-omnibar-btn" id="hubHeroSearchBtn">
              <span style="color:var(--primary);display:inline-flex;">${getSvgIcon('search', 16)}</span>
              <span>ابحث في الإيصالات، العملاء، الفواتير، المخزن، أو اكتب / للأوامر...</span>
              <span class="utb-kbd" style="margin-right:auto;">⌘K</span>
            </button>
            <div class="hub-hero-controls">
              <button type="button" class="btn btn-ghost btn-sm" id="hubShortcutsBtn" title="اختصارات لوحة المفاتيح (?)">
                ${getSvgIcon('sliders', 13)} <span>الاختصارات</span>
              </button>
              <button class="hub-btn-primary" id="hubuickAddBtn">
                <span>${getSvgIcon('plus', 14)} إضافة سريعة</span>
                <span style="font-size:11px;">▾</span>
              </button>
            </div>
          </div>

          <!-- Odoo 20 Pinned Apps & Saved Bookmarks Strip -->
          ${(() => {
            const bms = (typeof getOdooBookmarks === 'function') ? getOdooBookmarks().slice(0, 5) : [];
            if(!bms.length) return '';
            return `
              <div class="hub-pinned-strip">
                <span style="font-size:11.5px;font-weight:800;color:var(--ink-secondary);display:inline-flex;align-items:center;gap:4px;">${getSvgIcon('star', 13)} المفضلة:</span>
                ${bms.map(bm => `
                  <button type="button" class="hub-pinned-chip" data-hub-bm="${escapeHtml(bm.id)}">
                    <span style="color:#d97706;display:inline-flex;">${getSvgIcon('star', 12)}</span>
                    <span>${escapeHtml(bm.label)}</span>
                  </button>
                `).join('')}
              </div>
            `;
          })()}

          <!-- Master Modules Section -->
          <div style="margin-bottom:20px;">
            <div class="hub-modules-grid">
              ${MASTER_MODULES.filter(m => {
                if(canUserAccessSection(m.sec)) return true;
                if(m.chips && m.chips.some(c => c.sec && canUserAccessSection(c.sec))) return true;
                return false;
              }).map((m) => {
                let badgeTxt = '';
                if(m.id === 'maintenance') badgeTxt = `${inProgressRepairs} أجهزة بمركز الصيانة`;
                else if(m.id === 'sales') badgeTxt = `مبيعات اليوم: ${todaySalesTotal.toLocaleString()} ج.م`;
                else if(m.id === 'inventory') badgeTxt = `${(state.inventory||[]).length} صنف مسجل`;
                else if(m.id === 'finance') badgeTxt = `صافي اليومية: ${netCashToday>=0?'+':''}${netCashToday.toLocaleString()} ج.م`;
                else if(m.id === 'admin') badgeTxt = `${(state.users||[]).length} مستخدمين • ${pendingAuthsCount} تصاريح`;

                const allowedChips = m.chips.filter(chip => {
                  if(!chip.sec) return true;
                  return canUserAccessSection(chip.sec);
                });

                return `
                  <div class="hub-mod-card" data-mastersec="${m.sec}">
                    <div>
                      <div class="hub-mod-icon" style="background:${m.gradient};">
                        ${getSvgIcon(m.iconName || 'dashboard', 20)}
                      </div>
                      <h3 class="hub-mod-title">${m.title}</h3>
                      <div style="font-size:11px;font-weight:600;color:var(--ink-secondary);margin-bottom:6px;">${m.enTitle}</div>
                      <p class="hub-mod-desc">${m.desc}</p>
                      
                      <!-- Interactive Quick Sub-Links -->
                      <div class="hub-mod-chips">
                        ${allowedChips.map(chip => `
                          <span class="hub-mod-chip" data-chipact="${chip.action||''}" data-chipsec="${chip.sec||''}" data-chiptab="${chip.tab||''}">
                            ${chip.label}
                          </span>
                        `).join('')}
                      </div>
                    </div>

                    <div class="hub-mod-foot">
                      <span style="font-size:11px;font-weight:700;color:var(--ink-secondary);">${badgeTxt}</span>
                      <span style="font-size:12px;font-weight:700;color:var(--primary);display:inline-flex;align-items:center;gap:4px;">دخول ${getSvgIcon('arrowLeft', 12)}</span>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <!-- 3-Column Top Grid -->
          <div class="hub-top-grid">
            
            <!-- Card 1: Financial Liquidity & Cash Position -->
            ${(canUserAccessSection('daily') || canUserAccessSection('finance')) ? `
            <div class="hub-card">
              <div class="hub-card-head">
                <div>
                  <h3 class="hub-card-title">السيولة والخزينة النقدية</h3>
                </div>
                <div class="hub-popout-btn" id="hubard1Popout" title="الانتقال لليومية">${getSvgIcon('arrowLeft', 14)}</div>
              </div>

              <!-- Liquidity Stat Panel -->
              <div class="hub-liquidity-panel">
                <div class="hub-liquidity-title">الرصيد المتاح بالخزينة (ح/ 1101)</div>
                <div class="hub-liquidity-amount">${(currentDrawerCash || netCashToday || 0).toLocaleString()} <span style="font-size:13px;font-weight:600;color:var(--ink-secondary);">ج.م</span></div>
                <div class="hub-liquidity-flow">
                  <div class="hub-flow-stat">
                    <span class="hub-flow-lbl">مقبوضات اليوم</span>
                    <span class="hub-flow-val" style="color:var(--green-text);">${todayIncome.toLocaleString()} ج.م</span>
                  </div>
                  <div class="hub-flow-stat">
                    <span class="hub-flow-lbl">مصروفات اليوم</span>
                    <span class="hub-flow-val" style="color:var(--red-text);">${todayExpenses.toLocaleString()} ج.م</span>
                  </div>
                </div>
              </div>

              <!-- Net Cash Flow Summary -->
              <div class="hub-sub-metric">
                <div>
                  <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">صافي التدفق اليومي</div>
                  <div style="font-size:17px;font-weight:800;color:${netCashToday >= 0 ? 'var(--green-text)' : 'var(--red-text)'};margin-top:2px;font-family:var(--font-mono);">
                    ${netCashToday >= 0 ? '+' : ''}${netCashToday.toLocaleString()} <span style="font-size:11px;font-weight:600;">ج.م</span>
                  </div>
                </div>
                <span class="hub-badge-green">
                  <span>${netCashToday >= 0 ? 'فائض نقدي' : 'عجز مؤقت'}</span>
                  ${netCashToday >= 0 ? getSvgIcon('trendUp', 12) : getSvgIcon('trendDown', 12)}
                </span>
              </div>
            </div>
            ` : ''}

            <!-- Card 2: Operations Activity -->
            ${(canUserAccessSection('maintenance') || canUserAccessSection('pos')) ? `
            <div class="hub-card">
              <div class="hub-card-head">
                <div>
                  <h3 class="hub-card-title">حركة العمليات والتشغيل</h3>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  <div class="hub-popout-btn" id="hubard2Popout" title="الانتقال للصيانة">${getSvgIcon('arrowLeft', 14)}</div>
                </div>
              </div>

              <!-- 4-Stage Maintenance Funnel -->
              <div class="hub-ops-funnel">
                <div class="hub-ops-cell">
                  <span class="hub-ops-cell-lbl">قيد الفحص</span>
                  <span class="hub-ops-cell-val">${(state.receipts || []).filter(r => r.status === 'قيد الفحص').length}</span>
                </div>
                <div class="hub-ops-cell">
                  <span class="hub-ops-cell-lbl">قيد العمل</span>
                  <span class="hub-ops-cell-val" style="color:var(--primary);">${inProgressRepairs}</span>
                </div>
                <div class="hub-ops-cell">
                  <span class="hub-ops-cell-lbl">جاهز للتسليم</span>
                  <span class="hub-ops-cell-val" style="color:var(--green-text);">${readyRepairs}</span>
                </div>
                <div class="hub-ops-cell">
                  <span class="hub-ops-cell-lbl">تم تسليمه اليوم</span>
                  <span class="hub-ops-cell-val">${deliveredToday}</span>
                </div>
              </div>

              <!-- Activity Completion Metric -->
              <div class="hub-sub-metric" style="margin-top:auto;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <span style="width:8px;height:8px;border-radius:50%;background:var(--primary);display:inline-block;"></span>
                  <span style="font-size:11.5px;color:var(--ink-secondary);font-weight:700;">أجهزة بالمركز حالياً: <b style="color:var(--ink);">${inProgressRepairs + readyRepairs}</b></span>
                </div>
                <span class="hub-badge-green">${readyRepairs} جاهز للعميل</span>
              </div>
            </div>
            ` : ''}

            <!-- Card 3: Sales Balance & Point of Sale -->
            ${(canUserAccessSection('pos') || canUserAccessSection('invoices')) ? `
            <div class="hub-card">
              <div class="hub-card-head">
                <div>
                  <h3 class="hub-card-title">المبيعات ونقطة البيع</h3>
                </div>
                <div class="hub-popout-btn" id="hubard3Popout" title="الانتقال لنقطة البيع">${getSvgIcon('arrowLeft', 14)}</div>
              </div>

              <div>
                <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">مبيعات اليوم النقدية</div>
                <div style="font-size:24px;font-weight:800;color:var(--ink);margin:2px 0 6px;font-family:var(--font-mono);">
                  ${todaySalesTotal.toLocaleString()} <span style="font-size:13px;font-weight:600;color:var(--ink-secondary);">ج.م</span>
                </div>
              </div>

              <!-- Real 7-Day Activity Sparkline -->
              <div style="width:100%;height:58px;margin:2px 0 8px;overflow:hidden;">
                ${(() => {
                  const maxVal = Math.max(1, ...weekData.map(w => w.count));
                  const hasAny = weekData.some(w => w.count > 0);
                  if(!hasAny){
                    return `<div style="height:100%;display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--ink-secondary);background:var(--paper3);border-radius:var(--radius-xs);border:1px dashed var(--line);">لا توجد مبيعات أو عمليات خلال آخر 7 أيام</div>`;
                  }
                  const pts = weekData.map((w, idx) => {
                    const x = Math.round((idx / Math.max(1, weekData.length - 1)) * 272) + 4;
                    const y = Math.round(54 - (w.count / maxVal) * 44);
                    return { x, y, name: w.name, count: w.count };
                  });
                  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                  const areaPath = `${linePath} L ${pts[pts.length-1].x} 62 L ${pts[0].x} 62 Z`;
                  const lastPt = pts[pts.length - 1];
                  return `<svg viewBox="0 0 280 65" style="width:100%;height:100%;overflow:visible;" aria-label="نشاط آخر 7 أيام">
                    <defs>
                      <linearGradient id="hubparkGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#059669" stop-opacity="0.28"/>
                        <stop offset="100%" stop-color="#059669" stop-opacity="0.0"/>
                      </linearGradient>
                    </defs>
                    <path d="${areaPath}" fill="url(#hubparkGrad)"/>
                    <path d="${linePath}" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
                    <circle cx="${lastPt.x}" cy="${lastPt.y}" r="4" fill="var(--primary)" stroke="#ffffff" stroke-width="2"/>
                  </svg>`;
                })()}
              </div>

              <!-- Pill Actions: Deposit & Cash Out -->
              <div class="hub-pill-actions">
                <button class="hub-btn-action-green" id="hubtnDeposit">
                  <span>قبض وإيداع</span>
                  ${getSvgIcon('arrowUp', 12)}
                </button>
                <button class="hub-btn-action-light" id="hubtnWithdraw">
                  <span>صرف نقدي</span>
                  ${getSvgIcon('arrowDown', 12)}
                </button>
              </div>

              <!-- Accounts Receivable Box -->
              <div class="hub-sub-metric" style="margin-top:14px;">
                <div>
                  <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">مستحقات وفواتير آجلة</div>
                  <div style="font-size:15px;font-weight:800;color:var(--ink);margin-top:1px;font-family:var(--font-mono);">
                    ${receivablesTotal.toLocaleString()} <span style="font-size:10px;font-weight:700;color:var(--ink-secondary);">ج.م</span>
                  </div>
                </div>
                <div class="hub-avatar-group" title="فريق العمل المسجل">
                  ${(() => {
                    const realUsers = Array.isArray(state.users) && state.users.length ? state.users : (state.user ? [state.user] : []);
                    const colors = ['var(--primary)', '#0284c7', '#6d28d9', '#0e7490'];
                    const shown = realUsers.slice(0, 3).map((u, idx) => {
                      const uname = String(u.Name || u.name || 'U').trim();
                      return `<div class="hub-mini-avatar" style="background:${colors[idx % colors.length]};" title="${escapeHtml(uname)}">${escapeHtml(uname.slice(0, 2).toUpperCase())}</div>`;
                    }).join('');
                    const extra = realUsers.length > 3 ? `<div class="hub-mini-avatar" style="background:#475569;font-size:10px;">+${realUsers.length - 3}</div>` : '';
                    return shown + extra;
                  })()}
                </div>
              </div>
            </div>
            ` : ''}

          </div>

          <!-- History Table Card -->
          <div class="hub-card" style="padding:20px 22px;">
            <div class="hub-card-head" style="margin-bottom:14px;">
              <div>
                <h3 class="hub-card-title" style="font-size:15px;">سجل العمليات والتحركات الأخيرة</h3>
              </div>
              <button class="btn btn-ghost btn-sm" id="hubiewAllHistory" style="border-radius:var(--radius-sm);font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">
                <span>عرض السجل الكامل باليومية</span>
                ${getSvgIcon('arrowLeft', 12)}
              </button>
            </div>

            <div class="hub-table-wrap">
              <table class="hub-history-table">
                <thead>
                  <tr>
                    <th>العملية / المستند</th>
                    <th>القسم</th>
                    <th>التاريخ والوقت</th>
                    <th>الحالة</th>
                    <th style="text-align:left;">القيمة المالية</th>
                    <th style="text-align:center;">إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  ${recentOps.length === 0 ? `
                    <tr><td colspan="6" style="text-align:center;padding:30px;color:var(--ink-secondary);">لا توجد عمليات مسجلة حديثاً.</td></tr>
                  ` : recentOps.map((op, idx) => `
                    <tr>
                      <td>
                        <div style="display:flex;align-items:center;gap:12px;">
                          <div style="width:34px;height:34px;border-radius:var(--radius-sm);background:var(--paper3);border:1px solid var(--line);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--ink);">
                            ${op.icon}
                          </div>
                          <div>
                            <div style="font-weight:700;color:var(--ink);font-size:13px;">${escapeHtml(op.title)}</div>
                            <div style="font-size:11px;color:var(--ink-secondary);margin-top:1px;">${escapeHtml(op.sub)}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span style="display:inline-block;padding:3px 8px;border-radius:var(--radius-xs);font-size:11px;font-weight:700;background:rgba(5,150,105,0.08);color:${op.sectionColor};">
                          ${escapeHtml(op.section)}
                        </span>
                      </td>
                      <td style="color:var(--ink-secondary);font-size:12px;font-weight:600;">
                        ${escapeHtml(op.date)}
                      </td>
                      <td>
                        <span class="${escapeHtml(op.statusClass)}">
                          ${escapeHtml(op.status)}
                        </span>
                      </td>
                      <td style="text-align:left;font-family:var(--font-mono);font-weight:800;font-size:13px;color:${op.amount < 0 ? 'var(--red-text)' : 'var(--green-text)'};">
                        ${op.amount > 0 ? '+' : ''}${op.amount.toLocaleString()} ج.م
                      </td>
                      <td style="text-align:center;">
                        <button class="btn btn-ghost btn-sm hub-op-view-btn" data-optype="${escapeHtml(op.type)}" data-opidx="${idx}" style="padding:4px 10px;border-radius:var(--radius-sm);font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">
                          <span>عرض</span>
                          ${getSvgIcon('eye', 12)}
                        </button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          </main>
      </div>
    </div>
  `;

  // Attach Unified Fixed Topbar handlers
  attachUnifiedTopbarHandlers(app);

  const hubDockBackdrop = document.getElementById('hubDockBackdrop');
  if(hubDockBackdrop) hubDockBackdrop.onclick = () => toggleDockExpanded(false);

  // Floating Side Dock Navigation
  const dockMap = [
    { id: 'dockHome', sec: null },
    { id: 'dockMaint', sec: 'maintenance' },
    { id: 'dockPos', sec: 'pos' },
    { id: 'dockInv', sec: 'inventory' },
    { id: 'dockBarcode', sec: 'barcode' },
    { id: 'dockFinance', sec: 'finance' },
    { id: 'dockCashdrawer', sec: 'cashdrawer' },
    { id: 'dockDaily', sec: 'daily' },
    { id: 'dockInvoice', sec: 'invoices' },
    { id: 'dockCameras', sec: 'cameras' },
    { id: 'dockAudit', sec: 'audit' },
    { id: 'dockSettings', sec: 'settings' }
  ];
  dockMap.forEach(d => {
    const btn = document.getElementById(d.id);
    if(btn){
      btn.onclick = ()=>{
        if(d.id === 'dockHome' && state.currentSection === null){
          toggleDockExpanded();
          return;
        }
        if(typeof window !== 'undefined' && window.innerWidth <= 768){
          toggleDockExpanded(false);
        }
        state.currentSection = d.sec;
        render();
      };
    }
  });
  const dockLogout = document.getElementById('dockLogout');
  if(dockLogout) dockLogout.onclick = logout;

  // Popout Buttons on 3 Top Cards
  const c1Pop = document.getElementById('hubard1Popout');
  if(c1Pop) c1Pop.onclick = ()=>{ state.currentSection = canUserAccessSection('cashdrawer') ? 'cashdrawer' : 'daily'; render(); };

  const c2Pop = document.getElementById('hubard2Popout');
  if(c2Pop) c2Pop.onclick = ()=>{ state.currentSection = 'maintenance'; render(); };

  const c3Pop = document.getElementById('hubard3Popout');
  if(c3Pop) c3Pop.onclick = ()=>{ state.currentSection = 'pos'; render(); };

  // Quick Action Buttons on Card 3
  const btnDeposit = document.getElementById('hubtnDeposit');
  if(btnDeposit){
    btnDeposit.onclick = ()=>{
      if(typeof openRecordTransactionModal === 'function'){
        openRecordTransactionModal('in');
      } else {
        state.currentSection = 'daily';
        render();
      }
    };
  }
  const btnWithdraw = document.getElementById('hubtnWithdraw');
  if(btnWithdraw){
    btnWithdraw.onclick = ()=>{
      if(typeof openRecordTransactionModal === 'function'){
        openRecordTransactionModal('out');
      } else {
        state.currentSection = 'daily';
        render();
      }
    };
  }

  // Quick Add Button (+ إضافة سريعة) & Hub Omnibar
  const hubHeroSearchBtn = document.getElementById('hubHeroSearchBtn');
  if(hubHeroSearchBtn) hubHeroSearchBtn.onclick = () => openCommandPalette();

  const hubShortcutsBtn = document.getElementById('hubShortcutsBtn');
  if(hubShortcutsBtn) hubShortcutsBtn.onclick = () => { if(typeof openOdooShortcutsModal === 'function') openOdooShortcutsModal(); };

  app.querySelectorAll('[data-hub-bm]').forEach(btn => {
    btn.onclick = () => {
      if(typeof getOdooBookmarks === 'function' && typeof restoreBookmarkSnapshot === 'function'){
        const found = getOdooBookmarks().find(x => x.id === btn.dataset.hubBm);
        if(found) restoreBookmarkSnapshot(found);
      }
    };
  });

  const quickAddBtn = document.getElementById('hubuickAddBtn');
  if(quickAddBtn){
    quickAddBtn.onclick = (e)=>{
      e.stopPropagation();
      openCommandPalette('/');
    };
  }

  // History Table "View All" Button
  const viewAllBtn = document.getElementById('hubiewAllHistory');
  if(viewAllBtn){
    viewAllBtn.onclick = ()=>{ state.currentSection = 'daily'; render(); };
  }

  // Table row view buttons
  app.querySelectorAll('.hub-op-view-btn').forEach(btn => {
    btn.onclick = ()=>{
      const idx = Number(btn.dataset.opidx);
      const item = recentOps[idx];
      if(!item) return;
      if(item.type === 'receipt'){
        state.currentSection = 'maintenance';
        render();
        if(typeof openReceiptDetail === 'function') openReceiptDetail(item.raw);
      } else if(item.type === 'sale'){
        state.currentSection = 'pos';
        render();
      } else {
        state.currentSection = 'daily';
        render();
      }
    };
  });

  // Master Module Cards & Interactive Sub-Links
  app.querySelectorAll('.hub-mod-card').forEach(card => {
    card.onclick = (e)=>{
      // If a sub-chip was clicked, don't trigger the whole card
      if(e.target.closest('.hub-mod-chip')) return;
      let targetSec = card.dataset.mastersec;
      if(!canUserAccessSection(targetSec)){
        const cardTitle = card.querySelector('.hub-mod-title')?.innerText || '';
        if(cardTitle.includes('المالية') || cardTitle.includes('الخزينة')){
          targetSec = canUserAccessSection('finance') ? 'finance' : (canUserAccessSection('cashdrawer') ? 'cashdrawer' : (canUserAccessSection('daily') ? 'daily' : null));
        } else if(cardTitle.includes('المبيعات') || cardTitle.includes('POS')){
          targetSec = canUserAccessSection('pos') ? 'pos' : (canUserAccessSection('invoices') ? 'invoices' : (canUserAccessSection('cameras') ? 'cameras' : null));
        } else if(cardTitle.includes('المخازن')){
          targetSec = canUserAccessSection('inventory') ? 'inventory' : (canUserAccessSection('barcode') ? 'barcode' : null);
        } else if(cardTitle.includes('الإدارة') || cardTitle.includes('الرقابة')){
          targetSec = canUserAccessSection('audit') ? 'audit' : (canUserAccessSection('users') ? 'users' : (canUserAccessSection('settings') ? 'settings' : null));
        }
      }
      if(targetSec && canUserAccessSection(targetSec)){
        state.currentSection = targetSec;
        render();
      }
    };
  });

  app.querySelectorAll('.hub-mod-chip').forEach(chip => {
    chip.onclick = (e)=>{
      e.stopPropagation();
      const act = chip.dataset.chipact;
      const sec = chip.dataset.chipsec;
      if(act === 'new_receipt'){
        state.currentSection = 'maintenance';
        state.tab = 'new';
        render();
        if(typeof startNewDraft === 'function') startNewDraft();
      } else if(act === 'filter_active'){
        state.currentSection = 'maintenance';
        state.tab = 'list';
        render();
      } else if(act === 'filter_ready'){
        state.currentSection = 'maintenance';
        state.tab = 'list';
        render();
      } else if(act === 'new_invoice'){
        state.currentSection = 'invoices';
        render();
        if(typeof openInvoiceModal === 'function') openInvoiceModal();
      } else if(act === 'new_daily'){
        if(typeof openRecordTransactionModal === 'function'){
          openRecordTransactionModal('in');
        } else {
          state.currentSection = 'daily';
          render();
        }
      } else if(act === 'transfer_modal'){
        if(typeof openWarehouseTransferModal === 'function') openWarehouseTransferModal();
      } else if(act === 'warehouses_modal'){
        if(typeof openWarehouseManagerModal === 'function') openWarehouseManagerModal();
      } else if(sec){
        state.currentSection = sec;
        if(chip.dataset.chiptab && sec === 'finance'){
          state.financeTab = chip.dataset.chiptab;
          if(state.financeTab === 'advances') state.hrTab = 'advances';
          else if(state.financeTab === 'payroll') state.hrTab = 'payroll';
        }
        render();
      }
    };
  });
}

function renderSectionPicker(app){
  renderExecutiveCommandCenter(app);
}

function brandHtml(subtitle){
  const logoUrl = state.settings.logoUrl;
  return `<div class="brand">
    <div class="brand-logo-wrap">
      ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" style="width:100%;height:100%;object-fit:contain;border-radius:var(--radius-sm);">` : getSvgIcon('logo', 20)}
    </div>
    <div class="brand-text" style="flex:1;min-width:0;">
      <h1 style="font-size:1.05rem;font-weight:800;color:var(--ink);margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(state.settings.shopName || 'ميكروERP')}</h1>
      <span style="font-size:0.75rem;font-weight:600;color:var(--ink-secondary);">${escapeHtml(subtitle || 'مركز الصيانة المعتمد')}</span>
    </div>
    <button type="button" class="sidebar-collapse-btn" id="sidebarCollapseBtn" title="طي القائمة الجانبية (Ctrl+B)">
      ${getSvgIcon('arrowRight', 14)}
    </button>
  </div>`;
}

function sectionSwitcherHtml(){
  const sections = state.user.sections || [];
  if(sections.length<=1) return '';
  return `<div class="nav-item" id="switchSectionBtn" style="color:var(--primary);border:1px solid rgba(5,150,105,0.22);margin:8px 12px 6px;background:var(--primary-light);border-radius:var(--radius-sm);font-weight:700;justify-content:center;box-shadow:var(--shadow-xs);transition:all 0.15s ease;">
    <span class="nav-item-icon" style="margin-left:4px;">${getSvgIcon('arrowRight', 14)}</span><span>الرجوع للمركز الرئيسي</span>
  </div>`;
}

function sidebarFootHtml(){
  return `<div class="sidebar-foot">
    <div class="user-card">
      <div class="user-avatar">${escapeHtml((state.user.name||'U')[0])}</div>
      <div class="user-info">
        <div class="user-name">${escapeHtml(state.user.name)}</div>
        <div class="role-badge">${state.user.role === 'admin' ? 'مدير عام' : 'مستخدم'}</div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;">
      <button class="theme-toggle-btn" id="sidebarThemeToggle" style="font-size:11px;padding:4px 10px;background:var(--paper);color:var(--ink);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer;font-weight:700;display:inline-flex;align-items:center;gap:5px;">${state.theme==='dark'?`${getSvgIcon('sun', 12)} فاتح`:`${getSvgIcon('moon', 12)} ليلي`}</button>
      <span id="logoutBtn" style="cursor:pointer;color:var(--red-text);font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">${getSvgIcon('logout', 13)} خروج</span>
    </div>
  </div>`;
}

function toggleDockExpanded(forceState){
  if(state.dockExpanded === undefined){
    state.dockExpanded = localStorage.getItem('microerp_dock_expanded') === 'true';
  }
  state.dockExpanded = (forceState !== undefined) ? forceState : !state.dockExpanded;
  try { localStorage.setItem('microerp_dock_expanded', state.dockExpanded ? 'true' : 'false'); } catch(e){ console.warn('[ui] dock persist:', e); }
  const dock = document.getElementById('hubDock') || document.querySelector('.hub-dock');
  if(dock){
    dock.classList.toggle('expanded', !!state.dockExpanded);
  }
  const dockHomeBtn = document.getElementById('dockHome');
  if(dockHomeBtn){
    dockHomeBtn.setAttribute('title', state.dockExpanded ? 'طي القائمة الجانبية (Ctrl+B)' : 'توسيع القائمة الجانبية (Ctrl+B)');
    dockHomeBtn.setAttribute('aria-expanded', state.dockExpanded ? 'true' : 'false');
  }
  const backdrop = document.getElementById('hubDockBackdrop');
  if(backdrop){
    backdrop.classList.toggle('visible', !!state.dockExpanded && (typeof window !== 'undefined' && window.innerWidth <= 768));
  }
}

function initSidebarToggle(){
  let expandBtn = document.getElementById('sidebarExpandBtn');
  if(!expandBtn){
    expandBtn = document.createElement('button');
    expandBtn.id = 'sidebarExpandBtn';
    expandBtn.className = 'sidebar-expand-btn';
    expandBtn.setAttribute('title', 'إظهار القائمة الجانبية (Ctrl+B)');
    expandBtn.innerHTML = `${getSvgIcon('dashboard', 14)}<span>القائمة</span>`;
    document.body.appendChild(expandBtn);
  }

  // Check persisted state
  if(state.sidebarCollapsed === undefined){
    const stored = localStorage.getItem('microerp_sidebar_collapsed');
    state.sidebarCollapsed = stored !== null
      ? (stored === 'true')
      : (typeof window !== 'undefined' && window.innerWidth <= 768);
  }

  if(typeof window !== 'undefined' && !window.__sidebarMobileResizeRegistered){
    window.__sidebarMobileResizeRegistered = true;
    window.addEventListener('resize', () => {
      if(window.innerWidth <= 768 && !state.sidebarCollapsed){
        toggleSidebar(true);
      }
    });
  }

  const sb = document.querySelector('.sidebar');
  if(sb){
    sb.classList.toggle('collapsed', !!state.sidebarCollapsed);
    expandBtn.classList.toggle('visible', !!state.sidebarCollapsed);
  } else {
    expandBtn.classList.remove('visible');
  }

  expandBtn.onclick = () => toggleSidebar(false);

  const cBtn = document.getElementById('sidebarCollapseBtn');
  if(cBtn){
    cBtn.onclick = () => toggleSidebar(true);
  }
}

function toggleSidebar(forceState){
  state.sidebarCollapsed = (forceState !== undefined) ? forceState : !state.sidebarCollapsed;
  try { localStorage.setItem('microerp_sidebar_collapsed', state.sidebarCollapsed ? 'true' : 'false'); } catch(e){ console.warn('[ui] sidebar persist:', e); }
  
  const sb = document.querySelector('.sidebar');
  const expandBtn = document.getElementById('sidebarExpandBtn');
  if(sb){
    sb.classList.toggle('collapsed', state.sidebarCollapsed);
  }
  if(expandBtn){
    expandBtn.classList.toggle('visible', state.sidebarCollapsed);
  }
}

function attachSidebarHandlers(){
  const lBtn = document.getElementById('logoutBtn');
  if(lBtn) lBtn.onclick = logout;
  const tBtn = document.getElementById('sidebarThemeToggle');
  if(tBtn) tBtn.onclick = ()=>{
    applyTheme(state.theme==='dark'?'light':'dark');
    render();
  };

  initSidebarToggle();
}

function logout(){
  const token = getSessionToken();
  const rTok = (typeof getRefreshToken === 'function') ? getRefreshToken() : '';
  if ((token || rTok) && navigator.onLine) {
    try {
      apiPost('logout', { sessionToken: token, refreshToken: rTok }).catch(err => console.warn('[auth] remote logout failed:', err));
    } catch(e){
      console.warn('[auth] logout call threw synchronously:', e);
    }
  }
  if(typeof hideInlineReauthBanner === 'function') hideInlineReauthBanner();
  try{
    localStorage.removeItem('microerp_session');
    sessionStorage.removeItem('microerp_session');
    localStorage.removeItem('microerp_session_token');
    sessionStorage.removeItem('microerp_session_token');
    localStorage.removeItem('microerp_refresh_token');
    sessionStorage.removeItem('microerp_refresh_token');
    localStorage.removeItem('microerp_auth_vault');
    sessionStorage.removeItem('microtech_gemini_api_key');
    localStorage.removeItem('microtech_gemini_api_key');
    const cacheKeys = new Set(
      Object.keys(localStorage).filter(k => k.startsWith('microerp_cache_'))
    );
    if (typeof localStorage.length === 'number' && typeof localStorage.key === 'function') {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('microerp_cache_')) cacheKeys.add(k);
      }
    }
    cacheKeys.forEach(k => localStorage.removeItem(k));
  }catch(e){ console.warn('[auth] storage clear:', e); }
  if (typeof clearApiMemoryCaches === 'function') {
    clearApiMemoryCaches();
  }
  if (typeof broadcastAuthEvent === 'function') broadcastAuthEvent('logged_out', {});
  state.settings = {};
  state.receipts = [];
  state.customers = [];
  state.invoices = [];
  state.sales = [];
  state.auditLogs = [];
  state.users = [];
  state.user = null;
  state.sessionToken = null;
  state.refreshToken = null;
  state.isLocked = false;
  state.currentSection = null;
  render();
}

/* ---------------- Maintenance Section ---------------- */
function renderMaintenanceApp(app){
  const hasFinanceNav = canUserAccessSection('finance') || canUserAccessSection('invoices') || canUserAccessSection('cashdrawer') || canUserAccessSection('daily');
  const hasAdminNav = canUserAccessSection('audit') || canUserAccessSection('users') || canUserAccessSection('settings');

  app.innerHTML = `
    <div class="sidebar">
      ${brandHtml("نظام إدارة الصيانة")}
      ${sectionSwitcherHtml()}
      <div class="sidebar-nav-wrap">
        <div class="nav-section">العمليات الأساسية</div>
        ${navItem('dashboard','dashboard','لوحة التحكم')}
        ${navItem('bench','tool','طاولة الفني (My Bench)')}
        ${navItem('new','plus','إيصال استلام جديد')}
        ${navItem('archive','maintenance','أرشيف الصيانة')}
        ${navItem('customers','users','دليل وسجل العملاء')}

        ${hasFinanceNav ? `
          <div class="nav-section">الماليات والربط</div>
          ${canUserAccessSection('finance') ? `
            <div class="nav-item" id="maintToFinanceNav">
              <span class="nav-item-icon">${getSvgIcon('finance', 16)}</span><span>القسم المالي والمحاسبي</span>
            </div>
          ` : ''}
          ${canUserAccessSection('cashdrawer') ? `
            <div class="nav-item" id="maintToDrawerNav">
              <span class="nav-item-icon">${getSvgIcon('cashdrawer', 16)}</span><span>حركة الخزينة والدرج</span>
            </div>
          ` : ''}
          ${canUserAccessSection('daily') ? `
            <div class="nav-item" id="maintToDailyNav">
              <span class="nav-item-icon">${getSvgIcon('daily', 16)}</span><span>دفتر اليومية العامة</span>
            </div>
          ` : ''}
          ${canUserAccessSection('invoices') ? navItem('invoices','invoices','الفواتير وعروض الأسعار') : ''}
        ` : ''}

        <div class="nav-section">الأدوات والمخزن</div>
        ${canUserAccessSection('inventory') ? navItem('inventory','inventory','قطع غيار الصيانة') : ''}
        ${canUserAccessSection('barcode') ? `
          <div class="nav-item" id="maintToBarcodeNav">
            <span class="nav-item-icon">${getSvgIcon('barcode', 16)}</span><span>استوديو طباعة الباركود</span>
          </div>
        ` : ''}
        ${navItem('equipment','settings','معدات الورشة CMMS')}
        ${navItem('analytics','trendUp','تحليلات CMMS والربحية')}

        ${hasAdminNav ? `
          <div class="nav-section">الإدارة والتهيئة والرقابة</div>
          ${canUserAccessSection('audit') ? navItem('audit','audit',`الرقابة وسجل العمليات ${getPendingAuthCountBadge()}`) : ''}
          ${canUserAccessSection('users') ? navItem('users','users','المستخدمين والصلاحيات') : ''}
          ${canUserAccessSection('settings') ? navItem('settings','settings','مركز الإعدادات') : ''}
        ` : ''}
      </div>
      ${sidebarFootHtml()}
    </div>
    <main id="main"></main>
  `;
  const sw = document.getElementById('switchSectionBtn');
  if(sw) sw.onclick = ()=>{ state.currentSection = null; render(); };
  attachSidebarHandlers();

  document.querySelectorAll('.nav-item[data-tab]').forEach(el=>{
    el.onclick = ()=>{
      state.tab = el.dataset.tab;
      updateSidebarNav();
      if(state.tab==='new' && !state.draft){ startNewDraft(); }
      else { renderMain(); }
    };
  });

  const mFin = document.getElementById('maintToFinanceNav');
  if(mFin) mFin.onclick = ()=>{ state.currentSection = 'finance'; state.financeTab = 'overview'; render(); };
  const mDrw = document.getElementById('maintToDrawerNav');
  if(mDrw) mDrw.onclick = ()=>{ state.currentSection = 'cashdrawer'; render(); };
  const mDay = document.getElementById('maintToDailyNav');
  if(mDay) mDay.onclick = ()=>{ state.currentSection = 'daily'; render(); };
  const mBar = document.getElementById('maintToBarcodeNav');
  if(mBar) mBar.onclick = ()=>{ state.currentSection = 'barcode'; render(); };

  renderMain();
}

function navItem(tab, icon, label){
  let iconHtml = icon;
  if(SVG_ICONS[icon]){
    iconHtml = getSvgIcon(icon, 16);
  } else if(!icon || !icon.includes('<svg')) {
    const fallbackMap = {
      dashboard: 'dashboard',
      new: 'plus',
      archive: 'maintenance',
      customers: 'users',
      invoices: 'invoices',
      inventory: 'inventory',
      analytics: 'trendUp',
      audit: 'audit',
      users: 'users',
      settings: 'settings',
      pos: 'pos',
      finance: 'finance',
      cashdrawer: 'cashdrawer',
      daily: 'daily',
      barcode: 'barcode'
    };
    iconHtml = getSvgIcon(fallbackMap[tab] || 'dashboard', 16);
  }
  return `<div class="nav-item ${state.tab===tab?'active':''}" data-tab="${tab}">
    <span class="nav-item-icon">${iconHtml}</span><span>${label}</span>
  </div>`;
}

function updateSidebarNav(){
  try{
    const navs = document.querySelectorAll('.sidebar .nav-item[data-tab]');
    navs.forEach(el => {
      if(el.dataset.tab === state.tab){
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
    });
    updateUnifiedTopbarActivePill();
  }catch(e){
    console.error('Error in updateSidebarNav:', e);
  }
}

/* ---------------- Main Router ---------------- */
function renderMain(){
  // Strict Safeguard: renderMain is exclusively the sub-router for the Maintenance section.
  // Under NO circumstances should it execute or modify the DOM if the user is in another section or on the section picker.
  if(state.currentSection !== 'maintenance') return;
  const main = document.getElementById('main');
  if(!main) return;
  if(state.tab==='settings' && !canUserAccessSection('settings')){ state.tab='dashboard'; }
  if(state.tab==='users' && !canUserAccessSection('users')){ state.tab='dashboard'; }
  if(state.tab==='audit' && !canUserAccessSection('audit')){ state.tab='dashboard'; }
  if(state.tab==='invoices' && !canUserAccessSection('invoices')){ state.tab='dashboard'; }
  if(state.tab==='inventory' && !canUserAccessSection('inventory')){ state.tab='dashboard'; }

  updateSidebarNav();
  if(typeof hideUnifiedSelectionBar === 'function' && state.tab !== 'archive' && state.tab !== 'customers' && state.tab !== 'dashboard'){
    hideUnifiedSelectionBar();
  }

  if(state.tab==='dashboard') return renderDashboard(main);
  if(state.tab==='bench') return (typeof renderMyBenchView === 'function' ? renderMyBenchView(main) : renderDashboard(main));
  if(state.tab==='new') return renderForm(main);
  if(state.tab==='archive') return renderArchive(main);
  if(state.tab==='customers') return renderCustomersPage(main);
  if(state.tab==='invoices') return renderInvoicesPage(main);
  if(state.tab==='equipment') return (typeof renderWorkshopEquipmentCmms === 'function' ? renderWorkshopEquipmentCmms(main) : renderDashboard(main));
  if(state.tab==='analytics') return renderMaintenanceAnalytics(main);
  if(state.tab==='inventory') return renderInventory(main, 'صيانة', 'مخزن قطع الغيار');
  if(state.tab==='audit') return renderAuditCenterPage(main);
  if(state.tab==='users') return renderUsersManagementPage(main);
  if(state.tab==='settings') return renderSettings(main);
}

/* ---------------- Dashboard ---------------- */
function renderDashboard(main){
  const r = state.receipts || [];
  const today = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0,10);
  const inProgress = r.filter(x=>x.status==='قيد الفحص'||x.status==='الصيانة'||x.status==='بانتظار موافقة العميل'||x.status==='بانتظار قطعة غيار').length;
  const done = r.filter(x=>x.status==='مكتمل').length;
  const delivered = r.filter(x=>x.status==='تم التسليم').length;
  const todayIncome = (state.payments || []).filter(p=>String(p.Date||p.date||'').slice(0,10)===today).reduce((s,p)=>s+Number(p.Amount||p.amount||0),0);

  // 48h delayed in workshop (active maintenance taking >= 48 hours)
  const delayed48hList = r.filter(x => {
    if(x.status==='مكتمل' || x.status==='تم التسليم' || x.status==='ملغي' || x.status==='تعذرت الصيانة' || x.status==='رفض العميل') return false;
    const dStr = x.receivedAt || x.date || x.Date || '';
    if(!dStr) return false;
    const t = new Date(dStr).getTime();
    return !isNaN(t) && (Date.now() - t) / 3600000 >= 48;
  });

  // Overdue completed devices (> 7 days sitting on shelf)
  const overdueList = r.filter(x=>{
    if(x.status!=='مكتمل') return false;
    const dStr = x.updatedAt || x.receivedAt || x.date || x.Date || '';
    if(!dStr) return false;
    const t = new Date(dStr).getTime();
    return !isNaN(t) && (Date.now() - t) / 86400000 > 7;
  });

  // Remaining debt formula: Σ(Total - AmountPaid)
  const remainingDebt = r
    .filter(x => x.status !== 'ملغي' && x.status !== 'تعذرت الصيانة' && x.status !== 'رفض العميل')
    .reduce((s, x) => s + (typeof getReceiptRemaining === 'function' ? getReceiptRemaining(x) : Math.max(0, (Number(x.cost||0) + Number(x.partsCost||0) + Number(x.otherAccountAmount||0)) - Number(x.deposit||0) + Number(x.refunded||0))), 0);

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">لوحة التحكم — قسم الصيانة</h2>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <div id="networkSyncPill" class="sync-pill online" onclick="syncOfflineQueue(true)"><span class="sync-dot"></span><span>متصل</span></div>
        <button class="btn btn-ghost btn-sm" id="exportExcelDashBtn">${getSvgIcon('invoices', 14)} تصدير CSV (Excel)</button>
        <button class="btn btn-primary" id="dashNewReceiptBtn" style="font-weight:800;padding:8px 18px;box-shadow:0 2px 8px var(--primary-focus);">${getSvgIcon('plus', 14)} استلام جهاز جديد</button>
      </div>
    </div>

    <div class="stat-grid" style="grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));">
      <div class="stat-card blue" id="dashCardInProgress" style="cursor:pointer;" title="عرض الأجهزة قيد الفحص والصيانة">
        <div class="top-row">
          <span class="lbl">أجهزة قيد العمل</span>
          <div class="icon-box">${getSvgIcon('maintenance', 16)}</div>
        </div>
        <div class="num mono">${inProgress}</div>
      </div>
      <div class="stat-card green" id="dashCardDone" style="cursor:pointer;" title="عرض الأجهزة الجاهزة للتسليم">
        <div class="top-row">
          <span class="lbl">جاهزة للاستلام</span>
          <div class="icon-box">${getSvgIcon('check', 16)}</div>
        </div>
        <div class="num mono">${done}</div>
      </div>
      <div class="stat-card purple" id="dashCardDelivered" style="border-right:3px solid var(--purple);cursor:pointer;" title="عرض الأجهزة المسلمة">
        <div class="top-row">
          <span class="lbl">تم تسليمها للعملاء</span>
          <div class="icon-box">${getSvgIcon('check', 16)}</div>
        </div>
        <div class="num mono">${delivered}</div>
      </div>
      <div class="stat-card amber">
        <div class="top-row">
          <span class="lbl">مقبوضات اليوم</span>
          <div class="icon-box">${getSvgIcon('finance', 16)}</div>
        </div>
        <div class="num mono">${todayIncome.toLocaleString()} <span style="font-size:13px;font-weight:600;">ج.م</span></div>
      </div>
      <div class="stat-card amber" id="dashCardDelayed48h" style="border-right:3px solid var(--amber);cursor:pointer;" title="أجهزة قيد الصيانة تجاوزت 48 ساعة بالورشة">
        <div class="top-row">
          <span class="lbl">متأخرة بالورشة (+48 س)</span>
          <div class="icon-box" style="color:var(--amber-text);">${getSvgIcon('clock', 16)}</div>
        </div>
        <div class="num mono" style="color:var(--amber-text);">${delayed48hList.length}</div>
      </div>
      <div class="stat-card red" id="dashCardOverdue7d" style="border-right:3px solid var(--red);cursor:pointer;" title="أجهزة مكتملة لم يستلمها العملاء لأكثر من أسبوع">
        <div class="top-row">
          <span class="lbl">متروكة +7 أيام</span>
          <div class="icon-box">${getSvgIcon('alert', 16)}</div>
        </div>
        <div class="num mono">${overdueList.length}</div>
      </div>
      <div class="stat-card purple" style="border-right:3px solid var(--blue);">
        <div class="top-row">
          <span class="lbl">متبقي الصيانة والديون</span>
          <div class="icon-box">${getSvgIcon('finance', 16)}</div>
        </div>
        <div class="num mono" style="font-size:18px;">${remainingDebt.toLocaleString()} <span style="font-size:12px;font-weight:600;">ج.م</span></div>
      </div>
      <div class="stat-card" id="dashCardTotal" style="cursor:pointer;" title="عرض كل أرشيف الصيانة">
        <div class="top-row">
          <span class="lbl">إجمالي الإيصالات</span>
          <div class="icon-box">${getSvgIcon('invoices', 16)}</div>
        </div>
        <div class="num mono">${r.length}</div>
      </div>
    </div>

    ${delayed48hList.length > 0 ? `
    <div class="card" style="border-right: 4px solid var(--amber);background:rgba(245,158,11,0.06);color:var(--amber-text);padding:14px 18px;margin-bottom:14px;border-radius:var(--radius-sm);">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div style="font-size:13px;font-weight:700;display:flex;align-items:center;gap:6px;">
          ${getSvgIcon('alert', 16)}
          <span>تنبيه تشغيلي: يوجد <b>${delayed48hList.length}</b> أجهزة قيد الصيانة تجاوزت <b>48 ساعة</b> بالورشة دون إنجاز!</span>
        </div>
        <button class="btn btn-amber btn-sm" id="viewDelayed48hBtn">عرض الأجهزة المتأخرة بالورشة (${delayed48hList.length})</button>
      </div>
    </div>` : ''}

    ${overdueList.length > 0 ? `
    <div class="card" style="border-right: 4px solid var(--red);background:rgba(239,68,68,0.06);color:var(--red-text);padding:14px 18px;margin-bottom:14px;border-radius:var(--radius-sm);">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div style="font-size:13px;font-weight:700;display:flex;align-items:center;gap:6px;">
          ${getSvgIcon('alert', 16)}
          <span>يوجد <b>${overdueList.length}</b> أجهزة مكتملة وجاهزة للاستلام لم يتسلمها العملاء منذ أكثر من <b>7 أيام</b>!</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button class="btn btn-whatsapp btn-sm" id="dashBulkOverdueWaBtn">${WA_ICON} إرسال تذكيرات واتساب</button>
          <button class="btn btn-amber btn-sm" id="viewOverdueBtn">عرض الأجهزة بالأرشيف</button>
        </div>
      </div>
    </div>` : ''}

    <div id="unifiedSelectionTopSlot"></div>

    <div class="card">
      <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <h3>آخر الأجهزة المستلمة</h3>
          <div class="view-mode-toggle">
            <button type="button" class="view-mode-btn ${state.maintenanceViewMode!=='cards'?'active':''}" id="dashViewTableBtn" title="عرض جدول تفصيلي">جدول</button>
            <button type="button" class="view-mode-btn ${state.maintenanceViewMode==='cards'?'active':''}" id="dashViewCardsBtn" title="عرض بطاقات تفصيلية">بطاقات</button>
          </div>
        </div>
        <button class="btn btn-ghost btn-sm" id="dashViewAllBtn">عرض كل الأرشيف (${r.length})</button>
      </div>
      ${r.length===0 ? '<div class="empty">لا توجد أجهزة مسجلة بعد. ابدأ باستلام جهاز جديد.</div>' : renderMaintenanceView(r.slice(-6).reverse())}
    </div>
  `;

  const btnTable = document.getElementById('dashViewTableBtn');
  const btnCards = document.getElementById('dashViewCardsBtn');
  if(btnTable) btnTable.onclick = ()=>{
    state.maintenanceViewMode = 'table';
    try{ localStorage.setItem('microerp_maint_view_mode', 'table'); }catch(e){ console.warn('[ui] view mode persist:', e); }
    renderMain();
  };
  if(btnCards) btnCards.onclick = ()=>{
    state.maintenanceViewMode = 'cards';
    try{ localStorage.setItem('microerp_maint_view_mode', 'cards'); }catch(e){ console.warn('[ui] view mode persist:', e); }
    renderMain();
  };

  // Card click navigations
  const cardInProgress = document.getElementById('dashCardInProgress');
  if(cardInProgress) cardInProgress.onclick = ()=>{ state.archiveFilter.group = 'active'; state.tab = 'archive'; renderMain(); };

  const cardDone = document.getElementById('dashCardDone');
  if(cardDone) cardDone.onclick = ()=>{ state.archiveFilter.group = 'done'; state.tab = 'archive'; renderMain(); };

  const cardDelivered = document.getElementById('dashCardDelivered');
  if(cardDelivered) cardDelivered.onclick = ()=>{ state.archiveFilter.group = 'delivered'; state.tab = 'archive'; renderMain(); };

  const cardDelayed48h = document.getElementById('dashCardDelayed48h');
  if(cardDelayed48h) cardDelayed48h.onclick = ()=>{ state.archiveFilter.group = 'delayed48h'; state.tab = 'archive'; renderMain(); };

  const cardOverdue7d = document.getElementById('dashCardOverdue7d');
  if(cardOverdue7d) cardOverdue7d.onclick = ()=>{ state.archiveFilter.group = 'overdue'; state.tab = 'archive'; renderMain(); };

  const cardTotal = document.getElementById('dashCardTotal');
  if(cardTotal) cardTotal.onclick = ()=>{ state.archiveFilter.group = 'all'; state.tab = 'archive'; renderMain(); };

  updateSyncStatusPill();
  document.getElementById('dashNewReceiptBtn').onclick = ()=>{
    state.tab = 'new';
    startNewDraft();
  };
  document.getElementById('dashViewAllBtn').onclick = ()=>{
    state.tab = 'archive';
    renderMain();
  };
  document.getElementById('exportExcelDashBtn').onclick = ()=>exportReceiptsToExcel(state.receipts);

  const del48Btn = document.getElementById('viewDelayed48hBtn');
  if(del48Btn) del48Btn.onclick = ()=>{
    state.archiveFilter.group = 'delayed48h';
    state.tab = 'archive';
    renderMain();
  };

  const ovBtn = document.getElementById('viewOverdueBtn');
  if(ovBtn) ovBtn.onclick = ()=>{
    state.archiveFilter.group = 'overdue';
    state.tab = 'archive';
    renderMain();
  };
  const dashBulkWaBtn = document.getElementById('dashBulkOverdueWaBtn');
  if(dashBulkWaBtn) dashBulkWaBtn.onclick = ()=>openBulkOverdueWhatsappModal(7);
  attachRowActions(main);
  if(typeof window.renderUnifiedSelectionBar === 'function'){
    window.renderUnifiedSelectionBar();
  }
}

/* ---------------- Analytics & Charts ---------------- */
function renderMaintenanceAnalytics(main){
  if(typeof renderMaintenanceAnalyticsPro === 'function'){
    return renderMaintenanceAnalyticsPro(main);
  }
  const r = Array.isArray(state.receipts) ? state.receipts : [];
  const totalCost = r.reduce((s,x)=>s+Number(x.cost||0),0);
  const totalParts = r.reduce((s,x)=>s+Number(x.partsCost||0),0);
  const completed = r.filter(x=>x.status==='مكتمل'||x.status==='تم التسليم').length;
  const completionRate = r.length ? Math.round((completed/r.length)*100) : 0;

  // Category counts
  const catCounts = {};
  r.forEach(x=>{ const c = x.device.category||'أخرى'; catCounts[c] = (catCounts[c]||0)+1; });

  // Tech counts
  const techCounts = {};
  r.forEach(x=>{
    const t = x.technician||'غير محدد';
    if(!techCounts[t]) techCounts[t] = {total:0, done:0, income:0};
    techCounts[t].total++;
    if(x.status==='مكتمل'||x.status==='تم التسليم') techCounts[t].done++;
    techCounts[t].income += Number(x.cost||0);
  });

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">التقارير والتحليلات البيانية</h2>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat-card green"><div class="num mono">${completionRate}%</div><div class="lbl">نسبة إنجاز الصيانة</div></div>
      <div class="stat-card blue"><div class="num mono">${totalCost.toLocaleString()} ج.م</div><div class="lbl">إجمالي قيمة الخدمات</div></div>
      <div class="stat-card amber"><div class="num mono">${totalParts.toLocaleString()} ج.م</div><div class="lbl">إجمالي تكلفة قطع الغيار</div></div>
      <div class="stat-card purple"><div class="num mono">${(totalCost-totalParts).toLocaleString()} ج.م</div><div class="lbl">صافي عائد الصيانة</div></div>
    </div>

    <div class="grid2">
      <div class="card">
        <h3>فئات الأجهزة الأكثر استلاماً</h3>
        <div style="margin-top:14px;">
          ${Object.entries(catCounts).sort((a,b)=>b[1]-a[1]).map(([cat,count])=>{
            const pct = Math.round((count/r.length)*100);
            return `<div style="margin-bottom:12px;">
              <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;margin-bottom:4px;">
                <span>${escapeHtml(cat)}</span><span class="mono">${count} جهاز (${pct}%)</span>
              </div>
              <div style="background:var(--paper3);border-radius:4px;height:8px;overflow:hidden;">
                <div style="background:var(--primary);width:${pct}%;height:100%;border-radius:4px;"></div>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="card">
        <h3>إنتاجية وكفاءة الفنيين</h3>
        <div class="table-wrap" style="margin-top:12px;">
          <table>
            <thead><tr><th>الفني</th><th>المسند</th><th>المكتمل</th><th>نسبة النجاح</th><th>عائد الخدمات</th></tr></thead>
            <tbody>
              ${Object.entries(techCounts).map(([tech,stat])=>{
                const rate = stat.total ? Math.round((stat.done/stat.total)*100) : 0;
                return `<tr>
                  <td><b>${escapeHtml(tech)}</b></td>
                  <td class="mono">${stat.total}</td>
                  <td class="mono font-bold" style="color:var(--green);">${stat.done}</td>
                  <td class="mono">${rate}%</td>
                  <td class="mono font-bold">${stat.income.toLocaleString()} ج.م</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

/* ============================================================
   Odoo 20 UI Foundation & Shared Component Helpers
   ============================================================ */

/**
 * Marks active form state dirty/clean so navigation can confirm discarding unsaved edits.
 */
function markFormDirty(isDirty = true){
  state._isFormDirty = !!isDirty;
}

/**
 * Prompts the user before discarding unsaved form edits (fail-safe: returns true if clean).
 */
async function confirmDiscardDirtyChanges(message){
  if(!state._isFormDirty) return true;
  const promptMsg = message || 'توجد تعديلات غير محفوظة. هل تريد المغادرة وتجاهل التغييرات؟';
  if(typeof openConfirmModal === 'function'){
    const ok = await openConfirmModal({
      title: 'تعديلات غير محفوظة',
      message: promptMsg,
      confirmText: 'تجاهل التغييرات والمغادرة',
      cancelText: 'البقاء والمتابعة',
      confirmClass: 'btn-warning'
    });
    if(ok) state._isFormDirty = false;
    return !!ok;
  }
  state._isFormDirty = false;
  return true;
}

/**
 * Renders an Odoo 20-style Control Panel (title, breadcrumb, search, filter chips, actions, view toggle).
 */
function renderOdooControlPanel(opts = {}){
  const title = escapeHtml(opts.title || '');
  const subtitle = opts.subtitle ? `<span class="odoo-cp-sub">${escapeHtml(opts.subtitle)}</span>` : '';
  const breadcrumb = Array.isArray(opts.breadcrumb) && opts.breadcrumb.length
    ? `<nav class="odoo-breadcrumb" aria-label="مسار التنقل">${opts.breadcrumb.map((b, i) =>
        i < opts.breadcrumb.length - 1
          ? `<span>${escapeHtml(b)}</span><span class="odoo-bc-sep">/</span>`
          : `<b>${escapeHtml(b)}</b>`
      ).join('')}</nav>`
    : '';
  const searchHtml = opts.searchId
    ? `<div class="odoo-cp-search">
        <span class="odoo-cp-search-icon">${getSvgIcon('search', 14)}</span>
        <input type="text" id="${escapeHtml(opts.searchId)}" value="${escapeHtml(opts.searchValue || '')}" placeholder="${escapeHtml(opts.searchPlaceholder || 'بحث...')}">
      </div>`
    : '';
  const chipsHtml = Array.isArray(opts.chips) && opts.chips.length
    ? `<div class="odoo-cp-chips">${opts.chips.map(c =>
        `<button type="button" class="odoo-chip ${c.active ? 'active' : ''}" data-cp-chip="${escapeHtml(c.key || '')}" ${c.id ? `id="${escapeHtml(c.id)}"` : ''}>
          ${escapeHtml(c.label || '')}${c.count != null ? ` <span class="mono odoo-chip-count">${escapeHtml(c.count)}</span>` : ''}
        </button>`
      ).join('')}</div>`
    : '';
  const viewsHtml = Array.isArray(opts.views) && opts.views.length
    ? `<div class="odoo-view-toggle" role="group" aria-label="طريقة العرض">${opts.views.map(v =>
        `<button type="button" class="odoo-view-btn ${v.active ? 'active' : ''}" data-cp-view="${escapeHtml(v.key || '')}" ${v.id ? `id="${escapeHtml(v.id)}"` : ''} title="${escapeHtml(v.label || '')}">${escapeHtml(v.label || '')}</button>`
      ).join('')}</div>`
    : '';
  const actionsHtml = opts.actionsHtml || '';
  const syncPillHtml = opts.showSyncPill
    ? `<div id="networkSyncPill" class="sync-pill online" title="حالة المزامنة السحابية"><span class="sync-dot"></span><span>متصل</span></div>`
    : '';

  return `
    <div class="odoo-control-panel">
      <div class="odoo-cp-top">
        <div class="odoo-cp-heading">
          ${breadcrumb}
          <div class="odoo-cp-title-row">
            <h2 class="odoo-cp-title">${title}</h2>
            ${subtitle}
          </div>
        </div>
        <div class="odoo-cp-actions">
          ${syncPillHtml}
          ${viewsHtml}
          ${actionsHtml}
        </div>
      </div>
      ${(searchHtml || chipsHtml) ? `<div class="odoo-cp-bottom">${searchHtml}${chipsHtml}</div>` : ''}
    </div>
  `;
}

/**
 * Renders an Odoo 20 chevron Statusbar pipeline.
 */
function renderOdooStatusbar(steps = [], currentKey = ''){
  if(!Array.isArray(steps) || !steps.length) return '';
  const curIdx = steps.findIndex(s => String(s.key) === String(currentKey));
  return `
    <div class="odoo-statusbar" role="list" aria-label="مراحل الحالة">
      ${steps.map((s, idx) => {
        const isActive = idx === curIdx;
        const isDone = curIdx >= 0 && idx < curIdx;
        const cls = isActive ? 'active' : (isDone ? 'done' : '');
        const interactive = s.clickable !== false && s.key ? `data-statusbar-key="${escapeHtml(s.key)}" role="button" tabindex="0"` : 'role="listitem"';
        return `<div class="odoo-sb-step ${cls}" ${interactive}>
          <span class="odoo-sb-label">${escapeHtml(s.label || s.key || '')}</span>
        </div>`;
      }).join('')}
    </div>
  `;
}

/**
 * Renders Odoo 20 Smart Stat Buttons strip (e.g., inside item/receipt/partner forms).
 */
function renderOdooSmartButtons(buttons = []){
  if(!Array.isArray(buttons) || !buttons.length) return '';
  return `
    <div class="odoo-smart-buttons">
      ${buttons.map(b => `
        <button type="button" class="odoo-smart-btn" ${b.id ? `id="${escapeHtml(b.id)}"` : ''} ${b.key ? `data-smart-btn="${escapeHtml(b.key)}"` : ''} ${b.disabled ? 'disabled' : ''}>
          <span class="odoo-smart-icon">${b.icon ? getSvgIcon(b.icon, 16) : ''}</span>
          <span class="odoo-smart-meta">
            <span class="odoo-smart-val mono">${escapeHtml(b.value != null ? b.value : '0')}</span>
            <span class="odoo-smart-lbl">${escapeHtml(b.label || '')}</span>
          </span>
        </button>
      `).join('')}
    </div>
  `;
}

/**
 * Renders Odoo 20 Chatter activity/audit timeline.
 */
function renderOdooChatter(events = [], opts = {}){
  const list = Array.isArray(events) ? events : [];
  const title = escapeHtml(opts.title || 'سجل النشاط والملاحظات');
  return `
    <div class="odoo-chatter">
      <div class="odoo-chatter-head">
        <span>${getSvgIcon('message', 14)}</span>
        <b>${title}</b>
        <span class="odoo-chatter-count mono">${list.length}</span>
      </div>
      <div class="odoo-chatter-feed">
        ${list.length === 0
          ? `<div class="odoo-chatter-empty">لا توجد أحداث أو ملاحظات مسجلة بعد.</div>`
          : list.map(ev => {
              const typeCls = ev.type ? `odoo-ev-${escapeHtml(ev.type)}` : '';
              return `<div class="odoo-chatter-item ${typeCls}">
                <div class="odoo-chatter-dot"></div>
                <div class="odoo-chatter-body">
                  <div class="odoo-chatter-meta">
                    <b>${escapeHtml(ev.author || 'النظام')}</b>
                    ${ev.badge ? `<span class="status-badge st-info" style="font-size:10px;padding:1px 7px;">${escapeHtml(ev.badge)}</span>` : ''}
                    <span class="odoo-chatter-time mono">${escapeHtml(ev.time || '')}</span>
                  </div>
                  <div class="odoo-chatter-text">${escapeHtml(ev.text || '')}</div>
                </div>
              </div>`;
            }).join('')}
      </div>
    </div>
  `;
}

/**
 * Opens an Odoo 20-style App Switcher grid overlay filtered strictly by RBAC permissions.
 */
function openAppSwitcherModal(){
  if(typeof openOdooAppDrawer === 'function'){
    return openOdooAppDrawer();
  }
  const existing = document.getElementById('odooAppSwitcherOverlay');
  if(existing){ existing.remove(); return; }

  const allowedEntries = Object.entries(SECTION_INFO).filter(([key]) => canUserAccessSection(key));
  const overlay = document.createElement('div');
  overlay.id = 'odooAppSwitcherOverlay';
  overlay.className = 'odoo-app-switcher';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'تطبيقات النظام');

  overlay.innerHTML = `
    <div class="odoo-as-card">
      <div class="odoo-as-head">
        <div>
          <h3 style="margin:0;font-size:17px;font-weight:800;">تطبيقات نظام ${escapeHtml((state.settings && state.settings.shopName) || 'ميكروERP')}</h3>
          <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">اختر القسم للانتقال المباشر (متاح حسب صلاحياتك)</div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="odooAsCloseBtn" aria-label="إغلاق">&times;</button>
      </div>
      <div class="odoo-as-grid">
        <button type="button" class="odoo-as-tile" data-as-sec="">
          <div class="odoo-as-icon" style="background:var(--primary);">${getSvgIcon('dashboard', 22)}</div>
          <div class="odoo-as-label">المركز الرئيسي</div>
        </button>
        ${allowedEntries.map(([key, info]) => `
          <button type="button" class="odoo-as-tile ${state.currentSection === key ? 'active' : ''}" data-as-sec="${escapeHtml(key)}">
            <div class="odoo-as-icon" style="background:${escapeHtml(info.gradient || 'var(--primary)')};">${getSvgIcon(info.iconName || 'dashboard', 22)}</div>
            <div class="odoo-as-label">${escapeHtml(info.label)}</div>
          </button>
        `).join('')}
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const closeFn = () => {
    overlay.remove();
    document.removeEventListener('keydown', escFn);
  };
  const escFn = (e) => { if(e.key === 'Escape') closeFn(); };
  document.addEventListener('keydown', escFn);
  overlay.onclick = (e) => { if(e.target === overlay) closeFn(); };
  const closeBtn = overlay.querySelector('#odooAsCloseBtn');
  if(closeBtn) closeBtn.onclick = closeFn;

  overlay.querySelectorAll('[data-as-sec]').forEach(tile => {
    tile.onclick = async () => {
      const target = tile.dataset.asSec || null;
      if(target && !canUserAccessSection(target)){
        showToast('ليس لديك صلاحية للوصول لهذا القسم', 'error');
        return;
      }
      const ok = await confirmDiscardDirtyChanges();
      if(!ok) return;
      closeFn();
      state.currentSection = target;
      render();
    };
  });
}

window.renderOdooControlPanel = renderOdooControlPanel;
window.renderOdooStatusbar = renderOdooStatusbar;
window.renderOdooSmartButtons = renderOdooSmartButtons;
window.renderOdooChatter = renderOdooChatter;
window.openAppSwitcherModal = openAppSwitcherModal;
window.markFormDirty = markFormDirty;
window.confirmDiscardDirtyChanges = confirmDiscardDirtyChanges;
