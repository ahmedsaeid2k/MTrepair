import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import OdooSearchEngine from '../app-modular/js/core/11-odoo-search-engine.js';

const ROOT = process.cwd();

const SAMPLE_STATE = {
  theme: 'light',
  user: { name: 'admin', role: 'admin', sections: ['maintenance', 'pos', 'invoices', 'inventory', 'finance', 'daily', 'cameras', 'audit', 'users', 'settings', 'barcode'] },
  receipts: [
    {
      id: 'rec_1',
      receiptNumber: 'MT-2026-0412',
      customer: { name: 'أحمد محمّد علي', phone: '010-1234-5678' },
      device: { category: 'لابتوب', brand: 'Dell', model: 'XPS 15', imei: 'SN-DELL-9988' },
      faults: ['شاشة / كسر', 'بطارية'],
      technician: 'كريم عادل',
      status: 'الصيانة',
      cost: 1200,
      partsCost: 800,
      deposit: 500
    }
  ],
  customers: [
    { ID: 'c_1', title: 'مهندس', name: 'محمود إبراهيم حسن', phone: '01155556666', notes: 'شركة النور', Debt: 950 }
  ],
  invoices: [
    {
      ID: 'inv_1',
      InvoiceNumber: 'INV-2026-0088',
      CustomerName: 'شركة الأمل للتجارة',
      CustomerPhone: '01299998888',
      Date: '2026-12-20',
      Total: 4500,
      AmountPaid: 1500,
      Remaining: 3000,
      Status: 'مدفوعة جزئياً'
    }
  ],
  sales: [
    { ID: 'POS-991', CustomerName: 'عميل نقدي', ItemsSummary: 'كابل HDMI أصلي', Total: 250, PaymentMethod: 'نقدي (كاش)', Date: '2026-12-28' }
  ],
  quotations: [
    { ID: 'QUO-2026-0012', CustomerName: 'مصنع الصفوة', Title: 'توريد 16 كاميرا Hikvision', Total: 32000 }
  ],
  inventory: [
    { ID: 'itm_1', Name: 'شاشة لابتوب 15.6 FHD IPS', Barcode: '6221000991234', SKU: 'SCR-156', Category: 'صيانة', Quantity: 2, MinStock: 3, SellPrice: 2400, Warehouse: 'المخزن الرئيسي' }
  ],
  serials: [
    { SerialNumber: 'HIK-88776655', ItemName: 'DVR 8CH Hikvision', CustomerName: 'مصنع الصفوة', Status: 'Sold' }
  ],
  suppliers: [
    { ID: 'sup_1', Title: 'شركة', Name: 'المتحدة لقطع الغيار', Phone: '01088887777', Notes: 'قطع غيار لابتوب' }
  ],
  accounts: [
    { Code: '1101', Name: 'الخزينة النقدية', Nature: 'مدين' },
    { Code: '4101', Name: 'إيرادات الصيانة', Nature: 'دائن' }
  ],
  journalEntries: [
    { EntryNumber: 'JE-2026-0301', Description: 'تسوية عهدة ورشة الصيانة', Reference: 'MT-2026-0412', Date: '2026-12-28' }
  ],
  expenses: [
    { ID: 'exp_1', Title: 'فاتورة كهرباء المركز', Category: 'كهرباء ومياه', Amount: 1450, Date: '2026-12-25' }
  ],
  cctvProjects: [
    { ID: 'prj_1', ProjectName: 'منظومة مراقبة مخازن العاشر', CustomerName: 'مصنع الصفوة', ContractValue: 48000, Status: 'قيد التنفيذ' }
  ],
  users: [
    { Name: 'كريم عادل', Role: 'technician', Notes: 'فني بوردة ولابتوب' }
  ]
};

