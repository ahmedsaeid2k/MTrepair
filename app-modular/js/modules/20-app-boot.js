/* ---------------- Global Error Boundary ---------------- */
(function installGlobalErrorBoundary(){
  let lastErrorKey = '';
  let lastErrorAt = 0;

  function reportGlobalError(kind, errObj, fallbackMsg){
    const rawMsg = (errObj && (errObj.message || errObj.reason?.message || errObj.reason)) || fallbackMsg || 'حدث خطأ غير متوقع';
    const msg = String(rawMsg).slice(0, 220);
    const key = kind + ':' + msg;
    const now = Date.now();
    if(key === lastErrorKey && now - lastErrorAt < 4000) return;
    lastErrorKey = key;
    lastErrorAt = now;

    console.error(`[global:${kind}]`, errObj || fallbackMsg);
    try {
      if(typeof showToast === 'function'){
        showToast('تنبيه تقني: ' + msg, 'error', 5000);
      }
    } catch(toastErr){
      console.warn('[global] showToast failed:', toastErr);
    }
    try {
      if(typeof recordAuditLog === 'function' && typeof state !== 'undefined' && state && state.user){
        recordAuditLog('خطأ نظام', 'system', `[${kind}] ${msg}`, '', 'error');
      }
    } catch(auditErr){
      console.warn('[global] recordAuditLog failed:', auditErr);
    }
  }

  window.onerror = function(message, source, lineno, colno, error){
    reportGlobalError('runtime', error || { message: `${message} (${source || ''}:${lineno || 0})` }, message);
    return false;
  };

  window.addEventListener('unhandledrejection', function(event){
    reportGlobalError('promise', event ? event.reason : null, 'فشل غير معالج في عملية بالخلفية');
  });
})();

/* ---------------- Restore & Validate Session ---------------- */
(function restoreSession(){
  try{
    let saved = sessionStorage.getItem('microerp_session') || localStorage.getItem('microerp_session');
    const sTok = sessionStorage.getItem('microerp_session_token');
    const lTok = localStorage.getItem('microerp_session_token');
    let token = '';
    if (sTok && !String(sTok).startsWith('offline_token_')) token = sTok;
    else if (lTok && !String(lTok).startsWith('offline_token_')) token = lTok;
    else token = sTok || lTok || '';

    if(saved) {
      const parsed = JSON.parse(saved);
      const isValidSession = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        && typeof parsed.name === 'string' && parsed.name.trim().length > 0
        && typeof parsed.role === 'string' && parsed.role.trim().length > 0;
      if(isValidSession){
        state.user = parsed;
        if(typeof normalizeUserSections === 'function'){
          normalizeUserSections(state.user);
        }
      } else {
        console.warn('[boot] Discarding malformed session object in storage');
        sessionStorage.removeItem('microerp_session');
        localStorage.removeItem('microerp_session');
      }
    }
    if(token) {
      state.sessionToken = token;
    }
    const rTok = sessionStorage.getItem('microerp_refresh_token') || localStorage.getItem('microerp_refresh_token') || '';
    if (rTok) {
      state.refreshToken = rTok;
    }
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const authChan = new BroadcastChannel('microerp_auth');
        authChan.onmessage = (ev) => {
          const msg = ev && ev.data;
          if (!msg || !msg.type) return;
          if (msg.type === 'token_refreshed' && msg.payload && msg.payload.sessionToken) {
            state.sessionToken = msg.payload.sessionToken;
            if (typeof hideInlineReauthBanner === 'function') hideInlineReauthBanner();
            if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
          } else if (msg.type === 'session_expired') {
            if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
          } else if (msg.type === 'logged_out') {
            state.user = null;
            state.sessionToken = null;
            state.refreshToken = null;
            if (typeof render === 'function') render();
          }
        };
      } catch (bcErr) { console.warn('[boot] auth channel:', bcErr); }
    }
  }catch(e){
    console.warn('[boot] Failed to restore session:', e);
    try {
      sessionStorage.removeItem('microerp_session');
      localStorage.removeItem('microerp_session');
    } catch(rmErr){
      console.warn('[boot] Failed to clear corrupt session:', rmErr);
    }
  }
})();

/* ---------------- Sync v3 IndexedDB Hydration (Zero White-Screen Boot) ---------------- */
let _idbBootHydrationPromise = null;

function _mergeIdbSettingsIntoState(rawSettings) {
  if (!rawSettings || typeof state === 'undefined' || !state) return false;
  const preservedGeminiKey = (state.settings && state.settings.gemini && state.settings.gemini.apiKey)
    || (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('microtech_gemini_api_key') || '' : '');

  let nextObj = null;
  if (Array.isArray(rawSettings)) {
    if (!rawSettings.length) return false;
    nextObj = {};
    for (const row of rawSettings) {
      if (!row || typeof row !== 'object') continue;
      if (row.Key !== undefined) {
        let v = row.Value;
        if (typeof v === 'string' && (v.startsWith('{') || v.startsWith('['))) {
          try { v = JSON.parse(v); } catch (parseErr) { console.warn('[boot:idb] settings parse skipped for', row.Key, parseErr); }
        }
        nextObj[row.Key] = v;
      } else if (row._id === 'settings' || row.shopName !== undefined) {
        Object.assign(nextObj, row);
      }
    }
  } else if (typeof rawSettings === 'object') {
    nextObj = Object.assign({}, rawSettings);
  }

  if (!nextObj || Object.keys(nextObj).length === 0) return false;
  delete nextObj._id;
  delete nextObj._pk;
  delete nextObj.geminiApiKey;
  state.settings = Object.assign({}, state.settings || {}, nextObj);
  if (preservedGeminiKey) {
    state.settings.gemini = Object.assign({}, state.settings.gemini || {}, { apiKey: preservedGeminiKey });
  }
  return true;
}

