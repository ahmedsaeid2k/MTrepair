const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbzSJpD2jKfkitaYOezTzLU_ejcxpSR6zmB-F-Axd9d3Rb22v4JPSkbfdMIzx08huKu0/exec';
// Backward-compatible default URL list; Sync v3 allows any URL passing strict GAS Web App validation.
const ALLOWED_API_URLS = [DEFAULT_API_URL];
const GAS_WEBAPP_URL_REGEX = /^https:\/\/script\.google\.com\/macros\/(?:u\/\d+\/)?s\/[A-Za-z0-9_-]{20,}\/exec$/;

function isValidGasWebAppUrl(url){
  const clean = String(url || '').trim();
  if (typeof window !== 'undefined' && typeof window.isValidGasWebAppUrlStrict === 'function') {
    return window.isValidGasWebAppUrlStrict(clean);
  }
  if (typeof window !== 'undefined' && window.SyncTransportRegistry && typeof window.SyncTransportRegistry.isValidGasWebAppUrlStrict === 'function') {
    return window.SyncTransportRegistry.isValidGasWebAppUrlStrict(clean);
  }
  return GAS_WEBAPP_URL_REGEX.test(clean);
}

function _hasVerifiedApiUrlBinding(url){
  const clean = String(url || '').trim();
  if (!clean) return false;
  try {
    const raw = localStorage.getItem('microerp_api_url_verified');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed && typeof parsed === 'object' && String(parsed.url || '').trim() === clean && parsed.verifiedAt);
  } catch (e) {
    console.warn('[_hasVerifiedApiUrlBinding] parse error:', e);
    return false;
  }
}

function getApiUrl(){
  try {
    const custom = (localStorage.getItem('microerp_api_url') || '').trim();
    if (custom && ALLOWED_API_URLS.includes(custom)) {
      return custom;
    }
    if (custom && isValidGasWebAppUrl(custom) && _hasVerifiedApiUrlBinding(custom)) {
      return custom;
    }
    if (custom) {
      localStorage.removeItem('microerp_api_url');
      localStorage.removeItem('microerp_api_url_verified');
    }
  } catch(e){ console.warn('[getApiUrl] storage read:', e); }
  return DEFAULT_API_URL;
}

function setApiUrl(url, options){
  const opts = options || {};
  const clean = String(url || '').trim();
  if (!clean) {
    try {
      localStorage.removeItem('microerp_api_url');
      localStorage.removeItem('microerp_api_url_verified');
    } catch(e){ console.warn('[setApiUrl] clear:', e); }
    API_URL = DEFAULT_API_URL;
    if (typeof clearApiMemoryCaches === 'function') clearApiMemoryCaches();
    return { ok: true, url: API_URL, isDefault: true };
  }
  if (!isValidGasWebAppUrl(clean)) {
    return { ok: false, error: 'صيغة رابط Google Apps Script غير صالحة' };
  }
  if (opts.verified === false && !ALLOWED_API_URLS.includes(clean)) {
    return { ok: false, error: 'يجب التحقق من رابط Google Apps Script عبر فحص الاتصال قبل الحفظ' };
  }
  const verifiedAt = new Date().toISOString();
  try {
    localStorage.setItem('microerp_api_url', clean);
    localStorage.setItem('microerp_api_url_verified', JSON.stringify({
      url: clean,
      verifiedAt,
      source: String(opts.source || 'handshake')
    }));
  } catch(e){ console.warn('[setApiUrl] save:', e); }
  API_URL = clean;
  if (typeof clearApiMemoryCaches === 'function') clearApiMemoryCaches();
  return { ok: true, url: API_URL, isDefault: clean === DEFAULT_API_URL, verifiedAt };
}

let API_URL = getApiUrl();
function refreshApiUrl(){
  API_URL = getApiUrl();
  return API_URL;
}

function getDeviceId() {
  try {
    let did = localStorage.getItem('microerp_device_id');
    if (!did) {
      did = 'dev_' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().slice(0, 12) : Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
      localStorage.setItem('microerp_device_id', did);
    }
    return did;
  } catch (e) {
    return 'dev_web';
  }
}

function getSyncMeta() {
  if (typeof state !== 'undefined' && state && state.syncMeta) return state.syncMeta;
  try {
    const raw = localStorage.getItem('microerp_sync_meta');
    if (raw) return JSON.parse(raw);
  } catch (e) { console.warn('[getSyncMeta] read:', e); }
  return { sessionState: 'unknown', urlStatus: 'unverified', schemaStatus: 'unknown', missingSheets: [] };
}

function updateSyncMeta(patch) {
  const cur = Object.assign({}, getSyncMeta(), patch || {});
  if (typeof state !== 'undefined' && state) state.syncMeta = cur;
  try { localStorage.setItem('microerp_sync_meta', JSON.stringify(cur)); } catch (e) { console.warn('[updateSyncMeta] save:', e); }
  return cur;
}

function getServerCapabilities() {
  if (typeof state !== 'undefined' && state && state.serverCapabilities && Object.keys(state.serverCapabilities).length) {
    return state.serverCapabilities;
  }
  try {
    const raw = sessionStorage.getItem('microerp_server_caps');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof state !== 'undefined' && state) state.serverCapabilities = parsed;
      return parsed;
    }
  } catch (e) { console.warn('[caps] read:', e); }
  return {};
}

function setServerCapabilities(caps) {
  if (!caps || typeof caps !== 'object') return;
  if (typeof state !== 'undefined' && state) state.serverCapabilities = Object.assign({}, caps);
  try { sessionStorage.setItem('microerp_server_caps', JSON.stringify(caps)); } catch (e) { console.warn('[caps] save:', e); }
}

function broadcastAuthEvent(type, payload) {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('microerp_auth');
      ch.postMessage({ type, payload, at: Date.now() });
      ch.close();
    }
  } catch (e) { console.warn('[authBroadcast]:', e); }
}

// Server-Issued Session Token Engine v2
function getSessionToken() {
  try {
    const candidates = [
      (typeof state !== 'undefined' && state && state.sessionToken) || '',
      sessionStorage.getItem('microerp_session_token') || '',
      localStorage.getItem('microerp_session_token') || ''
    ].map(t => String(t || '').trim()).filter(Boolean);

    const realToken = candidates.find(t => !t.startsWith('offline_token_'));
    if (realToken) {
      if (typeof state !== 'undefined' && state) state.sessionToken = realToken;
      return realToken;
    }
    return candidates[0] || '';
  } catch(e) {
    return (typeof state !== 'undefined' && state && state.sessionToken) || '';
  }
}

function getRefreshToken() {
  try {
    const candidates = [
      (typeof state !== 'undefined' && state && state.refreshToken) || '',
      sessionStorage.getItem('microerp_refresh_token') || '',
      localStorage.getItem('microerp_refresh_token') || ''
    ].map(t => String(t || '').trim()).filter(Boolean);
    return candidates[0] || '';
  } catch (e) {
    return (typeof state !== 'undefined' && state && state.refreshToken) || '';
  }
}

function setAuthTokens({ sessionToken, refreshToken, expiresAt, rememberMe } = {}) {
  if (typeof state !== 'undefined' && state) {
    if (sessionToken !== undefined) state.sessionToken = sessionToken;
    if (refreshToken !== undefined) state.refreshToken = refreshToken;
    if (expiresAt !== undefined) state.sessionExpiresAt = expiresAt;
  }
  try {
    if (sessionToken) {
      sessionStorage.setItem('microerp_session_token', sessionToken);
      if (rememberMe) localStorage.setItem('microerp_session_token', sessionToken);
      else localStorage.removeItem('microerp_session_token');
    }
    if (refreshToken) {
      sessionStorage.setItem('microerp_refresh_token', refreshToken);
      if (rememberMe) localStorage.setItem('microerp_refresh_token', refreshToken);
      else localStorage.removeItem('microerp_refresh_token');
    }
  } catch (e) {
    console.warn('[setAuthTokens] storage error:', e);
  }
  updateSyncMeta({ sessionState: sessionToken && !String(sessionToken).startsWith('offline_token_') ? 'valid' : 'local_only', sessionExpiresAt: expiresAt || null });
}

function clearAuthTokens() {
  if (typeof state !== 'undefined' && state) {
    state.sessionToken = 'offline_token_' + Date.now();
    state.refreshToken = null;
    state.sessionExpiresAt = null;
  }
  try {
    sessionStorage.removeItem('microerp_session_token');
    localStorage.removeItem('microerp_session_token');
    sessionStorage.removeItem('microerp_refresh_token');
    localStorage.removeItem('microerp_refresh_token');
  } catch (e) {
    console.warn('[clearAuthTokens] storage error:', e);
  }
}

async function trySilentReauth() {
  // Security invariant: Never replay client-stored password hashes or cached passwords to action='login'.
  return false;
}

// Single-flight rotating refresh token renewal (uses ONLY server-issued refreshToken, NEVER passwords)
let _refreshInflightPromise = null;
async function refreshSessionToken() {
  const rt = getRefreshToken();
  if (!rt || !navigator.onLine) return false;
  if (_refreshInflightPromise) return _refreshInflightPromise;

  _refreshInflightPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(getApiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'refreshSession', refreshToken: rt, deviceId: getDeviceId() }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) return false;
      const text = await res.text();
      if (!text || text.trim().startsWith('<')) return false;
      const json = JSON.parse(text);
      if (json && json.ok && json.sessionToken) {
        const wasRemembered = Boolean(localStorage.getItem('microerp_session') || localStorage.getItem('microerp_refresh_token'));
        setAuthTokens({
          sessionToken: json.sessionToken,
          refreshToken: json.refreshToken || rt,
          expiresAt: json.expiresAt || null,
          rememberMe: wasRemembered
        });
        broadcastAuthEvent('token_refreshed', { sessionToken: json.sessionToken, expiresAt: json.expiresAt || null });
        if (typeof hideInlineReauthBanner === 'function') hideInlineReauthBanner();
        if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
        return true;
      }
      return false;
    } catch (e) {
      clearTimeout(timer);
      return false;
    } finally {
      _refreshInflightPromise = null;
    }
  })();
  return _refreshInflightPromise;
}

