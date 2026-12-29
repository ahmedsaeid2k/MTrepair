import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

const SyncConflicts = require('../app-modular/js/core/02c-sync-conflicts.js');
const SyncEngineV3 = require('../app-modular/js/core/02b-sync-engine.js');

function createStorageMock(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); }
  };
}

function createCoreVmHarness({ online = true, initialStorage = {}, deviceId = 'dev_99a1b2' } = {}) {
  const localStorage = createStorageMock({ microerp_device_id: deviceId, ...initialStorage });
  const sessionStorage = createStorageMock();
  const navigatorObj = { onLine: online };

  const documentObj = {
    hidden: false,
    documentElement: {
      setAttribute() {},
      style: { setProperty() {}, fontSize: '' }
    },
    body: {},
    querySelectorAll: () => [],
    getElementById: () => null,
    addEventListener: () => {}
  };

  const ctx = {
    console,
    Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Error, Set, Map, Promise,
    parseInt, parseFloat, isNaN,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    URLSearchParams,
    AbortController,
    localStorage,
    sessionStorage,
    navigator: navigatorObj,
    document: documentObj,
    DEFAULT_USERS: [],
    DEFAULT_ACCOUNTS: [],
    DEFAULT_BRANDS: [],
    DEFAULT_COMMON_FAULTS: [],
    DEFAULT_TERMS: '',
    DEFAULT_INVOICE_TERMS: '',
    DEFAULT_QUOTE_TERMS: '',
    DEFAULT_QUOTE_AGREEMENT_TERMS: '',
    DEFAULT_WA_TEMPLATES: {},
    DEFAULT_POS_SETTINGS: {},
    DEFAULT_PRINTERS_SETTINGS: {},
    DEFAULT_GEMINI_SETTINGS: {},
    fetch: async () => ({ ok: true, text: async () => '{"ok":true}', json: async () => ({ ok: true }) }),
    addEventListener: () => {},
    removeEventListener: () => {},
    showToast: () => {}
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;

  vm.createContext(ctx);
  for (const rel of ['app-modular/js/core/02c-sync-conflicts.js', 'app-modular/js/core/02b-sync-engine.js', 'app-modular/js/core/02-api-sync.js', 'app-modular/js/core/07-state.js']) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  ctx.state = vm.runInContext('state', ctx);
  ctx.DEFAULT_API_URL = vm.runInContext('DEFAULT_API_URL', ctx);
  return { ctx, localStorage, navigatorObj };
}

describe('Sync Engine v3 — Conflict Merger, Tombstones, Causal Outbox & Adaptive Sync', () => {
  beforeEach(() => {
    SyncEngineV3._resetForTests();
  });

  afterEach(() => {
    SyncEngineV3._resetForTests();
    vi.restoreAllMocks();
  });

  describe('1. 3-Way Record Merge & Financial Conflict Quarantine', () => {
    it('auto-merges non-conflicting field edits across local and server including nested customer fields', () => {
      const base = {
        id: 'rec_1',
        receiptNumber: 'MT-2026-0100',
        status: 'قيد الفحص',
        technician: '',
        cost: 250,
        customer: { name: 'أحمد علي', phone: '', email: '' },
        _Rev: 3
      };
      const local = {
        ...base,
        status: 'جاري الإصلاح',
        customer: { name: 'أحمد علي', phone: '01012345678', email: '' },
        _Rev: 3
      };
      const server = {
        ...base,
        technician: 'محمود سيد',
        customer: { name: 'أحمد علي', phone: '', email: 'ahmed@example.com' },
        _Rev: 4
      };

      const result = SyncConflicts.mergeRecordThreeWay(base, local, server, 'receipts');
      expect(result.status).toBe('merged');
      expect(result.conflicts).toHaveLength(0);
      expect(result.merged.status).toBe('جاري الإصلاح');
      expect(result.merged.technician).toBe('محمود سيد');
      expect(result.merged.cost).toBe(250);
      expect(result.merged.customer.phone).toBe('01012345678');
      expect(result.merged.customer.email).toBe('ahmed@example.com');
      expect(result.merged._Rev).toBe(4);
    });

    it('quarantines conflicts when both sides modify financial or stock fields differently', () => {
      const base = {
        ID: 'rec_2',
        cost: 300,
        deposit: 50,
        quantity: 2,
        status: 'قيد الفحص',
        _Rev: 5
      };
      const local = {
        ...base,
        cost: 450,
        quantity: 3,
        status: 'مكتمل'
      };
      const server = {
        ...base,
        cost: 520,
        quantity: 1,
        _Rev: 6
      };

      const result = SyncConflicts.mergeRecordThreeWay(base, local, server, 'receipts');
      expect(result.status).toBe('conflict');
      expect(result.conflicts).toHaveLength(2);
      const costConflict = result.conflicts.find(c => c.field === 'cost');
      const qtyConflict = result.conflicts.find(c => c.field === 'quantity');
      expect(costConflict).toMatchObject({ baseVal: 300, localVal: 450, serverVal: 520, isFinancial: true });
      expect(qtyConflict).toMatchObject({ baseVal: 2, localVal: 3, serverVal: 1, isFinancial: true });
      // Non-conflicting field still merges cleanly
      expect(result.merged.status).toBe('مكتمل');

      const record = SyncConflicts.createConflictRecord('receipts', 'rec_2', local, server, base, result.conflicts);
      expect(record.hasFinancialConflict).toBe(true);
      expect(record.status).toBe('open');
    });
  });

  describe('2. Zero Zombie Resurrection via Tombstones', () => {
    it('removes tombstoned items and prevents stale upserts from resurrecting deleted records across collections', () => {
      const localReceipts = [
        { id: 'rec_1', receiptNumber: 'MT-2026-0001', status: 'مكتمل', _Rev: 2 },
        { id: 'rec_2', receiptNumber: 'MT-2026-0002', status: 'قيد الفحص', _Rev: 3 }
      ];

      // First delta deletes rec_2 via tombstones
      const firstPass = SyncConflicts.applyDeltaWithTombstones(
        'receipts',
        localReceipts,
        {
          upserts: [{ id: 'rec_3', receiptNumber: 'MT-2026-0003', status: 'مكتمل', _Rev: 4 }],
          tombstones: [{ entityId: 'rec_2', deletedAt: '2026-12-29T10:00:00.000Z', rev: 4 }]
        }
      );

      expect(firstPass.records.map(r => r.id)).toEqual(['rec_1', 'rec_3']);
      expect(firstPass.tombstones).toHaveLength(1);
      expect(firstPass.tombstones[0].entityId).toBe('rec_2');

      // Second pass: stale device/cache tries to push rec_2 back without _DeletedAt at rev <= 4
      const secondPass = SyncConflicts.applyDeltaWithTombstones(
        'receipts',
        firstPass.records,
        {
          upserts: [{ id: 'rec_2', receiptNumber: 'MT-2026-0002', status: 'قيد الفحص', _Rev: 3 }],
          tombstones: []
        },
        { tombstonesMap: firstPass.tombstones }
      );

      expect(secondPass.records.some(r => r.id === 'rec_2')).toBe(false);
      expect(secondPass.records.map(r => r.id)).toEqual(['rec_1', 'rec_3']);

      // Also verify soft-delete via _DeletedAt on sales collection
      const salesPass = SyncConflicts.applyDeltaWithTombstones(
        'sales',
        [{ ID: 'sal_10', Total: 1000 }, { ID: 'sal_11', Total: 500 }],
        {
          upserts: [{ ID: 'sal_10', Total: 1000, _DeletedAt: '2026-12-29T11:00:00.000Z', _Rev: 7 }],
          tombstones: []
        }
      );
      expect(salesPass.records.map(s => s.ID)).toEqual(['sal_11']);
      expect(SyncConflicts.isDeletedRecord({ ID: 'sal_10', _Rev: 6 }, salesPass.tombstones, 'sales')).toBe(true);
    });
  });

  describe('3. Causal Outbox DAG Ordering & 50-Op Single syncBatch Flush', () => {
    it('orders dependent operations causally (Customer -> Receipt -> Payment, Inventory -> Sale -> Journal)', () => {
      const unordered = [
        { id: '1', clientRef: 'ref_je', action: 'saveJournalEntry', causalSeq: 1 },
        { id: '2', clientRef: 'ref_pay', action: 'savePayment', causalSeq: 2 },
        { id: '3', clientRef: 'ref_sale', action: 'saveSale', causalSeq: 3 },
        { id: '4', clientRef: 'ref_rec', action: 'saveReceipt', causalSeq: 4 },
        { id: '5', clientRef: 'ref_inv', action: 'saveInventoryItem', causalSeq: 5 },
        { id: '6', clientRef: 'ref_cust', action: 'saveCustomer', causalSeq: 6 }
      ];

      const ordered = SyncEngineV3.sortOutboxCausally(unordered);
      const actions = ordered.map(o => o.action);

      expect(actions.indexOf('saveCustomer')).toBeLessThan(actions.indexOf('saveReceipt'));
      expect(actions.indexOf('saveReceipt')).toBeLessThan(actions.indexOf('savePayment'));
      expect(actions.indexOf('saveInventoryItem')).toBeLessThan(actions.indexOf('saveSale'));
      expect(actions.indexOf('saveSale')).toBeLessThan(actions.indexOf('saveJournalEntry'));
    });

    it('respects explicit dependsOn edges even when overriding default action priority', () => {
      const ops = [
        { id: 'a', clientRef: 'ref_cust', action: 'saveCustomer', causalSeq: 1, dependsOn: ['ref_pay'] },
        { id: 'b', clientRef: 'ref_pay', action: 'savePayment', causalSeq: 2 }
      ];
      const ordered = SyncEngineV3.sortOutboxCausally(ops);
      expect(ordered.map(o => o.clientRef)).toEqual(['ref_pay', 'ref_cust']);
    });

    it('bundles 50 eligible ops into a single syncBatch call with shared cashier attribution', async () => {
      const batchCalls = [];
      const mockTransport = {
        async syncBatch(req) {
          batchCalls.push(req);
          return {
            ok: true,
            apiVersion: '3.0.0',
            protocolVersion: 3,
            serverRev: 50,
            acks: req.ops.map((o, idx) => ({
              clientRef: o.clientRef,
              status: 'applied',
              serverRev: idx + 1
            })),
            deltas: {},
            hasMore: false
          };
        }
      };

      const mockState = {
        user: { name: 'admin', role: 'admin' },
        sessionToken: 'v2.valid_token',
        syncMeta: { protocolVersion: 3 },
        serverCapabilities: { syncV3: true },
        sales: [],
        inventory: [],
        journalEntries: []
      };

      await SyncEngineV3.init({
        transport: mockTransport,
        conflicts: SyncConflicts,
        state: mockState,
        autoPoll: false,
        enableLeaderElection: false,
        getSessionToken: () => mockState.sessionToken,
        getUser: () => mockState.user
      });

      // Enqueue 50 ops originally created by cashier_shift_1
      for (let i = 0; i < 50; i++) {
        const action = i % 3 === 0 ? 'saveJournalEntry' : (i % 3 === 1 ? 'saveSale' : 'saveInventoryItem');
        await SyncEngineV3.enqueue(action, { ID: `op_${i}`, Total: 100 + i }, {
          actorUser: 'cashier_shift_1',
          actorRole: 'cashier'
        });
      }

      const res = await SyncEngineV3.syncNow({ manual: true });
      expect(res.ok).toBe(true);
      expect(res.appliedCount).toBe(50);
      expect(batchCalls).toHaveLength(1);
      expect(batchCalls[0].ops).toHaveLength(50);

      // Verify causal order inside the single batch (all saveInventoryItem before saveSale before saveJournalEntry)
      const firstSaleIdx = batchCalls[0].ops.findIndex(o => o.action === 'saveSale');
      const lastInvIdx = batchCalls[0].ops.map(o => o.action).lastIndexOf('saveInventoryItem');
      const firstJeIdx = batchCalls[0].ops.findIndex(o => o.action === 'saveJournalEntry');
      const lastSaleIdx = batchCalls[0].ops.map(o => o.action).lastIndexOf('saveSale');
      expect(lastInvIdx).toBeLessThan(firstSaleIdx);
      expect(lastSaleIdx).toBeLessThan(firstJeIdx);

      // Verify shared cashier delegation attribution
      expect(batchCalls[0].ops[0].actorUser).toBe('cashier_shift_1');
      expect(batchCalls[0].ops[0].actorRole).toBe('cashier');
      expect(batchCalls[0].ops[0].delegatedBy).toBe('admin');
      expect(batchCalls[0].ops[0].delegatedByAdmin).toBe(true);
    });
  });

  describe('4. Record-Level Delta Merge (Does NOT Freeze Entire Table)', () => {
    it('merges incoming sales and inventory deltas for other records while preserving 1 unrelated pending local record', async () => {
      const mockState = {
        user: { name: 'cashier1', role: 'cashier' },
        sessionToken: 'v2.valid_token',
        syncMeta: { protocolVersion: 3 },
        serverCapabilities: { syncV3: true },
        sales: [
          { ID: 'sale_local_pending', Total: 350, CustomerName: 'عميل محلي', _Rev: 0 }
        ],
        inventory: [
          { ID: 'item_local_pending', Name: 'SSD 512GB', Quantity: 10, SellPrice: 1200, _Rev: 2 }
        ]
      };

      const mockTransport = {
        async syncBatch() {
          return {
            ok: true,
            protocolVersion: 3,
            serverRev: 15,
            acks: [],
            deltas: {
              sales: {
                upserts: [
                  { ID: 'sale_remote_2', Total: 800, CustomerName: 'عميل جهاز آخر', _Rev: 14 },
                  { ID: 'sale_remote_3', Total: 420, CustomerName: 'عميل ثالث', _Rev: 15 }
                ],
                tombstones: []
              },
              inventory: {
                upserts: [
                  { ID: 'item_remote_2', Name: 'RAM 16GB', Quantity: 25, SellPrice: 950, _Rev: 15 }
                ],
                tombstones: []
              }
            },
            hasMore: false
          };
        }
      };

      await SyncEngineV3.init({
        transport: mockTransport,
        conflicts: SyncConflicts,
        state: mockState,
        autoPoll: false,
        enableLeaderElection: false,
        getSessionToken: () => mockState.sessionToken,
        getUser: () => mockState.user
      });

      // Enqueue pending local ops that have nextRetryAt in the future (so they stay pending in outbox during delta pull)
      await SyncEngineV3.enqueue('saveSale', { ID: 'sale_local_pending', Total: 350 });
      await SyncEngineV3.enqueue('saveInventoryItem', { ID: 'item_local_pending', Name: 'SSD 512GB', Quantity: 10 });

      const res = await SyncEngineV3.syncNow({ manual: false });
      expect(res.ok).toBe(true);
      // Both sales and inventory received remote records despite pending local items!
      expect(mockState.sales.map(s => s.ID)).toEqual(['sale_local_pending', 'sale_remote_2', 'sale_remote_3']);
      expect(mockState.inventory.map(i => i.ID)).toEqual(['item_local_pending', 'item_remote_2']);
    });
  });

  describe('5. Provisional Document Numbering & Canonical Remapping on Ack', () => {
    it('generates collision-free PROV numbers offline in 07-state.js and preserves nextReceiptNumberLocal', () => {
      const { ctx } = createCoreVmHarness({ online: false, deviceId: 'dev_99a1b2' });
      const year = new Date().getFullYear();

      const p1 = ctx.generateProvisionalDocNumber('Receipt');
      const p2 = ctx.generateProvisionalDocNumber('Receipt');
      const inv1 = ctx.generateProvisionalDocNumber('Invoice');

      expect(p1).toBe(`MT-${year}-PROV-A1B2-0001`);
      expect(p2).toBe(`MT-${year}-PROV-A1B2-0002`);
      expect(inv1).toBe(`INV-${year}-PROV-A1B2-0001`);
      expect(ctx.isProvisionalDocNumber(p1)).toBe(true);

      // nextReceiptNumberLocal ignores provisional numbers and advances canonical sequence cleanly
      ctx.state.receipts = [
        { receiptNumber: `MT-${year}-0149` },
        { receiptNumber: p1 }
      ];
      expect(ctx.nextReceiptNumberLocal()).toBe(`MT-${year}-0150`);
    });

    it('remaps PROV- number to canonical server number across state, doc_aliases, and remaining outbox ops on ack', async () => {
      const provNum = 'MT-2026-PROV-A1B2-0001';
      const canonNum = 'MT-2026-0150';

      const mockState = {
        user: { name: 'cashier1', role: 'cashier' },
        sessionToken: 'v2.valid_token',
        syncMeta: { protocolVersion: 3 },
        serverCapabilities: { syncV3: true },
        selectedReceiptNum: provNum,
        receipts: [{ id: 'rec_prov_1', receiptNumber: provNum, cost: 400 }],
        payments: [{ ID: 'pay_1', receiptNumber: provNum, Amount: 200 }],
        journalEntries: [{ ID: 'je_1', ReferenceID: provNum, Description: `دفعة إيصال ${provNum}` }],
        invoices: [],
        sales: [],
        quotations: [],
        returns: []
      };

      const savedAliases = [];
      const mockTransport = {
        async syncBatch(req) {
          return {
            ok: true,
            protocolVersion: 3,
            serverRev: 21,
            acks: req.ops.map((op) => ({
              clientRef: op.clientRef,
              status: 'applied',
              serverRev: 21,
              canonicalId: 'rec_prov_1',
              provisionalNumber: op.provisionalNumber || '',
              canonicalNumber: op.provisionalNumber === provNum ? canonNum : ''
            })),
            deltas: {},
            hasMore: false
          };
        }
      };

      const remappedEvents = [];
      await SyncEngineV3.init({
        transport: mockTransport,
        conflicts: SyncConflicts,
        state: mockState,
        autoPoll: false,
        enableLeaderElection: false,
        getSessionToken: () => mockState.sessionToken,
        getUser: () => mockState.user
      });

      SyncEngineV3.subscribe((ev) => {
        if (ev.type === 'provisional_remapped') remappedEvents.push(ev);
      });

      await SyncEngineV3.enqueue('saveReceipt', {
        id: 'rec_prov_1',
        receiptNumber: provNum,
        cost: 400
      });

      const res = await SyncEngineV3.syncNow({ manual: true });
      expect(res.ok).toBe(true);
      expect(res.aliases).toHaveLength(1);
      expect(res.aliases[0].canonicalNumber).toBe(canonNum);

      // Verify state.* remapped everywhere
      expect(mockState.receipts[0].receiptNumber).toBe(canonNum);
      expect(mockState.payments[0].receiptNumber).toBe(canonNum);
      expect(mockState.journalEntries[0].ReferenceID).toBe(canonNum);
      expect(mockState.journalEntries[0].Description).toContain(canonNum);
      expect(mockState.selectedReceiptNum).toBe(canonNum);
      expect(remappedEvents).toHaveLength(1);
      expect(remappedEvents[0]).toMatchObject({ provisionalNumber: provNum, canonicalNumber: canonNum });
      expect(savedAliases).toHaveLength(0);
    });
  });

  describe('6. Adaptive Polling Interval & Legacy GAS v2 Fallback', () => {
    it('switches polling cadence between active (12s), idle (45s), and paused when hidden or offline', async () => {
      let online = true;
      let hidden = false;

      await SyncEngineV3.init({
        autoPoll: false,
        enableLeaderElection: false,
        isOnline: () => online,
        isDocumentHidden: () => hidden
      });

      // Active user -> 12s
      SyncEngineV3.markUserActivity();
      expect(SyncEngineV3.getEffectivePollIntervalMs()).toBe(12000);

      // Simulate user idle (>60s) -> 45s
      const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 75000);
      expect(SyncEngineV3.getEffectivePollIntervalMs()).toBe(45000);

      // User interacts again -> back to 12s
      SyncEngineV3.markUserActivity();
      expect(SyncEngineV3.getEffectivePollIntervalMs()).toBe(12000);
      nowSpy.mockRestore();

      // Hidden tab -> paused (null)
      hidden = true;
      expect(SyncEngineV3.getEffectivePollIntervalMs()).toBeNull();
      hidden = false;

      // Offline -> paused (null)
      online = false;
      expect(SyncEngineV3.getEffectivePollIntervalMs()).toBeNull();
    });

    it('falls back gracefully to legacy GAS v2 when protocolVersion < 3 without syncV3 capability', async () => {
      const legacySyncSpy = vi.fn().mockResolvedValue({ ok: true, legacy: true });
      const legacyBootstrapSpy = vi.fn().mockResolvedValue(true);
      const v3BatchSpy = vi.fn();

      const mockState = {
        user: { name: 'admin', role: 'admin' },
        sessionToken: 'v2.token',
        syncMeta: { protocolVersion: 2 },
        serverCapabilities: { signedTokens: true } // NO syncV3 capability
      };

      await SyncEngineV3.init({
        state: mockState,
        transport: { syncBatch: v3BatchSpy, bootstrapChunk: v3BatchSpy },
        syncLegacyV2: legacySyncSpy,
        fetchBootstrapV2: legacyBootstrapSpy,
        autoPoll: false,
        enableLeaderElection: false,
        getSessionToken: () => mockState.sessionToken
      });

      expect(SyncEngineV3.isSyncV3Supported()).toBe(false);

      const syncRes = await SyncEngineV3.syncNow({ manual: true });
      expect(syncRes.mode).toBe('v2-legacy');
      expect(legacySyncSpy).toHaveBeenCalledTimes(1);
      expect(v3BatchSpy).not.toHaveBeenCalled();

      const bootRes = await SyncEngineV3.runChunkedBootstrap();
      expect(bootRes.mode).toBe('v2-legacy');
      expect(legacyBootstrapSpy).toHaveBeenCalledTimes(1);
    });

    it('detects v3 support when protocolVersion is 2 with capabilities.syncV3 === true and runs chunked bootstrap', async () => {
      const progressEvents = [];
      const mockState = {
        user: { name: 'admin', role: 'admin' },
        sessionToken: 'v2.token',
        syncMeta: { protocolVersion: 2 },
        serverCapabilities: { syncV3: true },
        receipts: [],
        customers: []
      };

      const mockTransport = {
        async bootstrapChunk({ chunkIndex }) {
          if (chunkIndex === 0) {
            return {
              ok: true, chunkIndex: 0, totalChunks: 2, serverRev: 10, done: false,
              collections: { customers: [{ Name: 'عميل 1', Phone: '01000000001' }] }
            };
          }
          return {
            ok: true, chunkIndex: 1, totalChunks: 2, serverRev: 10, done: true,
            collections: { receipts: [{ id: 'r1', receiptNumber: 'MT-2026-0001', cost: 200 }] }
          };
        }
      };

      await SyncEngineV3.init({
        state: mockState,
        conflicts: SyncConflicts,
        transport: mockTransport,
        autoPoll: false,
        enableLeaderElection: false,
        getSessionToken: () => mockState.sessionToken
      });

      SyncEngineV3.subscribe((ev) => {
        if (ev.type === 'bootstrap_progress') progressEvents.push(ev);
      });

      expect(SyncEngineV3.isSyncV3Supported()).toBe(true);
      const res = await SyncEngineV3.runChunkedBootstrap();
      expect(res.ok).toBe(true);
      expect(res.mode).toBe('v3-chunked');
      expect(res.serverRev).toBe(10);
      expect(progressEvents.map(p => p.percent)).toEqual([50, 100]);
      expect(mockState.customers).toHaveLength(1);
      expect(mockState.receipts).toHaveLength(1);
    });
  });

  describe('7. Conflict Resolution Lifecycle & 02-api-sync.js Facade', () => {
    it('quarantines OCC conflict ack and resolves via server or local strategy', async () => {
      const mockState = {
        user: { name: 'admin', role: 'admin' },
        sessionToken: 'v2.token',
        syncMeta: { protocolVersion: 3 },
        serverCapabilities: { syncV3: true },
        receipts: [{ id: 'rec_9', cost: 450, _Rev: 2 }]
      };

      const mockTransport = {
        async syncBatch(req) {
          return {
            ok: true,
            protocolVersion: 3,
            serverRev: 4,
            acks: req.ops.map(op => ({
              clientRef: op.clientRef,
              status: 'conflict',
              serverRev: 4,
              serverRecord: { id: 'rec_9', cost: 600, _Rev: 4 }
            })),
            deltas: {},
            hasMore: false
          };
        }
      };

      await SyncEngineV3.init({
        state: mockState,
        conflicts: SyncConflicts,
        transport: mockTransport,
        autoPoll: false,
        enableLeaderElection: false,
        getSessionToken: () => mockState.sessionToken,
        getUser: () => mockState.user
      });

      await SyncEngineV3.enqueue('saveReceipt', { id: 'rec_9', cost: 450, _Rev: 2 });
      await SyncEngineV3.syncNow({ manual: true });

      const openConflicts = await SyncEngineV3.listConflicts('open');
      expect(openConflicts).toHaveLength(1);
      expect(openConflicts[0].hasFinancialConflict).toBe(true);

      // 'unresolved' alias returns the same open/non-resolved conflicts
      const unresolvedAlias = await SyncEngineV3.listConflicts('unresolved');
      expect(unresolvedAlias).toHaveLength(1);
      expect(unresolvedAlias[0].id).toBe(openConflicts[0].id);

      // Resolve choosing server record
      const resolved = await SyncEngineV3.resolveConflict(openConflicts[0].id, 'server');
      expect(resolved.ok).toBe(true);
      expect(mockState.receipts[0].cost).toBe(600);
      expect(await SyncEngineV3.listConflicts('open')).toHaveLength(0);
      expect(await SyncEngineV3.listConflicts('unresolved')).toHaveLength(0);
    });

    it('resolves conflict via local strategy by re-enqueuing upsert with serverRev as baseRev', async () => {
      const mockState = {
        user: { name: 'admin', role: 'admin' },
        sessionToken: 'v2.token',
        syncMeta: { protocolVersion: 3 },
        serverCapabilities: { syncV3: true },
        receipts: [{ id: 'rec_12', cost: 700, _Rev: 3 }]
      };

      const sentOpsHistory = [];
      const mockTransport = {
        async syncBatch(req) {
          sentOpsHistory.push(req.ops);
          if (sentOpsHistory.length === 1) {
            return {
              ok: true,
              protocolVersion: 3,
              serverRev: 5,
              acks: req.ops.map(op => ({
                clientRef: op.clientRef,
                status: 'conflict',
                serverRev: 5,
                serverRecord: { id: 'rec_12', cost: 550, _Rev: 5 }
              })),
              deltas: {},
              hasMore: false
            };
          }
          return {
            ok: true,
            protocolVersion: 3,
            serverRev: 6,
            acks: req.ops.map(op => ({ clientRef: op.clientRef, status: 'applied', serverRev: 6 })),
            deltas: {},
            hasMore: false
          };
        }
      };

      await SyncEngineV3.init({
        state: mockState,
        conflicts: SyncConflicts,
        transport: mockTransport,
        autoPoll: false,
        enableLeaderElection: false,
        getSessionToken: () => mockState.sessionToken,
        getUser: () => mockState.user
      });

      await SyncEngineV3.enqueue('saveReceipt', { id: 'rec_12', cost: 700, _Rev: 3 });
      await SyncEngineV3.syncNow({ manual: true });

      const open = await SyncEngineV3.listConflicts('open');
      expect(open).toHaveLength(1);

      const res = await SyncEngineV3.resolveConflict(open[0].id, 'local');
      expect(res.ok).toBe(true);
      expect(mockState.receipts[0].cost).toBe(700);

      // Next sync pushes local winner with baseRev === 5 (serverRev)
      await SyncEngineV3.syncNow({ manual: true });
      expect(sentOpsHistory).toHaveLength(2);
      expect(sentOpsHistory[1][0].baseRev).toBe(5);
      expect(sentOpsHistory[1][0].data.cost).toBe(700);
    });

    it('updates sync status pill with v3 Delta rev and conflict badge count', () => {
      const pill = {
        className: '',
        style: { borderColor: '', color: '' },
        innerHTML: '',
        title: '',
        onclick: null
      };
      const { ctx } = createCoreVmHarness({ online: true });
      ctx.document.querySelectorAll = () => [pill];
      ctx.state.sessionToken = 'v2.valid_token';

      // Mock SyncEngineV3 status with v3-delta connected & rev 42
      ctx.SyncEngineV3.getStatus = () => ({
        initialized: true,
        mode: 'v3-delta',
        online: true,
        syncing: false,
        serverRev: 42,
        pendingCount: 0,
        failedCount: 0,
        conflictCount: 0
      });
      ctx.updateSyncStatusPill();
      expect(pill.innerHTML).toContain('Delta');
      expect(pill.innerHTML).toContain('#42');

      // Now with 2 unresolved conflicts -> amber conflict badge
      ctx.SyncEngineV3.getStatus = () => ({
        initialized: true,
        mode: 'v3-delta',
        online: true,
        syncing: false,
        serverRev: 42,
        pendingCount: 1,
        failedCount: 0,
        conflictCount: 2
      });
      ctx.updateSyncStatusPill();
      expect(pill.innerHTML).toContain('2 تعارض');
      expect(pill.style.borderColor).toBe('var(--amber)');
    });

    it('rejects raw poisoned microerp_api_url without verified binding and accepts verified setApiUrl GAS URLs', () => {
      const poisonedGasUrl = 'https://script.google.com/macros/s/AKfycb_ATTACKER_EVIL_DEPLOYMENT_0001/exec';
      const customGasUrl = 'https://script.google.com/macros/s/AKfycbxCustomUserDeploymentId1234567890abcdef/exec';

      // 1. Raw poisoned localStorage key without matching microerp_api_url_verified MUST be rejected & purged
      const { ctx, localStorage } = createCoreVmHarness({
        initialStorage: { microerp_api_url: poisonedGasUrl }
      });
      expect(ctx.getApiUrl()).toBe(ctx.DEFAULT_API_URL);
      expect(localStorage.getItem('microerp_api_url')).toBeNull();
      expect(localStorage.getItem('microerp_api_url_verified')).toBeNull();

      // 2. Explicit setApiUrl({ verified: false }) for non-default URL is rejected
      const unverifiedRes = ctx.setApiUrl(customGasUrl, { verified: false });
      expect(unverifiedRes.ok).toBe(false);
      expect(ctx.getApiUrl()).toBe(ctx.DEFAULT_API_URL);

      // 3. Verified setApiUrl(url, { verified: true }) persists matching binding and is honored by getApiUrl()
      const verifiedRes = ctx.setApiUrl(customGasUrl, { verified: true, source: 'handshake' });
      expect(verifiedRes.ok).toBe(true);
      expect(ctx.getApiUrl()).toBe(customGasUrl);
      expect(JSON.parse(localStorage.getItem('microerp_api_url_verified')).url).toBe(customGasUrl);

      // 4. Non-GAS URL is rejected even with verified: true
      const badRes = ctx.setApiUrl('https://evil.example.com/exec', { verified: true });
      expect(badRes.ok).toBe(false);
      expect(ctx.getApiUrl()).toBe(customGasUrl);

      // 5. Tampering microerp_api_url after verification breaks binding -> falls back to DEFAULT_API_URL and purges both
      localStorage.setItem('microerp_api_url', poisonedGasUrl);
      expect(ctx.getApiUrl()).toBe(ctx.DEFAULT_API_URL);
      expect(localStorage.getItem('microerp_api_url')).toBeNull();
      expect(localStorage.getItem('microerp_api_url_verified')).toBeNull();
    });

    it('enforces NON_QUEUEABLE_ACTIONS blocklist and deep-scrubs nested secrets in both SyncEngineV3 and 02-api-sync', async () => {
      const blockedActions = [
        'login', 'logout', 'refreshSession', 'adminRecoveryReset', 'saveUser',
        'changeOwnPassword', 'resetUserPassword', 'setOwnPin', 'saveGeminiKey',
        'verifySupervisorPin', 'generateRecoveryCodes', 'importBackup',
        'exportBackup', 'setupOrUpgradeSchemaV3'
      ];

      await SyncEngineV3.init({
        autoPoll: false,
        enableLeaderElection: false
      });

      const { ctx } = createCoreVmHarness({ online: false });

      for (const action of blockedActions) {
        expect(await SyncEngineV3.enqueue(action, { any: 'val' })).toBeNull();
        expect(ctx.addToSyncQueue(action, { any: 'val' })).toBe(false);
        await expect(ctx.apiPost(action, { any: 'val' })).rejects.toThrow();
      }

      // Case-insensitive secret setting keys blocked
      for (const secretKey of ['gemini', 'GEMINI_CONFIG', 'myApiKey', 'webhook_secret', 'authToken']) {
        expect(await SyncEngineV3.enqueue('saveSetting', { key: secretKey, value: 'x' })).toBeNull();
        expect(ctx.addToSyncQueue('saveSetting', { key: secretKey, value: 'x' })).toBe(false);
        await expect(ctx.apiPost('saveSetting', { key: secretKey, value: 'x' })).rejects.toThrow();
      }
      expect(ctx.getSyncQueue()).toHaveLength(0);

      // Deep recursive secret scrubbing across nested objects & arrays
      const dirtyPayload = {
        ID: 'rec_clean_1',
        sessionToken: 'v2.secret_tok',
        refreshToken: 'rt_secret',
        Password: 'p1',
        password: 'p2',
        _cred: 'base64cred',
        serverHash: 'h1',
        apiKey: 'AIzaSecret',
        geminiApiKey: 'AIzaGem',
        Pin: '1234',
        pin: '5678',
        PinHash: 'ph1',
        pinHash: 'ph2',
        Salt: 's1',
        salt: 's2',
        AuthVersion: 2,
        currentPassword: 'cp',
        newPassword: 'np',
        tempPassword: 'tp',
        recoveryCode: 'RC-9999',
        data: {
          ID: 'rec_clean_1',
          cost: 250,
          nested: {
            note: 'safe note',
            apiKey: 'nested_secret',
            PinHash: 'nested_pin',
            items: [{ name: 'part', password: 'leak', recoveryCode: 'rc' }]
          }
        }
      };

      const savedV3 = await SyncEngineV3.enqueue('saveReceipt', dirtyPayload);
      expect(savedV3).not.toBeNull();
      const sV3 = JSON.stringify(savedV3.payload);
      for (const leaked of ['v2.secret_tok', 'rt_secret', 'base64cred', 'AIzaSecret', 'AIzaGem', 'nested_secret', 'nested_pin', 'RC-9999', 'leak']) {
        expect(sV3).not.toContain(leaked);
      }
      expect(savedV3.payload.data.nested.note).toBe('safe note');
      expect(savedV3.payload.data.nested.items[0].name).toBe('part');

      const savedLegacy = ctx.addToSyncQueue('saveReceipt', dirtyPayload);
      expect(savedLegacy).toBeTruthy();
      const sLegacy = JSON.stringify(ctx.getSyncQueue()[0].data);
      for (const leaked of ['v2.secret_tok', 'rt_secret', 'base64cred', 'AIzaSecret', 'AIzaGem', 'nested_secret', 'nested_pin', 'RC-9999', 'leak']) {
        expect(sLegacy).not.toContain(leaked);
      }
      expect(ctx.getSyncQueue()[0].data.data.nested.note).toBe('safe note');
    });
  });
});
