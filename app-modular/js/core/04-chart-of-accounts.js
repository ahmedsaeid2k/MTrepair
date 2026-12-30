/* ---------------- Chart of Accounts & General Ledger ---------------- */
const DEFAULT_ACCOUNTS = [
  // 1 - الأصول
  {Code:'1', Name:'الأصول', Type:'الأصول', ParentCode:'', Nature:'مدين', Description:'مجموع الأصول والموجودات', Balance:0},
  {Code:'11', Name:'الأصول المتداولة', Type:'الأصول', ParentCode:'1', Nature:'مدين', Description:'الأصول السائلة والقصيرة الأجل', Balance:0},
  {Code:'1101', Name:'الخزينة الرئيسية (النقدية)', Type:'الأصول', ParentCode:'11', Nature:'مدين', Description:'النقدية الحاضرة بالدرج', Balance:0},
  {Code:'1102', Name:'البنك والحسابات الإلكترونية', Type:'الأصول', ParentCode:'11', Nature:'مدين', Description:'حسابات البنوك وفودافون كاش وإنستاباي', Balance:0},
  {Code:'1103', Name:'العملاء والمدينون', Type:'الأصول', ParentCode:'11', Nature:'مدين', Description:'مستحقات على العملاء', Balance:0},
  {Code:'1104', Name:'مخزون البضائع وقطع الغيار', Type:'الأصول', ParentCode:'11', Nature:'مدين', Description:'قيمة البضائع وقطع الغيار بالمخزن', Balance:0},
  {Code:'1105', Name:'ضريبة القيمة المضافة القابلة للخصم (مدخلات)', Type:'الأصول', ParentCode:'11', Nature:'مدين', Description:'الضريبة المسددة على المشتريات والمصروفات', Balance:0},
  {Code:'1106', Name:'سلف وعهد الموظفين', Type:'الأصول', ParentCode:'11', Nature:'مدين', Description:'مستحقات سلف العاملين والعهد الشخصية', Balance:0},
  {Code:'1107', Name:'مشتريات الموظفين بالآجل', Type:'الأصول', ParentCode:'11', Nature:'مدين', Description:'ذمم مشتريات موظفي الشركة المسحوبة بالآجل', Balance:0},
  {Code:'12', Name:'الأصول الثابتة', Type:'الأصول', ParentCode:'1', Nature:'مدين', Description:'الممتلكات والمعدات', Balance:0},
  {Code:'1201', Name:'أجهزة ومعدات مركز الصيانة', Type:'الأصول', ParentCode:'12', Nature:'مدين', Description:'كاوية، هوت إير، باور سبلاي، ميكروسكوب...', Balance:0},
  {Code:'1202', Name:'ديكورات وتجهيزات المحل', Type:'الأصول', ParentCode:'12', Nature:'مدين', Description:'أرفف، لافتات، أثاث', Balance:0},

  // 2 - الخصوم
  {Code:'2', Name:'الخصوم والالتزامات', Type:'الخصوم', ParentCode:'', Nature:'دائن', Description:'التزامات المنشأة تجاه الغير', Balance:0},
  {Code:'21', Name:'الخصوم المتداولة', Type:'الخصوم', ParentCode:'2', Nature:'دائن', Description:'التزامات قصيرة الأجل', Balance:0},
  {Code:'2101', Name:'الموردون والدائنون', Type:'الخصوم', ParentCode:'21', Nature:'دائن', Description:'حسابات الموردين وفواتير الآجل', Balance:0},
  {Code:'2102', Name:'أمانات ومقدمات عملاء الصيانة', Type:'الخصوم', ParentCode:'21', Nature:'دائن', Description:'الدفعات المقدمة المستلمة قبل التسليم', Balance:0},
  {Code:'2103', Name:'مصروفات مستحقة', Type:'الخصوم', ParentCode:'21', Nature:'دائن', Description:'مستحقات لم تسدد بعد', Balance:0},
  {Code:'2104', Name:'ضريبة القيمة المضافة المستحقة (مخرجات)', Type:'الخصوم', ParentCode:'21', Nature:'دائن', Description:'الضريبة المحصلة من العملاء على المبيعات والفواتير', Balance:0},
  {Code:'2105', Name:'عهدة وأمانات مسؤولي الورديات', Type:'الخصوم', ParentCode:'21', Nature:'دائن', Description:'عهدة البداية وأمانات الكاشير للورديات', Balance:0},

  // 3 - حقوق الملكية
  {Code:'3', Name:'حقوق الملكية', Type:'حقوق الملكية', ParentCode:'', Nature:'دائن', Description:'حقوق أصحاب المنشأة', Balance:0},
  {Code:'31', Name:'رأس المال والاحتياطيات', Type:'حقوق الملكية', ParentCode:'3', Nature:'دائن', Description:'رأس المال المستثمر', Balance:0},
  {Code:'3101', Name:'رأس المال', Type:'حقوق الملكية', ParentCode:'31', Nature:'دائن', Description:'رأس مال البداية', Balance:0},
  {Code:'3102', Name:'الأرباح والخسائر المرحلة', Type:'حقوق الملكية', ParentCode:'31', Nature:'دائن', Description:'أرباح الأعوام والفترات السابقة', Balance:0},
  {Code:'3103', Name:'جاري الشركاء والمسحوبات', Type:'حقوق الملكية', ParentCode:'31', Nature:'دائن', Description:'المسحوبات الشخصية للشركاء', Balance:0},
  {Code:'3104', Name:'أرصدة افتتاحية معلقة وتسوية البداية', Type:'حقوق الملكية', ParentCode:'31', Nature:'دائن', Description:'حساب وسيط لتسوية الفروق وموازنة القيد الافتتاحي', Balance:0},

  // 4 - الإيرادات
  {Code:'4', Name:'الإيرادات', Type:'الإيرادات', ParentCode:'', Nature:'دائن', Description:'عوائد النشاط والمبيعات', Balance:0},
  {Code:'41', Name:'إيرادات النشاط الرئيسي', Type:'الإيرادات', ParentCode:'4', Nature:'دائن', Description:'إيرادات العمليات التشغيلية', Balance:0},
  {Code:'4101', Name:'إيرادات خدمات صيانة وتصليح', Type:'الإيرادات', ParentCode:'41', Nature:'دائن', Description:'مصنعيات وأجور صيانة الأجهزة', Balance:0},
  {Code:'4102', Name:'إيرادات مبيعات بضائع وقطع غيار', Type:'الإيرادات', ParentCode:'41', Nature:'دائن', Description:'مبيعات المتجر ونقطة البيع', Balance:0},
  {Code:'4103', Name:'إيرادات تركيب كاميرات وأنظمة', Type:'الإيرادات', ParentCode:'41', Nature:'دائن', Description:'عقود وخدمات تركيب الكاميرات', Balance:0},
  {Code:'42', Name:'إيرادات أخرى متنوعة', Type:'الإيرادات', ParentCode:'4', Nature:'دائن', Description:'إيرادات غير تشغيلية وأرباح بيع أصول', Balance:0},

  // 5 - المصروفات
  {Code:'5', Name:'المصروفات', Type:'المصروفات', ParentCode:'', Nature:'مدين', Description:'تكاليف ونفقات النشاط', Balance:0},
  {Code:'51', Name:'تكلفة النشاط والمبيعات', Type:'المصروفات', ParentCode:'5', Nature:'مدين', Description:'تكلفة البضاعة المباعة وقطع الغيار', Balance:0},
  {Code:'5101', Name:'تكلفة قطع الغيار المستخدمة بالصيانة', Type:'المصروفات', ParentCode:'51', Nature:'مدين', Description:'تكلفة القطع المسحوبة للأجهزة', Balance:0},
  {Code:'5102', Name:'تكلفة البضاعة المباعة (POS)', Type:'المصروفات', ParentCode:'51', Nature:'مدين', Description:'سعر تكلفة الأصناف المباعة', Balance:0},
  {Code:'5103', Name:'تكلفة صيانة وضمان مجاني', Type:'المصروفات', ParentCode:'51', Nature:'مدين', Description:'تكلفة قطع الغيار والعمالة المستهلكة في إصلاحات الضمان المجاني', Balance:0},
  {Code:'52', Name:'المصروفات التشغيلية والعمومية', Type:'المصروفات', ParentCode:'5', Nature:'مدين', Description:'مصاريف إدارة وتشغيل مركز الصيانة', Balance:0},
  {Code:'5201', Name:'إيجار المقر ومركز الصيانة', Type:'المصروفات', ParentCode:'52', Nature:'مدين', Description:'إيجار المحل أو مركز الصيانة', Balance:0},
  {Code:'5202', Name:'الكهرباء والمياه والإنترنت والمرافق', Type:'المصروفات', ParentCode:'52', Nature:'مدين', Description:'فواتير المرافق الشهرية', Balance:0},
  {Code:'5203', Name:'رواتب ومكافآت الفنيين والموظفين', Type:'المصروفات', ParentCode:'52', Nature:'مدين', Description:'الأجور والمكافآت', Balance:0},
  {Code:'5204', Name:'بوفيه ونثريات وضيافة', Type:'المصروفات', ParentCode:'52', Nature:'مدين', Description:'مشروبات ومستلزمات يومية', Balance:0},
  {Code:'5205', Name:'دعاية وإعلان وتسويق', Type:'المصروفات', ParentCode:'52', Nature:'مدين', Description:'إعلانات ممولة ومطبوعات', Balance:0},
  {Code:'5206', Name:'أدوات ومستهلكات مركز الصيانة', Type:'المصروفات', ParentCode:'52', Nature:'مدين', Description:'قصدير، فلكس، أسلاك، شيلد، مفكات...', Balance:0},
  {Code:'5207', Name:'شحن وتوصيل ونقليات', Type:'المصروفات', ParentCode:'52', Nature:'مدين', Description:'مصاريف الشحن والمواصلات', Balance:0},
  {Code:'5208', Name:'مصروفات تشغيلية أخرى وفروق الدرج', Type:'المصروفات', ParentCode:'52', Nature:'مدين', Description:'مصروفات متنوعة ونثريات وفروق الدرج', Balance:0},
  {Code:'5209', Name:'عجز وفروق الجرد المخزني', Type:'المصروفات', ParentCode:'52', Nature:'مدين', Description:'فروق وعجز الجرد الدوري للمخزن', Balance:0},
  {Code:'4201', Name:'إيرادات وأرباح متنوعة وزيادة الجرد', Type:'الإيرادات', ParentCode:'42', Nature:'دائن', Description:'إيرادات وأرباح متنوعة وفائض الجرد المخزني', Balance:0}
];

const EXPENSE_ACCOUNT_MAP = {
  'إيجار': '5201',
  'كهرباء ومياه': '5202',
  'رواتب وسلفيات': '5203',
  'رواتب': '5203',
  'سلفيات': '1106',
  'سلف موظفين': '1106',
  'سلفة': '1106',
  'سداد سلفيات': '1106',
  'مشتريات موظفين': '1107',
  'سداد مشتريات موظفين': '1107',
  'بوفيه ونثريات': '5204',
  'نثريات': '5204',
  'بوفيه': '5204',
  'ضيافة': '5204',
  'دعاية وإعلانات': '5205',
  'تسويق': '5205',
  'أدوات وصيانة مقر': '5206',
  'أدوات ومستهلكات': '5206',
  'شحن وتوصيل': '5207',
  'مصروفات أخرى': '5208',
  'عجز جرد مخزني': '5209',
  'فروق جرد': '5209',
  'مسحوبات شخصية': '3103',
  'جاري الشركاء': '3103',
  'سداد موردين ومشتريات': '2101',
  'سداد موردين': '2101'
};

