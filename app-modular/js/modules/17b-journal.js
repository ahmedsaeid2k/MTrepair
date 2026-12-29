/* ---------------- Journal Entries View (دفتر القيود اليومية) ---------------- */
function _jeSafeLines(je){
  if(!je) return [];
  if(Array.isArray(je.Lines)) return je.Lines;
  if(typeof tryParseJsonArray === 'function') return tryParseJsonArray(je.LinesJSON);
  try {
    const parsed = JSON.parse(je.LinesJSON || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch(e){
    console.warn('[Journal] Failed to parse LinesJSON for entry:', je.ID || je.EntryNumber, e);
    return [];
  }
}

function _jeToday(){
  return (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0,10);
}

function _jeRound2(n){
  if(typeof round2 === 'function') return round2(n);
  const v = Number(n);
  if(!Number.isFinite(v)) return 0;
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

function _jeEsc(v){
  return (typeof escapeHtml === 'function') ? escapeHtml(String(v == null ? '' : v)) : String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function _jeCsvCell(v){
  if(typeof csvSafe === 'function') return csvSafe(v);
  const s = String(v == null ? '' : v);
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function _jeValidateLines(lines){
  if(typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.validateJournalEntryLines === 'function'){
    return FinanceEngine.validateJournalEntryLines(lines);
  }
  const errors = [];
  if(!Array.isArray(lines) || lines.length < 2){
    return { valid: false, errors: ['يجب أن يحتوي القيد على سطرين على الأقل (مدين ودائن)'], totalDebit: 0, totalCredit: 0, difference: 0 };
  }
  let dr = 0, cr = 0;
  lines.forEach((l, idx) => {
    const code = String(l.AccountCode || l.accountCode || '').trim();
    const d = Number(l.Debit != null ? l.Debit : l.debit);
    const c = Number(l.Credit != null ? l.Credit : l.credit);
    if(!code) errors.push(`السطر ${idx+1}: يجب اختيار الحساب`);
    if(!Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0) errors.push(`السطر ${idx+1}: المبالغ السالبة أو غير الصالحة مرفوضة`);
    if(d > 0 && c > 0) errors.push(`السطر ${idx+1}: لا يجوز الجمع بين مدين ودائن في نفس السطر`);
    if(d === 0 && c === 0) errors.push(`السطر ${idx+1}: أدخل مبلغاً أكبر من صفر`);
    dr += Number.isFinite(d) ? d : 0;
    cr += Number.isFinite(c) ? c : 0;
  });
  dr = _jeRound2(dr);
  cr = _jeRound2(cr);
  const diff = _jeRound2(Math.abs(dr - cr));
  if(dr <= 0 || diff > 0.005){
    errors.push(`القيد غير متوازن: المدين (${dr}) ≠ الدائن (${cr})، الفرق = ${diff}`);
  }
  return { valid: errors.length === 0, errors, totalDebit: dr, totalCredit: cr, difference: diff };
}

function _jeStatusInfo(je){
  const raw = String((je && je.Status) || '').toLowerCase();
  if(je && (je.IsReversed || je.ReversedByEntryID || raw === 'reversed')){
    return { key: 'reversed', label: 'معكوس', cls: 'st-warning' };
  }
  if(raw === 'draft'){
    return { key: 'draft', label: 'مسودة', cls: 'st-pending' };
  }
  return { key: 'posted', label: 'مرحّل', cls: 'st-done' };
}

function _jeIsLocked(dateStr){
  if(typeof isDateInLockedPeriod === 'function') return isDateInLockedPeriod(dateStr);
  const lockDate = state.settings && state.settings.fiscalLockDate;
  if(!lockDate || !dateStr) return false;
  return String(dateStr).slice(0,10) <= String(lockDate).slice(0,10);
}

async function reverseJournalEntryAction(jeId, main){
  const orig = (state.journalEntries || []).find(x => String(x.ID) === String(jeId) || String(x.EntryNumber) === String(jeId));
  if(!orig){ showToast('لم يتم العثور على القيد المطلوب عكسه', 'error'); return; }
  const st = _jeStatusInfo(orig);
  if(st.key === 'reversed'){
    showToast('تم عكس هذا القيد مسبقاً', 'warning');
    return;
  }
  const today = _jeToday();
  if(_jeIsLocked(today)){
    showToast(`الفترة المالية مقفلة حتى ${state.settings.fiscalLockDate} — لا يمكن إنشاء قيد عكسي بتاريخ ${today}`, 'error');
    return;
  }
  const ok = await openConfirmModal({
    title: `عكس القيد المحاسبي #${orig.EntryNumber || orig.ID}`,
    message: `سيتم إنشاء قيد عكسي متوازن مطابق تماماً لتاريخ اليوم (${today}) للحفاظ على عدم قابلية تعديل أو حذف القيود المرحّلة (معيار Odoo 20).\nالبيان: ${orig.Description || ''}`,
    confirmText: 'إنشاء قيد عكسي',
    confirmClass: 'btn-amber',
    icon: 'refresh'
  });
  if(!ok) return;

  const origLines = _jeSafeLines(orig);
  if(!origLines.length){
    showToast('لا يحتوي القيد على بنود صالحة للعكس', 'error');
    return;
  }

  try {
    let res = null;
    if(typeof reverseJournalEntryRemote === 'function'){
      res = await reverseJournalEntryRemote(orig.ID, `عكس يدوي للقيد #${orig.EntryNumber || orig.ID}`);
    } else {
      const reversedLines = origLines.map(l => ({
        AccountCode: String(l.AccountCode || '').trim(),
        AccountName: l.AccountName || ((state.accounts||[]).find(a => String(a.Code)===String(l.AccountCode))||{}).Name || '',
        Debit: _jeRound2(l.Credit || 0),
        Credit: _jeRound2(l.Debit || 0),
        Notes: `عكس سطر قيد #${orig.EntryNumber || orig.ID}`
      }));
      const revCheck = _jeValidateLines(reversedLines);
      if(!revCheck.valid){
        showToast(revCheck.errors[0] || 'بيانات القيد العكسي غير متوازنة', 'error');
        return;
      }
      const revEntry = {
        ID: 'je_rev_' + Date.now() + '_' + Math.floor(Math.random()*1000),
        Date: today,
        Description: `قيد عكسي للقيد #${orig.EntryNumber || orig.ID}: ${orig.Description || ''}`,
        ReferenceType: 'Reversal',
        ReferenceID: String(orig.ID),
        Lines: reversedLines,
        LinesJSON: JSON.stringify(reversedLines),
        TotalDebit: revCheck.totalDebit,
        TotalCredit: revCheck.totalCredit,
        Status: 'posted'
      };
      res = await saveJournalEntryRemote(revEntry);
      orig.Status = 'reversed';
      orig.IsReversed = true;
      orig.ReversedByEntryID = revEntry.ID;
      setCache('journal', state.journalEntries);
      if(typeof invalidateAccountStatsCache === 'function') invalidateAccountStatsCache();
    }
    if(typeof recordAuditLog === 'function'){
      recordAuditLog('قيد عكسي', 'الحسابات', `تم عكس القيد #${orig.EntryNumber || orig.ID}`, orig.ID, (res && (res.queued || res.offline)) ? 'في انتظار المزامنة' : 'معتمد');
    }
    if(res && (res.queued || res.offline)){
      showToast('حُفظ القيد العكسي في طابور المزامنة وسيُرحّل عند عودة الاتصال', 'warning');
    } else {
      showToast('تم إنشاء القيد العكسي بنجاح', 'success');
    }
    renderJournalEntries(main);
  } catch(e){
    showToast('تعذر إنشاء القيد العكسي: ' + (e.message || e), 'error');
  }
}

function renderJournalEntries(main){
  if(!state.journalSearchQ) state.journalSearchQ = '';
  if(!state.journalStatusFilter) state.journalStatusFilter = 'all';
  if(!state.journalRefFilter) state.journalRefFilter = 'all';

  const rawEntries = [...(state.journalEntries || [])].reverse();
  const refTypes = [...new Set(rawEntries.map(e => String(e.ReferenceType || 'Manual')).filter(Boolean))];
  const q = state.journalSearchQ.trim().toLowerCase();

  const entries = rawEntries.filter(je => {
    const st = _jeStatusInfo(je);
    if(state.journalStatusFilter !== 'all' && st.key !== state.journalStatusFilter) return false;
    if(state.journalRefFilter !== 'all' && String(je.ReferenceType || 'Manual') !== state.journalRefFilter) return false;
    if(q){
      const lines = _jeSafeLines(je);
      const hitMeta = String(je.EntryNumber || je.ID || '').toLowerCase().includes(q) ||
                      String(je.Description || '').toLowerCase().includes(q) ||
                      String(je.By || '').toLowerCase().includes(q) ||
                      String(je.ReferenceID || '').toLowerCase().includes(q);
      const hitLine = lines.some(l =>
        String(l.AccountCode || '').toLowerCase().includes(q) ||
        String(l.AccountName || '').toLowerCase().includes(q) ||
        String(l.Notes || '').toLowerCase().includes(q)
      );
      if(!hitMeta && !hitLine) return false;
    }
    return true;
  });

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">${getSvgIcon("fileText", 22)} دفتر القيود اليومية (General Journal)</h2>
        <div class="subtitle mono" style="font-size:12px;color:var(--ink-secondary);">${entries.length} من أصل ${rawEntries.length} قيد مسجل</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-ghost btn-sm" id="exportJournalCsvBtn">${getSvgIcon("download", 14)} تصدير CSV</button>
        <button class="btn btn-primary btn-sm" id="newManualJournalBtn">${getSvgIcon("plus", 14)} إضافة قيد يدوي جديد</button>
      </div>
    </div>

    <div class="filters-bar" style="margin-bottom:14px;flex-wrap:wrap;">
      <input id="jeSearchInp" placeholder="بحث برقم القيد، البيان، الحساب، أو المرجع..." value="${_jeEsc(state.journalSearchQ)}" style="flex:1;min-width:220px;">
      <select id="jeStatusFilter" style="min-width:130px;">
        <option value="all" ${state.journalStatusFilter==='all'?'selected':''}>كل الحالات</option>
        <option value="posted" ${state.journalStatusFilter==='posted'?'selected':''}>مرحّل</option>
        <option value="reversed" ${state.journalStatusFilter==='reversed'?'selected':''}>معكوس</option>
        <option value="draft" ${state.journalStatusFilter==='draft'?'selected':''}>مسودة</option>
      </select>
      <select id="jeRefFilter" style="min-width:150px;">
        <option value="all" ${state.journalRefFilter==='all'?'selected':''}>كل الأنواع</option>
        ${refTypes.map(rt => `<option value="${_jeEsc(rt)}" ${state.journalRefFilter===rt?'selected':''}>${_jeEsc(rt)}</option>`).join('')}
      </select>
      ${(state.journalSearchQ || state.journalStatusFilter!=='all' || state.journalRefFilter!=='all') ? `<button class="btn btn-ghost btn-sm" id="clearJeFiltersBtn">مسح الفلاتر</button>` : ''}
    </div>

    ${entries.length===0 ? '<div class="empty">لا توجد قيود مطابقة للفلتر أو لم تُسجل قيود بعد.</div>' : `
    <div style="display:flex;flex-direction:column;gap:12px;">
      ${entries.slice(0, 200).map(je=>{
        const lines = _jeSafeLines(je);
        const st = _jeStatusInfo(je);
        const canReverse = st.key === 'posted' && je.ReferenceType !== 'Reversal' && (!state.user || state.user.role === 'admin' || state.user.role === 'accountant' || !!state.user.superuser);
        return `
        <div class="card" style="padding:14px 16px;margin-bottom:0;${st.key==='reversed'?'opacity:0.85;border-right:3px solid var(--amber);':''}">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:8px;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
            <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;">
              <span class="mono font-bold" style="color:var(--primary);font-size:13.5px;">${_jeEsc(je.EntryNumber||je.ID)}</span>
              <span style="color:var(--ink-secondary);font-size:12px;">${getSvgIcon("calendar", 12)} ${_jeEsc(cleanDate(je.Date))}</span>
              <span class="status-badge st-check" style="font-size:10.5px;">${_jeEsc(je.ReferenceType||'Manual')}</span>
              <span class="status-badge ${st.cls}" style="font-size:10.5px;">${st.label}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;color:var(--ink-secondary);">بواسطة: <b>${_jeEsc(je.By||'نظام')}</b></span>
              ${canReverse ? `<button class="btn btn-xs btn-ghost" data-jereverse="${_jeEsc(je.ID)}" title="إنشاء قيد عكسي دون حذف القيد الأصلي">${getSvgIcon('refresh', 12)} عكس القيد</button>` : ''}
            </div>
          </div>
          <div style="font-weight:700;font-size:13px;margin-bottom:8px;">${_jeEsc(je.Description)}</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>كود الحساب</th><th>اسم الحساب</th><th>البيان / ملاحظة</th><th>مدين (Debit)</th><th>دائن (Credit)</th></tr></thead>
              <tbody>
                ${lines.map(l=>{
                  const accName = l.AccountName || ((state.accounts||[]).find(a=>String(a.Code)===String(l.AccountCode))||{}).Name || '-';
                  const dr = Number(l.Debit||0);
                  const cr = Number(l.Credit||0);
                  return `<tr>
                  <td class="mono font-bold">${_jeEsc(l.AccountCode)}</td>
                  <td><b>${_jeEsc(accName)}</b></td>
                  <td style="color:var(--ink-secondary);font-size:11.5px;">${_jeEsc(l.Notes||l.Description||'-')}</td>
                  <td class="mono ${dr>0?'font-bold':''}" style="color:${dr>0?'var(--blue)':'inherit'};">${dr>0?_jeRound2(dr).toLocaleString()+' ج.م':'-'}</td>
                  <td class="mono ${cr>0?'font-bold':''}" style="color:${cr>0?'var(--green)':'inherit'};">${cr>0?_jeRound2(cr).toLocaleString()+' ج.م':'-'}</td>
                </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      }).join('')}
      ${entries.length > 200 ? `<div class="empty" style="font-size:12px;">يتم عرض أحدث 200 قيد من أصل ${entries.length}. استخدم البحث أو الفلتر للوصول لقيود أقدم.</div>` : ''}
    </div>`}
  `;

  const searchInp = document.getElementById('jeSearchInp');
  if(searchInp){
    searchInp.oninput = (e) => {
      state.journalSearchQ = e.target.value;
      const pos = e.target.selectionStart;
      renderJournalEntries(main);
      const next = document.getElementById('jeSearchInp');
      if(next){ next.focus(); try{ next.setSelectionRange(pos, pos); }catch(_){} }
    };
  }
  const stSel = document.getElementById('jeStatusFilter');
  if(stSel) stSel.onchange = (e) => { state.journalStatusFilter = e.target.value; renderJournalEntries(main); };
  const refSel = document.getElementById('jeRefFilter');
  if(refSel) refSel.onchange = (e) => { state.journalRefFilter = e.target.value; renderJournalEntries(main); };
  const clrBtn = document.getElementById('clearJeFiltersBtn');
  if(clrBtn) clrBtn.onclick = () => { state.journalSearchQ = ''; state.journalStatusFilter = 'all'; state.journalRefFilter = 'all'; renderJournalEntries(main); };

  main.querySelectorAll('[data-jereverse]').forEach(btn => {
    btn.onclick = () => reverseJournalEntryAction(btn.dataset.jereverse, main);
  });

  const expBtn = document.getElementById('exportJournalCsvBtn');
  if(expBtn){
    expBtn.onclick = () => {
      const headers = ['رقم القيد','التاريخ','الحالة','المرجع','البيان','كود الحساب','اسم الحساب','مدين','دائن','ملاحظة'];
      const rows = [];
      entries.forEach(je => {
        const st = _jeStatusInfo(je).label;
        _jeSafeLines(je).forEach(l => {
          rows.push([
            _jeCsvCell(je.EntryNumber||je.ID),
            _jeCsvCell(cleanDate(je.Date)),
            _jeCsvCell(st),
            _jeCsvCell(je.ReferenceType||'Manual'),
            _jeCsvCell(je.Description||''),
            _jeCsvCell(l.AccountCode||''),
            _jeCsvCell(l.AccountName||''),
            _jeRound2(l.Debit||0),
            _jeRound2(l.Credit||0),
            _jeCsvCell(l.Notes||l.Description||'')
          ]);
        });
      });
      downloadCSV(`General_Journal_${_jeToday()}.csv`, headers, rows);
    };
  }

  document.getElementById('newManualJournalBtn').onclick = ()=>openManualJournalModal();
}

function openManualJournalModal(){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  let lines = [
    {accountCode:'', debit:0, credit:0, notes:''},
    {accountCode:'', debit:0, credit:0, notes:''}
  ];
  let draftDate = _jeToday();
  let draftDesc = '';

  function updateSummaryInPlace(){
    const validation = _jeValidateLines(lines.map(l => ({
      AccountCode: l.accountCode,
      Debit: Number(l.debit || 0),
      Credit: Number(l.credit || 0)
    })));
    const drEl = overlay.querySelector('#jeTotalDr');
    const crEl = overlay.querySelector('#jeTotalCr');
    const stEl = overlay.querySelector('#jeBalStatus');
    const saveBtn = overlay.querySelector('#saveJournalModalBtn');
    const errBox = overlay.querySelector('#jeValidationErrors');

    const totalDr = _jeRound2(lines.reduce((s,l)=>s+(Number(l.debit)||0),0));
    const totalCr = _jeRound2(lines.reduce((s,l)=>s+(Number(l.credit)||0),0));
    const hasNeg = lines.some(l => Number(l.debit) < 0 || Number(l.credit) < 0);
    const isBalanced = !hasNeg && totalDr > 0 && _jeRound2(Math.abs(totalDr - totalCr)) <= 0.005;

    if(drEl) drEl.textContent = `${totalDr.toLocaleString()} ج.م`;
    if(crEl) crEl.textContent = `${totalCr.toLocaleString()} ج.م`;
    if(stEl){
      stEl.style.color = isBalanced ? 'var(--green)' : 'var(--red)';
      stEl.textContent = hasNeg ? 'توجد مبالغ سالبة مرفوضة' : (isBalanced ? 'متوازن ومطابق' : `غير متوازن (فرق ${_jeRound2(Math.abs(totalDr - totalCr))})`);
    }
    if(errBox){
      const msgs = validation.errors.filter(e => !e.includes('اختيار الحساب') && !e.includes('أدخل مبلغاً'));
      errBox.innerHTML = msgs.length && (totalDr > 0 || totalCr > 0 || hasNeg)
        ? msgs.map(m => `<div>• ${_jeEsc(m)}</div>`).join('')
        : '';
      errBox.style.display = errBox.innerHTML ? 'block' : 'none';
    }
    if(saveBtn) saveBtn.disabled = !isBalanced;
    return { totalDr, totalCr, isBalanced, hasNeg, validation };
  }

  function renderModalContent(){
    const dateEl = overlay.querySelector('#jeDate');
    const descEl = overlay.querySelector('#jeDesc');
    if(dateEl) draftDate = dateEl.value;
    if(descEl) draftDesc = descEl.value;

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:780px;" role="dialog" aria-modal="true" aria-label="إضافة قيد يومية يدوي">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
          <h3 style="margin:0;font-size:16px;display:flex;align-items:center;gap:6px;">${getSvgIcon("plus", 16)} إضافة قيد يومية يدوي متوازن</h3>
          <button class="btn btn-ghost btn-xs" id="closeJournalModal" aria-label="إغلاق">&times;</button>
        </div>

        <div class="grid2">
          <div class="field"><label>التاريخ *</label><input id="jeDate" type="date" value="${_jeEsc(draftDate)}"></div>
          <div class="field"><label>البيان العام للقيد *</label><input id="jeDesc" value="${_jeEsc(draftDesc)}" placeholder="مثال: تسوية جردية، سداد مصروفات نقدية..."></div>
        </div>

        <label style="margin:10px 0 6px;">بنود القيد (الطرف المدين والطرف الدائن):</label>
        <div id="journalLinesMount">
          ${lines.map((l,i)=>`
            <div class="journal-line-row">
              <select data-jacc="${i}">
                <option value="">-- اختر الحساب الفرعي التشغيلي --</option>
                ${(state.accounts||[]).map(a=>{
                  const isParent = (state.accounts||[]).some(x => String(x.ParentCode) === String(a.Code));
                  return `<option value="${_jeEsc(a.Code)}" ${String(l.accountCode)===String(a.Code)?'selected':''} ${isParent?'disabled style="color:#94a3b8;background:#f8fafc;"':''}>${_jeEsc(a.Code)} - ${_jeEsc(a.Name)} ${isParent ? '(رئيسي تجميعي - لا يقبل القيود)' : ''}</option>`;
                }).join('')}
              </select>
              <input type="number" min="0" step="any" placeholder="مدين" value="${l.debit!==0 && l.debit!=='' ? l.debit : ''}" data-jdebit="${i}">
              <input type="number" min="0" step="any" placeholder="دائن" value="${l.credit!==0 && l.credit!=='' ? l.credit : ''}" data-jcredit="${i}">
              <input placeholder="بيان السطر..." value="${_jeEsc(l.notes||'')}" data-jnotes="${i}">
              <button class="btn btn-xs btn-red" data-jdel="${i}" style="height:34px;" aria-label="حذف السطر">&times;</button>
            </div>
          `).join('')}
        </div>

        <button class="btn btn-ghost btn-xs" id="addJournalLineBtn" style="margin-top:6px;">${getSvgIcon("plus", 13)} إضافة سطر جديد</button>

        <div class="fin-box" style="margin:16px 0 8px;">
          <div class="fin-cell"><div class="l">إجمالي المدين</div><div class="v mono" id="jeTotalDr">0 ج.م</div></div>
          <div class="fin-cell"><div class="l">إجمالي الدائن</div><div class="v mono" id="jeTotalCr">0 ج.م</div></div>
          <div class="fin-cell"><div class="l">حالة التوازن</div><div class="v" id="jeBalStatus" style="font-size:12px;">-</div></div>
        </div>
        <div id="jeValidationErrors" style="display:none;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:8px 12px;border-radius:6px;font-size:11.5px;margin-bottom:12px;"></div>

        <div class="actions-row">
          <button class="btn btn-ghost" id="cancelJournalModal">إلغاء</button>
          <button class="btn btn-primary" id="saveJournalModalBtn" disabled>${getSvgIcon("check", 14)} ترحيل وحفظ القيد</button>
        </div>
      </div>
    `;

    overlay.querySelector('#closeJournalModal').onclick = ()=>overlay.remove();
    overlay.querySelector('#cancelJournalModal').onclick = ()=>overlay.remove();

    overlay.querySelector('#addJournalLineBtn').onclick = ()=>{
      lines.push({accountCode:'', debit:0, credit:0, notes:''});
      renderModalContent();
    };

    overlay.querySelectorAll('[data-jacc]').forEach(sel=>{
      sel.onchange = (e)=>{ lines[Number(sel.dataset.jacc)].accountCode = e.target.value; updateSummaryInPlace(); };
    });
    overlay.querySelectorAll('[data-jdebit]').forEach(inp=>{
      inp.oninput = (e)=>{
        const idx = Number(inp.dataset.jdebit);
        const val = e.target.value === '' ? 0 : Number(e.target.value);
        lines[idx].debit = Number.isFinite(val) ? val : 0;
        if(lines[idx].debit > 0){
          lines[idx].credit = 0;
          const crInp = overlay.querySelector(`[data-jcredit="${idx}"]`);
          if(crInp) crInp.value = '';
        }
        updateSummaryInPlace();
      };
    });
    overlay.querySelectorAll('[data-jcredit]').forEach(inp=>{
      inp.oninput = (e)=>{
        const idx = Number(inp.dataset.jcredit);
        const val = e.target.value === '' ? 0 : Number(e.target.value);
        lines[idx].credit = Number.isFinite(val) ? val : 0;
        if(lines[idx].credit > 0){
          lines[idx].debit = 0;
          const drInp = overlay.querySelector(`[data-jdebit="${idx}"]`);
          if(drInp) drInp.value = '';
        }
        updateSummaryInPlace();
      };
    });
    overlay.querySelectorAll('[data-jnotes]').forEach(inp=>{
      inp.oninput = (e)=>{ lines[Number(inp.dataset.jnotes)].notes = e.target.value; };
    });
    overlay.querySelectorAll('[data-jdel]').forEach(btn=>{
      btn.onclick = ()=>{
        if(lines.length<=2){ showToast('يجب أن يحتوي القيد على سطرين على الأقل', 'error'); return; }
        lines.splice(Number(btn.dataset.jdel), 1);
        renderModalContent();
      };
    });

    const saveBtn = overlay.querySelector('#saveJournalModalBtn');
    if(saveBtn) saveBtn.onclick = async ()=>{
      if(saveBtn.disabled) return;
      const desc = overlay.querySelector('#jeDesc').value.trim();
      const date = overlay.querySelector('#jeDate').value;
      if(!desc){ showToast('اكتب بيان القيد', 'error'); return; }
      if(!date){ showToast('حدد تاريخ القيد', 'error'); return; }
      if(_jeIsLocked(date)){
        showToast(`الفترة المالية مقفلة حتى ${state.settings.fiscalLockDate} — لا يمكن الترحيل بتاريخ ${date}`, 'error');
        return;
      }

      const formattedLines = lines.map(l=>{
        const a = (state.accounts||[]).find(x=>String(x.Code)===String(l.accountCode));
        return {
          AccountCode: String(l.accountCode || '').trim(),
          AccountName: a ? a.Name : '',
          Debit: _jeRound2(Number(l.debit||0)),
          Credit: _jeRound2(Number(l.credit||0)),
          Notes: l.notes || ''
        };
      });

      const validation = _jeValidateLines(formattedLines);
      if(!validation.valid){
        showToast(validation.errors[0] || 'القيد غير متوازن أو يحتوي قيماً غير صالحة', 'error');
        return;
      }

      for(const l of formattedLines){
        const isParent = (state.accounts || []).some(a => String(a.ParentCode) === String(l.AccountCode));
        if(isParent){
          showToast(`الحساب (${l.AccountCode}) هو حساب رئيسي/تجميعي ولا يقبل القيود المباشرة؛ اختر حساباً فرعياً تشغيلياً`, 'error');
          return;
        }
      }

      saveBtn.disabled = true;
      const origText = saveBtn.innerHTML;
      saveBtn.innerHTML = 'جارٍ الترحيل...';

      try{
        const res = await saveJournalEntryRemote({
          Date: date,
          Description: desc,
          ReferenceType: 'Manual',
          Status: 'posted',
          Lines: formattedLines,
          LinesJSON: JSON.stringify(formattedLines),
          TotalDebit: validation.totalDebit,
          TotalCredit: validation.totalCredit
        });
        overlay.remove();
        if(res && (res.queued || res.offline)){
          showToast('حُفظ القيد في طابور المزامنة وسيُرحّل للخادم عند عودة الاتصال', 'warning');
        } else {
          showToast('تم ترحيل وحفظ القيد اليومي بنجاح', 'success');
        }
        renderJournalEntries(document.getElementById('main'));
      }catch(e){
        saveBtn.disabled = false;
        saveBtn.innerHTML = origText;
        showToast('حدث خطأ أثناء حفظ القيد: ' + (e.message || e), 'error');
      }
    };

    updateSummaryInPlace();
  }

  document.body.appendChild(overlay);
  renderModalContent();
}
