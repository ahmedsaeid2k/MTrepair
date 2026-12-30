/* ============================================================
   محرك كشوفات الحسابات التفصيلية للعملاء والموردين + أعمار الديون (Odoo 20 Aging)
   ============================================================ */

function _stmtLocalToday(){
  return (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0,10);
}

function _stmtRound2(n){
  if(typeof round2 === 'function') return round2(n);
  const v = Number(n);
  return Number.isFinite(v) ? Math.round((v + Number.EPSILON) * 100) / 100 : 0;
}

function _stmtExcludedInvRefs(){
  if(typeof RECEIPT_EXCLUDED_INVOICE_REFS !== 'undefined' && Array.isArray(RECEIPT_EXCLUDED_INVOICE_REFS)){
    return RECEIPT_EXCLUDED_INVOICE_REFS.map(x => String(x).toUpperCase());
  }
  return ['RECEIPT', 'MULTIPLERECEIPTS', 'POS', 'POS_SALE'];
}

function _stmtComputeAging(items){
  const today = new Date(_stmtLocalToday() + 'T00:00:00');
  const buckets = { b0_30: 0, b31_60: 0, b61_90: 0, b90p: 0, total: 0 };
  (items || []).forEach(it => {
    const amt = _stmtRound2(it.amount || 0);
    if(amt <= 0.005) return;
    const dStr = cleanDate(it.date) || _stmtLocalToday();
    const dt = new Date(dStr + 'T00:00:00');
    const days = isNaN(dt.getTime()) ? 0 : Math.max(0, Math.floor((today - dt) / 86400000));
    if(days <= 30) buckets.b0_30 += amt;
    else if(days <= 60) buckets.b31_60 += amt;
    else if(days <= 90) buckets.b61_90 += amt;
    else buckets.b90p += amt;
    buckets.total += amt;
  });
  buckets.b0_30 = _stmtRound2(buckets.b0_30);
  buckets.b31_60 = _stmtRound2(buckets.b31_60);
  buckets.b61_90 = _stmtRound2(buckets.b61_90);
  buckets.b90p = _stmtRound2(buckets.b90p);
  buckets.total = _stmtRound2(buckets.total);
  return buckets;
}

function _stmtRenderAgingBar(aging, title){
  if(!aging || aging.total <= 0.005) return '';
  return `
    <div class="odoo-aging-table" style="display:grid;grid-template-columns:1.2fr repeat(4,1fr);gap:8px;padding:8px 20px;background:#fff;border-bottom:1px solid #e2e8f0;font-size:11px;align-items:center;">
      <div style="font-weight:800;color:#334155;">${escapeHtml(title || 'أعمار الديون (Aging)')}</div>
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;padding:4px 8px;text-align:center;">
        <div style="color:#166534;">0–30 يوم</div><div class="mono font-bold" style="color:#15803d;">${aging.b0_30.toLocaleString()}</div>
      </div>
      <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:4px 8px;text-align:center;">
        <div style="color:#1e40af;">31–60 يوم</div><div class="mono font-bold" style="color:#1d4ed8;">${aging.b31_60.toLocaleString()}</div>
      </div>
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:4px 8px;text-align:center;">
        <div style="color:#92400e;">61–90 يوم</div><div class="mono font-bold" style="color:#b45309;">${aging.b61_90.toLocaleString()}</div>
      </div>
      <div style="background:${aging.b90p>0?'#fef2f2':'#f8fafc'};border:1px solid ${aging.b90p>0?'#fca5a5':'#e2e8f0'};border-radius:6px;padding:4px 8px;text-align:center;">
        <div style="color:${aging.b90p>0?'#991b1b':'#64748b'};">+90 يوم</div><div class="mono font-bold" style="color:${aging.b90p>0?'#dc2626':'#475569'};">${aging.b90p.toLocaleString()}</div>
      </div>
    </div>
  `;
}