async function probeServerConnection(urlOverride, { checkSchema = true } = {}) {
  const targetUrl = String(urlOverride || getApiUrl()).trim();
  if (!targetUrl || !isValidGasWebAppUrl(targetUrl)) {
    const meta = updateSyncMeta({ urlStatus: 'invalid_url', lastPingAt: new Date().toISOString(), lastPingMs: null });
    return { ok: false, status: 'invalid_url', error: 'صيغة رابط Google Apps Script غير صالحة', meta };
  }
  if (!navigator.onLine) {
    const meta = updateSyncMeta({ urlStatus: 'unreachable', lastPingAt: new Date().toISOString(), lastPingMs: null });
    return { ok: false, status: 'offline', error: 'الجهاز غير متصل بالإنترنت حالياً', meta };
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'handshake', checkSchema: Boolean(checkSchema) }),
      signal: controller.signal
    });
    clearTimeout(timer);
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const text = await res.text();
    if (!text || text.trim().startsWith('<')) {
      const meta = updateSyncMeta({ urlStatus: 'drive_html', lastPingAt: new Date().toISOString(), lastPingMs: latencyMs });
      return {
        ok: false,
        status: 'drive_html',
        latencyMs,
        error: 'أرجع خادم Google صفحة HTML بدلاً من JSON — تأكد من نشر السكربت بصلاحية «الجميع (Anyone)» وتفعيل آخر إصدار.',
        meta
      };
    }
    let json = {};
    try { json = JSON.parse(text); } catch (pErr) {
      const meta = updateSyncMeta({ urlStatus: 'unreachable', lastPingAt: new Date().toISOString(), lastPingMs: latencyMs });
      return { ok: false, status: 'bad_json', latencyMs, error: 'استجابة غير متوقعة من الخادم', meta };
    }
    // Graceful fallback if legacy GAS v1.x doesn't know `handshake` -> retry `ping`
    if (!json.ok && json.error) {
      const res2 = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'ping' })
      });
      const txt2 = await res2.text();
      if (txt2 && !txt2.trim().startsWith('<')) {
        json = JSON.parse(txt2);
      }
    }
    if (!json.ok) {
      const meta = updateSyncMeta({ urlStatus: 'unreachable', lastPingAt: new Date().toISOString(), lastPingMs: latencyMs });
      return { ok: false, status: 'error', latencyMs, error: json.error || 'تعذر التحقق من الخادم', meta };
    }

    if (json.capabilities) setServerCapabilities(json.capabilities);
    const hasSyncV3 = Boolean(
      (json.capabilities && (json.capabilities.syncV3 || json.capabilities.deltaSync)) ||
      Number(json.syncProtocolVersion || 0) >= 3 ||
      Number(json.protocolVersion || 0) >= 3
    );
    const meta = updateSyncMeta({
      urlStatus: 'connected',
      lastPingAt: new Date().toISOString(),
      lastPingMs: latencyMs,
      serverVersion: String(json.syncApiVersion || json.apiVersion || '1.1.0'),
      protocolVersion: Number(json.protocolVersion || 1),
      syncProtocolVersion: Number(json.syncProtocolVersion || (hasSyncV3 ? 3 : json.protocolVersion || 1)),
      syncMode: hasSyncV3 ? 'v3-delta' : 'v2-legacy',
      lastServerRev: typeof json.serverRev === 'number' ? json.serverRev : (getSyncMeta().lastServerRev || 0),
      schemaStatus: json.schemaOk === false ? 'missing' : 'ok',
      missingSheets: Array.isArray(json.missingSheets) ? json.missingSheets : [],
      usersSchemaStatus: String(json.usersSchemaStatus || 'unknown')
    });
    if (json.branding && typeof state !== 'undefined' && state && state.settings) {
      if (json.branding.shopName && !state.settings.shopName) state.settings.shopName = json.branding.shopName;
      if (json.branding.logoUrl && !state.settings.logoUrl) state.settings.logoUrl = json.branding.logoUrl;
    }
    return { ok: true, status: 'connected', latencyMs, data: json, meta };
  } catch (err) {
    clearTimeout(timer);
    const meta = updateSyncMeta({ urlStatus: 'unreachable', lastPingAt: new Date().toISOString(), lastPingMs: null });
    return {
      ok: false,
      status: err && err.name === 'AbortError' ? 'timeout' : 'unreachable',
      error: err && err.name === 'AbortError' ? 'انتهت مهلة الاتصال بخادم Google' : 'تعذر الوصول إلى خادم Google Sheets حالياً',
      meta
    };
  }
}

let _reauthModalShown = false;
function promptCloudReauthModal() {
  // Prefer calm inline re-auth banner over blocking full-screen modal when available
  if (typeof showInlineReauthBanner === 'function') {
    showInlineReauthBanner();
    return;
  }
  if (_reauthModalShown || typeof document === 'undefined' || !document.body) return;
  if (!navigator.onLine || typeof state === 'undefined' || !state || !state.user) return;
  if (document.getElementById('cloudReauthModalOverlay')) return;
  _reauthModalShown = true;

  const userName = state.user.name || 'admin';
  const overlay = document.createElement('div');
  overlay.id = 'cloudReauthModalOverlay';
  overlay.className = 'modal-overlay';
  overlay.style.zIndex = '15000';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:400px;border-radius:14px;padding:20px;direction:rtl;text-align:right;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:34px;height:34px;border-radius:8px;background:var(--primary-light);color:var(--primary);display:flex;align-items:center;justify-content:center;">${typeof getSvgIcon === 'function' ? getSvgIcon('lock', 16) : '🔒'}</div>
          <div>
            <h3 style="margin:0;font-size:14.5px;font-weight:800;color:var(--ink);">تأكيد كلمة المرور للمزامنة</h3>
            <div style="font-size:11.5px;color:var(--ink-secondary);">المستخدم: <b>${typeof escapeHtml === 'function' ? escapeHtml(userName) : userName}</b></div>
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-xs" id="closeCloudReauthBtn" style="font-size:18px;line-height:1;">&times;</button>
      </div>
      <div style="font-size:12.5px;color:var(--ink-secondary);line-height:1.6;margin-bottom:12px;">
        تم حفظ تغييراتك محلياً بأمان. أدخل كلمة المرور لتوثيق الجلسة ورفع العمليات المعلقة:
      </div>
      <div class="field" style="margin-bottom:12px;">
        <label style="font-size:12px;font-weight:700;margin-bottom:6px;display:block;">كلمة المرور:</label>
        <input id="cloudReauthPassInp" type="password" placeholder="أدخل كلمة المرور..." autofocus style="width:100%;padding:9px 12px;font-size:13.5px;border-radius:8px;border:1px solid var(--line-strong);">
      </div>
      <div id="cloudReauthErr" style="display:none;color:var(--red-text);background:var(--red-bg);padding:8px 10px;border-radius:6px;font-size:12px;font-weight:700;margin-bottom:12px;"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--line);padding-top:12px;">
        <button type="button" class="btn btn-sm btn-ghost" id="cancelCloudReauthBtn">لاحقاً</button>
        <button type="button" class="btn btn-sm btn-primary" id="submitCloudReauthBtn" style="font-weight:800;padding:7px 16px;">توثيق ومزامنة</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const close = () => {
    _reauthModalShown = false;
    overlay.remove();
  };
  overlay.querySelector('#closeCloudReauthBtn').onclick = close;
  overlay.querySelector('#cancelCloudReauthBtn').onclick = close;

  const passInp = overlay.querySelector('#cloudReauthPassInp');
  const errBox = overlay.querySelector('#cloudReauthErr');
  const submitBtn = overlay.querySelector('#submitCloudReauthBtn');

  const doReauth = async () => {
    const pass = passInp ? passInp.value : '';
    if (!pass.trim()) {
      errBox.textContent = 'يرجى إدخال كلمة المرور';
      errBox.style.display = 'block';
      return;
    }
    errBox.style.display = 'none';
    submitBtn.disabled = true;
    submitBtn.textContent = 'جارٍ التحقق...';
    try {
      const wasRemembered = Boolean(localStorage.getItem('microerp_session'));
      const res = await loginRemote(userName, pass, { rememberMe: wasRemembered });
      if (res && res.sessionToken && !String(res.sessionToken).startsWith('offline_token_')) {
        close();
        if (typeof syncOfflineQueue === 'function') await syncOfflineQueue(false);
        await fetchBootstrapData(false);
        if (typeof render === 'function') render();
        if (typeof showToast === 'function') showToast('تم توثيق الجلسة ومزامنة البيانات بنجاح', 'success', 3000);
      } else {
        errBox.textContent = 'تعذر الاتصال بالسحابة. تأكد من صحة كلمة المرور.';
        errBox.style.display = 'block';
        submitBtn.disabled = false;
        submitBtn.textContent = 'توثيق ومزامنة';
      }
    } catch(e) {
      errBox.textContent = e.message || 'كلمة المرور غير صحيحة';
      errBox.style.display = 'block';
      submitBtn.disabled = false;
      submitBtn.textContent = 'توثيق ومزامنة';
    }
  };

  submitBtn.onclick = doReauth;
  if (passInp) {
    passInp.onkeydown = (e) => { if (e.key === 'Enter') doReauth(); };
    setTimeout(() => passInp.focus(), 50);
  }
}

async function handleSessionExpired(opts) {
  const options = opts || {};
  // 1. Try single-flight rotating refresh token first (no passwords replayed)
  const refreshed = await refreshSessionToken();
  if (refreshed) {
    if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
    return true;
  }
  const renewed = await trySilentReauth();
  if (renewed) {
    if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
    return true;
  }

  // 2. Permanently clear dead token from ALL storage layers to prevent 30s resurrection loops
  clearAuthTokens();
  updateSyncMeta({ sessionState: 'expired' });
  broadcastAuthEvent('session_expired', {});
  if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();

  // 3. NEVER pop blocking modal on background GETs; show calm inline banner ONLY on interactive writes
  if (options.interactiveWrite) {
    if (typeof showInlineReauthBanner === 'function') {
      showInlineReauthBanner();
    } else {
      promptCloudReauthModal();
    }
  } else {
    console.warn('[session] Background request detected expired session; marked local_only without interrupting user.');
  }
  return false;
}

/* ============================================================
   LocalStorage Engine & Quota Protection (U9)
   - QuotaExceededError interception & auto-pruning
   - Protected keys immunity (Sync queue, credentials, settings)
   - Dynamic storage usage metrics & breakdown
   - Floating quota warning banner (#storageQuotaBanner)
   ============================================================ */

const PROTECTED_STORAGE_KEYS = [
  'microerp_session',
  'microerp_session_token',
  'microerp_refresh_token',
  'microerp_device_id',
  'microerp_sync_meta',
  'microerp_sync_queue',
  'microerp_api_url',
  'microerp_api_url_verified',
  'microerp_auth_vault',
  'microerp_users_permanent',
  'microerp_auth_requests',
  'microerp_printers_settings',
  'microerp_known_printers',
  'microerp_theme',
  'microerp_sidebar_collapsed',
  'microerp_maint_view_mode',
  'mterp_held_carts',
  'microerp_barcode_studio',
  'microerp_draft_autosave',
  'microerp_intake_draft',
  'microerp_wa_log',
  'microerp_cache_employee_advances',
  'microerp_cache_employee_advance_repayments',
  'microerp_cache_payroll_runs',
  'microerp_cache_receipts',
  'microerp_cache_invoices',
  'microerp_cache_journal',
  'microerp_cache_sales',
  'microerp_cache_payments',
  'microerp_cache_customers',
  'microerp_cache_inventory',
  'microerp_cache_purchases',
  'microerp_cache_purchase_returns',
  'microerp_cache_returns',
  'microerp_cache_suppliers',
  'microerp_cache_expenses',
  'microerp_cache_accounts',
  'microerp_cache_users',
  'microerp_cache_settings',
  'microerp_cache_shifts',
  'microerp_cache_warehouse_transfers',
  'microerp_cache_supplierPayments'
];

