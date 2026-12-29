/* global module */
/**
 * microERP Sync v3 — IndexedDB Storage Engine (02a-idb-store.js)
 * Zero-dependency local-first storage layer (`microerp_sync_v3`, v1) with:
 * - 6 IndexedDB object stores: entities, outbox, tombstones, conflicts, meta, doc_aliases
 * - Automatic, verified, zero-data-loss migration from legacy localStorage
 * - Strict secret scrubbing (never persists Password, password, _cred, sessionToken, refreshToken, gemini.apiKey)
 * - 100% compatible in-memory fallback for Node/Vitest and restricted browser contexts
 *
 * Schema Documentation (`microerp_sync_v3`, version 1):
 * 1. `entities`:
 *    - keyPath: `_pk` (composite string `${collection}::${_id}`)
 *    - Why `_pk`: clean single-string primary key avoiding multi-browser array-keyPath quirks while
 *      preserving composite uniqueness across all 35+ ERP collections and singleton objects (e.g. `settings`).
 *    - Indexes:
 *      - `by_collection` on `collection` (non-unique)
 *      - `by_updated` on `['collection', '_updatedAt']` (non-unique)
 * 2. `outbox`:
 *    - keyPath: `id`
 *    - Indexes:
 *      - `by_causalSeq` on `causalSeq` (non-unique)
 *      - `by_status` on `status` (non-unique)
 *      - `by_clientRef` on `clientRef` (unique: true)
 * 3. `tombstones`:
 *    - keyPath: `_pk` (`${collection}::${entityId}`)
 *    - Indexes:
 *      - `by_collection` on `collection` (non-unique)
 *      - `by_deletedAt` on `deletedAt` (non-unique)
 * 4. `conflicts`:
 *    - keyPath: `id`
 *    - Indexes:
 *      - `by_status` on `status` (non-unique)
 * 5. `meta`:
 *    - keyPath: `key`
 * 6. `doc_aliases`:
 *    - keyPath: `provisionalNumber`
 *    - Indexes:
 *      - `by_canonical` on `canonicalNumber` (non-unique)
 *
 * UMD compatible: exposes `window.IDBStore` in browser and `module.exports` in CommonJS/Vitest.
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.IDBStore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const DB_NAME = 'microerp_sync_v3';
  const DB_VERSION = 1;
  const SINGLETON_ID = '__singleton__';
  const MIGRATION_META_KEY = 'migrated_v3';
  const CAUSAL_SEQ_META_KEY = 'outbox_causal_seq';
  const LEGACY_CACHE_PREFIX = 'microerp_cache_';
  const LEGACY_QUEUE_KEY = 'microerp_sync_queue';
  const LEGACY_SYNC_META_KEY = 'microerp_sync_meta';
  const IDB_OPEN_TIMEOUT_MS = 5000;
  const DEFAULT_MEMORY_QUOTA_BYTES = 50 * 1024 * 1024; // 50 MB virtual quota for fallback reporting

  const STORES = Object.freeze({
    ENTITIES: 'entities',
    OUTBOX: 'outbox',
    TOMBSTONES: 'tombstones',
    CONFLICTS: 'conflicts',
    META: 'meta',
    DOC_ALIASES: 'doc_aliases'
  });

  // Maps legacy snake_case localStorage cache suffixes to canonical Sync v3 collection names
  const LEGACY_COLLECTION_ALIASES = Object.freeze({
    journal: 'journalEntries',
    purchase_returns: 'purchaseReturns',
    bundle_items: 'bundleItems',
    stocktake_sessions: 'stocktakeSessions',
    stocktake_lines: 'stocktakeLines',
    warehouse_transfers: 'warehouseTransfers',
    cctv_sites: 'cctvSites',
    cctv_projects: 'cctvProjects',
    cctv_devices: 'cctvDevices',
    cctv_visits: 'cctvVisits',
    cctv_contracts: 'cctvContracts',
    cctv_milestones: 'cctvMilestones',
    employee_advances: 'employeeAdvances',
    employee_advance_repayments: 'employeeAdvanceRepayments',
    payroll_runs: 'payrollRuns',
    auth_requests: 'authRequests',
    audit_logs: 'auditLogs'
  });

  // Keys that must NEVER be persisted into IDB even if encountered inside a legacy cache prefix
  const BLOCKED_LEGACY_SUFFIXES = new Set([
    'session',
    'session_token',
    'refresh_token',
    'auth_vault',
    'bootstrapData',
    'getBootstrapData',
    'getSettings'
  ]);

  // Sensitive object keys that must NEVER be persisted to IndexedDB or memory snapshots
  const FORBIDDEN_SECRET_KEYS = new Set([
    'Password',
    'password',
    '_cred',
    'sessionToken',
    'refreshToken',
    'serverHash',
    'PinHash',
    'pinHash',
    'Pin',
    'pin',
    'Salt',
    'salt',
    'AuthVersion',
    'currentPassword',
    'newPassword',
    'tempPassword',
    'recoveryCode',
    'geminiApiKey'
  ]);

  const SECRET_SETTING_KEY_REGEX = /gemini|apikey|api_key|secret|token/i;

  // Internal runtime state
  let _db = null;
  let _backend = null; // 'indexeddb' | 'memory' | null
  let _initPromise = null;
  let _causalSeqCache = 0;

  // In-memory fallback stores mirroring the 6 IDB object stores
  const _mem = {
    entities: new Map(),    // _pk -> entityEnvelope
    outbox: new Map(),      // id -> outboxEntry
    tombstones: new Map(),  // _pk -> tombstoneRecord
    conflicts: new Map(),   // id -> conflictRecord
    meta: new Map(),        // key -> { key, value, updatedAt }
    doc_aliases: new Map()  // provisionalNumber -> aliasRecord
  };

  /* =========================================================================
     1. Utility & Security Scrubbing Helpers
     ========================================================================= */

  function generateId(prefix) {
    const p = prefix || 'id';
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return p + '_' + crypto.randomUUID();
      }
    } catch (e) {
      console.warn('[IDBStore] crypto.randomUUID unavailable, using fallback ID:', e);
    }
    return p + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  }

  function scrubGeminiValue(val) {
    if (val === null || val === undefined) return val;
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const clean = Object.assign({}, parsed);
          delete clean.apiKey;
          delete clean.APIKey;
          delete clean.api_key;
          return JSON.stringify(clean);
        }
        return val;
      } catch (e) {
        console.warn('[IDBStore] Dropping unparseable gemini string secret during scrub:', e.message || e);
        return undefined;
      }
    }
    if (typeof val === 'object' && !Array.isArray(val)) {
      const cleanObj = {};
      const keys = Object.keys(val);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k === 'apiKey' || k === 'APIKey' || k === 'api_key' || FORBIDDEN_SECRET_KEYS.has(k)) {
          continue;
        }
        cleanObj[k] = cloneAndScrub(val[k]);
      }
      return cleanObj;
    }
    return val;
  }

  function isSecretSettingKey(key) {
    if (!key) return false;
    return SECRET_SETTING_KEY_REGEX.test(String(key));
  }

  function scrubSettingsPayload(value) {
    if (value === null || value === undefined) return value;
    if (Array.isArray(value)) {
      const filtered = [];
      for (let i = 0; i < value.length; i++) {
        const item = value[i];
        if (item && typeof item === 'object') {
          const kvKey = item.Key !== undefined ? item.Key : item.key;
          if (kvKey && isSecretSettingKey(kvKey)) {
            // Preserve non-secret fields of `gemini` settings row after stripping apiKey,
            // drop any dedicated apikey/secret/token rows completely.
            if (String(kvKey).toLowerCase() === 'gemini') {
              filtered.push(cloneAndScrub(item));
            }
            continue;
          }
        }
        filtered.push(cloneAndScrub(item));
      }
      return filtered;
    }
    if (typeof value === 'object') {
      const out = {};
      const keys = Object.keys(value);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (FORBIDDEN_SECRET_KEYS.has(k)) continue;
        if (k === 'gemini') {
          const scrubbedGemini = scrubGeminiValue(value[k]);
          if (scrubbedGemini !== undefined) {
            out[k] = scrubbedGemini;
          }
          continue;
        }
        if (isSecretSettingKey(k)) continue;
        out[k] = cloneAndScrub(value[k]);
      }
      return out;
    }
    return value;
  }

  /**
   * Deep-clones any plain JSON-compatible value while stripping forbidden secret fields
   * (`Password`, `password`, `_cred`, `sessionToken`, `refreshToken`, `serverHash`, `PinHash`,
   * `pinHash`, `Pin`, `pin`, `Salt`, `salt`, `AuthVersion`, `currentPassword`, `newPassword`,
   * `tempPassword`, `recoveryCode`, `geminiApiKey`, `gemini.apiKey`, and secret setting keys).
   */
  function cloneAndScrub(value, seen) {
    if (value === null || value === undefined) return value;
    const t = typeof value;
    if (t !== 'object') return value;
    if (value instanceof Date) return new Date(value.getTime());

    const visited = seen || new WeakSet();
    if (visited.has(value)) return null;
    visited.add(value);

    if (Array.isArray(value)) {
      const arr = new Array(value.length);
      for (let i = 0; i < value.length; i++) {
        arr[i] = cloneAndScrub(value[i], visited);
      }
      return arr;
    }

    const out = {};
    const keys = Object.keys(value);
    const kvKey = value.Key !== undefined ? value.Key : value.key;
    const isGeminiKvRow = String(kvKey || '').toLowerCase() === 'gemini';
    const isSecretKvRow = Boolean(kvKey && !isGeminiKvRow && isSecretSettingKey(kvKey));

    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (FORBIDDEN_SECRET_KEYS.has(k)) continue;
      if (k === 'gemini') {
        const scrubbedGemini = scrubGeminiValue(value[k]);
        if (scrubbedGemini !== undefined) {
          out[k] = scrubbedGemini;
        }
        continue;
      }
      if (isGeminiKvRow && (k === 'Value' || k === 'value')) {
        const scrubbedVal = scrubGeminiValue(value[k]);
        if (scrubbedVal !== undefined) {
          out[k] = scrubbedVal;
        }
        continue;
      }
      if (isSecretKvRow && (k === 'Value' || k === 'value')) {
        continue;
      }
      out[k] = cloneAndScrub(value[k], visited);
    }
    return out;
  }

  function safeClone(value) {
    if (value === null || value === undefined || typeof value !== 'object') return value;
    if (value instanceof Date) return new Date(value.getTime());
    if (Array.isArray(value)) {
      const out = new Array(value.length);
      for (let i = 0; i < value.length; i++) {
        out[i] = safeClone(value[i]);
      }
      return out;
    }
    const copy = {};
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      copy[k] = safeClone(value[k]);
    }
    return copy;
  }

  function normalizeCollectionName(name) {
    const raw = String(name || '').trim();
    if (!raw) return '';
    return Object.prototype.hasOwnProperty.call(LEGACY_COLLECTION_ALIASES, raw)
      ? LEGACY_COLLECTION_ALIASES[raw]
      : raw;
  }

  function makeCompositePk(collection, entityId) {
    return String(collection) + '::' + String(entityId);
  }

  function extractEntityId(collection, record, fallbackIndex) {
    if (record === null || record === undefined) {
      return 'idx_' + String(fallbackIndex);
    }
    if (typeof record !== 'object') {
      return String(record);
    }
    const col = String(collection || '');
    // Explicit ID fields first
    if (record._id !== undefined && record._id !== null && String(record._id).trim() !== '') {
      return String(record._id).trim();
    }
    if (record.id !== undefined && record.id !== null && String(record.id).trim() !== '') {
      return String(record.id).trim();
    }
    if (record.ID !== undefined && record.ID !== null && String(record.ID).trim() !== '') {
      return String(record.ID).trim();
    }
    if (record.Id !== undefined && record.Id !== null && String(record.Id).trim() !== '') {
      return String(record.Id).trim();
    }
    // Collection-specific natural keys (matching frozen Sync v3 contract)
    if (col === 'accounts') {
      const code = record.Code !== undefined ? record.Code : record.code;
      if (code !== undefined && code !== null && String(code).trim() !== '') return String(code).trim();
    }
    if (col === 'settings') {
      const key = record.Key !== undefined ? record.Key : record.key;
      if (key !== undefined && key !== null && String(key).trim() !== '') return String(key).trim();
    }
    if (col === 'customers' || col === 'technicians' || col === 'services') {
      const nm = record.Name !== undefined ? record.Name : record.name;
      if (nm !== undefined && nm !== null && String(nm).trim() !== '') return String(nm).trim();
    }
    // Generic fallback keys across documents/serials/catalogs
    const candidateKeys = [
      'Code', 'code', 'Key', 'key', 'receiptNumber', 'ReceiptNumber',
      'invoiceNumber', 'InvoiceNumber', 'serial', 'Serial', 'Name', 'name'
    ];
    for (let i = 0; i < candidateKeys.length; i++) {
      const val = record[candidateKeys[i]];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
    return 'idx_' + String(fallbackIndex);
  }

  function extractUpdatedAt(record) {
    if (record && typeof record === 'object') {
      const ts = record._UpdatedAt || record._updatedAt || record.updatedAt || record.UpdatedAt || record.createdAt || record.CreatedAt;
      if (ts) return String(ts);
    }
    return new Date().toISOString();
  }

  function buildEntityEnvelopes(collection, records) {
    const col = String(collection || '').trim();
    if (!col) return [];
    const nowIso = new Date().toISOString();
    const isSettingsCollection = (col === 'settings');

    // Handle plain key-value singleton objects (e.g., `state.settings`)
    if (records && typeof records === 'object' && !Array.isArray(records)) {
      const scrubbedSingleton = isSettingsCollection ? scrubSettingsPayload(records) : cloneAndScrub(records);
      return [{
        _pk: makeCompositePk(col, SINGLETON_ID),
        collection: col,
        _id: SINGLETON_ID,
        _updatedAt: nowIso,
        _isSingleton: true,
        _order: 0,
        data: scrubbedSingleton
      }];
    }

    if (!Array.isArray(records)) return [];

    const sourceList = isSettingsCollection ? scrubSettingsPayload(records) : records;
    const envelopes = new Array(sourceList.length);
    for (let i = 0; i < sourceList.length; i++) {
      const raw = sourceList[i];
      const isPrimitive = (raw === null || raw === undefined || typeof raw !== 'object');
      const scrubbed = isPrimitive ? raw : (isSettingsCollection ? raw : cloneAndScrub(raw));
      const entityId = extractEntityId(col, scrubbed, i);
      envelopes[i] = {
        _pk: makeCompositePk(col, entityId),
        collection: col,
        _id: entityId,
        _updatedAt: isPrimitive ? nowIso : extractUpdatedAt(scrubbed),
        _isPrimitive: isPrimitive,
        _order: i,
        data: scrubbed
      };
    }
    return envelopes;
  }

  function unwrapCollectionEnvelopes(envelopes) {
    if (!envelopes || !envelopes.length) return [];
    if (envelopes.length === 1 && envelopes[0] && envelopes[0]._isSingleton) {
      return safeClone(envelopes[0].data);
    }
    // Check if a singleton envelope exists alongside anything else
    for (let i = 0; i < envelopes.length; i++) {
      if (envelopes[i] && envelopes[i]._isSingleton) {
        return safeClone(envelopes[i].data);
      }
    }
    const sorted = envelopes.slice().sort(function (a, b) {
      const oa = typeof a._order === 'number' ? a._order : Number.MAX_SAFE_INTEGER;
      const ob = typeof b._order === 'number' ? b._order : Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
      return String(a._id || '').localeCompare(String(b._id || ''));
    });
    const out = new Array(sorted.length);
    for (let i = 0; i < sorted.length; i++) {
      out[i] = safeClone(sorted[i].data);
    }
    return out;
  }

  function getKeyRangeOnly(value) {
    if (typeof IDBKeyRange !== 'undefined' && IDBKeyRange && typeof IDBKeyRange.only === 'function') {
      return IDBKeyRange.only(value);
    }
    return value;
  }

  function reqToPromise(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () {
        resolve(request.result);
      };
      request.onerror = function () {
        reject(request.error || new Error('IndexedDB request failed'));
      };
    });
  }

  function txToPromise(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () {
        resolve();
      };
      tx.onerror = function () {
        reject(tx.error || new Error('IndexedDB transaction error'));
      };
      tx.onabort = function () {
        reject(tx.error || new Error('IndexedDB transaction aborted'));
      };
    });
  }

  function indexGetAll(indexObj, query) {
    if (typeof indexObj.getAll === 'function') {
      return reqToPromise(indexObj.getAll(query));
    }
    return new Promise(function (resolve, reject) {
      const results = [];
      const req = indexObj.openCursor(query);
      req.onsuccess = function (evt) {
        const cursor = evt.target.result;
        if (cursor) {
          results.push(cursor.value);
          cursor.continue();
        } else {
          resolve(results);
        }
      };
      req.onerror = function () {
        reject(req.error || new Error('IndexedDB cursor failed'));
      };
    });
  }

  function storeGetAll(storeObj) {
    if (typeof storeObj.getAll === 'function') {
      return reqToPromise(storeObj.getAll());
    }
    return new Promise(function (resolve, reject) {
      const results = [];
      const req = storeObj.openCursor();
      req.onsuccess = function (evt) {
        const cursor = evt.target.result;
        if (cursor) {
          results.push(cursor.value);
          cursor.continue();
        } else {
          resolve(results);
        }
      };
      req.onerror = function () {
        reject(req.error || new Error('IndexedDB cursor failed'));
      };
    });
  }

  function indexDeleteAllMatchingCallback(storeObj, indexName, query, onDone, onError) {
    const idx = storeObj.index(indexName);
    if (typeof idx.getAllKeys === 'function') {
      const req = idx.getAllKeys(query);
      req.onsuccess = function () {
        const keys = req.result;
        if (Array.isArray(keys)) {
          for (let i = 0; i < keys.length; i++) {
            storeObj.delete(keys[i]);
          }
        }
        onDone();
      };
      req.onerror = function () {
        onError(req.error || new Error('IndexedDB getAllKeys failed'));
      };
      return;
    }
    const req = idx.openKeyCursor ? idx.openKeyCursor(query) : idx.openCursor(query);
    req.onsuccess = function (evt) {
      const cursor = evt.target.result;
      if (cursor) {
        storeObj.delete(cursor.primaryKey);
        cursor.continue();
      } else {
        onDone();
      }
    };
    req.onerror = function () {
      onError(req.error || new Error('IndexedDB delete cursor failed'));
    };
  }

  function storeGetAllCallback(storeObj, onDone, onError) {
    if (typeof storeObj.getAll === 'function') {
      const req = storeObj.getAll();
      req.onsuccess = function () {
        onDone(Array.isArray(req.result) ? req.result : []);
      };
      req.onerror = function () {
        onError(req.error || new Error('IndexedDB getAll failed'));
      };
      return;
    }
    const results = [];
    const req = storeObj.openCursor();
    req.onsuccess = function (evt) {
      const cursor = evt.target.result;
      if (cursor) {
        results.push(cursor.value);
        cursor.continue();
      } else {
        onDone(results);
      }
    };
    req.onerror = function () {
      onError(req.error || new Error('IndexedDB cursor failed'));
    };
  }

  /* =========================================================================
     2. Database Initialization & Fallback Detection
     ========================================================================= */

  function createSchemaStores(db) {
    // 1. entities
    if (!db.objectStoreNames.contains(STORES.ENTITIES)) {
      const entStore = db.createObjectStore(STORES.ENTITIES, { keyPath: '_pk' });
      entStore.createIndex('by_collection', 'collection', { unique: false });
      entStore.createIndex('by_updated', ['collection', '_updatedAt'], { unique: false });
    }
    // 2. outbox
    if (!db.objectStoreNames.contains(STORES.OUTBOX)) {
      const outboxStore = db.createObjectStore(STORES.OUTBOX, { keyPath: 'id' });
      outboxStore.createIndex('by_causalSeq', 'causalSeq', { unique: false });
      outboxStore.createIndex('by_status', 'status', { unique: false });
      outboxStore.createIndex('by_clientRef', 'clientRef', { unique: true });
    }
    // 3. tombstones
    if (!db.objectStoreNames.contains(STORES.TOMBSTONES)) {
      const tombStore = db.createObjectStore(STORES.TOMBSTONES, { keyPath: '_pk' });
      tombStore.createIndex('by_collection', 'collection', { unique: false });
      tombStore.createIndex('by_deletedAt', 'deletedAt', { unique: false });
    }
    // 4. conflicts
    if (!db.objectStoreNames.contains(STORES.CONFLICTS)) {
      const confStore = db.createObjectStore(STORES.CONFLICTS, { keyPath: 'id' });
      confStore.createIndex('by_status', 'status', { unique: false });
    }
    // 5. meta
    if (!db.objectStoreNames.contains(STORES.META)) {
      db.createObjectStore(STORES.META, { keyPath: 'key' });
    }
    // 6. doc_aliases
    if (!db.objectStoreNames.contains(STORES.DOC_ALIASES)) {
      const aliasStore = db.createObjectStore(STORES.DOC_ALIASES, { keyPath: 'provisionalNumber' });
      aliasStore.createIndex('by_canonical', 'canonicalNumber', { unique: false });
    }
  }

  function getIndexedDbFactory() {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.indexedDB && typeof globalThis.indexedDB.open === 'function') {
        return globalThis.indexedDB;
      }
      if (typeof window !== 'undefined' && window.indexedDB && typeof window.indexedDB.open === 'function') {
        return window.indexedDB;
      }
    } catch (e) {
      console.warn('[IDBStore] Accessing indexedDB threw an error, falling back to memory:', e);
    }
    return null;
  }

  function openIndexedDb() {
    return new Promise(function (resolve) {
      const factory = getIndexedDbFactory();
      if (!factory) {
        resolve({ db: null, backend: 'memory' });
        return;
      }

      let settled = false;
      const finish = function (result) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      };

      const timer = setTimeout(function () {
        console.warn('[IDBStore] IndexedDB open timed out; falling back to memory backend.');
        finish({ db: null, backend: 'memory' });
      }, IDB_OPEN_TIMEOUT_MS);

      try {
        const req = factory.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (evt) {
          try {
            const db = evt.target.result;
            createSchemaStores(db);
          } catch (upgradeErr) {
            console.warn('[IDBStore] Schema upgrade failed; falling back to memory:', upgradeErr);
          }
        };
        req.onsuccess = function (evt) {
          const db = evt.target.result;
          if (!db) {
            finish({ db: null, backend: 'memory' });
            return;
          }
          db.onversionchange = function () {
            try {
              db.close();
            } catch (closeErr) {
              console.warn('[IDBStore] Error closing DB on versionchange:', closeErr);
            }
            if (_db === db) {
              _db = null;
            }
          };
          finish({ db: db, backend: 'indexeddb' });
        };
        req.onerror = function () {
          console.warn('[IDBStore] IndexedDB open error; falling back to memory:', req.error);
          finish({ db: null, backend: 'memory' });
        };
        req.onblocked = function () {
          console.warn('[IDBStore] IndexedDB open blocked by another connection.');
        };
      } catch (openErr) {
        console.warn('[IDBStore] IndexedDB open threw synchronously; falling back to memory:', openErr);
        finish({ db: null, backend: 'memory' });
      }
    });
  }

  async function ensureBackendOpen() {
    if (_backend === 'indexeddb' && _db) return _backend;
    if (_backend === 'memory') return _backend;
    const opened = await openIndexedDb();
    _db = opened.db;
    _backend = opened.backend;
    // Hydrate monotonic causalSeq counter from meta store
    const storedSeq = await getMetaInternal(CAUSAL_SEQ_META_KEY, 0);
    if (typeof storedSeq === 'number' && isFinite(storedSeq) && storedSeq > _causalSeqCache) {
      _causalSeqCache = Math.floor(storedSeq);
    }
    return _backend;
  }

  async function ensureReady() {
    if (_backend && (_backend === 'memory' || _db)) {
      return _backend;
    }
    if (_initPromise) {
      await _initPromise;
      return _backend;
    }
    await initIdbStore();
    return _backend;
  }

  /**
   * Initializes the IndexedDB store (or gracefully falls back to in-memory storage)
   * and executes automatic zero-data-loss migration from legacy localStorage once.
   */
  async function initIdbStore(options) {
    if (_initPromise) {
      return _initPromise;
    }
    const opts = options || {};
    _initPromise = (async function () {
      try {
        await ensureBackendOpen();
        let migrationResult = { ok: true, migrated: false, alreadyMigrated: false };
        if (!opts.skipMigration) {
          migrationResult = await migrateLegacyLocalStorageToIdbInternal();
        }
        return {
          ok: true,
          backend: _backend,
          migrated: Boolean(migrationResult && migrationResult.migrated),
          migration: migrationResult
        };
      } catch (err) {
        console.warn('[IDBStore] initIdbStore encountered an error; ensuring memory fallback:', err);
        _db = null;
        _backend = 'memory';
        return {
          ok: true,
          backend: 'memory',
          migrated: false
        };
      }
    })();

    const result = await _initPromise;
    return result;
  }

  /* =========================================================================
     3. Internal Meta Helpers (Used Before/During Init Without Recursion)
     ========================================================================= */

  async function getMetaInternal(key, fallback) {
    const k = String(key || '');
    if (!k) return fallback;
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.META], 'readonly');
      const store = tx.objectStore(STORES.META);
      const row = await reqToPromise(store.get(k));
      if (!row || !Object.prototype.hasOwnProperty.call(row, 'value')) return fallback;
      return safeClone(row.value);
    }
    const memRow = _mem.meta.get(k);
    if (!memRow || !Object.prototype.hasOwnProperty.call(memRow, 'value')) return fallback;
    return safeClone(memRow.value);
  }

  async function setMetaInternal(key, value) {
    const k = String(key || '');
    if (!k) return { ok: false, key: k };
    const record = {
      key: k,
      value: cloneAndScrub(value),
      updatedAt: new Date().toISOString()
    };
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.META], 'readwrite');
      tx.objectStore(STORES.META).put(record);
      await txToPromise(tx);
      return { ok: true, key: k };
    }
    _mem.meta.set(k, record);
    return { ok: true, key: k };
  }

  async function getMeta(key, fallback) {
    await ensureReady();
    return getMetaInternal(key, fallback);
  }

  async function setMeta(key, value) {
    await ensureReady();
    return setMetaInternal(key, value);
  }

  /* =========================================================================
     4. Zero-Data-Loss Legacy localStorage Migration
     ========================================================================= */

  function getSafeLocalStorage() {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage;
      }
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch (e) {
      console.warn('[IDBStore] localStorage unavailable during migration:', e);
    }
    return null;
  }

  function isEligibleLegacyCacheKey(storageKey) {
    if (!storageKey || !storageKey.startsWith(LEGACY_CACHE_PREFIX)) return false;
    const suffix = storageKey.slice(LEGACY_CACHE_PREFIX.length);
    if (!suffix) return false;
    // Skip parameterized SWR API response caches (contain '|') and API read snapshots (`getReceipts`, etc.)
    if (suffix.indexOf('|') !== -1) return false;
    if (/^get[A-Z]/.test(suffix)) return false;
    if (BLOCKED_LEGACY_SUFFIXES.has(suffix)) return false;
    const lower = suffix.toLowerCase();
    if (lower.indexOf('session_token') !== -1 || lower.indexOf('refresh_token') !== -1 || lower.indexOf('auth_vault') !== -1 || lower.indexOf('_cred') !== -1) {
      return false;
    }
    return true;
  }

  function unwrapLegacyCachePayload(rawStr) {
    if (!rawStr) return { ok: false, value: null };
    try {
      const parsed = JSON.parse(rawStr);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.prototype.hasOwnProperty.call(parsed, '_cacheTimestamp') && Object.prototype.hasOwnProperty.call(parsed, 'data')) {
        return { ok: true, value: parsed.data };
      }
      return { ok: true, value: parsed };
    } catch (e) {
      console.warn('[IDBStore] Skipping malformed JSON during legacy cache migration:', e.message || e);
      return { ok: false, value: null };
    }
  }

  function normalizeOutboxEntry(rawEntry, assignedSeq) {
    const cleaned = cloneAndScrub(rawEntry || {});
    const rawPayload = cleaned.payload !== undefined ? cleaned.payload : cleaned.data;
    const scrubbedPayload = rawPayload !== undefined ? cloneAndScrub(rawPayload) : {};

    const clientRef = String(
      cleaned.clientRef ||
      cleaned.ClientRef ||
      (scrubbedPayload && (scrubbedPayload.clientRef || scrubbedPayload.ClientRef)) ||
      generateId('ref')
    ).trim();

    const seq = (typeof cleaned.causalSeq === 'number' && isFinite(cleaned.causalSeq) && cleaned.causalSeq > 0)
      ? Math.floor(cleaned.causalSeq)
      : assignedSeq;

    const id = String(cleaned.id || generateId('op_' + seq)).trim();
    const createdAt = String(cleaned.createdAt || cleaned.timestamp || new Date().toISOString());

    const normalized = {
      id: id,
      clientRef: clientRef,
      causalSeq: seq,
      dependsOn: Array.isArray(cleaned.dependsOn) ? cleaned.dependsOn.slice() : [],
      collection: cleaned.collection ? normalizeCollectionName(cleaned.collection) : '',
      entityId: cleaned.entityId !== undefined && cleaned.entityId !== null ? String(cleaned.entityId) : '',
      action: String(cleaned.action || ''),
      op: String(cleaned.op || 'upsert'),
      baseRev: typeof cleaned.baseRev === 'number' && isFinite(cleaned.baseRev) ? cleaned.baseRev : 0,
      payload: scrubbedPayload,
      data: scrubbedPayload,
      actorUser: String(cleaned.actorUser || cleaned.queuedBy || ''),
      actorRole: String(cleaned.actorRole || cleaned.queuedByRole || ''),
      ownerUserId: String(cleaned.ownerUserId || ''),
      originDeviceId: String(cleaned.originDeviceId || ''),
      provisionalNumber: cleaned.provisionalNumber ? String(cleaned.provisionalNumber) : '',
      status: String(cleaned.status || 'pending'),
      retryCount: typeof cleaned.retryCount === 'number' && isFinite(cleaned.retryCount) ? cleaned.retryCount : 0,
      nextRetryAt: typeof cleaned.nextRetryAt === 'number' && isFinite(cleaned.nextRetryAt) ? cleaned.nextRetryAt : 0,
      lastError: cleaned.lastError ? String(cleaned.lastError) : null,
      createdAt: createdAt
    };
    return normalized;
  }

  async function countEntitiesForCollectionInternal(collection) {
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.ENTITIES], 'readonly');
      const idx = tx.objectStore(STORES.ENTITIES).index('by_collection');
      const rows = await indexGetAll(idx, getKeyRangeOnly(collection));
      return rows.length;
    }
    let count = 0;
    _mem.entities.forEach(function (env) {
      if (env && env.collection === collection) count++;
    });
    return count;
  }

  async function countOutboxInternal() {
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.OUTBOX], 'readonly');
      const store = tx.objectStore(STORES.OUTBOX);
      if (typeof store.count === 'function') {
        return reqToPromise(store.count());
      }
      const all = await storeGetAll(store);
      return all.length;
    }
    return _mem.outbox.size;
  }

  async function migrateLegacyLocalStorageToIdbInternal() {
    const already = await getMetaInternal(MIGRATION_META_KEY, null);
    if (already) {
      return {
        ok: true,
        migrated: false,
        alreadyMigrated: true,
        collectionsMigrated: 0,
        entitiesMigrated: 0,
        outboxMigrated: 0,
        metaMigrated: false
      };
    }

    const ls = getSafeLocalStorage();
    if (!ls || typeof ls.length !== 'number') {
      await setMetaInternal(MIGRATION_META_KEY, {
        version: 3,
        completedAt: new Date().toISOString(),
        sourceAvailable: false,
        collections: {},
        outboxCount: 0
      });
      return {
        ok: true,
        migrated: false,
        alreadyMigrated: false,
        collectionsMigrated: 0,
        entitiesMigrated: 0,
        outboxMigrated: 0,
        metaMigrated: false
      };
    }

    // 1. Read legacy localStorage keys WITHOUT deleting or mutating any localStorage key
    const envelopesToWrite = [];
    const expectedCollectionCounts = {}; // collection -> unique _pk count
    const seenPksByCollection = {};

    let totalKeys = 0;
    try {
      totalKeys = ls.length;
    } catch (e) {
      console.warn('[IDBStore] Unable to read localStorage.length:', e);
      totalKeys = 0;
    }

    for (let i = 0; i < totalKeys; i++) {
      let storageKey = null;
      try {
        storageKey = ls.key(i);
      } catch (e) {
        console.warn('[IDBStore] Unable to read localStorage key at index ' + i + ':', e);
        continue;
      }
      if (!isEligibleLegacyCacheKey(storageKey)) continue;

      let rawStr = null;
      try {
        rawStr = ls.getItem(storageKey);
      } catch (e) {
        console.warn('[IDBStore] Unable to read localStorage item ' + storageKey + ':', e);
        continue;
      }
      const unwrapped = unwrapLegacyCachePayload(rawStr);
      if (!unwrapped.ok || unwrapped.value === null || unwrapped.value === undefined) continue;

      const suffix = storageKey.slice(LEGACY_CACHE_PREFIX.length);
      const collection = normalizeCollectionName(suffix);
      if (!collection) continue;

      const envelopes = buildEntityEnvelopes(collection, unwrapped.value);
      if (!seenPksByCollection[collection]) {
        seenPksByCollection[collection] = new Set();
      }
      for (let j = 0; j < envelopes.length; j++) {
        envelopesToWrite.push(envelopes[j]);
        seenPksByCollection[collection].add(envelopes[j]._pk);
      }
    }

    const migratedCollectionNames = Object.keys(seenPksByCollection);
    let totalExpectedEntities = 0;
    for (let i = 0; i < migratedCollectionNames.length; i++) {
      const cName = migratedCollectionNames[i];
      const cnt = seenPksByCollection[cName].size;
      expectedCollectionCounts[cName] = cnt;
      totalExpectedEntities += cnt;
    }

    // 2. Read legacy microerp_sync_queue
    const outboxToWrite = [];
    const seenClientRefs = new Set();
    try {
      const rawQueue = ls.getItem(LEGACY_QUEUE_KEY);
      if (rawQueue) {
        const parsedQueue = JSON.parse(rawQueue);
        if (Array.isArray(parsedQueue)) {
          for (let i = 0; i < parsedQueue.length; i++) {
            const rawItem = parsedQueue[i];
            if (!rawItem || typeof rawItem !== 'object') continue;
            const rawRef = String(
              rawItem.clientRef ||
              rawItem.ClientRef ||
              (rawItem.payload && (rawItem.payload.clientRef || rawItem.payload.ClientRef)) ||
              (rawItem.data && (rawItem.data.clientRef || rawItem.data.ClientRef)) ||
              ''
            ).trim();
            if (rawRef && seenClientRefs.has(rawRef)) continue;

            const candidateSeq = _causalSeqCache + 1;
            const entry = normalizeOutboxEntry(rawItem, candidateSeq);
            if (seenClientRefs.has(entry.clientRef)) continue;

            _causalSeqCache = Math.max(candidateSeq, entry.causalSeq);
            seenClientRefs.add(entry.clientRef);
            outboxToWrite.push(entry);
          }
        }
      }
    } catch (qErr) {
      console.warn('[IDBStore] Failed parsing legacy microerp_sync_queue during migration:', qErr);
    }

    // 3. Read legacy microerp_sync_meta
    let legacySyncMeta = null;
    try {
      const rawMeta = ls.getItem(LEGACY_SYNC_META_KEY);
      if (rawMeta) {
        const parsedMeta = JSON.parse(rawMeta);
        if (parsedMeta && typeof parsedMeta === 'object') {
          legacySyncMeta = cloneAndScrub(parsedMeta);
        }
      }
    } catch (mErr) {
      console.warn('[IDBStore] Failed parsing legacy microerp_sync_meta during migration:', mErr);
    }

    // 4. Write atomically into IDB (or memory) in a single transaction (callback-chained to prevent TransactionInactiveError)
    const nowIso = new Date().toISOString();
    if (_backend === 'indexeddb' && _db) {
      await new Promise(function (resolve, reject) {
        const tx = _db.transaction([STORES.ENTITIES, STORES.OUTBOX, STORES.META], 'readwrite');
        const entStore = tx.objectStore(STORES.ENTITIES);
        const outboxStore = tx.objectStore(STORES.OUTBOX);
        const metaStore = tx.objectStore(STORES.META);

        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error('Migration transaction failed')); };
        tx.onabort = function () { reject(tx.error || new Error('Migration transaction aborted')); };

        for (let i = 0; i < envelopesToWrite.length; i++) {
          entStore.put(envelopesToWrite[i]);
        }

        if (_causalSeqCache > 0) {
          metaStore.put({ key: CAUSAL_SEQ_META_KEY, value: _causalSeqCache, updatedAt: nowIso });
        }
        if (legacySyncMeta) {
          metaStore.put({ key: 'sync_meta', value: legacySyncMeta, updatedAt: nowIso });
        }

        if (outboxToWrite.length > 0) {
          storeGetAllCallback(outboxStore, function (existingOutbox) {
            const existingRefs = new Set();
            for (let i = 0; i < existingOutbox.length; i++) {
              if (existingOutbox[i] && existingOutbox[i].clientRef) {
                existingRefs.add(existingOutbox[i].clientRef);
              }
            }
            for (let i = 0; i < outboxToWrite.length; i++) {
              if (!existingRefs.has(outboxToWrite[i].clientRef)) {
                outboxStore.put(outboxToWrite[i]);
                existingRefs.add(outboxToWrite[i].clientRef);
              }
            }
          }, reject);
        }
      });
    } else {
      for (let i = 0; i < envelopesToWrite.length; i++) {
        _mem.entities.set(envelopesToWrite[i]._pk, envelopesToWrite[i]);
      }
      const existingRefs = new Set();
      _mem.outbox.forEach(function (item) {
        if (item && item.clientRef) existingRefs.add(item.clientRef);
      });
      for (let i = 0; i < outboxToWrite.length; i++) {
        if (!existingRefs.has(outboxToWrite[i].clientRef)) {
          _mem.outbox.set(outboxToWrite[i].id, outboxToWrite[i]);
          existingRefs.add(outboxToWrite[i].clientRef);
        }
      }
      if (_causalSeqCache > 0) {
        _mem.meta.set(CAUSAL_SEQ_META_KEY, { key: CAUSAL_SEQ_META_KEY, value: _causalSeqCache, updatedAt: nowIso });
      }
      if (legacySyncMeta) {
        _mem.meta.set('sync_meta', { key: 'sync_meta', value: legacySyncMeta, updatedAt: nowIso });
      }
    }

    // 5. Verify counts match BEFORE setting `migrated_v3` flag
    for (let i = 0; i < migratedCollectionNames.length; i++) {
      const colName = migratedCollectionNames[i];
      const expected = expectedCollectionCounts[colName];
      const actual = await countEntitiesForCollectionInternal(colName);
      if (actual < expected) {
        return {
          ok: false,
          migrated: false,
          error: 'Migration verification count mismatch for collection "' + colName + '": expected ' + expected + ', got ' + actual,
          collectionsMigrated: 0,
          entitiesMigrated: 0,
          outboxMigrated: 0,
          metaMigrated: false
        };
      }
    }
    const actualOutboxCount = await countOutboxInternal();
    if (actualOutboxCount < outboxToWrite.length) {
      return {
        ok: false,
        migrated: false,
        error: 'Migration verification count mismatch for outbox: expected ' + outboxToWrite.length + ', got ' + actualOutboxCount,
        collectionsMigrated: 0,
        entitiesMigrated: 0,
        outboxMigrated: 0,
        metaMigrated: false
      };
    }

    const hadAnyData = totalExpectedEntities > 0 || outboxToWrite.length > 0 || Boolean(legacySyncMeta);
    await setMetaInternal(MIGRATION_META_KEY, {
      version: 3,
      completedAt: new Date().toISOString(),
      sourceAvailable: true,
      collections: expectedCollectionCounts,
      entitiesMigrated: totalExpectedEntities,
      outboxMigrated: outboxToWrite.length,
      metaMigrated: Boolean(legacySyncMeta)
    });

    return {
      ok: true,
      migrated: hadAnyData,
      alreadyMigrated: false,
      collectionsMigrated: migratedCollectionNames.length,
      entitiesMigrated: totalExpectedEntities,
      outboxMigrated: outboxToWrite.length,
      metaMigrated: Boolean(legacySyncMeta),
      counts: expectedCollectionCounts
    };
  }

  async function migrateLegacyLocalStorageToIdb() {
    await ensureBackendOpen();
    return migrateLegacyLocalStorageToIdbInternal();
  }

  /* =========================================================================
     5. Entities CRUD
     ========================================================================= */

  async function putEntitiesBatch(collection, records) {
    await ensureReady();
    const col = normalizeCollectionName(collection);
    if (!col) return { ok: false, collection: '', count: 0 };

    const envelopes = buildEntityEnvelopes(col, records);
    if (!envelopes.length) return { ok: true, collection: col, count: 0 };

    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.ENTITIES], 'readwrite');
      const store = tx.objectStore(STORES.ENTITIES);
      for (let i = 0; i < envelopes.length; i++) {
        store.put(envelopes[i]);
      }
      await txToPromise(tx);
    } else {
      for (let i = 0; i < envelopes.length; i++) {
        _mem.entities.set(envelopes[i]._pk, envelopes[i]);
      }
    }
    return { ok: true, collection: col, count: envelopes.length };
  }

  async function deleteEntitiesBatch(collection, ids) {
    await ensureReady();
    const col = normalizeCollectionName(collection);
    if (!col) return { ok: false, collection: '', deletedCount: 0 };
    const idList = Array.isArray(ids) ? ids : (ids !== undefined && ids !== null ? [ids] : []);
    if (!idList.length) return { ok: true, collection: col, deletedCount: 0 };

    let deletedCount = 0;
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.ENTITIES], 'readwrite');
      const store = tx.objectStore(STORES.ENTITIES);
      for (let i = 0; i < idList.length; i++) {
        const rawId = idList[i];
        if (rawId === undefined || rawId === null || String(rawId).trim() === '') continue;
        store.delete(makeCompositePk(col, String(rawId).trim()));
        deletedCount++;
      }
      await txToPromise(tx);
    } else {
      for (let i = 0; i < idList.length; i++) {
        const rawId = idList[i];
        if (rawId === undefined || rawId === null || String(rawId).trim() === '') continue;
        const pk = makeCompositePk(col, String(rawId).trim());
        if (_mem.entities.delete(pk)) {
          deletedCount++;
        }
      }
    }
    return { ok: true, collection: col, deletedCount: deletedCount };
  }

  async function getCollection(collection) {
    await ensureReady();
    const col = normalizeCollectionName(collection);
    if (!col) return [];

    let envelopes;
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.ENTITIES], 'readonly');
      const idx = tx.objectStore(STORES.ENTITIES).index('by_collection');
      envelopes = await indexGetAll(idx, getKeyRangeOnly(col));
    } else {
      envelopes = [];
      _mem.entities.forEach(function (env) {
        if (env && env.collection === col) {
          envelopes.push(env);
        }
      });
    }
    return unwrapCollectionEnvelopes(envelopes);
  }

  async function getAllCollections() {
    await ensureReady();
    let allEnvelopes;
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.ENTITIES], 'readonly');
      allEnvelopes = await storeGetAll(tx.objectStore(STORES.ENTITIES));
    } else {
      allEnvelopes = Array.from(_mem.entities.values());
    }

    const grouped = {};
    for (let i = 0; i < allEnvelopes.length; i++) {
      const env = allEnvelopes[i];
      if (!env || !env.collection) continue;
      if (!grouped[env.collection]) grouped[env.collection] = [];
      grouped[env.collection].push(env);
    }

    const result = {};
    const cols = Object.keys(grouped);
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      result[c] = unwrapCollectionEnvelopes(grouped[c]);
    }
    return result;
  }

  async function replaceCollection(collection, records) {
    await ensureReady();
    const col = normalizeCollectionName(collection);
    if (!col) return { ok: false, collection: '', count: 0 };

    const envelopes = buildEntityEnvelopes(col, records);

    if (_backend === 'indexeddb' && _db) {
      await new Promise(function (resolve, reject) {
        const tx = _db.transaction([STORES.ENTITIES], 'readwrite');
        const store = tx.objectStore(STORES.ENTITIES);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error('replaceCollection transaction failed')); };
        tx.onabort = function () { reject(tx.error || new Error('replaceCollection transaction aborted')); };

        indexDeleteAllMatchingCallback(store, 'by_collection', getKeyRangeOnly(col), function () {
          for (let i = 0; i < envelopes.length; i++) {
            store.put(envelopes[i]);
          }
        }, reject);
      });
    } else {
      const toDelete = [];
      _mem.entities.forEach(function (env, pk) {
        if (env && env.collection === col) {
          toDelete.push(pk);
        }
      });
      for (let i = 0; i < toDelete.length; i++) {
        _mem.entities.delete(toDelete[i]);
      }
      for (let i = 0; i < envelopes.length; i++) {
        _mem.entities.set(envelopes[i]._pk, envelopes[i]);
      }
    }
    return { ok: true, collection: col, count: envelopes.length };
  }

  /* =========================================================================
     6. Outbox Operations (Causal Ordering & clientRef Deduplication)
     ========================================================================= */

  function sortOutboxEntries(entries) {
    return entries.slice().sort(function (a, b) {
      const sa = Number(a && a.causalSeq ? a.causalSeq : 0);
      const sb = Number(b && b.causalSeq ? b.causalSeq : 0);
      if (sa !== sb) return sa - sb;
      const ca = String((a && a.createdAt) || '');
      const cb = String((b && b.createdAt) || '');
      if (ca !== cb) return ca < cb ? -1 : 1;
      return String((a && a.id) || '').localeCompare(String((b && b.id) || ''));
    });
  }

  async function enqueueOutboxOp(entry) {
    await ensureReady();
    const raw = entry || {};
    const incomingRef = String(
      raw.clientRef ||
      raw.ClientRef ||
      (raw.payload && (raw.payload.clientRef || raw.payload.ClientRef)) ||
      (raw.data && (raw.data.clientRef || raw.data.ClientRef)) ||
      ''
    ).trim();

    if (_backend === 'indexeddb' && _db) {
      return new Promise(function (resolve, reject) {
        const tx = _db.transaction([STORES.OUTBOX, STORES.META], 'readwrite');
        const outboxStore = tx.objectStore(STORES.OUTBOX);
        const metaStore = tx.objectStore(STORES.META);
        const refIdx = outboxStore.index('by_clientRef');
        let resultPayload = null;

        tx.oncomplete = function () {
          resolve(resultPayload);
        };
        tx.onerror = function () {
          reject(tx.error || new Error('enqueueOutboxOp transaction failed'));
        };
        tx.onabort = function () {
          reject(tx.error || new Error('enqueueOutboxOp transaction aborted'));
        };

        const proceedInsert = function () {
          const seqReq = metaStore.get(CAUSAL_SEQ_META_KEY);
          seqReq.onsuccess = function () {
            const seqRow = seqReq.result;
            const persistedSeq = seqRow && typeof seqRow.value === 'number' && isFinite(seqRow.value) ? Math.floor(seqRow.value) : 0;
            const nextSeq = Math.max(_causalSeqCache, persistedSeq) + 1;
            const normalized = normalizeOutboxEntry(raw, nextSeq);
            const finalSeq = Math.max(nextSeq, normalized.causalSeq);

            const dupCheckReq = refIdx.get(normalized.clientRef);
            dupCheckReq.onsuccess = function () {
              if (dupCheckReq.result) {
                resultPayload = { ok: true, entry: safeClone(dupCheckReq.result), deduplicated: true };
                return;
              }
              _causalSeqCache = finalSeq;
              outboxStore.put(normalized);
              metaStore.put({ key: CAUSAL_SEQ_META_KEY, value: finalSeq, updatedAt: new Date().toISOString() });
              resultPayload = { ok: true, entry: safeClone(normalized), deduplicated: false };
            };
            dupCheckReq.onerror = function () {
              reject(dupCheckReq.error || new Error('enqueueOutboxOp duplicate check failed'));
            };
          };
          seqReq.onerror = function () {
            reject(seqReq.error || new Error('enqueueOutboxOp sequence lookup failed'));
          };
        };

        if (incomingRef) {
          const existingReq = refIdx.get(incomingRef);
          existingReq.onsuccess = function () {
            if (existingReq.result) {
              resultPayload = { ok: true, entry: safeClone(existingReq.result), deduplicated: true };
            } else {
              proceedInsert();
            }
          };
          existingReq.onerror = function () {
            reject(existingReq.error || new Error('enqueueOutboxOp clientRef lookup failed'));
          };
        } else {
          proceedInsert();
        }
      });
    }

    // Memory fallback path
    if (incomingRef) {
      let existingMem = null;
      _mem.outbox.forEach(function (item) {
        if (!existingMem && item && item.clientRef === incomingRef) {
          existingMem = item;
        }
      });
      if (existingMem) {
        return { ok: true, entry: safeClone(existingMem), deduplicated: true };
      }
    }

    const memSeqRow = _mem.meta.get(CAUSAL_SEQ_META_KEY);
    const persistedMemSeq = memSeqRow && typeof memSeqRow.value === 'number' && isFinite(memSeqRow.value) ? Math.floor(memSeqRow.value) : 0;
    const nextMemSeq = Math.max(_causalSeqCache, persistedMemSeq) + 1;
    const normalizedMem = normalizeOutboxEntry(raw, nextMemSeq);
    const finalMemSeq = Math.max(nextMemSeq, normalizedMem.causalSeq);
    _causalSeqCache = finalMemSeq;

    let dupMem = null;
    _mem.outbox.forEach(function (item) {
      if (!dupMem && item && item.clientRef === normalizedMem.clientRef) {
        dupMem = item;
      }
    });
    if (dupMem) {
      return { ok: true, entry: safeClone(dupMem), deduplicated: true };
    }

    _mem.outbox.set(normalizedMem.id, normalizedMem);
    _mem.meta.set(CAUSAL_SEQ_META_KEY, { key: CAUSAL_SEQ_META_KEY, value: finalMemSeq, updatedAt: new Date().toISOString() });
    return { ok: true, entry: safeClone(normalizedMem), deduplicated: false };
  }

  async function getAllOutbox() {
    await ensureReady();
    let list;
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.OUTBOX], 'readonly');
      list = await storeGetAll(tx.objectStore(STORES.OUTBOX));
    } else {
      list = Array.from(_mem.outbox.values());
    }
    return sortOutboxEntries(list).map(safeClone);
  }

  async function getPendingOutbox(limit) {
    const all = await getAllOutbox();
    const pending = all.filter(function (item) {
      return item && item.status !== 'failed_terminal' && item.status !== 'applied' && item.status !== 'completed';
    });
    if (typeof limit === 'number' && isFinite(limit) && limit > 0) {
      return pending.slice(0, Math.floor(limit));
    }
    return pending;
  }

  async function updateOutboxBatch(entries) {
    await ensureReady();
    const list = Array.isArray(entries) ? entries : (entries ? [entries] : []);
    if (!list.length) return { ok: true, updatedCount: 0 };

    let updatedCount = 0;
    if (_backend === 'indexeddb' && _db) {
      await new Promise(function (resolve, reject) {
        const tx = _db.transaction([STORES.OUTBOX], 'readwrite');
        const store = tx.objectStore(STORES.OUTBOX);
        const refIdx = store.index('by_clientRef');

        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error('updateOutboxBatch transaction failed')); };
        tx.onabort = function () { reject(tx.error || new Error('updateOutboxBatch transaction aborted')); };

        let idx = 0;
        const applyMerged = function (existing, patch) {
          if (existing) {
            const merged = Object.assign({}, existing, cloneAndScrub(patch));
            merged.id = existing.id;
            merged.clientRef = existing.clientRef;
            if (patch.payload !== undefined) merged.data = merged.payload;
            else if (patch.data !== undefined) merged.payload = merged.data;
            store.put(merged);
            updatedCount++;
          }
          idx++;
          processNext();
        };

        const processNext = function () {
          while (idx < list.length && (!list[idx] || typeof list[idx] !== 'object')) {
            idx++;
          }
          if (idx >= list.length) return;
          const patch = list[idx];
          if (patch.id) {
            const req = store.get(String(patch.id));
            req.onsuccess = function () {
              if (req.result) {
                applyMerged(req.result, patch);
              } else if (patch.clientRef) {
                const refReq = refIdx.get(String(patch.clientRef));
                refReq.onsuccess = function () { applyMerged(refReq.result, patch); };
                refReq.onerror = function () { reject(refReq.error || new Error('updateOutboxBatch ref lookup failed')); };
              } else {
                applyMerged(null, patch);
              }
            };
            req.onerror = function () { reject(req.error || new Error('updateOutboxBatch id lookup failed')); };
          } else if (patch.clientRef) {
            const refReq = refIdx.get(String(patch.clientRef));
            refReq.onsuccess = function () { applyMerged(refReq.result, patch); };
            refReq.onerror = function () { reject(refReq.error || new Error('updateOutboxBatch ref lookup failed')); };
          } else {
            applyMerged(null, patch);
          }
        };

        processNext();
      });
    } else {
      for (let i = 0; i < list.length; i++) {
        const patch = list[i];
        if (!patch || typeof patch !== 'object') continue;
        let existing = patch.id ? _mem.outbox.get(String(patch.id)) : null;
        if (!existing && patch.clientRef) {
          _mem.outbox.forEach(function (item) {
            if (!existing && item && item.clientRef === String(patch.clientRef)) {
              existing = item;
            }
          });
        }
        if (!existing) continue;
        const merged = Object.assign({}, existing, cloneAndScrub(patch));
        merged.id = existing.id;
        merged.clientRef = existing.clientRef;
        if (patch.payload !== undefined) merged.data = merged.payload;
        else if (patch.data !== undefined) merged.payload = merged.data;
        _mem.outbox.set(existing.id, merged);
        updatedCount++;
      }
    }
    return { ok: true, updatedCount: updatedCount };
  }

  async function removeOutboxOps(idsOrClientRefs) {
    await ensureReady();
    const list = Array.isArray(idsOrClientRefs)
      ? idsOrClientRefs
      : (idsOrClientRefs !== undefined && idsOrClientRefs !== null ? [idsOrClientRefs] : []);
    if (!list.length) return { ok: true, removedCount: 0 };

    const targets = new Set();
    for (let i = 0; i < list.length; i++) {
      if (list[i] !== undefined && list[i] !== null && String(list[i]).trim() !== '') {
        targets.add(String(list[i]).trim());
      }
    }
    if (!targets.size) return { ok: true, removedCount: 0 };

    let removedCount = 0;
    if (_backend === 'indexeddb' && _db) {
      await new Promise(function (resolve, reject) {
        const tx = _db.transaction([STORES.OUTBOX], 'readwrite');
        const store = tx.objectStore(STORES.OUTBOX);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error('removeOutboxOps transaction failed')); };
        tx.onabort = function () { reject(tx.error || new Error('removeOutboxOps transaction aborted')); };

        storeGetAllCallback(store, function (all) {
          for (let i = 0; i < all.length; i++) {
            const item = all[i];
            if (!item) continue;
            if (targets.has(String(item.id)) || targets.has(String(item.clientRef))) {
              store.delete(item.id);
              removedCount++;
            }
          }
        }, reject);
      });
    } else {
      const toDelete = [];
      _mem.outbox.forEach(function (item, id) {
        if (item && (targets.has(String(id)) || targets.has(String(item.clientRef)))) {
          toDelete.push(id);
        }
      });
      for (let i = 0; i < toDelete.length; i++) {
        if (_mem.outbox.delete(toDelete[i])) removedCount++;
      }
    }
    return { ok: true, removedCount: removedCount };
  }

  async function clearOutbox() {
    await ensureReady();
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.OUTBOX], 'readwrite');
      tx.objectStore(STORES.OUTBOX).clear();
      await txToPromise(tx);
    } else {
      _mem.outbox.clear();
    }
    return { ok: true };
  }

  /* =========================================================================
     7. Tombstones (Zero Zombie Resurrection)
     ========================================================================= */

  async function recordTombstones(items) {
    await ensureReady();
    const list = Array.isArray(items) ? items : (items ? [items] : []);
    if (!list.length) return { ok: true, count: 0 };

    const normalized = [];
    const nowIso = new Date().toISOString();
    for (let i = 0; i < list.length; i++) {
      const raw = list[i];
      if (!raw || typeof raw !== 'object') continue;
      const col = normalizeCollectionName(raw.collection);
      const eid = raw.entityId !== undefined ? raw.entityId : (raw.id !== undefined ? raw.id : raw._id);
      if (!col || eid === undefined || eid === null || String(eid).trim() === '') continue;
      const entityIdStr = String(eid).trim();
      normalized.push({
        _pk: makeCompositePk(col, entityIdStr),
        collection: col,
        entityId: entityIdStr,
        deletedAt: String(raw.deletedAt || raw._DeletedAt || nowIso),
        rev: typeof raw.rev === 'number' && isFinite(raw.rev) ? raw.rev : Number(raw._Rev || 0)
      });
    }
    if (!normalized.length) return { ok: true, count: 0 };

    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.TOMBSTONES], 'readwrite');
      const store = tx.objectStore(STORES.TOMBSTONES);
      for (let i = 0; i < normalized.length; i++) {
        store.put(normalized[i]);
      }
      await txToPromise(tx);
    } else {
      for (let i = 0; i < normalized.length; i++) {
        _mem.tombstones.set(normalized[i]._pk, normalized[i]);
      }
    }
    return { ok: true, count: normalized.length };
  }

  async function getTombstones(collection) {
    await ensureReady();
    const col = collection ? normalizeCollectionName(collection) : '';
    let rows;
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.TOMBSTONES], 'readonly');
      const store = tx.objectStore(STORES.TOMBSTONES);
      if (col) {
        rows = await indexGetAll(store.index('by_collection'), getKeyRangeOnly(col));
      } else {
        rows = await storeGetAll(store);
      }
    } else {
      rows = [];
      _mem.tombstones.forEach(function (item) {
        if (!col || (item && item.collection === col)) {
          rows.push(item);
        }
      });
    }
    return rows.map(safeClone);
  }

  async function isTombstoned(collection, entityId) {
    await ensureReady();
    const col = normalizeCollectionName(collection);
    if (!col || entityId === undefined || entityId === null || String(entityId).trim() === '') {
      return false;
    }
    const pk = makeCompositePk(col, String(entityId).trim());
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.TOMBSTONES], 'readonly');
      const row = await reqToPromise(tx.objectStore(STORES.TOMBSTONES).get(pk));
      return Boolean(row);
    }
    return _mem.tombstones.has(pk);
  }

  /* =========================================================================
     8. Conflicts Lifecycle CRUD
     ========================================================================= */

  async function saveConflict(conflict) {
    await ensureReady();
    const cleaned = cloneAndScrub(conflict || {});
    const nowIso = new Date().toISOString();
    const record = Object.assign({}, cleaned, {
      id: String(cleaned.id || generateId('conf')).trim(),
      collection: cleaned.collection ? normalizeCollectionName(cleaned.collection) : '',
      entityId: cleaned.entityId !== undefined && cleaned.entityId !== null ? String(cleaned.entityId) : '',
      status: String(cleaned.status || 'open'),
      createdAt: String(cleaned.createdAt || nowIso),
      updatedAt: nowIso
    });

    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.CONFLICTS], 'readwrite');
      tx.objectStore(STORES.CONFLICTS).put(record);
      await txToPromise(tx);
    } else {
      _mem.conflicts.set(record.id, record);
    }
    return { ok: true, conflict: safeClone(record) };
  }

  async function listConflicts(statusFilter) {
    await ensureReady();
    const rawFilter = statusFilter && statusFilter !== 'all' ? String(statusFilter) : '';
    const wantsOpenOrUnresolved = (rawFilter === 'open' || rawFilter === 'unresolved');
    let rows;
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.CONFLICTS], 'readonly');
      const store = tx.objectStore(STORES.CONFLICTS);
      if (wantsOpenOrUnresolved) {
        const allRows = await storeGetAll(store);
        rows = allRows.filter(function (item) {
          return item && (!item.status || item.status === 'open' || item.status !== 'resolved');
        });
      } else if (rawFilter) {
        rows = await indexGetAll(store.index('by_status'), getKeyRangeOnly(rawFilter));
      } else {
        rows = await storeGetAll(store);
      }
    } else {
      rows = [];
      _mem.conflicts.forEach(function (item) {
        if (!item) return;
        if (!rawFilter) {
          rows.push(item);
        } else if (wantsOpenOrUnresolved) {
          if (!item.status || item.status === 'open' || item.status !== 'resolved') {
            rows.push(item);
          }
        } else if (item.status === rawFilter) {
          rows.push(item);
        }
      });
    }
    return rows
      .slice()
      .sort(function (a, b) {
        return String((b && b.createdAt) || '').localeCompare(String((a && a.createdAt) || ''));
      })
      .map(safeClone);
  }

  async function resolveConflict(conflictId, resolution) {
    await ensureReady();
    const id = String(conflictId || '').trim();
    if (!id) return { ok: false, conflict: null };

    const nowIso = new Date().toISOString();
    const scrubbedResolution = cloneAndScrub(resolution);

    if (_backend === 'indexeddb' && _db) {
      return new Promise(function (resolve, reject) {
        const tx = _db.transaction([STORES.CONFLICTS], 'readwrite');
        const store = tx.objectStore(STORES.CONFLICTS);
        let resolvedOutcome = { ok: false, conflict: null };

        tx.oncomplete = function () { resolve(resolvedOutcome); };
        tx.onerror = function () { reject(tx.error || new Error('resolveConflict transaction failed')); };
        tx.onabort = function () { reject(tx.error || new Error('resolveConflict transaction aborted')); };

        const req = store.get(id);
        req.onsuccess = function () {
          const existing = req.result;
          if (!existing) return;
          const updated = Object.assign({}, existing, {
            status: 'resolved',
            resolution: scrubbedResolution,
            resolvedAt: nowIso,
            updatedAt: nowIso
          });
          store.put(updated);
          resolvedOutcome = { ok: true, conflict: safeClone(updated) };
        };
        req.onerror = function () {
          reject(req.error || new Error('resolveConflict lookup failed'));
        };
      });
    }

    const existingMem = _mem.conflicts.get(id);
    if (!existingMem) return { ok: false, conflict: null };
    const updatedMem = Object.assign({}, existingMem, {
      status: 'resolved',
      resolution: scrubbedResolution,
      resolvedAt: nowIso,
      updatedAt: nowIso
    });
    _mem.conflicts.set(id, updatedMem);
    return { ok: true, conflict: safeClone(updatedMem) };
  }

  /* =========================================================================
     9. Provisional -> Canonical Document Aliases
     ========================================================================= */

  async function saveDocAlias(provisionalNumber, canonicalNumber, docType, entityId) {
    await ensureReady();
    const prov = String(provisionalNumber || '').trim();
    const canon = String(canonicalNumber || '').trim();
    if (!prov || !canon) {
      return { ok: false, alias: null };
    }
    const record = {
      provisionalNumber: prov,
      canonicalNumber: canon,
      docType: docType ? String(docType) : '',
      entityId: entityId !== undefined && entityId !== null ? String(entityId) : '',
      createdAt: new Date().toISOString()
    };

    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.DOC_ALIASES], 'readwrite');
      tx.objectStore(STORES.DOC_ALIASES).put(record);
      await txToPromise(tx);
    } else {
      _mem.doc_aliases.set(prov, record);
    }
    return { ok: true, alias: safeClone(record) };
  }

  async function resolveDocAlias(provisionalNumber) {
    await ensureReady();
    const prov = String(provisionalNumber || '').trim();
    if (!prov) return null;

    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.DOC_ALIASES], 'readonly');
      const row = await reqToPromise(tx.objectStore(STORES.DOC_ALIASES).get(prov));
      return row ? safeClone(row) : null;
    }
    const memRow = _mem.doc_aliases.get(prov);
    return memRow ? safeClone(memRow) : null;
  }

  async function getAllDocAliases() {
    await ensureReady();
    let rows;
    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.DOC_ALIASES], 'readonly');
      rows = await storeGetAll(tx.objectStore(STORES.DOC_ALIASES));
    } else {
      rows = Array.from(_mem.doc_aliases.values());
    }
    return rows.map(safeClone);
  }

  /* =========================================================================
     10. Storage Health Telemetry & Reset Helper
     ========================================================================= */

  function estimateMemoryBytes() {
    let chars = 0;
    const maps = [_mem.entities, _mem.outbox, _mem.tombstones, _mem.conflicts, _mem.meta, _mem.doc_aliases];
    for (let i = 0; i < maps.length; i++) {
      maps[i].forEach(function (val, key) {
        try {
          chars += String(key).length + JSON.stringify(val).length;
        } catch (e) {
          chars += String(key).length;
        }
      });
    }
    return chars * 2;
  }

  async function getStorageHealth() {
    await ensureReady();

    let outboxCount = 0;
    let conflictsCount = 0;
    let collectionsCount = 0;

    let idbFallbackBytes = 0;

    if (_backend === 'indexeddb' && _db) {
      const tx = _db.transaction([STORES.ENTITIES, STORES.OUTBOX, STORES.CONFLICTS], 'readonly');
      const [allEntities, allOutbox, allConflicts] = await Promise.all([
        storeGetAll(tx.objectStore(STORES.ENTITIES)),
        storeGetAll(tx.objectStore(STORES.OUTBOX)),
        storeGetAll(tx.objectStore(STORES.CONFLICTS))
      ]);
      const colSet = new Set();
      for (let i = 0; i < allEntities.length; i++) {
        if (allEntities[i] && allEntities[i].collection) colSet.add(allEntities[i].collection);
      }
      collectionsCount = colSet.size;
      outboxCount = allOutbox.length;
      for (let i = 0; i < allConflicts.length; i++) {
        if (allConflicts[i] && allConflicts[i].status !== 'resolved') conflictsCount++;
      }
      try {
        idbFallbackBytes = (JSON.stringify(allEntities).length + JSON.stringify(allOutbox).length + JSON.stringify(allConflicts).length) * 2;
      } catch (e) {
        idbFallbackBytes = 0;
      }
    } else {
      const colSet = new Set();
      _mem.entities.forEach(function (env) {
        if (env && env.collection) colSet.add(env.collection);
      });
      collectionsCount = colSet.size;
      outboxCount = _mem.outbox.size;
      _mem.conflicts.forEach(function (c) {
        if (c && c.status !== 'resolved') conflictsCount++;
      });
    }

    let usageBytes = 0;
    let quotaBytes = DEFAULT_MEMORY_QUOTA_BYTES;
    let estimatedFromNavigator = false;

    try {
      if (typeof navigator !== 'undefined' && navigator && navigator.storage && typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        if (est && typeof est.usage === 'number' && isFinite(est.usage)) {
          usageBytes = est.usage;
          estimatedFromNavigator = true;
        }
        if (est && typeof est.quota === 'number' && isFinite(est.quota) && est.quota > 0) {
          quotaBytes = est.quota;
        }
      }
    } catch (e) {
      console.warn('[IDBStore] navigator.storage.estimate() failed, using fallback calculation:', e);
    }

    if (!estimatedFromNavigator) {
      usageBytes = _backend === 'memory' ? estimateMemoryBytes() : idbFallbackBytes;
    }

    const percentUsed = quotaBytes > 0
      ? Math.min(100, Math.round((usageBytes / quotaBytes) * 10000) / 100)
      : 0;

    return {
      backend: _backend || 'memory',
      usageBytes: usageBytes,
      quotaBytes: quotaBytes,
      percentUsed: percentUsed,
      outboxCount: outboxCount,
      conflictsCount: conflictsCount,
      collectionsCount: collectionsCount
    };
  }

  /**
   * Resets the in-memory store and closes any active DB handle so unit tests
   * can run deterministically in isolation.
   */
  function resetMemoryFallback() {
    if (_db) {
      try {
        _db.close();
      } catch (e) {
        console.warn('[IDBStore] Error closing DB during resetMemoryFallback:', e);
      }
    }
    _db = null;
    _backend = null;
    _initPromise = null;
    _causalSeqCache = 0;
    _mem.entities.clear();
    _mem.outbox.clear();
    _mem.tombstones.clear();
    _mem.conflicts.clear();
    _mem.meta.clear();
    _mem.doc_aliases.clear();
    return { ok: true };
  }

  return {
    DB_NAME: DB_NAME,
    DB_VERSION: DB_VERSION,
    STORES: STORES,
    initIdbStore: initIdbStore,
    migrateLegacyLocalStorageToIdb: migrateLegacyLocalStorageToIdb,
    putEntitiesBatch: putEntitiesBatch,
    deleteEntitiesBatch: deleteEntitiesBatch,
    getCollection: getCollection,
    getAllCollections: getAllCollections,
    replaceCollection: replaceCollection,
    enqueueOutboxOp: enqueueOutboxOp,
    getPendingOutbox: getPendingOutbox,
    getAllOutbox: getAllOutbox,
    updateOutboxBatch: updateOutboxBatch,
    removeOutboxOps: removeOutboxOps,
    clearOutbox: clearOutbox,
    recordTombstones: recordTombstones,
    getTombstones: getTombstones,
    isTombstoned: isTombstoned,
    saveConflict: saveConflict,
    listConflicts: listConflicts,
    resolveConflict: resolveConflict,
    getMeta: getMeta,
    setMeta: setMeta,
    saveDocAlias: saveDocAlias,
    resolveDocAlias: resolveDocAlias,
    getAllDocAliases: getAllDocAliases,
    getStorageHealth: getStorageHealth,
    resetMemoryFallback: resetMemoryFallback
  };
});
