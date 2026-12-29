/* global module */
/**
 * microERP Google Apps Script v3.0.0 Transport Adapter (02e-transport-gas.js)
 * Pure vanilla JS UMD adapter implementing the Sync v3 transport contract:
 *  - handshake
 *  - syncRevCheck (CacheService Zero-Read Fast Path)
 *  - syncBatch (atomic 50-op push + RBAC delta pull)
 *  - bootstrapChunk (6-chunk full hydration)
 *  - setupOrUpgradeSchema (self-healing Sheets schema upgrade)
 *  - refreshAuth (single-flight rotating refresh token renewal)
 *
 * Includes automatic graceful fallback to legacy GAS v2 endpoints when connected
 * to an older deployment. Auto-registers 'gas-v3' in SyncTransportRegistry.
 */

(function (root, factory) {
  const exported = factory(root);
  if (typeof exports === 'object' && typeof module !== 'undefined') {
    module.exports = exported;
  }
  if (root && typeof root === 'object') {
    root.GasV3Transport = exported;
    if (typeof root.registerSyncTransport === 'function') {
      root.registerSyncTransport('gas-v3', exported.createTransport);
    } else if (root.SyncTransportRegistry) {
      if (typeof root.SyncTransportRegistry.registerSyncTransport === 'function') {
        root.SyncTransportRegistry.registerSyncTransport('gas-v3', exported.createTransport);
      } else if (typeof root.SyncTransportRegistry.register === 'function') {
        root.SyncTransportRegistry.register('gas-v3', exported.createTransport);
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (root) {
  'use strict';

  const GAS_URL_REGEX = /^https:\/\/script\.google\.com\/macros\/(?:u\/\d+\/)?s\/[A-Za-z0-9_-]{20,}\/exec$/;
  const DEFAULT_TIMEOUT_MS = 25000;
  const BOOTSTRAP_CHUNK_TIMEOUT_MS = 35000;
  const HANDSHAKE_TIMEOUT_MS = 12000;

  function isValidGasUrl(url) {
    const clean = String(url || '').trim();
    if (root && typeof root.isValidGasWebAppUrlStrict === 'function') {
      return Boolean(root.isValidGasWebAppUrlStrict(clean));
    }
    return GAS_URL_REGEX.test(clean);
  }

  function isUnknownActionResponse(json) {
    if (!json || json.ok) return false;
    const err = String(json.error || '').trim();
    if (err.indexOf('إجراء غير معروف') !== -1) return true;
    if (err.toLowerCase().indexOf('unknown action') !== -1) return true;
    return false;
  }

  function defaultGetUrl() {
    if (root && typeof root.getApiUrl === 'function') {
      return String(root.getApiUrl() || '').trim();
    }
    return '';
  }

  function defaultGetSessionToken() {
    if (root && typeof root.getSessionToken === 'function') {
      return String(root.getSessionToken() || '').trim();
    }
    return '';
  }

  function defaultGetRefreshToken() {
    if (root && typeof root.getRefreshToken === 'function') {
      return String(root.getRefreshToken() || '').trim();
    }
    return '';
  }

  function defaultGetDeviceId() {
    if (root && typeof root.getDeviceId === 'function') {
      return String(root.getDeviceId() || 'web').trim();
    }
    return 'web';
  }

  function defaultFetch() {
    if (typeof fetch === 'function') return fetch;
    if (root && typeof root.fetch === 'function') return root.fetch.bind(root);
    return null;
  }

  function defaultOnTokensRefreshed(tokenBundle) {
    if (root && typeof root.setAuthTokens === 'function' && tokenBundle && tokenBundle.sessionToken) {
      let wasRemembered = false;
      try {
        wasRemembered = Boolean(
          typeof localStorage !== 'undefined' &&
          (localStorage.getItem('microerp_session') || localStorage.getItem('microerp_refresh_token'))
        );
      } catch (storageErr) {
        console.warn('[GasV3Transport] storage read warning:', storageErr);
      }
      root.setAuthTokens({
        sessionToken: tokenBundle.sessionToken,
        refreshToken: tokenBundle.refreshToken,
        expiresAt: tokenBundle.expiresAt || null,
        rememberMe: wasRemembered
      });
    }
  }

  function normalizeSettingsToArray(settingsVal) {
    if (Array.isArray(settingsVal)) return settingsVal;
    if (!settingsVal || typeof settingsVal !== 'object') return [];
    return Object.keys(settingsVal).map(function (key) {
      return { Key: key, Value: settingsVal[key] };
    });
  }

  /**
   * Creates a configured GasV3Transport instance.
   * @param {Object} [config]
   */
  function createTransport(config) {
    const cfg = config || {};
    const resolveUrl = function (override) {
      if (override) return String(override).trim();
      if (typeof cfg.getApiUrl === 'function') return String(cfg.getApiUrl() || '').trim();
      if (cfg.apiUrl) return String(cfg.apiUrl).trim();
      return defaultGetUrl();
    };
    const resolveSessionToken = function (override) {
      if (override) return String(override).trim();
      if (typeof cfg.getSessionToken === 'function') return String(cfg.getSessionToken() || '').trim();
      if (cfg.sessionToken) return String(cfg.sessionToken).trim();
      return defaultGetSessionToken();
    };
    const resolveRefreshToken = function (override) {
      if (override) return String(override).trim();
      if (typeof cfg.getRefreshToken === 'function') return String(cfg.getRefreshToken() || '').trim();
      if (cfg.refreshToken) return String(cfg.refreshToken).trim();
      return defaultGetRefreshToken();
    };
    const resolveDeviceId = function (override) {
      if (override) return String(override).trim();
      if (typeof cfg.getDeviceId === 'function') return String(cfg.getDeviceId() || 'web').trim();
      if (cfg.deviceId) return String(cfg.deviceId).trim();
      return defaultGetDeviceId();
    };
    const getFetch = function () {
      return cfg.fetchImpl || defaultFetch();
    };
    const onTokensRefreshed = typeof cfg.onTokensRefreshed === 'function'
      ? cfg.onTokensRefreshed
      : defaultOnTokensRefreshed;

    // Auto-detected capability state (null = unknown, true = GAS v3, false = legacy GAS v2)
    let supportsV3 = cfg.forceV2 ? false : null;
    let lastCapabilities = {};
    let refreshInFlight = null;

    async function postRaw(targetUrl, bodyObj, timeoutMs) {
      const fetchFn = getFetch();
      if (!fetchFn) {
        return { ok: false, status: 'no_fetch', error: 'واجهة الاتصال بالشبكة (fetch) غير متاحة' };
      }
      if (!targetUrl) {
        return { ok: false, status: 'missing_url', error: 'رابط خادم Google Apps Script غير مهيأ' };
      }
      if (!cfg.skipUrlValidation && !isValidGasUrl(targetUrl)) {
        return { ok: false, status: 'invalid_url', error: 'صيغة رابط Google Apps Script غير صالحة' };
      }

      const startedAt = Date.now();
      const ms = Number(timeoutMs) || DEFAULT_TIMEOUT_MS;
      const hasAbort = typeof AbortController === 'function';
      const controller = hasAbort ? new AbortController() : null;
      const timer = controller ? setTimeout(function () { controller.abort(); }, ms) : null;

      try {
        const fetchOpts = {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(bodyObj)
        };
        if (controller) fetchOpts.signal = controller.signal;

        const res = await fetchFn(targetUrl, fetchOpts);
        if (timer) clearTimeout(timer);
        const latencyMs = Math.max(1, Date.now() - startedAt);
        const text = await res.text();
        if (!text || text.trim().charAt(0) === '<') {
          return {
            ok: false,
            status: 'drive_html',
            latencyMs: latencyMs,
            error: 'أرجع خادم Google صفحة HTML بدلاً من JSON — تأكد من نشر السكربت بصلاحية «الجميع (Anyone)» وتحديث النشر.'
          };
        }
        let json;
        try {
          json = JSON.parse(text);
        } catch (parseErr) {
          return {
            ok: false,
            status: 'bad_json',
            latencyMs: latencyMs,
            error: 'استجابة JSON غير صالحة من الخادم: ' + (parseErr && parseErr.message ? parseErr.message : 'parse_error')
          };
        }
        return { ok: true, latencyMs: latencyMs, json: json };
      } catch (err) {
        if (timer) clearTimeout(timer);
        const isTimeout = Boolean(err && err.name === 'AbortError');
        return {
          ok: false,
          status: isTimeout ? 'timeout' : 'network_error',
          error: isTimeout
            ? 'انتهت مهلة الاتصال بخادم Google Sheets'
            : ('تعذر الاتصال بخادم Google Sheets: ' + (err && err.message ? err.message : String(err)))
        };
      }
    }

    async function refreshAuth(params) {
      const p = params || {};
      if (refreshInFlight) return refreshInFlight;

      const rt = resolveRefreshToken(p.refreshToken);
      const targetUrl = resolveUrl(p.url);
      const deviceId = resolveDeviceId(p.deviceId);
      if (!rt) {
        return { ok: false, sessionExpired: true, error: 'لا يوجد رمز تجديد جلسة (refreshToken)' };
      }

      refreshInFlight = (async function () {
        try {
          const raw = await postRaw(targetUrl, {
            action: 'refreshSession',
            refreshToken: rt,
            deviceId: deviceId
          }, HANDSHAKE_TIMEOUT_MS);
          if (!raw.ok) {
            return { ok: false, status: raw.status, error: raw.error };
          }
          const json = raw.json || {};
          if (json.ok && json.sessionToken) {
            try {
              onTokensRefreshed({
                sessionToken: json.sessionToken,
                refreshToken: json.refreshToken || rt,
                expiresAt: json.expiresAt || null
              });
            } catch (cbErr) {
              console.warn('[GasV3Transport] onTokensRefreshed callback error:', cbErr);
            }
            return {
              ok: true,
              sessionToken: json.sessionToken,
              refreshToken: json.refreshToken || rt,
              expiresAt: json.expiresAt || null,
              name: json.name,
              role: json.role,
              sections: json.sections || ''
            };
          }
          return {
            ok: false,
            sessionExpired: Boolean(json.sessionExpired),
            error: json.error || 'فشل تجديد الجلسة'
          };
        } finally {
          refreshInFlight = null;
        }
      })();

      return refreshInFlight;
    }

    async function callAuthenticated(action, payload, opts) {
      const options = opts || {};
      const targetUrl = resolveUrl(options.url);
      const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
      let token = resolveSessionToken(options.sessionToken);

      if (!token || token.indexOf('offline_token_') === 0) {
        if (!options.skipRefresh) {
          const ref = await refreshAuth({ url: targetUrl, deviceId: options.deviceId });
          if (ref && ref.ok && ref.sessionToken) {
            token = ref.sessionToken;
          }
        }
      }

      const buildBody = function (tok) {
        const out = Object.assign({}, payload || {}, { action: action });
        if (tok && tok.indexOf('offline_token_') !== 0) {
          out.sessionToken = tok;
        }
        return out;
      };

      let raw = await postRaw(targetUrl, buildBody(token), timeoutMs);
      if (!raw.ok) return raw;

      let json = raw.json || {};
      if (json.sessionExpired && !options.skipRefresh) {
        const ref = await refreshAuth({ url: targetUrl, deviceId: options.deviceId });
        if (ref && ref.ok && ref.sessionToken) {
          raw = await postRaw(targetUrl, buildBody(ref.sessionToken), timeoutMs);
          if (!raw.ok) return raw;
          json = raw.json || {};
        }
      }

      return { ok: true, latencyMs: raw.latencyMs, json: json };
    }

    async function handshake(opts) {
      const options = opts || {};
      const targetUrl = resolveUrl(options.url);
      const checkSchema = options.checkSchema !== false;

      let raw = await postRaw(targetUrl, { action: 'handshake', checkSchema: checkSchema }, options.timeoutMs || HANDSHAKE_TIMEOUT_MS);
      if (!raw.ok) {
        return { ok: false, status: raw.status, latencyMs: raw.latencyMs || null, error: raw.error };
      }

      let json = raw.json || {};
      // Legacy v1 fallback if handshake action is unknown
      if (isUnknownActionResponse(json)) {
        raw = await postRaw(targetUrl, { action: 'ping' }, options.timeoutMs || HANDSHAKE_TIMEOUT_MS);
        if (!raw.ok) {
          return { ok: false, status: raw.status, latencyMs: raw.latencyMs || null, error: raw.error };
        }
        json = raw.json || {};
      }

      if (!json.ok) {
        return {
          ok: false,
          status: 'error',
          latencyMs: raw.latencyMs,
          error: json.error || 'تعذر التحقق من الخادم'
        };
      }

      const caps = (json.capabilities && typeof json.capabilities === 'object') ? json.capabilities : {};
      lastCapabilities = Object.assign({}, caps);
      const detectedV3 = Boolean(
        Number(json.syncProtocolVersion || 0) >= 3 ||
        Number(json.protocolVersion || 0) >= 3 ||
        caps.syncV3 === true
      );
      supportsV3 = cfg.forceV2 ? false : detectedV3;

      return {
        ok: true,
        status: 'connected',
        latencyMs: raw.latencyMs,
        supportsV3: supportsV3,
        apiVersion: String(json.apiVersion || '1.0.0'),
        syncApiVersion: String(json.syncApiVersion || (supportsV3 ? '3.0.0' : '')),
        protocolVersion: Number(json.protocolVersion || 1),
        syncProtocolVersion: Number(json.syncProtocolVersion || (supportsV3 ? 3 : Number(json.protocolVersion || 1))),
        serverRev: Number(json.serverRev || 0),
        minAvailableRev: Number(json.minAvailableRev || 0),
        schemaOk: json.schemaOk !== false,
        missingSheets: Array.isArray(json.missingSheets) ? json.missingSheets : [],
        usersSchemaStatus: String(json.usersSchemaStatus || 'unknown'),
        branding: json.branding || {},
        capabilities: lastCapabilities,
        serverTime: json.serverTime || json.timestamp || new Date().toISOString(),
        data: json
      };
    }

    async function syncRevCheck(params) {
      const p = params || {};
      const sinceRev = Math.max(0, Math.floor(Number(p.sinceRev) || 0));
      const deviceId = resolveDeviceId(p.deviceId);

      if (supportsV3 === false) {
        return {
          ok: true,
          fallbackV2: true,
          unchanged: false,
          serverRev: 0,
          minAvailableRev: 0,
          fullResyncRequired: true,
          serverTime: new Date().toISOString()
        };
      }

      const res = await callAuthenticated('syncRevCheck', { sinceRev: sinceRev, deviceId: deviceId }, {
        url: p.url,
        sessionToken: p.sessionToken,
        deviceId: deviceId,
        timeoutMs: p.timeoutMs || HANDSHAKE_TIMEOUT_MS
      });
      if (!res.ok) return res;

      const json = res.json || {};
      if (isUnknownActionResponse(json)) {
        supportsV3 = false;
        return {
          ok: true,
          fallbackV2: true,
          latencyMs: res.latencyMs,
          unchanged: false,
          serverRev: 0,
          minAvailableRev: 0,
          fullResyncRequired: true,
          serverTime: new Date().toISOString()
        };
      }
      if (!json.ok) {
        return {
          ok: false,
          sessionExpired: Boolean(json.sessionExpired),
          statusCode: json.statusCode || 400,
          error: json.error || 'فشل فحص مراجعة المزامنة'
        };
      }

      supportsV3 = true;
      return {
        ok: true,
        fallbackV2: false,
        latencyMs: res.latencyMs,
        unchanged: Boolean(json.unchanged),
        serverRev: Number(json.serverRev || 0),
        minAvailableRev: Number(json.minAvailableRev || 0),
        fullResyncRequired: Boolean(json.fullResyncRequired),
        serverTime: json.serverTime || new Date().toISOString()
      };
    }

    async function syncBatchLegacyV2Fallback(ops, p) {
      const acks = [];
      const deviceId = resolveDeviceId(p.deviceId);
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i] || {};
        const clientRef = String(op.clientRef || op.id || ('op_' + i));
        const opAction = String(op.action || '').trim();
        const opPayload = (op.payload && typeof op.payload === 'object') ? op.payload : {};
        const legacyBody = Object.assign({}, opPayload);
        if (opPayload.data && typeof opPayload.data === 'object') {
          legacyBody.data = opPayload.data;
          Object.keys(opPayload.data).forEach(function (k) {
            if (legacyBody[k] === undefined) legacyBody[k] = opPayload.data[k];
          });
        } else {
          legacyBody.data = opPayload;
        }
        if (clientRef && !legacyBody.clientRef) legacyBody.clientRef = clientRef;
        if (op.entityId && !legacyBody.id) legacyBody.id = op.entityId;

        const r = await callAuthenticated(opAction, legacyBody, {
          url: p.url,
          sessionToken: p.sessionToken,
          deviceId: deviceId,
          timeoutMs: p.timeoutMs || DEFAULT_TIMEOUT_MS
        });
        if (!r.ok) {
          acks.push({ clientRef: clientRef, status: 'rejected', error: r.error || 'فشل الاتصال بالخادم', statusCode: 0 });
          continue;
        }
        const j = r.json || {};
        if (j.sessionExpired) {
          return { ok: false, sessionExpired: true, fallbackV2: true, error: j.error || 'انتهت الجلسة', acks: acks };
        }
        if (j.duplicateSuppressed) {
          acks.push({ clientRef: clientRef, status: 'duplicate', serverRev: 0, canonicalId: op.entityId });
        } else if (j.ok === false || j.error) {
          acks.push({ clientRef: clientRef, status: 'rejected', error: j.error || 'فشل التنفيذ', statusCode: j.statusCode || 400 });
        } else {
          acks.push({
            clientRef: clientRef,
            status: 'applied',
            serverRev: 0,
            canonicalId: op.entityId,
            canonicalNumber: j.newReceiptNumber || j.newInvoiceNumber || undefined,
            provisionalNumber: op.provisionalNumber || undefined
          });
        }
      }

      return {
        ok: true,
        fallbackV2: true,
        unchanged: false,
        serverRev: 0,
        minAvailableRev: 0,
        fullResyncRequired: ops.length === 0,
        serverTime: new Date().toISOString(),
        acks: acks,
        deltas: {},
        hasMore: false,
        nextSinceRev: 0
      };
    }

    async function syncBatch(params) {
      const p = params || {};
      const ops = Array.isArray(p.ops) ? p.ops : [];
      const sinceRev = Math.max(0, Math.floor(Number(p.sinceRev) || 0));
      const maxDeltas = Number(p.maxDeltas) || 200;
      const deviceId = resolveDeviceId(p.deviceId);

      if (supportsV3 === false) {
        return syncBatchLegacyV2Fallback(ops, p);
      }

      const res = await callAuthenticated('syncBatch', {
        deviceId: deviceId,
        sinceRev: sinceRev,
        ops: ops,
        maxDeltas: maxDeltas
      }, {
        url: p.url,
        sessionToken: p.sessionToken,
        deviceId: deviceId,
        timeoutMs: p.timeoutMs || DEFAULT_TIMEOUT_MS
      });
      if (!res.ok) return res;

      const json = res.json || {};
      if (isUnknownActionResponse(json)) {
        supportsV3 = false;
        return syncBatchLegacyV2Fallback(ops, p);
      }
      if (!json.ok) {
        return {
          ok: false,
          sessionExpired: Boolean(json.sessionExpired),
          statusCode: json.statusCode || 400,
          error: json.error || 'فشل تنفيذ دفعة المزامنة'
        };
      }

      supportsV3 = true;
      return {
        ok: true,
        fallbackV2: false,
        latencyMs: res.latencyMs,
        apiVersion: String(json.apiVersion || '3.0.0'),
        protocolVersion: Number(json.protocolVersion || 3),
        unchanged: Boolean(json.unchanged),
        serverRev: Number(json.serverRev || 0),
        minAvailableRev: Number(json.minAvailableRev || 0),
        fullResyncRequired: Boolean(json.fullResyncRequired),
        serverTime: json.serverTime || new Date().toISOString(),
        acks: Array.isArray(json.acks) ? json.acks : [],
        deltas: (json.deltas && typeof json.deltas === 'object') ? json.deltas : {},
        hasMore: Boolean(json.hasMore),
        nextSinceRev: Number(json.nextSinceRev !== undefined ? json.nextSinceRev : (json.serverRev || sinceRev))
      };
    }

    async function bootstrapLegacyV2Fallback(p) {
      const res = await callAuthenticated('getBootstrapData', {}, {
        url: p.url,
        sessionToken: p.sessionToken,
        deviceId: resolveDeviceId(p.deviceId),
        timeoutMs: p.timeoutMs || BOOTSTRAP_CHUNK_TIMEOUT_MS
      });
      if (!res.ok) return res;
      const json = res.json || {};
      if (!json.ok) {
        return {
          ok: false,
          fallbackV2: true,
          sessionExpired: Boolean(json.sessionExpired),
          statusCode: json.statusCode || 400,
          error: json.error || 'فشل تحميل البيانات الأولية (v2)'
        };
      }
      const collections = {};
      const ignoredMetaKeys = { ok: true, timestamp: true, apiVersion: true, statusCode: true, serverRev: true };
      Object.keys(json).forEach(function (k) {
        if (ignoredMetaKeys[k]) return;
        if (k === 'settings') {
          collections.settings = normalizeSettingsToArray(json.settings);
        } else if (Array.isArray(json[k])) {
          collections[k] = json[k];
        }
      });
      return {
        ok: true,
        fallbackV2: true,
        latencyMs: res.latencyMs,
        chunkIndex: 0,
        totalChunks: 1,
        serverRev: Number(json.serverRev || 0),
        minAvailableRev: 0,
        serverTime: json.timestamp || new Date().toISOString(),
        collections: collections,
        done: true
      };
    }

    async function bootstrapChunk(params) {
      const p = params || {};
      const chunkIndex = Math.max(0, Math.floor(Number(p.chunkIndex) || 0));
      const deviceId = resolveDeviceId(p.deviceId);

      if (supportsV3 === false) {
        if (chunkIndex > 0) {
          return {
            ok: true,
            fallbackV2: true,
            chunkIndex: chunkIndex,
            totalChunks: 1,
            serverRev: 0,
            collections: {},
            done: true
          };
        }
        return bootstrapLegacyV2Fallback(p);
      }

      const res = await callAuthenticated('bootstrapChunk', {
        chunkIndex: chunkIndex,
        deviceId: deviceId
      }, {
        url: p.url,
        sessionToken: p.sessionToken,
        deviceId: deviceId,
        timeoutMs: p.timeoutMs || BOOTSTRAP_CHUNK_TIMEOUT_MS
      });
      if (!res.ok) return res;

      const json = res.json || {};
      if (isUnknownActionResponse(json)) {
        supportsV3 = false;
        return bootstrapLegacyV2Fallback(p);
      }
      if (!json.ok) {
        return {
          ok: false,
          sessionExpired: Boolean(json.sessionExpired),
          statusCode: json.statusCode || 400,
          error: json.error || 'فشل تحميل جزء البيانات الأولية'
        };
      }

      supportsV3 = true;
      return {
        ok: true,
        fallbackV2: false,
        latencyMs: res.latencyMs,
        chunkIndex: Number(json.chunkIndex || 0),
        totalChunks: Number(json.totalChunks || 6),
        serverRev: Number(json.serverRev || 0),
        minAvailableRev: Number(json.minAvailableRev || 0),
        serverTime: json.serverTime || new Date().toISOString(),
        collections: (json.collections && typeof json.collections === 'object') ? json.collections : {},
        done: Boolean(json.done)
      };
    }

    async function setupOrUpgradeSchema(params) {
      const p = params || {};
      const res = await callAuthenticated('setupOrUpgradeSchemaV3', {
        deviceId: resolveDeviceId(p.deviceId)
      }, {
        url: p.url,
        sessionToken: p.sessionToken,
        deviceId: resolveDeviceId(p.deviceId),
        timeoutMs: p.timeoutMs || BOOTSTRAP_CHUNK_TIMEOUT_MS
      });
      if (!res.ok) return res;

      const json = res.json || {};
      if (isUnknownActionResponse(json)) {
        supportsV3 = false;
        return {
          ok: false,
          fallbackV2: true,
          error: 'نسخة سكربت Google Apps Script المنشورة حالياً قديمة (v2) — يرجى تحديث كود السكربت إلى v3.0.0 ثم إعادة النشر.'
        };
      }
      if (!json.ok) {
        return {
          ok: false,
          sessionExpired: Boolean(json.sessionExpired),
          statusCode: json.statusCode || 400,
          error: json.error || 'فشلت ترقية جداول البيانات إلى v3'
        };
      }

      supportsV3 = true;
      return {
        ok: true,
        latencyMs: res.latencyMs,
        createdSheets: Array.isArray(json.createdSheets) ? json.createdSheets : [],
        addedColumns: Array.isArray(json.addedColumns) ? json.addedColumns : [],
        serverRev: Number(json.serverRev || 0)
      };
    }

    return {
      name: 'gas-v3',
      isValidGasUrl: isValidGasUrl,
      getCapabilities: function () { return Object.assign({}, lastCapabilities); },
      isV3Supported: function () { return supportsV3 !== false; },
      resetCapabilityCache: function () { supportsV3 = cfg.forceV2 ? false : null; },
      handshake: handshake,
      syncRevCheck: syncRevCheck,
      syncBatch: syncBatch,
      bootstrapChunk: bootstrapChunk,
      setupOrUpgradeSchema: setupOrUpgradeSchema,
      refreshAuth: refreshAuth,
      callAction: callAuthenticated
    };
  }

  const defaultInstance = createTransport({});

  return {
    name: 'gas-v3',
    createTransport: createTransport,
    isValidGasUrl: isValidGasUrl,
    handshake: defaultInstance.handshake,
    syncRevCheck: defaultInstance.syncRevCheck,
    syncBatch: defaultInstance.syncBatch,
    bootstrapChunk: defaultInstance.bootstrapChunk,
    setupOrUpgradeSchema: defaultInstance.setupOrUpgradeSchema,
    refreshAuth: defaultInstance.refreshAuth,
    callAction: defaultInstance.callAction,
    isV3Supported: defaultInstance.isV3Supported,
    resetCapabilityCache: defaultInstance.resetCapabilityCache
  };
});
