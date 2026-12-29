import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import IDBStore from '../app-modular/js/core/02a-idb-store.js';

/**
 * Creates a standards-like in-memory mock for window.localStorage.
 */
function createMockLocalStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(idx) {
      const keys = Array.from(map.keys());
      return idx >= 0 && idx < keys.length ? keys[idx] : null;
    },
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
    _dump() {
      return Object.fromEntries(map.entries());
    }
  };
}

/**
 * Lightweight, faithful IndexedDB mock supporting schema creation,
 * stores, indexes (single & compound keyPaths, unique constraints),
 * transactions, get/put/delete/clear/getAll/getAllKeys/count.
 */
function createMockIndexedDB() {
  const databases = new Map();

  function extractKey(obj, keyPath) {
    if (Array.isArray(keyPath)) {
      return keyPath.map((k) => (obj ? obj[k] : undefined));
    }
    return obj ? obj[keyPath] : undefined;
  }

  function keysMatch(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
      }
      return true;
    }
    return a === b;
  }

  function makeReq(tx, executor) {
    const req = { result: undefined, error: null, onsuccess: null, onerror: null };
    tx._pending++;
    queueMicrotask(() => {
      try {
        req.result = executor();
        if (typeof req.onsuccess === 'function') {
          req.onsuccess({ target: req });
        }
      } catch (err) {
        req.error = err;
        if (typeof req.onerror === 'function') {
          req.onerror({ target: req });
        } else if (typeof tx.onerror === 'function') {
          tx.error = err;
          tx.onerror({ target: tx });
        }
      } finally {
        tx._pending--;
        tx._maybeComplete();
      }
    });
    return req;
  }

  function createStoreMeta(name, opts) {
    return {
      name,
      keyPath: opts.keyPath,
      records: new Map(),
      indexes: new Map()
    };
  }

  const factory = {
    _databases: databases,
    open(name, version = 1) {
      const req = {
        result: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null
      };
      queueMicrotask(() => {
        let meta = databases.get(name);
        const isUpgrade = !meta || meta.version < version;
        if (!meta) {
          meta = { name, version, stores: new Map() };
          databases.set(name, meta);
        } else if (isUpgrade) {
          meta.version = version;
        }

        const db = {
          name,
          version: meta.version,
          onversionchange: null,
          objectStoreNames: {
            contains: (n) => meta.stores.has(n)
          },
          createObjectStore(storeName, opts = {}) {
            const st = createStoreMeta(storeName, opts);
            meta.stores.set(storeName, st);
            return {
              createIndex(idxName, keyPath, idxOpts = {}) {
                st.indexes.set(idxName, {
                  name: idxName,
                  keyPath,
                  unique: Boolean(idxOpts.unique)
                });
              }
            };
          },
          close() {},
          transaction(storeNames) {
            const tx = {
              _pending: 0,
              _completed: false,
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              _maybeComplete() {
                if (tx._completed || tx._pending > 0) return;
                queueMicrotask(() => {
                  if (!tx._completed && tx._pending === 0) {
                    tx._completed = true;
                    if (typeof tx.oncomplete === 'function') {
                      tx.oncomplete({ target: tx });
                    }
                  }
                });
              },
              objectStore(storeName) {
                const st = meta.stores.get(storeName);
                if (!st) throw new Error('Unknown object store: ' + storeName);
                return {
                  put(val) {
                    return makeReq(tx, () => {
                      const pk = extractKey(val, st.keyPath);
                      // Enforce unique indexes
                      for (const idxMeta of st.indexes.values()) {
                        if (!idxMeta.unique) continue;
                        const newIdxVal = extractKey(val, idxMeta.keyPath);
                        for (const [existingPk, existingRec] of st.records.entries()) {
                          if (existingPk !== pk && keysMatch(extractKey(existingRec, idxMeta.keyPath), newIdxVal)) {
                            throw new Error('ConstraintError: unique index ' + idxMeta.name);
                          }
                        }
                      }
                      st.records.set(pk, structuredClone(val));
                      return pk;
                    });
                  },
                  get(key) {
                    return makeReq(tx, () => {
                      const rec = st.records.get(key);
                      return rec !== undefined ? structuredClone(rec) : undefined;
                    });
                  },
                  delete(key) {
                    return makeReq(tx, () => {
                      st.records.delete(key);
                    });
                  },
                  clear() {
                    return makeReq(tx, () => {
                      st.records.clear();
                    });
                  },
                  count() {
                    return makeReq(tx, () => st.records.size);
                  },
                  getAll() {
                    return makeReq(tx, () => Array.from(st.records.values()).map((v) => structuredClone(v)));
                  },
                  index(idxName) {
                    const idxMeta = st.indexes.get(idxName);
                    if (!idxMeta) throw new Error('Unknown index: ' + idxName);
                    return {
                      get(query) {
                        return makeReq(tx, () => {
                          for (const rec of st.records.values()) {
                            if (keysMatch(extractKey(rec, idxMeta.keyPath), query)) {
                              return structuredClone(rec);
                            }
                          }
                          return undefined;
                        });
                      },
                      getAll(query) {
                        return makeReq(tx, () => {
                          const out = [];
                          for (const rec of st.records.values()) {
                            if (query === undefined || keysMatch(extractKey(rec, idxMeta.keyPath), query)) {
                              out.push(structuredClone(rec));
                            }
                          }
                          return out;
                        });
                      },
                      getAllKeys(query) {
                        return makeReq(tx, () => {
                          const out = [];
                          for (const [pk, rec] of st.records.entries()) {
                            if (query === undefined || keysMatch(extractKey(rec, idxMeta.keyPath), query)) {
                              out.push(pk);
                            }
                          }
                          return out;
                        });
                      }
                    };
                  }
                };
              }
            };
            // Ensure empty transactions still fire oncomplete
            queueMicrotask(() => tx._maybeComplete());
            return tx;
          }
        };

        req.result = db;
        if (isUpgrade && typeof req.onupgradeneeded === 'function') {
          req.onupgradeneeded({ target: req });
        }
        if (typeof req.onsuccess === 'function') {
          req.onsuccess({ target: req });
        }
      });
      return req;
    }
  };

  return factory;
}