/**
 * Calculate localStorage usage statistics (characters, bytes, KB, MB, percentage, breakdown)
 */
function getLocalStorageUsage(){
  let totalChars = 0;
  let keyCount = 0;
  const breakdown = { cache: 0, queue: 0, audit: 0, settings: 0, other: 0 };
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const val = localStorage.getItem(k) || '';
      const chars = k.length + val.length;
      totalChars += chars;
      keyCount++;
      if (k.startsWith('microerp_cache_')) {
        breakdown.cache += chars;
      } else if (k === 'microerp_sync_queue') {
        breakdown.queue += chars;
      } else if (k.includes('audit')) {
        breakdown.audit += chars;
      } else if (k.startsWith('microerp_') && (k.includes('settings') || k.includes('printers') || k.includes('theme') || k.includes('barcode'))) {
        breakdown.settings += chars;
      } else {
        breakdown.other += chars;
      }
    }
  } catch(e){ console.warn('[getLocalStorageUsage] read error:', e); }

  // Standard browser quota is 5MB in UTF-16 (~2,621,440 chars = 5,242,880 bytes)
  const maxQuotaChars = 2621440;
  const usedBytes = totalChars * 2;
  const percentUsed = Math.min(100, Math.round((totalChars / maxQuotaChars) * 100));

  return {
    totalChars,
    usedBytes,
    usedKB: (usedBytes / 1024).toFixed(1),
    usedMB: (usedBytes / (1024 * 1024)).toFixed(2),
    percentUsed,
    keyCount,
    breakdown: {
      cacheKB: ((breakdown.cache * 2) / 1024).toFixed(1),
      queueKB: ((breakdown.queue * 2) / 1024).toFixed(1),
      auditKB: ((breakdown.audit * 2) / 1024).toFixed(1),
      settingsKB: ((breakdown.settings * 2) / 1024).toFixed(1),
      otherKB: ((breakdown.other * 2) / 1024).toFixed(1)
    }
  };
}

/**
 * Prune non-essential caches while strictly preserving protected keys (sync queue, credentials)
 */
function pruneNonEssentialCaches(forceAll = false){
  let freedCount = 0;
  let freedChars = 0;
  const now = Date.now();
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;

      // IMMUNITY: Never evict protected keys under any circumstance
      if (PROTECTED_STORAGE_KEYS.includes(k)) continue;

      if (k.startsWith('microerp_cache_')) {
        if (forceAll) {
          keysToRemove.push(k);
        } else {
          try {
            const raw = localStorage.getItem(k);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed && parsed._cacheTimestamp && (now - parsed._cacheTimestamp > SEVEN_DAYS_MS)) {
                keysToRemove.push(k);
              } else if (k === 'microerp_cache_bootstrapData' || k.includes('audit') || k.includes('track_') || k.includes('reports')) {
                // Only non-essential secondary caches can be cleared on pressure (never invoices/journal/core ledgers)
                keysToRemove.push(k);
              }
            }
          } catch(e){
            keysToRemove.push(k);
          }
        }
      } else if (k.startsWith('trackToken_') || k.startsWith('microerp_temp_')) {
        keysToRemove.push(k);
      }
    }

    for (const k of keysToRemove) {
      const val = localStorage.getItem(k);
      if (val) freedChars += (k.length + val.length);
      localStorage.removeItem(k);
      freedCount++;
    }

    // Truncate audit logs to latest 40 entries if storage is pressured
    try {
      const auditRaw = localStorage.getItem('microerp_audit_logs');
      if (auditRaw) {
        const logs = JSON.parse(auditRaw);
        if (Array.isArray(logs) && logs.length > 40) {
          const truncated = logs.slice(0, 40);
          const trStr = JSON.stringify(truncated);
          freedChars += (auditRaw.length - trStr.length);
          localStorage.setItem('microerp_audit_logs', trStr);
        }
      }
    } catch(e){ console.warn('[pruneNonEssentialCaches] audit trim error:', e); }

  } catch(err){
    console.warn('[pruneNonEssentialCaches] Error during cache pruning:', err);
  }

  checkStorageQuotaStatus();

  return {
    freedCount,
    freedBytes: freedChars * 2,
    freedKB: ((freedChars * 2) / 1024).toFixed(1)
  };
}

// Backward-compatible alias for existing callers
function freeStorageSpace(){
  return pruneNonEssentialCaches(false);
}

/**
 * Check storage quota status and render or dismiss the floating warning banner
 */
function checkStorageQuotaStatus(){
  const stats = getLocalStorageUsage();
  if (stats.percentUsed >= 90) {
    showStorageQuotaBanner(stats.percentUsed);
  } else {
    const banner = document.getElementById('storageQuotaBanner');
    if (banner) banner.remove();
  }
}

/**
 * Floating red quota warning banner (#storageQuotaBanner) with cleanup button
 */
function showStorageQuotaBanner(percent = null){
  if (typeof document === 'undefined' || !document.body) return;
  const pct = percent || getLocalStorageUsage().percentUsed;
  let banner = document.getElementById('storageQuotaBanner');

  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'storageQuotaBanner';
    banner.style.cssText = 'position:fixed;bottom:14px;left:14px;z-index:99999;background:#b91c1c;color:#fff;padding:10px 16px;border-radius:8px;font-size:12.5px;font-weight:700;display:flex;align-items:center;gap:12px;box-shadow:0 6px 20px rgba(0,0,0,0.35);direction:rtl;';
    document.body.appendChild(banner);
  }

  banner.innerHTML = `
    <span style="display:flex;align-items:center;gap:6px;">
      <span style="font-size:16px;">⚠️</span>
      <span>مساحة التخزين المحلية قاربت على الامتلاء (${pct}%). يرجى تنظيف الذاكرة المؤقتة لضمان استمرار الحفظ.</span>
    </span>
    <div style="display:flex;gap:6px;align-items:center;margin-right:auto;">
      <button type="button" id="quotaBannerCleanBtn" style="background:#fff;color:#b91c1c;border:none;border-radius:4px;padding:4px 10px;font-size:11.5px;font-weight:800;cursor:pointer;">تنظيف الكاش الآن</button>
      <button type="button" style="background:transparent;border:none;color:#fca5a5;font-size:16px;font-weight:700;cursor:pointer;padding:0 4px;" onclick="this.closest('#storageQuotaBanner').remove()">✕</button>
    </div>
  `;

  const cleanBtn = banner.querySelector('#quotaBannerCleanBtn');
  if (cleanBtn) {
    cleanBtn.onclick = () => {
      const res = pruneNonEssentialCaches(true);
      if (typeof showToast === 'function') {
        showToast(`تم تنظيف الكاش بنجاح وتحرير ${res.freedKB} كيلوبايت`, 'success');
      }
      checkStorageQuotaStatus();
      const syncContainer = document.getElementById('settingsMainContent');
      if (syncContainer && typeof renderSyncSettings === 'function' && state.settingsTab === 'sync') {
        renderSyncSettings(syncContainer);
      }
    };
  }
}

/**
 * Safe localStorage setter with automatic QuotaExceededError interception, smart eviction, and retry
 */
function safeLocalStorageSet(key, value){
  const strVal = typeof value === 'string' ? value : JSON.stringify(value);
  try {
    localStorage.setItem(key, strVal);
    if (key.startsWith('microerp_cache_') || key === 'microerp_sync_queue') {
      checkStorageQuotaStatus();
    }
    return true;
  } catch(e) {
    const isQuota = e && (
      e.name === 'QuotaExceededError' ||
      e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      e.code === 22 ||
      e.code === 1014 ||
      (e.message && e.message.toLowerCase().includes('quota'))
    );
    if (isQuota) {
      console.warn(`[safeLocalStorageSet] QuotaExceededError for key "${key}". Running smart cache pruning...`);
      pruneNonEssentialCaches(false);
      try {
        localStorage.setItem(key, strVal);
        checkStorageQuotaStatus();
        return true;
      } catch(retryErr) {
        console.warn(`[safeLocalStorageSet] Retry failed for "${key}". Performing aggressive cache purge...`);
        pruneNonEssentialCaches(true);
        try {
          localStorage.setItem(key, strVal);
          checkStorageQuotaStatus();
          return true;
        } catch(finalErr) {
          console.error(`[safeLocalStorageSet] Storage full even after purge for key "${key}".`, finalErr);
          showStorageQuotaBanner();
          if (typeof showToast === 'function') {
            showToast('⚠️ نفدت مساحة تخزين المتصفح تماماً! تعذر الحفظ على القرص المحلي.', 'error', 6000);
          }
          return false;
        }
      }
    } else {
      console.error(`[safeLocalStorageSet] Error saving "${key}":`, e);
      return false;
    }
  }
}

/**
 * Safely purge non-essential local cache while preserving offline queue, auth, and printer settings
 */
function safePurgeLocalCache(){
  const queue = getSyncQueue();
  const keysToRemove = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && !PROTECTED_STORAGE_KEYS.includes(k)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch(e){ console.warn('[safePurgeLocalCache] purge error:', e); }
  checkStorageQuotaStatus();
  return { preservedQueueCount: queue.length, removedKeysCount: keysToRemove.length };
}

/* Local Cache Helpers */
function getCache(key, fallback){
  try {
    const d = localStorage.getItem('microerp_cache_' + key);
    if (!d) return fallback;
    const parsed = JSON.parse(d);
    if (parsed && typeof parsed === 'object' && '_cacheTimestamp' in parsed && 'data' in parsed) {
      return parsed.data;
    }
    return parsed;
  } catch(e) { return fallback; }
}

function _scrubGeminiKeyFromSettings(settingsObj) {
  if (typeof sanitizeSettingsForCache === 'function') {
    return sanitizeSettingsForCache(settingsObj);
  }
  const copy = JSON.parse(JSON.stringify(settingsObj || {}));
  if (copy && copy.gemini) {
    if (typeof copy.gemini === 'string') {
      try {
        const g = JSON.parse(copy.gemini);
        delete g.apiKey;
        copy.gemini = JSON.stringify(g);
      } catch (e) {
        delete copy.gemini;
      }
    } else if (typeof copy.gemini === 'object') {
      delete copy.gemini.apiKey;
    }
  }
  return copy;
}

