/* global module, exports */
/**
 * microERP Local-First Sync Engine v3 — Client Orchestrator
 * (app-modular/js/core/02b-sync-engine.js)
 *
 * Pure vanilla JavaScript UMD module (Browser global `window.SyncEngineV3` + CommonJS `module.exports`).
 * Responsibilities:
 *  - Causal Outbox DAG ordering & single-request batch push (up to 50 ops via `syncBatch`)
 *  - Adaptive Delta Polling (12-15s active, 45-60s idle, paused when hidden, instant wake on online/visible)
 *  - Multi-Tab Leader Election (`navigator.locks` + `localStorage` heartbeat fallback + `BroadcastChannel`)
 *  - Chunked Initial Bootstrap (`bootstrapChunk`) with graceful fallback to legacy GAS v2
 *  - Provisional-to-Canonical document number remapping (`PROV-` -> `MT-YYYY-XXXX`)
 *  - Shared Cashier Resilience (`actorUser` & `actorRole` attribution + delegated/admin flush)
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof exports === 'object' && typeof module !== 'undefined') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.SyncEngineV3 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  const MAX_BATCH_OPS = 50;
  const ACTIVE_POLL_INTERVAL_MS = 12000;
  const IDLE_POLL_INTERVAL_MS = 45000;
  const IDLE_THRESHOLD_MS = 60000;
  const LEADER_LOCK_NAME = 'microerp_sync_v3_leader';
  const LEADER_LEASE_KEY = 'microerp_sync_v3_leader_lease';
  const LEADER_LEASE_TTL_MS = 25000;
  const LEADER_HEARTBEAT_MS = 10000;
  const BROADCAST_CHANNEL_NAME = 'microerp_sync_v3';

  // Map every ERP stateKey to its legacy cacheKey
  const COLLECTION_CACHE_KEYS = {
    receipts: 'receipts',
    customers: 'customers',
    technicians: 'technicians',
    settings: 'settings',
    payments: 'payments',
    inventory: 'inventory',
    sales: 'sales',
    returns: 'returns',
    quotations: 'quotations',
    services: 'services',
    purchases: 'purchases',
    purchaseReturns: 'purchase_returns',
    suppliers: 'suppliers',
    serials: 'serials',
    bundleItems: 'bundle_items',
    stocktakeSessions: 'stocktake_sessions',
    stocktakeLines: 'stocktake_lines',
    warehouseTransfers: 'warehouse_transfers',
    supplierPayments: 'supplierPayments',
    expenses: 'expenses',
    accounts: 'accounts',
    journalEntries: 'journal',
    invoices: 'invoices',
    users: 'users',
    cctvSites: 'cctv_sites',
    cctvProjects: 'cctv_projects',
    cctvDevices: 'cctv_devices',
    cctvVisits: 'cctv_visits',
    cctvContracts: 'cctv_contracts',
    cctvMilestones: 'cctv_milestones',
    employeeAdvances: 'employee_advances',
    employeeAdvanceRepayments: 'employee_advance_repayments',
    payrollRuns: 'payroll_runs',
    shifts: 'shifts',
    authRequests: 'auth_requests'
  };

  // Action -> target collection mapping
  const ACTION_COLLECTION_MAP = {
    saveSetting: 'settings',
    saveAccount: 'accounts',
    deleteAccount: 'accounts',
    saveTechnician: 'technicians',
    saveService: 'services',
    saveSupplier: 'suppliers',
    deleteSupplier: 'suppliers',
    saveCustomer: 'customers',
    deleteCustomer: 'customers',
    saveInventoryItem: 'inventory',
    saveItem: 'inventory',
    deleteInventoryItem: 'inventory',
    adjustInventoryQty: 'inventory',
    transferWarehouseStock: 'warehouseTransfers',
    commitStocktakeSession: 'stocktakeSessions',
    saveSerial: 'serials',
    markSerialSold: 'serials',
    saveBundleItem: 'bundleItems',
    saveReceipt: 'receipts',
    deleteReceipt: 'receipts',
    saveQuotation: 'quotations',
    saveInvoice: 'invoices',
    deleteInvoice: 'invoices',
    saveSale: 'sales',
    settleSaleDebt: 'sales',
    saveReturn: 'returns',
    savePurchase: 'purchases',
    settlePurchaseDebt: 'supplierPayments',
    savePurchaseReturn: 'purchaseReturns',
    savePayment: 'payments',
    deletePayment: 'payments',
    saveExpense: 'expenses',
    deleteExpense: 'expenses',
    saveJournalEntry: 'journalEntries',
    deleteJournalEntry: 'journalEntries',
    saveSite: 'cctvSites',
    saveProject: 'cctvProjects',
    saveProjectDevice: 'cctvDevices',
    saveServiceVisit: 'cctvVisits',
    saveMaintenanceContract: 'cctvContracts',
    saveProjectMilestone: 'cctvMilestones',
    saveEmployeeAdvance: 'employeeAdvances',
    saveEmployeeAdvanceRepayment: 'employeeAdvanceRepayments',
    savePayrollRun: 'payrollRuns',
    saveShift: 'shifts',
    saveAuthRequest: 'authRequests',
    resolveAuthRequest: 'authRequests'
  };

  // Causal DAG priority tiers (lower executes first when no explicit dependsOn overrides)
  // Guarantees: saveCustomer -> saveReceipt -> savePayment, saveInventoryItem -> saveSale -> saveJournalEntry
  const CAUSAL_ACTION_PRIORITY = {
    // Tier 1: Master entities & settings
    saveSetting: 10,
    saveAccount: 11,
    saveTechnician: 12,
    saveService: 13,
    saveSupplier: 14,
    saveCustomer: 15,
    saveInventoryItem: 16,
    saveItem: 16,
    saveSite: 17,
    saveShift: 18,
    saveAuthRequest: 19,
    // Tier 2: Primary transactional documents
    saveReceipt: 20,
    saveQuotation: 21,
    saveInvoice: 22,
    saveSale: 23,
    savePurchase: 24,
    saveProject: 25,
    saveProjectDevice: 26,
    saveMaintenanceContract: 27,
    saveProjectMilestone: 28,
    saveEmployeeAdvance: 29,
    saveSerial: 30,
    saveBundleItem: 31,
    adjustInventoryQty: 32,
    transferWarehouseStock: 33,
    commitStocktakeSession: 34,
    // Tier 3: Payments, settlements, returns, expenses, visits
    savePayment: 40,
    settleSaleDebt: 41,
    settlePurchaseDebt: 42,
    saveReturn: 43,
    savePurchaseReturn: 44,
    saveExpense: 45,
    saveServiceVisit: 46,
    saveEmployeeAdvanceRepayment: 47,
    savePayrollRun: 48,
    markSerialSold: 49,
    resolveAuthRequest: 50,
    // Tier 4: Double-entry accounting journal entries
    saveJournalEntry: 60,
    // Tier 5: Deletes / Voids
    deletePayment: 70,
    deleteExpense: 71,
    deleteJournalEntry: 72,
    deleteInvoice: 73,
    deleteReceipt: 74,
    deleteInventoryItem: 75,
    deleteCustomer: 76,
    deleteSupplier: 77,
    deleteAccount: 78
  };

  const PROVISIONAL_PATTERN = /-PROV-[A-Z0-9]{4}-\d{4,}$/i;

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

  const SECRET_SETTING_KEY_PATTERN = /gemini|apikey|secret|token/i;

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

  function isNonQueueableAction(action, payload) {
    const act = String(action || '').trim();
    if (NON_QUEUEABLE_ACTIONS.has(act)) return true;
    if (act === 'saveSetting') {
      const inner = extractInnerData(payload);
      const settingKey = String((payload && (payload.key || payload.Key)) || (inner && (inner.key || inner.Key)) || '').trim();
      if (settingKey && SECRET_SETTING_KEY_PATTERN.test(settingKey)) return true;
    }
    return false;
  }

  function deepScrubSecrets(value, depth) {
    const level = depth || 0;
    if (level > 12 || value === null || value === undefined || typeof value !== 'object') {
      return value;
    }
    if (Array.isArray(value)) {
      return value.map((item) => deepScrubSecrets(item, level + 1));
    }
    const out = {};
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (FORBIDDEN_OUTBOX_SECRET_KEYS.has(k)) continue;
      out[k] = deepScrubSecrets(value[k], level + 1);
    }
    return out;
  }

  function generateTabId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return 'tab_' + crypto.randomUUID().slice(0, 12);
    }
    return 'tab_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function generateClientRef() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'ref_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  }

  function inferCollectionForAction(action) {
    return ACTION_COLLECTION_MAP[String(action || '')] || 'general';
  }

  function inferOpType(action) {
    const act = String(action || '');
    if (act.startsWith('delete')) return 'delete';
    if (act === 'adjustInventoryQty' || act === 'transferWarehouseStock' || act === 'settleSaleDebt' || act === 'settlePurchaseDebt' || act === 'commitStocktakeSession' || act === 'resolveAuthRequest') {
      return 'rpc';
    }
    return 'upsert';
  }

  function extractInnerData(payload) {
    if (!payload || typeof payload !== 'object') return {};
    if (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
      return payload.data;
    }
    return payload;
  }

  function extractEntityIdFromPayload(action, payload) {
    const inner = extractInnerData(payload);
    const col = inferCollectionForAction(action);
    const conflictsMod = getConflictsModule();
    if (conflictsMod && typeof conflictsMod.getRecordId === 'function') {
      const id = conflictsMod.getRecordId(inner, col);
      if (id) return id;
    }
    const candidates = ['ID', 'id', 'receiptId', 'invoiceId', 'Code', 'code', 'Name', 'name', 'Key', 'key', 'ReceiptNumber', 'receiptNumber', 'InvoiceNumber', 'invoiceNumber'];
    for (let i = 0; i < candidates.length; i++) {
      const f = candidates[i];
      if (inner[f] !== undefined && inner[f] !== null && String(inner[f]).trim() !== '') {
        return String(inner[f]).trim();
      }
      if (payload && payload[f] !== undefined && payload[f] !== null && String(payload[f]).trim() !== '') {
        return String(payload[f]).trim();
      }
    }
    return '';
  }

  function detectProvisionalNumber(payload) {
    const inner = extractInnerData(payload);
    const fields = ['provisionalNumber', 'ProvisionalNumber', 'receiptNumber', 'ReceiptNumber', 'invoiceNumber', 'InvoiceNumber', 'QuotationNumber', 'quotationNumber', 'Number', 'number', 'ID', 'id'];
    for (let i = 0; i < fields.length; i++) {
      const val = inner[fields[i]] || (payload && payload[fields[i]]);
      if (val && PROVISIONAL_PATTERN.test(String(val).trim())) {
        return String(val).trim();
      }
    }
    return '';
  }

  function inferDocTypeFromNumber(docNum) {
    const s = String(docNum || '').trim().toUpperCase();
    if (s.startsWith('MT-')) return 'Receipt';
    if (s.startsWith('INV-')) return 'Invoice';
    if (s.startsWith('CN-')) return 'CreditNote';
    if (s.startsWith('QUO-')) return 'Quotation';
    if (s.startsWith('SAL-')) return 'Sale';
    return 'Document';
  }

  function sanitizeOutboxPayload(payload) {
    if (!payload || typeof payload !== 'object') return {};
    return deepScrubSecrets(payload, 0);
  }

  /**
   * Orders outbox operations respecting BOTH explicit `dependsOn` DAG edges and
   * domain causal priority (`saveCustomer` -> `saveReceipt` -> `savePayment`,
   * `saveInventoryItem` -> `saveSale` -> `saveJournalEntry`), breaking ties by `causalSeq`.
   */
  function sortOutboxCausally(ops) {
    if (!Array.isArray(ops) || ops.length <= 1) return Array.isArray(ops) ? ops.slice() : [];

    const nodes = ops.map((op, idx) => ({
      op,
      idx,
      key: String(op.clientRef || op.id || ('op_' + idx)),
      priority: CAUSAL_ACTION_PRIORITY[op.action] != null ? CAUSAL_ACTION_PRIORITY[op.action] : 55,
      causalSeq: Number(op.causalSeq || (idx + 1))
    }));

    const keyToNode = new Map();
    nodes.forEach((n) => {
      keyToNode.set(n.key, n);
      if (n.op.id) keyToNode.set(String(n.op.id), n);
      if (n.op.clientRef) keyToNode.set(String(n.op.clientRef), n);
    });

    const inDegree = new Map();
    const dependents = new Map();
    nodes.forEach((n) => {
      inDegree.set(n.key, 0);
      dependents.set(n.key, []);
    });

    // Build explicit DAG edges from dependsOn
    nodes.forEach((n) => {
      const deps = Array.isArray(n.op.dependsOn)
        ? n.op.dependsOn
        : (n.op.dependsOn ? [n.op.dependsOn] : []);
      const seenDeps = new Set();
      deps.forEach((depId) => {
        const target = keyToNode.get(String(depId || ''));
        if (target && target.key !== n.key && !seenDeps.has(target.key)) {
          seenDeps.add(target.key);
          dependents.get(target.key).push(n);
          inDegree.set(n.key, (inDegree.get(n.key) || 0) + 1);
        }
      });
    });

    const compareNodes = (a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.causalSeq !== b.causalSeq) return a.causalSeq - b.causalSeq;
      return a.idx - b.idx;
    };

    const ready = nodes.filter((n) => (inDegree.get(n.key) || 0) === 0);
    ready.sort(compareNodes);

    const ordered = [];
    const visited = new Set();

    while (ready.length > 0) {
      const cur = ready.shift();
      if (visited.has(cur.key)) continue;
      visited.add(cur.key);
      ordered.push(cur.op);

      const children = dependents.get(cur.key) || [];
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        const nextDeg = (inDegree.get(child.key) || 1) - 1;
        inDegree.set(child.key, nextDeg);
        if (nextDeg <= 0 && !visited.has(child.key)) {
          ready.push(child);
        }
      }
      ready.sort(compareNodes);
    }

    // Cycle safety: append any unvisited nodes sorted by priority/causalSeq
    if (ordered.length < nodes.length) {
      const leftovers = nodes.filter((n) => !visited.has(n.key)).sort(compareNodes);
      leftovers.forEach((n) => ordered.push(n.op));
    }

    return ordered;
  }

  /**
   * Built-in in-memory fallback store matching the `IDBStore` async contract
   * so SyncEngineV3 works cleanly even when `02a-idb-store.js` isn't loaded.
   */
  function createFallbackMemoryStore() {
    const collections = new Map();
    const outbox = new Map();
    const tombstones = new Map();
    const conflicts = new Map();
    const meta = new Map();
    const aliases = new Map();
    let seqCounter = 0;

    return {
      async initIdbStore() { return { ok: true, backend: 'memory-fallback', migrated: false }; },
      async putEntitiesBatch(col, records) {
        const cur = collections.get(col) || [];
        const conflictsMod = getConflictsModule();
        const byId = new Map();
        cur.forEach((r, idx) => {
          const id = conflictsMod ? conflictsMod.getRecordId(r, col) : (r && (r.ID || r.id || r.Name || r.Code));
          byId.set(String(id || ('idx_' + idx)).toLowerCase(), r);
        });
        (records || []).forEach((r, idx) => {
          const id = conflictsMod ? conflictsMod.getRecordId(r, col) : (r && (r.ID || r.id || r.Name || r.Code));
          byId.set(String(id || ('new_' + idx)).toLowerCase(), r);
        });
        collections.set(col, Array.from(byId.values()));
        return true;
      },
      async deleteEntitiesBatch(col, ids) {
        const idSet = new Set((ids || []).map((x) => String(x || '').trim().toLowerCase()));
        const cur = collections.get(col) || [];
        const conflictsMod = getConflictsModule();
        collections.set(col, cur.filter((r) => {
          const id = conflictsMod ? conflictsMod.getRecordId(r, col) : (r && (r.ID || r.id || r.Name || r.Code));
          return !idSet.has(String(id || '').trim().toLowerCase());
        }));
        return true;
      },
      async getCollection(col) { return (collections.get(col) || []).slice(); },
      async replaceCollection(col, records) { collections.set(col, Array.isArray(records) ? records.slice() : []); return true; },
      async enqueueOutboxOp(entry) {
        const existing = Array.from(outbox.values()).find((e) => e.clientRef && e.clientRef === entry.clientRef);
        if (existing) return existing;
        seqCounter++;
        const saved = Object.assign({ causalSeq: seqCounter }, entry);
        if (!saved.causalSeq) saved.causalSeq = seqCounter;
        outbox.set(saved.id, saved);
        return saved;
      },
      async getPendingOutbox(limit) {
        const list = Array.from(outbox.values())
          .filter((e) => e.status !== 'failed_terminal' && e.status !== 'conflicted')
          .sort((a, b) => Number(a.causalSeq || 0) - Number(b.causalSeq || 0));
        return typeof limit === 'number' ? list.slice(0, limit) : list;
      },
      async getAllOutbox() {
        return Array.from(outbox.values()).sort((a, b) => Number(a.causalSeq || 0) - Number(b.causalSeq || 0));
      },
      async updateOutboxBatch(entries) {
        (entries || []).forEach((e) => { if (e && e.id) outbox.set(e.id, e); });
        return true;
      },
      async removeOutboxOps(idsOrRefs) {
        const set = new Set((idsOrRefs || []).map(String));
        outbox.forEach((val, key) => {
          if (set.has(String(key)) || (val.clientRef && set.has(String(val.clientRef)))) {
            outbox.delete(key);
          }
        });
        return true;
      },
      async clearOutbox() { outbox.clear(); return true; },
      async recordTombstones(items) {
        (items || []).forEach((t) => {
          if (!t || !t.collection || !t.entityId) return;
          const pk = String(t.collection) + '::' + String(t.entityId).trim().toLowerCase();
          tombstones.set(pk, Object.assign({ _pk: pk }, t));
        });
        return true;
      },
      async getTombstones(col) {
        const list = [];
        tombstones.forEach((v) => {
          if (!col || v.collection === col) list.push(v);
        });
        return list;
      },
      async saveConflict(conflict) {
        if (conflict && conflict.id) conflicts.set(conflict.id, conflict);
        return conflict;
      },
      async listConflicts(statusFilter) {
        const all = Array.from(conflicts.values());
        if (!statusFilter || statusFilter === 'all') return all;
        if (statusFilter === 'unresolved' || statusFilter === 'open') {
          return all.filter((c) => !c.status || c.status === 'open' || c.status !== 'resolved');
        }
        return all.filter((c) => c.status === statusFilter);
      },
      async resolveConflict(conflictId, resolution) {
        const c = conflicts.get(conflictId);
        if (!c) return null;
        c.status = 'resolved';
        c.resolution = resolution || 'resolved';
        c.resolvedAt = new Date().toISOString();
        conflicts.set(conflictId, c);
        return c;
      },
      async getMeta(key, fallback) {
        return meta.has(key) ? meta.get(key) : fallback;
      },
      async setMeta(key, value) {
        meta.set(key, value);
        return true;
      },
      async saveDocAlias(provisionalNumber, canonicalNumber, docType, entityId) {
        const rec = { provisionalNumber, canonicalNumber, docType: docType || '', entityId: entityId || '', mappedAt: new Date().toISOString() };
        aliases.set(provisionalNumber, rec);
        return rec;
      },
      async resolveDocAlias(provisionalNumber) {
        return aliases.get(provisionalNumber) || null;
      },
      async getAllDocAliases() {
        return Array.from(aliases.values());
      },
      async getStorageHealth() {
        return {
          backend: 'memory-fallback',
          usageBytes: 0,
          quotaBytes: 0,
          percentUsed: 0,
          outboxCount: outbox.size,
          conflictsCount: Array.from(conflicts.values()).filter((c) => c.status === 'open').length,
          collectionsCount: collections.size
        };
      }
    };
  }

  /**
   * Built-in fallback remapper for provisional document numbers across in-memory `state.*`
   * when `remapProvisionalReferencesInState` from `03-utils-and-mappings.js` is not loaded.
   */
  function remapAliasesFallback(appState, aliases) {
    if (!appState || !Array.isArray(aliases) || aliases.length === 0) return 0;
    const aliasMap = new Map();
    aliases.forEach((a) => {
      if (a && a.provisionalNumber && a.canonicalNumber && a.provisionalNumber !== a.canonicalNumber) {
        aliasMap.set(String(a.provisionalNumber).trim(), String(a.canonicalNumber).trim());
      }
    });
    if (aliasMap.size === 0) return 0;

    let replaced = 0;
    const replaceStr = (val) => {
      if (typeof val !== 'string') return val;
      const trimmed = val.trim();
      if (aliasMap.has(trimmed)) {
        replaced++;
        return aliasMap.get(trimmed);
      }
      let out = val;
      aliasMap.forEach((canon, prov) => {
        if (out.indexOf(prov) !== -1) {
          out = out.split(prov).join(canon);
          replaced++;
        }
      });
      return out;
    };

    const collectionFields = {
      receipts: ['receiptNumber', 'ReceiptNumber', 'previousReceiptNumber', 'nextReceiptNumber'],
      invoices: ['invoiceNumber', 'InvoiceNumber', 'number', 'Number', 'receiptNumber', 'ReceiptNumber', 'referenceNumber'],
      payments: ['receiptNumber', 'ReceiptNumber', 'ReferenceID', 'referenceId', 'Notes', 'notes'],
      journalEntries: ['ReferenceID', 'referenceId', 'Description', 'description'],
      sales: ['InvoiceNumber', 'invoiceNumber', 'ReceiptNumber', 'receiptNumber'],
      quotations: ['QuotationNumber', 'quotationNumber', 'ID', 'id'],
      returns: ['InvoiceNumber', 'invoiceNumber', 'SaleID', 'saleId']
    };

    Object.keys(collectionFields).forEach((col) => {
      const arr = appState[col];
      if (!Array.isArray(arr)) return;
      const fields = collectionFields[col];
      for (let i = 0; i < arr.length; i++) {
        const rec = arr[i];
        if (!rec || typeof rec !== 'object') continue;
        for (let j = 0; j < fields.length; j++) {
          const f = fields[j];
          if (typeof rec[f] === 'string' && rec[f]) {
            rec[f] = replaceStr(rec[f]);
          }
        }
      }
    });

    if (typeof appState.selectedReceiptNum === 'string' && aliasMap.has(appState.selectedReceiptNum)) {
      appState.selectedReceiptNum = aliasMap.get(appState.selectedReceiptNum);
    }

    return replaced;
  }

  // Runtime engine singleton state
  const _tabId = generateTabId();
  let _initialized = false;
  let _store = null;
  let _transportOverride = null;
  let _conflictsOverride = null;
  let _stateOverride = null;
  let _config = {};
  let _subscribers = new Set();
  let _isSyncing = false;
  let _isBootstrapping = false;
  let _isLeader = true;
  let _leaderRelease = null;
  let _leaderLeaseTimer = null;
  let _broadcastChannel = null;
  let _pollTimer = null;
  let _pollingActive = false;
  let _lastActivityAt = Date.now();
  let _lastSyncAt = null;
  let _lastPingMs = null;
  let _serverRev = 0;
  let _pendingCount = 0;
  let _failedCount = 0;
  let _conflictCount = 0;
  let _forcedV2Fallback = false;
  let _baseSnapshots = new Map(); // collection::entityId -> pre-edit snapshot for 3-way merge
  let _domListenersBound = false;
  let _boundHandlers = {};

  function getConflictsModule() {
    if (_conflictsOverride) return _conflictsOverride;
    if (root && root.SyncConflicts) return root.SyncConflicts;
    return null;
  }

  function getStore() {
    if (_store) return _store;
    if (root && root.IDBStore) {
      _store = root.IDBStore;
      return _store;
    }
    _store = createFallbackMemoryStore();
    return _store;
  }

  function getAppState() {
    if (_stateOverride) return _stateOverride;
    if (root && root.state) return root.state;
    return null;
  }

  function getApiUrlSafe() {
    if (typeof _config.getApiUrl === 'function') return _config.getApiUrl();
    if (root && typeof root.getApiUrl === 'function') return root.getApiUrl();
    return '';
  }

  function getSessionTokenSafe() {
    if (typeof _config.getSessionToken === 'function') return _config.getSessionToken();
    if (root && typeof root.getSessionToken === 'function') return root.getSessionToken();
    const s = getAppState();
    return (s && s.sessionToken) || '';
  }

  function getDeviceIdSafe() {
    if (typeof _config.getDeviceId === 'function') return _config.getDeviceId();
    if (root && typeof root.getDeviceId === 'function') return root.getDeviceId();
    return 'dev_web';
  }

  function getUserSafe() {
    if (typeof _config.getUser === 'function') return _config.getUser();
    const s = getAppState();
    return (s && s.user) || null;
  }

  function getSyncMetaSafe() {
    if (typeof _config.getSyncMeta === 'function') return _config.getSyncMeta();
    if (root && typeof root.getSyncMeta === 'function') return root.getSyncMeta();
    const s = getAppState();
    return (s && s.syncMeta) || {};
  }

  function updateSyncMetaSafe(patch) {
    if (typeof _config.updateSyncMeta === 'function') return _config.updateSyncMeta(patch);
    if (root && typeof root.updateSyncMeta === 'function') return root.updateSyncMeta(patch);
    const s = getAppState();
    if (s) s.syncMeta = Object.assign({}, s.syncMeta || {}, patch || {});
    return (s && s.syncMeta) || patch || {};
  }

  function getServerCapsSafe() {
    if (typeof _config.getServerCapabilities === 'function') return _config.getServerCapabilities();
    if (root && typeof root.getServerCapabilities === 'function') return root.getServerCapabilities();
    const s = getAppState();
    return (s && s.serverCapabilities) || {};
  }

  function isOnlineSafe() {
    if (typeof _config.isOnline === 'function') return Boolean(_config.isOnline());
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') return navigator.onLine;
    return true;
  }

  function isDocumentHiddenSafe() {
    if (typeof _config.isDocumentHidden === 'function') return Boolean(_config.isDocumentHidden());
    if (typeof document !== 'undefined' && typeof document.hidden === 'boolean') return document.hidden;
    return false;
  }

  /**
   * Determines whether the connected backend supports Sync v3 Delta/Batch endpoints.
   * Supports both `protocolVersion >= 3` AND `protocolVersion === 2` with `capabilities.syncV3 === true`
   * (preserving v2 handshake backward compatibility).
   */
  function isSyncV3Supported(metaOverride, capsOverride) {
    if (_forcedV2Fallback) return false;
    const meta = metaOverride || getSyncMetaSafe();
    const caps = capsOverride || getServerCapsSafe();
    if (caps && (caps.syncV3 === true || caps.deltaSync === true || caps.batchPush === true)) {
      return true;
    }
    if (meta && Number(meta.syncProtocolVersion || 0) >= 3) {
      return true;
    }
    if (meta && Number(meta.protocolVersion || 0) >= 3) {
      return true;
    }
    // If explicitly probed and protocolVersion < 3 without syncV3 cap -> legacy v2
    if (meta && Number(meta.protocolVersion || 0) > 0 && Number(meta.protocolVersion || 0) < 3) {
      return false;
    }
    // If a v3 transport is explicitly injected (e.g. unit tests or fresh configured v3), allow attempting v3
    return Boolean(resolveTransport());
  }

  function resolveTransport() {
    if (_transportOverride) return _transportOverride;
    const url = getApiUrlSafe();
    if (root && root.SyncTransportRegistry && typeof root.SyncTransportRegistry.getSyncTransport === 'function') {
      try {
        const t = root.SyncTransportRegistry.getSyncTransport('gas-v3', {
          apiUrl: url,
          getApiUrl: getApiUrlSafe,
          getSessionToken: getSessionTokenSafe,
          getDeviceId: getDeviceIdSafe
        });
        if (t) return t;
      } catch (e) {
        console.warn('[SyncEngineV3] Failed to get gas-v3 transport:', e);
      }
    }
    if (root && root.GasV3Transport) {
      if (typeof root.GasV3Transport.create === 'function') {
        return root.GasV3Transport.create({
          apiUrl: url,
          getApiUrl: getApiUrlSafe,
          getSessionToken: getSessionTokenSafe,
          getDeviceId: getDeviceIdSafe
        });
      }
      if (typeof root.GasV3Transport.syncBatch === 'function') {
        return root.GasV3Transport;
      }
    }
    return null;
  }

  function emit(event) {
    const payload = Object.assign({ at: Date.now(), status: getStatus() }, event || {});
    _subscribers.forEach((fn) => {
      try {
        fn(payload);
      } catch (err) {
        console.warn('[SyncEngineV3] Subscriber error:', err);
      }
    });
    if (root && typeof root.updateSyncStatusPill === 'function') {
      try {
        root.updateSyncStatusPill();
      } catch (pillErr) {
        console.warn('[SyncEngineV3] updateSyncStatusPill error:', pillErr);
      }
    }
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return function () {};
    _subscribers.add(listener);
    return function unsubscribe() {
      _subscribers.delete(listener);
    };
  }

  async function refreshCounts() {
    const store = getStore();
    try {
      const allOutbox = await store.getAllOutbox();
      _pendingCount = allOutbox.filter((o) => o.status !== 'failed_terminal' && o.status !== 'conflicted').length;
      _failedCount = allOutbox.filter((o) => o.status === 'failed_terminal').length;
      const openConflicts = await store.listConflicts('open');
      _conflictCount = Array.isArray(openConflicts) ? openConflicts.length : 0;
    } catch (e) {
      console.warn('[SyncEngineV3] refreshCounts error:', e);
    }
  }

  function getEffectivePollIntervalMs() {
    if (!isOnlineSafe() || isDocumentHiddenSafe()) return null;
    const idleFor = Date.now() - _lastActivityAt;
    return idleFor >= IDLE_THRESHOLD_MS ? IDLE_POLL_INTERVAL_MS : ACTIVE_POLL_INTERVAL_MS;
  }

  function getStatus() {
    const online = isOnlineSafe();
    const v3 = isSyncV3Supported();
    const meta = getSyncMetaSafe();
    return {
      initialized: _initialized,
      mode: !online ? 'offline' : (v3 ? 'v3-delta' : 'v2-legacy'),
      online,
      syncing: _isSyncing || _isBootstrapping,
      bootstrapping: _isBootstrapping,
      isLeader: _isLeader,
      serverRev: _serverRev,
      lastSyncAt: _lastSyncAt || meta.lastSyncAt || null,
      lastPingMs: _lastPingMs || meta.lastPingMs || null,
      pendingCount: _pendingCount,
      failedCount: _failedCount,
      conflictCount: _conflictCount,
      pollIntervalMs: getEffectivePollIntervalMs(),
      tabId: _tabId,
      protocolVersion: Number(meta.syncProtocolVersion || meta.protocolVersion || (v3 ? 3 : 2))
    };
  }

  /* ---------------- Multi-Tab Leader Election & BroadcastChannel ---------------- */

  function broadcastToTabs(msg) {
    if (!_broadcastChannel) return;
    try {
      _broadcastChannel.postMessage(Object.assign({ senderTabId: _tabId, at: Date.now() }, msg));
    } catch (e) {
      console.warn('[SyncEngineV3] BroadcastChannel post failed:', e);
    }
  }

  function setupBroadcastChannel() {
    if (typeof BroadcastChannel === 'undefined') return;
    if (_broadcastChannel) return;
    try {
      _broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      _broadcastChannel.onmessage = (evt) => {
        const msg = evt && evt.data;
        if (!msg || msg.senderTabId === _tabId) return;
        handleBroadcastMessage(msg);
      };
    } catch (e) {
      console.warn('[SyncEngineV3] BroadcastChannel init failed:', e);
    }
  }

  async function handleBroadcastMessage(msg) {
    if (!msg || !msg.type) return;
    if (msg.type === 'delta_applied') {
      if (typeof msg.serverRev === 'number' && msg.serverRev > _serverRev) {
        _serverRev = msg.serverRev;
      }
      if (msg.deltas && typeof msg.deltas === 'object') {
        await applyDeltasToState(msg.deltas, { fromBroadcast: true });
      }
      if (Array.isArray(msg.aliases) && msg.aliases.length > 0) {
        applyProvisionalRemapsInMemory(msg.aliases);
      }
      await refreshCounts();
      emit({
        type: 'delta_applied',
        source: 'broadcast',
        serverRev: _serverRev,
        changedCollections: Array.isArray(msg.changedCollections) ? msg.changedCollections : []
      });
    } else if (msg.type === 'outbox_enqueued') {
      await refreshCounts();
      emit({ type: 'outbox_updated', source: 'broadcast' });
      if (_isLeader && isOnlineSafe() && !_isSyncing) {
        // Promptly push newly enqueued op from follower tab
        syncNow({ reason: 'follower_enqueued' });
      }
    } else if (msg.type === 'conflict_updated') {
      await refreshCounts();
      emit({ type: 'conflict_updated', source: 'broadcast' });
    }
  }

  function startLeaderElection() {
    // Primary: Web Locks API (`navigator.locks`)
    if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
      let resolvedImmediate = false;
      try {
        navigator.locks.request(LEADER_LOCK_NAME, { ifAvailable: true }, (lock) => {
          resolvedImmediate = true;
          if (lock) {
            _isLeader = true;
            emit({ type: 'leader_changed', isLeader: true });
            return new Promise((resolve) => {
              _leaderRelease = resolve;
            });
          }
          // Another tab is currently leader -> become follower and queue for failover
          _isLeader = false;
          emit({ type: 'leader_changed', isLeader: false });
          navigator.locks.request(LEADER_LOCK_NAME, () => {
            _isLeader = true;
            emit({ type: 'leader_changed', isLeader: true });
            if (_pollingActive) scheduleNextPoll();
            return new Promise((resolve) => {
              _leaderRelease = resolve;
            });
          }).catch((err) => {
            console.warn('[SyncEngineV3] Leader failover lock wait ended:', err);
          });
          return undefined;
        }).catch((err) => {
          if (!resolvedImmediate) {
            console.warn('[SyncEngineV3] navigator.locks failed, using lease fallback:', err);
            startLocalStorageLeaderLease();
          }
        });
        return;
      } catch (e) {
        console.warn('[SyncEngineV3] navigator.locks unavailable:', e);
      }
    }
    startLocalStorageLeaderLease();
  }

  function startLocalStorageLeaderLease() {
    if (typeof localStorage === 'undefined') {
      _isLeader = true;
      return;
    }
    const tryClaim = () => {
      try {
        const now = Date.now();
        const raw = localStorage.getItem(LEADER_LEASE_KEY);
        let current = null;
        if (raw) {
          try { current = JSON.parse(raw); } catch (pErr) { current = null; }
        }
        const expired = !current || !current.expiresAt || Number(current.expiresAt) < now;
        if (expired || current.tabId === _tabId) {
          localStorage.setItem(LEADER_LEASE_KEY, JSON.stringify({
            tabId: _tabId,
            expiresAt: now + LEADER_LEASE_TTL_MS
          }));
          if (!_isLeader) {
            _isLeader = true;
            emit({ type: 'leader_changed', isLeader: true });
          }
        } else if (_isLeader) {
          _isLeader = false;
          emit({ type: 'leader_changed', isLeader: false });
        }
      } catch (e) {
        _isLeader = true;
      }
    };
    tryClaim();
    if (_leaderLeaseTimer) clearInterval(_leaderLeaseTimer);
    _leaderLeaseTimer = setInterval(tryClaim, LEADER_HEARTBEAT_MS);
  }

  /* ---------------- State & Delta Application ---------------- */

  function getRowMapperForCollection(collection) {
    if (collection === 'receipts') {
      if (typeof _config.rowToReceipt === 'function') return _config.rowToReceipt;
      if (root && typeof root.rowToReceipt === 'function') return root.rowToReceipt;
    }
    return null;
  }

  function mirrorCollectionToLegacyCache(collection, data) {
    const cacheKey = COLLECTION_CACHE_KEYS[collection];
    if (!cacheKey) return;
    if (root && typeof root.setCache === 'function') {
      try {
        root.setCache(cacheKey, data, { _fromSyncEngine: true });
      } catch (e) {
        console.warn('[SyncEngineV3] mirror cache warning for ' + collection + ':', e);
      }
    }
  }

  function applySettingsDelta(appState, delta) {
    if (!appState) return false;
    const upserts = Array.isArray(delta.upserts) ? delta.upserts : [];
    if (upserts.length === 0) return false;
    const nextSettings = Object.assign({}, appState.settings || {});
    upserts.forEach((row) => {
      if (!row || typeof row !== 'object') return;
      if (row.Key || row.key) {
        const k = String(row.Key || row.key);
        if (k === 'gemini') return; // Never overwrite secret key from public sheet
        let v = row.Value !== undefined ? row.Value : row.value;
        if (typeof v === 'string' && (v.startsWith('{') || v.startsWith('['))) {
          try { v = JSON.parse(v); } catch (e) { /* keep raw string */ }
        }
        nextSettings[k] = v;
      } else {
        Object.keys(row).forEach((k) => {
          if (k === 'gemini' || k.startsWith('_')) return;
          nextSettings[k] = row[k];
        });
      }
    });
    appState.settings = nextSettings;
    mirrorCollectionToLegacyCache('settings', nextSettings);
    return true;
  }

  async function applyDeltasToState(deltas, options) {
    const opts = options || {};
    const appState = getAppState();
    const store = getStore();
    const conflictsMod = getConflictsModule();
    const changedCollections = [];
    const newConflicts = [];

    if (!deltas || typeof deltas !== 'object') {
      return { changedCollections, conflicts: newConflicts };
    }

    // Build per-collection pending entity ID sets from outbox (ONLY specific pending IDs, never whole table!)
    const pendingByCol = new Map();
    try {
      const pendingOps = await store.getPendingOutbox();
      pendingOps.forEach((op) => {
        const col = op.collection || inferCollectionForAction(op.action);
        const eid = op.entityId || extractEntityIdFromPayload(op.action, op.payload);
        if (!col || !eid) return;
        if (!pendingByCol.has(col)) pendingByCol.set(col, new Set());
        pendingByCol.get(col).add(String(eid).trim().toLowerCase());
      });
    } catch (e) {
      console.warn('[SyncEngineV3] Failed to inspect pending outbox for delta merge:', e);
    }

    const colNames = Object.keys(deltas);
    for (let i = 0; i < colNames.length; i++) {
      const col = colNames[i];
      const delta = deltas[col];
      if (!delta || typeof delta !== 'object') continue;

      const upserts = Array.isArray(delta.upserts) ? delta.upserts : (Array.isArray(delta) ? delta : []);
      const tombstones = Array.isArray(delta.tombstones) ? delta.tombstones : [];
      if (upserts.length === 0 && tombstones.length === 0) continue;

      // Special case: settings object
      if (col === 'settings') {
        if (applySettingsDelta(appState, { upserts })) {
          changedCollections.push(col);
        }
        continue;
      }

      // Special case: technicians can be array of strings in state
      if (col === 'technicians' && appState) {
        const normalizedUpserts = upserts.map((r) => (typeof r === 'string' ? r : (r && (r.Name || r.name)))).filter(Boolean);
        const deletedSet = new Set(tombstones.map((t) => String(typeof t === 'string' ? t : (t.entityId || t.id || '')).trim().toLowerCase()));
        const existing = Array.isArray(appState.technicians) ? appState.technicians.slice() : [];
        const mergedSet = new Set(existing.filter((n) => !deletedSet.has(String(n).trim().toLowerCase())));
        normalizedUpserts.forEach((n) => {
          if (!deletedSet.has(String(n).trim().toLowerCase())) mergedSet.add(n);
        });
        appState.technicians = Array.from(mergedSet);
        mirrorCollectionToLegacyCache('technicians', appState.technicians);
        changedCollections.push(col);
        continue;
      }

      // Special case: scrub passwords from users before storing
      let cleanUpserts = upserts;
      if (col === 'users') {
        cleanUpserts = upserts.map((u) => {
          if (!u || typeof u !== 'object') return u;
          const copy = Object.assign({}, u);
          delete copy.Password;
          delete copy.password;
          return copy;
        });
      }

      // Load existing local list & persisted tombstones for this collection
      let localList = (appState && Array.isArray(appState[col])) ? appState[col] : [];
      if (localList.length === 0) {
        try {
          const fromIdb = await store.getCollection(col);
          if (Array.isArray(fromIdb) && fromIdb.length > 0) localList = fromIdb;
        } catch (e) {
          console.warn('[SyncEngineV3] IDB read fallback for ' + col + ':', e);
        }
      }

      let storedTombstones = [];
      try {
        storedTombstones = await store.getTombstones(col);
      } catch (e) {
        console.warn('[SyncEngineV3] getTombstones warning for ' + col + ':', e);
      }

      const pendingIds = pendingByCol.get(col) || new Set();
      const rowMapper = getRowMapperForCollection(col);
      const user = getUserSafe();

      // Build base snapshots map scoped to this collection
      const colBaseMap = new Map();
      const prefix = col + '::';
      _baseSnapshots.forEach((val, key) => {
        if (key.startsWith(prefix)) {
          colBaseMap.set(key.slice(prefix.length), val);
        }
      });

      let mergedRecords = localList;
      let colConflicts = [];
      let colTombstones = [];

      if (conflictsMod && typeof conflictsMod.applyDeltaWithTombstones === 'function') {
        const res = conflictsMod.applyDeltaWithTombstones(
          col,
          localList,
          { upserts: cleanUpserts, tombstones },
          {
            pendingIds,
            baseSnapshots: colBaseMap,
            tombstonesMap: storedTombstones,
            rowMapper,
            actorUser: user ? String(user.name || '') : '',
            deviceId: getDeviceIdSafe()
          }
        );
        mergedRecords = res.records;
        colConflicts = res.conflicts || [];
        colTombstones = res.tombstones || [];
      } else {
        // Minimal safe fallback if SyncConflicts not loaded
        mergedRecords = localList.concat(rowMapper ? cleanUpserts.map(rowMapper) : cleanUpserts);
      }

      // Persist tombstones & updated collection to IDB + in-memory state
      if (!opts.fromBroadcast && colTombstones.length > 0) {
        try {
          await store.recordTombstones(colTombstones);
        } catch (e) {
          console.warn('[SyncEngineV3] recordTombstones failed:', e);
        }
      }

      if (!opts.fromBroadcast && colConflicts.length > 0) {
        for (let c = 0; c < colConflicts.length; c++) {
          try {
            await store.saveConflict(colConflicts[c]);
            newConflicts.push(colConflicts[c]);
          } catch (e) {
            console.warn('[SyncEngineV3] saveConflict failed:', e);
          }
        }
      }

      // Record clean server snapshots for accurate future 3-way conflict detection
      if (!opts.fromBroadcast && conflictsMod && typeof conflictsMod.getRecordId === 'function') {
        for (let u = 0; u < cleanUpserts.length; u++) {
          const rawRec = rowMapper ? rowMapper(cleanUpserts[u]) : cleanUpserts[u];
          if (!rawRec || typeof rawRec !== 'object') continue;
          const rid = conflictsMod.getRecordId(rawRec, col);
          if (rid) {
            _baseSnapshots.set(col + '::' + String(rid).trim().toLowerCase(), JSON.parse(JSON.stringify(rawRec)));
          }
        }
      }

      if (appState) {
        appState[col] = mergedRecords;
      }

      if (!opts.fromBroadcast) {
        try {
          await store.replaceCollection(col, mergedRecords);
        } catch (e) {
          console.warn('[SyncEngineV3] replaceCollection failed for ' + col + ':', e);
        }
        mirrorCollectionToLegacyCache(col, mergedRecords);
      }

      changedCollections.push(col);
    }

    return { changedCollections, conflicts: newConflicts };
  }

  /* ---------------- Provisional Document Number Remapping ---------------- */

  function applyProvisionalRemapsInMemory(aliases) {
    const appState = getAppState();
    if (!appState || !Array.isArray(aliases) || aliases.length === 0) return 0;

    if (typeof _config.remapProvisionalReferencesInState === 'function') {
      return _config.remapProvisionalReferencesInState(appState, aliases);
    }
    if (root && typeof root.remapProvisionalReferencesInState === 'function') {
      return root.remapProvisionalReferencesInState(appState, aliases);
    }
    return remapAliasesFallback(appState, aliases);
  }

  async function processProvisionalAliases(aliases) {
    if (!Array.isArray(aliases) || aliases.length === 0) return;
    const store = getStore();
    const validAliases = aliases.filter((a) => a && a.provisionalNumber && a.canonicalNumber && a.provisionalNumber !== a.canonicalNumber);
    if (validAliases.length === 0) return;

    // 1. Persist each alias in IDB doc_aliases
    for (let i = 0; i < validAliases.length; i++) {
      const a = validAliases[i];
      try {
        await store.saveDocAlias(
          a.provisionalNumber,
          a.canonicalNumber,
          a.docType || inferDocTypeFromNumber(a.provisionalNumber),
          a.canonicalId || a.entityId || ''
        );
      } catch (e) {
        console.warn('[SyncEngineV3] saveDocAlias failed:', e);
      }
    }

    // 2. Remap in-memory state.* across all referencing collections
    applyProvisionalRemapsInMemory(validAliases);

    // 3. Remap any remaining queued outbox ops referencing the provisional number
    try {
      const pending = await store.getAllOutbox();
      const updatedOps = [];
      pending.forEach((op) => {
        const serialized = JSON.stringify(op.payload || {});
        let nextSerialized = serialized;
        let touched = false;
        validAliases.forEach((a) => {
          if (nextSerialized.indexOf(a.provisionalNumber) !== -1) {
            nextSerialized = nextSerialized.split(a.provisionalNumber).join(a.canonicalNumber);
            touched = true;
          }
        });
        if (touched) {
          const updated = Object.assign({}, op, {
            payload: JSON.parse(nextSerialized),
            provisionalNumber: validAliases.some((a) => a.provisionalNumber === op.provisionalNumber)
              ? ''
              : op.provisionalNumber
          });
          updatedOps.push(updated);
        }
      });
      if (updatedOps.length > 0) {
        await store.updateOutboxBatch(updatedOps);
      }
    } catch (e) {
      console.warn('[SyncEngineV3] Failed to remap queued outbox refs:', e);
    }

    // 4. Mirror updated receipts/invoices/payments/journalEntries back to IDB & cache
    const appState = getAppState();
    if (appState) {
      const affectedCols = ['receipts', 'invoices', 'payments', 'journalEntries', 'sales', 'quotations', 'returns'];
      for (let i = 0; i < affectedCols.length; i++) {
        const col = affectedCols[i];
        if (Array.isArray(appState[col])) {
          try {
            await store.replaceCollection(col, appState[col]);
            mirrorCollectionToLegacyCache(col, appState[col]);
          } catch (e) {
            console.warn('[SyncEngineV3] Failed to persist remapped collection ' + col + ':', e);
          }
        }
      }
    }

    validAliases.forEach((a) => {
      emit({
        type: 'provisional_remapped',
        provisionalNumber: a.provisionalNumber,
        canonicalNumber: a.canonicalNumber,
        entityId: a.canonicalId || a.entityId || ''
      });
    });
  }

  /* ---------------- Outbox Enqueue ---------------- */

  function lookupBaseSnapshotForEnqueue(collection, entityId) {
    if (!entityId) return null;
    const targetKey = String(entityId).trim().toLowerCase();
    const mapKey = collection + '::' + targetKey;
    return _baseSnapshots.has(mapKey) ? _baseSnapshots.get(mapKey) : null;
  }

  async function enqueue(action, payload, meta) {
    const opts = meta || {};
    if (isNonQueueableAction(action, payload)) {
      console.warn('[SyncEngineV3] Refusing to enqueue non-queueable/secret action:', action);
      return null;
    }

    const store = getStore();
    const cleanPayload = sanitizeOutboxPayload(payload);
    const clientRef = opts.clientRef || cleanPayload.clientRef || cleanPayload.ClientRef || generateClientRef();
    cleanPayload.clientRef = clientRef;

    const collection = opts.collection || inferCollectionForAction(action);
    const entityId = opts.entityId || extractEntityIdFromPayload(action, cleanPayload);
    if (opts.baseRecord && entityId) {
      _baseSnapshots.set(collection + '::' + String(entityId).trim().toLowerCase(), JSON.parse(JSON.stringify(opts.baseRecord)));
    }
    const existingBase = lookupBaseSnapshotForEnqueue(collection, entityId);
    const user = getUserSafe();

    const baseRev = opts.baseRev != null
      ? Number(opts.baseRev)
      : Number((cleanPayload._Rev || (cleanPayload.data && cleanPayload.data._Rev) || (existingBase && existingBase._Rev) || 0));

    const entry = {
      id: opts.id || ('out_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)),
      clientRef,
      causalSeq: opts.causalSeq || undefined,
      dependsOn: Array.isArray(opts.dependsOn) ? opts.dependsOn : (opts.dependsOn ? [opts.dependsOn] : []),
      collection,
      entityId,
      action,
      op: opts.op || inferOpType(action),
      baseRev,
      payload: cleanPayload,
      actorUser: opts.actorUser || (user ? String(user.name || '') : ''),
      actorRole: opts.actorRole || (user ? String(user.role || '') : ''),
      originDeviceId: getDeviceIdSafe(),
      provisionalNumber: opts.provisionalNumber || detectProvisionalNumber(cleanPayload),
      status: 'pending',
      retryCount: 0,
      nextRetryAt: 0,
      lastError: null,
      createdAt: new Date().toISOString()
    };

    const saved = await store.enqueueOutboxOp(entry);
    await refreshCounts();
    broadcastToTabs({ type: 'outbox_enqueued', clientRef: saved.clientRef, collection });
    emit({ type: 'outbox_enqueued', entry: saved });
    return saved;
  }

  /* ---------------- Ack Processing ---------------- */

  async function processBatchAcks(sentOps, acks) {
    const store = getStore();
    const conflictsMod = getConflictsModule();
    const opByRef = new Map();
    sentOps.forEach((op) => {
      if (op && op.clientRef) opByRef.set(String(op.clientRef), op);
    });

    const removeRefs = [];
    const updateEntries = [];
    const aliases = [];
    const detectedConflicts = [];
    const reEnqueueOps = [];

    for (let i = 0; i < acks.length; i++) {
      const ack = acks[i];
      if (!ack) continue;
      const ref = String(ack.clientRef || '');
      const op = opByRef.get(ref);
      const status = String(ack.status || (ack.ok ? 'applied' : 'rejected'));

      if (status === 'applied' || status === 'duplicate') {
        if (ref) removeRefs.push(ref);
        if (op) {
          const snapKey = (op.collection || '') + '::' + String(op.entityId || '').trim().toLowerCase();
          _baseSnapshots.delete(snapKey);
        }
        // Update local entity _Rev if server returned one
        if (op && ack.serverRev && op.collection && op.entityId) {
          updateLocalEntityRev(op.collection, op.entityId, ack.serverRev);
        }
        // Check for provisional -> canonical number remapping
        const prov = ack.provisionalNumber || (op && op.provisionalNumber) || '';
        const canon = ack.canonicalNumber || '';
        if (prov && canon && prov !== canon) {
          aliases.push({
            provisionalNumber: prov,
            canonicalNumber: canon,
            entityId: ack.canonicalId || ack.entityId || (op && op.entityId) || '',
            docType: ack.docType || inferDocTypeFromNumber(prov)
          });
        }
      } else if (status === 'conflict') {
        if (ref) removeRefs.push(ref);
        const col = (op && op.collection) || ack.collection || 'unknown';
        const eid = (op && op.entityId) || ack.entityId || '';
        const localRec = op ? extractInnerData(op.payload) : null;
        const serverRec = ack.serverRecord || null;
        const snapKey = col + '::' + String(eid).trim().toLowerCase();
        const rawBaseRec = _baseSnapshots.get(snapKey) || null;
        // If stored base snapshot is identical to localRec (captured post-mutation), use 2-way conflict detection
        const baseRec = (rawBaseRec && conflictsMod && conflictsMod.isEqualValue(rawBaseRec, localRec))
          ? null
          : rawBaseRec;

        if (conflictsMod && localRec && serverRec) {
          const mergeRes = conflictsMod.mergeRecordThreeWay(baseRec, localRec, serverRec, col);
          if (mergeRes.status === 'merged' && mergeRes.merged) {
            // Non-conflicting fields auto-merged! Re-enqueue cleanly with new baseRev
            reEnqueueOps.push({
              action: op.action,
              payload: op.payload && op.payload.data ? Object.assign({}, op.payload, { data: mergeRes.merged }) : mergeRes.merged,
              meta: {
                collection: col,
                entityId: eid,
                baseRev: Number(ack.serverRev || serverRec._Rev || 0),
                actorUser: op.actorUser,
                actorRole: op.actorRole
              }
            });
          } else {
            const confRec = conflictsMod.createConflictRecord(
              col,
              eid,
              localRec,
              serverRec,
              baseRec,
              mergeRes.conflicts.length > 0 ? mergeRes.conflicts : [{
                field: '_Rev',
                baseVal: op ? op.baseRev : 0,
                localVal: localRec,
                serverVal: serverRec,
                isFinancial: false
              }],
              { actorUser: op ? op.actorUser : '', deviceId: getDeviceIdSafe() }
            );
            await store.saveConflict(confRec);
            detectedConflicts.push(confRec);
          }
        } else if (conflictsMod) {
          const confRec = conflictsMod.createConflictRecord(
            col, eid, localRec, serverRec, baseRec,
            [{ field: 'record', baseVal: baseRec, localVal: localRec, serverVal: serverRec, isFinancial: false }],
            { actorUser: op ? op.actorUser : '', deviceId: getDeviceIdSafe() }
          );
          await store.saveConflict(confRec);
          detectedConflicts.push(confRec);
        }
      } else {
        // Rejected / transient failure
        if (op) {
          const isPermanent = ack.statusCode === 400 || ack.statusCode === 403;
          const nextRetries = isPermanent ? 10 : (Number(op.retryCount || 0) + 1);
          const backoffMs = Math.min(Math.pow(2, Math.min(nextRetries, 10)) * 1000, 300000);
          updateEntries.push(Object.assign({}, op, {
            retryCount: nextRetries,
            status: nextRetries >= 10 ? 'failed_terminal' : 'pending',
            nextRetryAt: nextRetries >= 10 ? 0 : (Date.now() + backoffMs),
            lastError: ack.error || 'Sync batch op rejected'
          }));
        }
      }
    }

    if (removeRefs.length > 0) {
      await store.removeOutboxOps(removeRefs);
    }
    if (updateEntries.length > 0) {
      await store.updateOutboxBatch(updateEntries);
    }
    if (aliases.length > 0) {
      await processProvisionalAliases(aliases);
    }
    for (let i = 0; i < reEnqueueOps.length; i++) {
      const r = reEnqueueOps[i];
      await enqueue(r.action, r.payload, r.meta);
    }

    return { aliases, detectedConflicts, removedCount: removeRefs.length };
  }

  function updateLocalEntityRev(collection, entityId, serverRev) {
    const appState = getAppState();
    const conflictsMod = getConflictsModule();
    if (!appState || !Array.isArray(appState[collection])) return;
    const normId = String(entityId).trim().toLowerCase();
    for (let i = 0; i < appState[collection].length; i++) {
      const rec = appState[collection][i];
      if (!rec || typeof rec !== 'object') continue;
      const id = conflictsMod ? conflictsMod.getRecordId(rec, collection) : (rec.ID || rec.id || rec.Name || rec.Code);
      if (String(id || '').trim().toLowerCase() === normId) {
        rec._Rev = Number(serverRev);
        rec._localDirty = false;
        break;
      }
    }
  }

  /* ---------------- Core Sync Cycle (`syncNow`) & Chunked Bootstrap ---------------- */

  async function runChunkedBootstrap(options) {
    const opts = options || {};
    if (!isOnlineSafe()) {
      return { ok: false, offline: true, error: 'Offline' };
    }
    if (_isBootstrapping) {
      return { ok: false, busy: true };
    }

    // Legacy GAS v2 fallback when protocolVersion < 3
    const transport = resolveTransport();
    if (!isSyncV3Supported() || !transport || typeof transport.bootstrapChunk !== 'function') {
      return runLegacyV2Bootstrap(opts);
    }

    _isBootstrapping = true;
    emit({ type: 'bootstrap_started' });

    const store = getStore();
    const token = getSessionTokenSafe();
    const deviceId = getDeviceIdSafe();
    let chunkIndex = 0;
    let totalChunks = 6;
    let latestRev = _serverRev;
    const allChanged = [];

    try {
      while (chunkIndex < 20) {
        const res = await transport.bootstrapChunk({
          chunkIndex,
          sessionToken: token,
          deviceId
        });

        if (!res || !res.ok) {
          // Graceful fallback if remote script doesn't recognize bootstrapChunk (legacy v2)
          const errMsg = String((res && res.error) || '').toLowerCase();
          if (errMsg.includes('unknown') || errMsg.includes('unsupported') || (res && res.fallbackV2)) {
            _forcedV2Fallback = true;
            _isBootstrapping = false;
            return runLegacyV2Bootstrap(opts);
          }
          throw new Error((res && res.error) || 'bootstrapChunk failed at chunk ' + chunkIndex);
        }

        if (typeof res.totalChunks === 'number' && res.totalChunks > 0) {
          totalChunks = res.totalChunks;
        }
        if (typeof res.serverRev === 'number' && res.serverRev > latestRev) {
          latestRev = res.serverRev;
        }

        const chunkCols = res.collections || {};
        const deltaShape = {};
        Object.keys(chunkCols).forEach((col) => {
          const val = chunkCols[col];
          if (Array.isArray(val)) {
            deltaShape[col] = { upserts: val, tombstones: [] };
          } else if (val && typeof val === 'object') {
            deltaShape[col] = { upserts: [val], tombstones: [] };
          }
        });

        const applied = await applyDeltasToState(deltaShape);
        applied.changedCollections.forEach((c) => {
          if (allChanged.indexOf(c) === -1) allChanged.push(c);
        });

        const percent = Math.min(100, Math.round(((chunkIndex + 1) / totalChunks) * 100));
        emit({
          type: 'bootstrap_progress',
          chunkIndex,
          totalChunks,
          percent,
          collections: Object.keys(chunkCols)
        });

        if (res.done || (chunkIndex + 1) >= totalChunks) {
          break;
        }
        chunkIndex++;
      }

      _serverRev = latestRev;
      _lastSyncAt = new Date().toISOString();
      await store.setMeta('lastServerRev', _serverRev);
      await store.setMeta('lastBootstrapAt', _lastSyncAt);
      updateSyncMetaSafe({
        lastServerRev: _serverRev,
        lastBootstrapAt: _lastSyncAt,
        lastSyncAt: _lastSyncAt,
        urlStatus: 'connected',
        syncMode: 'v3-delta'
      });

      await refreshCounts();
      emit({
        type: 'bootstrap_completed',
        serverRev: _serverRev,
        changedCollections: allChanged
      });

      return { ok: true, mode: 'v3-chunked', serverRev: _serverRev, changedCollections: allChanged };
    } catch (err) {
      console.warn('[SyncEngineV3] runChunkedBootstrap error:', err);
      emit({ type: 'bootstrap_error', error: err.message || String(err) });
      return { ok: false, error: err.message || String(err) };
    } finally {
      _isBootstrapping = false;
    }
  }

  async function runLegacyV2Bootstrap(opts) {
    if (typeof _config.fetchBootstrapV2 === 'function') {
      const ok = await _config.fetchBootstrapV2(Boolean(opts && opts.forceOverwrite));
      return { ok: Boolean(ok), mode: 'v2-legacy' };
    }
    if (root && typeof root.fetchBootstrapData === 'function') {
      const ok = await root.fetchBootstrapData(Boolean(opts && opts.forceOverwrite), { _forceLegacyV2: true });
      return { ok: Boolean(ok), mode: 'v2-legacy' };
    }
    return { ok: false, mode: 'v2-legacy', error: 'No v2 bootstrap handler available' };
  }

  /**
   * Executes a full Sync v3 cycle:
   *  1. Collects up to 50 eligible pending outbox ops ordered causally (DAG)
   *  2. Attaches `actorUser`, `actorRole`, and `delegatedBy` (shared cashier resilience)
   *  3. Calls `transport.syncBatch` in ONE request (push + delta pull)
   *  4. Processes acks (idempotency, OCC conflicts, provisional doc remapping)
   *  5. Applies record-level deltas & tombstones, persists to IDB, broadcasts to sibling tabs
   *  6. Loops if `hasMore` or more than 50 ops remain
   *  7. Gracefully falls back to GAS v2 if `protocolVersion < 3`
   */
  async function syncNow(options) {
    const opts = options || {};
    if (!isOnlineSafe()) {
      return { ok: false, offline: true, mode: 'offline' };
    }
    if (_isSyncing) {
      return { ok: false, busy: true };
    }

    const transport = resolveTransport();
    if (!isSyncV3Supported() || !transport || typeof transport.syncBatch !== 'function') {
      return runLegacyV2Sync(opts);
    }

    const token = getSessionTokenSafe();
    const isOfflineToken = !token || String(token).startsWith('offline_token_');
    if (!opts.manual && !opts.allowAnonymous && isOfflineToken) {
      return { ok: false, reason: 'local_session', mode: 'v3-delta' };
    }

    _isSyncing = true;
    emit({ type: 'sync_started', reason: opts.reason || 'syncNow' });

    const store = getStore();
    const deviceId = getDeviceIdSafe();
    const activeUser = getUserSafe();
    const activeUserName = activeUser ? String(activeUser.name || '') : '';
    const activeRole = activeUser ? String(activeUser.role || '').toLowerCase() : '';
    const activeIsAdmin = activeRole === 'admin' || Boolean(activeUser && activeUser.superuser);

    let totalApplied = 0;
    const allChangedCollections = [];
    const allConflicts = [];
    const allAliases = [];

    try {
      let rounds = 0;
      const maxRounds = opts.maxRounds || 10;

      while (rounds < maxRounds) {
        rounds++;
        const now = Date.now();
        const rawPending = await store.getPendingOutbox();

        // Filter eligible ops (manual retries include backoff items; auto respects nextRetryAt)
        // Shared Cashier Resilience: NEVER stall current user's queue on shift swap!
        const eligible = rawPending.filter((item) => {
          if (!item) return false;
          if (!opts.manual && item.nextRetryAt && now < item.nextRetryAt) return false;
          return true;
        });

        const causallyOrdered = sortOutboxCausally(eligible);
        const batchOps = causallyOrdered.slice(0, MAX_BATCH_OPS);

        // Attach shared cashier attribution & delegatedBy when flushed by a different cashier/admin
        const wireOps = batchOps.map((op) => {
          const isDifferentActor = Boolean(
            op.actorUser && activeUserName &&
            op.actorUser.trim().toLowerCase() !== activeUserName.trim().toLowerCase()
          );
          return {
            clientRef: op.clientRef,
            action: op.action,
            op: op.op || inferOpType(op.action),
            collection: op.collection || inferCollectionForAction(op.action),
            entityId: op.entityId || '',
            baseRev: Number(op.baseRev || 0),
            causalSeq: Number(op.causalSeq || 0),
            dependsOn: op.dependsOn || [],
            provisionalNumber: op.provisionalNumber || '',
            actorUser: op.actorUser || activeUserName,
            actorRole: op.actorRole || activeRole,
            delegatedBy: isDifferentActor ? activeUserName : '',
            delegatedByAdmin: isDifferentActor && activeIsAdmin,
            payload: op.payload,
            data: op.payload && op.payload.data ? op.payload.data : op.payload
          };
        });

        const startedAt = Date.now();
        const res = await transport.syncBatch({
          deviceId,
          sessionToken: isOfflineToken ? '' : token,
          sinceRev: _serverRev,
          ops: wireOps,
          maxDeltas: opts.maxDeltas || 250
        });
        _lastPingMs = Math.max(1, Date.now() - startedAt);

        if (res && res.sessionExpired) {
          if (root && typeof root.handleSessionExpired === 'function') {
            const renewed = await root.handleSessionExpired({ interactiveWrite: Boolean(opts.manual) });
            if (renewed) {
              continue;
            }
          }
          emit({ type: 'session_expired' });
          return { ok: false, sessionExpired: true };
        }

        if (!res || !res.ok) {
          const errMsg = String((res && res.error) || '').toLowerCase();
          if (errMsg.includes('unknown') || errMsg.includes('unsupported') || (res && res.fallbackV2)) {
            _forcedV2Fallback = true;
            _isSyncing = false;
            return runLegacyV2Sync(opts);
          }
          throw new Error((res && res.error) || 'syncBatch failed');
        }

        // Check if server requires full chunked resync (e.g., _ChangeLog pruned beyond sinceRev)
        if (res.fullResyncRequired && !opts._afterBootstrap) {
          _isSyncing = false;
          const bootRes = await runChunkedBootstrap({ forceOverwrite: false });
          return Object.assign({ ok: bootRes.ok, bootstrapped: true }, bootRes);
        }

        // Process acks for pushed ops
        if (Array.isArray(res.acks) && res.acks.length > 0) {
          const ackRes = await processBatchAcks(batchOps, res.acks);
          totalApplied += ackRes.removedCount;
          ackRes.aliases.forEach((a) => allAliases.push(a));
          ackRes.detectedConflicts.forEach((c) => allConflicts.push(c));
        }

        // Apply incoming record-level deltas & tombstones
        let roundChangedCols = [];
        if (res.deltas && typeof res.deltas === 'object' && Object.keys(res.deltas).length > 0) {
          const deltaRes = await applyDeltasToState(res.deltas);
          roundChangedCols = deltaRes.changedCollections;
          roundChangedCols.forEach((c) => {
            if (allChangedCollections.indexOf(c) === -1) allChangedCollections.push(c);
          });
          deltaRes.conflicts.forEach((c) => allConflicts.push(c));
        }

        // Advance revision cursor
        const nextRev = typeof res.nextSinceRev === 'number'
          ? res.nextSinceRev
          : (typeof res.serverRev === 'number' ? res.serverRev : _serverRev);
        if (nextRev > _serverRev) {
          _serverRev = nextRev;
          await store.setMeta('lastServerRev', _serverRev);
        }

        _lastSyncAt = new Date().toISOString();
        updateSyncMetaSafe({
          lastServerRev: _serverRev,
          lastSyncAt: _lastSyncAt,
          lastPingMs: _lastPingMs,
          urlStatus: 'connected',
          syncMode: 'v3-delta'
        });

        // Broadcast applied deltas & aliases to sibling tabs in <10ms
        if (roundChangedCols.length > 0 || allAliases.length > 0) {
          broadcastToTabs({
            type: 'delta_applied',
            serverRev: _serverRev,
            changedCollections: roundChangedCols,
            deltas: res.deltas || {},
            aliases: allAliases
          });
        }

        // Continue loop if server paginated deltas OR more than 50 ops remain
        const remainingPending = await store.getPendingOutbox();
        const hasMorePending = remainingPending.length > 0 && batchOps.length === MAX_BATCH_OPS && totalApplied > 0;
        if (!res.hasMore && !hasMorePending) {
          break;
        }
      }

      await refreshCounts();
      if (allChangedCollections.length > 0) {
        emit({
          type: 'delta_applied',
          serverRev: _serverRev,
          changedCollections: allChangedCollections
        });
      }
      if (allConflicts.length > 0) {
        broadcastToTabs({ type: 'conflict_updated', count: _conflictCount });
        emit({ type: 'conflict_detected', conflicts: allConflicts });
      }
      emit({
        type: 'sync_completed',
        serverRev: _serverRev,
        appliedCount: totalApplied,
        changedCollections: allChangedCollections,
        conflictCount: _conflictCount
      });

      return {
        ok: true,
        mode: 'v3-delta',
        serverRev: _serverRev,
        appliedCount: totalApplied,
        changedCollections: allChangedCollections,
        aliases: allAliases,
        conflicts: allConflicts
      };
    } catch (err) {
      console.warn('[SyncEngineV3] syncNow failed:', err);
      emit({ type: 'sync_error', error: err.message || String(err) });
      return { ok: false, error: err.message || String(err) };
    } finally {
      _isSyncing = false;
      await refreshCounts();
    }
  }

  async function runLegacyV2Sync(opts) {
    if (typeof _config.syncLegacyV2 === 'function') {
      const r = await _config.syncLegacyV2(Boolean(opts && opts.manual));
      return Object.assign({ ok: true, mode: 'v2-legacy' }, r && typeof r === 'object' ? r : {});
    }
    if (root && typeof root.syncOfflineQueueLegacy === 'function') {
      await root.syncOfflineQueueLegacy(Boolean(opts && opts.manual));
      return { ok: true, mode: 'v2-legacy' };
    }
    return { ok: false, mode: 'v2-legacy', error: 'Legacy v2 sync handler unavailable' };
  }

  /* ---------------- Adaptive Delta Polling ---------------- */

  async function runPollTick() {
    if (!_pollingActive) return;
    const intervalMs = getEffectivePollIntervalMs();
    if (intervalMs === null) {
      // Paused while hidden or offline
      return;
    }

    // Only the elected Leader Tab polls Google Sheets
    if (_isLeader && !_isSyncing && !_isBootstrapping) {
      try {
        const store = getStore();
        const pending = await store.getPendingOutbox(1);
        const transport = resolveTransport();

        if (pending.length > 0) {
          await syncNow({ reason: 'poll_outbox' });
        } else if (isSyncV3Supported() && transport && typeof transport.syncRevCheck === 'function') {
          const token = getSessionTokenSafe();
          if (token && !String(token).startsWith('offline_token_')) {
            const startedAt = Date.now();
            const check = await transport.syncRevCheck({
              sinceRev: _serverRev,
              deviceId: getDeviceIdSafe(),
              sessionToken: token
            });
            _lastPingMs = Math.max(1, Date.now() - startedAt);
            if (check && check.ok) {
              if (check.fullResyncRequired) {
                await runChunkedBootstrap({ forceOverwrite: false });
              } else if (!check.unchanged && Number(check.serverRev || 0) > _serverRev) {
                await syncNow({ reason: 'poll_delta' });
              } else {
                updateSyncMetaSafe({ lastPingMs: _lastPingMs, urlStatus: 'connected' });
              }
            }
          }
        } else if (!isSyncV3Supported() && pending.length > 0) {
          await runLegacyV2Sync({ manual: false });
        }
      } catch (e) {
        console.warn('[SyncEngineV3] poll tick warning:', e);
      }
    }

    scheduleNextPoll();
  }

  function scheduleNextPoll() {
    if (_pollTimer) {
      clearTimeout(_pollTimer);
      _pollTimer = null;
    }
    if (!_pollingActive) return;
    const delayMs = getEffectivePollIntervalMs();
    if (delayMs === null) return;
    _pollTimer = setTimeout(runPollTick, delayMs);
  }

  function markUserActivity() {
    const wasIdle = (Date.now() - _lastActivityAt) >= IDLE_THRESHOLD_MS;
    _lastActivityAt = Date.now();
    if (wasIdle && _pollingActive) {
      scheduleNextPoll();
    }
  }

  function bindLifecycleListeners() {
    if (_domListenersBound) return;
    _domListenersBound = true;

    let lastThrottledActivity = 0;
    const onUserActivity = () => {
      const now = Date.now();
      if (now - lastThrottledActivity > 5000) {
        lastThrottledActivity = now;
        markUserActivity();
      }
    };

    const onVisibilityChange = () => {
      if (isDocumentHiddenSafe()) {
        if (_pollTimer) {
          clearTimeout(_pollTimer);
          _pollTimer = null;
        }
      } else {
        markUserActivity();
        if (_pollingActive) {
          if (_isLeader && isOnlineSafe()) {
            runPollTick();
          } else {
            scheduleNextPoll();
          }
        }
      }
    };

    const onOnline = () => {
      emit({ type: 'online' });
      if (_pollingActive) {
        if (_isLeader) {
          syncNow({ reason: 'online_catchup' }).finally(() => scheduleNextPoll());
        } else {
          scheduleNextPoll();
        }
      }
    };

    const onOffline = () => {
      if (_pollTimer) {
        clearTimeout(_pollTimer);
        _pollTimer = null;
      }
      emit({ type: 'offline' });
    };

    const onFocus = () => {
      markUserActivity();
      if (_pollingActive && _isLeader && isOnlineSafe() && !_isSyncing) {
        const lastMs = _lastSyncAt ? Date.parse(_lastSyncAt) : 0;
        if (!lastMs || (Date.now() - lastMs) > 5000) {
          runPollTick();
        }
      }
    };

    _boundHandlers = { onUserActivity, onVisibilityChange, onOnline, onOffline, onFocus };

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisibilityChange);
      document.addEventListener('pointerdown', onUserActivity, { passive: true });
      document.addEventListener('keydown', onUserActivity, { passive: true });
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
      window.addEventListener('focus', onFocus);
    }
  }

  function startAdaptivePolling() {
    _pollingActive = true;
    bindLifecycleListeners();
    scheduleNextPoll();
    return getEffectivePollIntervalMs();
  }

  function stopAdaptivePolling() {
    _pollingActive = false;
    if (_pollTimer) {
      clearTimeout(_pollTimer);
      _pollTimer = null;
    }
    if (_leaderLeaseTimer) {
      clearInterval(_leaderLeaseTimer);
      _leaderLeaseTimer = null;
    }
    if (typeof _leaderRelease === 'function') {
      try { _leaderRelease(); } catch (e) { console.warn('[SyncEngineV3] leader release:', e); }
      _leaderRelease = null;
    }
  }

  /* ---------------- Conflict Inspection & Resolution ---------------- */

  async function listConflicts(statusFilter) {
    const store = getStore();
    const filter = statusFilter || 'open';
    if (filter === 'unresolved' || filter === 'open') {
      const all = await store.listConflicts('all');
      return (Array.isArray(all) ? all : []).filter((c) => c && (!c.status || c.status === 'open' || c.status !== 'resolved'));
    }
    return store.listConflicts(filter);
  }

  async function resolveConflict(conflictId, resolutionOrStrategy, customMerged) {
    const store = getStore();
    const conflictsMod = getConflictsModule();
    const all = await store.listConflicts('all');
    const conflict = (all || []).find((c) => c && c.id === conflictId);
    if (!conflict) {
      return { ok: false, error: 'Conflict not found' };
    }

    const strategy = (resolutionOrStrategy && typeof resolutionOrStrategy === 'object')
      ? String(resolutionOrStrategy.strategy || 'smart')
      : String(resolutionOrStrategy || 'smart');
    const overrideMerged = (resolutionOrStrategy && typeof resolutionOrStrategy === 'object' && resolutionOrStrategy.customMerged)
      ? resolutionOrStrategy.customMerged
      : customMerged;

    const col = conflict.collection;
    const serverRev = Number((conflict.serverRecord && conflict.serverRecord._Rev) || 0);
    let winningRecord = null;
    let shouldEnqueuePush = false;

    if (strategy === 'server') {
      winningRecord = conflict.serverRecord;
      shouldEnqueuePush = false;
    } else if (strategy === 'local') {
      winningRecord = Object.assign({}, conflict.localRecord || {}, {
        _Rev: serverRev,
        _UpdatedAt: new Date().toISOString()
      });
      shouldEnqueuePush = true;
    } else {
      // 'smart' merge
      if (overrideMerged && typeof overrideMerged === 'object') {
        winningRecord = Object.assign({}, overrideMerged, { _Rev: serverRev });
      } else if (conflictsMod) {
        const res = conflictsMod.mergeRecordThreeWay(conflict.baseRecord, conflict.localRecord, conflict.serverRecord, col);
        winningRecord = Object.assign({}, res.merged || conflict.localRecord || conflict.serverRecord || {}, {
          _Rev: serverRev,
          _UpdatedAt: new Date().toISOString()
        });
      } else {
        winningRecord = Object.assign({}, conflict.serverRecord || {}, conflict.localRecord || {}, { _Rev: serverRev });
      }
      shouldEnqueuePush = true;
    }

    // Apply winning record to in-memory state + IDB
    if (winningRecord && col) {
      await applyDeltasToState({ [col]: { upserts: [winningRecord], tombstones: [] } });
    }

    // If local or smart won, enqueue an upsert with serverRev as baseRev so cloud updates cleanly
    if (shouldEnqueuePush && winningRecord) {
      const saveAction = findSaveActionForCollection(col);
      if (saveAction) {
        await enqueue(saveAction, { data: winningRecord }, {
          collection: col,
          entityId: conflict.entityId,
          baseRev: serverRev
        });
      }
    }

    const activeUser = getUserSafe();
    await store.resolveConflict(conflictId, {
      strategy,
      resolvedBy: activeUser ? String(activeUser.name || '') : '',
      resolvedAt: new Date().toISOString()
    });

    await refreshCounts();
    broadcastToTabs({ type: 'conflict_updated', conflictId, strategy });
    emit({ type: 'conflict_resolved', conflictId, strategy, collection: col });

    return { ok: true, conflictId, strategy, record: winningRecord };
  }

  function findSaveActionForCollection(collection) {
    const entries = Object.keys(ACTION_COLLECTION_MAP);
    for (let i = 0; i < entries.length; i++) {
      const act = entries[i];
      if (act.startsWith('save') && ACTION_COLLECTION_MAP[act] === collection) {
        return act;
      }
    }
    return '';
  }

  /* ---------------- Engine Initialization & Test Reset ---------------- */

  async function init(options) {
    _config = Object.assign({}, options || {});
    if (_config.store) _store = _config.store;
    if (_config.transport) _transportOverride = _config.transport;
    if (_config.conflicts) _conflictsOverride = _config.conflicts;
    if (_config.state) _stateOverride = _config.state;
    _forcedV2Fallback = false;

    const store = getStore();
    if (typeof store.initIdbStore === 'function') {
      try {
        await store.initIdbStore();
      } catch (e) {
        console.warn('[SyncEngineV3] initIdbStore warning:', e);
      }
    }

    try {
      const savedRev = await store.getMeta('lastServerRev', 0);
      if (typeof savedRev === 'number' && savedRev >= 0) {
        _serverRev = savedRev;
      }
      const savedLastSync = await store.getMeta('lastSyncAt', null);
      if (savedLastSync) _lastSyncAt = savedLastSync;
    } catch (e) {
      console.warn('[SyncEngineV3] Failed to restore serverRev from store:', e);
    }

    await refreshCounts();
    setupBroadcastChannel();
    if (_config.enableLeaderElection !== false) {
      startLeaderElection();
    }
    if (_config.autoPoll !== false) {
      startAdaptivePolling();
    }

    _initialized = true;
    emit({ type: 'initialized' });
    return getStatus();
  }

  function _resetForTests() {
    stopAdaptivePolling();
    if (_broadcastChannel) {
      try { _broadcastChannel.close(); } catch (e) { console.warn('[SyncEngineV3] close channel:', e); }
      _broadcastChannel = null;
    }
    if (_domListenersBound) {
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        if (_boundHandlers.onVisibilityChange) document.removeEventListener('visibilitychange', _boundHandlers.onVisibilityChange);
        if (_boundHandlers.onUserActivity) {
          document.removeEventListener('pointerdown', _boundHandlers.onUserActivity);
          document.removeEventListener('keydown', _boundHandlers.onUserActivity);
        }
      }
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        if (_boundHandlers.onOnline) window.removeEventListener('online', _boundHandlers.onOnline);
        if (_boundHandlers.onOffline) window.removeEventListener('offline', _boundHandlers.onOffline);
        if (_boundHandlers.onFocus) window.removeEventListener('focus', _boundHandlers.onFocus);
      }
      _domListenersBound = false;
      _boundHandlers = {};
    }
    _initialized = false;
    _store = null;
    _transportOverride = null;
    _conflictsOverride = null;
    _stateOverride = null;
    _config = {};
    _subscribers = new Set();
    _isSyncing = false;
    _isBootstrapping = false;
    _isLeader = true;
    _lastActivityAt = Date.now();
    _lastSyncAt = null;
    _lastPingMs = null;
    _serverRev = 0;
    _pendingCount = 0;
    _failedCount = 0;
    _conflictCount = 0;
    _forcedV2Fallback = false;
    _baseSnapshots = new Map();
  }

  return {
    init,
    enqueue,
    syncNow,
    runChunkedBootstrap,
    subscribe,
    getStatus,
    listConflicts,
    resolveConflict,
    startAdaptivePolling,
    stopAdaptivePolling,
    markUserActivity,
    // Helpers & constants for testing and integration
    isSyncV3Supported,
    getEffectivePollIntervalMs,
    sortOutboxCausally,
    inferCollectionForAction,
    remapAliasesFallback,
    sanitizeOutboxPayload,
    isNonQueueableAction,
    NON_QUEUEABLE_ACTIONS,
    MAX_BATCH_OPS,
    ACTIVE_POLL_INTERVAL_MS,
    IDLE_POLL_INTERVAL_MS,
    IDLE_THRESHOLD_MS,
    _resetForTests
  };
});