describe('Odoo 20 Comprehensive Global Search Engine', () => {
  it('normalizes Arabic diacritics, hamza, teh marbuta, and Arabic/Persian digits', () => {
    expect(OdooSearchEngine.normalizeQuery('أَحْمَدُ إِبْرَاهِيمُ — ٠١٠١٢٣٤')).toBe('احمد ابراهيم — 0101234');
    expect(OdooSearchEngine.normalizeQuery('شركة  الأمل   المتحدة')).toBe('شركه الامل المتحده');
    expect(OdooSearchEngine.normalizeQuery('۱۲۳۴۵')).toBe('12345');
  });

  it('parses Odoo 20 search prefixes cleanly into scoped queries', () => {
    expect(OdooSearchEngine.parseSearchInput('/ وضع التركيز')).toMatchObject({ prefix: '/', scope: 'commands', query: 'وضع التركيز' });
    expect(OdooSearchEngine.parseSearchInput('# MT-2026')).toMatchObject({ prefix: '#', scope: 'documents', query: 'MT-2026' });
    expect(OdooSearchEngine.parseSearchInput('@ محمود')).toMatchObject({ prefix: '@', scope: 'people', query: 'محمود' });
    expect(OdooSearchEngine.parseSearchInput('$ 1101')).toMatchObject({ prefix: '$', scope: 'finance', query: '1101' });
    expect(OdooSearchEngine.parseSearchInput('% شاشة')).toMatchObject({ prefix: '%', scope: 'inventory', query: 'شاشة' });
  });

  it('escapes HTML payloads safely when highlighting search matches (XSS-proof)', () => {
    const html = OdooSearchEngine.highlightMatchHtml('<img src=x onerror="alert(1)"> أحمد', 'احمد');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('<mark class="odoo-hl">أحمد</mark>');
  });

  it('searches across all ERP domains including PascalCase invoices, serials, accounts, and CCTV', () => {
    // 1. Receipts by Arabic-normalized name & digits
    const rRes = OdooSearchEngine.searchAll('احمد محمد', SAMPLE_STATE);
    expect(rRes.flatResults.some(x => x.id === 'rcpt:rec_1')).toBe(true);

    // 2. Phone digit search ignoring dashes
    const phRes = OdooSearchEngine.searchAll('10123456', SAMPLE_STATE);
    expect(phRes.flatResults.some(x => x.id === 'rcpt:rec_1')).toBe(true);

    // 3. PascalCase Invoices (regression check for old broken lowercase bug)
    const invRes = OdooSearchEngine.searchAll('INV-2026-0088', SAMPLE_STATE);
    expect(invRes.flatResults.some(x => x.id === 'inv:inv_1')).toBe(true);

    // 4. Customer subsequence spotlight match ("مح اب" -> "محمود إبراهيم")
    const subRes = OdooSearchEngine.searchAll('@ مح اب', SAMPLE_STATE);
    expect(subRes.flatResults.some(x => x.id === 'cust:c_1')).toBe(true);

    // 5. Inventory by barcode & low stock badge
    const itmRes = OdooSearchEngine.searchAll('6221000991234', SAMPLE_STATE);
    const itmHit = itmRes.flatResults.find(x => x.id === 'invitem:itm_1');
    expect(itmHit).toBeTruthy();
    expect(itmHit.badgeTone).toBe('amber');

    // 6. Serial number lookup
    const serRes = OdooSearchEngine.searchAll('# HIK-88776655', SAMPLE_STATE);
    expect(serRes.flatResults.some(x => x.id === 'ser:HIK-88776655')).toBe(true);

    // 7. Finance Chart of Accounts & Journal Entry
    const finRes = OdooSearchEngine.searchAll('$ الخزينه', SAMPLE_STATE);
    expect(finRes.flatResults.some(x => x.id === 'acc:1101')).toBe(true);

    // 8. CCTV project search
    const cctvRes = OdooSearchEngine.searchAll('العاشر', SAMPLE_STATE);
    expect(cctvRes.flatResults.some(x => x.id === 'cctv:prj_1')).toBe(true);
  });

  it('supports typo-tolerant fuzzy search for words >= 4 chars', () => {
    const fuzzyRes = OdooSearchEngine.searchAll('Hikvison', SAMPLE_STATE); // missing 'i'
    expect(fuzzyRes.flatResults.some(x => x.id === 'ser:HIK-88776655' || x.id === 'quo:QUO-2026-0012')).toBe(true);
  });

  it('strictly enforces RBAC permissions so unauthorized domains never leak in search results', () => {
    const cashierCanAccess = (sec) => sec === 'pos';
    const res = OdooSearchEngine.searchAll('1101', SAMPLE_STATE, { canAccess: cashierCanAccess });
    expect(res.flatResults.some(x => x.group === 'accounts')).toBe(false);

    const resReceipts = OdooSearchEngine.searchAll('MT-2026-0412', SAMPLE_STATE, { canAccess: cashierCanAccess });
    expect(resReceipts.flatResults.some(x => x.group === 'receipts')).toBe(false);

    const resSettings = OdooSearchEngine.searchAll('/ اعدادات', SAMPLE_STATE, { canAccess: cashierCanAccess });
    expect(resSettings.flatResults.some(x => x.id === 'scr:settings')).toBe(false);

    // Cashier CAN still find POS sales & personal UI commands (Focus Mode, Theme, Bookmarks)
    const resPos = OdooSearchEngine.searchAll('HDMI', SAMPLE_STATE, { canAccess: cashierCanAccess });
    expect(resPos.flatResults.some(x => x.id === 'sale:POS-991')).toBe(true);

    const resSys = OdooSearchEngine.searchAll('/ التركيز', SAMPLE_STATE, { canAccess: cashierCanAccess });
    expect(resSys.flatResults.some(x => x.id === 'sys:toggle_focus')).toBe(true);
  });

  it('surfaces smart Arabic intent filters and boosts frequently used results', () => {
    const intentRes = OdooSearchEngine.searchAll('متأخر', SAMPLE_STATE);
    expect(intentRes.flatResults.some(x => x.id === 'smart:delayed48h')).toBe(true);

    const usageMap = { 'scr:fin_tb': { count: 10 }, 'scr:fin_over': { count: 1 } };
    const ranked = OdooSearchEngine.searchAll('/', SAMPLE_STATE, { usageMap });
    const screenItems = ranked.groups.find(g => g.key === 'screens')?.items || [];
    expect(screenItems[0]?.id).toBe('scr:fin_tb');
  });

  it('wires Odoo 20 UI assets cleanly in build.js, workspace, archive, detail, and operational screens', () => {
    const buildJs = fs.readFileSync(path.join(ROOT, 'app-modular/build.js'), 'utf8');
    expect(buildJs).toContain('css/06-odoo20-ui.css');
    expect(buildJs).toContain('js/core/11-odoo-search-engine.js');
    expect(buildJs).toContain('js/modules/09b-odoo20-workspace.js');
    expect(buildJs).toContain('js/modules/09c-odoo20-components.js');
    expect(buildJs).toContain('js/modules/09d-odoo20-calendar.js');

    const archJs = fs.readFileSync(path.join(ROOT, 'app-modular/js/modules/10b-receipts-list.js'), 'utf8');
    expect(archJs).toContain('odoo-search-popover');
    expect(archJs).toContain('attachKanbanDragDropHandlers');
    expect(archJs).toContain('draggable="true"');
    expect(archJs).toContain('openReceiptSplitPreview');
    expect(archJs).toContain('showUndoToast');
    expect(archJs).toContain('odoo-batch-bar');
    expect(archJs).toContain('archColsBtn');

    const detailJs = fs.readFileSync(path.join(ROOT, 'app-modular/js/modules/10d-receipt-detail.js'), 'utf8');
    expect(detailJs).toContain('detailChevronStatusbar');
    expect(detailJs).toContain('detailChatterNoteInp');

    const invJs = fs.readFileSync(path.join(ROOT, 'app-modular/js/modules/12-invoices-quotes.js'), 'utf8');
    expect(invJs).toContain('renderOdooListControlPanel');
    expect(invJs).toContain('openInvoiceSplitPreview');

    const custJs = fs.readFileSync(path.join(ROOT, 'app-modular/js/modules/11a-customers-directory.js'), 'utf8');
    expect(custJs).toContain('renderOdooListControlPanel');
    expect(custJs).toContain('openCustomerSplitPreview');

    const storeJs = fs.readFileSync(path.join(ROOT, 'app-modular/js/modules/14-inventory-warehouse.js'), 'utf8');
    expect(storeJs).toContain('renderOdooListControlPanel');
    expect(storeJs).toContain('openInventorySplitPreview');

    const dailyJs = fs.readFileSync(path.join(ROOT, 'app-modular/js/modules/13-treasury-expenses.js'), 'utf8');
    expect(dailyJs).toContain('renderOdooListControlPanel');

    const cctvJs = fs.readFileSync(path.join(ROOT, 'app-modular/js/modules/21-cctv-projects.js'), 'utf8');
    expect(cctvJs).toContain('openOdooCalendarDrawer');
  });

  it('answers natural-language Ask AI (?) ERP queries offline with numeric thresholds and strict RBAC', () => {
    expect(OdooSearchEngine.parseSearchInput('? الأجهزة المتأخرة')).toMatchObject({
      prefix: '?',
      scope: 'ai',
      query: 'الأجهزة المتأخرة'
    });

    // 1. Customer debts with numeric threshold (> 500)
    const debtAns = OdooSearchEngine.answerNaturalQuery('عملاء عليهم مديونية أكثر من 500', SAMPLE_STATE);
    expect(debtAns.intent).toBe('customer_debts');
    expect(debtAns.items.length).toBeGreaterThan(0);
    expect(debtAns.items[0].id).toBe('ai_debt:c_1');

    // Threshold too high -> 0 matches
    const highDebtAns = OdooSearchEngine.answerNaturalQuery('عملاء مديونية أكبر من 5000', SAMPLE_STATE);
    expect(highDebtAns.items.length).toBe(0);

    // 2. Unpaid invoices
    const invAns = OdooSearchEngine.answerNaturalQuery('الفواتير غير المدفوعة', SAMPLE_STATE);
    expect(invAns.intent).toBe('unpaid_invoices');
    expect(invAns.items.some(x => x.id === 'ai_inv:inv_1')).toBe(true);

    // 3. Low stock inventory
    const stockAns = OdooSearchEngine.answerNaturalQuery('الأصناف الناقصة في المخزن', SAMPLE_STATE);
    expect(stockAns.intent).toBe('low_stock');
    expect(stockAns.items.some(x => x.id === 'ai_itm:itm_1')).toBe(true);

    // 4. Technician workload
    const techAns = OdooSearchEngine.answerNaturalQuery('ضغط العمل على الفنيين', SAMPLE_STATE);
    expect(techAns.intent).toBe('tech_performance');
    expect(techAns.summary).toContain('كريم عادل');

    // 5. Executive summary
    const execAns = OdooSearchEngine.answerNaturalQuery('ملخص اليوم', SAMPLE_STATE);
    expect(execAns.intent).toBe('executive_summary');
    expect(execAns.kpis.length).toBeGreaterThan(0);

    // 6. RBAC enforcement on Ask AI
    const restrictedCanAccess = (sec) => sec === 'pos';
    const blockedInv = OdooSearchEngine.answerNaturalQuery('الفواتير غير المدفوعة', SAMPLE_STATE, { canAccess: restrictedCanAccess });
    expect(blockedInv.intent).toBe('denied');
    expect(blockedInv.items.length).toBe(0);

    const blockedTech = OdooSearchEngine.answerNaturalQuery('ضغط العمل على الفنيين', SAMPLE_STATE, { canAccess: restrictedCanAccess });
    expect(blockedTech.intent).toBe('denied');
  });
});