describe('IDBStore (Sync v3 Storage Engine)', () => {
  const origLocalStorage = globalThis.localStorage;
  const origIndexedDB = globalThis.indexedDB;
  const origNavigator = globalThis.navigator;

  beforeEach(() => {
    IDBStore.resetMemoryFallback();
    delete globalThis.indexedDB;
    delete globalThis.localStorage;
  });

  afterEach(() => {
    IDBStore.resetMemoryFallback();
    if (origLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = origLocalStorage;

    if (origIndexedDB === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = origIndexedDB;

    if (origNavigator !== undefined) {
      Object.defineProperty(globalThis, 'navigator', {
        value: origNavigator,
        configurable: true,
        writable: true
      });
    }
  });

  describe('1. Zero-data-loss migration from legacy localStorage', () => {
    it('migrates receipts, sales, journal alias, settings, users, sync queue, and sync meta while scrubbing all secrets and preserving protected keys', async () => {
      const legacyReceipts = [
        { id: 'r_1', receiptNumber: 'MT-2026-0001', cost: 450, customer: { name: 'أحمد علي', phone: '01012345678' } },
        { id: 'r_2', receiptNumber: 'MT-2026-0002', cost: 1200, customer: { name: 'محمود حسن', phone: '01122334455' } }
      ];
      const legacySales = [
        { id: 's_1', total: 800, paymentMethod: 'cash' },
        { id: 's_2', total: 1500, paymentMethod: 'card' },
        { id: 's_3', total: 350, paymentMethod: 'cash' }
      ];
      const legacySettings = {
        shopName: 'ميكروتك للأنظمة',
        primaryColor: '#714B67',
        gemini: {
          enabled: true,
          model: 'gemini-2.5-flash',
          apiKey: 'AIzaSy-TOP-SECRET-KEY-DO-NOT-STORE'
        }
      };
      const legacyUsers = [
        { ID: 'u_1', Name: 'admin', Role: 'admin', Password: 'plaintext-password', _cred: 'secret-cred', serverHash: 'hash123' },
        { ID: 'u_2', Name: 'cashier1', Role: 'cashier', password: 'lower-password' }
      ];
      const legacyQueue = [
        {
          id: 'sync_1',
          clientRef: 'ref-001',
          action: 'saveReceipt',
          queuedBy: 'admin',
          queuedByRole: 'admin',
          data: { id: 'r_1', cost: 450, sessionToken: 'tok_secret_1', Password: 'pw1', password: 'pw2' },
          status: 'pending',
          retryCount: 0,
          timestamp: '2026-12-01T10:00:00.000Z'
        },
        {
          id: 'sync_dup',
          clientRef: 'ref-001', // duplicate clientRef should be deduplicated
          action: 'saveReceipt',
          data: { id: 'r_1', cost: 450 },
          status: 'pending'
        },
        {
          id: 'sync_2',
          clientRef: 'ref-002',
          action: 'saveSale',
          data: { id: 's_1', total: 800, _cred: 'never-persist', gemini: { apiKey: 'AIza-leak', model: 'flash' } },
          status: 'pending',
          timestamp: '2026-12-01T10:05:00.000Z'
        }
      ];
      const legacySyncMeta = {
        serverVersion: '2.0.0',
        protocolVersion: 2,
        lastSyncAt: '2026-12-01T11:00:00.000Z'
      };

      const mockLS = createMockLocalStorage({
        // Wrapped setCache format
        microerp_cache_receipts: JSON.stringify({ _cacheTimestamp: 1700000000000, data: legacyReceipts }),
        // Raw JSON format
        microerp_cache_sales: JSON.stringify(legacySales),
        // Snake-case legacy alias -> journalEntries
        microerp_cache_journal: JSON.stringify({ _cacheTimestamp: 1700000000000, data: [{ id: 'je_1', TotalDebit: 500, TotalCredit: 500 }] }),
        // Settings with gemini.apiKey
        microerp_cache_settings: JSON.stringify({ _cacheTimestamp: 1700000000000, data: legacySettings }),
        // Users with Password / password / _cred
        microerp_cache_users: JSON.stringify({ _cacheTimestamp: 1700000000000, data: legacyUsers }),
        // Legacy queue & meta
        microerp_sync_queue: JSON.stringify(legacyQueue),
        microerp_sync_meta: JSON.stringify(legacySyncMeta),
        // Ephemeral SWR keys that should NOT become entity collections
        'microerp_cache_getReceipts|{"status":"open"}': JSON.stringify({ _cacheTimestamp: 1, data: legacyReceipts }),
        microerp_cache_getBootstrapData: JSON.stringify({ _cacheTimestamp: 1, data: { ok: true } }),
        // Protected auth/session keys that must NEVER be deleted or migrated
        microerp_session: JSON.stringify({ user: 'admin' }),
        microerp_session_token: 'tok_live_session_999',
        microerp_refresh_token: 'rt_live_999',
        microerp_auth_vault: JSON.stringify({ admin: { _cred: 'vault_secret' } }),
        microerp_api_url: 'https://script.google.com/macros/s/AKfycb12345678901234567890/exec'
      });
      globalThis.localStorage = mockLS;

      const initRes = await IDBStore.initIdbStore();
      expect(initRes.ok).toBe(true);
      expect(initRes.backend).toBe('memory');
      expect(initRes.migrated).toBe(true);

      // Verify entity collections migrated with zero data loss
      const receipts = await IDBStore.getCollection('receipts');
      expect(receipts).toHaveLength(2);
      expect(receipts.map((r) => r.id)).toEqual(['r_1', 'r_2']);
      expect(receipts[0].receiptNumber).toBe('MT-2026-0001');

      const sales = await IDBStore.getCollection('sales');
      expect(sales).toHaveLength(3);
      expect(sales[1].total).toBe(1500);

      // Legacy alias `journal` maps cleanly to `journalEntries`
      const journal = await IDBStore.getCollection('journalEntries');
      expect(journal).toHaveLength(1);
      expect(journal[0].id).toBe('je_1');

      // Settings singleton preserved WITHOUT gemini.apiKey
      const settings = await IDBStore.getCollection('settings');
      expect(settings.shopName).toBe('ميكروتك للأنظمة');
      expect(settings.gemini.model).toBe('gemini-2.5-flash');
      expect(settings.gemini.apiKey).toBeUndefined();

      // Users migrated WITHOUT Password, password, _cred, serverHash
      const users = await IDBStore.getCollection('users');
      expect(users).toHaveLength(2);
      expect(users[0].Name).toBe('admin');
      expect(users[0].Password).toBeUndefined();
      expect(users[0]._cred).toBeUndefined();
      expect(users[0].serverHash).toBeUndefined();
      expect(users[1].password).toBeUndefined();

      // Outbox migrated, deduplicated by clientRef, and scrubbed of all secrets
      const outbox = await IDBStore.getAllOutbox();
      expect(outbox).toHaveLength(2);
      expect(outbox[0].clientRef).toBe('ref-001');
      expect(outbox[0].causalSeq).toBe(1);
      expect(outbox[0].payload.sessionToken).toBeUndefined();
      expect(outbox[0].payload.Password).toBeUndefined();
      expect(outbox[0].payload.password).toBeUndefined();
      expect(outbox[1].clientRef).toBe('ref-002');
      expect(outbox[1].causalSeq).toBe(2);
      expect(outbox[1].payload._cred).toBeUndefined();
      expect(outbox[1].payload.gemini.apiKey).toBeUndefined();
      expect(outbox[1].payload.gemini.model).toBe('flash');

      // Sync meta migrated and migrated_v3 flag persisted
      const syncMeta = await IDBStore.getMeta('sync_meta', null);
      expect(syncMeta.serverVersion).toBe('2.0.0');
      const migFlag = await IDBStore.getMeta('migrated_v3', null);
      expect(migFlag).toBeTruthy();
      expect(migFlag.version).toBe(3);
      expect(migFlag.entitiesMigrated).toBe(9); // 2 receipts + 3 sales + 1 journal + 1 settings singleton + 2 users
      expect(migFlag.outboxMigrated).toBe(2);

      // Auth/session & protected keys MUST NOT be deleted from localStorage and MUST NOT exist in IDB entities
      expect(mockLS.getItem('microerp_session')).toBe(JSON.stringify({ user: 'admin' }));
      expect(mockLS.getItem('microerp_session_token')).toBe('tok_live_session_999');
      expect(mockLS.getItem('microerp_refresh_token')).toBe('rt_live_999');
      expect(mockLS.getItem('microerp_auth_vault')).toContain('vault_secret');
      expect(mockLS.getItem('microerp_api_url')).toContain('script.google.com');

      const allCols = await IDBStore.getAllCollections();
      expect(allCols.auth_vault).toBeUndefined();
      expect(allCols.session_token).toBeUndefined();
      expect(allCols.getBootstrapData).toBeUndefined();

      // Re-running migration is strictly idempotent (runs ONCE)
      const secondMig = await IDBStore.migrateLegacyLocalStorageToIdb();
      expect(secondMig.ok).toBe(true);
      expect(secondMig.alreadyMigrated).toBe(true);
      expect(secondMig.migrated).toBe(false);
    });

    it('scrubs stringified gemini.apiKey, KV gemini rows, and supports primitive collections like technicians and natural keys like accounts.Code', async () => {
      await IDBStore.initIdbStore({ skipMigration: true });

      await IDBStore.putEntitiesBatch('settings', {
        shopName: 'Test Shop',
        gemini: JSON.stringify({ model: 'gemini-2.5-flash', apiKey: 'AIza-JSON-STRING-SECRET' })
      });
      const storedSettings = await IDBStore.getCollection('settings');
      const parsedGemini = JSON.parse(storedSettings.gemini);
      expect(parsedGemini.model).toBe('gemini-2.5-flash');
      expect(parsedGemini.apiKey).toBeUndefined();

      await IDBStore.putEntitiesBatch('technicians', ['أحمد فتحي', 'محمود سيد', 'كريم عادل']);
      expect(await IDBStore.getCollection('technicians')).toEqual(['أحمد فتحي', 'محمود سيد', 'كريم عادل']);

      await IDBStore.putEntitiesBatch('accounts', [
        { Code: '1010', Name: 'النقدية' },
        { Code: '4010', Name: 'المبيعات' }
      ]);
      const accounts = await IDBStore.getCollection('accounts');
      expect(accounts).toHaveLength(2);
      expect(accounts.map((a) => a.Code)).toEqual(['1010', '4010']);

      await IDBStore.deleteEntitiesBatch('accounts', ['1010']);
      expect((await IDBStore.getCollection('accounts')).map((a) => a.Code)).toEqual(['4010']);

      const all = await IDBStore.getAllCollections();
      expect(Object.keys(all).sort()).toEqual(['accounts', 'settings', 'technicians']);
    });

    it('deep-scrubs extended auth/credential keys and secret setting keys across entities and outbox', async () => {
      await IDBStore.initIdbStore({ skipMigration: true });

      await IDBStore.putEntitiesBatch('users', [
        {
          ID: 'u_sec',
          Name: 'supervisor',
          Role: 'admin',
          PinHash: 'pin-hash-1',
          pinHash: 'pin-hash-2',
          Pin: '1234',
          pin: '5678',
          Salt: 'salt-1',
          salt: 'salt-2',
          AuthVersion: 7,
          currentPassword: 'old',
          newPassword: 'new',
          tempPassword: 'tmp',
          recoveryCode: 'RC-999',
          geminiApiKey: 'AIza-direct'
        }
      ]);
      const users = await IDBStore.getCollection('users');
      expect(users).toHaveLength(1);
      expect(users[0]).toEqual({ ID: 'u_sec', Name: 'supervisor', Role: 'admin' });

      await IDBStore.putEntitiesBatch('settings', {
        shopName: 'Secure Shop',
        geminiApiKey: 'AIza-top',
        customApiKey: 'secret-api-key',
        webhookSecret: 'shhh',
        syncAccessToken: 'tok-123',
        gemini: { model: 'gemini-2.5-flash', apiKey: 'AIza-nested' }
      });
      const settings = await IDBStore.getCollection('settings');
      expect(settings.shopName).toBe('Secure Shop');
      expect(settings.gemini).toEqual({ model: 'gemini-2.5-flash' });
      expect(settings.geminiApiKey).toBeUndefined();
      expect(settings.customApiKey).toBeUndefined();
      expect(settings.webhookSecret).toBeUndefined();
      expect(settings.syncAccessToken).toBeUndefined();

      // Array-style settings KV rows: drop secret rows, preserve scrubbed gemini row
      await IDBStore.replaceCollection('settings', [
        { Key: 'shopName', Value: 'Array Shop' },
        { Key: 'gemini', Value: JSON.stringify({ model: 'flash', apiKey: 'AIza-kv' }) },
        { Key: 'external_apikey', Value: 'drop-me' },
        { Key: 'webhook_secret', Value: 'drop-me-too' }
      ]);
      const kvSettings = await IDBStore.getCollection('settings');
      expect(kvSettings.map((r) => r.Key)).toEqual(['shopName', 'gemini']);
      expect(JSON.parse(kvSettings[1].Value)).toEqual({ model: 'flash' });

      const op = await IDBStore.enqueueOutboxOp({
        clientRef: 'sec-op-1',
        action: 'saveReceipt',
        payload: {
          id: 'r_sec',
          PinHash: 'ph',
          Pin: '9999',
          Salt: 'slt',
          AuthVersion: 2,
          currentPassword: 'a',
          newPassword: 'b',
          tempPassword: 'c',
          recoveryCode: 'd',
          geminiApiKey: 'e'
        }
      });
      expect(op.entry.payload).toEqual({ id: 'r_sec' });
    });
  });

  describe('2. High-volume batch write, read, delete, and replace (10,000 records)', () => {
    it('writes and retrieves 10,000 records cleanly with mutation isolation', async () => {
      await IDBStore.initIdbStore({ skipMigration: true });

      const TOTAL = 10000;
      const batch = new Array(TOTAL);
      for (let i = 0; i < TOTAL; i++) {
        batch[i] = {
          id: 'item_' + String(i).padStart(5, '0'),
          sku: 'SKU-' + i,
          name: 'صنف رقم ' + i,
          qty: (i % 50) + 1,
          price: 10 + (i % 100),
          _UpdatedAt: '2026-12-29T10:00:00.000Z'
        };
      }

      const writeRes = await IDBStore.putEntitiesBatch('inventory', batch);
      expect(writeRes.ok).toBe(true);
      expect(writeRes.count).toBe(TOTAL);

      const loaded = await IDBStore.getCollection('inventory');
      expect(loaded).toHaveLength(TOTAL);
      expect(loaded[0].id).toBe('item_00000');
      expect(loaded[4999].sku).toBe('SKU-4999');
      expect(loaded[TOTAL - 1].id).toBe('item_09999');

      // Mutating returned object must NOT mutate internal store
      loaded[0].name = 'MUTATED';
      const reloaded = await IDBStore.getCollection('inventory');
      expect(reloaded[0].name).toBe('صنف رقم 0');

      // Delete batch
      const delRes = await IDBStore.deleteEntitiesBatch('inventory', ['item_00000', 'item_00001']);
      expect(delRes.ok).toBe(true);
      expect(delRes.deletedCount).toBe(2);
      const afterDel = await IDBStore.getCollection('inventory');
      expect(afterDel).toHaveLength(TOTAL - 2);

      // Atomic replaceCollection
      const repRes = await IDBStore.replaceCollection('inventory', [{ id: 'fresh_1', name: 'New Only' }]);
      expect(repRes.ok).toBe(true);
      expect(repRes.count).toBe(1);
      const afterReplace = await IDBStore.getCollection('inventory');
      expect(afterReplace).toEqual([{ id: 'fresh_1', name: 'New Only' }]);
    });
  });

  describe('3. Outbox causal ordering, deduplication, status updates, and removal', () => {
    it('maintains monotonic causalSeq, deduplicates clientRef, strips secrets, filters pending, updates, and removes ops', async () => {
      await IDBStore.initIdbStore({ skipMigration: true });

      const op1 = await IDBStore.enqueueOutboxOp({
        clientRef: 'c-1',
        collection: 'customers',
        entityId: 'cust_1',
        action: 'saveCustomer',
        payload: { name: 'عميل 1', sessionToken: 'tok_leak', Password: 'secret', password: 'secret2' }
      });
      expect(op1.ok).toBe(true);
      expect(op1.deduplicated).toBe(false);
      expect(op1.entry.causalSeq).toBe(1);
      expect(op1.entry.payload.sessionToken).toBeUndefined();
      expect(op1.entry.payload.Password).toBeUndefined();
      expect(op1.entry.payload.password).toBeUndefined();

      // Duplicate clientRef should deduplicate
      const dup1 = await IDBStore.enqueueOutboxOp({
        clientRef: 'c-1',
        collection: 'customers',
        entityId: 'cust_1',
        action: 'saveCustomer',
        payload: { name: 'عميل مكرر' }
      });
      expect(dup1.ok).toBe(true);
      expect(dup1.deduplicated).toBe(true);
      expect(dup1.entry.id).toBe(op1.entry.id);

      const op2 = await IDBStore.enqueueOutboxOp({
        clientRef: 'c-2',
        collection: 'receipts',
        entityId: 'r_10',
        action: 'saveReceipt',
        dependsOn: ['c-1'],
        payload: { id: 'r_10', cost: 500 }
      });
      const op3 = await IDBStore.enqueueOutboxOp({
        clientRef: 'c-3',
        collection: 'payments',
        entityId: 'p_10',
        action: 'savePayment',
        dependsOn: ['c-2'],
        payload: { id: 'p_10', amount: 500 }
      });

      expect(op2.entry.causalSeq).toBe(2);
      expect(op3.entry.causalSeq).toBe(3);

      // Update op2 to failed_terminal and op3 retryCount
      const upd = await IDBStore.updateOutboxBatch([
        { id: op2.entry.id, status: 'failed_terminal', lastError: 'HTTP 400 Bad Request', retryCount: 10 },
        { clientRef: 'c-3', retryCount: 1, nextRetryAt: Date.now() + 2000 }
      ]);
      expect(upd.ok).toBe(true);
      expect(upd.updatedCount).toBe(2);

      // getPendingOutbox excludes failed_terminal and orders by causalSeq
      const pending = await IDBStore.getPendingOutbox();
      expect(pending.map((x) => x.clientRef)).toEqual(['c-1', 'c-3']);

      // Limit works properly
      const pendingLimited = await IDBStore.getPendingOutbox(1);
      expect(pendingLimited).toHaveLength(1);
      expect(pendingLimited[0].clientRef).toBe('c-1');

      // getAllOutbox includes failed_terminal in causalSeq order
      const all = await IDBStore.getAllOutbox();
      expect(all.map((x) => x.clientRef)).toEqual(['c-1', 'c-2', 'c-3']);

      // Remove by mixed id and clientRef
      const rem = await IDBStore.removeOutboxOps([op1.entry.id, 'c-3']);
      expect(rem.ok).toBe(true);
      expect(rem.removedCount).toBe(2);

      const remaining = await IDBStore.getAllOutbox();
      expect(remaining).toHaveLength(1);
      expect(remaining[0].clientRef).toBe('c-2');

      // Clear outbox
      await IDBStore.clearOutbox();
      expect(await IDBStore.getAllOutbox()).toHaveLength(0);
    });
  });

  describe('4. Tombstones persistence & lookup', () => {
    it('records tombstones across collections and resolves isTombstoned accurately', async () => {
      await IDBStore.initIdbStore({ skipMigration: true });

      const recRes = await IDBStore.recordTombstones([
        { collection: 'receipts', entityId: 'r_404', deletedAt: '2026-12-29T12:00:00.000Z', rev: 14 },
        { collection: 'receipts', entityId: 'r_405', deletedAt: '2026-12-29T12:01:00.000Z', rev: 15 },
        { collection: 'sales', entityId: 's_99', deletedAt: '2026-12-29T12:02:00.000Z', rev: 16 }
      ]);
      expect(recRes.ok).toBe(true);
      expect(recRes.count).toBe(3);

      expect(await IDBStore.isTombstoned('receipts', 'r_404')).toBe(true);
      expect(await IDBStore.isTombstoned('receipts', 'r_999')).toBe(false);
      expect(await IDBStore.isTombstoned('sales', 'r_404')).toBe(false);
      expect(await IDBStore.isTombstoned('sales', 's_99')).toBe(true);

      const receiptTombs = await IDBStore.getTombstones('receipts');
      expect(receiptTombs).toHaveLength(2);
      expect(receiptTombs.map((t) => t.entityId).sort()).toEqual(['r_404', 'r_405']);

      const allTombs = await IDBStore.getTombstones();
      expect(allTombs).toHaveLength(3);
    });
  });

  describe('5. Conflicts CRUD & resolution lifecycle', () => {
    it('saves, filters by status, and resolves conflicts cleanly', async () => {
      await IDBStore.initIdbStore({ skipMigration: true });

      const c1 = await IDBStore.saveConflict({
        id: 'conf_1',
        collection: 'receipts',
        entityId: 'r_10',
        localRecord: { id: 'r_10', cost: 600 },
        serverRecord: { id: 'r_10', cost: 650 },
        fields: ['cost'],
        status: 'open'
      });
      const c2 = await IDBStore.saveConflict({
        id: 'conf_2',
        collection: 'inventory',
        entityId: 'inv_3',
        localRecord: { id: 'inv_3', qty: 4 },
        serverRecord: { id: 'inv_3', qty: 2 },
        fields: ['qty'],
        status: 'open'
      });
      expect(c1.ok).toBe(true);
      expect(c2.ok).toBe(true);

      const openBefore = await IDBStore.listConflicts('open');
      expect(openBefore).toHaveLength(2);
      const unresolvedBefore = await IDBStore.listConflicts('unresolved');
      expect(unresolvedBefore).toHaveLength(2);

      const resolved = await IDBStore.resolveConflict('conf_1', { strategy: 'keep_server', resolvedBy: 'admin' });
      expect(resolved.ok).toBe(true);
      expect(resolved.conflict.status).toBe('resolved');
      expect(resolved.conflict.resolution.strategy).toBe('keep_server');
      expect(resolved.conflict.resolvedAt).toBeTruthy();

      const openAfter = await IDBStore.listConflicts('open');
      expect(openAfter).toHaveLength(1);
      expect(openAfter[0].id).toBe('conf_2');
      const unresolvedAfter = await IDBStore.listConflicts('unresolved');
      expect(unresolvedAfter).toHaveLength(1);
      expect(unresolvedAfter[0].id).toBe('conf_2');

      const resolvedList = await IDBStore.listConflicts('resolved');
      expect(resolvedList).toHaveLength(1);
      expect(resolvedList[0].id).toBe('conf_1');

      const allConflicts = await IDBStore.listConflicts();
      expect(allConflicts).toHaveLength(2);

      const missing = await IDBStore.resolveConflict('conf_nonexistent', { strategy: 'keep_local' });
      expect(missing.ok).toBe(false);
      expect(missing.conflict).toBeNull();
    });
  });

  describe('6. Provisional -> Canonical doc_aliases mapping & lookup', () => {
    it('stores, resolves, and lists provisional document number aliases', async () => {
      await IDBStore.initIdbStore({ skipMigration: true });

      const a1 = await IDBStore.saveDocAlias('MT-2026-PROV-ab12-0001', 'MT-2026-0150', 'Receipt', 'r_150');
      const a2 = await IDBStore.saveDocAlias('INV-2026-PROV-ab12-0002', 'INV-2026-0042', 'Invoice', 'inv_42');
      expect(a1.ok).toBe(true);
      expect(a2.ok).toBe(true);

      const found = await IDBStore.resolveDocAlias('MT-2026-PROV-ab12-0001');
      expect(found).toBeTruthy();
      expect(found.canonicalNumber).toBe('MT-2026-0150');
      expect(found.docType).toBe('Receipt');
      expect(found.entityId).toBe('r_150');

      const missing = await IDBStore.resolveDocAlias('MT-2026-PROV-unknown');
      expect(missing).toBeNull();

      const all = await IDBStore.getAllDocAliases();
      expect(all).toHaveLength(2);
    });
  });

  describe('7. Meta store & getStorageHealth telemetry', () => {
    it('persists meta values including falsy primitives and computes storage health with and without navigator.storage.estimate', async () => {
      await IDBStore.initIdbStore({ skipMigration: true });

      expect(await IDBStore.getMeta('missing_key', 'default_val')).toBe('default_val');
      await IDBStore.setMeta('last_rev', 0);
      await IDBStore.setMeta('sync_enabled', false);
      await IDBStore.setMeta('empty_str', '');
      expect(await IDBStore.getMeta('last_rev', 99)).toBe(0);
      expect(await IDBStore.getMeta('sync_enabled', true)).toBe(false);
      expect(await IDBStore.getMeta('empty_str', 'fallback')).toBe('');

      await IDBStore.putEntitiesBatch('receipts', [{ id: 'r_1' }]);
      await IDBStore.putEntitiesBatch('sales', [{ id: 's_1' }]);
      await IDBStore.enqueueOutboxOp({ clientRef: 'h-1', action: 'saveSale', payload: { id: 's_1' } });
      await IDBStore.saveConflict({ id: 'hc_1', status: 'open' });
      await IDBStore.saveConflict({ id: 'hc_2', status: 'resolved' });

      // Mock navigator.storage.estimate()
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          storage: {
            estimate: async () => ({ usage: 1024 * 1024, quota: 100 * 1024 * 1024 })
          }
        },
        configurable: true,
        writable: true
      });

      const healthWithNav = await IDBStore.getStorageHealth();
      expect(healthWithNav.backend).toBe('memory');
      expect(healthWithNav.usageBytes).toBe(1024 * 1024);
      expect(healthWithNav.quotaBytes).toBe(100 * 1024 * 1024);
      expect(healthWithNav.percentUsed).toBe(1);
      expect(healthWithNav.outboxCount).toBe(1);
      expect(healthWithNav.conflictsCount).toBe(1); // unresolved only
      expect(healthWithNav.collectionsCount).toBe(2);

      // Graceful fallback when navigator.storage.estimate throws
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          storage: {
            estimate: async () => {
              throw new Error('SecurityError');
            }
          }
        },
        configurable: true,
        writable: true
      });

      const healthFallback = await IDBStore.getStorageHealth();
      expect(healthFallback.backend).toBe('memory');
      expect(healthFallback.usageBytes).toBeGreaterThan(0);
      expect(healthFallback.quotaBytes).toBeGreaterThan(0);
      expect(healthFallback.percentUsed).toBeGreaterThanOrEqual(0);
    });
  });

  describe('8. Graceful IndexedDB fallback & full IndexedDB backend verification', () => {
    it('falls back cleanly to memory when indexedDB is unavailable, throws synchronously, or fires onerror', async () => {
      // Case A: indexedDB undefined
      delete globalThis.indexedDB;
      const resA = await IDBStore.initIdbStore({ skipMigration: true });
      expect(resA.ok).toBe(true);
      expect(resA.backend).toBe('memory');

      // Case B: indexedDB.open throws synchronously (e.g. SecurityError in private mode)
      IDBStore.resetMemoryFallback();
      globalThis.indexedDB = {
        open() {
          throw new Error('SecurityError: IndexedDB disabled');
        }
      };
      const resB = await IDBStore.initIdbStore({ skipMigration: true });
      expect(resB.ok).toBe(true);
      expect(resB.backend).toBe('memory');

      // Case C: indexedDB.open fires onerror asynchronously
      IDBStore.resetMemoryFallback();
      globalThis.indexedDB = {
        open() {
          const req = { error: new Error('InvalidStateError'), onerror: null, onsuccess: null };
          queueMicrotask(() => {
            if (typeof req.onerror === 'function') req.onerror({ target: req });
          });
          return req;
        }
      };
      const resC = await IDBStore.initIdbStore({ skipMigration: true });
      expect(resC.ok).toBe(true);
      expect(resC.backend).toBe('memory');
      await IDBStore.putEntitiesBatch('receipts', [{ id: 'fallback_1', cost: 200 }]);
      expect(await IDBStore.getCollection('receipts')).toEqual([{ id: 'fallback_1', cost: 200 }]);
    });

    it('creates all 6 IndexedDB object stores & indexes and executes full CRUD on the IndexedDB backend', async () => {
      const mockIdb = createMockIndexedDB();
      globalThis.indexedDB = mockIdb;
      globalThis.localStorage = createMockLocalStorage({
        microerp_cache_receipts: JSON.stringify({ _cacheTimestamp: 1, data: [{ id: 'idb_r1', cost: 300 }] }),
        microerp_sync_queue: JSON.stringify([{ id: 'q1', clientRef: 'qref_1', action: 'saveReceipt', data: { id: 'idb_r1', Password: 'leak' } }])
      });

      const initRes = await IDBStore.initIdbStore();
      expect(initRes.ok).toBe(true);
      expect(initRes.backend).toBe('indexeddb');
      expect(initRes.migrated).toBe(true);

      // Verify exact DB schema (6 stores + required indexes)
      const dbMeta = mockIdb._databases.get('microerp_sync_v3');
      expect(dbMeta).toBeTruthy();
      expect(dbMeta.version).toBe(1);
      expect(Array.from(dbMeta.stores.keys()).sort()).toEqual([
        'conflicts',
        'doc_aliases',
        'entities',
        'meta',
        'outbox',
        'tombstones'
      ]);
      expect(dbMeta.stores.get('entities').indexes.has('by_collection')).toBe(true);
      expect(dbMeta.stores.get('entities').indexes.has('by_updated')).toBe(true);
      expect(dbMeta.stores.get('outbox').indexes.has('by_causalSeq')).toBe(true);
      expect(dbMeta.stores.get('outbox').indexes.has('by_status')).toBe(true);
      expect(dbMeta.stores.get('outbox').indexes.get('by_clientRef').unique).toBe(true);
      expect(dbMeta.stores.get('tombstones').indexes.has('by_collection')).toBe(true);
      expect(dbMeta.stores.get('tombstones').indexes.has('by_deletedAt')).toBe(true);
      expect(dbMeta.stores.get('conflicts').indexes.has('by_status')).toBe(true);
      expect(dbMeta.stores.get('doc_aliases').indexes.has('by_canonical')).toBe(true);

      // Verify migrated data & CRUD over IndexedDB backend
      const receipts = await IDBStore.getCollection('receipts');
      expect(receipts).toEqual([{ id: 'idb_r1', cost: 300 }]);

      await IDBStore.replaceCollection('receipts', [{ id: 'idb_r2', cost: 900 }]);
      expect(await IDBStore.getCollection('receipts')).toEqual([{ id: 'idb_r2', cost: 900 }]);

      const dup = await IDBStore.enqueueOutboxOp({ clientRef: 'qref_1', action: 'saveReceipt', payload: { id: 'idb_r1' } });
      expect(dup.deduplicated).toBe(true);

      const newOp = await IDBStore.enqueueOutboxOp({ clientRef: 'qref_2', action: 'saveSale', payload: { id: 's_1', sessionToken: 'tok' } });
      expect(newOp.deduplicated).toBe(false);
      expect(newOp.entry.causalSeq).toBe(2);
      expect(newOp.entry.payload.sessionToken).toBeUndefined();

      await IDBStore.updateOutboxBatch([{ clientRef: 'qref_2', status: 'failed_terminal', lastError: '403' }]);
      expect((await IDBStore.getPendingOutbox()).map((x) => x.clientRef)).toEqual(['qref_1']);
      await IDBStore.removeOutboxOps(['qref_1', 'qref_2']);
      expect(await IDBStore.getAllOutbox()).toHaveLength(0);

      await IDBStore.recordTombstones([{ collection: 'receipts', entityId: 'idb_r1', rev: 7 }]);
      expect(await IDBStore.isTombstoned('receipts', 'idb_r1')).toBe(true);

      await IDBStore.saveConflict({ id: 'ic_1', collection: 'receipts', entityId: 'idb_r2', status: 'open' });
      expect(await IDBStore.listConflicts('unresolved')).toHaveLength(1);
      expect(await IDBStore.listConflicts('open')).toHaveLength(1);
      const resolved = await IDBStore.resolveConflict('ic_1', { strategy: 'merge' });
      expect(resolved.ok).toBe(true);
      expect(resolved.conflict.status).toBe('resolved');
      expect(await IDBStore.listConflicts('unresolved')).toHaveLength(0);

      await IDBStore.saveDocAlias('MT-2026-PROV-9999-0001', 'MT-2026-0300', 'Receipt', 'idb_r2');
      const alias = await IDBStore.resolveDocAlias('MT-2026-PROV-9999-0001');
      expect(alias.canonicalNumber).toBe('MT-2026-0300');

      const health = await IDBStore.getStorageHealth();
      expect(health.backend).toBe('indexeddb');
      expect(health.collectionsCount).toBe(1);
      expect(health.conflictsCount).toBe(0);
    });
  });
});
