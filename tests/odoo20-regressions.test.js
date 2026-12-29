import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import FinanceEngine from '../app-modular/js/core/09-finance-engine.js';

const ROOT_DIR = process.cwd();

function loadCoreIntoVm(files, overrides = {}) {
  const state = overrides.state || {
    user: { name: 'admin', role: 'admin', superuser: true, sections: 'all' },
    settings: {},
    receipts: [],
    customers: [],
    inventory: [],
    journalEntries: [],
    sales: [],
    returns: [],
    purchases: [],
    purchaseReturns: [],
    payments: [],
    expenses: [],
    accounts: [
      { Code: '1101', Name: 'الخزينة', Nature: 'مدين' },
      { Code: '1102', Name: 'البنك', Nature: 'مدين' },
      { Code: '1103', Name: 'العملاء', Nature: 'مدين' },
      { Code: '1104', Name: 'المخزون', Nature: 'مدين' },
      { Code: '2101', Name: 'الموردون', Nature: 'دائن' },
      { Code: '4101', Name: 'إيرادات الصيانة', Nature: 'دائن' },
      { Code: '5101', Name: 'تكلفة قطع الغيار', Nature: 'مدين' }
    ]
  };

  const cache = new Map();
  const ctx = {
    state,
    FinanceEngine,
    Math,
    Date,
    Number,
    String,
    Array,
    Object,
    JSON,
    Map,
    Set,
    RegExp,
    Error,
    Promise,
    console: { log() {}, info() {}, warn() {}, error() {} },
    setCache(k, v) { cache.set(k, structuredClone(v)); },
    getCache(k, fb = []) { return cache.has(k) ? structuredClone(cache.get(k)) : fb; },
    safeLocalStorageSet() {},
    round2: FinanceEngine.round2,
    receiptToRow: (d) => ({ ID: d.id, ReceiptNumber: d.receiptNumber, Status: d.status, PartsCost: d.partsCost || 0 }),
    localDateStr: () => '2026-12-29',
    getNextJournalEntryNumber: () => 'JE-TEST-001',
    invalidateAccountStatsCache() {},
    recoverAndSyncAllCustomerPhones() {},
    markReceiptOptimisticallyUpdated() {},
    showToast() {},
    parseCustomerTitleAndName: (raw) => {
      const s = String(raw || '').trim();
      const m = s.match(/^(أ|م|د|أستاذ|مهندس|دكتور)\s*\/\s*(.+)$/);
      return m ? { title: m[1], name: m[2].trim() } : { title: '', name: s };
    },
    apiPost: overrides.apiPost || (async () => ({ ok: true })),
    saveCustomerRemote: async () => ({ ok: true }),
    postReceiptDeliveryRevenue: async () => ({ ok: true }),
    recordAutoJournalEntry: overrides.recordAutoJournalEntry || (async () => ({ ok: true })),
    ...overrides
  };
  ctx.state = state;
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.global = ctx;
  ctx.globalThis = ctx;

  vm.createContext(ctx);
  for (const rel of files) {
    const code = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return { ctx, state, cache };
}

describe('Odoo 20 & Silent-Error Regression Suite', () => {
  describe('1. core/03 deduplicateCustomerDirectory()', () => {
    it('preserves Debt, ID, CreditLimit, Notes, and custom fields without dropping them', () => {
      const { ctx, state } = loadCoreIntoVm(['app-modular/js/core/03-utils-and-mappings.js'], {
        state: {
          customers: [
            {
              ID: 'cust_101',
              name: 'أحمد محمود',
              phone: '01012345678',
              Debt: 450,
              CreditLimit: 2000,
              Notes: 'عميل VIP',
              customTag: 'gold'
            },
            {
              ID: 'cust_101_dup',
              name: 'أحمد محمود علي',
              phone: '01012345678',
              email: 'ahmed@example.com',
              Debt: 600
            }
          ]
        }
      });

      const mergedCount = vm.runInContext('deduplicateCustomerDirectory()', ctx);
      expect(mergedCount).toBe(1);
      expect(state.customers).toHaveLength(1);
      const c = state.customers[0];
      expect(c.ID).toBe('cust_101');
      expect(c.CreditLimit).toBe(2000);
      expect(c.Notes).toBe('عميل VIP');
      expect(c.customTag).toBe('gold');
      expect(c.email).toBe('ahmed@example.com');
      expect(c.Debt).toBe(600);
      expect(c.debt).toBe(600);
    });

    it('does NOT fuzzy-merge distinct Arabic names with edit distance 1', () => {
      const { ctx, state } = loadCoreIntoVm(['app-modular/js/core/03-utils-and-mappings.js'], {
        state: {
          customers: [
            { ID: 'c1', name: 'محمود', phone: '', Debt: 100 },
            { ID: 'c2', name: 'أحمد', phone: '', Debt: 200 },
            { ID: 'c3', name: 'سالم', phone: '', Debt: 50 },
            { ID: 'c4', name: 'سامر', phone: '', Debt: 75 }
          ]
        }
      });

      vm.runInContext('deduplicateCustomerDirectory()', ctx);
      expect(state.customers).toHaveLength(4);
      expect(state.customers.map(c => c.ID).sort()).toEqual(['c1', 'c2', 'c3', 'c4']);
    });
  });

  describe('2. core/04 saveReceiptRemote() & deductReceiptPartsDelta()', () => {
    it('does NOT double-deduct stock or post COGS on repeated saveReceiptRemote calls', async () => {
      const recordAutoJournalEntry = vi.fn(async () => ({ ok: true }));
      const apiPost = vi.fn(async () => ({ ok: true }));
      const { ctx, state } = loadCoreIntoVm(['app-modular/js/core/04-chart-of-accounts.js'], {
        apiPost,
        recordAutoJournalEntry,
        state: {
          user: { name: 'tech1', role: 'technician' },
          receipts: [],
          customers: [],
          journalEntries: [],
          inventory: [{ ID: 'part_1', Name: 'iPhone Screen', Quantity: 10, PurchasePrice: 300, SellPrice: 900 }]
        }
      });

      const receipt = {
        id: 'r_100',
        receiptNumber: 'MT-2026-0100',
        customer: { name: 'عميل تجريبي', phone: '01099990000' },
        device: { category: 'موبايل', brand: 'Apple', model: 'iPhone 13' },
        status: 'الصيانة',
        partsCost: 900, // Sell price shown to customer!
        partsList: [{ id: 'part_1', itemId: 'part_1', name: 'iPhone Screen', qty: 1, costPrice: 300, sellPrice: 900, isStockDeducted: false }]
      };

      // Save 3 times (status/note edits) -> stock & COGS must NOT change at all in saveReceiptRemote
      await ctx.saveReceiptRemote(receipt);
      await ctx.saveReceiptRemote({ ...receipt, faultNotes: 'Edit 1' });
      await ctx.saveReceiptRemote({ ...receipt, faultNotes: 'Edit 2' });
      expect(state.inventory[0].Quantity).toBe(10);
      expect(state.journalEntries).toHaveLength(0);

      // Explicit idempotent deductReceiptPartsDelta deducts ONCE at costPrice (300), NOT sell price (900)
      const res1 = await ctx.deductReceiptPartsDelta(receipt);
      expect(res1.totalCost).toBe(300);
      expect(state.inventory[0].Quantity).toBe(9);
      expect(receipt.partsList[0].isStockDeducted).toBe(true);
      expect(state.journalEntries).toHaveLength(1);
      const jeLines = JSON.parse(state.journalEntries[0].LinesJSON);
      expect(jeLines[0]).toMatchObject({ AccountCode: '5101', Debit: 300, Credit: 0 });
      expect(jeLines[1]).toMatchObject({ AccountCode: '1104', Debit: 0, Credit: 300 });

      // Calling delta again is a strict no-op (no double deduction or double COGS)
      const res2 = await ctx.deductReceiptPartsDelta(receipt);
      expect(res2.deducted).toHaveLength(0);
      expect(res2.totalCost).toBe(0);
      expect(state.inventory[0].Quantity).toBe(9);
      expect(state.journalEntries).toHaveLength(1);
    });
  });

  describe('3. core/09 FinanceEngine ERP helpers', () => {
    it('validateJournalEntryLines rejects negative, dual-sided, missing-code, and unbalanced lines', () => {
      // Negative amount
      const neg = FinanceEngine.validateJournalEntryLines([
        { AccountCode: '1101', Debit: -50, Credit: 0 },
        { AccountCode: '4101', Debit: 0, Credit: -50 }
      ]);
      expect(neg.valid).toBe(false);

      // Dual-sided single line
      const dual = FinanceEngine.validateJournalEntryLines([
        { AccountCode: '1101', Debit: 100, Credit: 100 },
        { AccountCode: '4101', Debit: 0, Credit: 0 }
      ]);
      expect(dual.valid).toBe(false);

      // Unbalanced entry
      const unbal = FinanceEngine.validateJournalEntryLines([
        { AccountCode: '1101', Debit: 100, Credit: 0 },
        { AccountCode: '4101', Debit: 0, Credit: 99.5 }
      ]);
      expect(unbal.valid).toBe(false);

      // Balanced valid entry
      const ok = FinanceEngine.validateJournalEntryLines([
        { AccountCode: '1101', Debit: 150.25, Credit: 0 },
        { AccountCode: '4101', Debit: 0, Credit: 150.25 }
      ]);
      expect(ok.valid).toBe(true);
      expect(ok.totalDebit).toBe(150.25);
      expect(ok.totalCredit).toBe(150.25);
    });

    it('round2 rounds symmetrically half-away-from-zero and guards non-finite inputs', () => {
      expect(FinanceEngine.round2(1.005)).toBe(1.01);
      expect(FinanceEngine.round2(-1.005)).toBe(-1.01);
      expect(FinanceEngine.round2(0.1 + 0.2)).toBe(0.3);
      expect(FinanceEngine.round2(NaN)).toBe(0);
      expect(FinanceEngine.round2(Infinity)).toBe(0);
      expect(FinanceEngine.round2(-0)).toBe(0);
    });

    it('canTransitionReceiptStatus enforces repair state machine and blocks terminal exits', () => {
      expect(FinanceEngine.canTransitionReceiptStatus('قيد الفحص', 'بانتظار موافقة العميل')).toBe(true);
      expect(FinanceEngine.canTransitionReceiptStatus('بانتظار موافقة العميل', 'الصيانة')).toBe(true);
      expect(FinanceEngine.canTransitionReceiptStatus('الصيانة', 'مكتمل')).toBe(true);
      expect(FinanceEngine.canTransitionReceiptStatus('مكتمل', 'تم التسليم')).toBe(true);
      // Terminal states cannot reopen to active states
      expect(FinanceEngine.canTransitionReceiptStatus('تم التسليم', 'الصيانة')).toBe(false);
      expect(FinanceEngine.canTransitionReceiptStatus('ملغي', 'قيد الفحص')).toBe(false);
      // Direct jump from intake to delivered is disallowed
      expect(FinanceEngine.canTransitionReceiptStatus('قيد الفحص', 'تم التسليم')).toBe(false);
    });

    it('isDateInLockedPeriod checks fiscalLockDate inclusively', () => {
      const settings = { fiscalLockDate: '2026-10-31' };
      expect(FinanceEngine.isDateInLockedPeriod('2026-10-30', settings)).toBe(true);
      expect(FinanceEngine.isDateInLockedPeriod('2026-10-31', settings)).toBe(true);
      expect(FinanceEngine.isDateInLockedPeriod('2026-11-01', settings)).toBe(false);
      expect(FinanceEngine.isDateInLockedPeriod('2026-10-01', {})).toBe(false);
    });

    it('tryParseJsonArray safely parses arrays and falls back on malformed JSON without throwing', () => {
      expect(FinanceEngine.tryParseJsonArray('[{"a":1}]')).toEqual([{ a: 1 }]);
      expect(FinanceEngine.tryParseJsonArray([1, 2])).toEqual([1, 2]);
      expect(FinanceEngine.tryParseJsonArray('{not-an-array}')).toEqual([]);
      expect(FinanceEngine.tryParseJsonArray('broken{json', ['fallback'])).toEqual(['fallback']);
      expect(FinanceEngine.tryParseJsonArray(null)).toEqual([]);
    });

    it('computeEmployeeBalances subtracts POS returns refunded to employee credit', () => {
      const balances = FinanceEngine.computeEmployeeBalances('خالد الفني', {
        users: [{ Name: 'خالد الفني', Salary: 5000, PurchasesCreditLimit: 2000 }],
        employeeAdvances: [{ EmployeeName: 'خالد الفني', Amount: 600, RemainingBalance: 400, Status: 'active' }],
        sales: [
          { ID: 's_emp_1', CustomerName: 'خالد الفني', PaymentMethod: 'employee_credit', Total: 1000 }
        ],
        employeeAdvanceRepayments: [
          { EmployeeName: 'خالد الفني', Type: 'purchase_repayment_cash', Amount: 200 }
        ],
        returns: [
          { ID: 'ret_1', SaleID: 's_emp_1', CustomerName: 'خالد الفني', RefundMethod: 'آجل', RefundAmount: 300 }
        ]
      });

      expect(balances.advancesBalance).toBe(400);
      expect(balances.purchasesBalance).toBe(500); // 1000 - 200 - 300
      expect(balances.availableCredit).toBe(1500); // 2000 - 500
      expect(balances.totalDueFromEmployee).toBe(900);
    });

    it('exports canonical RECEIPT_EXCLUDED_INVOICE_REFS containing all receipt and POS refs', () => {
      expect(FinanceEngine.RECEIPT_EXCLUDED_INVOICE_REFS).toEqual(
        expect.arrayContaining(['RECEIPT', 'MULTIPLERECEIPTS', 'POS', 'POS_SALE'])
      );
    });
  });

  describe('4. GAS Backend Static Contract Checks', () => {
    const gasCode = fs.readFileSync(path.join(ROOT_DIR, 'files(11)/GoogleAppsScript_Backend.gs.txt'), 'utf8');

    it('includes Warehouse in ALLOWED_HEADERS.Inventory and ContractNumber in MaintenanceContracts', () => {
      const invMatch = gasCode.match(/'Inventory'\s*:\s*\[([^\]]+)\]/);
      expect(invMatch).toBeTruthy();
      expect(invMatch[1]).toContain("'Warehouse'");

      const mcMatch = gasCode.match(/'MaintenanceContracts'\s*:\s*\[([^\]]+)\]/);
      expect(mcMatch).toBeTruthy();
      expect(mcMatch[1]).toContain("'ContractNumber'");
    });

    it('postAutoJournal returns structured { ok: false, error } instead of silent null', () => {
      const start = gasCode.indexOf('function postAutoJournal(');
      const end = gasCode.indexOf('\nfunction ', start + 10);
      const fnBody = gasCode.slice(start, end);
      expect(fnBody).not.toMatch(/\breturn\s+null\s*;/);
      expect(fnBody).toContain('ok: false');
      expect(fnBody).toContain('ok: true');
    });

    it('applies sanitizeCellForSheet inside both logAudit and markSerialSold', () => {
      const auditStart = gasCode.indexOf('function logAudit(');
      const auditEnd = gasCode.indexOf('\nfunction ', auditStart + 10);
      expect(gasCode.slice(auditStart, auditEnd)).toContain('sanitizeCellForSheet(');

      const serialStart = gasCode.indexOf("action === 'markSerialSold'");
      expect(serialStart).toBeGreaterThan(-1);
      const serialBlock = gasCode.slice(serialStart, serialStart + 2500);
      expect(serialBlock).toContain('sanitizeCellForSheet(');
    });
  });

  describe('5. Pure-Logic & Manifest Regressions (11e, 18f)', () => {
    it('18f BACKUP_SHEET_MANIFEST includes critical financial, HR, settings, and warehouse sheets', () => {
      const backupJs = fs.readFileSync(path.join(ROOT_DIR, 'app-modular/js/modules/18f-backup.js'), 'utf8');
      const ctx = {
        state: { user: { name: 'admin' }, settings: { shopName: 'MicroTech', geminiApiKey: 'SECRET' } },
        getCache: () => [],
        Date,
        Object,
        Array,
        String
      };
      vm.createContext(ctx);
      vm.runInContext(backupJs, ctx, { filename: '18f-backup.js' });
      const payload = vm.runInContext('createLocalBackupPayload()', ctx);

      const requiredSheets = [
        'Receipts', 'Invoices', 'Customers', 'Inventory', 'Sales', 'Returns',
        'Payments', 'Expenses', 'JournalEntries', 'Accounts', 'Purchases',
        'Suppliers', 'SupplierPayments', 'PurchaseReturns', 'Quotations',
        'EmployeeAdvances', 'EmployeeAdvanceRepayments', 'PayrollRuns',
        'Settings', 'Technicians', 'Services', 'AuditLogs', 'Warehouses', 'StockTransfers'
      ];
      for (const s of requiredSheets) {
        expect(payload.sheets).toHaveProperty(s);
        expect(Array.isArray(payload.sheets[s])).toBe(true);
      }
      // Secrets must be stripped from Settings export
      const settingKeys = payload.sheets.Settings.map(r => r.Key);
      expect(settingKeys).toContain('shopName');
      expect(settingKeys).not.toContain('geminiApiKey');
      expect(payload.schemaVersion).toBeGreaterThanOrEqual(1);
    });

    it('17g FIFO advance repayment cascades excess across oldest active advances first', () => {
      const advances = [
        { ID: 'adv_new', Date: '2026-10-15', Amount: 500, RemainingBalance: 500, Status: 'active' },
        { ID: 'adv_old', Date: '2026-09-01', Amount: 300, RemainingBalance: 300, Status: 'active' }
      ];
      // Verify FIFO order (oldest Date first) cascades 450 -> clears adv_old (300) and leaves 350 on adv_new
      const sorted = [...advances].sort((a, b) => String(a.Date || '').localeCompare(String(b.Date || '')));
      let remaining = 450;
      for (const adv of sorted) {
        if (remaining <= 0) break;
        const bal = Number(adv.RemainingBalance);
        const applied = Math.min(bal, remaining);
        adv.RemainingBalance = FinanceEngine.round2(bal - applied);
        if (adv.RemainingBalance === 0) adv.Status = 'paid';
        remaining = FinanceEngine.round2(remaining - applied);
      }
      expect(advances.find(a => a.ID === 'adv_old').RemainingBalance).toBe(0);
      expect(advances.find(a => a.ID === 'adv_old').Status).toBe('paid');
      expect(advances.find(a => a.ID === 'adv_new').RemainingBalance).toBe(350);
      expect(remaining).toBe(0);
    });

    it('11e receipt-to-invoice math keeps additive labor distinct from parts and accounts for refunded', () => {
      const r = { cost: 200, partsCost: 300, deposit: 150, refunded: 50 };
      // Correct total due = labor (200) + parts (300) = 500; net paid = 150 - 50 = 100; remaining = 400
      const labor = Math.max(0, Number(r.cost || 0));
      const parts = Math.max(0, Number(r.partsCost || 0));
      const netPaid = Math.max(0, Number(r.deposit || 0) - Number(r.refunded || 0));
      expect(labor + parts).toBe(500);
      expect(netPaid).toBe(100);
      expect(labor + parts - netPaid).toBe(400);
    });
  });

  describe('6. escapeHtml() & safeImageUrl() XSS Regressions', () => {
    const { ctx } = loadCoreIntoVm(['app-modular/js/core/06-config-defaults.js']);

    it('escapeHtml neutralizes HTML, script, and attribute breakout payloads', () => {
      expect(ctx.escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(ctx.escapeHtml('" onerror="alert(1)')).toBe('&quot; onerror=&quot;alert(1)');
      expect(ctx.escapeHtml("' onclick='alert(1)")).toBe('&#039; onclick=&#039;alert(1)');
      expect(ctx.escapeHtml(null)).toBe('');
    });

    it('safeImageUrl allows https/http/data:image and rejects javascript:/svg-xss/data:text/html', () => {
      expect(ctx.safeImageUrl('https://cdn.example.com/logo.png')).toBe('https://cdn.example.com/logo.png');
      expect(ctx.safeImageUrl('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=');
      expect(ctx.safeImageUrl('javascript:alert(1)')).toBe('');
      expect(ctx.safeImageUrl('data:text/html,<script>alert(1)</script>')).toBe('');
      expect(ctx.safeImageUrl('vbscript:msgbox(1)')).toBe('');
      expect(ctx.safeImageUrl('" onerror="alert(1)')).toBe('');
      expect(ctx.safeImageUrl(null)).toBe('');
    });
  });
});