function sanitizeCachePayload(key, val) {
  if (!val || typeof val !== 'object') return val;
  if (key === 'settings' || key === 'getSettings') {
    return _scrubGeminiKeyFromSettings(val);
  }
  if (key === 'getBootstrapData' && val.settings && typeof val.settings === 'object') {
    return { ...val, settings: _scrubGeminiKeyFromSettings(val.settings) };
  }
  return val;
}

const CACHE_KEY_TO_COLLECTION = {
  receipts: 'receipts',
  customers: 'customers',
  technicians: 'technicians',
  payments: 'payments',
  inventory: 'inventory',
  sales: 'sales',
  returns: 'returns',
  quotations: 'quotations',
  services: 'services',
  purchases: 'purchases',
  purchase_returns: 'purchaseReturns',
  suppliers: 'suppliers',
  serials: 'serials',
  bundle_items: 'bundleItems',
  stocktake_sessions: 'stocktakeSessions',
  stocktake_lines: 'stocktakeLines',
  warehouse_transfers: 'warehouseTransfers',
  supplierPayments: 'supplierPayments',
  expenses: 'expenses',
  accounts: 'accounts',
  journal: 'journalEntries',
  invoices: 'invoices',
  users: 'users',
  cctv_sites: 'cctvSites',
  cctv_projects: 'cctvProjects',
  cctv_devices: 'cctvDevices',
  cctv_visits: 'cctvVisits',
  cctv_contracts: 'cctvContracts',
  cctv_milestones: 'cctvMilestones',
  employee_advances: 'employeeAdvances',
  employee_advance_repayments: 'employeeAdvanceRepayments',
  payroll_runs: 'payrollRuns',
  shifts: 'shifts',
  auth_requests: 'authRequests'
};

function setCache(key, val, opts){
  const sanitized = sanitizeCachePayload(key, val);
  const cacheObj = {
    _cacheTimestamp: Date.now(),
    data: sanitized
  };
  const ok = safeLocalStorageSet('microerp_cache_' + key, cacheObj);
  // Mirror entity collections asynchronously to IndexedDB v3 store when available
  if (!(opts && opts._fromSyncEngine) && typeof window !== 'undefined' && window.IDBStore && typeof window.IDBStore.replaceCollection === 'function') {
    const col = CACHE_KEY_TO_COLLECTION[key];
    if (col && Array.isArray(sanitized)) {
      window.IDBStore.replaceCollection(col, sanitized).catch((err) => {
        console.warn('[setCache] IDB mirror warning for ' + col + ':', err);
      });
    }
  }
  return ok;
}

/* Offline Sync Queue */
const NON_QUEUEABLE_ACTIONS = new Set([
  'login',
  'logout',
  'refreshSession',
  'adminRecoveryReset',
  'saveUser',
  'changeOwnPassword',
  'resetUserPassword',
  'setOwnPin',
  'saveGeminiKey',
  'verifySupervisorPin',
  'generateRecoveryCodes',
  'importBackup',
  'exportBackup',
  'setupOrUpgradeSchemaV3'
]);

const SECRET_SETTING_KEY_REGEX = /gemini|apikey|secret|token/i;

const FORBIDDEN_OUTBOX_SECRET_KEYS = new Set([
  'Password', 'password',
  '_cred',
  'sessionToken', 'refreshToken',
  'serverHash',
  'apiKey', 'geminiApiKey',
  'Pin', 'pin', 'PinHash', 'pinHash',
  'Salt', 'salt',
  'AuthVersion',
  'currentPassword', 'newPassword', 'tempPassword',
  'recoveryCode'
]);

function isNonQueueableAction(action, data) {
  const act = String(action || '').trim();
  if (NON_QUEUEABLE_ACTIONS.has(act)) return true;
  if (act === 'saveSetting') {
    const inner = (data && data.data && typeof data.data === 'object') ? data.data : null;
    const settingKey = String((data && (data.key || data.Key)) || (inner && (inner.key || inner.Key)) || '').trim();
    if (settingKey && SECRET_SETTING_KEY_REGEX.test(settingKey)) return true;
  }
  return false;
}

function sanitizeOutboxPayload(value, depth = 0) {
  if (depth > 12 || value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeOutboxPayload(item, depth + 1));
  }
  const out = {};
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (FORBIDDEN_OUTBOX_SECRET_KEYS.has(k)) continue;
    out[k] = sanitizeOutboxPayload(value[k], depth + 1);
  }
  return out;
}

function generateUUID() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'uuid_' + Date.now() + '_' + Math.random().toString(36).slice(2, 11);
}

function getSyncQueue(){
  try { return JSON.parse(localStorage.getItem('microerp_sync_queue') || '[]'); } catch(e){ return []; }
}
function saveSyncQueue(q){
  safeLocalStorageSet('microerp_sync_queue', q);
  updateSyncStatusPill();
}
function addToSyncQueue(action, data){
  if (isNonQueueableAction(action, data)) {
    console.warn(`[addToSyncQueue] Refusing to persist non-queueable/secret action "${action}" in offline sync queue.`);
    return false;
  }
  const q = getSyncQueue();
  // Deep-scrub all credential/secret fields from offline queue storage on disk
  const itemData = sanitizeOutboxPayload(data || {});

  // U5: Ensure clientRef (idempotency key) is generated AT CREATION TIME
  if (!itemData.clientRef && !itemData.ClientRef) {
    itemData.clientRef = generateUUID();
  }
  const clientRef = itemData.clientRef || itemData.ClientRef;

  const serialized = JSON.stringify({action, data: itemData});
  const alreadyInQueue = q.some(item => {
    if (item.action !== action) return false;
    const itemRef = item.clientRef || (item.data && (item.data.clientRef || item.data.ClientRef));
    if (itemRef && itemRef === clientRef) return true;
    return JSON.stringify({action: item.action, data: item.data}) === serialized;
  });
  if(alreadyInQueue){
    console.warn(`[addToSyncQueue] Suppressed identical pending queue item for ${action}`);
    return;
  }
  const curUser = (typeof state !== 'undefined' && state && state.user) ? state.user : null;
  const entry = {
    id: 'sync_' + Date.now() + '_' + Math.random().toString(36).slice(2,7),
    clientRef: clientRef,
    ownerUserId: curUser ? String(curUser.id || curUser.ID || curUser.name || '') : '',
    queuedBy: curUser ? String(curUser.name || '') : '',
    queuedByRole: curUser ? String(curUser.role || '') : '',
    originDeviceId: getDeviceId(),
    action: action,
    data: itemData,
    retryCount: 0,
    status: 'pending', // 'pending' | 'failed_terminal'
    lastError: null,
    nextRetryAt: 0,
    timestamp: new Date().toISOString()
  };
  q.push(entry);
  saveSyncQueue(q);

  // Delegate/mirror into SyncEngineV3 causal outbox when loaded
  if (typeof window !== 'undefined' && window.SyncEngineV3 && typeof window.SyncEngineV3.enqueue === 'function') {
    window.SyncEngineV3.enqueue(action, itemData, {
      id: entry.id,
      clientRef: entry.clientRef,
      actorUser: entry.queuedBy,
      actorRole: entry.queuedByRole
    }).catch((err) => {
      console.warn('[addToSyncQueue] SyncEngineV3 enqueue mirror warning:', err);
    });
  }
  return entry;
}

function enqueueOfflineTask(task, maybeData){
  if(typeof task === 'string'){
    addToSyncQueue(task, maybeData);
  } else if(task && typeof task === 'object'){
    const action = task.type || task.action || 'unknown';
    const data = task.data || task.payload || task;
    addToSyncQueue(action, data);
  }
}

/* ============================================================
   Anti-DoS Client Concurrency Limiter & Batch Network Engine
   ============================================================ */
class ClientRequestThrottler {
  constructor(maxConcurrent = 3) {
    this.maxConcurrent = maxConcurrent;
    this.activeCount = 0;
    this.waitingQueue = [];
  }
  async schedule(fn) {
    if (this.activeCount >= this.maxConcurrent) {
      await new Promise(resolve => this.waitingQueue.push(resolve));
    }
    this.activeCount++;
    try {
      return await fn();
    } finally {
      this.activeCount--;
      if (this.waitingQueue.length > 0) {
        const next = this.waitingQueue.shift();
        next();
      }
    }
  }
}
const networkThrottler = new ClientRequestThrottler(3);

