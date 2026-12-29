import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import FinanceEngine from '../app-modular/js/core/09-finance-engine.js';

const {
  round2,
  isBalancedEntry,
  computeTrialBalance,
  buildJournalIdempotencyKey,
  deduplicateJournalEntries,
  verifyLedgerIntegrityAfterSync,
  buildAdvanceDisbursementJournalLines,
  buildPayrollJournalLines
} = FinanceEngine;

const UTILS_PATH = path.join(process.cwd(), 'app-modular/js/core/03-utils-and-mappings.js');
const UTILS_CODE = fs.readFileSync(UTILS_PATH, 'utf8');

function createDefaultAccounts() {
  return [
    { Code: '1101', Name: 'الخزينة الرئيسية (النقدية)', Nature: 'مدين' },
    { Code: '1102', Name: 'البنك والحسابات الإلكترونية والمحافظ', Nature: 'مدين' },
    { Code: '1103', Name: 'العملاء والمدينون', Nature: 'مدين' },
    { Code: '1104', Name: 'مخزون البضائع وقطع الغيار', Nature: 'مدين' },
    { Code: '1105', Name: 'ضريبة القيمة المضافة القابلة للخصم (مدخلات)', Nature: 'مدين' },
    { Code: '1106', Name: 'سلف وعهد الموظفين', Nature: 'مدين' },
    { Code: '1107', Name: 'مشتريات الموظفين بالآجل', Nature: 'مدين' },
    { Code: '2101', Name: 'الموردون والدائنون', Nature: 'دائن' },
    { Code: '2102', Name: 'أمانات ومقدمات عملاء الصيانة', Nature: 'دائن' },
    { Code: '2104', Name: 'ضريبة القيمة المضافة المستحقة (مخرجات)', Nature: 'دائن' },
    { Code: '3101', Name: 'رأس المال', Nature: 'دائن' },
    { Code: '4101', Name: 'إيرادات خدمات صيانة وتصليح', Nature: 'دائن' },
    { Code: '4102', Name: 'إيرادات مبيعات بضائع وقطع غيار', Nature: 'دائن' },
    { Code: '4201', Name: 'إيرادات وأرباح متنوعة وزيادة الجرد', Nature: 'دائن' },
    { Code: '5102', Name: 'تكلفة البضاعة المباعة (POS)', Nature: 'مدين' },
    { Code: '5203', Name: 'رواتب ومكافآت الفنيين والموظفين', Nature: 'مدين' },
    { Code: '5208', Name: 'مصروفات تشغيلية أخرى وفروق الدرج', Nature: 'مدين' }
  ];
}

function loadUtilsContext(initialState = {}, options = {}) {
  let jeSeq = 0;
  let syncQueue = Array.isArray(options.syncQueue) ? options.syncQueue.slice() : [];
  const state = {
    user: { name: options.userName || 'كاشير 1', role: 'admin' },
    activeShift: { id: 'shift_01' },
    accounts: createDefaultAccounts(),
    receipts: [],
    customers: [],
    payments: [],
    inventory: [],
    sales: [],
    returns: [],
    quotations: [],
    purchases: [],
    purchaseReturns: [],
    suppliers: [],
    invoices: [],
    expenses: [],
    journalEntries: [],
    employeeAdvances: [],
    employeeAdvanceRepayments: [],
    payrollRuns: [],
    ...initialState
  };

  const context = {
    state,
    FinanceEngine,
    toEngDigits: FinanceEngine.toEngDigits,
    parseMoney: FinanceEngine.parseMoney,
    tryParseJsonArray: FinanceEngine.tryParseJsonArray,
    localDateStr: () => options.dateStr || '2026-10-15',
    localTimeStr: () => options.timeStr || '12:30:00',
    getNextJournalEntryNumber: () => {
      jeSeq += 1;
      return `JE-2026-${String(jeSeq).padStart(5, '0')}`;
    },
    getSyncQueue: () => syncQueue,
    saveSyncQueue: (q) => {
      syncQueue = Array.isArray(q) ? q : [];
    },
    setCache: () => {},
    recordAuditLog: () => {},
    saveCustomerRemote: async () => ({ ok: true }),
    invalidateAccountStatsCache: () => {},
    apiPost: async (action, payload) => ({ ok: true, queued: true, offline: true, action, payload }),
    apiGet: async () => [],
    recordAutoJournalEntry: async (description, refType, refId, lines) => {
      const totalDebit = round2(lines.reduce((s, l) => s + Number(l.Debit || 0), 0));
      const totalCredit = round2(lines.reduce((s, l) => s + Number(l.Credit || 0), 0));
      const entry = {
        ID: `je_${options.deviceTag || 'dev'}_${Date.now()}_${++jeSeq}`,
        EntryNumber: `JE-2026-${String(jeSeq).padStart(5, '0')}`,
        Date: options.dateStr || '2026-10-15',
        Description: description,
        ReferenceType: refType,
        ReferenceID: String(refId),
        IdempotencyKey: buildJournalIdempotencyKey(refType, refId),
        Lines: lines,
        LinesJSON: JSON.stringify(lines),
        TotalDebit: totalDebit,
        TotalCredit: totalCredit,
        By: state.user ? state.user.name : 'نظام',
        _DeviceId: options.deviceTag || 'dev_default'
      };
      state.journalEntries.push(entry);
      return entry;
    },
    console: { log: () => {}, info: () => {}, warn: () => {}, error: () => {} }
  };

  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(UTILS_CODE, context);
  return context;
}

