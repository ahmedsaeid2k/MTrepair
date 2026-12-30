import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const MaintenanceProEngine = require('../app-modular/js/core/12-maintenance-pro-engine.js');
const FinanceEngine = require('../app-modular/js/core/09-finance-engine.js');

function loadCoaSandbox() {
  const coaCode = fs.readFileSync(
    path.resolve(process.cwd(), 'app-modular/js/core/04-chart-of-accounts.js'),
    'utf8'
  );
  const sandbox = {
    window: {},
    console,
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    JSON,
    Date,
    state: {
      receipts: [],
      inventory: [],
      accounts: [],
      journalEntries: [],
      user: { name: 'Tester' },
      settings: {}
    },
    round2: (n) => Math.round((Number(n) || 0) * 100) / 100,
    localDateStr: () => '2026-05-01',
    setCache: () => {},
    apiPost: async () => ({ ok: true }),
    getReceiptTotalDue: (r) => r.isUnderWarranty ? 0 : (Number(r.cost || 0) + Number(r.partsCost || 0) + Number(r.otherAccountAmount || 0)),
    normalizePartLine: MaintenanceProEngine.normalizePartLine,
    computeReceiptPartsTotals: MaintenanceProEngine.computeReceiptPartsTotals
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(coaCode, sandbox);
  return { sandbox };
}

describe('Maintenance Pro & Odoo 20 Engine (Phase 1, 2 & 3)', () => {
  it('1. Fixes Bug #1: computes true net profit instead of labor - partsSellPrice', () => {
    const receipts = [
      {
        id: 'r1',
        status: 'تم التسليم',
        cost: 300, // Labor revenue
        partsCost: 1200, // Parts sold to customer
        partsBuyCost: 900, // Parts COGS
        outsource: { outsourceCost: 100 },
        technician: 'أحمد'
      },
      {
        id: 'r2',
        status: 'مكتمل',
        isUnderWarranty: true,
        cost: 0,
        partsCost: 0,
        partsBuyCost: 150, // Absorbed warranty cost on 5103
        technician: 'أحمد'
      }
    ];

    const m = MaintenanceProEngine.computeMaintenanceCmmsMetrics(receipts);
    // Labor 300 + PartsSell 1200 = 1500 gross revenue
    // Total Parts Buy = 900 (paid job) + 150 (warranty job) = 1050 -> Net Parts Margin = 150
    // True Net Profit = 1500 - 1050 (COGS + Warranty) - 100 (Outsource) = 350
    // (Old buggy formula would have done 300 - 1200 = -900!)
    expect(m.grossRevenue).toBe(1500);
    expect(m.partsMargin).toBe(150);
    expect(m.outsourceCost).toBe(100);
    expect(m.warrantyAbsorbedCost).toBe(150);
    expect(m.trueNetProfit).toBe(350);
  });

  it('2. Supports Tri-Mode Parts (add / remove / recycle) calculations', () => {
    const parts = [
      { name: 'شاشة iPhone 13', opType: 'add', qty: 1, sellPrice: 2500, costPrice: 1800 },
      { name: 'شاشة مكسورة', opType: 'remove', qty: 1, sellPrice: 500, costPrice: 0 },
      { name: 'كاميرا أصلية تقطيع', opType: 'recycle', qty: 1, sellPrice: 0, costPrice: 600 }
    ];
    const totals = MaintenanceProEngine.computeReceiptPartsTotals(parts);
    expect(totals.sellTotal).toBe(2500);
    expect(totals.buyCostTotal).toBe(1800);
    expect(totals.recycledValue).toBe(600);
    expect(totals.addedCount).toBe(1);
    expect(totals.removedCount).toBe(1);
    expect(totals.recycledCount).toBe(1);
  });

  it('3. COA & Accounting: Under-Warranty receipts debit 5103 & zero customer revenue, Recycled parts debit 1104 / credit 5101', async () => {
    const { sandbox } = loadCoaSandbox();

    // Verify account 5103 exists in DEFAULT_ACCOUNTS
    const defaultAccounts = vm.runInContext('DEFAULT_ACCOUNTS', sandbox);
    expect(defaultAccounts.some(a => a.Code === '5103')).toBe(true);

    // Warranty delivery revenue posting
    const warrantyReceipt = {
      id: 'rw_1',
      receiptNumber: 'MT-W1',
      isUnderWarranty: true,
      cost: 0,
      partsCost: 0,
      partsBuyCost: 220
    };
    await sandbox.postReceiptDeliveryRevenue(warrantyReceipt, 0, 0);
    expect(sandbox.state.journalEntries.length).toBe(1);
    const wLines = sandbox.state.journalEntries[0].Lines;
    expect(wLines.find(l => l.AccountCode === '5103' && l.Debit === 220)).toBeTruthy();
    expect(wLines.find(l => l.AccountCode === '1104' && l.Credit === 220)).toBeTruthy();

    // Seed real inventory quantities and exercise real adjustInventoryQtyRemote
    sandbox.state.inventory = [
      { ID: 'inv_1', Name: 'بطارية', Quantity: 5, PurchasePrice: 400 },
      { ID: 'inv_2', Name: 'بطارية قديمة', Quantity: 5, PurchasePrice: 0 },
      { ID: 'inv_3', Name: 'سماعة سليمة', Quantity: 5, PurchasePrice: 120 }
    ];

    // Tri-mode part deduction (add -> deduct, remove -> skip, recycle -> credit 5101 / debit 1104)
    const triReceipt = {
      id: 'rt_1',
      receiptNumber: 'MT-T1',
      isUnderWarranty: false,
      partsList: [
        { itemId: 'inv_1', name: 'بطارية', opType: 'add', qty: 1, costPrice: 400, sellPrice: 600, isStockDeducted: false },
        { itemId: 'inv_2', name: 'بطارية قديمة', opType: 'remove', qty: 1, costPrice: 0, sellPrice: 0, isStockDeducted: false },
        { itemId: 'inv_3', name: 'سماعة سليمة', opType: 'recycle', qty: 1, costPrice: 120, sellPrice: 0, isStockDeducted: false }
      ]
    };
    await sandbox.deductReceiptPartsDelta(triReceipt);
    // inv_1 deducted (5 -> 4), inv_2 skipped (5 -> 5), inv_3 recycled into stock (5 -> 6)
    expect(sandbox.state.inventory.find(x => x.ID === 'inv_1').Quantity).toBe(4);
    expect(sandbox.state.inventory.find(x => x.ID === 'inv_2').Quantity).toBe(5);
    expect(sandbox.state.inventory.find(x => x.ID === 'inv_3').Quantity).toBe(6);
    // Check COGS + Recycle journal entries posted
    const allLines = sandbox.state.journalEntries.slice(1).flatMap(e => e.Lines || []);
    expect(allLines.some(l => l.AccountCode === '5101' && l.Debit === 400)).toBe(true);
    expect(allLines.some(l => l.AccountCode === '1104' && l.Debit === 120)).toBe(true);
    expect(allLines.some(l => l.AccountCode === '5101' && l.Credit === 120)).toBe(true);
  });

  it('4. Allows valid transitions to and from Outsourced Repair status (لدى ورشة خارجية)', () => {
    expect(FinanceEngine.canTransitionReceiptStatus('قيد الفحص', 'لدى ورشة خارجية')).toBe(true);
    expect(FinanceEngine.canTransitionReceiptStatus('الصيانة', 'لدى ورشة خارجية')).toBe(true);
    expect(FinanceEngine.canTransitionReceiptStatus('لدى ورشة خارجية', 'الصيانة')).toBe(true);
    expect(FinanceEngine.canTransitionReceiptStatus('لدى ورشة خارجية', 'مكتمل')).toBe(true);
    expect(FinanceEngine.canTransitionReceiptStatus('تم التسليم', 'لدى ورشة خارجية')).toBe(false);
  });

  it('5. Packs and unpacks OdooExtJSON cleanly without losing extended metadata', () => {
    const sample = {
      binLocation: 'A-14',
      priority: 'vip',
      team: 'laptop',
      kanbanState: 'ready',
      estimatedHours: 3.5,
      isUnderWarranty: true,
      qcReport: { passed: true, checkedBy: 'أحمد' },
      outsource: { vendorName: 'ورشة BGA', outsourceCost: 350 },
      techHandoffs: [{ fromTech: 'أحمد', toTech: 'كريم', commissionSplitPct: 40 }],
      activities: [{ id: 'a1', title: 'متابعة', dueDate: '2026-05-01', done: false }]
    };
    const packed = MaintenanceProEngine.packReceiptExtJson(sample);
    expect(typeof packed).toBe('string');
    const unpacked = MaintenanceProEngine.unpackReceiptExtJson(packed);
    expect(unpacked.binLocation).toBe('A-14');
    expect(unpacked.priority).toBe('vip');
    expect(unpacked.qcReport.passed).toBe(true);
    expect(unpacked.outsource.outsourceCost).toBe(350);
    expect(unpacked.techHandoffs).toHaveLength(1);
  });

  it('6. Computes CMMS Stage Bottlenecks, MTTR, TAT, FTFR%, Comeback Rate% & CSAT', () => {
    const receipts = [
      {
        id: 'c1',
        status: 'تم التسليم',
        technician: 'طارق',
        receivedAt: '2026-04-01T10:00:00.000Z',
        completedAt: '2026-04-01T14:00:00.000Z', // 4h MTTR
        deliveredAt: '2026-04-02T10:00:00.000Z', // 24h TAT
        cost: 500,
        customerApproval: { approved: true },
        csat: { score: 5 },
        stageHistory: [
          { stage: 'قيد الفحص', at: '2026-04-01T10:00:00.000Z' },
          { stage: 'الصيانة', at: '2026-04-01T11:00:00.000Z' },
          { stage: 'مكتمل', at: '2026-04-01T14:00:00.000Z' }
        ]
      },
      {
        id: 'c2',
        status: 'تم التسليم',
        technician: 'طارق',
        previousReceiptId: 'c1',
        comebackType: 'tech_fault',
        receivedAt: '2026-04-05T10:00:00.000Z',
        completedAt: '2026-04-05T12:00:00.000Z', // 2h MTTR
        deliveredAt: '2026-04-05T14:00:00.000Z', // 4h TAT
        cost: 0,
        isUnderWarranty: true,
        csat: { score: 3 }
      }
    ];
    const m = MaintenanceProEngine.computeMaintenanceCmmsMetrics(receipts);
    expect(m.avgMttrHours).toBe(3);
    expect(m.avgTatHours).toBe(14);
    expect(m.comebackRatePct).toBe(50);
    expect(m.ftfrPct).toBe(50);
    expect(m.csatAvg).toBe(4);
    // c1 spent 3h in الصيانة (stageHistory) & c2 spent 2h (fallback) -> avg 2.5h
    expect(m.stageBottlenecks.some(b => b.stage === 'الصيانة' && b.avgHours === 2.5)).toBe(true);
  });

  it('7. Smart Min/Max Reordering computes Forecasted = OnHand - Reserved and burn rate', () => {
    const recentDate = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    const mockState = {
      inventory: [
        { ID: 'p1', Name: 'شاشة Samsung A54', Category: 'صيانة', Quantity: 2, MinStock: 2, PurchasePrice: 1100 },
        { ID: 'p2', Name: 'كابل شحن وفير', Category: 'إكسسوار', Quantity: 50, MinStock: 5, PurchasePrice: 50 }
      ],
      receipts: [
        {
          id: 'r_res',
          status: 'الصيانة',
          date: recentDate,
          partsList: [{ itemId: 'p1', opType: 'add', qty: 2, isStockDeducted: false }]
        },
        {
          id: 'r_used',
          status: 'تم التسليم',
          date: recentDate,
          partsList: [{ itemId: 'p1', opType: 'add', qty: 10, isStockDeducted: true }]
        }
      ],
      purchases: [
        { Supplier: 'شركة النور لقطع الغيار', ItemsSummary: 'شاشة Samsung A54' }
      ]
    };
    const sug = MaintenanceProEngine.computeSmartReorderSuggestions(mockState, { windowDays: 30, onlyNeedsReorder: true });
    expect(sug.length).toBe(1);
    expect(sug[0].itemId).toBe('p1');
    expect(sug[0].reserved).toBe(2);
    expect(sug[0].forecasted).toBe(0);
    expect(sug[0].orderQty).toBeGreaterThan(0);
    expect(sug[0].preferredSupplier).toBe('شركة النور لقطع الغيار');
  });

  it('8. Computes Chatter Field Diffs, Activity Status (overdue/today/planned) & Needs Action', () => {
    const diffs = MaintenanceProEngine.computeReceiptFieldDiffs(
      { status: 'قيد الفحص', technician: '', cost: 0, binLocation: '' },
      { status: 'الصيانة', technician: 'خالد', cost: 450, binLocation: 'B-02' }
    );
    expect(diffs.length).toBe(4);

    const rec = {
      status: 'الصيانة',
      activities: [
        { id: '1', title: 'اتصال قديم', dueDate: '2026-01-01', done: false }
      ]
    };
    const actSt = MaintenanceProEngine.getReceiptActivityStatus(rec, '2026-05-01');
    expect(actSt.status).toBe('overdue');
    expect(MaintenanceProEngine.doesReceiptNeedAction(rec, '2026-05-01')).toBe(true);
  });

  it('9. Offline AI Workshop Memory matches similar solved receipts & compatible inventory parts', () => {
    const target = {
      id: 'new_1',
      device: { category: 'موبايل', brand: 'Apple', model: 'iPhone 13 Pro' },
      faults: ['شاشة مكسورة']
    };
    const history = [
      {
        id: 'old_1',
        receiptNumber: 'MT-90',
        status: 'تم التسليم',
        device: { category: 'موبايل', brand: 'Apple', model: 'iPhone 13 Pro', benchLog: { actionTaken: 'تغيير شاشة OLED أصلية ونقل TrueTone' } },
        faults: ['شاشة مكسورة'],
        cost: 500,
        partsCost: 4500
      }
    ];
    const inv = [
      { ID: 'inv_13', Name: 'شاشة iPhone 13 Pro OLED', CompatibleModels: 'iPhone 13 Pro', Quantity: 3, SellPrice: 4500 }
    ];
    const sim = MaintenanceProEngine.findSimilarSolvedReceipts(target, history);
    const comp = MaintenanceProEngine.findCompatibleInventoryParts(target, inv);
    expect(sim.length).toBe(1);
    expect(sim[0].receiptNumber).toBe('MT-90');
    expect(comp.length).toBe(1);
    expect(comp[0].ID).toBe('inv_13');
  });

  it('10. Computes Automated Technician Commissions with Multi-Tech Handoff Split & Tech-Fault Clawback', () => {
    const receipts = [
      {
        id: 'j1',
        date: '2026-04-10',
        status: 'تم التسليم',
        paid: true,
        cost: 1000,
        partsCost: 0,
        partsBuyCost: 0,
        technician: 'سعيد',
        techHandoffs: [{ fromTech: 'محمود', toTech: 'سعيد', commissionSplitPct: 60 }]
      },
      {
        id: 'j2',
        date: '2026-04-12',
        status: 'تم التسليم',
        paid: true,
        cost: 500,
        technician: 'سعيد',
        previousReceiptId: 'j_old',
        comebackType: 'tech_fault'
      }
    ];
    const comm = MaintenanceProEngine.computeTechnicianCommissions(
      receipts,
      { mode: 'labor_pct', rate: 20, requireDeliveredAndPaid: true, deductOnTechComeback: true },
      { fromDate: '2026-04-01', toDate: '2026-04-30' }
    );
    // j1 total commission = 20% of 1000 = 200 -> 60% (120) to سعيد, 40% (80) to محمود
    // j2 tech_fault comeback -> clawback 20% of 500 = 100 from سعيد
    expect(comm['محمود'].netCommission).toBe(80);
    expect(comm['سعيد'].grossCommission).toBe(120);
    expect(comm['سعيد'].clawback).toBe(100);
    expect(comm['سعيد'].netCommission).toBe(20);
  });

  it('11. Detects High-Risk Intakes (Liquid Damage / Dead Motherboard) & Infers Repair Teams', () => {
    expect(MaintenanceProEngine.isHighRiskIntake({ faults: ['تعرض لسوائل ومياه'] })).toBe(true);
    expect(MaintenanceProEngine.isHighRiskIntake({ faults: ['تغيير بطارية'] })).toBe(false);
    expect(MaintenanceProEngine.inferRepairTeam({ device: { category: 'لابتوب' }, faults: ['شورت بوردة'] })).toBe('board_hw');
    expect(MaintenanceProEngine.inferRepairTeam({ device: { category: 'موبايل' }, faults: ['شاشة مكسورة'] })).toBe('mobile_screens');
  });
});