async function fetchBootstrapData(forceOverwrite = false, opts = {}){
  // Delegate to SyncEngineV3 chunked bootstrap when backend supports v3 (unless forced legacy v2)
  if (
    !(opts && opts._forceLegacyV2) &&
    typeof window !== 'undefined' &&
    window.SyncEngineV3 &&
    typeof window.SyncEngineV3.runChunkedBootstrap === 'function' &&
    typeof window.SyncEngineV3.isSyncV3Supported === 'function' &&
    window.SyncEngineV3.isSyncV3Supported()
  ) {
    try {
      const v3Res = await window.SyncEngineV3.runChunkedBootstrap({ forceOverwrite });
      if (v3Res && v3Res.ok) {
        if (typeof _extractCustomersFromReceipts === 'function') _extractCustomersFromReceipts();
        if (typeof recoverAndSyncAllCustomerPhones === 'function') recoverAndSyncAllCustomerPhones(false, true);
        return true;
      }
    } catch (v3Err) {
      console.warn('[fetchBootstrapData] SyncEngineV3 chunked bootstrap failed, falling back to v2:', v3Err);
    }
  }

  const pendingQueue = getSyncQueue().filter(i => i.status !== 'failed_terminal');
  const pendingActions = new Set(pendingQueue.map(i => i.action));
  const hasPending = (...actions) => !forceOverwrite && actions.some(a => pendingActions.has(a));
  if (pendingQueue.length > 0 && !forceOverwrite) {
    console.info(`[fetchBootstrapData] Merging cloud bootstrap data while preserving ${pendingQueue.length} pending items in offline queue.`);
  }
  try {
    const res = await apiGet('getBootstrapData', { _force: true });
    if(res && res.ok){
      // 1. Populate auxiliary collections & normalize customer directory FIRST
      // so rowToReceipt() can cross-pollinate phones/titles from customers, sales, invoices, and quotations.
      if(Array.isArray(res.sales) && !hasPending('saveSale', 'saveReturn')) { state.sales = res.sales; setCache('sales', state.sales); }
      if(Array.isArray(res.quotations) && !hasPending('saveQuotation')) { state.quotations = res.quotations; setCache('quotations', state.quotations); }
      if(Array.isArray(res.invoices) && !hasPending('saveInvoice', 'deleteInvoice')) { state.invoices = res.invoices; setCache('invoices', state.invoices); }

      if(Array.isArray(res.customers)) {
        const normalizedCloudCustomers = res.customers.map(c => {
          if (!c || typeof c !== 'object') return null;
          const name = (typeof extractCustomerName === 'function')
            ? extractCustomerName(c)
            : String(c.name || c.Name || c.CustomerName || '').trim();
          const phone = (typeof extractCustomerPhone === 'function')
            ? extractCustomerPhone(c)
            : String(c.phone || c.Phone || c.CustomerPhone || '').trim();
          const title = (typeof extractCustomerTitle === 'function')
            ? extractCustomerTitle(c)
            : String(c.title || c.Title || '').trim();
          const email = (typeof extractCustomerEmail === 'function')
            ? extractCustomerEmail(c)
            : String(c.email || c.Email || '').trim();
          if (!name || name === 'عميل') return null;
          return {
            ...c,
            title: title || '',
            name,
            phone: phone || '',
            email: email || '',
            address: String(c.address || c.Address || '').trim(),
            taxNumber: String(c.taxNumber || c.TaxNumber || '').trim()
          };
        }).filter(Boolean);

        const existingCustomers = Array.isArray(state.customers) ? state.customers : [];
        state.customers = [...normalizedCloudCustomers, ...existingCustomers];
        if (typeof deduplicateCustomerDirectory === 'function') {
          deduplicateCustomerDirectory();
        } else {
          setCache('customers', state.customers);
        }
      }

      // 2. Now map cloud receipts (with customer directory ready) and merge safely with local receipts
      if(Array.isArray(res.receipts)) {
        const cloudReceipts = res.receipts.map(rowToReceipt);
        state.receipts = (typeof mergeCloudReceiptsWithLocal === 'function')
          ? mergeCloudReceiptsWithLocal(cloudReceipts, state.receipts)
          : cloudReceipts;
        setCache('receipts', state.receipts);
      }

      if(Array.isArray(res.technicians)) { 
        const names = res.technicians.map(r=>r.Name || r.name).filter(Boolean);
        if (names.length || !Array.isArray(state.technicians) || !state.technicians.length) {
          state.technicians = names.length ? names : ['أحمد فتحي','محمود سيد','كريم عادل'];
          setCache('technicians', state.technicians); 
        }
      }
      if(res.settings && !Array.isArray(res.settings) && typeof res.settings === 'object' && !hasPending('saveSetting')) { state.settings = res.settings; setCache('settings', res.settings); }
      if(Array.isArray(res.payments) && !hasPending('savePayment', 'deletePayment')) { state.payments = res.payments; setCache('payments', state.payments); }
      if(Array.isArray(res.inventory) && !hasPending('saveInventoryItem', 'deleteInventoryItem', 'adjustInventoryQty', 'transferWarehouseStock', 'commitStocktakeSession', 'savePurchase', 'savePurchaseReturn', 'saveSale', 'saveReturn')) { state.inventory = res.inventory; setCache('inventory', state.inventory); }
      if(Array.isArray(res.services)) { state.services = res.services; setCache('services', state.services); }
      if(Array.isArray(res.purchases) && !hasPending('savePurchase', 'settlePurchaseDebt')) { state.purchases = res.purchases; setCache('purchases', state.purchases); }
      if(Array.isArray(res.suppliers) && !hasPending('saveSupplier', 'savePurchase', 'savePurchaseReturn', 'settlePurchaseDebt')) { state.suppliers = res.suppliers; setCache('suppliers', state.suppliers); }
      if(Array.isArray(res.expenses) && !hasPending('saveExpense', 'deleteExpense')) { state.expenses = res.expenses; setCache('expenses', state.expenses); }
      if(Array.isArray(res.accounts) && !hasPending('saveAccount', 'deleteAccount')) { state.accounts = res.accounts; setCache('accounts', state.accounts); }
      if(Array.isArray(res.journalEntries) && !hasPending('saveJournalEntry', 'deleteJournalEntry', 'saveSale', 'savePurchase', 'saveInvoice', 'saveExpense', 'savePayment', 'commitStocktakeSession', 'savePurchaseReturn', 'saveReturn')) { state.journalEntries = res.journalEntries; setCache('journal', state.journalEntries); }
      if(Array.isArray(res.users)) {
        const safeUsers = (typeof sanitizeUsersForStorage === 'function')
          ? sanitizeUsersForStorage(res.users)
          : res.users.map(u => { const c = { ...u }; delete c.Password; delete c.password; return c; });
        state.users = safeUsers;
        setCache('users', state.users);
      }
      if(Array.isArray(res.returns) && !hasPending('saveReturn')) { state.returns = res.returns; setCache('returns', state.returns); }
      if(Array.isArray(res.serials) && !hasPending('saveSerial', 'markSerialSold')) { state.serials = res.serials; setCache('serials', state.serials); }
      if(Array.isArray(res.supplierPayments) && !hasPending('settlePurchaseDebt')) { state.supplierPayments = res.supplierPayments; setCache('supplierPayments', state.supplierPayments); }
      if(Array.isArray(res.cctvSites)) { state.cctvSites = res.cctvSites; setCache('cctv_sites', state.cctvSites); }
      if(Array.isArray(res.cctvProjects)) { state.cctvProjects = res.cctvProjects; setCache('cctv_projects', state.cctvProjects); }
      if(Array.isArray(res.cctvDevices)) { state.cctvDevices = res.cctvDevices; setCache('cctv_devices', state.cctvDevices); }
      if(Array.isArray(res.cctvVisits)) { state.cctvVisits = res.cctvVisits; setCache('cctv_visits', state.cctvVisits); }
      if(Array.isArray(res.cctvContracts)) { state.cctvContracts = res.cctvContracts; setCache('cctv_contracts', state.cctvContracts); }
      if(Array.isArray(res.cctvMilestones)) { state.cctvMilestones = res.cctvMilestones; setCache('cctv_milestones', state.cctvMilestones); }
      if(Array.isArray(res.purchaseReturns) && !hasPending('savePurchaseReturn')) { state.purchaseReturns = res.purchaseReturns; setCache('purchase_returns', state.purchaseReturns); }
      if(Array.isArray(res.bundleItems)) { state.bundleItems = res.bundleItems; setCache('bundle_items', state.bundleItems); }
      if(Array.isArray(res.stocktakeSessions) && !hasPending('commitStocktakeSession')) { state.stocktakeSessions = res.stocktakeSessions; setCache('stocktake_sessions', state.stocktakeSessions); }
      if(Array.isArray(res.stocktakeLines) && !hasPending('commitStocktakeSession')) { state.stocktakeLines = res.stocktakeLines; setCache('stocktake_lines', state.stocktakeLines); }
      if(Array.isArray(res.employeeAdvances) && !hasPending('saveEmployeeAdvance', 'saveEmployeeAdvanceRepayment', 'savePayrollRun')) { state.employeeAdvances = res.employeeAdvances; setCache('employee_advances', state.employeeAdvances); }
      if(Array.isArray(res.employeeAdvanceRepayments) && !hasPending('saveEmployeeAdvanceRepayment', 'savePayrollRun')) { state.employeeAdvanceRepayments = res.employeeAdvanceRepayments; setCache('employee_advance_repayments', state.employeeAdvanceRepayments); }
      if(Array.isArray(res.payrollRuns) && !hasPending('savePayrollRun')) { state.payrollRuns = res.payrollRuns; setCache('payroll_runs', state.payrollRuns); }
      if(Array.isArray(res.shifts) && !hasPending('saveShift')) { state.shifts = res.shifts; setCache('shifts', state.shifts); }
      if(Array.isArray(res.authRequests) && !hasPending('saveAuthRequest', 'resolveAuthRequest')) { state.authRequests = res.authRequests; setCache('auth_requests', state.authRequests); }
      if(Array.isArray(res.warehouseTransfers) && !hasPending('transferWarehouseStock')) { state.warehouseTransfers = res.warehouseTransfers; setCache('warehouse_transfers', state.warehouseTransfers); }

      // 3. Cross-pollinate customer phones across receipts, customers, sales, invoices, and quotations
      if (typeof _extractCustomersFromReceipts === 'function') {
        _extractCustomersFromReceipts();
      }
      if (typeof recoverAndSyncAllCustomerPhones === 'function') {
        recoverAndSyncAllCustomerPhones(false, true);
      }
      if (Array.isArray(res.users) && typeof syncVaultWithCloudUsers === 'function') {
        syncVaultWithCloudUsers(res.users);
      }
      updateSyncMeta({ lastBootstrapAt: new Date().toISOString(), lastSyncAt: new Date().toISOString(), urlStatus: 'connected', sessionState: 'valid' });
      return true;
    }
  } catch(e) {
    console.warn('[fetchBootstrapData] Failed to load bootstrap batch:', e.message);
  }
  return false;
}

/**
 * Convert a tracked receipt response (public endpoint format) into full state receipt object
 */
function convertTrackedToReceipt(tr){
  if(!tr || !tr.receiptNumber) return null;
  const num = String(tr.receiptNumber).trim();
  const rawName = (tr.customer && tr.customer.name) ? String(tr.customer.name).trim() : 'عميل';
  const cleanedRaw = rawName.replace(/\s*\*\*\*\s*$/, '').trim() || 'عميل';
  const cTitle = (typeof extractCustomerTitle === 'function')
    ? extractCustomerTitle({ CustomerName: cleanedRaw, customer: tr.customer })
    : ((tr.customer && tr.customer.title) || '');
  const cName = (typeof extractCustomerName === 'function')
    ? extractCustomerName({ CustomerName: cleanedRaw, customer: { ...tr.customer, name: cleanedRaw } })
    : cleanedRaw;
  const cPhone = (typeof extractCustomerPhone === 'function')
    ? extractCustomerPhone({ CustomerName: cName, CustomerPhone: (tr.customer && tr.customer.phone) || '', customer: { ...tr.customer, name: cName } })
    : ((tr.customer && tr.customer.phone) || '');
  
  return {
    id: tr.id || ('r_sync_' + num.replace(/[^a-zA-Z0-9]/g, '_')),
    receiptNumber: num,
    date: tr.date ? String(tr.date).slice(0, 10) : new Date().toISOString().slice(0, 10),
    time: tr.time || '',
    receivedAt: tr.date || '',
    createdAt: tr.date || '',
    customer: {
      title: cTitle,
      name: cName,
      phone: cPhone,
      email: (tr.customer && tr.customer.email) || ''
    },
    device: {
      category: (tr.device && tr.device.category) || 'لابتوب',
      brand: (tr.device && tr.device.brand) || '',
      brandOther: (tr.device && tr.device.brandOther) || '',
      model: (tr.device && tr.device.model) || '',
      serialNumber: (tr.device && tr.device.serialNumber) || '',
      color: '',
      passcode: '',
      accessories: (tr.device && tr.device.accessories) || 'بدون ملحقات'
    },
    faults: Array.isArray(tr.faults) ? tr.faults : (tr.faults ? [String(tr.faults)] : []),
    faultsOther: '',
    notes: tr.faultNotes || '',
    status: tr.status || 'قيد الفحص',
    technician: tr.technician || '',
    cost: Number(tr.totalCost || tr.cost || 0),
    deposit: Number(tr.deposit || 0),
    paid: !!tr.isPaid,
    refunded: Number(tr.refunded || 0),
    trackToken: tr.trackToken || '',
    deliveryDate: tr.deliveryDate || ''
  };
}