describe('Sync v3 Accounting Integrity & Zero-Loss Mapping Engine', () => {
  describe('1. receiptToRow / rowToReceipt Sync v3 & Refund Metadata Preservation', () => {
    it('preserves RefundMethod, RefundReason, _Rev, _UpdatedAt, _DeletedAt, and _DeviceId across round-trip', () => {
      const ctx = loadUtilsContext();
      const internalReceipt = {
        id: 'rec_777',
        receiptNumber: 'MT-2026-0777',
        date: '2026-10-14',
        time: '11:15 ص',
        customer: { title: 'أستاذ', name: 'كريم سمير', phone: '01012345678', email: 'karim@example.com' },
        device: { category: 'لابتوب', brand: 'Dell', model: 'XPS 13', accessories: 'شاحن', password: '' },
        faults: ['تغيير بطارية'],
        technician: 'محمود',
        cost: 1200,
        deposit: 500,
        refunded: 500,
        refundMethod: 'فودافون كاش',
        refundReason: 'تعذر توفر القطعة الأصلية',
        partsCost: 0,
        status: 'ملغي',
        paid: false,
        updatedAt: '2026-10-14T14:20:00.000Z',
        _Rev: 9,
        _UpdatedAt: '2026-10-14T14:20:00.000Z',
        _DeletedAt: '2026-10-14T15:00:00.000Z',
        _DeviceId: 'dev_cashier_A'
      };

      const sheetRow = ctx.receiptToRow(internalReceipt);
      expect(sheetRow.RefundMethod).toBe('فودافون كاش');
      expect(sheetRow.RefundReason).toBe('تعذر توفر القطعة الأصلية');
      expect(sheetRow._Rev).toBe(9);
      expect(sheetRow._UpdatedAt).toBe('2026-10-14T14:20:00.000Z');
      expect(sheetRow._DeletedAt).toBe('2026-10-14T15:00:00.000Z');
      expect(sheetRow._DeviceId).toBe('dev_cashier_A');

      const restored = ctx.rowToReceipt(sheetRow);
      expect(restored.refundMethod).toBe('فودافون كاش');
      expect(restored.RefundMethod).toBe('فودافون كاش');
      expect(restored.refundReason).toBe('تعذر توفر القطعة الأصلية');
      expect(restored.RefundReason).toBe('تعذر توفر القطعة الأصلية');
      expect(restored._Rev).toBe(9);
      expect(restored._UpdatedAt).toBe('2026-10-14T14:20:00.000Z');
      expect(restored._DeletedAt).toBe('2026-10-14T15:00:00.000Z');
      expect(restored._DeviceId).toBe('dev_cashier_A');
    });

    it('remains 100% backward-compatible with legacy rows lacking Sync v3 and Refund fields', () => {
      const ctx = loadUtilsContext();
      const legacyRow = {
        ID: 'rec_legacy_1',
        ReceiptNumber: 'MT-2025-0042',
        Date: '2025-05-01',
        CustomerName: 'عميل قديم',
        CustomerPhone: '01200001111',
        Cost: 300,
        Deposit: 100,
        Status: 'قيد الفحص'
      };

      const mapped = ctx.rowToReceipt(legacyRow);
      expect(mapped.id).toBe('rec_legacy_1');
      expect(mapped.receiptNumber).toBe('MT-2025-0042');
      expect(mapped.refundMethod).toBe('');
      expect(mapped.refundReason).toBe('');
      expect(mapped._Rev).toBe(0);
      expect(mapped._DeletedAt).toBe('');
      expect(mapped._DeviceId).toBe('');
    });
  });

  describe('2. mergeCloudReceiptsWithLocal Tombstone & Zero Zombie Resurrection', () => {
    it('blocks Zombie Resurrection when receipt is in a tombstone Set or Map (including collection-prefixed keys)', () => {
      const ctx = loadUtilsContext();
      const localReceipts = [
        { id: 'rec_101', receiptNumber: 'MT-2026-0101', status: 'مكتمل', _localModifiedAt: Date.now() },
        { id: 'rec_102', receiptNumber: 'MT-2026-0102', status: 'قيد الفحص', _localModifiedAt: Date.now() },
        { id: 'rec_103', receiptNumber: 'MT-2026-0103', status: 'الصيانة' }
      ];
      const cloudReceipts = [
        { id: 'rec_101', receiptNumber: 'MT-2026-0101', status: 'مكتمل' },
        { id: 'rec_103', receiptNumber: 'MT-2026-0103', status: 'الصيانة' }
      ];

      // Tombstone Set blocks rec_102 (even though it was local-only with _localModifiedAt)
      const mergedWithSet = ctx.mergeCloudReceiptsWithLocal(
        cloudReceipts,
        localReceipts,
        new Set(['rec_102'])
      );
      expect(mergedWithSet.map(r => r.id)).toEqual(['rec_101', 'rec_103']);

      // Tombstone Map with composite key `receipts::rec_101` blocks rec_101 from BOTH cloud & local
      const tombMap = new Map([
        ['receipts::rec_101', { deletedAt: '2026-10-15T10:00:00.000Z', rev: 12 }],
        ['receipts::rec_102', { deletedAt: '2026-10-15T10:05:00.000Z', rev: 13 }]
      ]);
      const mergedWithMap = ctx.mergeCloudReceiptsWithLocal(cloudReceipts, localReceipts, tombMap);
      expect(mergedWithMap.map(r => r.id)).toEqual(['rec_103']);
    });

    it('never resurrects a receipt marked with _DeletedAt on cloud or local, even if local has a tracked stub with a different id', () => {
      const ctx = loadUtilsContext();
      const cloudReceipts = [
        { id: 'rec_205', receiptNumber: 'MT-2026-0205', status: 'ملغي', _DeletedAt: '2026-10-15T09:00:00.000Z', _Rev: 7 },
        { id: 'rec_206', receiptNumber: 'MT-2026-0206', status: 'مكتمل', _Rev: 3 }
      ];
      const localReceipts = [
        { id: 'r_sync_MT_2026_0205', receiptNumber: 'MT-2026-0205', status: 'قيد الفحص', _localModifiedAt: Date.now() },
        { id: 'rec_206', receiptNumber: 'MT-2026-0206', status: 'مكتمل', _Rev: 3 },
        { id: 'rec_207', receiptNumber: 'MT-2026-0207', status: 'قيد الفحص', _DeletedAt: '2026-10-15T09:10:00.000Z' }
      ];

      const merged = ctx.mergeCloudReceiptsWithLocal(cloudReceipts, localReceipts);
      expect(merged).toHaveLength(1);
      expect(merged[0].id).toBe('rec_206');

      // Also filter _DeletedAt when localReceipts is empty
      const mergedEmptyLocal = ctx.mergeCloudReceiptsWithLocal(cloudReceipts, []);
      expect(mergedEmptyLocal).toHaveLength(1);
      expect(mergedEmptyLocal[0].id).toBe('rec_206');
    });

    it('respects _Rev and _UpdatedAt while merging non-conflicting cloud fields cleanly', () => {
      const ctx = loadUtilsContext();
      const staleCloud = [
        {
          id: 'rec_301',
          receiptNumber: 'MT-2026-0301',
          status: 'قيد الفحص',
          technician: 'أحمد فني',
          time: '10:00 ص',
          customer: { name: 'عماد', phone: '01155556666' },
          _Rev: 4,
          _UpdatedAt: '2026-10-15T08:00:00.000Z'
        },
        {
          id: 'rec_302',
          receiptNumber: 'MT-2026-0302',
          status: 'تم التسليم',
          _Rev: 8,
          _UpdatedAt: '2026-10-15T11:00:00.000Z'
        }
      ];
      const local = [
        {
          id: 'rec_301',
          receiptNumber: 'MT-2026-0301',
          status: 'مكتمل',
          technician: '',
          customer: { name: 'عماد', phone: '' },
          refundMethod: 'نقدي (كاش)',
          refundReason: 'خصم تسوية',
          _Rev: 6,
          _UpdatedAt: '2026-10-15T09:30:00.000Z'
        },
        {
          id: 'rec_302',
          receiptNumber: 'MT-2026-0302',
          status: 'الصيانة',
          _Rev: 5,
          _UpdatedAt: '2026-10-15T08:30:00.000Z'
        }
      ];

      const merged = ctx.mergeCloudReceiptsWithLocal(staleCloud, local);
      const r301 = merged.find(r => r.id === 'rec_301');
      const r302 = merged.find(r => r.id === 'rec_302');

      // rec_301: local has higher _Rev (6 > 4) so status='مكتمل' wins while phone/technician/time are preserved from cloud
      expect(r301.status).toBe('مكتمل');
      expect(r301.customer.phone).toBe('01155556666');
      expect(r301.technician).toBe('أحمد فني');
      expect(r301.time).toBe('10:00 ص');
      expect(r301.RefundMethod).toBe('نقدي (كاش)');
      expect(r301._Rev).toBe(6);

      // rec_302: cloud has higher _Rev (8 > 5) and no local pending lock -> cloud wins
      expect(r302.status).toBe('تم التسليم');
      expect(r302._Rev).toBe(8);
    });
  });

  describe('3. remapProvisionalReferencesInState Atomic Remapping', () => {
    it('remaps provisional numbers across all 7 collections without creating duplicates', () => {
      const ctx = loadUtilsContext();
      const provRec = 'MT-2026-PROV-A1B2-0001';
      const canonRec = 'MT-2026-0150';
      const provInv = 'INV-2026-PROV-C3D4-0009';
      const canonInv = 'INV-2026-0099';

      const appState = {
        receipts: [
          { id: 'rec_001', receiptNumber: provRec, status: 'قيد الفحص', cost: 600, _Rev: 1 },
          // Concurrent canonical cloud copy that must collapse without duplication
          { id: 'rec_001', receiptNumber: canonRec, status: 'قيد الفحص', cost: 600, _Rev: 2 }
        ],
        invoices: [
          { ID: 'inv_001', InvoiceNumber: provInv, ReferenceID: provRec, Notes: `فاتورة مرتبطة بـ ${provRec}` }
        ],
        payments: [
          { ID: 'pay_001', ReceiptID: provRec, Amount: 250, Note: `مقدم إيصال #${provRec}` }
        ],
        journalEntries: [
          {
            ID: 'je_pay_001',
            ReferenceType: 'Receipt_Payment',
            ReferenceID: provRec,
            IdempotencyKey: buildJournalIdempotencyKey('Receipt_Payment', provRec),
            Description: `تحصيل دفعة إيصال #${provRec}`,
            Lines: [
              { AccountCode: '1101', Debit: 250, Credit: 0, Notes: `تحصيل نقدي #${provRec}` },
              { AccountCode: '2102', Debit: 0, Credit: 250, Notes: `مقدم إيصال #${provRec}` }
            ],
            LinesJSON: JSON.stringify([
              { AccountCode: '1101', Debit: 250, Credit: 0, Notes: `تحصيل نقدي #${provRec}` },
              { AccountCode: '2102', Debit: 0, Credit: 250, Notes: `مقدم إيصال #${provRec}` }
            ])
          },
          // Duplicate synced canonical journal entry that must collapse
          {
            ID: 'je_pay_001_cloud',
            ReferenceType: 'Receipt_Payment',
            ReferenceID: canonRec,
            IdempotencyKey: buildJournalIdempotencyKey('Receipt_Payment', canonRec),
            Description: `تحصيل دفعة إيصال #${canonRec}`,
            Lines: [
              { AccountCode: '1101', Debit: 250, Credit: 0, Notes: `تحصيل نقدي #${canonRec}` },
              { AccountCode: '2102', Debit: 0, Credit: 250, Notes: `مقدم إيصال #${canonRec}` }
            ],
            _Rev: 3
          }
        ],
        sales: [
          { ID: 'sale_001', InvoiceNumber: provInv, Notes: `مرتبط بـ ${provInv}` }
        ],
        quotations: [
          { ID: 'quo_001', InvoiceNumber: provInv, ReceiptNumber: provRec }
        ],
        returns: [
          { ID: 'ret_001', InvoiceNumber: provInv, ReceiptNumber: provRec, Notes: `مرتجع ${provInv}` }
        ]
      };

      const res = ctx.window.remapProvisionalReferencesInState(appState, [
        { provisionalNumber: provRec, canonicalNumber: canonRec, entityId: 'rec_001' },
        { provisionalNumber: provInv, canonicalNumber: canonInv, entityId: 'inv_001' }
      ]);

      expect(res.ok).toBe(true);
      expect(res.updatedCount).toBeGreaterThan(0);
      expect(appState.receipts).toHaveLength(1);
      expect(appState.receipts[0].receiptNumber).toBe(canonRec);
      expect(appState.receipts[0]._Rev).toBe(2);

      expect(appState.invoices[0].InvoiceNumber).toBe(canonInv);
      expect(appState.invoices[0].ReferenceID).toBe(canonRec);
      expect(appState.invoices[0].Notes).toContain(canonRec);

      expect(appState.payments[0].ReceiptID).toBe(canonRec);
      expect(appState.payments[0].Note).toContain(canonRec);

      expect(appState.journalEntries).toHaveLength(1);
      expect(appState.journalEntries[0].ReferenceID).toBe(canonRec);
      expect(appState.journalEntries[0].IdempotencyKey).toBe(buildJournalIdempotencyKey('Receipt_Payment', canonRec));
      expect(appState.journalEntries[0].Description).toContain(canonRec);
      expect(appState.journalEntries[0].Lines[0].Notes).toContain(canonRec);

      expect(appState.sales[0].InvoiceNumber).toBe(canonInv);
      expect(appState.quotations[0].InvoiceNumber).toBe(canonInv);
      expect(appState.quotations[0].ReceiptNumber).toBe(canonRec);
      expect(appState.returns[0].InvoiceNumber).toBe(canonInv);
      expect(appState.returns[0].ReceiptNumber).toBe(canonRec);
    });

    it('supports Map input for aliases', () => {
      const ctx = loadUtilsContext();
      const appState = {
        receipts: [{ id: 'rec_m1', receiptNumber: 'MT-2026-PROV-9999-0001' }],
        payments: [{ ID: 'p_m1', ReceiptID: 'MT-2026-PROV-9999-0001', Amount: 100 }]
      };
      const aliasMap = new Map([
        ['MT-2026-PROV-9999-0001', 'MT-2026-0400']
      ]);
      ctx.remapProvisionalReferencesInState(appState, aliasMap);
      expect(appState.receipts[0].receiptNumber).toBe('MT-2026-0400');
      expect(appState.payments[0].ReceiptID).toBe('MT-2026-0400');
    });
  });

  describe('4. Journal Idempotency, Safe Deduplication & Post-Sync Ledger Verification', () => {
    it('builds deterministic normalized idempotency keys across casing, whitespace, hyphens, and Arabic digits', () => {
      const k1 = buildJournalIdempotencyKey('POS_Sale', 'sale_105');
      const k2 = buildJournalIdempotencyKey('pos-sale', '  SALE_١٠٥  ');
      const k3 = buildJournalIdempotencyKey('pos sale', 'sale_105', 'cogs');

      expect(k1).toBe('JE::POS_SALE::SALE_105');
      expect(k2).toBe(k1);
      expect(k3).toBe('JE::POS_SALE::SALE_105::COGS');
      expect(buildJournalIdempotencyKey('Manual', '')).toBe('');
    });

    it('deduplicates exact retries while preserving distinct adjustments, reversals, and manual entries', () => {
      const entries = [
        // Exact duplicate pair (retry from offline queue)
        {
          ID: 'je_1',
          ReferenceType: 'POS_Sale',
          ReferenceID: 'sale_10',
          IdempotencyKey: buildJournalIdempotencyKey('POS_Sale', 'sale_10'),
          Lines: [
            { AccountCode: '1101', Debit: 500, Credit: 0 },
            { AccountCode: '4102', Debit: 0, Credit: 500 }
          ],
          _Rev: 1
        },
        {
          ID: 'je_1_retry',
          ReferenceType: 'pos-sale',
          ReferenceID: 'SALE_10',
          LinesJSON: JSON.stringify([
            { AccountCode: '1101', Debit: 500, Credit: 0 },
            { AccountCode: '4102', Debit: 0, Credit: 500 }
          ]),
          _Rev: 2
        },
        // Valid reversal (different ReferenceType: Invoice vs Invoice_Void)
        {
          ID: 'je_inv_1',
          ReferenceType: 'Invoice',
          ReferenceID: 'inv_55',
          Lines: [
            { AccountCode: '1103', Debit: 1000, Credit: 0 },
            { AccountCode: '4102', Debit: 0, Credit: 1000 }
          ]
        },
        {
          ID: 'je_inv_1_void',
          ReferenceType: 'Invoice_Void',
          ReferenceID: 'inv_55',
          Lines: [
            { AccountCode: '4102', Debit: 1000, Credit: 0 },
            { AccountCode: '1103', Debit: 0, Credit: 1000 }
          ]
        },
        // Two distinct adjustments for the same invoice (different amounts/lines)
        {
          ID: 'je_adj_1',
          ReferenceType: 'Invoice_Adjustment',
          ReferenceID: 'inv_55',
          Lines: [
            { AccountCode: '1103', Debit: 150, Credit: 0 },
            { AccountCode: '4102', Debit: 0, Credit: 150 }
          ]
        },
        {
          ID: 'je_adj_2',
          ReferenceType: 'Invoice_Adjustment',
          ReferenceID: 'inv_55',
          Lines: [
            { AccountCode: '4102', Debit: 50, Credit: 0 },
            { AccountCode: '1103', Debit: 0, Credit: 50 }
          ]
        },
        // Two distinct manual entries with empty ReferenceID
        {
          ID: 'je_manual_1',
          ReferenceType: 'Manual',
          ReferenceID: '',
          Lines: [
            { AccountCode: '5208', Debit: 75, Credit: 0 },
            { AccountCode: '1101', Debit: 0, Credit: 75 }
          ]
        },
        {
          ID: 'je_manual_2',
          ReferenceType: 'Manual',
          ReferenceID: '',
          Lines: [
            { AccountCode: '5208', Debit: 75, Credit: 0 },
            { AccountCode: '1101', Debit: 0, Credit: 75 }
          ]
        }
      ];

      const deduped = deduplicateJournalEntries(entries);
      expect(deduped).toHaveLength(7);
      // Higher _Rev winner retained for sale_10
      const saleEntry = deduped.find(e => e.ReferenceID.toUpperCase() === 'SALE_10');
      expect(saleEntry._Rev).toBe(2);
      // Reversal, both adjustments, and both manual entries preserved
      expect(deduped.some(e => e.ID === 'je_inv_1')).toBe(true);
      expect(deduped.some(e => e.ID === 'je_inv_1_void')).toBe(true);
      expect(deduped.some(e => e.ID === 'je_adj_1')).toBe(true);
      expect(deduped.some(e => e.ID === 'je_adj_2')).toBe(true);
      expect(deduped.some(e => e.ID === 'je_manual_1')).toBe(true);
      expect(deduped.some(e => e.ID === 'je_manual_2')).toBe(true);
    });

    it('detects unbalanced entries, duplicate ReferenceType+ReferenceID postings, and corrupted WAC items', () => {
      const badState = {
        accounts: createDefaultAccounts(),
        journalEntries: [
          {
            ID: 'je_unbal',
            ReferenceType: 'POS_Sale',
            ReferenceID: 'sale_bad',
            Lines: [
              { AccountCode: '1101', Debit: 1000, Credit: 0 },
              { AccountCode: '4102', Debit: 0, Credit: 920 }
            ]
          },
          {
            ID: 'je_dup_a',
            ReferenceType: 'Purchase',
            ReferenceID: 'pur_77',
            Lines: [
              { AccountCode: '1104', Debit: 400, Credit: 0 },
              { AccountCode: '1101', Debit: 0, Credit: 400 }
            ]
          },
          {
            ID: 'je_dup_b',
            ReferenceType: 'Purchase',
            ReferenceID: 'pur_77',
            Lines: [
              { AccountCode: '1104', Debit: 400, Credit: 0 },
              { AccountCode: '1101', Debit: 0, Credit: 400 }
            ]
          }
        ],
        inventory: [
          { ID: 'inv_ok', Name: 'شاحن أصلي', Quantity: 5, PurchasePrice: 250 },
          { ID: 'inv_neg', Name: 'كابل سالب', Quantity: 2, PurchasePrice: -15 },
          { ID: 'inv_nan', Name: 'شاشة تالفة', Quantity: 1, PurchasePrice: Number.NaN },
          { ID: 'inv_inf', Name: 'بطارية', Quantity: 1, PurchasePrice: Number.POSITIVE_INFINITY }
        ]
      };

      const audit = verifyLedgerIntegrityAfterSync(badState);
      expect(audit.ok).toBe(false);
      expect(audit.isBalanced).toBe(false);
      expect(audit.difference).toBe(80);
      expect(audit.unbalancedEntries).toHaveLength(1);
      expect(audit.unbalancedEntries[0].id).toBe('je_unbal');
      expect(audit.duplicateRefs).toHaveLength(1);
      expect(audit.duplicateRefs[0].referenceId).toBe('pur_77');
      expect(audit.invalidWacItems).toHaveLength(3);
      expect(audit.invalidWacItems.map(i => i.id)).toEqual(['inv_neg', 'inv_nan', 'inv_inf']);
    });
  });

  describe('5. Full Two-Device Offline Chaos Simulation (E2E Sync v3 Integrity)', () => {
    it('maintains 0.00 trial balance difference, exact negative-stock WAC, zero duplicates, and zero zombies across two offline devices', async () => {
      const seedInventory = () => ([
        { ID: 'inv_screen', Name: 'شاشة لابتوب 15.6', Quantity: 10, PurchasePrice: 500, SellPrice: 1000 },
        { ID: 'inv_cable', Name: 'كابل شحن Type-C', Quantity: -2, PurchasePrice: 20, SellPrice: 80 }
      ]);

      // --- Device A & Device B boot from the same baseline snapshot and go OFFLINE ---
      const devA = loadUtilsContext(
        {
          inventory: seedInventory(),
          customers: [{ name: 'شركة النور', phone: '01099887766', Debt: 0 }],
          receipts: [
            { id: 'rec_tombstoned_99', receiptNumber: 'MT-2026-0099', status: 'قيد الفحص', cost: 200, _Rev: 1 }
          ]
        },
        { deviceTag: 'dev_A', userName: 'كاشير أ', dateStr: '2026-10-15' }
      );

      const devB = loadUtilsContext(
        {
          inventory: seedInventory(),
          suppliers: [{ ID: 'sup_1', Name: 'مورد الخليج', Debt: 0 }],
          users: [{ Name: 'أحمد فني', Salary: 6000, PurchasesCreditLimit: 2000 }]
        },
        { deviceTag: 'dev_B', userName: 'محاسب ب', dateStr: '2026-10-15' }
      );

      // ================= DEVICE A (OFFLINE OPERATIONS) =================
      // A1. Split POS Sale with 14% VAT, cash tendered with change due, electronic split, AND customer credit remainder:
      // Net = 1,000, 14% VAT = 140, Grand Total = 1,140 EGP.
      // Tendered: 500 Cash with 100 ChangeDue -> net cash collected = 400 EGP + InstaPay 300 EGP -> 440 EGP remains on Credit (1103).
      // COGS = 1 * 500 = 500 EGP.
      const saleItems = [{ itemId: 'inv_screen', name: 'شاشة لابتوب 15.6', qty: 1, price: 1000, purchasePrice: 500, costAtSale: 500 }];
      const splits = [
        { methodId: 'cash', methodName: 'نقدي', amount: 400 },
        { methodId: 'instapay', methodName: 'انستاباي', amount: 300 }
      ];
      const saleRes = await devA.saveSaleRemote(
        'شاشة لابتوب 15.6 × 1',
        JSON.stringify(saleItems),
        1140,
        'شركة النور',
        '01099887766',
        'متعدد',
        800, // 500 cash tendered + 300 instapay
        saleItems,
        140,
        100, // 100 change due -> net paid = 700, credit = 440
        splits,
        false,
        { id: 'sale_devA_001' }
      );
      expect(saleRes.sale.ID).toBe('sale_devA_001');
      // Attach deterministic idempotency key to Device A's sale journal
      const saleJe = devA.state.journalEntries.find(e => e.ReferenceID === 'sale_devA_001');
      expect(saleJe).toBeDefined();
      saleJe.IdempotencyKey = buildJournalIdempotencyKey('POS_Sale', 'sale_devA_001');
      expect(isBalancedEntry(saleJe.Lines)).toBe(true);
      expect(saleJe.Lines.some(l => l.AccountCode === '1101' && l.Debit === 400)).toBe(true);
      expect(saleJe.Lines.some(l => l.AccountCode === '1102' && l.Debit === 300)).toBe(true);
      expect(saleJe.Lines.some(l => l.AccountCode === '1103' && l.Debit === 440)).toBe(true);
      expect(saleJe.Lines.some(l => l.AccountCode === '4102' && l.Credit === 1000)).toBe(true);
      expect(saleJe.Lines.some(l => l.AccountCode === '2104' && l.Credit === 140)).toBe(true);
      expect(saleJe.Lines.some(l => l.AccountCode === '5102' && l.Debit === 500)).toBe(true);
      expect(saleJe.Lines.some(l => l.AccountCode === '1104' && l.Credit === 500)).toBe(true);

      // A2. 14% VAT POS Return: Return half value (Net 500 + 14% VAT 70 = 570 Cash refund) + COGS 250 back to 1104
      devA.state.returns.push({
        ID: 'ret_devA_001',
        SaleID: 'sale_devA_001',
        CustomerName: 'شركة النور',
        RefundAmount: 570,
        TaxAmount: 70,
        RefundMethod: 'نقدي'
      });
      await devA.recordAutoJournalEntry(
        'مرتجع مبيعات POS مع عكس ضريبة المخرجات 14%',
        'POS_Return',
        'ret_devA_001',
        [
          { AccountCode: '4102', Debit: 500, Credit: 0, Notes: 'عكس صافي إيراد مبيعات' },
          { AccountCode: '2104', Debit: 70, Credit: 0, Notes: 'عكس ضريبة القيمة المضافة 14%' },
          { AccountCode: '1101', Debit: 0, Credit: 570, Notes: 'رد نقدي للعميل' },
          { AccountCode: '1104', Debit: 250, Credit: 0, Notes: 'إرجاع البضاعة للمخزون' },
          { AccountCode: '5102', Debit: 0, Credit: 250, Notes: 'عكس تكلفة البضاعة المباعة' }
        ]
      );

      // A3. Offline Maintenance Receipt with Provisional Number MT-2026-PROV-A1B2-0001 + Deposit Payment + Journal
      const provNum = 'MT-2026-PROV-A1B2-0001';
      const canonNum = 'MT-2026-0150';
      const offlineReceipt = {
        id: 'rec_devA_001',
        receiptNumber: provNum,
        date: '2026-10-15',
        customer: { title: 'مهندس', name: 'طارق حسن', phone: '01233445566' },
        device: { category: 'لابتوب', brand: 'HP', model: 'EliteBook' },
        faults: ['صيانة بوردة'],
        cost: 800,
        deposit: 300,
        status: 'قيد الفحص',
        _Rev: 1,
        _DeviceId: 'dev_A'
      };
      devA.state.receipts.push(offlineReceipt);
      await devA.savePaymentRemote(provNum, 300, `مقدم صيانة إيصال #${provNum}`, 'نقدي (كاش)');
      // Also post a receipt-referenced journal entry explicitly referencing the provisional number
      await devA.recordAutoJournalEntry(
        `تسليم وإثبات إيراد إيصال صيانة #${provNum}`,
        'Receipt_Delivery',
        provNum,
        [
          { AccountCode: '2102', Debit: 300, Credit: 0, Notes: `تسوية مقدم إيصال #${provNum}` },
          { AccountCode: '1103', Debit: 500, Credit: 0, Notes: `متبقي عميل إيصال #${provNum}` },
          { AccountCode: '4101', Debit: 0, Credit: 800, Notes: `إيراد صيانة إيصال #${provNum}` }
        ]
      );

      // ================= DEVICE B (OFFLINE OPERATIONS) =================
      // B1. Purchase into NEGATIVE stock item (`inv_cable`: prior qty = -2, prior cost = 20).
      // Buying 5 units @ 40 EGP = 200 net + 14% Input VAT (28 EGP) = 228 EGP total (128 cash, 100 supplier credit).
      // Correct WAC rule (ACC-03): when oldQty <= 0, new WAC MUST equal newCost (40), NOT (5*40)/3 = 66.67!
      await devB.savePurchaseRemote(
        {
          ID: 'pur_devB_001',
          Supplier: 'مورد الخليج',
          SupplierID: 'sup_1',
          ItemsSummary: 'كابل شحن Type-C × 5',
          Total: 228,
          TaxAmount: 28,
          AmountPaid: 128,
          PaymentMethod: 'نقدي'
        },
        [{ itemId: 'inv_cable', qty: 5, purchasePrice: 40 }]
      );
      const cableAfterPurchase = devB.state.inventory.find(i => i.ID === 'inv_cable');
      expect(cableAfterPurchase.Quantity).toBe(3); // -2 + 5
      expect(cableAfterPurchase.PurchasePrice).toBe(40); // Exact non-distorted WAC!

      // B2. Employee Advance (1,500 EGP Cash) + Monthly Payroll Run deducting the 1,500 advance
      const advLines = buildAdvanceDisbursementJournalLines({
        employeeName: 'أحمد فني',
        amount: 1500,
        paymentMethod: 'نقدي (الخزينة)'
      });
      await devB.recordAutoJournalEntry('صرف سلفة موظف - أحمد فني', 'Employee_Advance', 'adv_devB_001', advLines);

      const payrollLines = buildPayrollJournalLines({
        month: '2026-10',
        totalGross: 6000,
        totalAdvancesDeducted: 1500,
        totalPurchasesDeducted: 0,
        totalPenalties: 100,
        totalNetPaid: 4400,
        paymentMethod: 'نقدي (الخزينة)'
      });
      await devB.recordAutoJournalEntry('مسير رواتب أكتوبر 2026', 'Payroll_Run', 'payrun_2026_10', payrollLines);

      // ================= SYNC MERGE + PROVISIONAL REMAP + DUPLICATE RETRY CHAOS =================
      const tombstones = new Set(['rec_tombstoned_99']);
      const cloudReceiptsAfterSync = [
        // Canonical receipt returned from server ack
        { ...offlineReceipt, receiptNumber: canonNum, _Rev: 2 },
        // Tombstoned receipt from cloud
        { id: 'rec_tombstoned_99', receiptNumber: 'MT-2026-0099', status: 'ملغي', _DeletedAt: '2026-10-15T12:00:00.000Z', _Rev: 2 }
      ];

      const mergedReceipts = devA.mergeCloudReceiptsWithLocal(
        cloudReceiptsAfterSync,
        devA.state.receipts,
        tombstones
      );

      // Combine Device A + Device B state
      const mergedState = {
        accounts: createDefaultAccounts(),
        receipts: mergedReceipts,
        invoices: [],
        payments: [...devA.state.payments, ...devB.state.payments],
        sales: [...devA.state.sales, ...devB.state.sales],
        quotations: [],
        returns: [...devA.state.returns, ...devB.state.returns],
        purchases: [...devA.state.purchases, ...devB.state.purchases],
        inventory: [
          { ID: 'inv_screen', Name: 'شاشة لابتوب 15.6', Quantity: 9, PurchasePrice: 500, SellPrice: 1000 },
          { ...cableAfterPurchase }
        ],
        journalEntries: [
          ...devA.state.journalEntries,
          ...devB.state.journalEntries
        ]
      };

      // Step 1: Atomic Provisional -> Canonical Reference Remap
      const remapRes = devA.remapProvisionalReferencesInState(mergedState, [
        { provisionalNumber: provNum, canonicalNumber: canonNum, entityId: 'rec_devA_001' }
      ]);
      expect(remapRes.ok).toBe(true);
      expect(mergedState.receipts.some(r => r.id === 'rec_tombstoned_99')).toBe(false);
      expect(mergedState.receipts).toHaveLength(1);
      expect(mergedState.receipts[0].receiptNumber).toBe(canonNum);
      expect(mergedState.payments[0].ReceiptID).toBe(canonNum);
      expect(mergedState.payments[0].Note).toContain(canonNum);
      expect(mergedState.payments[0].Note).not.toContain(provNum);

      // Confirm zero stale provisional strings remain in journalEntries
      const serializedJournals = JSON.stringify(mergedState.journalEntries);
      expect(serializedJournals).not.toContain(provNum);
      expect(serializedJournals).toContain(canonNum);

      // Step 2: Simulate Duplicate Retry Chaos (offline retries re-delivering already-posted entries!)
      const retrySaleJe = {
        ...saleJe,
        ID: 'je_retry_sale_dup',
        EntryNumber: 'JE-2026-99901',
        ReferenceType: 'pos-sale',
        ReferenceID: 'SALE_DEVA_001',
        IdempotencyKey: buildJournalIdempotencyKey('pos sale', 'sale_devA_001'),
        _Rev: 4
      };
      const deliveryJe = mergedState.journalEntries.find(e => e.ReferenceType === 'Receipt_Delivery');
      const retryDeliveryJe = {
        ...deliveryJe,
        ID: 'je_retry_delivery_dup',
        EntryNumber: 'JE-2026-99902',
        Lines: undefined, // Server delta copy carrying only LinesJSON
        LinesJSON: JSON.stringify(deliveryJe.Lines),
        _Rev: 5
      };
      const purJe = mergedState.journalEntries.find(e => e.ReferenceType === 'Purchase');
      const retryPurJe = {
        ...purJe,
        ID: 'je_retry_pur_dup',
        _Rev: 3
      };
      mergedState.journalEntries.push(retrySaleJe, retryDeliveryJe, retryPurJe);

      // Before deduplication, verifier MUST catch the 3 duplicates
      const preDedupAudit = verifyLedgerIntegrityAfterSync(mergedState);
      expect(preDedupAudit.ok).toBe(false);
      expect(preDedupAudit.duplicateRefs).toHaveLength(3);

      // Step 3: Run deterministic journal deduplication
      mergedState.journalEntries = deduplicateJournalEntries(mergedState.journalEntries);

      // Step 4: Final Post-Sync Integrity Assertion
      const finalAudit = verifyLedgerIntegrityAfterSync(mergedState);
      expect(finalAudit).toEqual({
        ok: true,
        isBalanced: true,
        difference: 0,
        unbalancedEntries: [],
        duplicateRefs: [],
        invalidWacItems: []
      });

      // Double-check key Trial Balance net positions from the combined two-device chaos cycle
      const tb = computeTrialBalance(mergedState.accounts, mergedState.journalEntries);
      expect(tb.isBalanced).toBe(true);
      expect(tb.difference).toBe(0);
      // Employee advance (1106): 1500 disbursed - 1500 deducted in payroll = 0.00!
      const advRow = tb.rows.find(r => r.code === '1106');
      expect(advRow.netBalance).toBe(0);
      // Output VAT (2104): 140 collected - 70 returned = 70.00!
      const outVatRow = tb.rows.find(r => r.code === '2104');
      expect(outVatRow.netBalance).toBe(70);
      // Input VAT (1105): 28.00 from purchase!
      const inVatRow = tb.rows.find(r => r.code === '1105');
      expect(inVatRow.netBalance).toBe(28);
      // Maintenance Deposits Liability (2102): 300 received - 300 settled at delivery = 0.00!
      const depRow = tb.rows.find(r => r.code === '2102');
      expect(depRow.netBalance).toBe(0);
    });
  });
});