function openCustomerStatementModal(custName, custPhone){
  const cTitle = (state.customers || []).find(c => extractCustomerName(c).toLowerCase() === custName.toLowerCase())?.title || '';
  const cPhone = custPhone || (state.customers || []).find(c => extractCustomerName(c).toLowerCase() === custName.toLowerCase())?.phone || '';

  const transactions = [];
  const agingItems = [];
  const excludedRefs = _stmtExcludedInvRefs();

  // 1. Receipts
  (state.receipts || []).forEach(r => {
    const rName = extractCustomerName(r);
    const rPhone = extractCustomerPhone(r);
    const isMatch = (rName && rName.toLowerCase() === custName.toLowerCase()) || (cPhone && cPhone !== '0000000000' && rPhone === cPhone);
    if(isMatch){
      const totalDue = (typeof getReceiptTotalDue === 'function') ? getReceiptTotalDue(r) : (Number(r.cost || 0) + Number(r.partsCost || 0) + Number(r.otherAccountAmount || 0));
      const dep = Number(r.deposit || 0);
      const devStr = `${(r.device && r.device.category)||''} ${(r.device && r.device.brand)||''} ${(r.device && r.device.model)||''}`.trim();
      const faultStr = (Array.isArray(r.faults) && r.faults.length) ? r.faults.join('، ') : (r.faultNotes || 'صيانة');
      const rDate = cleanDate(r.date) || _stmtLocalToday();

      transactions.push({
        date: rDate,
        type: 'صيانة (أمر شغل)',
        icon: getSvgIcon('tool', 14),
        ref: '#' + (r.receiptNumber || r.id),
        desc: `استلام وصيانة جهاز: ${devStr} (${faultStr})`,
        debit: totalDue,
        credit: 0
      });

      const rem = (typeof getReceiptRemaining === 'function')
        ? getReceiptRemaining(r)
        : Math.max(0, totalDue - dep + Number(r.refunded || 0));
      if(rem > 0.005) agingItems.push({ date: rDate, amount: rem });

      // Match deposit only by explicit deposit note/flag — avoid dropping coincidental equal installment
      const hasDepositInPayments = (state.payments || []).some(p =>
        (String(p.ReceiptID) === String(r.id) || String(p.ReceiptID) === String(r.receiptNumber)) &&
        (Boolean(p.IsDeposit) || String(p.Note || '').includes('عربون') || String(p.Note || '').includes('مقدم'))
      );
      if(dep > 0 && !hasDepositInPayments){
        transactions.push({
          date: rDate,
          type: 'عربون استلام',
          icon: getSvgIcon('creditCard', 14),
          ref: '#' + (r.receiptNumber || r.id),
          desc: `عربون مدفوع عند استلام الجهاز (${r.depositPaymentMethod || 'نقدي'})`,
          debit: 0,
          credit: dep
        });
      }

      if(Number(r.refunded || 0) > 0){
        const rRefunds = (Array.isArray(r.refunds) && r.refunds.length > 0) ? r.refunds : [{
          amount: Number(r.refunded),
          date: r.refundDate || r.updatedAt || r.date
        }];
        rRefunds.forEach(rf => {
          const rfAmt = Number(rf.amount || 0);
          if(rfAmt <= 0) return;
          transactions.push({
            date: cleanDate(rf.date) || cleanDate(r.refundDate || r.updatedAt || r.date) || rDate,
            type: 'استرداد مبالغ صيانة',
            icon: '↩️',
            ref: '#' + (r.receiptNumber || r.id),
            desc: `مبلغ مسترد للعميل عن إيصال صيانة #${r.receiptNumber || r.id}`,
            debit: rfAmt,
            credit: 0
          });
        });
      }
    }
  });

  // 2. Receipt Payments
  (state.payments || []).forEach(p => {
    const linkedReceipt = (state.receipts || []).find(r => String(r.id) === String(p.ReceiptID) || String(r.receiptNumber) === String(p.ReceiptID));
    if(linkedReceipt){
      const rName = extractCustomerName(linkedReceipt);
      const rPhone = extractCustomerPhone(linkedReceipt);
      const isMatch = (rName && rName.toLowerCase() === custName.toLowerCase()) || (cPhone && cPhone !== '0000000000' && rPhone === cPhone);
      if(isMatch){
        transactions.push({
          date: cleanDate(p.Date) || _stmtLocalToday(),
          type: 'سداد دفعة صيانة',
          icon: getSvgIcon('wallet', 14),
          ref: '#' + (linkedReceipt.receiptNumber || p.ReceiptID),
          desc: `سداد دفعة: ${p.Note || 'تسوية حساب'} [${p.PaymentMethod || 'نقدي'}]`,
          debit: 0,
          credit: Number(p.Amount || 0)
        });
      }
    }
  });

  // 3. POS Sales (full & partial returns via state.returns)
  (state.sales || []).forEach(s => {
    const sName = String(s.CustomerName || '').trim().toLowerCase();
    const sPhone = String(s.CustomerPhone || '').trim();
    const isMatch = (sName && sName === custName.toLowerCase()) || (cPhone && cPhone !== '0000000000' && sPhone === cPhone);
    if(isMatch){
      const tot = Number(s.Total || 0);
      const rawPaid = Number(s.AmountPaid != null ? s.AmountPaid : (String(s.PaymentMethod||'').includes('آجل') ? 0 : tot));
      const change = Number(s.ChangeDue != null ? s.ChangeDue : Math.max(0, rawPaid - tot));
      const paid = Math.max(0, _stmtRound2(rawPaid - change));
      const sDate = cleanDate(s.Date) || _stmtLocalToday();

      transactions.push({
        date: sDate,
        type: 'مبيعات POS',
        icon: getSvgIcon('pos', 14),
        ref: '#' + String(s.ID).slice(-8),
        desc: `فاتورة مبيعات: ${s.ItemsSummary} [${s.PaymentMethod || 'نقدي'}]`,
        debit: tot,
        credit: paid
      });

      const saleReturns = (state.returns || []).filter(ret => String(ret.SaleID) === String(s.ID));
      let returnedAmtTotal = 0;

      if(saleReturns.length > 0){
        saleReturns.forEach(ret => {
          const retAmt = Number(ret.RefundAmount || 0);
          if(retAmt <= 0) return;
          returnedAmtTotal += retAmt;
          const retMethod = ret.RefundMethod || s.PaymentMethod || 'نقدي';
          const retDate = cleanDate(ret.Date) || sDate;
          transactions.push({
            date: retDate,
            type: 'مرتجع مبيعات POS',
            icon: '↩️',
            ref: ret.CreditNoteNumber || ('#' + String(s.ID).slice(-8) + '-RET'),
            desc: `مرتجع أصناف مبيعات (${ret.ItemsSummary || ret.Reason || 'إرجاع'})`,
            debit: 0,
            credit: retAmt
          });
          const isDebtSettlementOnly = retMethod.includes('آجل') || retMethod.includes('حساب');
          if(!isDebtSettlementOnly && paid > 0){
            transactions.push({
              date: retDate,
              type: 'استرداد نقدي لمرتجع',
              icon: getSvgIcon('creditCard', 14),
              ref: ret.CreditNoteNumber || ('#' + String(s.ID).slice(-8) + '-RET'),
              desc: `استرداد مبلغ المرتجع للعميل عبر [${retMethod}]`,
              debit: Math.min(paid, retAmt),
              credit: 0
            });
          }
        });
      } else if(s.IsReturned || s.IsPartiallyReturned){
        const retDetails = s.ReturnDetails || {};
        const retAmt = Number(retDetails.totalRefund != null ? retDetails.totalRefund : (s.IsReturned ? tot : 0));
        if(retAmt > 0){
          returnedAmtTotal += retAmt;
          const retMethod = retDetails.refundMethod || s.PaymentMethod || 'نقدي';
          transactions.push({
            date: cleanDate(retDetails.returnDate || s.Date) || sDate,
            type: 'مرتجع مبيعات POS',
            icon: '↩️',
            ref: retDetails.voucherNumber || ('#' + String(s.ID).slice(-8) + '-RET'),
            desc: `مرتجع أصناف مبيعات (${retDetails.reason || 'إرجاع فاتورة'})`,
            debit: 0,
            credit: retAmt
          });
          const isDebtSettlementOnly = retMethod.includes('آجل') || retMethod.includes('حساب');
          if(!isDebtSettlementOnly && paid > 0){
            transactions.push({
              date: cleanDate(retDetails.returnDate || s.Date) || sDate,
              type: 'استرداد نقدي لمرتجع',
              icon: getSvgIcon('creditCard', 14),
              ref: retDetails.voucherNumber || ('#' + String(s.ID).slice(-8) + '-RET'),
              desc: `استرداد مبلغ المرتجع للعميل عبر [${retMethod}]`,
              debit: Math.min(paid, retAmt),
              credit: 0
            });
          }
        }
      }

      const saleRem = Math.max(0, _stmtRound2(tot - paid - returnedAmtTotal));
      if(saleRem > 0.005) agingItems.push({ date: sDate, amount: saleRem });
    }
  });

  // 4. Direct Invoices (exclude RECEIPT / MULTIPLERECEIPTS / POS / POS_SALE)
  (state.invoices || []).forEach(inv => {
    const refUpper = String(inv.ReferenceType || '').toUpperCase();
    if(!excludedRefs.includes(refUpper)){
      const invName = String(inv.CustomerName || '').trim().toLowerCase();
      const invPhone = String(inv.CustomerPhone || '').trim();
      const isMatch = (invName && invName === custName.toLowerCase()) || (cPhone && cPhone !== '0000000000' && invPhone === cPhone);
      if(isMatch){
        const tot = Number(inv.Total || 0);
        const paid = Number(inv.AmountPaid || 0);
        const invDate = cleanDate(inv.Date) || _stmtLocalToday();
        transactions.push({
          date: invDate,
          type: 'فاتورة رسمية',
          icon: getSvgIcon('invoices', 14),
          ref: inv.InvoiceNumber || '#' + String(inv.ID).slice(-8),
          desc: `فاتورة: ${inv.ItemsSummary || 'خدمات ومنتجات'}`,
          debit: tot,
          credit: paid
        });
        const invRem = Math.max(0, _stmtRound2(tot - paid));
        if(invRem > 0.005) agingItems.push({ date: invDate, amount: invRem });
      }
    }
  });

  // 5. Executed Quotations only (exclude unbilled 'موافق عليه' quotes and already-invoiced quotes)
  (state.quotations || []).forEach(q => {
    const qName = String(q.CustomerName || '').trim().toLowerCase();
    const qPhone = String(q.CustomerPhone || '').trim();
    const isMatch = (qName && qName === custName.toLowerCase()) || (cPhone && cPhone !== '0000000000' && qPhone === cPhone);
    const isExecuted = ['تم التنفيذ والتسليم', 'مكتمل'].includes(String(q.Status || '').trim());
    const hasInvoice = (state.invoices || []).some(inv =>
      String(inv.ReferenceID || '') === String(q.ID || '') || (q.QuotationNumber && String(inv.ReferenceID || '') === String(q.QuotationNumber))
    );
    if(isMatch && isExecuted && !hasInvoice){
      const tot = Number(q.Total || 0) || 0;
      const paid = Number(q.AmountPaid != null ? q.AmountPaid : (q.Deposit != null ? q.Deposit : 0)) || 0;
      const qDate = cleanDate(q.Date) || _stmtLocalToday();
      transactions.push({
        date: qDate,
        type: 'مقايسة منفذة',
        icon: getSvgIcon('fileText', 14),
        ref: '#' + (q.QuotationNumber || q.ID),
        desc: `مشروع / مقايسة: ${q.Title || q.Subject || 'تنفيذ توريد وتركيب'} [${q.Status}]`,
        debit: tot,
        credit: paid
      });
      const qRem = Math.max(0, _stmtRound2(tot - paid));
      if(qRem > 0.005) agingItems.push({ date: qDate, amount: qRem });
    }
  });

  transactions.sort((a,b) => String(a.date).localeCompare(String(b.date)));

  let running = 0;
  let totalDebit = 0;
  let totalCredit = 0;
  transactions.forEach(t => {
    totalDebit = _stmtRound2(totalDebit + t.debit);
    totalCredit = _stmtRound2(totalCredit + t.credit);
    running = _stmtRound2(running + t.debit - t.credit);
    t.balance = running;
  });

  const statementData = {
    custName, custPhone, cTitle,
    transactions,
    totalDebit, totalCredit,
    netBalance: running,
    aging: _stmtComputeAging(agingItems)
  };

  renderCustomerStatementModalView(statementData);
}