/**
 * Reconcile and synchronize any newer receipts from cloud using authenticated endpoint
 */
let isReconcilingReceipts = false;
async function syncMissingReceiptsFromCloud(){
  if (!navigator.onLine || isReconcilingReceipts || typeof state === 'undefined' || !state.user) return 0;
  isReconcilingReceipts = true;

  try {
    const rows = await apiGet('getReceipts', { _force: true });
    if (!Array.isArray(rows) || !rows.length) return 0;

    const existingNums = new Set(
      (state.receipts || []).map(x => String(x.receiptNumber || x.ReceiptNumber || '').trim()).filter(Boolean)
    );
    const cloudReceipts = rows.map(r => (typeof rowToReceipt === 'function') ? rowToReceipt(r) : r);
    const addedCount = cloudReceipts.filter(r => {
      const rn = String((r && (r.receiptNumber || r.ReceiptNumber)) || '').trim();
      return rn && !existingNums.has(rn);
    }).length;

    state.receipts = (typeof mergeCloudReceiptsWithLocal === 'function')
      ? mergeCloudReceiptsWithLocal(cloudReceipts, state.receipts)
      : cloudReceipts;

    if (addedCount > 0) {
      if (typeof recoverAndSyncAllCustomerPhones === 'function') {
        recoverAndSyncAllCustomerPhones(false, true);
      }
      state.receipts.sort((a, b) => {
        const numA = String(a.receiptNumber || a.ReceiptNumber || '');
        const numB = String(b.receiptNumber || b.ReceiptNumber || '');
        return numB.localeCompare(numA, undefined, { numeric: true });
      });
      setCache('receipts', state.receipts);
      console.info(`[syncMissingReceiptsFromCloud] Added ${addedCount} receipts from authenticated cloud sync`);
      if (typeof renderMain === 'function' && state.currentSection === 'maintenance') {
        renderMain();
      }
    } else {
      setCache('receipts', state.receipts);
    }
    return addedCount;
  } catch(e) {
    console.warn('[syncMissingReceiptsFromCloud] Error:', e.message);
    return 0;
  } finally {
    isReconcilingReceipts = false;
  }
}



/* ============================================================
   SWR (Stale-While-Revalidate) Cache & Request Deduplication
   ============================================================
   - TTL: 10 seconds — repeat calls within 10s return cached data instantly
   - In-flight dedup: concurrent identical calls share a single network request
   - Force refresh: pass { _force: true } in params to bypass SWR cache
   ============================================================ */
const _swrCache = {};      // { [cacheKey]: { data, timestamp } }
const _inflightReqs = {};  // { [cacheKey]: Promise }
const SWR_TTL_MS = 10000;  // 10-second freshness window

function clearApiMemoryCaches() {
  Object.keys(_swrCache).forEach(k => delete _swrCache[k]);
  Object.keys(_inflightReqs).forEach(k => delete _inflightReqs[k]);
}

function _getSWRKey(action, params) {
  if (!params || typeof params !== 'object') return action;
  const sortedKeys = Object.keys(params).sort();
  if (!sortedKeys.length) return action;
  const stable = {};
  sortedKeys.forEach(k => { stable[k] = params[k]; });
  return action + '|' + JSON.stringify(stable);
}

const NO_DISK_CACHE_GET_ACTIONS = new Set(['trackReceipt']);

/* Network Request Wrappers with SWR Cache & Local Fallback */
async function apiGet(action, params){
  const cleanParams = params ? { ...params } : {};
  const forceRefresh = !!cleanParams._force;
  if (forceRefresh) { delete cleanParams._force; }
  const cacheKey = _getSWRKey(action, Object.keys(cleanParams).length ? cleanParams : undefined);
  const allowDiskCache = !NO_DISK_CACHE_GET_ACTIONS.has(action);

  if(!navigator.onLine){
    if (!allowDiskCache) return { ok: false, offline: true, found: false, error: 'لا يوجد اتصال بالإنترنت' };
    return getCache(cacheKey, getCache(action, []));
  }

  // 1. SWR: Return fresh cached data if within TTL (skip for forced refreshes or uncacheable actions)
  if (!forceRefresh && allowDiskCache && _swrCache[cacheKey] && (Date.now() - _swrCache[cacheKey].timestamp < SWR_TTL_MS)) {
    return _swrCache[cacheKey].data;
  }

  // 2. Dedup: If an identical request is already in-flight, await it
  if (_inflightReqs[cacheKey]) {
    return _inflightReqs[cacheKey];
  }

  // 3. Make the actual network request using HTTP GET (matching live GAS doGet)
  _inflightReqs[cacheKey] = networkThrottler.schedule(async () => {
    try {
      let token = getSessionToken();
      if (!token || String(token).startsWith('offline_token_')) {
        await trySilentReauth();
        token = getSessionToken();
      }

      const executeGet = async (activeToken) => {
        const cleanTok = (activeToken && !String(activeToken).startsWith('offline_token_')) ? activeToken : '';
        const caps = getServerCapabilities();
        const usePostRead = Boolean(caps.postReads && cleanTok && action !== 'trackReceipt' && action !== 'nextDocumentNumber');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20000);
        try {
          let res;
          if (usePostRead) {
            res = await fetch(getApiUrl(), {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({ action, sessionToken: cleanTok, ...cleanParams }),
              signal: controller.signal
            });
          } else {
            const qObj = {
              action,
              ...(cleanTok ? { sessionToken: cleanTok } : {}),
              ...cleanParams
            };
            const q = new URLSearchParams(qObj);
            res = await fetch(`${getApiUrl()}?${q.toString()}`, {
              method: 'GET',
              signal: controller.signal
            });
          }
          clearTimeout(timeout);
          if (!res.ok) {
            const httpErr = new Error(`HTTP ${res.status}`);
            httpErr.statusCode = res.status;
            httpErr.isServerError = true;
            throw httpErr;
          }
          return await res.json();
        } catch (fetchErr) {
          clearTimeout(timeout);
          throw fetchErr;
        }
      };

      let json = await executeGet(token);
      if(json && json.sessionExpired){
        const renewed = await handleSessionExpired({ interactiveWrite: false });
        if (renewed) {
          json = await executeGet(getSessionToken());
        } else {
          const expErr = new Error(json.error || 'انتهت صلاحية الجلسة');
          expErr.sessionExpired = true;
          expErr.isServerError = true;
          expErr.statusCode = 401;
          throw expErr;
        }
      }
      if(json && json.error){
        const srvErr = new Error(json.error);
        srvErr.isServerError = true;
        if (json.statusCode) srvErr.statusCode = json.statusCode;
        throw srvErr;
      }
      // Cache success in both SWR and param-scoped localStorage (never cross-pollute parameterized queries)
      if (allowDiskCache) {
        _swrCache[cacheKey] = { data: json, timestamp: Date.now() };
        setCache(cacheKey, json);
        if (!Object.keys(cleanParams).length) {
          setCache(action, json);
        }
      }
      return json;
    } catch(e) {
      // Surface explicit server/auth errors cleanly; only fall back to param-scoped cache on transient network errors
      if (e && (e.isServerError || e.sessionExpired)) {
        throw e;
      }
      if (!allowDiskCache) {
        return { ok: false, offline: true, found: false, error: e.message || 'تعذر الاتصال بالخادم' };
      }
      console.warn(`apiGet failed for ${cacheKey}, falling back to local cache:`, e.message);
      return getCache(cacheKey, Object.keys(cleanParams).length ? [] : getCache(action, []));
    } finally {
      delete _inflightReqs[cacheKey];
    }
  });

  return _inflightReqs[cacheKey];
}

async function apiPost(action, data){
  const payloadData = { ...(data || {}) };
  if (!payloadData.clientRef && !payloadData.ClientRef) {
    payloadData.clientRef = generateUUID();
  }
  // Security & Resilience: auth/credential/admin/secret actions must never enter offline queue
  if (isNonQueueableAction(action, data)) {
    return apiPostDirect(action, data);
  }
  if(!navigator.onLine){
    addToSyncQueue(action, payloadData);
    return { ok: false, offline: true, queued: true, reason: 'offline', clientRef: payloadData.clientRef };
  }
  return networkThrottler.schedule(async () => {
    try {
      let token = getSessionToken();
      if (!token || String(token).startsWith('offline_token_')) {
        await trySilentReauth();
        token = getSessionToken();
      }
      const executePost = async (activeToken) => {
        const payload = { action, ...(activeToken && !String(activeToken).startsWith('offline_token_') ? {sessionToken: activeToken} : {}), ...payloadData };
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 25000);
        try {
          const res = await fetch(getApiUrl(), {
            method: 'POST',
            headers: {'Content-Type': 'text/plain;charset=utf-8'},
            body: JSON.stringify(payload),
            signal: controller.signal
          });
          clearTimeout(timeout);
          if (!res.ok) {
            const httpErr = new Error(`HTTP ${res.status}`);
            httpErr.isServerError = true;
            httpErr.statusCode = res.status;
            throw httpErr;
          }
          return await res.json();
        } catch (fetchErr) {
          clearTimeout(timeout);
          throw fetchErr;
        }
      };

      let json = await executePost(token);
      if(json && json.sessionExpired){
        const renewed = await handleSessionExpired({ interactiveWrite: true });
        if (renewed) {
          json = await executePost(getSessionToken());
        } else {
          if (payloadData.supervisorAuthToken) {
            const expiredErr = new Error(json.error || 'انتهت صلاحية جلسة العمل');
            expiredErr.isServerError = true;
            expiredErr.statusCode = 401;
            throw expiredErr;
          }
          console.warn(`apiPost detected expired session on ${action}. Enqueuing for background sync.`);
          addToSyncQueue(action, payloadData);
          return { ok: false, offline: true, queued: true, reason: 'session_expired', clientRef: payloadData.clientRef };
        }
      }
      if(json && json.error){
        // Queue transient 429 (Rate Limit) & 503 (Lock Busy) instead of dropping live shop mutations
        if (json.statusCode === 429 || json.statusCode === 503) {
          addToSyncQueue(action, payloadData);
          return { ok: false, offline: true, queued: true, reason: 'server_busy', statusCode: json.statusCode, error: json.error, clientRef: payloadData.clientRef };
        }
        const serverErr = new Error(json.error);
        serverErr.isServerError = true;
        if (json.statusCode) serverErr.statusCode = json.statusCode;
        throw serverErr;
      }
      updateSyncMeta({ lastSyncAt: new Date().toISOString(), urlStatus: 'connected', sessionState: 'valid' });
      return json;
    } catch(e) {
      if (e && e.isServerError) {
        throw e;
      }
      console.warn(`apiPost network error on ${action}, enqueuing for background sync:`, e.message);
      addToSyncQueue(action, payloadData);
      return { ok: false, offline: true, queued: true, reason: e.name === 'AbortError' ? 'timeout' : 'network_error', error: e.message, clientRef: payloadData.clientRef };
    }
  });
}