function hydrateStateFromIdb() {
  if (_idbBootHydrationPromise) return _idbBootHydrationPromise;
  if (typeof IDBStore === 'undefined' || !IDBStore || typeof IDBStore.initIdbStore !== 'function') {
    return Promise.resolve({ ok: false, backend: 'legacy', hydratedCount: 0 });
  }

  _idbBootHydrationPromise = (async () => {
    try {
      const initRes = await IDBStore.initIdbStore();
      if (typeof IDBStore.getAllCollections !== 'function') {
        return { ok: Boolean(initRes && initRes.ok), backend: (initRes && initRes.backend) || 'indexeddb', hydratedCount: 0 };
      }

      const collections = await IDBStore.getAllCollections();
      if (!collections || typeof collections !== 'object') {
        return { ok: Boolean(initRes && initRes.ok), backend: (initRes && initRes.backend) || 'indexeddb', hydratedCount: 0 };
      }

      const nonEmptyRequiredKeys = new Set(['users', 'accounts']);
      const arrayKeys = [
        'receipts', 'customers', 'technicians', 'payments', 'inventory', 'sales',
        'returns', 'quotations', 'services', 'purchases', 'purchaseReturns',
        'suppliers', 'serials', 'bundleItems', 'stocktakeSessions', 'stocktakeLines',
        'warehouseTransfers', 'supplierPayments', 'expenses', 'accounts',
        'journalEntries', 'invoices', 'users', 'cctvSites', 'cctvProjects',
        'cctvDevices', 'cctvVisits', 'cctvContracts', 'cctvMilestones',
        'employeeAdvances', 'employeeAdvanceRepayments', 'payrollRuns',
        'shifts', 'authRequests'
      ];

      let hydratedCount = 0;
      for (const key of arrayKeys) {
        const val = collections[key];
        if (!Array.isArray(val)) continue;
        if (val.length > 0) {
          state[key] = val;
          hydratedCount++;
        } else if (!nonEmptyRequiredKeys.has(key) && (!Array.isArray(state[key]) || state[key].length === 0)) {
          state[key] = [];
        }
      }

      if (collections.settings && _mergeIdbSettingsIntoState(collections.settings)) {
        hydratedCount++;
      }

      if (hydratedCount > 0) {
        if (typeof recoverAndSyncAllCustomerPhones === 'function') {
          try { recoverAndSyncAllCustomerPhones(false, true); } catch (recErr) { console.warn('[boot:idb] phone reconcile:', recErr); }
        }
        if (typeof updateNotificationBellBadge === 'function') {
          try { updateNotificationBellBadge(); } catch (bellErr) { console.warn('[boot:idb] bell badge:', bellErr); }
        }
        if (typeof applyThemeAndAppearance === 'function') {
          try { applyThemeAndAppearance(); } catch (thErr) { console.warn('[boot:idb] theme apply:', thErr); }
        }
      }

      return {
        ok: true,
        backend: (initRes && initRes.backend) || 'indexeddb',
        migrated: Boolean(initRes && initRes.migrated),
        hydratedCount
      };
    } catch (err) {
      console.warn('[boot:idb] IDBStore init/hydration failed, continuing with localStorage fallback:', err);
      return { ok: false, backend: 'memory', hydratedCount: 0, error: err && err.message ? err.message : String(err) };
    }
  })();

  return _idbBootHydrationPromise;
}
window.hydrateStateFromIdb = hydrateStateFromIdb;

async function bootMicroErp() {
  let idbTask = null;
  let idbFinishedBeforeInit = false;

  if (typeof IDBStore !== 'undefined' && IDBStore && typeof IDBStore.initIdbStore === 'function') {
    idbTask = hydrateStateFromIdb().then((res) => {
      return res;
    });
    // Bounded wait (250ms) so fast IDB hydration populates state before first paint
    // without EVER blocking UI render or causing a white screen.
    const raceToken = await Promise.race([
      idbTask.then(() => 'ready'),
      new Promise(resolve => setTimeout(() => resolve('timeout'), 250))
    ]);
    idbFinishedBeforeInit = (raceToken === 'ready');
  }

  await init();

  if (idbTask && !idbFinishedBeforeInit) {
    idbTask.then((res) => {
      if (res && res.hydratedCount > 0) {
        const ae = typeof document !== 'undefined' ? document.activeElement : null;
        const isTyping = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT');
        const modalOpen = typeof document !== 'undefined' && !!document.querySelector('.modal-overlay, .modal-backdrop, .odoo-bm-overlay');
        if (!isTyping && !modalOpen && !state.draft && typeof render === 'function') {
          render();
        }
      }
      if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
    }).catch(err => {
      console.warn('[boot:idb] late hydration settlement warning:', err);
    });
  }
}

Promise.resolve().then(() => bootMicroErp()).catch(err => {
  console.error('[boot] Fatal init() error:', err);
  try {
    if(typeof showToast === 'function'){
      showToast('تعذر تهيئة النظام: ' + (err && err.message ? err.message : 'خطأ غير معروف'), 'error', 7000);
    }
  } catch(toastErr){
    console.warn('[boot] Failed to display init error toast:', toastErr);
  }
});