async function loadAccounts(){
  const rows = await apiGet('getAccounts');
  let finalAccounts = (Array.isArray(rows) && rows.length) ? rows : DEFAULT_ACCOUNTS;
  // Ensure default accounts like 1106, 1107 exist
  DEFAULT_ACCOUNTS.forEach(defAcc => {
    if(!finalAccounts.some(a => String(a.Code) === String(defAcc.Code))){
      finalAccounts.push({ ...defAcc });
    }
  });
  state.accounts = finalAccounts;
  setCache('accounts', finalAccounts);
  if(typeof invalidateAccountStatsCache === 'function') invalidateAccountStatsCache();
  return finalAccounts;
}
async function saveAccountRemote(acc){
  const idx = state.accounts.findIndex(x=>String(x.Code)===String(acc.Code));
  if(idx>-1) state.accounts[idx] = acc; else state.accounts.push(acc);
  setCache('accounts', state.accounts);
  if(typeof invalidateAccountStatsCache === 'function') invalidateAccountStatsCache();
  return apiPost('saveAccount', {data:acc});
}
async function deleteAccountRemote(code){
  if(!state.user) throw new Error('يجب تسجيل الدخول لحذف الحساب');
  const cleanCode = String(code || '').trim();
  // Prevent deleting parent/summary accounts or any account referenced by posted journal entries
  const hasChildren = (state.accounts || []).some(a => String(a.ParentCode || '').trim() === cleanCode);
  if (hasChildren) {
    throw new Error(`لا يمكن حذف الحساب الرئيسي (${cleanCode}) لوجود حسابات فرعية تابعة له`);
  }
  const hasJournalRefs = (state.journalEntries || []).some(je => {
    const lines = (typeof tryParseJsonArray === 'function')
      ? tryParseJsonArray(je.LinesJSON, Array.isArray(je.Lines) ? je.Lines : [], `deleteAccount:${je.ID || ''}`)
      : (Array.isArray(je.Lines) ? je.Lines : []);
    return lines.some(l => String(l.AccountCode || '').trim() === cleanCode);
  });
  if (hasJournalRefs) {
    throw new Error(`لا يمكن حذف الحساب (${cleanCode}) لوجود قيود يومية مرحلة مرتبطة به`);
  }
  const prevAccounts = [...(state.accounts || [])];
  state.accounts = state.accounts.filter(x => String(x.Code) !== cleanCode);
  setCache('accounts', state.accounts);
  if(typeof invalidateAccountStatsCache === 'function') invalidateAccountStatsCache();
  try {
    return await apiPost('deleteAccount', {code: cleanCode, role: state.user.role});
  } catch (err) {
    state.accounts = prevAccounts;
    setCache('accounts', state.accounts);
    if(typeof invalidateAccountStatsCache === 'function') invalidateAccountStatsCache();
    throw err;
  }
}