/**
 * Direct API POST request (bypasses offline sync queue and SWR cache).
 * Used for critical administrative operations like backups, restores, and snapshots
 * where failures should throw directly to the caller without queuing large payloads locally.
 */
async function apiPostDirect(action, data, timeoutMs = 45000) {
  if (!navigator.onLine) {
    throw new Error('لا يوجد اتصال بالإنترنت حالياً لتنفيذ هذا الإجراء المباشر');
  }
  return networkThrottler.schedule(async () => {
    let token = getSessionToken();
    if (action !== 'login' && (!token || String(token).startsWith('offline_token_'))) {
      await trySilentReauth();
      token = getSessionToken();
    }
    const executeDirect = async (activeToken) => {
      const payload = { action, ...(activeToken && !String(activeToken).startsWith('offline_token_') ? {sessionToken: activeToken} : {}), ...(data || {}) };
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(getApiUrl(), {
          method: 'POST',
          headers: {'Content-Type': 'text/plain;charset=utf-8'},
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timeout);
        return await res.json();
      } catch(err) {
        clearTimeout(timeout);
        if (err.name === 'AbortError') {
          throw new Error('انتهت مهلة انتظار استجابة الخادم (' + Math.round(timeoutMs / 1000) + ' ثانية)');
        }
        throw err;
      }
    };

    let json = await executeDirect(token);
    if (json && json.sessionExpired && action !== 'login') {
      const renewed = await handleSessionExpired();
      if (renewed) {
        json = await executeDirect(getSessionToken());
      } else {
        const expiredErr = new Error(json.error || 'انتهت صلاحية جلسة العمل');
        expiredErr.isServerError = true;
        if (json.statusCode) expiredErr.statusCode = json.statusCode;
        throw expiredErr;
      }
    }
    if (json && json.error) {
      const serverErr = new Error(json.error);
      serverErr.isServerError = true;
      if (json.statusCode) serverErr.statusCode = json.statusCode;
      throw serverErr;
    }
    return json;
  });
}

/* Background Synchronization (Facade over SyncEngineV3 with full v2 fallback) */
let isSyncingNow = false;
async function syncOfflineQueue(isManual = false){
  if(!navigator.onLine || isSyncingNow) return;

  // Delegate to SyncEngineV3 when available and backend supports Sync v3
  if (
    typeof window !== 'undefined' &&
    window.SyncEngineV3 &&
    typeof window.SyncEngineV3.syncNow === 'function' &&
    typeof window.SyncEngineV3.isSyncV3Supported === 'function' &&
    window.SyncEngineV3.isSyncV3Supported()
  ) {
    isSyncingNow = true;
    updateSyncStatusPill();
    try {
      if (isManual && typeof showToast === 'function') {
        showToast('🔄 جاري المزامنة السريعة (Delta v3) مع Google Sheets...', 'info', 2200);
      }
      const res = await window.SyncEngineV3.syncNow({
        manual: Boolean(isManual),
        reason: isManual ? 'manual_sync' : 'auto_sync'
      });
      // Synchronize legacy localStorage queue mirror with IDB outbox if available
      if (window.IDBStore && typeof window.IDBStore.getAllOutbox === 'function') {
        try {
          const remainingOutbox = await window.IDBStore.getAllOutbox();
          safeLocalStorageSet('microerp_sync_queue', remainingOutbox.map(o => ({
            id: o.id,
            clientRef: o.clientRef,
            queuedBy: o.actorUser || '',
            queuedByRole: o.actorRole || '',
            originDeviceId: o.originDeviceId || getDeviceId(),
            action: o.action,
            data: o.payload || {},
            retryCount: o.retryCount || 0,
            status: o.status || 'pending',
            lastError: o.lastError || null,
            nextRetryAt: o.nextRetryAt || 0,
            timestamp: o.createdAt || new Date().toISOString()
          })));
        } catch (syncMirrorErr) {
          console.warn('[syncOfflineQueue] Legacy mirror sync warning:', syncMirrorErr);
        }
      }
      if (isManual && typeof showToast === 'function') {
        if (res && res.ok) {
          const msg = res.appliedCount > 0
            ? `✅ تمت مزامنة ${res.appliedCount} عملية وتحديث التغييرات بنجاح (Rev #${res.serverRev || 0})`
            : `✅ البيانات محدثة بالكامل (Rev #${res.serverRev || 0})`;
          showToast(msg, 'success', 3000);
        } else if (res && res.mode === 'v2-legacy') {
          // Already handled by v2 fallback inside syncNow
        } else if (res && res.error) {
          showToast('تعذرت المزامنة: ' + res.error, 'warning', 4000);
        }
      }
      return res;
    } catch (v3Err) {
      console.warn('[syncOfflineQueue] SyncEngineV3 error, falling back to legacy v2:', v3Err);
    } finally {
      isSyncingNow = false;
      updateSyncStatusPill();
    }
  }

  return syncOfflineQueueLegacy(isManual);
}

async function syncOfflineQueueLegacy(isManual = false){
  if(!navigator.onLine || isSyncingNow) return;
  const q = getSyncQueue();
  if(!q.length) { 
    updateSyncStatusPill(); 
    if(isManual) {
      if(typeof showToast === 'function') {
        showToast('🔄 جاري سحب وتحديث أحدث البيانات والإيصالات من السحابة...', 'info', 2500);
      }
      isSyncingNow = true;
      updateSyncStatusPill();

      try {
        let token = getSessionToken();
        if (!token || String(token).startsWith('offline_token_')) {
          await handleSessionExpired();
          token = getSessionToken();
        }
        let bOk = false;
        let added = 0;
        if (token && !String(token).startsWith('offline_token_')) {
          bOk = await fetchBootstrapData(false);
          added = await syncMissingReceiptsFromCloud();
        }
        if (typeof recoverAndSyncAllCustomerPhones === 'function') {
          recoverAndSyncAllCustomerPhones(false, true);
        }
        const success = bOk || (added > 0);
        if(success) {
          if(typeof showToast === 'function') showToast('✅ تم تحديث وسحب كافة الإيصالات والبيانات بنجاح من السحابة!', 'success');
          if(typeof renderMain === 'function' && state.currentSection === 'maintenance') renderMain();
        } else {
          if(typeof showToast === 'function') showToast('تعذر تحديث البيانات أو أن الجلسة بحاجة لتوثيق', 'warning');
        }
      } catch(err) {
        if(typeof showToast === 'function') showToast('خطأ أثناء المزامنة: ' + err.message, 'error');
      } finally {
        isSyncingNow = false;
        updateSyncStatusPill();
      }
    }
    return; 
  }

  const now = Date.now();
  // If automatic sync: skip terminal failures and items that haven't reached nextRetryAt
  const eligibleItems = isManual
    ? q
    : q.filter(item => item.status !== 'failed_terminal' && (!item.nextRetryAt || now >= item.nextRetryAt));

  if (!eligibleItems.length) {
    updateSyncStatusPill();
    return;
  }

  isSyncingNow = true;
  updateSyncStatusPill();
  if(isManual && typeof showToast === 'function') {
    showToast(`جاري مزامنة ${eligibleItems.length} عمليات مسجلة...`, 'info', 2500);
  }

  const remaining = [];
  let currentToken = getSessionToken();
  if (!currentToken || String(currentToken).startsWith('offline_token_')) {
    const refreshed = await refreshSessionToken();
    if (!refreshed) await trySilentReauth();
    currentToken = getSessionToken();
  }
  // Abort background sync cleanly when no valid cloud token exists (prevents 30s 401/modal spam)
  if (!isManual && (!currentToken || String(currentToken).startsWith('offline_token_'))) {
    isSyncingNow = false;
    updateSyncStatusPill();
    return;
  }

  const activeUserName = (typeof state !== 'undefined' && state && state.user && state.user.name) ? String(state.user.name).trim().toLowerCase() : '';
  const activeIsAdmin = Boolean(typeof state !== 'undefined' && state && state.user && (String(state.user.role || '').toLowerCase() === 'admin' || state.user.superuser));

  let sessionPaused = false;
  for(const item of q){
    // Actor isolation: do not hijack another user's offline mutations unless current user is admin
    const itemOwner = String(item.queuedBy || '').trim().toLowerCase();
    if (itemOwner && activeUserName && itemOwner !== activeUserName && !activeIsAdmin) {
      item.lastError = `عملية معلقة تخص المستخدم (${item.queuedBy}) — يلزم دخوله أو دخول المدير`;
      remaining.push(item);
      continue;
    }

    // In automatic mode, preserve items not yet eligible; if session expired, pause remaining items without burning retries
    if (sessionPaused || (!isManual && (item.status === 'failed_terminal' || (item.nextRetryAt && now < item.nextRetryAt)))) {
      remaining.push(item);
      continue;
    }

    try {
      const executeQueueItem = async (tok) => {
        const payload = {
          action: item.action,
          ...(tok && !String(tok).startsWith('offline_token_') ? { sessionToken: tok } : {}),
          data: item.data,
          ...item.data
        };
        if (!payload.sessionToken && tok && !String(tok).startsWith('offline_token_')) {
          payload.sessionToken = tok;
        }
        if (!payload.clientRef && !payload.ClientRef && item.clientRef) {
          payload.clientRef = item.clientRef;
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 25000);
        try {
          const res = await fetch(getApiUrl(), {
            method: 'POST',
            headers: {'Content-Type': 'text/plain;charset=utf-8'},
            body: JSON.stringify(payload),
            signal: controller.signal
          });
          clearTimeout(timeout);
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          return await res.json();
        } catch (fetchErr) {
          clearTimeout(timeout);
          throw fetchErr;
        }
      };

      let json = await executeQueueItem(currentToken);
      if (json && json.sessionExpired) {
        const renewed = await handleSessionExpired({ interactiveWrite: Boolean(isManual) });
        if (renewed) {
          currentToken = getSessionToken();
          json = await executeQueueItem(currentToken);
        } else {
          item.lastError = json.error || 'انتهت صلاحية الجلسة — يلزم تأكيد الهوية للرفع';
          item.status = 'pending';
          remaining.push(item);
          sessionPaused = true;
          continue;
        }
      }
      if(json && json.error) {
        const qErr = new Error(json.error);
        if (json.statusCode) qErr.statusCode = json.statusCode;
        throw qErr;
      }

      if(json && json.duplicateSuppressed){
        console.info(`[syncOfflineQueue] Item ${item.id} (${item.action}) was already processed on server (idempotent duplicate suppressed).`);
      }
      updateSyncMeta({ lastSyncAt: new Date().toISOString(), urlStatus: 'connected', sessionState: 'valid' });
    } catch(err) {
      console.warn('Sync failed for item:', item, err);
      const isPermanentClientErr = err && (err.statusCode === 400 || err.statusCode === 403);
      item.retryCount = isPermanentClientErr ? 10 : ((item.retryCount || 0) + 1);
      item.lastError = err.message || 'Unknown network error';
      if (item.retryCount >= 10) {
        item.status = 'failed_terminal';
        item.nextRetryAt = 0;
      } else {
        const backoffMs = Math.min(Math.pow(2, Math.min(item.retryCount, 10)) * 1000, 300000);
        item.nextRetryAt = Date.now() + backoffMs;
        item.status = 'pending';
      }
      remaining.push(item);
    }
  }

  saveSyncQueue(remaining);
  isSyncingNow = false;
  updateSyncStatusPill();

  const terminalCount = remaining.filter(i => i.status === 'failed_terminal').length;

  if(remaining.length === 0){
    if(isManual && typeof showToast === 'function') {
      showToast('تم مزامنة كافة العمليات بنجاح مع السحابة', 'success');
    }
    // Refresh memory from cloud using unified bootstrap
    try {
      await fetchBootstrapData(true);
      if(state.currentSection === 'maintenance' && !state.draft){
        const isTyping = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA' || document.activeElement.tagName === 'SELECT');
        const modalOpen = !!document.querySelector('.modal-overlay, .modal-backdrop, .modal, [id*="Modal"]');
        if(!isTyping && !modalOpen){
          renderMain();
        }
      }
    } catch(e){ console.warn('[syncOfflineQueueLegacy] post-sync refresh warning:', e); }
  } else {
    if(isManual && typeof showToast === 'function') {
      let msg = `تبقى ${remaining.length} عمليات في الطابور.`;
      if (terminalCount > 0) {
        msg += ` (${terminalCount} عمليات فشلت نهائياً بعد 10 محاولات وتحتاج مراجعة)`;
      }
      showToast(msg, terminalCount > 0 ? 'warning' : 'info', 5000);
    }
  }
}