function renderCustomerStatementModalView(data){
  const prevModal = document.getElementById('custStatementModalOverlay');
  if(prevModal) prevModal.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'custStatementModalOverlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.65);backdrop-filter:blur(4px);z-index:12000;display:flex;align-items:center;justify-content:center;padding:16px;';

  const remColor = data.netBalance > 0 ? '#dc2626' : (data.netBalance === 0 ? '#16a34a' : '#2563eb');
  const remLabel = data.netBalance > 0 ? 'متبقي مستحق على العميل' : (data.netBalance === 0 ? 'الحساب خالص (0 ج.م)' : 'رصيد دائن مسبق للعميل');

  overlay.innerHTML = `
    <div style="background:#fff;border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,0.3);width:100%;max-width:820px;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;border:1px solid #cbd5e1;">
      <!-- Header -->
      <div style="background:linear-gradient(135deg,#1e293b,#0f172a);color:#fff;padding:14px 20px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="badge" style="background:#0284c7;color:#fff;font-weight:800;font-size:12px;padding:3px 8px;border-radius:6px;">كشف حساب عميل</span>
            <h3 style="margin:0;font-size:17px;font-weight:900;">${escapeHtml(data.custName)}</h3>
          </div>
          <div style="font-size:11.5px;color:#94a3b8;margin-top:4px;">
            ${data.cTitle ? `<span style="background:rgba(255,255,255,0.1);padding:1px 6px;border-radius:4px;">${escapeHtml(data.cTitle)}</span>` : ''}
            ${data.custPhone ? `<span class="mono" style="margin-right:6px;">${escapeHtml(data.custPhone)}</span>` : '<span style="color:#f59e0b;margin-right:6px;">بدون هاتف</span>'}
            <span>• ${data.transactions.length} حركة مسجلة</span>
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="closeCustStatementBtn" style="color:#fff;font-size:18px;" aria-label="إغلاق">&times;</button>
      </div>

      <!-- Quick KPI Balance Cards -->
      <div style="padding:14px 20px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:12px;">
        <div class="card" style="padding:10px 14px;margin:0;border-right:3.5px solid #0284c7;">
          <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">إجمالي التعاملات والمسحوبات</div>
          <div class="num mono font-bold" style="font-size:16px;margin-top:2px;">${data.totalDebit.toLocaleString()} ج.م</div>
        </div>
        <div class="card" style="padding:10px 14px;margin:0;border-right:3.5px solid #16a34a;">
          <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">إجمالي المدفوعات المسددة</div>
          <div class="num mono font-bold" style="font-size:16px;margin-top:2px;color:#16a34a;">${data.totalCredit.toLocaleString()} ج.م</div>
        </div>
        <div class="card" style="padding:10px 14px;margin:0;border-right:3.5px solid ${remColor};">
          <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">${remLabel}</div>
          <div class="num mono font-bold" style="font-size:18px;margin-top:2px;color:${remColor};">${Math.abs(data.netBalance).toLocaleString()} ج.م</div>
        </div>
      </div>
      ${_stmtRenderAgingBar(data.aging, 'أعمار ذمم العميل (AR Aging)')}

      <!-- Table Body -->
      <div style="padding:14px 20px;overflow-y:auto;flex:1;">
        ${data.transactions.length === 0 ? `
          <div class="empty" style="padding:40px;text-align:center;">لا توجد أي معاملات أو حركات مسجلة لهذا العميل حتى الآن.</div>
        ` : `
          <div class="table-wrap" style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
              <thead style="background:#f1f5f9;border-bottom:1.5px solid #cbd5e1;">
                <tr>
                  <th style="padding:8px 10px;text-align:right;">التاريخ</th>
                  <th style="padding:8px 10px;text-align:right;">المعاملة والبيان</th>
                  <th style="padding:8px;text-align:center;">المرجع</th>
                  <th style="padding:8px;text-align:center;color:#0284c7;">مدين (عليه)</th>
                  <th style="padding:8px;text-align:center;color:#16a34a;">دائن (مسدد)</th>
                  <th style="padding:8px;text-align:center;font-weight:800;">الرصيد التراكمي</th>
                </tr>
              </thead>
              <tbody>
                ${data.transactions.map((t, idx) => `
                  <tr style="border-bottom:1px solid #f1f5f9;background:${idx%2===0?'#fff':'#fafafa'};">
                    <td style="padding:7px 10px;white-space:nowrap;" class="mono">${cleanDate(t.date)}</td>
                    <td style="padding:7px 10px;">
                      <div style="font-weight:700;color:#0f172a;">${t.icon} ${escapeHtml(t.type)}</div>
                      <div style="font-size:11px;color:#64748b;margin-top:1px;">${escapeHtml(t.desc)}</div>
                    </td>
                    <td style="padding:7px;text-align:center;" class="mono">${escapeHtml(t.ref)}</td>
                    <td style="padding:7px;text-align:center;" class="mono font-bold">${t.debit > 0 ? t.debit.toLocaleString() + ' ج.م' : '-'}</td>
                    <td style="padding:7px;text-align:center;color:#16a34a;" class="mono font-bold">${t.credit > 0 ? t.credit.toLocaleString() + ' ج.م' : '-'}</td>
                    <td style="padding:7px;text-align:center;font-weight:900;color:${t.balance>0?'#dc2626':(t.balance===0?'#16a34a':'#2563eb')};" class="mono">
                      ${t.balance.toLocaleString()} ج.م
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <!-- Footer Buttons -->
      <div style="background:#f1f5f9;padding:12px 20px;display:flex;justify-content:space-between;align-items:center;border-top:1px solid #cbd5e1;flex-wrap:wrap;gap:8px;">
        <button type="button" class="btn btn-ghost btn-sm" id="cancelCustStatementBtn">إغلاق</button>
        <div style="display:flex;gap:8px;">
          ${data.custPhone && data.custPhone !== '0000000000' ? `
            <button type="button" class="btn btn-green btn-sm font-bold" id="waCustStatementBtn">
              ${getSvgIcon("message", 14)} إرسال كشف الحساب عبر WhatsApp
            </button>
          ` : ''}
          <button type="button" class="btn btn-primary btn-sm font-bold" id="printCustStatementBtn">
            ${getSvgIcon("printer", 14)} طباعة كشف حساب رسمي A4
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector('#closeCustStatementBtn').onclick = () => overlay.remove();
  overlay.querySelector('#cancelCustStatementBtn').onclick = () => overlay.remove();

  const printBtn = overlay.querySelector('#printCustStatementBtn');
  if(printBtn) printBtn.onclick = () => openCustomerStatementPrint(data);

  const waBtn = overlay.querySelector('#waCustStatementBtn');
  if(waBtn) waBtn.onclick = () => shareCustomerStatementWhatsApp(data);
}

function openCustomerStatementPrint(data){
  const mount = document.createElement('div');
  mount.id = 'printCustomerStatementMount';
  mount.className = 'print-mount-a4';
  const companyName = (state.settings && state.settings.companyName) || 'ميكروERP';

  mount.innerHTML = `
    <style>
      @media print {
        body * { visibility: hidden !important; }
        #printCustomerStatementMount, #printCustomerStatementMount * { visibility: visible !important; }
        #printCustomerStatementMount {
          position: fixed; left: 0; top: 0; width: 100%; height: auto;
          background: #fff; padding: 24px; font-family: system-ui, -apple-system, sans-serif;
          color: #000; direction: rtl; z-index: 999999;
        }
      }
    </style>
    <div style="max-width:800px;margin:0 auto;padding:20px;border:1px solid #cbd5e1;border-radius:8px;">
      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px;">
        <div>
          <h2 style="margin:0;font-size:20px;font-weight:900;color:#0f172a;">${escapeHtml(companyName)}</h2>
          <div style="font-size:12px;color:#475569;margin-top:3px;">كشف حساب تفصيلي للعميل</div>
        </div>
        <div style="text-align:left;">
          <div style="background:#0284c7;color:#fff;font-size:13px;font-weight:900;padding:4px 14px;border-radius:4px;display:inline-block;">
            كشف حساب مالي
          </div>
          <div style="font-size:11px;color:#64748b;margin-top:4px;">تاريخ التقرير: <b>${new Date().toISOString().slice(0,10)}</b></div>
        </div>
      </div>

      <!-- Customer Info Card -->
      <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:12px 16px;border-radius:6px;margin-bottom:16px;font-size:12.5px;display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px;">
        <div>اسم العميل: <b>${escapeHtml(data.cTitle ? data.cTitle + ' / ' + data.custName : data.custName)}</b></div>
        <div>الهاتف: <b class="mono" style="direction:ltr;">${escapeHtml(data.custPhone || '-')}</b></div>
        <div style="text-align:left;">الرصيد النهائي: <b class="mono" style="font-size:14px;color:${data.netBalance>0?'#dc2626':'#16a34a'};">${data.netBalance.toLocaleString()} ج.م</b></div>
      </div>

      <!-- Table -->
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:16px;">
        <thead>
          <tr style="background:#0f172a;color:#fff;">
            <th style="padding:6px 8px;text-align:right;">التاريخ</th>
            <th style="padding:6px 8px;text-align:right;">المعاملة والبيان</th>
            <th style="padding:6px;text-align:center;">المرجع</th>
            <th style="padding:6px;text-align:center;">مدين (ج.م)</th>
            <th style="padding:6px;text-align:center;">دائن (ج.م)</th>
            <th style="padding:6px;text-align:center;">الرصيد التراكمي</th>
          </tr>
        </thead>
        <tbody>
          ${data.transactions.map((t, idx) => `
            <tr style="border-bottom:1px solid #e2e8f0;background:${idx%2===0?'#fff':'#f8fafc'};">
              <td style="padding:6px 8px;" class="mono">${cleanDate(t.date)}</td>
              <td style="padding:6px 8px;"><b>${escapeHtml(t.type)}</b> - ${escapeHtml(t.desc)}</td>
              <td style="padding:6px;text-align:center;" class="mono">${escapeHtml(t.ref)}</td>
              <td style="padding:6px;text-align:center;" class="mono">${t.debit > 0 ? t.debit.toLocaleString() : '-'}</td>
              <td style="padding:6px;text-align:center;" class="mono">${t.credit > 0 ? t.credit.toLocaleString() : '-'}</td>
              <td style="padding:6px;text-align:center;font-weight:bold;" class="mono">${t.balance.toLocaleString()} ج.م</td>
            </tr>
          `).join('')}
        </tbody>
        <tfoot>
          <tr style="background:#f1f5f9;font-weight:900;border-top:2px solid #0f172a;">
            <td colspan="3" style="padding:8px;">الإجمالي العام</td>
            <td style="padding:8px;text-align:center;" class="mono">${data.totalDebit.toLocaleString()} ج.م</td>
            <td style="padding:8px;text-align:center;" class="mono">${data.totalCredit.toLocaleString()} ج.م</td>
            <td style="padding:8px;text-align:center;color:${data.netBalance>0?'#dc2626':'#16a34a'};" class="mono">${data.netBalance.toLocaleString()} ج.م</td>
          </tr>
        </tfoot>
      </table>

      <!-- Signatures -->
      <div style="display:flex;justify-content:space-between;margin-top:28px;padding-top:10px;border-top:1px dashed #cbd5e1;font-size:11px;color:#475569;">
        <div style="text-align:center;width:40%;">
          <div>توقيع وتأكيد الحسابات</div>
          <div style="margin-top:28px;border-bottom:1px dashed #94a3b8;width:80%;margin-left:auto;margin-right:auto;"></div>
        </div>
        <div style="text-align:center;width:40%;">
          <div>توقيع المستلم / العميل</div>
          <div style="margin-top:28px;border-bottom:1px dashed #94a3b8;width:80%;margin-left:auto;margin-right:auto;"></div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(mount);
  setTimeout(()=>{
    window.print();
    setTimeout(()=>{ mount.remove(); }, 1000);
  }, 100);
}

function shareCustomerStatementWhatsApp(data){
  if(!data.custPhone || data.custPhone === '0000000000'){
    showToast('رقم هاتف العميل غير متوفر للمشاركة عبر واتساب', 'error');
    return;
  }
  const statusStr = data.netBalance > 0 ? `الرصيد المتبقي المستحق: ${data.netBalance.toLocaleString()} ج.م` : (data.netBalance === 0 ? 'الحساب خالص بالكامل (0 ج.م)' : `رصيد دائن مسبق لكم: ${Math.abs(data.netBalance).toLocaleString()} ج.م`);

  let text = `مرحباً ${data.custName} المحترم،\nتحية طيبة من مركز الصيانة\n\n*ملخص كشف الحساب المالي حتى تاريخ ${_stmtLocalToday()}:*\n` +
    `• إجمالي المعاملات والخدمات: ${data.totalDebit.toLocaleString()} ج.م\n` +
    `• إجمالي المبالغ المسددة: ${data.totalCredit.toLocaleString()} ج.م\n` +
    `--------------------------\n` +
    `*${statusStr}*\n` +
    `--------------------------\n` +
    `آخر المعاملات المسجلة:\n`;

  const recent = data.transactions.slice(-5);
  recent.forEach(t => {
    text += `▫️ ${t.date} | ${t.type} | مدين: ${t.debit.toLocaleString()} | مسدد: ${t.credit.toLocaleString()}\n`;
  });
  text += `\nشاكرين لتعاملكم ونسعد دائماً بخدمتكم`;

  const url = buildWaUrl(data.custPhone, text, getWaCountryCode());
  if(!url){ showToast('رقم هاتف العميل غير صالح لإرسال واتساب', 'error'); return; }
  openWhatsappChat(data.custPhone, text, {
    receiptId: 'statement:customer:' + String(data.custPhone),
    key: 'statement',
    label: 'كشف حساب عميل',
    auditDetails: `تم إرسال كشف حساب العميل (${data.custName || ''}) عبر واتساب`
  });
}

/* ---------------- Supplier Statement Modal & Views ---------------- */
function openSupplierStatementModal(supName){
  const supNameLow = String(supName || '').trim().toLowerCase();
  const sup = (state.suppliers || []).find(s => (s.Name||'').trim().toLowerCase() === supNameLow) || { Name: supName };
  const supId = sup.ID ? String(sup.ID) : '';
  const transactions = [];
  const agingItems = [];

  // 1. Purchases
  (state.purchases || []).forEach(p => {
    const pSupMatch = (supId && p.SupplierID && String(p.SupplierID) === supId) ||
                      ((p.Supplier||'').trim().toLowerCase() === supNameLow);
    if(pSupMatch){
      const tot = Number(p.Total || 0);
      const paid = Number(p.AmountPaid != null ? p.AmountPaid : (String(p.PaymentMethod||'').includes('آجل') ? 0 : tot));
      const pDate = cleanDate(p.Date) || _stmtLocalToday();
      transactions.push({
        date: pDate,
        type: 'فاتورة شراء وتوريد',
        icon: getSvgIcon('download', 14),
        ref: '#' + String(p.ID).slice(-8),
        desc: `توريد مخزون: ${p.ItemsSummary} [${p.PaymentMethod || 'نقدي'}]`,
        credit: tot,
        debit: paid
      });
      const pRem = Math.max(0, _stmtRound2(tot - paid));
      if(pRem > 0.005) agingItems.push({ date: pDate, amount: pRem });
    }
  });

  // 1b. Purchase Returns (reduce AP)
  (state.purchaseReturns || []).forEach(pr => {
    const prMatch = (supId && pr.SupplierID && String(pr.SupplierID) === supId) ||
                    ((pr.Supplier || '').trim().toLowerCase() === supNameLow);
    if(prMatch){
      const amt = Number(pr.Total || pr.Amount || 0);
      if(amt > 0){
        transactions.push({
          date: cleanDate(pr.Date) || _stmtLocalToday(),
          type: 'مرتجع مشتريات للمورد',
          icon: '↩️',
          ref: '#' + String(pr.ID || '').slice(-8),
          desc: `مرتجع توريد: ${pr.ItemsSummary || pr.Reason || ''}`,
          credit: 0,
          debit: amt
        });
      }
    }
  });

  // 2. Supplier Expenses / Vouchers (strict match by SupplierID / Supplier name — no loose substring)
  const supCats = ['سداد موردين ومشتريات', 'سداد موردين', 'موردين', 'الموردين'];
  (state.expenses || []).forEach(exp => {
    const expSupIdMatch = supId && exp.SupplierID && String(exp.SupplierID) === supId;
    const expSupNameMatch = exp.Supplier && String(exp.Supplier).trim().toLowerCase() === supNameLow;
    const isSupCat = supCats.includes(String(exp.Category || '').trim());
    const exactTitleMatch = isSupCat && !exp.Supplier && (
      String(exp.Title || '').trim().toLowerCase() === supNameLow ||
      String(exp.Title || '').trim().toLowerCase() === `سداد مورد: ${supNameLow}` ||
      String(exp.Title || '').trim().toLowerCase() === `سداد للمورد: ${supNameLow}`
    );
    if(expSupIdMatch || expSupNameMatch || exactTitleMatch){
      const amt = Number(exp.Amount || 0);
      if(amt <= 0) return;
      transactions.push({
        date: cleanDate(exp.Date) || _stmtLocalToday(),
        type: 'سند صرف وسداد',
        icon: getSvgIcon('wallet', 14),
        ref: exp.Reference || '#' + String(exp.ID).slice(-8),
        desc: `سداد للمورد: ${exp.Notes || exp.Title} [${exp.PaymentMethod || 'نقدي'}]`,
        credit: 0,
        debit: amt
      });
    }
  });

  transactions.sort((a,b) => String(a.date).localeCompare(String(b.date)));

  let running = 0;
  let totalPurchases = 0;
  let totalPaid = 0;
  transactions.forEach(t => {
    totalPurchases = _stmtRound2(totalPurchases + t.credit);
    totalPaid = _stmtRound2(totalPaid + t.debit);
    running = _stmtRound2(running + t.credit - t.debit);
    t.balance = running;
  });

  const statementData = {
    supName, supPhone: sup.Phone || sup.phone || '',
    transactions,
    totalPurchases, totalPaid,
    netBalance: running,
    aging: _stmtComputeAging(agingItems)
  };

  renderSupplierStatementModalView(statementData);
}

function renderSupplierStatementModalView(data){
  const prevModal = document.getElementById('supStatementModalOverlay');
  if(prevModal) prevModal.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'supStatementModalOverlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.65);backdrop-filter:blur(4px);z-index:12000;display:flex;align-items:center;justify-content:center;padding:16px;';

  const remColor = data.netBalance > 0 ? '#dc2626' : (data.netBalance === 0 ? '#16a34a' : '#2563eb');
  const remLabel = data.netBalance > 0 ? 'مستحق للمورد طرفنا' : (data.netBalance === 0 ? 'الحساب خالص (0 ج.م)' : 'رصيد دائن مدفوع مقدماً للمورد');

  overlay.innerHTML = `
    <div style="background:#fff;border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,0.3);width:100%;max-width:820px;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;border:1px solid #cbd5e1;">
      <!-- Header -->
      <div style="background:linear-gradient(135deg,#1e293b,#0f172a);color:#fff;padding:14px 20px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="badge" style="background:#7c3aed;color:#fff;font-weight:800;font-size:12px;padding:3px 8px;border-radius:6px;">كشف حساب مورد</span>
            <h3 style="margin:0;font-size:17px;font-weight:900;">${escapeHtml(data.supName)}</h3>
          </div>
          <div style="font-size:11.5px;color:#94a3b8;margin-top:4px;">
            ${data.supPhone ? `<span class="mono" style="margin-right:6px;">${escapeHtml(data.supPhone)}</span>` : '<span style="color:#f59e0b;margin-right:6px;">بدون هاتف</span>'}
            <span>• ${data.transactions.length} حركة مسجلة</span>
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="closeSupStatementBtn" style="color:#fff;font-size:18px;" aria-label="إغلاق">&times;</button>
      </div>

      <!-- Quick KPI Balance Cards -->
      <div style="padding:14px 20px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:12px;">
        <div class="card" style="padding:10px 14px;margin:0;border-right:3.5px solid #7c3aed;">
          <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">إجمالي التوريدات والمشتريات</div>
          <div class="num mono font-bold" style="font-size:16px;margin-top:2px;">${data.totalPurchases.toLocaleString()} ج.م</div>
        </div>
        <div class="card" style="padding:10px 14px;margin:0;border-right:3.5px solid #16a34a;">
          <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">إجمالي المسدد للمورد (سندات صرف)</div>
          <div class="num mono font-bold" style="font-size:16px;margin-top:2px;color:#16a34a;">${data.totalPaid.toLocaleString()} ج.م</div>
        </div>
        <div class="card" style="padding:10px 14px;margin:0;border-right:3.5px solid ${remColor};">
          <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">${remLabel}</div>
          <div class="num mono font-bold" style="font-size:18px;margin-top:2px;color:${remColor};">${Math.abs(data.netBalance).toLocaleString()} ج.م</div>
        </div>
      </div>
      ${_stmtRenderAgingBar(data.aging, 'أعمار ذمم المورد (AP Aging)')}

      <!-- Table Body -->
      <div style="padding:14px 20px;overflow-y:auto;flex:1;">
        ${data.transactions.length === 0 ? `
          <div class="empty" style="padding:40px;text-align:center;">لا توجد أي فواتير شراء أو سندات صرف مسجلة لهذا المورد.</div>
        ` : `
          <div class="table-wrap" style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
              <thead style="background:#f1f5f9;border-bottom:1.5px solid #cbd5e1;">
                <tr>
                  <th style="padding:8px 10px;text-align:right;">التاريخ</th>
                  <th style="padding:8px 10px;text-align:right;">المعاملة والبيان</th>
                  <th style="padding:8px;text-align:center;">المرجع</th>
                  <th style="padding:8px;text-align:center;color:#7c3aed;">فاتورة توريد (له)</th>
                  <th style="padding:8px;text-align:center;color:#16a34a;">سداد مصروف (منه)</th>
                  <th style="padding:8px;text-align:center;font-weight:800;">الرصيد المستحق</th>
                </tr>
              </thead>
              <tbody>
                ${data.transactions.map((t, idx) => `
                  <tr style="border-bottom:1px solid #f1f5f9;background:${idx%2===0?'#fff':'#fafafa'};">
                    <td style="padding:7px 10px;white-space:nowrap;" class="mono">${cleanDate(t.date)}</td>
                    <td style="padding:7px 10px;">
                      <div style="font-weight:700;color:#0f172a;">${t.icon} ${escapeHtml(t.type)}</div>
                      <div style="font-size:11px;color:#64748b;margin-top:1px;">${escapeHtml(t.desc)}</div>
                    </td>
                    <td style="padding:7px;text-align:center;" class="mono">${escapeHtml(t.ref)}</td>
                    <td style="padding:7px;text-align:center;color:#7c3aed;" class="mono font-bold">${t.credit > 0 ? t.credit.toLocaleString() + ' ج.م' : '-'}</td>
                    <td style="padding:7px;text-align:center;color:#16a34a;" class="mono font-bold">${t.debit > 0 ? t.debit.toLocaleString() + ' ج.م' : '-'}</td>
                    <td style="padding:7px;text-align:center;font-weight:900;color:${t.balance>0?'#dc2626':(t.balance===0?'#16a34a':'#2563eb')};" class="mono">
                      ${t.balance.toLocaleString()} ج.م
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <!-- Footer Buttons -->
      <div style="background:#f1f5f9;padding:12px 20px;display:flex;justify-content:space-between;align-items:center;border-top:1px solid #cbd5e1;flex-wrap:wrap;gap:8px;">
        <button type="button" class="btn btn-ghost btn-sm" id="cancelSupStatementBtn">إغلاق</button>
        <div style="display:flex;gap:8px;">
          ${data.supPhone && data.supPhone !== '0000000000' ? `
            <button type="button" class="btn btn-green btn-sm font-bold" id="waSupStatementBtn">
              ${getSvgIcon("message", 14)} إرسال كشف الحساب عبر WhatsApp
            </button>
          ` : ''}
          <button type="button" class="btn btn-purple btn-sm font-bold" id="printSupStatementBtn">
            ${getSvgIcon("printer", 14)} طباعة كشف حساب مورد A4
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector('#closeSupStatementBtn').onclick = () => overlay.remove();
  overlay.querySelector('#cancelSupStatementBtn').onclick = () => overlay.remove();

  const printBtn = overlay.querySelector('#printSupStatementBtn');
  if(printBtn) printBtn.onclick = () => openSupplierStatementPrint(data);

  const waBtn = overlay.querySelector('#waSupStatementBtn');
  if(waBtn) waBtn.onclick = () => shareSupplierStatementWhatsApp(data);
}

function openSupplierStatementPrint(data){
  const mount = document.createElement('div');
  mount.id = 'printSupplierStatementMount';
  mount.className = 'print-mount-a4';
  const companyName = (state.settings && state.settings.companyName) || 'ميكروERP';

  mount.innerHTML = `
    <style>
      @media print {
        body * { visibility: hidden !important; }
        #printSupplierStatementMount, #printSupplierStatementMount * { visibility: visible !important; }
        #printSupplierStatementMount {
          position: fixed; left: 0; top: 0; width: 100%; height: auto;
          background: #fff; padding: 24px; font-family: system-ui, -apple-system, sans-serif;
          color: #000; direction: rtl; z-index: 999999;
        }
      }
    </style>
    <div style="max-width:800px;margin:0 auto;padding:20px;border:1px solid #cbd5e1;border-radius:8px;">
      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px;">
        <div>
          <h2 style="margin:0;font-size:20px;font-weight:900;color:#0f172a;">${escapeHtml(companyName)}</h2>
          <div style="font-size:12px;color:#475569;margin-top:3px;">كشف حساب مشتريات وتوريدات مورد</div>
        </div>
        <div style="text-align:left;">
          <div style="background:#7c3aed;color:#fff;font-size:13px;font-weight:900;padding:4px 14px;border-radius:4px;display:inline-block;">
            كشف حساب مورد
          </div>
          <div style="font-size:11px;color:#64748b;margin-top:4px;">تاريخ التقرير: <b>${new Date().toISOString().slice(0,10)}</b></div>
        </div>
      </div>

      <!-- Supplier Info Card -->
      <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:12px 16px;border-radius:6px;margin-bottom:16px;font-size:12.5px;display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px;">
        <div>اسم المورد / الشركة: <b>${escapeHtml(data.supName)}</b></div>
        <div>الهاتف: <b class="mono" style="direction:ltr;">${escapeHtml(data.supPhone || '-')}</b></div>
        <div style="text-align:left;">الرصيد المستحق: <b class="mono" style="font-size:14px;color:${data.netBalance>0?'#dc2626':'#16a34a'};">${data.netBalance.toLocaleString()} ج.م</b></div>
      </div>

      <!-- Table -->
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:16px;">
        <thead>
          <tr style="background:#0f172a;color:#fff;">
            <th style="padding:6px 8px;text-align:right;">التاريخ</th>
            <th style="padding:6px 8px;text-align:right;">المعاملة والبيان</th>
            <th style="padding:6px;text-align:center;">المرجع</th>
            <th style="padding:6px;text-align:center;">فاتورة توريد (ج.م)</th>
            <th style="padding:6px;text-align:center;">مسدد له (ج.م)</th>
            <th style="padding:6px;text-align:center;">الرصيد المستحق</th>
          </tr>
        </thead>
        <tbody>
          ${data.transactions.map((t, idx) => `
            <tr style="border-bottom:1px solid #e2e8f0;background:${idx%2===0?'#fff':'#f8fafc'};">
              <td style="padding:6px 8px;" class="mono">${cleanDate(t.date)}</td>
              <td style="padding:6px 8px;"><b>${escapeHtml(t.type)}</b> - ${escapeHtml(t.desc)}</td>
              <td style="padding:6px;text-align:center;" class="mono">${escapeHtml(t.ref)}</td>
              <td style="padding:6px;text-align:center;" class="mono">${t.credit > 0 ? t.credit.toLocaleString() : '-'}</td>
              <td style="padding:6px;text-align:center;" class="mono">${t.debit > 0 ? t.debit.toLocaleString() : '-'}</td>
              <td style="padding:6px;text-align:center;font-weight:bold;" class="mono">${t.balance.toLocaleString()} ج.م</td>
            </tr>
          `).join('')}
        </tbody>
        <tfoot>
          <tr style="background:#f1f5f9;font-weight:900;border-top:2px solid #0f172a;">
            <td colspan="3" style="padding:8px;">الإجمالي العام</td>
            <td style="padding:8px;text-align:center;" class="mono">${data.totalPurchases.toLocaleString()} ج.م</td>
            <td style="padding:8px;text-align:center;" class="mono">${data.totalPaid.toLocaleString()} ج.م</td>
            <td style="padding:8px;text-align:center;color:${data.netBalance>0?'#dc2626':'#16a34a'};" class="mono">${data.netBalance.toLocaleString()} ج.م</td>
          </tr>
        </tfoot>
      </table>

      <!-- Signatures -->
      <div style="display:flex;justify-content:space-between;margin-top:28px;padding-top:10px;border-top:1px dashed #cbd5e1;font-size:11px;color:#475569;">
        <div style="text-align:center;width:40%;">
          <div>توقيع مسؤول المشتريات</div>
          <div style="margin-top:28px;border-bottom:1px dashed #94a3b8;width:80%;margin-left:auto;margin-right:auto;"></div>
        </div>
        <div style="text-align:center;width:40%;">
          <div>توقيع المستلم / المورد</div>
          <div style="margin-top:28px;border-bottom:1px dashed #94a3b8;width:80%;margin-left:auto;margin-right:auto;"></div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(mount);
  setTimeout(()=>{
    window.print();
    setTimeout(()=>{ mount.remove(); }, 1000);
  }, 100);
}

function shareSupplierStatementWhatsApp(data){
  if(!data.supPhone || data.supPhone === '0000000000'){
    showToast('رقم هاتف المورد غير متوفر للمشاركة عبر واتساب', 'error');
    return;
  }
  const statusStr = data.netBalance > 0 ? `الرصيد المستحق لكم طرفنا: ${data.netBalance.toLocaleString()} ج.م` : (data.netBalance === 0 ? 'الحساب خالص بالكامل (0 ج.م)' : `رصيد دائن مدفوع مقدماً: ${Math.abs(data.netBalance).toLocaleString()} ج.م`);

  let text = `السادة / ${data.supName} المحترمين،\nتحية طيبة\n\n*ملخص كشف حساب التوريدات والمشتريات حتى تاريخ ${_stmtLocalToday()}:*\n` +
    `• إجمالي التوريدات والمشتريات: ${data.totalPurchases.toLocaleString()} ج.م\n` +
    `• إجمالي المسدد لكم (سندات الصرف): ${data.totalPaid.toLocaleString()} ج.م\n` +
    `--------------------------\n` +
    `*${statusStr}*\n` +
    `--------------------------\n` +
    `آخر حركات الحساب:\n`;

  const recent = data.transactions.slice(-5);
  recent.forEach(t => {
    text += `▫️ ${t.date} | ${t.type} | فاتورة: ${t.credit.toLocaleString()} | مسدد: ${t.debit.toLocaleString()}\n`;
  });
  text += `\nمع خالص الشكر والتقدير`;

  const url = buildWaUrl(data.supPhone, text, getWaCountryCode());
  if(!url){ showToast('رقم هاتف المورد غير صالح لإرسال واتساب', 'error'); return; }
  openWhatsappChat(data.supPhone, text, {
    receiptId: 'statement:supplier:' + String(data.supPhone),
    key: 'statement',
    label: 'كشف حساب مورد',
    auditDetails: `تم إرسال كشف حساب المورد (${data.supName || ''}) عبر واتساب`
  });
}

window.openCustomerStatementModal = openCustomerStatementModal;
window.openSupplierStatementModal = openSupplierStatementModal;
window.openCustomerStatementPrint = openCustomerStatementPrint;
window.openSupplierStatementPrint = openSupplierStatementPrint;
window.shareCustomerStatementWhatsApp = shareCustomerStatementWhatsApp;
window.shareSupplierStatementWhatsApp = shareSupplierStatementWhatsApp;

function renderBonusPage(main){
  const today = _stmtLocalToday();
  const monthStart = today.slice(0, 7) + '-01';
  const savedRules = (state.settings && state.settings.commissionRules) || {};

  main.innerHTML = `
    <div class="top-header" style="flex-wrap:wrap;gap:10px;">
      <div>
        <h2 class="page-title">${getSvgIcon("tag", 22)} محرك عمولات ومكافآت الفنيين التلقائي (Auto-Commission)</h2>
        <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">حساب العمولات بنسبة من أجور اليد أو صافي الربح أو مبلغ ثابت مع تقسيم Handoff وخصم المرتجعات وترحيل مباشر لمسير الرواتب</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-green btn-sm" id="pushCommToPayrollBtn" style="font-weight:800;">${getSvgIcon("checkCircle", 14)} ترحيل العمولات لمسير الرواتب (HR)</button>
        <button class="btn btn-primary btn-sm" id="saveBonusesBtn" disabled>${getSvgIcon("check", 14)} حفظ المكافآت اليدوية</button>
      </div>
    </div>

    <div class="card" style="margin-bottom:14px;">
      <div class="grid4" style="gap:10px;align-items:end;">
        <div class="field" style="margin:0;">
          <label>الفني</label>
          <select id="bTech">
            <option value="__ALL__">كل الفنيين (ملخص العمولات التلقائي)</option>
            ${(state.technicians||[]).map(t=>`<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}
          </select>
        </div>
        <div class="field" style="margin:0;"><label>من تاريخ</label><input type="date" id="bDateFrom" value="${monthStart}"></div>
        <div class="field" style="margin:0;"><label>إلى تاريخ</label><input type="date" id="bDateTo" value="${today}"></div>
        <div class="field" style="margin:0;">
          <label>قاعدة الاحتساب الافتراضية</label>
          <select id="bRuleMode">
            <option value="labor_pct" ${(savedRules.mode||'labor_pct')==='labor_pct'?'selected':''}>نسبة % من أجور اليد</option>
            <option value="net_profit_pct" ${savedRules.mode==='net_profit_pct'?'selected':''}>نسبة % من صافي الربح</option>
            <option value="fixed_per_job" ${savedRules.mode==='fixed_per_job'?'selected':''}>مبلغ ثابت لكل جهاز</option>
          </select>
        </div>
      </div>
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px dashed var(--line);font-size:12px;">
        <div style="display:flex;align-items:center;gap:6px;">
          <label style="margin:0;font-weight:700;">النسبة / القيمة:</label>
          <input type="number" id="bRuleRate" min="0" step="any" value="${Number(savedRules.rate != null ? savedRules.rate : 20)}" class="mono font-bold" style="width:75px;padding:4px 6px;">
        </div>
        <label style="display:flex;align-items:center;gap:5px;cursor:pointer;margin:0;font-weight:700;">
          <input type="checkbox" id="bReqDelivered" ${savedRules.requireDeliveredAndPaid !== false ? 'checked' : ''} style="width:auto;margin:0;">
          <span>احتساب المُسلَّم والمدفوع فقط</span>
        </label>
        <label style="display:flex;align-items:center;gap:5px;cursor:pointer;margin:0;font-weight:700;color:#b91c1c;">
          <input type="checkbox" id="bDeductComeback" ${savedRules.deductOnTechComeback !== false ? 'checked' : ''} style="width:auto;margin:0;">
          <span>خصم عمولة المرتجعات بسبب عيب فني (Clawback)</span>
        </label>
        <button type="button" class="btn btn-xs btn-primary" id="bRecalcAutoBtn" style="margin-right:auto;">إعادة احتساب العمولات</button>
      </div>
    </div>

    <div class="card">
      <div id="bonusResult"></div>
    </div>
  `;

  const dirtyMap = new Map();
  const saveBtn = document.getElementById('saveBonusesBtn');
  let lastComputedComm = {};

  function renderCommissionView(){
    dirtyMap.clear();
    if(saveBtn) saveBtn.disabled = true;
    const tech = document.getElementById('bTech').value;
    const fromDate = document.getElementById('bDateFrom').value;
    const toDate = document.getElementById('bDateTo').value;
    const mode = document.getElementById('bRuleMode').value;
    const rate = Math.max(0, Number(document.getElementById('bRuleRate').value) || 0);
    const requireDeliveredAndPaid = Boolean(document.getElementById('bReqDelivered').checked);
    const deductOnTechComeback = Boolean(document.getElementById('bDeductComeback').checked);

    const rules = { mode, rate, requireDeliveredAndPaid, deductOnTechComeback };
    if(!state.settings) state.settings = {};
    state.settings.commissionRules = rules;

    const receipts = (state.receipts || []).map(x => (typeof normalizeReceipt === 'function') ? (normalizeReceipt(x) || x) : x).filter(Boolean);
    lastComputedComm = (typeof computeTechnicianCommissions === 'function')
      ? computeTechnicianCommissions(receipts, rules, { fromDate, toDate })
      : {};

    const box = document.getElementById('bonusResult');
    if(tech === '__ALL__'){
      const entries = Object.entries(lastComputedComm);
      if(!entries.length){
        box.innerHTML = '<div class="empty">لا توجد إيصالات مؤهلة للعمولة في الفترة المحددة.</div>';
        return;
      }
      box.innerHTML = `
        <h4 style="margin:0 0 10px 0;font-size:13.5px;">ملخص العمولات المستحقة تلقائياً (${fromDate} ← ${toDate})</h4>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>الفني</th>
                <th style="text-align:center;">عدد الأجهزة</th>
                <th style="text-align:center;">العمولة الإجمالية</th>
                <th style="text-align:center;">خصم مرتجعات فنية</th>
                <th style="text-align:center;">صافي العمولة المستحقة</th>
              </tr>
            </thead>
            <tbody>
              ${entries.map(([tName, info]) => `
                <tr>
                  <td><b>${escapeHtml(tName)}</b></td>
                  <td class="mono" style="text-align:center;">${info.jobsCount}</td>
                  <td class="mono" style="text-align:center;color:var(--primary);">${info.grossCommission.toLocaleString()} ج.م</td>
                  <td class="mono" style="text-align:center;color:var(--red);">-${info.clawback.toLocaleString()} ج.م</td>
                  <td class="mono font-bold" style="text-align:center;color:#047857;font-size:13.5px;">${info.netCommission.toLocaleString()} ج.م</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      return;
    }

    const list = receipts.filter(r => r.technician === tech);
    if(!list.length){ box.innerHTML = '<div class="empty">لا توجد إيصالات منجزة لهذا الفني.</div>'; return; }
    const techSummary = lastComputedComm[tech] || { jobsCount: 0, grossCommission: 0, clawback: 0, netCommission: 0 };
    box.innerHTML = `
      <div style="background:rgba(16,185,129,0.08);border:1px solid #86efac;border-radius:8px;padding:10px 12px;margin-bottom:10px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12px;">
        <span>العمولة الآلية المحسوبة للفني <b>${escapeHtml(tech)}</b>:</span>
        <b class="mono" style="color:#047857;font-size:14px;">${techSummary.netCommission.toLocaleString()} ج.م</b>
      </div>
      <div class="table-wrap"><table><thead><tr><th>الإيصال</th><th>التاريخ</th><th>الجهاز</th><th>الحالة</th><th>أجور اليد</th><th>المكافأة اليدوية (ج.م)</th></tr></thead><tbody>
        ${list.map(r=>`<tr><td class="mono">${escapeHtml(r.receiptNumber||r.id)}</td><td>${escapeHtml(cleanDate(r.date))}</td><td>${escapeHtml((r.device && r.device.category)||'-')}</td><td>${escapeHtml(r.status||'')}</td><td class="mono">${Number(r.cost||0).toLocaleString()}</td><td><input type="number" min="0" step="any" value="${Number(r.bonus||0)}" style="width:90px;" data-bid="${escapeHtml(r.id)}"></td></tr>`).join('')}
      </tbody></table></div>`;
    box.querySelectorAll('[data-bid]').forEach(inp => {
      inp.oninput = () => {
        const val = Math.max(0, Number(inp.value) || 0);
        dirtyMap.set(inp.dataset.bid, val);
        if(saveBtn) saveBtn.disabled = dirtyMap.size === 0;
      };
    });
  }

  document.getElementById('bTech').onchange = renderCommissionView;
  document.getElementById('bRecalcAutoBtn').onclick = renderCommissionView;
  document.getElementById('bRuleMode').onchange = renderCommissionView;

  const pushHrBtn = document.getElementById('pushCommToPayrollBtn');
  if(pushHrBtn){
    pushHrBtn.onclick = () => {
      if(!state.pendingTechCommissions) state.pendingTechCommissions = {};
      let count = 0;
      Object.entries(lastComputedComm).forEach(([tName, info]) => {
        if(info && info.netCommission > 0){
          state.pendingTechCommissions[tName] = info.netCommission;
          count++;
        }
      });
      setCache('pending_tech_commissions', state.pendingTechCommissions);
      if(count > 0){
        showToast(`✅ تم ترحيل عمولات (${count}) فنيين إلى مسير الرواتب الشهري (HR) — ستظهر تلقائياً في عمود المكافآت!`, 'success', 4000);
      } else {
        showToast('لا توجد عمولات مستحقة أكبر من الصفر للترحيل في هذه الفترة', 'warning');
      }
    };
  }

  if(saveBtn){
    saveBtn.onclick = async () => {
      if(dirtyMap.size === 0) return;
      saveBtn.disabled = true;
      let okCount = 0, queuedCount = 0, failCount = 0;
      for(const [rid, val] of dirtyMap.entries()){
        const r = (state.receipts||[]).find(x => String(x.id) === String(rid));
        if(!r) continue;
        const prev = r.bonus;
        r.bonus = _stmtRound2(val);
        try {
          const res = (typeof saveReceiptRemote === 'function') ? await saveReceiptRemote(r) : null;
          if(res && (res.queued || res.offline)) queuedCount++;
          else okCount++;
        } catch(err){
          r.bonus = prev;
          failCount++;
        }
      }
      setCache('receipts', state.receipts);
      dirtyMap.clear();
      if(failCount > 0) showToast(`تعذر حفظ ${failCount} مكافأة (تم حفظ ${okCount})`, 'error');
      else if(queuedCount > 0) showToast(`حُفظت المكافآت (${queuedCount} في طابور المزامنة)`, 'warning');
      else showToast(`تم حفظ ${okCount} مكافأة بنجاح`, 'success');
    };
  }

  renderCommissionView();
}