function getNextJournalEntryNumber(){
  const list = state.journalEntries || [];
  const y = new Date().getFullYear();
  const prefix = `JE-${y}-`;
  let maxNum = 0;
  list.forEach(e => {
    if (e.EntryNumber && String(e.EntryNumber).startsWith(prefix)) {
      const n = parseInt(String(e.EntryNumber).replace(prefix, ''), 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return `${prefix}${String(maxNum + 1).padStart(5, '0')}`;
}

function reconcileHistoricalJournalEntries(){
  if (!state.journalEntries) state.journalEntries = [];
  const existingRefs = new Set((state.journalEntries || []).map(e => `${e.ReferenceType}_${e.ReferenceID}`));
  const newEntries = [];

  const isElectronicPay = (method) => {
    const p = String(method || '').toLowerCase();
    return p.includes('بنك') || p.includes('bank') ||
           p.includes('فيزا') || p.includes('visa') || p.includes('card') ||
           p.includes('انستاباي') || p.includes('إنستاباي') || p.includes('instapay') ||
           p.includes('محفظ') || p.includes('wallet') ||
           p.includes('فودافون') || p.includes('vodafone') ||
           p.includes('إلكتروني') || p.includes('الكتروني');
  };

  // 1. Reconcile Payments (F2: Route to 2102 deposit or 1103 debt settlement - never 4101)
  (state.payments || []).forEach(p => {
    const payId = p.ID || `p_${p.ReceiptID}_${p.Amount}_${p.Date}`;
    const refKey = `Receipt_Payment_${payId}`;
    const legacyKey = `Receipt_${p.ReceiptID || p.ID}`;
    if (!existingRefs.has(refKey) && !existingRefs.has(legacyKey)) {
      const numAmt = Number(p.Amount || 0);
      if (numAmt > 0) {
        const r = (state.receipts || []).find(x => String(x.id) === String(p.ReceiptID) || String(x.receiptNumber) === String(p.ReceiptID));
        const isDelivered = r && (r.status === 'تم التسليم' || r.status === 'delivered');

        const payMethod = p.PaymentMethod || 'نقدي (كاش)';
        const isBank = isElectronicPay(payMethod);
        const debitCode = isBank ? '1102' : '1101';
        const debitName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';

        const creditCode = isDelivered ? '1103' : '2102';
        const creditName = isDelivered ? 'العملاء والمدينون' : 'أمانات ومقدمات عملاء الصيانة';
        const desc = isDelivered 
          ? `تحصيل مديونية صيانة [${payMethod}] (${p.Note || 'سداد متبقي'})`
          : `تحصيل دفعة مقدمة صيانة [${payMethod}] (${p.Note || 'مقدم صيانة'})`;

        const entry = {
          ID: 'je_hist_p_' + payId,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (p.Date || new Date().toISOString()).slice(0, 10),
          Description: desc,
          ReferenceType: 'Receipt_Payment',
          ReferenceID: payId,
          Lines: [
            { AccountCode: debitCode, AccountName: debitName, Debit: numAmt, Credit: 0, Notes: `تحصيل عبر ${payMethod}` },
            { AccountCode: creditCode, AccountName: creditName, Debit: 0, Credit: numAmt, Notes: isDelivered ? `سداد مديونية إيصال #${p.ReceiptID}` : `مقدم صيانة إيصال #${p.ReceiptID}` }
          ],
          TotalDebit: numAmt,
          TotalCredit: numAmt,
          By: p.By || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(entry.Lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey);
      }
    }
  });

  // 2. Reconcile POS Sales
  (state.sales || []).forEach(s => {
    const refKey = `POS_Sale_${s.ID}`;
    const legacyKey = `Sale_${s.ID}`;
    if (!existingRefs.has(refKey) && !existingRefs.has(legacyKey)) {
      const total = Number(s.Total || 0);
      const rawPaid = Number(s.AmountPaid != null ? s.AmountPaid : total);
      const change = Number(s.ChangeDue != null ? s.ChangeDue : (rawPaid > total ? rawPaid - total : 0));
      const paid = Math.min(total, Math.max(0, round2(rawPaid - change)));
      if (total > 0) {
        const lines = [];

        // Check if multi-payment split exists
        let splits = null;
        if (s.SplitsJSON) {
          try { splits = JSON.parse(s.SplitsJSON); } catch(e){}
        } else if (Array.isArray(s.PaymentSplits)) {
          splits = s.PaymentSplits;
        }

        if (Array.isArray(splits) && splits.length > 0) {
          let splitSum = 0;
          splits.forEach(sp => {
            const sAmt = Number(sp.amount || 0);
            if (sAmt <= 0) return;
            splitSum += sAmt;
            const mId = String(sp.methodId || '').toLowerCase();
            const isEmpCr = mId === 'employee_credit' || mId === 'employee' || mId.includes('موظف');
            const isCr = mId === 'credit' || mId.includes('آجل') || mId.includes('اجل') || isEmpCr;
            const isBk = isElectronicPay(mId) || isElectronicPay(sp.methodName);
            const accCode = isEmpCr ? '1107' : (isCr ? '1103' : (isBk ? '1102' : '1101'));
            const accName = isEmpCr ? 'مشتريات الموظفين بالآجل' : (isCr ? 'العملاء والمدينون' : (isBk ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)'));
            lines.push({ AccountCode: accCode, AccountName: accName, Debit: sAmt, Credit: 0, Notes: `مقبوضات مبيعات [${sp.methodName || sp.methodId || 'نقدي'}]` });
          });
          if (round2(splitSum) < round2(total)) {
            const remainder = round2(total - splitSum);
            const hasEmp = splits.some(sp => String(sp.methodId || '').toLowerCase().includes('employee') || String(sp.methodId || '').includes('موظف'));
            const remCode = hasEmp ? '1107' : '1103';
            const remName = hasEmp ? 'مشتريات الموظفين بالآجل' : 'العملاء والمدينون';
            lines.push({ AccountCode: remCode, AccountName: remName, Debit: remainder, Credit: 0, Notes: `متبقي آجل مبيعات POS للعميل ${s.CustomerName || ''}` });
          }
        } else {
          const pMethod = s.PaymentMethod || 'نقدي';
          const pLow = String(pMethod).toLowerCase();
          const isEmpCr = pLow === 'employee_credit' || pLow.includes('موظف') || pLow.includes('employee');
          const isBank = isElectronicPay(pMethod);
          const isCredit = pLow.includes('آجل') || pLow.includes('اجل') || isEmpCr;
          const debitCode = isEmpCr ? '1107' : (isCredit ? '1103' : (isBank ? '1102' : '1101'));
          const debitName = isEmpCr ? 'مشتريات الموظفين بالآجل' : (isCredit ? 'العملاء والمدينون' : (isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)'));

          if (isCredit) {
            lines.push({ AccountCode: debitCode, AccountName: debitName, Debit: total, Credit: 0, Notes: isEmpCr ? `آجل مشتريات موظف (${s.CustomerName || ''})` : `آجل مبيعات POS للعميل ${s.CustomerName || ''}` });
          } else {
            if (paid > 0) {
              lines.push({ AccountCode: debitCode, AccountName: debitName, Debit: paid, Credit: 0, Notes: `مقبوضات مبيعات POS [${pMethod}]` });
            }
            if (total > paid) {
              const unpaidCode = isEmpCr ? '1107' : '1103';
              const unpaidName = isEmpCr ? 'مشتريات الموظفين بالآجل' : 'العملاء والمدينون';
              lines.push({ AccountCode: unpaidCode, AccountName: unpaidName, Debit: round2(total - paid), Credit: 0, Notes: isEmpCr ? `متبقي آجل موظف (${s.CustomerName || ''})` : `آجل مبيعات POS للعميل ${s.CustomerName || ''}` });
            }
          }
        }

        const taxAmt = Math.max(0, Number(s.TaxAmount || 0));
        const netRevenue = Math.max(0, Math.round((total - taxAmt) * 100) / 100);
        lines.push({ AccountCode: '4102', AccountName: 'إيرادات مبيعات بضائع وقطع غيار', Debit: 0, Credit: netRevenue, Notes: `فاتورة مبيعات #${s.ID.slice(-8)}` });
        if (taxAmt > 0) {
          lines.push({ AccountCode: '2104', AccountName: 'ضريبة القيمة المضافة المستحقة (مخرجات)', Debit: 0, Credit: taxAmt, Notes: `ضريبة مخرجات مبيعات POS #${s.ID.slice(-8)}` });
        }

        // COGS & Inventory Asset reduction [F4]
        let histCOGS = 0;
        if (s.ItemsJSON) {
          try {
            const its = JSON.parse(s.ItemsJSON);
            if (Array.isArray(its)) {
              its.forEach(it => {
                if (it.itemId && String(it.itemId).startsWith('srv_')) return;
                const inv = (state.inventory || []).find(x => String(x.ID) === String(it.itemId || it.id));
                const buy = Number(it.costAtSale != null ? it.costAtSale : (it.purchasePrice != null ? it.purchasePrice : (inv ? inv.PurchasePrice : 0))) || 0;
                histCOGS += Math.round(buy * Number(it.qty || 1) * 100) / 100;
              });
            }
          } catch(e) {}
        }
        if (histCOGS > 0) {
          lines.push(
            { AccountCode: '5102', AccountName: 'تكلفة البضاعة المباعة (POS)', Debit: histCOGS, Credit: 0, Notes: `تكلفة مبيعات فاتورة #${s.ID.slice(-8)}` },
            { AccountCode: '1104', AccountName: 'مخزون البضائع وقطع الغيار', Debit: 0, Credit: histCOGS, Notes: `صرف مخزون أصناف مباعة (${s.ItemsSummary || ''})` }
          );
        }

        const entryTot = Math.round((total + histCOGS) * 100) / 100;
        const entry = {
          ID: 'je_hist_s_' + s.ID,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (s.Date || new Date().toISOString()).slice(0, 10),
          Description: `مبيعات كاشير POS (${s.ItemsSummary || 'أصناف متنوعة'})`,
          ReferenceType: 'POS_Sale',
          ReferenceID: s.ID,
          Lines: lines,
          TotalDebit: entryTot,
          TotalCredit: entryTot,
          By: s.By || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(entry.Lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey);
        existingRefs.add(legacyKey);
      }
    }
  });

  // 3. Reconcile Purchases
  (state.purchases || []).forEach(pur => {
    const refKey = `Purchase_${pur.ID}`;
    if (!existingRefs.has(refKey)) {
      const total = Number(pur.Total || 0);
      const paid = Number(pur.AmountPaid != null ? pur.AmountPaid : 0);
      if (total > 0) {
        const taxAmt = Math.max(0, Number(pur.TaxAmount || 0));
        const netCost = Math.max(0, Math.round((total - taxAmt) * 100) / 100);
        const lines = [
          { AccountCode: '1104', AccountName: 'مخزون البضائع وقطع الغيار', Debit: netCost, Credit: 0, Notes: `شراء أصناف من المورد (${pur.Supplier || ''})` }
        ];
        if (taxAmt > 0) {
          lines.push({ AccountCode: '1105', AccountName: 'ضريبة القيمة المضافة القابلة للخصم (مدخلات)', Debit: taxAmt, Credit: 0, Notes: `ضريبة مدخلات مشتريات #${pur.ID.slice(-8)}` });
        }
        if (paid > 0) {
          const isBankPur = isElectronicPay(pur.PaymentMethod);
          const payAcc = isBankPur ? '1102' : '1101';
          const payName = isBankPur ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
          lines.push({ AccountCode: payAcc, AccountName: payName, Debit: 0, Credit: paid, Notes: `سداد ${isBankPur ? 'إلكتروني/بنكي' : 'نقدي'} لفاتورة شراء` });
        }
        if (total > paid) {
          lines.push({ AccountCode: '2101', AccountName: 'الموردون والدائنون', Debit: 0, Credit: total - paid, Notes: `مستحقات آجلة للمورد (${pur.Supplier || ''})` });
        }
        const entry = {
          ID: 'je_hist_pur_' + pur.ID,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (pur.Date || new Date().toISOString()).slice(0, 10),
          Description: `فاتورة شراء مخزون من المورد [${pur.Supplier || ''}]`,
          ReferenceType: 'Purchase',
          ReferenceID: pur.ID,
          Lines: lines,
          TotalDebit: total,
          TotalCredit: total,
          By: pur.By || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(entry.Lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey);
      }
    }
  });

  // 4. Reconcile Delivered Receipts Revenue (F2: Full revenue recognized once at delivery)
  (state.receipts || []).forEach(r => {
    if (r.status === 'تم التسليم' || r.status === 'delivered') {
      const refKey = `Receipt_Delivery_${r.id}`;
      const legacyKey1 = `Receipt_Revenue_${r.id}`;
      const legacyKey2 = `DeliveryCredit_${r.id}`;
      const legacyKey3 = `DeliveryCredit_${r.receiptNumber}`;
      const legacyKey4 = `Receipt_Debt_${r.id}`;
      if (!existingRefs.has(refKey) && !existingRefs.has(legacyKey1) && !existingRefs.has(legacyKey2) && !existingRefs.has(legacyKey3) && !existingRefs.has(legacyKey4)) {
        const cost = Number(r.cost || 0);
        const partsCost = Number(r.partsCost || 0);
        const otherCost = Number(r.otherAccountAmount || 0);
        const totalCost = cost + partsCost + otherCost;

        if (totalCost > 0) {
          const rPayments = (state.payments || []).filter(p => 
            String(p.ReceiptID) === String(r.id) || 
            (r.receiptNumber && String(p.ReceiptID) === String(r.receiptNumber))
          );
          let depositPaid = 0;
          if (rPayments.length > 0) {
            depositPaid = rPayments
              .filter(p => {
                const n = String(p.Note || '');
                return n.includes('مقدم') || (!n.includes('متبقي') && !n.includes('تسليم'));
              })
              .reduce((sum, p) => sum + Number(p.Amount || 0), 0);
            depositPaid = Math.min(totalCost, depositPaid);
          } else {
            depositPaid = Math.min(totalCost, Math.max(0, Number(r.deposit || 0)));
          }
          const remainingDebt = Math.max(0, totalCost - depositPaid);
          const rNum = r.receiptNumber || r.id;
          const custName = (r.customer && r.customer.name) || r.CustomerName || 'عميل';

          const lines = [];
          if (depositPaid > 0) {
            lines.push({
              AccountCode: '2102', AccountName: 'أمانات ومقدمات عملاء الصيانة',
              Debit: depositPaid, Credit: 0,
              Notes: `تسوية الدفعة المقدمة لإيصال صيانة #${rNum}`
            });
          }
          if (remainingDebt > 0) {
            lines.push({
              AccountCode: '1103', AccountName: 'العملاء والمدينون',
              Debit: remainingDebt, Credit: 0,
              Notes: `مستحقات آجل تسليم جهاز إيصال #${rNum}`
            });
          }
          lines.push({
            AccountCode: '4101', AccountName: 'إيرادات خدمات صيانة وتصليح',
            Debit: 0, Credit: totalCost,
            Notes: `إيراد صيانة جهاز إيصال #${rNum}`
          });

          const entry = {
            ID: 'je_hist_rd_' + r.id,
            EntryNumber: getNextJournalEntryNumber(),
            Date: (r.deliveryDate || r.date || new Date().toISOString()).slice(0, 10),
            Description: `إثبات إيراد تسليم جهاز إيصال #${rNum} - العميل: ${custName}`,
            ReferenceType: 'Receipt_Delivery',
            ReferenceID: String(r.id),
            Lines: lines,
            TotalDebit: totalCost,
            TotalCredit: totalCost,
            By: r.updatedBy || 'نظام'
          };
          entry.LinesJSON = JSON.stringify(lines);
          newEntries.push(entry);
          state.journalEntries.push(entry);
          existingRefs.add(refKey);
        }
      }
    }
  });

  // 5. Reconcile Invoices (F7)
  (state.invoices || []).forEach(inv => {
    const refKey = `Invoice_${inv.ID}`;
    if (!existingRefs.has(refKey)) {
      const total = Number(inv.Total || 0);
      const paid = Number(inv.AmountPaid != null ? inv.AmountPaid : (inv.Status === 'مدفوعة' ? total : 0));
      if (total > 0) {
        const isBank = isElectronicPay(inv.PaymentMethod);
        const debitCode = isBank ? '1102' : '1101';
        const debitName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
        const lines = [];
        if (paid > 0) {
          lines.push({ AccountCode: debitCode, AccountName: debitName, Debit: paid, Credit: 0, Notes: `تحصيل فاتورة مبيعات #${inv.InvoiceNumber || inv.ID}` });
        }
        if (total > paid) {
          lines.push({ AccountCode: '1103', AccountName: 'العملاء والمدينون', Debit: total - paid, Credit: 0, Notes: `آجل فاتورة مبيعات للعميل ${inv.CustomerName || ''}` });
        }
        const taxAmt = Math.max(0, Number(inv.TaxAmount || 0));
        const netRev = Math.max(0, Math.round((total - taxAmt) * 100) / 100);
        const isCctvInv = inv.AccountCode === '4103' ||
                          inv.ReferenceType === 'مشروع كاميرات' ||
                          inv.ReferenceType === 'عرض سعر' ||
                          inv.ReferenceType === 'عقد صيانة' ||
                          inv.ReferenceType === 'مرحلة مشروع' ||
                          inv.ReferenceType === 'ProjectMilestone';
        const invRevCode = isCctvInv ? '4103' : (inv.AccountCode || '4102');
        const invRevName = (typeof getAccountName === 'function')
          ? getAccountName(invRevCode, isCctvInv ? 'إيرادات تركيب كاميرات وأنظمة' : 'إيرادات مبيعات بضائع وقطع غيار')
          : (isCctvInv ? 'إيرادات تركيب كاميرات وأنظمة' : 'إيرادات مبيعات بضائع وقطع غيار');
        lines.push({ AccountCode: invRevCode, AccountName: invRevName, Debit: 0, Credit: netRev, Notes: `فاتورة مبيعات #${inv.InvoiceNumber || inv.ID}` });
        if (taxAmt > 0) {
          lines.push({ AccountCode: '2104', AccountName: 'ضريبة القيمة المضافة المستحقة (مخرجات)', Debit: 0, Credit: taxAmt, Notes: `ضريبة مخرجات فاتورة #${inv.InvoiceNumber || inv.ID}` });
        }

        const entry = {
          ID: 'je_hist_inv_' + inv.ID,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (inv.Date || new Date().toISOString()).slice(0, 10),
          Description: `فاتورة مبيعات #${inv.InvoiceNumber || inv.ID} (${inv.CustomerName || 'عميل'})`,
          ReferenceType: 'Invoice',
          ReferenceID: inv.ID,
          Lines: lines,
          TotalDebit: total,
          TotalCredit: total,
          By: inv.By || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(entry.Lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey);
      }
    }
  });

  // 6. Reconcile Operating Expenses, Supplier Payments, Owner Drawings & POS Returns
  (state.expenses || []).forEach(exp => {
    const amt = Number(exp.Amount || 0);
    if (amt <= 0) return;

    const cat = exp.Category || 'مصروفات أخرى';
    const isSupplier = cat === 'سداد موردين ومشتريات' || String(cat).includes('مورد') || exp.Type === 'supplier';
    const isDraw = cat === 'مسحوبات شخصية' || cat === 'جاري الشركاء' || String(exp.Title || '').includes('مسحوبات');
    const isIncome = exp.Type === 'in' || exp.Type === 'income';
    const isPosReturn = cat === 'مرتجع مبيعات POS' || exp.AccountCode === '4102-RET' || exp.Type === 'pos_return';
    const isHrAdvanceOrPayroll = String(exp.ID || '').startsWith('exp_adv_') || String(exp.ID || '').startsWith('exp_rep_') || String(exp.ID || '').startsWith('exp_purrep_') || String(exp.ID || '').startsWith('exp_payroll_');

    if (isHrAdvanceOrPayroll) {
      // Handled specifically by HR advances, repayments and payroll reconcilers below
      return;
    }

    const payMethod = exp.PaymentMethod || 'نقدي';
    const isBank = isElectronicPay(payMethod);
    const cashOrBankCode = isBank ? '1102' : '1101';
    const cashOrBankName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';

    if (isSupplier) {
      const refKey1 = `SupplierPayment_${exp.ID}`;
      const refKey2 = `Expense_${exp.ID}`;
      if (!existingRefs.has(refKey1) && !existingRefs.has(refKey2)) {
        const entry = {
          ID: 'je_hist_sup_' + exp.ID,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (exp.Date || new Date().toISOString()).slice(0, 10),
          Description: `سند صرف وسداد مورد: ${exp.Title || cat} - [${payMethod}]`,
          ReferenceType: 'SupplierPayment',
          ReferenceID: String(exp.ID),
          Lines: [
            { AccountCode: '2101', AccountName: 'الموردون والدائنون', Debit: amt, Credit: 0, Notes: exp.Title || `سداد للمورد` },
            { AccountCode: cashOrBankCode, AccountName: cashOrBankName, Debit: 0, Credit: amt, Notes: `صرف عبر [${payMethod}]` }
          ],
          TotalDebit: amt,
          TotalCredit: amt,
          By: exp.By || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(entry.Lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey1);
        existingRefs.add(refKey2);
      }
    } else if (isDraw) {
      const refKey1 = `CashOut_${exp.ID}`;
      const refKey2 = `Expense_${exp.ID}`;
      if (!existingRefs.has(refKey1) && !existingRefs.has(refKey2)) {
        const entry = {
          ID: 'je_hist_draw_' + exp.ID,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (exp.Date || new Date().toISOString()).slice(0, 10),
          Description: `منصرف مسحوبات: ${exp.Title || cat} - [${payMethod}]`,
          ReferenceType: 'CashOut',
          ReferenceID: String(exp.ID),
          Lines: [
            { AccountCode: '3103', AccountName: 'جاري الشركاء والمسحوبات', Debit: amt, Credit: 0, Notes: exp.Title || `مسحوبات شخصية` },
            { AccountCode: cashOrBankCode, AccountName: cashOrBankName, Debit: 0, Credit: amt, Notes: `صرف عبر [${payMethod}]` }
          ],
          TotalDebit: amt,
          TotalCredit: amt,
          By: exp.By || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(entry.Lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey1);
        existingRefs.add(refKey2);
      }
    } else if (isPosReturn) {
      const refKey1 = `POS_Return_${exp.ID}`;
      const refKey2 = `Expense_${exp.ID}`;
      if (!existingRefs.has(refKey1) && !existingRefs.has(refKey2)) {
        const entry = {
          ID: 'je_hist_ret_' + exp.ID,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (exp.Date || new Date().toISOString()).slice(0, 10),
          Description: `مرتجع مبيعات POS: ${exp.Title || cat} - [${payMethod}]`,
          ReferenceType: 'POS_Return',
          ReferenceID: String(exp.ID),
          Lines: [
            { AccountCode: '4102', AccountName: 'مردودات ومسموحات مبيعات الأجهزة والإكسسوار', Debit: amt, Credit: 0, Notes: exp.Title || `مرتجع مبيعات` },
            { AccountCode: cashOrBankCode, AccountName: cashOrBankName, Debit: 0, Credit: amt, Notes: `رد المبلغ عبر [${payMethod}]` }
          ],
          TotalDebit: amt,
          TotalCredit: amt,
          By: exp.By || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(entry.Lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey1);
        existingRefs.add(refKey2);
      }
    } else if (!isIncome) {
      const refKey = `Expense_${exp.ID}`;
      if (!existingRefs.has(refKey)) {
        const debitCode = EXPENSE_ACCOUNT_MAP[cat] || exp.AccountCode || '5208';
        const debitAcc = (state.accounts || []).find(a => String(a.Code) === String(debitCode));
        const debitName = debitAcc ? debitAcc.Name : (cat || 'مصروفات تشغيلية');

        const entry = {
          ID: 'je_hist_exp_' + exp.ID,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (exp.Date || new Date().toISOString()).slice(0, 10),
          Description: `مصروف تشغيلي: ${cat} - ${exp.Title || exp.Notes || ''}`.trim(),
          ReferenceType: 'Expense',
          ReferenceID: String(exp.ID),
          Lines: [
            { AccountCode: debitCode, AccountName: debitName, Debit: amt, Credit: 0, Notes: exp.Notes || cat },
            { AccountCode: cashOrBankCode, AccountName: cashOrBankName, Debit: 0, Credit: amt, Notes: `سداد عبر ${payMethod}` }
          ],
          TotalDebit: amt,
          TotalCredit: amt,
          By: exp.By || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(entry.Lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey);
      }
    }
  });

  // 6b. Reconcile POS Returns from state.returns if not reconciled via expenses
  (state.returns || []).forEach(ret => {
    const amt = Number(ret.RefundAmount || 0);
    if (amt <= 0) return;
    const refKey1 = `POS_Return_${ret.ID}`;
    const refKey2 = `POS_Return_${ret.SaleID}`;
    const refKey3 = `Expense_ret_${ret.ID}`;
    if (!existingRefs.has(refKey1) && !existingRefs.has(refKey2) && !existingRefs.has(refKey3)) {
      const payMethod = ret.RefundMethod || 'نقدي';
      const isBank = isElectronicPay(payMethod);
      const isCredit = payMethod.includes('آجل') || payMethod.includes('اجل');
      const creditCode = isCredit ? '1103' : (isBank ? '1102' : '1101');
      const creditName = isCredit ? 'العملاء والمدينون' : (isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)');

      const entry = {
        ID: 'je_hist_ret_rec_' + ret.ID,
        EntryNumber: getNextJournalEntryNumber(),
        Date: (ret.Date || new Date().toISOString()).slice(0, 10),
        Description: `مرتجع مبيعات POS: أصناف (${ret.ItemsSummary || ''}) - [${payMethod}]`,
        ReferenceType: 'POS_Return',
        ReferenceID: String(ret.SaleID || ret.ID),
        Lines: [
          { AccountCode: '4102', AccountName: 'مردودات ومسموحات مبيعات الأجهزة والإكسسوار', Debit: amt, Credit: 0, Notes: `مرتجع مبيعات للعميل ${ret.CustomerName || ''}` },
          { AccountCode: creditCode, AccountName: creditName, Debit: 0, Credit: amt, Notes: `رد واسترداد عبر [${payMethod}]` }
        ],
        TotalDebit: amt,
        TotalCredit: amt,
        By: ret.By || 'نظام'
      };
      entry.LinesJSON = JSON.stringify(entry.Lines);
      newEntries.push(entry);
      state.journalEntries.push(entry);
      existingRefs.add(refKey1);
      existingRefs.add(refKey2);
      existingRefs.add(refKey3);
    }
  });

  // 7. Reconcile Employee Advances (Dr 1106 / Cr 1101 or 1102)
  (state.employeeAdvances || []).forEach(adv => {
    const refKey = `Employee_Advance_${adv.ID}`;
    if (!existingRefs.has(refKey)) {
      const amt = Number(adv.Amount || 0);
      if (amt > 0) {
        const pMethod = adv.PaymentMethod || 'نقدي (الخزينة الرئيسية)';
        const isBank = isElectronicPay(pMethod);
        const creditCode = isBank ? '1102' : '1101';
        const creditName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
        const empName = adv.EmployeeName || 'الموظف';
        const lines = [
          { AccountCode: '1106', AccountName: 'سلف وعهد الموظفين', Debit: amt, Credit: 0, Notes: `صرف سلفة للموظف (${empName})` },
          { AccountCode: creditCode, AccountName: creditName, Debit: 0, Credit: amt, Notes: `صرف نقدي عبر [${pMethod}]` }
        ];
        const entry = {
          ID: 'je_hist_adv_' + adv.ID,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (adv.Date || new Date().toISOString()).slice(0, 10),
          Description: `صرف سلفة للموظف (${empName}) بمبلغ ${amt} ج.م [${pMethod}]`,
          ReferenceType: 'Employee_Advance',
          ReferenceID: String(adv.ID),
          Lines: lines,
          TotalDebit: amt,
          TotalCredit: amt,
          By: adv.CreatedBy || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey);
      }
    }
  });

  // 8. Reconcile Employee Advance Repayments & Purchase Repayments
  (state.employeeAdvanceRepayments || []).forEach(rep => {
    if (String(rep.Type || '').includes('payroll') || rep.Type === 'payroll_deduction' || rep.Type === 'payroll_purchase_deduction') return;
    const isPurchaseRep = rep.Type === 'purchase_repayment_cash' || rep.Type === 'purchase_repayment';
    const refType = isPurchaseRep ? 'Employee_Purchase_Repayment' : 'Advance_Repayment';
    const refKey = `${refType}_${rep.ID}`;

    if (!existingRefs.has(refKey)) {
      const amt = Number(rep.Amount || 0);
      if (amt > 0) {
        const pMethod = rep.PaymentMethod || 'نقدي (الخزينة الرئيسية)';
        const isBank = isElectronicPay(pMethod);
        const debitCode = isBank ? '1102' : '1101';
        const debitName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
        const empName = rep.EmployeeName || 'الموظف';
        const creditCode = isPurchaseRep ? '1107' : '1106';
        const creditName = isPurchaseRep ? 'مشتريات الموظفين بالآجل' : 'سلف وعهد الموظفين';
        const desc = isPurchaseRep 
          ? `تحصيل سداد مشتريات الموظف (${empName}) بالآجل بمبلغ ${amt} ج.م [${pMethod}]`
          : `تحصيل سداد سلفة الموظف (${empName}) بمبلغ ${amt} ج.م [${pMethod}]`;
        const lines = [
          { AccountCode: debitCode, AccountName: debitName, Debit: amt, Credit: 0, Notes: `تحصيل عبر [${pMethod}]` },
          { AccountCode: creditCode, AccountName: creditName, Debit: 0, Credit: amt, Notes: isPurchaseRep ? `سداد مشتريات موظف (${empName})` : `سداد سلفة للموظف (${empName})` }
        ];
        const entry = {
          ID: 'je_hist_rep_' + rep.ID,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (rep.Date || new Date().toISOString()).slice(0, 10),
          Description: desc,
          ReferenceType: refType,
          ReferenceID: String(rep.ID),
          Lines: lines,
          TotalDebit: amt,
          TotalCredit: amt,
          By: rep.CreatedBy || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey);
      }
    }
  });

  // 9. Reconcile Monthly Payroll Runs
  (state.payrollRuns || []).forEach(pr => {
    const refKey = `Payroll_Run_${pr.ID}`;
    if (!existingRefs.has(refKey)) {
      const gross = Number(pr.TotalGross || 0);
      if (gross > 0) {
        let lines = null;
        if (typeof buildPayrollJournalLines === 'function') {
          lines = buildPayrollJournalLines({
            month: pr.Month,
            totalGross: pr.TotalGross,
            totalAdvancesDeducted: pr.TotalAdvancesDeducted,
            totalPurchasesDeducted: pr.TotalPurchasesDeducted,
            totalPenalties: pr.TotalPenalties,
            totalNetPaid: pr.TotalNetPaid,
            paymentMethod: pr.PaymentMethod
          });
        } else if (typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.buildPayrollJournalLines === 'function') {
          lines = FinanceEngine.buildPayrollJournalLines({
            month: pr.Month,
            totalGross: pr.TotalGross,
            totalAdvancesDeducted: pr.TotalAdvancesDeducted,
            totalPurchasesDeducted: pr.TotalPurchasesDeducted,
            totalPenalties: pr.TotalPenalties,
            totalNetPaid: pr.TotalNetPaid,
            paymentMethod: pr.PaymentMethod
          });
        }
        if (!lines || lines.length === 0) {
          const adv = Number(pr.TotalAdvancesDeducted || 0);
          const pur = Number(pr.TotalPurchasesDeducted || 0);
          const pen = Number(pr.TotalPenalties || 0);
          const net = Number(pr.TotalNetPaid || 0);
          const isBank = isElectronicPay(pr.PaymentMethod);
          const payoutCode = isBank ? '1102' : '1101';
          const payoutName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
          lines = [
            { AccountCode: '5203', AccountName: 'رواتب ومكافآت الفنيين والموظفين', Debit: gross, Credit: 0, Notes: `إجمالي استحقاق مسير رواتب شهر [${pr.Month}]` }
          ];
          if (adv > 0) lines.push({ AccountCode: '1106', AccountName: 'سلف وعهد الموظفين', Debit: 0, Credit: adv, Notes: `استقطاع سلف شهر [${pr.Month}]` });
          if (pur > 0) lines.push({ AccountCode: '1107', AccountName: 'مشتريات الموظفين بالآجل', Debit: 0, Credit: pur, Notes: `استقطاع مشتريات شهر [${pr.Month}]` });
          if (pen > 0) lines.push({ AccountCode: '4201', AccountName: 'إيرادات وأرباح متنوعة وزيادة الجرد', Debit: 0, Credit: pen, Notes: `تسوية جزاءات شهر [${pr.Month}]` });
          if (net > 0) lines.push({ AccountCode: payoutCode, AccountName: payoutName, Debit: 0, Credit: net, Notes: `صرف صافي الرواتب شهر [${pr.Month}]` });
        }
        const entry = {
          ID: 'je_hist_pr_' + pr.ID,
          EntryNumber: getNextJournalEntryNumber(),
          Date: (pr.Date || new Date().toISOString()).slice(0, 10),
          Description: `مسير وصرف رواتب شهر [${pr.Month}] بإجمالي ${gross} ج.م وصافي منصرف ${pr.TotalNetPaid || 0} ج.م`,
          ReferenceType: 'Payroll_Run',
          ReferenceID: String(pr.ID),
          Lines: lines,
          TotalDebit: gross,
          TotalCredit: gross,
          By: pr.ProcessedBy || 'نظام'
        };
        entry.LinesJSON = JSON.stringify(lines);
        newEntries.push(entry);
        state.journalEntries.push(entry);
        existingRefs.add(refKey);
      }
    }
  });

  if (newEntries.length > 0) {
    setCache('journal', state.journalEntries);
    invalidateAccountStatsCache();
    console.info(`[reconcileHistoricalJournalEntries] Reconciled ${newEntries.length} entries for General Ledger.`);
  }
  return state.journalEntries;
}

async function loadJournalEntries(){
  const rows = await apiGet('getJournalEntries');
  const mapped = (Array.isArray(rows)?rows:[]).map(e=>({
    ...e,
    Lines: (typeof tryParseJsonArray === 'function')
      ? tryParseJsonArray(e.LinesJSON, Array.isArray(e.Lines) ? e.Lines : [], `journal:${e.ID || e.EntryNumber || ''}`)
      : (Array.isArray(e.Lines) ? e.Lines : [])
  }));
  state.journalEntries = mapped.length ? mapped : (getCache('journal', []) || []);
  setCache('journal', state.journalEntries);
  invalidateAccountStatsCache();
  return state.journalEntries;
}

async function saveJournalEntryRemote(entry){
  if(!entry.ID) entry.ID = 'je_' + Date.now();
  if(!entry.EntryNumber) entry.EntryNumber = getNextJournalEntryNumber();
  if(!entry.Date) entry.Date = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0,10);
  entry.By = state.user ? state.user.name : 'نظام';

  // 0. Fiscal period lock date enforcement (Odoo 20)
  if (typeof isDateInLockedPeriod === 'function' && isDateInLockedPeriod(entry.Date)) {
    throw new Error(`لا يمكن ترحيل قيد يومية بتاريخ (${entry.Date}) لأنه يقع ضمن فترة مالية مقفلة`);
  }

  // 0b. Immutability guard: block overwriting an existing posted journal entry (use reverseJournalEntryRemote instead)
  const existingIdx = (state.journalEntries || []).findIndex(x => String(x.ID) === String(entry.ID));
  if (existingIdx > -1 && !entry._allowDraftOverwrite) {
    const existing = state.journalEntries[existingIdx];
    const exStatus = String(existing.Status || 'posted').toLowerCase();
    if (exStatus !== 'draft' && exStatus !== 'مسودة') {
      throw new Error(`القيد (${existing.EntryNumber || existing.ID}) مرحّل وغير قابل للتعديل المباشر؛ يرجى إنشاء قيد عكسي بدلاً من ذلك`);
    }
  }

  // 1. Balance & line validation (reuse FinanceEngine.validateJournalEntryLines for negative/dual-sided/empty checks)
  const lines = (typeof tryParseJsonArray === 'function')
    ? tryParseJsonArray(entry.LinesJSON, Array.isArray(entry.Lines) ? entry.Lines : [], `saveJE:${entry.EntryNumber || entry.ID}`)
    : (Array.isArray(entry.Lines) ? entry.Lines : []);

  let calcDebit = round2(lines.reduce((s, l) => s + Number(l.Debit || 0), 0));
  let calcCredit = round2(lines.reduce((s, l) => s + Number(l.Credit || 0), 0));
  if (typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.validateJournalEntryLines === 'function') {
    const check = FinanceEngine.validateJournalEntryLines(lines);
    if (!check.valid) {
      const err = `قيد اليومية غير صالح [قيد #${entry.EntryNumber || ''}]: ${check.errors.join(' | ')}`;
      console.error(`[saveJournalEntryRemote] Rejecting invalid entry:`, err, lines);
      throw new Error(err);
    }
    calcDebit = check.totalDebit;
    calcCredit = check.totalCredit;
  } else if (Math.abs(calcDebit - calcCredit) > 0.005) {
    const err = `قيد اليومية غير متوازن: المدين (${calcDebit}) لا يساوي الدائن (${calcCredit}) [قيد #${entry.EntryNumber || ''}]`;
    console.error(`[saveJournalEntryRemote] Rejecting unbalanced entry:`, err, lines);
    throw new Error(err);
  }
  entry.TotalDebit = calcDebit;
  entry.TotalCredit = calcCredit;
  entry.Lines = lines;
  entry.LinesJSON = JSON.stringify(lines);
  if (!entry.Status) entry.Status = 'posted';

  // 2. Validate lines: account code presence and reject parent/summary accounts [F11-d]
  for (const l of lines) {
    const code = String(l.AccountCode || '').trim();
    if (!code) {
      throw new Error(`يوجد سطر في القيد بدون تحديد رقم/كود الحساب`);
    }
    const isParent = (state.accounts || []).some(a => String(a.ParentCode) === code);
    if (isParent) {
      throw new Error(`لا يمكن ترحيل قيود على حساب رئيسي/تجميعي (${code})؛ يرجى اختيار حساب فرعي تشغيلي`);
    }
  }

  // 3. Audit logging for manual / non-auto journal entries [F11-d]
  if (!entry.ReferenceType || entry.ReferenceType === 'Manual' || entry.ReferenceType === 'General') {
    if (typeof recordAuditLog === 'function') {
      recordAuditLog('قيد يومية يدوي', 'الحسابات', `ترحيل قيد يومي #${entry.EntryNumber} بقيمة ${calcDebit} ج.م - البيان: ${entry.Description}`, entry.ID);
    }
  }

  const prevJournal = [...(state.journalEntries || [])];
  if(existingIdx > -1){
    state.journalEntries[existingIdx] = entry;
  } else {
    state.journalEntries.push(entry);
  }
  setCache('journal', state.journalEntries);
  invalidateAccountStatsCache();
  try {
    return await apiPost('saveJournalEntry', {data: entry, user: entry.By});
  } catch (err) {
    state.journalEntries = prevJournal;
    setCache('journal', state.journalEntries);
    invalidateAccountStatsCache();
    throw err;
  }
}

async function recordAutoJournalEntry(desc, refType, refId, lines){
  const totalDebit = round2(lines.reduce((s,l)=>s+Number(l.Debit||0),0));
  const totalCredit = round2(lines.reduce((s,l)=>s+Number(l.Credit||0),0));

  // Balance guard (F11-a)
  if (Math.abs(totalDebit - totalCredit) > 0.005) {
    const errMsg = `القيد التلقائي غير متوازن: المدين (${totalDebit}) لا يساوي الدائن (${totalCredit}) للمرجع ${refType} - ${refId}`;
    console.error(`[recordAutoJournalEntry] Unbalanced journal entry rejected:`, errMsg, lines);
    throw new Error(errMsg);
  }

  const entry = {
    ID: 'je_' + Date.now() + '_' + Math.floor(Math.random()*1000),
    EntryNumber: getNextJournalEntryNumber(),
    Date: (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0,10),
    Description: desc,
    ReferenceType: refType,
    ReferenceID: refId || '',
    LinesJSON: JSON.stringify(lines),
    Lines: lines,
    TotalDebit: totalDebit,
    TotalCredit: totalCredit,
    By: state.user ? state.user.name : 'نظام'
  };
  return saveJournalEntryRemote(entry);
}

async function autoPostJournalEntry(opts = {}) {
  const desc = opts.description || opts.Description || 'قيد محاسبي تلقائي';
  const refType = opts.referenceType || opts.ReferenceType || 'General';
  const refId = opts.referenceId || opts.ReferenceID || '';
  const entries = opts.entries || opts.lines || opts.Lines || [];
  const lines = entries.map(e => ({
    AccountCode: e.accountId || e.accountCode || e.Code || e.AccountCode || '',
    AccountName: e.accountName || e.Name || e.AccountName || '',
    Debit: Number(e.debit || e.Debit || 0),
    Credit: Number(e.credit || e.Credit || 0)
  }));
  return recordAutoJournalEntry(desc, refType, refId, lines);
}

async function reverseJournalEntryRemote(id, reason = ''){
  if(!state.user) throw new Error('يجب تسجيل الدخول لعكس قيد اليومية');
  const orig = (state.journalEntries || []).find(x => String(x.ID) === String(id) || String(x.EntryNumber) === String(id));
  if (!orig) throw new Error('القيد المحاسبي غير موجود');
  if (orig.Status === 'reversed' || orig.Status === 'معكوس') {
    throw new Error(`القيد (${orig.EntryNumber || orig.ID}) تم عكسه مسبقاً`);
  }
  const origLines = (typeof tryParseJsonArray === 'function')
    ? tryParseJsonArray(orig.LinesJSON, Array.isArray(orig.Lines) ? orig.Lines : [], `reverseJE:${orig.ID}`)
    : (Array.isArray(orig.Lines) ? orig.Lines : []);
  if (origLines.length < 2) throw new Error('لا توجد سطور صالحة لعكس القيد');
  const revLines = origLines.map(l => ({
    AccountCode: l.AccountCode,
    AccountName: l.AccountName,
    Debit: Number(l.Credit || 0),
    Credit: Number(l.Debit || 0),
    Notes: `عكس سطر قيد #${orig.EntryNumber || orig.ID}${reason ? ' - ' + reason : ''}`
  }));
  const revEntry = {
    ID: 'je_rev_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    EntryNumber: getNextJournalEntryNumber(),
    Date: (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10),
    Description: `قيد عكسي للقيد #${orig.EntryNumber || orig.ID}${reason ? ' — السبب: ' + reason : ''}`,
    ReferenceType: 'Reversal',
    ReferenceID: String(orig.ID),
    Status: 'posted',
    Lines: revLines,
    LinesJSON: JSON.stringify(revLines),
    By: state.user.name
  };
  const res = await saveJournalEntryRemote(revEntry);
  orig.Status = 'reversed';
  orig.ReversedBy = revEntry.ID;
  setCache('journal', state.journalEntries);
  if (typeof recordAuditLog === 'function') {
    recordAuditLog('عكس قيد يومية', 'الحسابات', `تم عكس القيد #${orig.EntryNumber || orig.ID} بقيد عكسي #${revEntry.EntryNumber}${reason ? ' — السبب: ' + reason : ''}`, orig.ID);
  }
  return res;
}
if (typeof window !== 'undefined') window.reverseJournalEntryRemote = reverseJournalEntryRemote;

async function deleteJournalEntryRemote(id){
  if(!state.user) throw new Error('يجب تسجيل الدخول لحذف/عكس قيد اليومية');
  const existing = (state.journalEntries || []).find(x => String(x.ID) === String(id) || String(x.EntryNumber) === String(id));
  if (existing && String(existing.Status || 'posted').toLowerCase() !== 'draft' && String(existing.Status || '').toLowerCase() !== 'مسودة') {
    // Odoo 20 immutability: post a reversing journal entry instead of hard-deleting posted history
    return reverseJournalEntryRemote(id, 'إلغاء/عكس قيد مرحّل');
  }
  state.journalEntries = (state.journalEntries || []).filter(x => String(x.ID) !== String(id) && String(x.EntryNumber) !== String(id));
  setCache('journal', state.journalEntries);
  invalidateAccountStatsCache();
  return apiPost('deleteJournalEntry', { id, role: state.user.role });
}

/* ---------------- F8: Memoized Account Stats & Balances Engine ---------------- */
let _accountStatsCache = new Map();
let _journalRevision = 0;
let _cachedRevision = -1;

function invalidateAccountStatsCache(){
  _journalRevision++;
  _accountStatsCache.clear();
}

function _computeAllAccountStats(){
  _accountStatsCache.clear();
  const accounts = state.accounts || [];

  // Map parent-child relationships
  const parentMap = new Map();
  const isParent = new Set();
  accounts.forEach(a => {
    if(a.ParentCode){
      const p = String(a.ParentCode).trim();
      isParent.add(p);
      if(!parentMap.has(p)) parentMap.set(p, []);
      parentMap.get(p).push(String(a.Code).trim());
    }
  });

  // Direct movements accumulator
  const directData = new Map();
  accounts.forEach(a => {
    directData.set(String(a.Code).trim(), { openDr: 0, openCr: 0, moveDr: 0, moveCr: 0 });
  });

  const hasOpeningEntry = (state.journalEntries || []).some(je => je.ReferenceType === 'Opening_Balance');

  (state.journalEntries || []).forEach(je => {
    const isOpening = je.ReferenceType === 'Opening_Balance';
    const lines = (typeof tryParseJsonArray === 'function')
      ? tryParseJsonArray(je.LinesJSON, Array.isArray(je.Lines) ? je.Lines : [], `stats:${je.ID || je.EntryNumber || ''}`)
      : (Array.isArray(je.Lines) ? je.Lines : []);
    lines.forEach(l => {
      const c = String(l.AccountCode || '').trim();
      if(!directData.has(c)){
        directData.set(c, { openDr: 0, openCr: 0, moveDr: 0, moveCr: 0 });
      }
      const item = directData.get(c);
      const dr = Number(l.Debit || 0);
      const cr = Number(l.Credit || 0);
      if(isOpening){
        item.openDr += dr;
        item.openCr += cr;
      } else {
        item.moveDr += dr;
        item.moveCr += cr;
      }
    });
  });

  function computeCode(code){
    if(_accountStatsCache.has(code)) return _accountStatsCache.get(code);

    const acc = accounts.find(a => String(a.Code).trim() === code);
    const nature = acc ? acc.Nature : 'مدين';
    const hasChildren = isParent.has(code);

    let openDr = 0;
    let openCr = 0;
    let moveDr = 0;
    let moveCr = 0;

    if(!hasChildren){
      // Leaf account: takes direct journal entries
      const d = directData.get(code) || { openDr: 0, openCr: 0, moveDr: 0, moveCr: 0 };
      openDr = d.openDr;
      openCr = d.openCr;
      moveDr = d.moveDr;
      moveCr = d.moveCr;

      // If no Opening_Balance entry exists in journal, fallback to legacy acc.Balance for leaf accounts
      if(!hasOpeningEntry && acc && Number(acc.Balance || 0) > 0){
        const legacyBal = Number(acc.Balance || 0);
        if(nature === 'مدين') openDr += legacyBal;
        else openCr += legacyBal;
      }
    } else {
      // Parent account: sum from children ONLY (F8: no direct Balance on parent)
      const children = parentMap.get(code) || [];
      children.forEach(chCode => {
        const chStats = computeCode(chCode);
        openDr += chStats.openingDebit;
        openCr += chStats.openingCredit;
        moveDr += chStats.totalDebit;
        moveCr += chStats.totalCredit;
      });
    }

    openDr = round2(openDr);
    openCr = round2(openCr);
    moveDr = round2(moveDr);
    moveCr = round2(moveCr);

    const openingBalance = nature === 'مدين' ? round2(openDr - openCr) : round2(openCr - openDr);
    const netBalance = nature === 'مدين'
      ? round2((openDr - openCr) + (moveDr - moveCr))
      : round2((openCr - openDr) + (moveCr - moveDr));

    let closingDebit = 0;
    let closingCredit = 0;
    if(nature === 'مدين'){
      if(netBalance >= 0) closingDebit = netBalance;
      else closingCredit = round2(Math.abs(netBalance));
    } else {
      if(netBalance >= 0) closingCredit = netBalance;
      else closingDebit = round2(Math.abs(netBalance));
    }

    const stats = {
      openingDebit: openDr,
      openingCredit: openCr,
      openingBalance,
      totalDebit: moveDr,
      totalCredit: moveCr,
      closingDebit,
      closingCredit,
      netBalance,
      nature,
      hasChildren
    };

    _accountStatsCache.set(code, stats);
    return stats;
  }

  accounts.forEach(a => computeCode(String(a.Code).trim()));
  _cachedRevision = _journalRevision;
}

function getAccountStats(accountCode){
  const code = String(accountCode).trim();
  if(_cachedRevision !== _journalRevision || _accountStatsCache.size === 0){
    _computeAllAccountStats();
  }
  if(_accountStatsCache.has(code)){
    return _accountStatsCache.get(code);
  }
  return {
    openingDebit: 0,
    openingCredit: 0,
    openingBalance: 0,
    totalDebit: 0,
    totalCredit: 0,
    closingDebit: 0,
    closingCredit: 0,
    netBalance: 0,
    nature: 'مدين',
    hasChildren: false
  };
}

function getAccountName(code, fallback = ''){
  const clean = String(code || '').trim();
  const accList = (typeof state !== 'undefined' && state && state.accounts) ? state.accounts : (typeof DEFAULT_ACCOUNTS !== 'undefined' ? DEFAULT_ACCOUNTS : []);
  const acc = accList.find(a => String(a.Code).trim() === clean);
  if(acc && acc.Name) return acc.Name;
  const def = (typeof DEFAULT_ACCOUNTS !== 'undefined') ? DEFAULT_ACCOUNTS.find(a => String(a.Code).trim() === clean) : null;
  if(def && def.Name) return def.Name;
  return fallback || (clean ? `حساب ${clean}` : '');
}
window.getAccountName = getAccountName;

/* ---------------- F8: Customer and Supplier Live Balance Engines ---------------- */
function getCustomerLiveBalance(custName, custPhone){
  if(!custName && !custPhone) return 0;
  const cName = String(custName || '').trim().toLowerCase();
  const cPhone = String(custPhone || '').trim();

  let totalDebit = 0;
  let totalCredit = 0;

  // 1. Receipts
  (state.receipts || []).forEach(r => {
    const rName = (extractCustomerName(r) || '').toLowerCase();
    const rPhone = extractCustomerPhone(r) || '';
    const isMatch = (cName && rName === cName) || (cPhone && rPhone === cPhone);
    if(isMatch){
      const totalDue = (typeof getReceiptTotalDue === 'function') ? getReceiptTotalDue(r) : (Number(r.cost || 0) + Number(r.partsCost || 0) + Number(r.otherAccountAmount || 0));
      const dep = Number(r.deposit || 0);
      const refAmt = Number(r.refunded || 0);
      totalDebit += totalDue + refAmt;

      const hasDepositInPayments = (state.payments || []).some(p => 
        (String(p.ReceiptID) === String(r.id) || String(p.ReceiptID) === String(r.receiptNumber)) &&
        (String(p.Note || '').includes('عربون') || String(p.Note || '').includes('مقدم') || Number(p.Amount) === dep)
      );
      if(dep > 0 && !hasDepositInPayments){
        totalCredit += dep;
      }
    }
  });

  // 2. Receipt Payments
  (state.payments || []).forEach(p => {
    const linkedReceipt = (state.receipts || []).find(r => String(r.id) === String(p.ReceiptID) || String(r.receiptNumber) === String(p.ReceiptID));
    if(linkedReceipt){
      const rName = (extractCustomerName(linkedReceipt) || '').toLowerCase();
      const rPhone = extractCustomerPhone(linkedReceipt) || '';
      const isMatch = (cName && rName === cName) || (cPhone && rPhone === cPhone);
      if(isMatch){
        totalCredit += Number(p.Amount || 0);
      }
    }
  });

  // 3. Sales
  (state.sales || []).forEach(s => {
    const sName = String(s.CustomerName || '').trim().toLowerCase();
    const sPhone = String(s.CustomerPhone || '').trim();
    const isMatch = (cName && sName === cName) || (cPhone && sPhone === cPhone);
    if(isMatch){
      const tot = Number(s.Total || 0);
      const paid = Number(s.AmountPaid != null ? s.AmountPaid : tot);
      totalDebit += tot;
      totalCredit += paid;
      if(s.IsReturned){
        const retDetails = s.ReturnDetails || {};
        const retAmt = Number(retDetails.totalRefund != null ? retDetails.totalRefund : tot);
        const retMethod = retDetails.refundMethod || s.PaymentMethod || 'نقدي';
        totalCredit += retAmt;
        const isDebtSettlementOnly = (retMethod.includes('آجل') || retMethod.includes('حساب'));
        if(!isDebtSettlementOnly && paid > 0){
          totalDebit += Math.min(paid, retAmt);
        }
      }
    }
  });

  // 4. Invoices
  (state.invoices || []).forEach(inv => {
    if(inv.ReferenceType !== 'Receipt' && inv.ReferenceType !== 'POS_Sale'){
      const invName = String(inv.CustomerName || '').trim().toLowerCase();
      const invPhone = String(inv.CustomerPhone || '').trim();
      const isMatch = (cName && invName === cName) || (cPhone && invPhone === cPhone);
      if(isMatch){
        const tot = Number(inv.Total || 0);
        const paid = Number(inv.AmountPaid != null ? inv.AmountPaid : (inv.Status === 'مدفوعة' ? tot : 0));
        totalDebit += tot;
        totalCredit += paid;
      }
    }
  });

  // 5. Quotations (use canonical ClientName/PaidAmount with fallback to CustomerName/AmountPaid; ignore dummy 0000000000)
  (state.quotations || []).forEach(q => {
    const qName = String(q.ClientName || q.CustomerName || '').trim().toLowerCase();
    const qPhone = String(q.ClientPhone || q.CustomerPhone || '').trim();
    const validPhone = qPhone && qPhone !== '0000000000';
    const isMatch = (cName && qName === cName) || (cPhone && cPhone !== '0000000000' && validPhone && qPhone === cPhone);
    const isExecuted = ['تم التنفيذ والتسليم', 'مكتمل'].includes(String(q.Status || '').trim());
    if(isMatch && isExecuted){
      const tot = Number(q.Total || 0);
      const paid = Number(q.PaidAmount != null ? q.PaidAmount : (q.AmountPaid != null ? q.AmountPaid : (q.Deposit != null ? q.Deposit : 0)));
      totalDebit += tot;
      totalCredit += paid;
    }
  });

  return round2(totalDebit - totalCredit);
}

function getSupplierLiveBalance(supName, supId){
  if(!supName && !supId) return 0;
  const sName = String(supName || '').trim().toLowerCase();
  const sId = String(supId || '').trim();
  let totalPurchases = 0;
  let totalPaid = 0;
  let totalReturns = 0;

  (state.purchases || []).forEach(p => {
    const matchById = sId && p.SupplierID && String(p.SupplierID).trim() === sId;
    const matchByName = sName && (p.Supplier || '').trim().toLowerCase() === sName;
    if(matchById || (!sId && matchByName)){
      const tot = Number(p.Total || 0);
      const paid = Number(p.AmountPaid != null ? p.AmountPaid : tot);
      totalPurchases += tot;
      totalPaid += paid;
    }
  });

  (state.purchaseReturns || []).forEach(pr => {
    const matchById = sId && pr.SupplierID && String(pr.SupplierID).trim() === sId;
    const matchByName = sName && (pr.SupplierName || pr.Supplier || '').trim().toLowerCase() === sName;
    if(matchById || (!sId && matchByName)){
      const rMeth = String(pr.RefundMethod || '').toLowerCase();
      // Only credit/account returns reduce open supplier payable
      if(!rMeth.includes('نقد') && !rMeth.includes('كاش') && !rMeth.includes('بنك') && !rMeth.includes('شبك') && !rMeth.includes('فيزا') && !rMeth.includes('انستاباي')){
        totalReturns += Number(pr.Total || 0);
      }
    }
  });

  (state.expenses || []).forEach(exp => {
    const matchById = sId && exp.SupplierID && String(exp.SupplierID).trim() === sId;
    const matchByExactSupplier = sName && exp.Supplier && exp.Supplier.trim().toLowerCase() === sName;
    if(matchById || (!exp.SupplierID && matchByExactSupplier)){
      totalPaid += Number(exp.Amount || 0);
    }
  });

  return round2(totalPurchases - totalPaid - totalReturns);
}

async function loadReceipts(params){
  try {
    const rows = await apiGet('getReceipts', params);
    if(Array.isArray(rows)){
      if(rows.length > 0){
        const cloudReceipts = rows.map(rowToReceipt);
        state.receipts = (typeof mergeCloudReceiptsWithLocal === 'function')
          ? mergeCloudReceiptsWithLocal(cloudReceipts, state.receipts)
          : cloudReceipts;
        setCache('receipts_raw', rows);
        setCache('receipts', state.receipts);

        // Extract customers from receipts that are missing from the directory
        _extractCustomersFromReceipts();
      } else if(navigator.onLine){
        // Cloud sheet is legitimately empty and client is online
        state.receipts = [];
        setCache('receipts_raw', []);
        setCache('receipts', []);
      }
    }
  } catch(e){
    console.warn('loadReceipts fetch failed or offline:', e);
  }
  return state.receipts;
}

function _extractCustomersFromReceipts(){
  if(!state.customers || !state.receipts) return;
  let added = 0;
  let syncedToReceipts = 0;

  state.receipts.forEach(r => {
    const rawName = extractCustomerName(r);
    const rawPhone = extractCustomerPhone(r);
    if(!rawName || rawName === 'عميل' || rawName === 'زبون') return;

    // Look for customer in directory using robust phonetic matching
    const matched = typeof findCustomerInDirectory === 'function' ? findCustomerInDirectory(rawName) : null;

    if(matched){
      // Customer is already known in directory!
      const dirPhone = (typeof _getRawCustomerPhoneField === 'function' ? _getRawCustomerPhoneField(matched) : (matched.phone || matched.Phone || matched.CustomerPhone || '')).trim();
      const rPhoneTrim = (rawPhone || '').trim();
      const dirName = (typeof _getRawCustomerNameField === 'function' ? _getRawCustomerNameField(matched) : (matched.name || matched.Name || matched.CustomerName || '')).trim();
      const dirTitle = (typeof _getRawCustomerTitleField === 'function' ? _getRawCustomerTitleField(matched) : (matched.title || matched.Title || matched.CustomerTitle || '')).trim();

      let receiptChanged = false;

      // Case A: Directory has a phone but receipt has no phone (or placeholder) -> sync phone to receipt!
      if(dirPhone && dirPhone !== '0000000000' && (!rPhoneTrim || rPhoneTrim === '0000000000')){
        if(!r.customer) r.customer = {};
        r.customer.phone = dirPhone;
        r.CustomerPhone = dirPhone;
        receiptChanged = true;
      }
      // Case B: Receipt has a phone but directory doesn't -> sync phone to directory!
      else if(rPhoneTrim && rPhoneTrim !== '0000000000' && (!dirPhone || dirPhone === '0000000000')){
        matched.phone = rPhoneTrim;
        if(matched.Phone !== undefined) matched.Phone = rPhoneTrim;
        if(matched.CustomerPhone !== undefined) matched.CustomerPhone = rPhoneTrim;
      }

      // Case C: Canonicalize receipt name & title to directory canonical spelling
      if(dirName && (r.CustomerName !== dirName || (r.customer && r.customer.name !== dirName))){
        if(!r.customer) r.customer = {};
        r.CustomerName = dirName;
        r.customer.name = dirName;
        receiptChanged = true;
      }
      if(dirTitle && (r.CustomerTitle !== dirTitle || (r.customer && r.customer.title !== dirTitle))){
        if(!r.customer) r.customer = {};
        r.CustomerTitle = dirTitle;
        r.customer.title = dirTitle;
        receiptChanged = true;
      }

      if(receiptChanged){
        syncedToReceipts++;
      }
    } else {
      // New customer not found in directory at all: only add if has a valid name
      const phoneTrim = (rawPhone || '').trim();
      const title = extractCustomerTitle(r);
      state.customers.push({
        title: title || '',
        name: rawName.trim(),
        phone: phoneTrim,
        email: '',
        taxNumber: '',
        address: ''
      });
      added++;
    }
  });

  if(added > 0 || syncedToReceipts > 0){
    deduplicateCustomerDirectory();
    setCache('customers', state.customers);
    setCache('receipts', state.receipts);
    console.info(`Customers-Receipts Sync: ${added} added to directory, ${syncedToReceipts} synced to receipts`);
  }
}

async function loadCustomers(params){
  try {
    const rows = await apiGet('getCustomers', params);
    if(Array.isArray(rows)){
      if(rows.length > 0){
        const cloudList = [];
        const seen = new Set();
        rows.forEach(r => {
          const name = extractCustomerName(r);
          const phone = extractCustomerPhone(r);
          const email = extractCustomerEmail(r);
          const title = extractCustomerTitle(r);
          const taxNumber = r.TaxNumber || r.taxNumber || '';
          const address = r.Address || r.address || '';
          const key = `${(name||'').trim().toLowerCase()}_${(phone||'').trim()}`;
          if((name || phone) && !seen.has(key)){
            seen.add(key);
            cloudList.push({ title, name: name || 'عميل', phone: phone || '', email: email || '', taxNumber, address });
          }
        });

        // === SAFE MERGE: preserve local customers not yet in cloud ===
        const merged = [...cloudList];
        const cloudKeys = new Set(cloudList.map(c => (c.name||'').trim().toLowerCase()));
        const cloudPhones = new Set(cloudList.filter(c => c.phone).map(c => c.phone.trim()));

        // Keep any local-only customers (added via receipts/POS but not yet synced to cloud)
        (state.customers || []).forEach(local => {
          const localName = (local.name||'').trim().toLowerCase();
          const localPhone = (local.phone||'').trim();
          const inCloudByName = localName && localName !== 'عميل' && localName !== 'زبون' && cloudKeys.has(localName);
          const inCloudByPhone = localPhone && localPhone !== '0000000000' && cloudPhones.has(localPhone);
          if(!inCloudByName && !inCloudByPhone){
            // This customer exists locally but NOT in cloud — preserve it and try to sync
            merged.push(local);
            if(local.name && local.name !== 'عميل'){
              try { saveCustomerRemote(local); } catch(e){ console.warn('Re-sync local customer:', e); }
            }
          } else if(inCloudByName && localPhone && !inCloudByPhone) {
            // Customer exists in cloud by name but with different/missing phone — update cloud entry
            const cloudEntry = merged.find(c => (c.name||'').trim().toLowerCase() === localName);
            if(cloudEntry && (!cloudEntry.phone || cloudEntry.phone === '0000000000') && localPhone !== '0000000000'){
              cloudEntry.phone = localPhone;
            }
          }
        });

        state.customers = merged;
        deduplicateCustomerDirectory();
        setCache('customers', state.customers);
      } else if(navigator.onLine){
        // Cloud customers sheet is legitimately empty
        const localCustomers = (state.customers || []).filter(c => c && c.name && c.name !== 'عميل' && c.name !== 'زبون');
        if(localCustomers.length === 0){
          state.customers = [];
          setCache('customers', []);
        }
      }
    }
  } catch(e){
    console.warn('loadCustomers remote get failed:', e);
  }
  return state.customers;
}
async function loadTechnicians(){
  const rows = await apiGet('getTechnicians');
  const names = rows.map(r=>r.Name).filter(Boolean);
  const finalNames = names.length ? names : ['أحمد فتحي','محمود سيد','كريم عادل'];
  setCache('technicians', finalNames);
  return finalNames;
}

async function postReceiptDeliveryRevenue(receipt, forcedDeposit, forcedRemaining) {
  if (!receipt) return null;
  const receiptId = String(receipt.id || receipt.receiptNumber || '');
  if (!receiptId) return null;

  if (!state.journalEntries) state.journalEntries = [];
  const alreadyPosted = state.journalEntries.some(e => 
    (e.ReferenceType === 'Receipt_Delivery' || e.ReferenceType === 'Receipt_Revenue' || e.ReferenceType === 'DeliveryCredit') &&
    (String(e.ReferenceID) === String(receipt.id) || String(e.ReferenceID) === String(receipt.receiptNumber))
  );
  if (alreadyPosted) {
    return null;
  }

  if (receipt.isUnderWarranty) {
    // Under warranty: zero customer revenue; record internal warranty cost (5103) if not already posted
    const wCost = round2(Number(receipt.partsBuyCost || 0) + Number((receipt.outsource && receipt.outsource.outsourceCost) || 0));
    const alreadyWarPosted = state.journalEntries.some(e =>
      (e.ReferenceType === 'Receipt_Warranty_Cost' || e.ReferenceType === 'Receipt_Parts') &&
      (String(e.ReferenceID) === String(receipt.id) || String(e.ReferenceID).startsWith(String(receipt.id) + '_'))
    );
    if (wCost > 0 && !alreadyWarPosted) {
      const rNumW = receipt.receiptNumber || receipt.id;
      const custNameW = (receipt.customer && receipt.customer.name) ? receipt.customer.name : (receipt.CustomerName || 'عميل');
      return recordAutoJournalEntry(
        `تكلفة صيانة تحت الضمان المجاني إيصال #${rNumW} - ${custNameW}`,
        'Receipt_Warranty_Cost',
        String(receipt.id),
        [
          { AccountCode: '5103', AccountName: 'تكلفة صيانة وضمان مجاني', Debit: wCost, Credit: 0, Notes: `تحمل تكلفة ضمان إيصال #${rNumW}` },
          { AccountCode: '1104', AccountName: 'مخزون البضائع وقطع الغيار', Debit: 0, Credit: wCost, Notes: `صرف قطع ضمان إيصال #${rNumW}` }
        ]
      );
    }
    return null;
  }

  const cost = Number(receipt.cost || 0);
  const partsCost = Number(receipt.partsCost || 0);
  const otherCost = Number(receipt.otherAccountAmount || 0);
  const totalCost = cost + partsCost + otherCost;

  if (totalCost <= 0) return null;

  let depositPaid = 0;
  let remainingDebt = 0;

  if (forcedDeposit != null && forcedRemaining != null) {
    depositPaid = Math.min(totalCost, Math.max(0, Number(forcedDeposit)));
    remainingDebt = Math.max(0, Number(forcedRemaining));
  } else {
    const rPayments = (state.payments || []).filter(p => 
      String(p.ReceiptID) === String(receipt.id) || 
      (receipt.receiptNumber && String(p.ReceiptID) === String(receipt.receiptNumber))
    );
    if (rPayments.length > 0) {
      depositPaid = rPayments
        .filter(p => {
          const n = String(p.Note || '');
          return n.includes('مقدم') || (!n.includes('متبقي') && !n.includes('تسليم'));
        })
        .reduce((sum, p) => sum + Number(p.Amount || 0), 0);
      depositPaid = Math.min(totalCost, depositPaid);
    } else {
      depositPaid = Math.min(totalCost, Math.max(0, Number(receipt.deposit || 0)));
    }
    remainingDebt = Math.max(0, totalCost - depositPaid);
  }

  const rNum = receipt.receiptNumber || receipt.id;
  const custName = (receipt.customer && receipt.customer.name) ? receipt.customer.name : (receipt.CustomerName || 'عميل');

  const lines = [];
  if (depositPaid > 0) {
    lines.push({
      AccountCode: '2102',
      AccountName: 'أمانات ومقدمات عملاء الصيانة',
      Debit: depositPaid,
      Credit: 0,
      Notes: `تسوية الدفعة المقدمة لإيصال صيانة #${rNum} (${custName})`
    });
  }
  if (remainingDebt > 0) {
    lines.push({
      AccountCode: '1103',
      AccountName: 'العملاء والمدينون',
      Debit: remainingDebt,
      Credit: 0,
      Notes: `مستحقات آجل تسليم جهاز إيصال #${rNum} (${custName})`
    });
  }
  lines.push({
    AccountCode: '4101',
    AccountName: 'إيرادات خدمات صيانة وتصليح',
    Debit: 0,
    Credit: totalCost,
    Notes: `إيراد صيانة جهاز إيصال #${rNum} (${custName})`
  });

  return recordAutoJournalEntry(
    `إثبات إيراد تسليم جهاز إيصال #${rNum} - العميل: ${custName}`,
    'Receipt_Delivery',
    String(receipt.id),
    lines
  );
}
if (typeof window !== 'undefined') window.postReceiptDeliveryRevenue = postReceiptDeliveryRevenue;

/**
 * Idempotent delta spare-parts stock deduction & COGS posting helper.
 * Deducts ONLY parts not yet marked `isStockDeducted`, using internal `costPrice` (never sell price).
 */
async function deductReceiptPartsDelta(receipt){
  if (!receipt || !Array.isArray(receipt.partsList) || !receipt.partsList.length) {
    return { deducted: [], totalCost: 0 };
  }
  const newlyDeducted = [];
  let totalCost = 0;
  let totalRecycledVal = 0;
  for (const p of receipt.partsList) {
    if (!p || p.isStockDeducted) continue;
    const opType = String(p.opType || 'add').toLowerCase();
    const qty = Math.max(0, Number(p.qty || 1));
    if (qty <= 0) continue;

    if (opType === 'remove') {
      p.isStockDeducted = true;
      continue;
    }

    if (opType === 'recycle') {
      const valCost = Number(p.valuationCost != null ? p.valuationCost : (p.costPrice || 0)) || 0;
      const itemId = p.itemId || p.id;
      let invItem = itemId ? (state.inventory || []).find(x => String(x.ID) === String(itemId)) : null;
      if (invItem) {
        invItem.Quantity = round2(Number(invItem.Quantity || 0) + qty);
      } else if (Array.isArray(state.inventory)) {
        const newId = 'recyc_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
        invItem = {
          ID: newId,
          Name: p.name || 'قطعة تدوير / تقطيع',
          Category: 'صيانة',
          SubCategory: 'تقطيع / Donor',
          Warehouse: 'قطع مستعملة / تدوير',
          Quantity: qty,
          MinStock: 1,
          PurchasePrice: valCost,
          SellPrice: round2(valCost * 1.5),
          Unit: 'قطعة',
          CompatibleModels: (receipt.device && receipt.device.model) || '',
          Notes: `مستخلصة من إيصال #${receipt.receiptNumber || receipt.id}`
        };
        state.inventory.push(invItem);
        p.itemId = newId;
      }
      p.isStockDeducted = true;
      totalRecycledVal = round2(totalRecycledVal + (valCost * qty));
      continue;
    }

    const itemId = p.itemId || p.id;
    if (!itemId) continue;
    const invItem = (state.inventory || []).find(x => String(x.ID) === String(itemId));
    const unitCost = Number(p.costPrice != null ? p.costPrice : (p.purchasePrice != null ? p.purchasePrice : (invItem ? invItem.PurchasePrice : 0))) || 0;
    if (invItem) {
      invItem.Quantity = round2(Number(invItem.Quantity || 0) - qty);
    }
    p.isStockDeducted = true;
    p.costPrice = unitCost;
    newlyDeducted.push({ itemId, qty, costPrice: unitCost, name: p.name || (invItem ? invItem.Name : '') });
    totalCost = round2(totalCost + (unitCost * qty));
  }
  if (newlyDeducted.length > 0 || totalRecycledVal > 0) {
    setCache('inventory', state.inventory);
    const rNum = receipt.receiptNumber || receipt.id;
    if (totalCost > 0) {
      const refId = `${receipt.id}_parts_${Date.now()}`;
      const isWar = Boolean(receipt.isUnderWarranty);
      const debitCode = isWar ? '5103' : '5101';
      const debitName = isWar ? 'تكلفة صيانة وضمان مجاني' : 'تكلفة قطع الغيار المستخدمة بالصيانة';
      await recordAutoJournalEntry(
        `${isWar ? 'تكلفة قطع غيار تحت الضمان' : 'تكلفة قطع غيار صيانة'} (إيصال #${rNum})`,
        isWar ? 'Receipt_Warranty_Cost' : 'Receipt_Parts',
        refId,
        [
          { AccountCode: debitCode, AccountName: debitName, Debit: totalCost, Credit: 0, Notes: `تكلفة قطع غيار إيصال #${rNum}` },
          { AccountCode: '1104', AccountName: 'مخزون البضائع وقطع الغيار', Debit: 0, Credit: totalCost, Notes: `صرف قطع صيانة إيصال #${rNum}` }
        ]
      ).catch(e => { console.warn('[deductReceiptPartsDelta] COGS journal error:', e.message); });
    }
    if (totalRecycledVal > 0) {
      await recordAutoJournalEntry(
        `إضافة قطع تدوير/تقطيع للمخزن (إيصال #${rNum})`,
        'Receipt_Recycle',
        `${receipt.id}_recycle_${Date.now()}`,
        [
          { AccountCode: '1104', AccountName: 'مخزون البضائع وقطع الغيار', Debit: totalRecycledVal, Credit: 0, Notes: `تقييم قطع تدوير إيصال #${rNum}` },
          { AccountCode: '5101', AccountName: 'تكلفة قطع الغيار المستخدمة بالصيانة', Debit: 0, Credit: totalRecycledVal, Notes: `تخفيض تكلفة بتدوير قطع إيصال #${rNum}` }
        ]
      ).catch(e => { console.warn('[deductReceiptPartsDelta] Recycle journal error:', e.message); });
    }
  }
  return { deducted: newlyDeducted, totalCost, totalRecycledVal };
}
if (typeof window !== 'undefined') window.deductReceiptPartsDelta = deductReceiptPartsDelta;

async function saveReceiptRemote(d){
  // NOTE: Do NOT unconditionally deduct inventory or post Receipt_Parts COGS JE on every save/edit!
  // Spare parts deduction is managed explicitly via deductReceiptPartsDelta() (or 10a/10d delta logic) at costPrice.
  const row = receiptToRow(d);
  const targetId = String(d.id || '');
  const targetNum = String(d.receiptNumber || '');
  const prevReceipts = [...(state.receipts || [])];
  const idx = state.receipts.findIndex(x => x && (
    (targetId && (String(x.id) === targetId || String(x.receiptNumber) === targetId)) ||
    (targetNum && (String(x.id) === targetNum || String(x.receiptNumber) === targetNum))
  ));
  if(idx > -1) state.receipts[idx] = d; else state.receipts.push(d);
  setCache('receipts', state.receipts);
  if(typeof safeLocalStorageSet === 'function') safeLocalStorageSet('microerp_cache_receipts', state.receipts);
  if(typeof markReceiptOptimisticallyUpdated === 'function'){
    markReceiptOptimisticallyUpdated(d.id || d.receiptNumber, d.status);
  }
  recoverAndSyncAllCustomerPhones(false);

  // Auto Journal Entry for Receipt Delivery Revenue (F2: recognize revenue once upon delivery)
  if(d.status === 'تم التسليم' || d.status === 'delivered'){
    try {
      await postReceiptDeliveryRevenue(d);
    } catch(errRev){
      console.warn('Auto delivery revenue recording error:', errRev);
    }
  }

  // Auto-ensure customer exists in directory (non-blocking to prevent server lock waits)
  if(d.customer && d.customer.name && d.customer.name !== 'عميل' && d.customer.name !== 'زبون'){
    const custName = d.customer.name.trim().toLowerCase();
    const custPhone = (d.customer.phone || '').trim();
    const existing = state.customers.find(c => {
      if(custPhone && custPhone !== '0000000000' && c.phone === custPhone) return true;
      if((c.name||'').trim().toLowerCase() === custName) return true;
      return false;
    });
    if(!existing){
      state.customers.push({ title: d.customer.title||'', name: d.customer.name, phone: custPhone, email: d.customer.email||'' });
      setCache('customers', state.customers);
      saveCustomerRemote(d.customer).catch(e => console.warn('Auto-save customer:', e));
    } else if(custPhone && custPhone !== '0000000000' && (!existing.phone || existing.phone === '0000000000')){
      existing.phone = custPhone;
      setCache('customers', state.customers);
      saveCustomerRemote(existing).catch(e => console.warn('Auto-update customer phone:', e));
    }
  }

  let res;
  try {
    res = await apiPost('saveReceipt', {
      data: row,
      user: state.user ? state.user.name : 'نظام',
      autoRenumber: true
    });
  } catch (err) {
    state.receipts = prevReceipts;
    setCache('receipts', state.receipts);
    throw err;
  }

  if(res && res.renumbered && res.newReceiptNumber){
    d.receiptNumber = res.newReceiptNumber;
    row.ReceiptNumber = res.newReceiptNumber;
    const recIdx = state.receipts.findIndex(x => x.id === d.id);
    if(recIdx > -1) state.receipts[recIdx].receiptNumber = res.newReceiptNumber;
    setCache('receipts', state.receipts);
    if(typeof showToast === 'function') {
      showToast(`تنبيه: تم تحديث رقم الإيصال تلقائياً إلى #${res.newReceiptNumber} لمنع التكرار`, 'warning');
    }
  }

  return res;
}
async function deleteReceiptRemote(id){
  if(!state.user) throw new Error('يجب تسجيل الدخول لحذف الإيصال');
  const r = state.receipts.find(x => x.id === id || String(x.receiptNumber) === String(id));
  const partsToRestore = r && Array.isArray(r.partsList) ? r.partsList.filter(p => p && p.isStockDeducted !== false) : [];

  // Restore local inventory
  if(partsToRestore.length > 0){
    for(const p of partsToRestore){
      const it = (state.inventory||[]).find(x => x.ID === p.itemId);
      if(it) it.Quantity = Number(it.Quantity || 0) + Number(p.qty || 1);
    }
    setCache('inventory', state.inventory);
  }

  // Reverse auto journal entry if parts cost was recorded
  let reversalEntry = null;
  const partsCost = Number(r ? (r.partsCost || 0) : 0);
  if(partsCost > 0){
    const rNum = r ? (r.receiptNumber || r.id) : id;
    const revLines = [
      { AccountCode: '1104', AccountName: 'مخزون البضائع وقطع الغيار', Debit: partsCost, Credit: 0, Notes: `إلغاء استهلاك قطع غيار إيصال #${rNum}` },
      { AccountCode: '5101', AccountName: 'تكلفة قطع الغيار المستخدمة بالصيانة', Debit: 0, Credit: partsCost, Notes: `عكس تكلفة قطع إيصال محذوف #${rNum}` }
    ];
    reversalEntry = {
      ID: 'je_rev_' + Date.now(),
      EntryNumber: getNextJournalEntryNumber(),
      Date: (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10),
      Description: `قيد عكسي لإلغاء استهلاك قطع غيار إيصال محذوف #${rNum}`,
      ReferenceType: 'Receipt_Reversal',
      ReferenceID: String(id),
      LinesJSON: JSON.stringify(revLines),
      Lines: revLines,
      TotalDebit: partsCost,
      TotalCredit: partsCost,
      By: state.user.name
    };
    if(!state.journalEntries) state.journalEntries = [];
    state.journalEntries.push(reversalEntry);
    setCache('journal', state.journalEntries);
  }

  state.receipts = state.receipts.filter(x => x.id !== id && String(x.receiptNumber) !== String(id));
  setCache('receipts', state.receipts);
  return apiPost('deleteReceipt', {
    id,
    role: state.user.role,
    user: state.user.name,
    partsToRestore,
    voidPayments: true,
    reversalEntry
  });
}
async function saveCustomerRemote(c, oldName = null){
  if(!c || !c.name) return;
  const cTitle = (c.title != null ? c.title : (c.Title != null ? c.Title : '')).trim();
  const searchName = (oldName || c.name || '').trim().toLowerCase();
  const cPhone = (c.phone || '').trim();

  // Search by NAME first (primary key), then by phone only if name didn't match
  const exists = state.customers.find(x => {
    const xName = (x.name||'').trim().toLowerCase();
    // Match by old name (for renames)
    if(oldName && xName === oldName.trim().toLowerCase()) return true;
    // Match by current name
    if(xName === searchName) return true;
    return false;
  });

  const cDebt = Number(c.Debt != null ? c.Debt : (c.debt != null ? c.debt : (exists ? (exists.Debt || exists.debt || 0) : 0)));

  if(!exists){
    state.customers.push({ title: cTitle, name: c.name, phone: cPhone, email: c.email||'', taxNumber: c.taxNumber||'', address: c.address||'', debt: cDebt, Debt: cDebt });
  } else {
    exists.title = cTitle;
    exists.name = c.name;
    // Only update phone if the new value is non-empty (don't erase existing phone)
    if(cPhone && cPhone !== '0000000000') exists.phone = cPhone;
    if(c.email != null) exists.email = c.email;
    if(c.taxNumber != null) exists.taxNumber = c.taxNumber;
    if(c.address != null) exists.address = c.address;
    exists.debt = cDebt;
    exists.Debt = cDebt;
  }
  setCache('customers', state.customers);
  // Use Name as upsert key instead of Phone to prevent overwriting different customers
  return apiPost('saveCustomer', {data: {Title:cTitle, Name:c.name, OldName:oldName||'', Phone:cPhone, Email:c.email||'', TaxNumber:c.taxNumber||'', Address:c.address||'', Debt: cDebt}});
}
async function saveTechnicianRemote(name){
  if(!state.technicians.includes(name)) state.technicians.push(name);
  setCache('technicians', state.technicians);
  return apiPost('saveTechnician', {name});
}