/* U5 Queue Helper Functions */
function retrySingleQueueItem(itemId){
  const q = getSyncQueue();
  const item = q.find(i => i.id === itemId);
  if(!item) return false;
  item.status = 'pending';
  item.retryCount = 0;
  item.nextRetryAt = 0;
  saveSyncQueue(q);
  updateSyncStatusPill();
  syncOfflineQueue(true);
  return true;
}

function deleteSingleQueueItem(itemId){
  const q = getSyncQueue();
  const nextQ = q.filter(i => i.id !== itemId);
  saveSyncQueue(nextQ);
  updateSyncStatusPill();
  if (typeof showToast === 'function') {
    showToast('تم حذف العملية من طابور المزامنة بنجاح', 'info');
  }
  return true;
}

function exportSingleQueueItem(itemId){
  const q = getSyncQueue();
  const item = q.find(i => i.id === itemId);
  if(!item) return;
  const jsonStr = JSON.stringify(item, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `microerp_queue_item_${itemId}_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function retryAllFailedQueueItems(){
  const q = getSyncQueue();
  let count = 0;
  q.forEach(i => {
    if (i.status === 'failed_terminal' || (i.retryCount && i.retryCount > 0)) {
      i.status = 'pending';
      i.retryCount = 0;
      i.nextRetryAt = 0;
      count++;
    }
  });
  if (count === 0) {
    if (typeof showToast === 'function') showToast('لا توجد عمليات فاشلة لإعادة المحاولة', 'info');
    return;
  }
  saveSyncQueue(q);
  updateSyncStatusPill();
  if (typeof showToast === 'function') showToast(`تمت إعادة جدولة ${count} عمليات للمزامنة الفورية`, 'info');
  syncOfflineQueue(true);
}

function exportAllQueueItems(){
  const q = getSyncQueue();
  if (!q.length) {
    if (typeof showToast === 'function') showToast('طابور المزامنة فارغ حالياً', 'info');
    return;
  }
  const jsonStr = JSON.stringify(q, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `microerp_sync_queue_full_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function clearOfflineSyncQueue(){
  try {
    localStorage.removeItem('microerp_sync_queue');
  } catch(e){ console.warn('[clearOfflineSyncQueue] remove error:', e); }
  if (typeof window !== 'undefined' && window.IDBStore && typeof window.IDBStore.clearOutbox === 'function') {
    window.IDBStore.clearOutbox().catch((err) => console.warn('[clearOfflineSyncQueue] IDB clear error:', err));
  }
  updateSyncStatusPill();
  if (typeof showToast === 'function') {
    showToast('تم تفريغ طابور المزامنة المعلق بنجاح', 'success');
  }
}

/* Listen to online/offline network events & periodic backoff check */
window.addEventListener('online', ()=>{
  updateSyncStatusPill();
  syncOfflineQueue(false);
});
window.addEventListener('offline', ()=>{
  updateSyncStatusPill();
});

// Periodic backoff check: retry pending eligible items every 30s (skipped when SyncEngineV3 adaptive polling is active)
setInterval(() => {
  if (typeof window !== 'undefined' && window.SyncEngineV3 && typeof window.SyncEngineV3.getStatus === 'function') {
    const v3st = window.SyncEngineV3.getStatus();
    if (v3st && v3st.initialized && v3st.mode === 'v3-delta') return;
  }
  if (navigator.onLine && !document.hidden && !isSyncingNow) {
    const q = getSyncQueue();
    const now = Date.now();
    if (q.some(i => i.status !== 'failed_terminal' && (!i.nextRetryAt || now >= i.nextRetryAt))) {
      syncOfflineQueue(false);
    }
  }
}, 30000);

function updateSyncStatusPill(){
  const pills = Array.from(document.querySelectorAll('#networkSyncPill, #unifiedSyncPill, .sync-pill[data-sync-pill="unified"]'));
  if(!pills.length) return;
  const q = getSyncQueue();
  const v3Status = (typeof window !== 'undefined' && window.SyncEngineV3 && typeof window.SyncEngineV3.getStatus === 'function')
    ? window.SyncEngineV3.getStatus()
    : null;
  const terminalCount = Math.max(
    q.filter(i => i.status === 'failed_terminal').length,
    v3Status ? Number(v3Status.failedCount || 0) : 0
  );
  const pendingCount = Math.max(
    q.filter(i => i.status !== 'failed_terminal').length,
    v3Status ? Number(v3Status.pendingCount || 0) : 0
  );
  const conflictCount = v3Status ? Number(v3Status.conflictCount || 0) : 0;
  const syncingNow = Boolean(isSyncingNow || (v3Status && v3Status.syncing));
  const isV3Delta = Boolean(v3Status && v3Status.mode === 'v3-delta');
  const serverRev = v3Status ? Number(v3Status.serverRev || 0) : Number(getSyncMeta().lastServerRev || 0);
  const activeTok = getSessionToken();
  const isOfflineToken = !activeTok || String(activeTok).startsWith('offline_token_');

  let cls = 'sync-pill online synced';
  let borderColor = '';
  let textColor = '';
  let html = isV3Delta
    ? `<span class="sync-dot"></span><span>متصل • Delta</span>${serverRev > 0 ? `<span class="mono" style="opacity:.75;font-size:10.5px;">#${serverRev}</span>` : ''}`
    : `<span class="sync-dot"></span><span>متصل ومتزامن</span>`;
  let title = isV3Delta
    ? `مزامنة فورية GAS v3 Delta (Rev #${serverRev}) — انقر لعرض التفاصيل`
    : 'النظام متصل بالسحابة ومتزامن بالكامل (انقر للتحديث الفوري)';

  if(!navigator.onLine){
    cls = 'sync-pill offline error';
    html = `<span class="sync-dot"></span><span>غير متصل</span>${pendingCount ? `<span class="mono">(${pendingCount} معلقة)</span>` : ''}${conflictCount ? `<span class="mono" style="background:var(--amber);color:#fff;padding:0 5px;border-radius:999px;font-size:10px;margin-right:4px;">${conflictCount} تعارض</span>` : ''}`;
    title = 'أنت تعمل حالياً في الوضع المحلي (أوفلاين)، وسيتم حفظ وتطبيق كل العمليات تلقائياً.';
  } else if(syncingNow){
    cls = 'sync-pill syncing pending';
    html = `<span class="sync-dot"></span><span>جاري المزامنة...</span>`;
    title = 'جاري مزامنة وسحب البيانات مع السحابة...';
  } else if(conflictCount > 0){
    cls = 'sync-pill pending';
    borderColor = terminalCount > 0 ? 'var(--red)' : 'var(--amber)';
    textColor = terminalCount > 0 ? 'var(--red-text)' : 'var(--amber-text)';
    html = `<span class="sync-dot" style="background:${terminalCount > 0 ? 'var(--red)' : 'var(--amber)'};"></span><span>${conflictCount} تعارض للمراجعة</span>${pendingCount > 0 ? `<span class="mono">(${pendingCount})</span>` : ''}`;
    title = `يوجد ${conflictCount} تعارض تزامن بحاجة لمراجعة — انقر لفتح مركز حل التعارضات`;
  } else if(terminalCount > 0){
    cls = 'sync-pill offline error';
    borderColor = 'var(--red)';
    textColor = 'var(--red-text)';
    html = `<span class="sync-dot" style="background:var(--red);"></span><span>${terminalCount} فشل نهائي${pendingCount > 0 ? ` (${pendingCount} معلقة)` : ''}</span>`;
    title = 'توجد عمليات فشلت بعد محاولات متعددة، اضغط للمراجعة أو إعادة المزامنة';
  } else if(isOfflineToken){
    cls = 'sync-pill pending';
    borderColor = 'var(--amber)';
    textColor = 'var(--amber-text)';
    html = `<span class="sync-dot" style="background:var(--amber);"></span><span>جلسة محلية${pendingCount > 0 ? ` (${pendingCount})` : ''}</span>`;
    title = 'الجلسة غير موثقة مع السحابة — اضغط لإعادة تأكيد كلمة المرور والمزامنة';
  } else if(pendingCount > 0){
    cls = 'sync-pill pending';
    html = `<span class="sync-dot"></span><span>${pendingCount} عمليات معلقة</span>`;
    title = 'اضغط للمزامنة الفورية مع السحابة';
  }

  pills.forEach(pill => {
    pill.onclick = (e) => {
      e.stopPropagation();
      if (conflictCount > 0 && typeof window !== 'undefined' && typeof window.openConflictResolutionModal === 'function') {
        window.openConflictResolutionModal();
      } else if (typeof openSyncHealthDrawer === 'function') {
        openSyncHealthDrawer();
      } else {
        syncOfflineQueue(true);
      }
    };
    pill.className = cls;
    pill.style.borderColor = borderColor;
    pill.style.color = textColor;
    pill.innerHTML = html;
    pill.title = title;
  });
}
