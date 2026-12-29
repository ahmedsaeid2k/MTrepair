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

Promise.resolve().then(() => init()).catch(err => {
  console.error('[boot] Fatal init() error:', err);
  try {
    if(typeof showToast === 'function'){
      showToast('تعذر تهيئة النظام: ' + (err && err.message ? err.message : 'خطأ غير معروف'), 'error', 7000);
    }
  } catch(toastErr){
    console.warn('[boot] Failed to display init error toast:', toastErr);
  }
});
