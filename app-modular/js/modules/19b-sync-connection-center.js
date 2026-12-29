/* ============================================================
   Odoo 20 Unified Sync Health Drawer, Calm Inline Re-auth,
   Self-Service Account Menu & Emergency Recovery Modals
   ============================================================ */
(function initSyncAndAccountCenter() {
  const RELATIVE_ACTION_LABELS = {
    saveReceipt: 'حفظ إيصال صيانة',
    deleteReceipt: 'حذف إيصال',
    savePayment: 'تسجيل دفعة مالية',
    saveSale: 'فاتورة بيع POS',
    saveReturn: 'مرتجع مبيعات',
    saveInvoice: 'فاتورة رسمية',
    saveCustomer: 'بيانات عميل',
    saveInventoryItem: 'تحديث صنف مخزن',
    saveExpense: 'تسجيل مصروف',
    saveJournalEntry: 'قيد محاسبي',
    savePurchase: 'فاتورة مشتريات',
    saveProject: 'مشروع كاميرات',
    saveServiceVisit: 'زيارة صيانة كاميرات',
    saveShift: 'وردية كاشير',
    saveAuthRequest: 'طلب تصريح حذف',
    resolveAuthRequest: 'اعتماد تصريح حذف'
  };

  const COLLECTION_LABELS_AR = {
    receipts: 'إيصالات الصيانة',
    customers: 'العملاء',
    technicians: 'الفنيون',
    settings: 'إعدادات النظام',
    payments: 'المدفوعات والمقبوضات',
    inventory: 'المخزون والأصناف',
    sales: 'مبيعات POS',
    returns: 'مرتجعات المبيعات',
    quotations: 'عروض الأسعار',
    services: 'الخدمات',
    purchases: 'فواتير المشتريات',
    purchaseReturns: 'مرتجعات المشتريات',
    suppliers: 'الموردون',
    serials: 'الأرقام التسلسلية',
    bundleItems: 'مجموعات الأصناف',
    stocktakeSessions: 'جلسات الجرد',
    stocktakeLines: 'بنود الجرد',
    warehouseTransfers: 'التحويلات المخزنية',
    supplierPayments: 'مدفوعات الموردين',
    expenses: 'المصروفات',
    accounts: 'شجرة الحسابات',
    journalEntries: 'قيود اليومية',
    invoices: 'الفواتير الرسمية',
    users: 'المستخدمون',
    cctvSites: 'مواقع الكاميرات',
    cctvProjects: 'مشاريع الكاميرات',
    cctvDevices: 'أجهزة الكاميرات',
    cctvVisits: 'زيارات صيانة الكاميرات',
    cctvContracts: 'عقود الصيانة',
    cctvMilestones: 'مراحل المشاريع',
    employeeAdvances: 'سلف الموظفين',
    employeeAdvanceRepayments: 'سداد سلف الموظفين',
    payrollRuns: 'مسير الرواتب',
    shifts: 'ورديات الكاشير',
    authRequests: 'تصاريح الحذف'
  };

  const FIELD_LABELS_AR = {
    cost: 'تكلفة الصيانة',
    Cost: 'التكلفة',
    partsCost: 'تكلفة قطع الغيار',
    PartsCost: 'تكلفة قطع الغيار',
    deposit: 'العربون / المدفوع',
    Deposit: 'العربون / المدفوع',
    refunded: 'المبلغ المرتجع',
    Refunded: 'المبلغ المرتجع',
    total: 'الإجمالي',
    Total: 'الإجمالي',
    quantity: 'الكمية',
    Quantity: 'الكمية',
    amountPaid: 'المبلغ المدفوع',
    AmountPaid: 'المبلغ المدفوع',
    Amount: 'المبلغ',
    amount: 'المبلغ',
    Remaining: 'المتبقي',
    PurchasePrice: 'سعر الشراء (WAC)',
    SellPrice: 'سعر البيع',
    Debt: 'المديونية',
    Salary: 'الراتب',
    LinesJSON: 'بنود القيد المحاسبي',
    TotalDebit: 'إجمالي المدين',
    TotalCredit: 'إجمالي الدائن',
    status: 'الحالة',
    Status: 'الحالة',
    notes: 'ملاحظات',
    Notes: 'ملاحظات',
    faultNotes: 'ملاحظات الفحص والعطل',
    technician: 'الفني المسؤول',
    Technician: 'الفني المسؤول',
    name: 'الاسم',
    Name: 'الاسم',
    phone: 'رقم الهاتف',
    Phone: 'رقم الهاتف',
    deliveryDate: 'موعد التسليم',
    warranty: 'الضمان'
  };

  const FALLBACK_FINANCIAL_FIELDS = new Set([
    'cost', 'Cost', 'total', 'Total', 'quantity', 'Quantity',
    'amountPaid', 'AmountPaid', 'deposit', 'Deposit', 'refunded', 'Refunded',
    'partsCost', 'PartsCost', 'LinesJSON', 'PurchasePrice', 'SellPrice',
    'Remaining', 'TotalDebit', 'TotalCredit', 'Amount', 'amount', 'Salary', 'Debt'
  ]);

  function isFinancialField(fieldName) {
    if (typeof SyncConflicts !== 'undefined' && SyncConflicts && Array.isArray(SyncConflicts.FINANCIAL_CONFLICT_FIELDS)) {
      return SyncConflicts.FINANCIAL_CONFLICT_FIELDS.includes(fieldName);
    }
    return FALLBACK_FINANCIAL_FIELDS.has(fieldName);
  }

  function formatBytesDrawer(bytes) {
    const n = Number(bytes || 0);
    if (!Number.isFinite(n) || n <= 0) return '0 KB';
    if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(2) + ' MB';
    return Math.max(1, Math.round(n / 1024)) + ' KB';
  }

  function isValidGasUrlDrawer(url) {
    const clean = String(url || '').trim();
    if (!clean) return false;
    if (typeof isValidGasWebAppUrlStrict === 'function') return isValidGasWebAppUrlStrict(clean);
    if (typeof isValidGasWebAppUrl === 'function') return isValidGasWebAppUrl(clean);
    return /^https:\/\/script\.google\.com\/macros\/(?:u\/\d+\/)?s\/[A-Za-z0-9_-]{20,}\/exec$/.test(clean);
  }

  function buildSetupCodeDrawer(url, shopName) {
    if (typeof buildDeviceSetupCode === 'function') {
      try { return buildDeviceSetupCode(url, { shopName: shopName || '' }); } catch (err) { console.warn('[drawer] buildDeviceSetupCode:', err); }
    }
    const payload = JSON.stringify({ v: 3, u: String(url || '').trim(), s: String(shopName || '').trim() });
    const bytes = new TextEncoder().encode(payload);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'MERP3:' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function parseSetupCodeDrawer(rawCode) {
    const clean = String(rawCode || '').trim();
    if (typeof parseDeviceSetupCode === 'function') {
      try { return parseDeviceSetupCode(clean); } catch (err) { console.warn('[drawer] parseDeviceSetupCode:', err); }
    }
    if (!clean.startsWith('MERP3:')) return { ok: false, error: 'يجب أن يبدأ الكود بـ MERP3:' };
    try {
      let b64 = clean.slice(6).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4 !== 0) b64 += '=';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const json = JSON.parse(new TextDecoder().decode(bytes));
      if (!json || Number(json.v) !== 3 || !isValidGasUrlDrawer(json.u)) {
        return { ok: false, error: 'كود الربط لا يحتوي على رابط Google Apps Script صالح' };
      }
      return { ok: true, url: String(json.u).trim(), shopName: String(json.s || '').trim() };
    } catch (err) {
      return { ok: false, error: 'تعذر فك تشفير كود الربط' };
    }
  }

  async function fetchUnresolvedConflicts() {
    try {
      if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.listConflicts === 'function') {
        const list = await Promise.resolve(SyncEngineV3.listConflicts('open'));
        if (Array.isArray(list)) return list.filter(c => !c.status || c.status !== 'resolved');
      }
      if (typeof IDBStore !== 'undefined' && IDBStore && typeof IDBStore.listConflicts === 'function') {
        const list = await IDBStore.listConflicts('open');
        if (Array.isArray(list)) return list.filter(c => !c.status || c.status !== 'resolved');
      }
    } catch (err) {
      console.warn('[sync-center] fetchUnresolvedConflicts error:', err);
    }
    return [];
  }

  function formatConflictValHtml(val) {
    if (val === null || val === undefined || val === '') {
      return '<span class="conflict-val-empty">— فارغ —</span>';
    }
    if (typeof val === 'boolean') {
      return `<span>${val ? 'نعم (true)' : 'لا (false)'}</span>`;
    }
    if (typeof val === 'number') {
      return `<span class="mono" dir="ltr" style="unicode-bidi:isolate;font-weight:700;">${escapeHtml(String(val))}</span>`;
    }
    if (typeof val === 'object') {
      let jsonStr = '';
      try { jsonStr = JSON.stringify(val, null, 2); } catch (jErr) { jsonStr = String(val); }
      return `<code class="conflict-val-json mono" dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(jsonStr)}</code>`;
    }
    const str = String(val);
    if (/^[\d.,+\-:/\sTZA-Za-z_-]+$/.test(str) && str.length <= 48 && /\d/.test(str)) {
      return `<span class="mono" dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(str)}</span>`;
    }
    return `<span>${escapeHtml(str)}</span>`;
  }

  function extractConflictRows(conflict) {
    if (!conflict || typeof conflict !== 'object') return [];
    if (Array.isArray(conflict.conflicts) && conflict.conflicts.length > 0) {
      return conflict.conflicts.map(f => ({
        field: String(f.field || f.key || '—'),
        localVal: f.localVal !== undefined ? f.localVal : f.local,
        serverVal: f.serverVal !== undefined ? f.serverVal : f.server,
        isFinancial: f.isFinancial !== undefined ? Boolean(f.isFinancial) : isFinancialField(f.field || f.key || ''),
        isConflicting: true
      }));
    }
    const localRec = conflict.localRecord || conflict.local || {};
    const serverRec = conflict.serverRecord || conflict.server || {};
    const keys = Array.from(new Set([...Object.keys(localRec), ...Object.keys(serverRec)]))
      .filter(k => !k.startsWith('_'));
    const rows = [];
    for (const k of keys) {
      const lv = localRec[k];
      const sv = serverRec[k];
      const same = JSON.stringify(lv ?? null) === JSON.stringify(sv ?? null);
      if (!same) {
        rows.push({
          field: k,
          localVal: lv,
          serverVal: sv,
          isFinancial: isFinancialField(k),
          isConflicting: true
        });
      }
    }
    return rows;
  }

  /* ---------------- 1b. Visual Conflict Resolution Center Modal ---------------- */
  function openConflictResolutionModal() {
    const existing = document.getElementById('syncConflictCenterModal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'syncConflictCenterModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '14500';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'مركز حل تعارضات المزامنة');

    const close = () => {
      overlay.remove();
      document.removeEventListener('keydown', onEsc);
    };
    const onEsc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onEsc);

    const renderConflicts = async () => {
      overlay.innerHTML = `
        <div class="sync-conflict-modal">
          <div class="sync-conflict-modal-head">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="color:var(--amber-text);display:inline-flex;">${getSvgIcon('alertTriangle', 20)}</span>
              <div>
                <h3 style="margin:0;font-size:16px;font-weight:900;color:var(--ink);">مركز حل تعارضات المزامنة (Sync v3)</h3>
                <div style="font-size:11.5px;color:var(--ink-secondary);">مقارنة بصرية بين التعديلات المحلية ونسخة Google Sheets للحفاظ على دقة الحسابات والمخزون</div>
              </div>
            </div>
            <button type="button" class="btn btn-ghost btn-xs" id="closeConflictModalBtn" style="font-size:20px;line-height:1;">&times;</button>
          </div>
          <div class="sync-conflict-modal-body" id="conflictModalBody">
            <div style="text-align:center;padding:30px;color:var(--ink-secondary);font-size:13px;">جارٍ تحميل التعارضات...</div>
          </div>
          <div class="sync-conflict-modal-foot">
            <span style="font-size:11.5px;color:var(--ink-secondary);">يتم تظليل الحقول المالية والمخزنية الحساسة باللون الأحمر لتفادي أي تباين محاسبي.</span>
            <button type="button" class="btn btn-ghost btn-sm" id="closeConflictModalFootBtn">إغلاق</button>
          </div>
        </div>
      `;

      overlay.querySelector('#closeConflictModalBtn').onclick = close;
      overlay.querySelector('#closeConflictModalFootBtn').onclick = close;
      overlay.onclick = (e) => { if (e.target === overlay) close(); };

      const body = overlay.querySelector('#conflictModalBody');
      const conflicts = await fetchUnresolvedConflicts();
      if (!document.contains(overlay)) return;

      if (!conflicts.length) {
        body.innerHTML = `
          <div class="conflict-empty-state">
            <div style="display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:50%;background:var(--green-bg);color:var(--green-text);margin-bottom:10px;">
              ${getSvgIcon('checkCircle', 24)}
            </div>
            <div style="font-size:15px;font-weight:900;color:var(--green-text);margin-bottom:4px;">لا توجد تعارضات مزامنة معلقة</div>
            <div style="font-size:12.5px;">جميع السجلات المحلية متطابقة ومتزامنة مع Google Sheets بدون أي تعارضات.</div>
          </div>
        `;
        return;
      }

      body.innerHTML = conflicts.map(conf => {
        const colName = COLLECTION_LABELS_AR[conf.collection] || conf.collection || 'سجل غير محدد';
        const entityId = conf.entityId || (conf.localRecord && (conf.localRecord.receiptNumber || conf.localRecord.ID || conf.localRecord.id)) || conf.id || '—';
        const rows = extractConflictRows(conf);
        const hasFinancial = rows.some(r => r.isFinancial);
        const createdAtStr = conf.createdAt ? formatRelativeAr(conf.createdAt) : '';

        return `
          <div class="conflict-card ${hasFinancial ? 'has-financial' : ''}" data-conflict-id="${escapeHtml(conf.id)}">
            <div class="conflict-card-head">
              <div class="conflict-card-title">
                <span class="auth-health-badge tone-blue">${escapeHtml(colName)}</span>
                <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-size:12.5px;background:var(--paper2);padding:2px 8px;border-radius:6px;border:1px solid var(--line);">${escapeHtml(String(entityId))}</span>
                ${hasFinancial ? `<span class="conflict-fin-tag">${getSvgIcon('shieldAlert', 11)} حقل مالي / مخزني حساس</span>` : ''}
              </div>
              <div style="font-size:11px;color:var(--ink-secondary);display:flex;align-items:center;gap:8px;">
                ${conf.serverRev ? `<span class="mono" dir="ltr" style="unicode-bidi:isolate;">Rev #${escapeHtml(String(conf.serverRev))}</span>` : ''}
                ${createdAtStr ? `<span>${escapeHtml(createdAtStr)}</span>` : ''}
              </div>
            </div>

            <table class="conflict-diff-table">
              <thead>
                <tr>
                  <th style="width:24%;">الحقل المتعارض</th>
                  <th style="width:38%;">النسخة المحلية (هذا الجهاز)</th>
                  <th style="width:38%;">نسخة Google Sheets (السحابة)</th>
                </tr>
              </thead>
              <tbody>
                ${rows.length > 0 ? rows.map(row => {
                  const arLabel = FIELD_LABELS_AR[row.field] || row.field;
                  return `
                    <tr class="conflict-diff-row ${row.isFinancial ? 'is-financial' : 'is-conflict'}">
                      <td>
                        <div class="conflict-field-name">
                          <span>${escapeHtml(arLabel)}</span>
                          <span class="conflict-field-raw mono" dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(row.field)}${row.isFinancial ? ' • مالي/مخزني' : ''}</span>
                        </div>
                      </td>
                      <td class="conflict-col-local">${formatConflictValHtml(row.localVal)}</td>
                      <td class="conflict-col-server">${formatConflictValHtml(row.serverVal)}</td>
                    </tr>
                  `;
                }).join('') : `
                  <tr>
                    <td colspan="3" style="text-align:center;color:var(--ink-secondary);font-size:12px;">
                      تم تعديل السجل في كلا الطرفين — اختر النسخة المعتمدة أدناه.
                    </td>
                  </tr>
                `}
              </tbody>
            </table>

            <div class="conflict-actions-bar">
              <button type="button" class="btn btn-outline btn-xs conflict-resolve-btn" data-cid="${escapeHtml(conf.id)}" data-strategy="local" style="font-weight:800;">
                ${getSvgIcon('check', 12)} اعتماد النسخة المحلية
              </button>
              <button type="button" class="btn btn-outline btn-xs conflict-resolve-btn" data-cid="${escapeHtml(conf.id)}" data-strategy="server" style="font-weight:800;">
                ${getSvgIcon('cloud', 12)} اعتماد نسخة السحابة
              </button>
              <button type="button" class="btn btn-primary btn-xs conflict-resolve-btn" data-cid="${escapeHtml(conf.id)}" data-strategy="merge" style="font-weight:800;">
                ${getSvgIcon('layers', 12)} دمج ذكي
              </button>
            </div>
          </div>
        `;
      }).join('');

      body.querySelectorAll('.conflict-resolve-btn').forEach(btn => {
        btn.onclick = async () => {
          const cid = btn.dataset.cid;
          const strategy = btn.dataset.strategy;
          const card = btn.closest('.conflict-card');
          const allBtns = card ? card.querySelectorAll('.conflict-resolve-btn') : [btn];
          allBtns.forEach(b => { b.disabled = true; });
          btn.textContent = 'جارٍ التطبيق...';

          try {
            if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.resolveConflict === 'function') {
              await Promise.resolve(SyncEngineV3.resolveConflict(cid, strategy));
            } else if (typeof IDBStore !== 'undefined' && IDBStore && typeof IDBStore.resolveConflict === 'function') {
              await IDBStore.resolveConflict(cid, {
                strategy,
                resolvedAt: new Date().toISOString(),
                resolvedBy: (state.user && state.user.name) || 'user'
              });
            } else {
              throw new Error('محرك حل التعارضات غير متاح حالياً');
            }
            const labelMap = {
              local: 'اعتماد النسخة المحلية',
              server: 'اعتماد نسخة Google Sheets',
              merge: 'تطبيق الدمج الذكي'
            };
            if (typeof showToast === 'function') {
              showToast(`تم حل التعارض بنجاح (${labelMap[strategy] || strategy})`, 'success', 3000);
            }
            if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
            await renderConflicts();
            if (typeof renderMain === 'function' && state.currentSection === 'maintenance') {
              renderMain();
            } else if (state.currentSection === 'settings' && state.settingsTab === 'sync') {
              const mainEl = document.getElementById('main');
              if (mainEl && typeof renderSyncSettings === 'function') renderSyncSettings(mainEl);
            }
          } catch (err) {
            if (typeof showToast === 'function') {
              showToast('تعذر حل التعارض: ' + (err.message || err), 'error', 4000);
            }
            allBtns.forEach(b => { b.disabled = false; });
            await renderConflicts();
          }
        };
      });
    };

    document.body.appendChild(overlay);
    renderConflicts();
  }

  function formatRelativeAr(isoStr) {
    if (!isoStr) return 'لم تتم بعد';
    const t = new Date(isoStr).getTime();
    if (isNaN(t)) return 'غير محدد';
    const diffSec = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (diffSec < 45) return 'الآن';
    if (diffSec < 3600) return `منذ ${Math.floor(diffSec / 60)} دقيقة`;
    if (diffSec < 86400) return `منذ ${Math.floor(diffSec / 3600)} ساعة`;
    return `منذ ${Math.floor(diffSec / 86400)} يوم`;
  }

  /* ---------------- 1. Calm Inline Re-auth Banner ---------------- */
  let _reauthDismissedAt = 0;

  function hideInlineReauthBanner() {
    const el = document.getElementById('inlineReauthBanner');
    if (el) el.remove();
  }

  function showInlineReauthBanner(forceShow = false) {
    if (typeof document === 'undefined' || !document.body) return;
    if (!navigator.onLine || typeof state === 'undefined' || !state || !state.user) return;
    if (!forceShow && _reauthDismissedAt && (Date.now() - _reauthDismissedAt < 120000)) return;
    if (document.getElementById('inlineReauthBanner')) return;

    const userName = state.user.name || 'admin';
    const qLen = (typeof getSyncQueue === 'function') ? getSyncQueue().length : 0;

    const banner = document.createElement('div');
    banner.id = 'inlineReauthBanner';
    banner.className = 'inline-reauth-banner';
    banner.setAttribute('role', 'status');
    banner.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:800;">
        ${getSvgIcon('shieldAlert', 16)}
        <span>انتهت الجلسة السحابية لـ <b>${escapeHtml(userName)}</b> — عملك محفوظ محلياً بأمان${qLen ? ` (${qLen} بانتظار الرفع)` : ''}. أدخل كلمة المرور للمزامنة:</span>
      </div>
      <div class="inline-reauth-form">
        <input type="password" id="inlineReauthPassInp" placeholder="كلمة المرور..." autocomplete="current-password">
        <button type="button" class="btn btn-primary btn-xs" id="inlineReauthSubmitBtn" style="font-weight:800;">توثيق ورفع</button>
        <button type="button" class="btn btn-ghost btn-xs" id="inlineReauthDismissBtn">لاحقاً</button>
      </div>
    `;
    document.body.appendChild(banner);

    const passInp = banner.querySelector('#inlineReauthPassInp');
    const submitBtn = banner.querySelector('#inlineReauthSubmitBtn');
    const dismissBtn = banner.querySelector('#inlineReauthDismissBtn');

    if (dismissBtn) {
      dismissBtn.onclick = () => {
        _reauthDismissedAt = Date.now();
        banner.remove();
      };
    }

    const doVerify = async () => {
      const pass = passInp ? passInp.value : '';
      if (!pass.trim()) {
        if (typeof showToast === 'function') showToast('أدخل كلمة المرور لتأكيد الجلسة', 'warning', 2000);
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = 'جارٍ التوثيق...';
      try {
        const wasRemembered = Boolean(localStorage.getItem('microerp_session'));
        const res = await loginRemote(userName, pass, { rememberMe: wasRemembered });
        if (res && res.sessionToken && !String(res.sessionToken).startsWith('offline_token_')) {
          banner.remove();
          _reauthDismissedAt = 0;
          if (typeof syncOfflineQueue === 'function') await syncOfflineQueue(false);
          if (typeof fetchBootstrapData === 'function') await fetchBootstrapData(false);
          if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
          if (typeof showToast === 'function') showToast('تم توثيق الجلسة ورفع العمليات المعلقة بنجاح', 'success', 3000);
        } else {
          throw new Error('تعذر الاتصال بالسحابة');
        }
      } catch (err) {
        if (typeof showToast === 'function') showToast(err.message || 'كلمة المرور غير صحيحة', 'error', 3500);
        submitBtn.disabled = false;
        submitBtn.textContent = 'توثيق ورفع';
      }
    };

    if (submitBtn) submitBtn.onclick = doVerify;
    if (passInp) passInp.onkeydown = (e) => { if (e.key === 'Enter') doVerify(); };
  }

  /* ---------------- 2. Sync Health Slide-Over Drawer ---------------- */
  function openSyncHealthDrawer() {
    const existing = document.getElementById('odooSyncDrawerOverlay');
    if (existing) { existing.remove(); return; }

    const overlay = document.createElement('div');
    overlay.id = 'odooSyncDrawerOverlay';
    overlay.className = 'odoo-bm-overlay';

    const renderBody = () => {
      const meta = (typeof getSyncMeta === 'function') ? getSyncMeta() : {};
      const caps = (typeof getServerCapabilities === 'function') ? getServerCapabilities() : {};
      let eng = {};
      if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.getStatus === 'function') {
        try { eng = SyncEngineV3.getStatus() || {}; } catch (err) { console.warn('[drawer] getStatus:', err); }
      }
      const q = (typeof getSyncQueue === 'function') ? getSyncQueue() : [];
      const pending = q.filter(i => i.status !== 'failed_terminal');
      const failed = q.filter(i => i.status === 'failed_terminal');
      const tok = (typeof getSessionToken === 'function') ? getSessionToken() : '';
      const isCloudSession = Boolean(tok && !String(tok).startsWith('offline_token_'));
      const isAdmin = Boolean(state.user && (state.user.role === 'admin' || state.user.superuser));
      const protoVer = Number(eng.protocolVersion || meta.syncProtocolVersion || meta.protocolVersion || 1);
      const isV3 = Boolean(protoVer >= 3 || caps.syncV3 || eng.syncV3 || eng.transport === 'gas-v3');
      const isLegacyGas = protoVer < 2 && meta.serverVersion;
      const currentRev = Number(eng.currentRev ?? eng.serverRev ?? eng.lastRev ?? eng.sinceRev ?? meta.serverRev ?? meta.syncRev ?? 0) || 0;
      const lastLatencyMs = eng.lastLatencyMs ?? eng.lastPingMs ?? meta.lastPingMs ?? null;
      const isLeader = eng.isLeader !== undefined ? Boolean(eng.isLeader) : (eng.leader !== undefined ? Boolean(eng.leader) : true);
      const initConflictsCount = typeof eng.conflictsCount === 'number' ? eng.conflictsCount : 0;

      const connTone = !navigator.onLine ? 'amber' : (meta.urlStatus === 'drive_html' || meta.urlStatus === 'invalid_url' ? 'red' : 'green');
      const connLabel = !navigator.onLine ? 'غير متصل بالإنترنت' : (meta.urlStatus === 'drive_html' ? 'خطأ صلاحية Google Script' : (meta.urlStatus === 'connected' ? 'متصل بسحابة Google Sheets' : 'جاهز للفحص'));

      overlay.innerHTML = `
        <div class="odoo-bm-panel" role="dialog" aria-label="مركز حالة التزامن والاتصال" style="max-width:460px;">
          <div class="odoo-bm-head">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="color:var(--primary);display:inline-flex;">${getSvgIcon(navigator.onLine ? 'cloud' : 'cloudOff', 18)}</span>
              <div>
                <h3 style="margin:0;font-size:15px;font-weight:900;">مركز التزامن والربط السحابي (v3)</h3>
                <div style="font-size:11px;color:var(--ink-secondary);">حالة GAS v3 Delta، التخزين IndexedDB، وحل التعارضات</div>
              </div>
            </div>
            <button type="button" class="btn btn-ghost btn-xs" id="closeSyncDrawerBtn" style="font-size:18px;line-height:1;">&times;</button>
          </div>

          <div class="odoo-bm-body" style="gap:12px;">
            <!-- Connection & Live Sync v3 Telemetry Card -->
            <div class="sync-drawer-card">
              <div class="sync-drawer-kv">
                <span style="font-weight:800;color:var(--ink);">حالة الخادم</span>
                <span class="auth-health-badge tone-${connTone}">${connLabel}</span>
              </div>
              <div class="sync-drawer-kv">
                <span style="color:var(--ink-secondary);">محرك المزامنة والإصدار</span>
                <div style="display:flex;align-items:center;gap:5px;">
                  <span class="auth-health-badge tone-${isV3 ? 'blue' : 'neutral'} mono" dir="ltr" style="unicode-bidi:isolate;">${isV3 ? 'GAS v3 Delta' : escapeHtml(meta.serverVersion || 'GAS v2')}</span>
                  <b class="mono" dir="ltr" style="unicode-bidi:isolate;font-size:11.5px;">Rev #${currentRev}</b>
                </div>
              </div>
              <div class="sync-drawer-kv">
                <span style="color:var(--ink-secondary);">حالة التبويب (Multi-Tab)</span>
                <span class="auth-health-badge tone-${isLeader ? 'green' : 'neutral'}">${isLeader ? 'تبويب رئيسي (Leader)' : 'تبويب تابع (Follower)'}</span>
              </div>
              <div class="sync-drawer-kv">
                <span style="color:var(--ink-secondary);">آخر مزامنة ناجحة</span>
                <b class="mono" dir="ltr" style="unicode-bidi:isolate;font-size:11.5px;">${escapeHtml(formatRelativeAr(eng.lastSyncAt || meta.lastSyncAt || meta.lastBootstrapAt))}</b>
              </div>
              <div class="sync-drawer-kv">
                <span style="color:var(--ink-secondary);">زمن الاستجابة (Latency)</span>
                <b class="mono" dir="ltr" style="unicode-bidi:isolate;font-size:11.5px;">${lastLatencyMs ? `${escapeHtml(String(lastLatencyMs))} ms` : '—'}</b>
              </div>
              <div class="sync-drawer-kv" id="drawerIdbHealthRow">
                <span style="color:var(--ink-secondary);">تخزين IndexedDB</span>
                <b class="mono" dir="ltr" style="unicode-bidi:isolate;font-size:11.5px;">جارٍ الفحص...</b>
              </div>
              ${isLegacyGas && isAdmin ? `
                <div style="padding:8px 10px;border-radius:6px;background:var(--amber-bg);color:var(--amber-text);font-size:11.5px;line-height:1.5;font-weight:700;">
                  خادم Google Apps Script يعمل بإصدار قديم (${escapeHtml(meta.serverVersion)}). حدّث السكربت ثم اختر <b>Manage Deployments ← Edit ← New version</b> لتفعيل Sync v3 Delta.
                </div>
              ` : ''}
              ${meta.usersSchemaStatus === 'mixed' && isAdmin ? `
                <div style="padding:8px 10px;border-radius:6px;background:var(--red-bg);color:var(--red-text);font-size:11.5px;line-height:1.5;font-weight:700;">
                  تم رصد كلمات مرور غير مشفّرة في ورقة <b>Users</b>. افتح Google Sheets وشغّل: <b>🔒 ميكروERP — الأمان ← فحص وترحيل جدول Users</b>.
                </div>
              ` : ''}
            </div>

            <!-- Unresolved Conflicts Card -->
            <div class="sync-drawer-card" id="drawerConflictsCard">
              <div class="sync-drawer-kv">
                <span style="font-weight:800;color:var(--ink);">تعارضات المزامنة</span>
                <span class="auth-health-badge tone-${initConflictsCount > 0 ? 'red' : 'green'} mono" id="drawerConflictsBadge" dir="ltr" style="unicode-bidi:isolate;">
                  ${initConflictsCount > 0 ? `${initConflictsCount} تعارض بانتظار الحل` : 'لا توجد تعارضات (0)'}
                </span>
              </div>
              <button type="button" class="btn btn-outline btn-xs" id="drawerOpenConflictsBtn" style="width:100%;font-weight:800;">
                ${getSvgIcon('alertTriangle', 12)} فتح مركز حل التعارضات
              </button>
            </div>

            <!-- Session Status Card -->
            <div class="sync-drawer-card">
              <div class="sync-drawer-kv">
                <span style="font-weight:800;color:var(--ink);">توثيق الجلسة</span>
                <span class="auth-health-badge tone-${isCloudSession ? 'green' : 'amber'}">
                  ${getSvgIcon(isCloudSession ? 'shieldCheck' : 'shieldAlert', 12)}
                  ${isCloudSession ? 'موثقة مع السحابة' : 'جلسة محلية — يلزم التوثيق للرفع'}
                </span>
              </div>
              ${!isCloudSession && navigator.onLine ? `
                <div style="display:flex;gap:6px;margin-top:4px;">
                  <input type="password" id="drawerReauthPass" placeholder="أدخل كلمة مرور ${escapeHtml(state.user ? state.user.name : '')}..." style="padding:7px 10px;font-size:12px;">
                  <button type="button" class="btn btn-primary btn-xs" id="drawerReauthBtn" style="white-space:nowrap;font-weight:800;">توثيق ومزامنة</button>
                </div>
              ` : ''}
            </div>

            <!-- Offline Queue Card -->
            <div class="sync-drawer-card">
              <div class="sync-drawer-kv">
                <span style="font-weight:800;color:var(--ink);">طابور العمليات المحلية</span>
                <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-size:12px;font-weight:800;color:${failed.length ? 'var(--red)' : (pending.length ? 'var(--amber-text)' : 'var(--green-text)')};">
                  ${q.length === 0 ? 'متزامن (0 معلقة)' : `${pending.length} معلقة${failed.length ? ` • ${failed.length} فاشلة` : ''}`}
                </span>
              </div>
              ${q.length > 0 ? `
                <div style="display:flex;flex-direction:column;gap:6px;max-height:210px;overflow-y:auto;">
                  ${q.slice(0, 8).map(item => `
                    <div class="sync-q-row">
                      <div style="min-width:0;flex:1;">
                        <div style="font-weight:800;color:var(--ink);">${escapeHtml(RELATIVE_ACTION_LABELS[item.action] || item.action)}</div>
                        <div style="font-size:10.5px;color:var(--ink-secondary);">
                          ${item.queuedBy ? `بواسطة: ${escapeHtml(item.queuedBy)} • ` : ''}${escapeHtml(formatRelativeAr(item.timestamp))}
                        </div>
                        ${item.lastError ? `<div style="font-size:10.5px;color:var(--red-text);margin-top:2px;">${escapeHtml(String(item.lastError).slice(0, 90))}</div>` : ''}
                      </div>
                      <button type="button" class="btn btn-ghost btn-xs" data-drawer-retry="${escapeHtml(item.id)}" title="إعادة المحاولة">${getSvgIcon('refresh', 12)}</button>
                    </div>
                  `).join('')}
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-xs" id="drawerSyncNowBtn" style="flex:1;">${getSvgIcon('refresh', 12)} مزامنة الكل الآن</button>
                  ${failed.length ? `<button type="button" class="btn btn-ghost btn-xs" id="drawerRetryFailedBtn">إعادة الفاشلة</button>` : ''}
                </div>
              ` : `
                <div style="font-size:11.5px;color:var(--ink-secondary);">لا توجد أي عمليات معلقة؛ كافة البيانات محفوظة على Google Sheets.</div>
              `}
            </div>

            ${isAdmin ? `
            <!-- Quick Device Link (Admin-Only: Setup Code MERP3 or Direct GAS URL) -->
            <div class="sync-drawer-card">
              <div class="sync-drawer-kv">
                <span style="font-weight:800;color:var(--ink);">ربط جهاز / رابط Google Sheets</span>
                <button type="button" class="btn btn-ghost btn-xs" id="drawerCopySetupCodeBtn" style="font-weight:800;color:var(--primary);">
                  ${getSvgIcon('copy', 12)} نسخ كود MERP3
                </button>
              </div>
              <div style="display:flex;gap:6px;">
                <input type="text" id="drawerPasteSetupCodeInp" dir="ltr" class="mono" placeholder="الصق MERP3:... أو رابط GAS /exec" style="flex:1;padding:6px 9px;font-size:11.5px;">
                <button type="button" class="btn btn-outline btn-xs" id="drawerApplySetupCodeBtn" style="white-space:nowrap;font-weight:800;">فحص وتطبيق</button>
              </div>
              <button type="button" class="btn btn-ghost btn-xs" id="drawerUpgradeSchemaV3Btn" style="width:100%;border:1px dashed var(--line-strong);color:var(--primary);font-weight:800;">
                ${getSvgIcon('sliders', 12)} ترقية وتهيئة جداول Google Sheets إلى v3
              </button>
            </div>
            ` : ''}
          </div>

          <div style="padding:12px 16px;border-top:1px solid var(--line);background:var(--paper3);display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-xs" id="drawerProbeBtn">${getSvgIcon('wifi', 12)} فحص الاتصال</button>
            <button type="button" class="btn btn-primary btn-xs" id="drawerPullCloudBtn">${getSvgIcon('download', 12)} مزامنة Delta</button>
            ${isAdmin ? `<button type="button" class="btn btn-ghost btn-xs" id="drawerOpenSyncSettingsBtn" style="margin-right:auto;">إعدادات المزامنة</button>` : ''}
          </div>
        </div>
      `;

      const close = () => overlay.remove();
      overlay.querySelector('#closeSyncDrawerBtn').onclick = close;
      overlay.onclick = (e) => { if (e.target === overlay) close(); };

      // Async hydrate IndexedDB health & unresolved conflicts count inside drawer
      (async () => {
        const idbRow = overlay.querySelector('#drawerIdbHealthRow');
        if (idbRow && typeof IDBStore !== 'undefined' && IDBStore && typeof IDBStore.getStorageHealth === 'function') {
          try {
            const h = await IDBStore.getStorageHealth();
            if (document.contains(idbRow)) {
              const bEl = idbRow.querySelector('b');
              if (bEl) {
                bEl.textContent = `${formatBytesDrawer(h.usageBytes)} / ${formatBytesDrawer(h.quotaBytes)} (${Number(h.percentUsed || 0).toFixed(1)}%)`;
              }
            }
          } catch (hErr) {
            console.warn('[drawer] getStorageHealth:', hErr);
          }
        } else if (idbRow) {
          const bEl = idbRow.querySelector('b');
          if (bEl) bEl.textContent = 'كاش محلي توافقي';
        }

        const unresolved = await fetchUnresolvedConflicts();
        const badge = overlay.querySelector('#drawerConflictsBadge');
        if (badge && document.contains(badge)) {
          badge.className = `auth-health-badge tone-${unresolved.length > 0 ? 'red' : 'green'} mono`;
          badge.textContent = unresolved.length > 0 ? `${unresolved.length} تعارض بانتظار الحل` : 'لا توجد تعارضات (0)';
        }
      })();

      const openConflictsBtn = overlay.querySelector('#drawerOpenConflictsBtn');
      if (openConflictsBtn) {
        openConflictsBtn.onclick = () => {
          close();
          openConflictResolutionModal();
        };
      }

      const copyCodeBtn = overlay.querySelector('#drawerCopySetupCodeBtn');
      if (copyCodeBtn && isAdmin) {
        copyCodeBtn.onclick = async () => {
          if (!state.user || (state.user.role !== 'admin' && !state.user.superuser)) {
            if (typeof showToast === 'function') showToast('هذا الإجراء مقتصر على المدير العام فقط', 'error');
            return;
          }
          const code = buildSetupCodeDrawer(typeof getApiUrl === 'function' ? getApiUrl() : '', (state.settings && state.settings.shopName) || 'MicroTech ERP');
          try {
            await navigator.clipboard.writeText(code);
            if (typeof showToast === 'function') showToast('تم نسخ كود الربط السريع (MERP3) بنجاح', 'success', 3000);
          } catch (cpErr) {
            console.warn('[drawer] clipboard:', cpErr);
            if (typeof showToast === 'function') showToast('تعذر النسخ التلقائي — افتح إعدادات المزامنة للنسخ اليدوي', 'info');
          }
        };
      }

      const applyCodeBtn = overlay.querySelector('#drawerApplySetupCodeBtn');
      const pasteCodeInp = overlay.querySelector('#drawerPasteSetupCodeInp');
      if (applyCodeBtn && pasteCodeInp && isAdmin) {
        applyCodeBtn.onclick = async () => {
          if (!state.user || (state.user.role !== 'admin' && !state.user.superuser)) {
            if (typeof showToast === 'function') showToast('تعديل رابط الخادم السحابي مقتصر على المدير العام فقط', 'error');
            return;
          }
          const rawVal = pasteCodeInp.value.trim();
          let targetUrl = '';
          let shopNameFromCode = '';
          if (rawVal.startsWith('MERP3:')) {
            const parsed = parseSetupCodeDrawer(rawVal);
            if (!parsed || !parsed.ok || !isValidGasUrlDrawer(parsed.url)) {
              if (typeof showToast === 'function') showToast((parsed && parsed.error) || 'كود الربط غير صالح', 'error');
              return;
            }
            targetUrl = parsed.url;
            shopNameFromCode = parsed.shopName || '';
          } else if (isValidGasUrlDrawer(rawVal)) {
            targetUrl = rawVal;
          } else {
            if (typeof showToast === 'function') showToast('أدخل كود MERP3:... أو رابط Google Apps Script صالح ينتهي بـ /exec', 'error');
            return;
          }

          applyCodeBtn.disabled = true;
          applyCodeBtn.textContent = 'جارٍ الفحص...';
          try {
            const res = await probeServerConnection(targetUrl, { checkSchema: true });
            if (!res || !res.ok) throw new Error((res && res.error) || 'فشل التحقق من الرابط عبر Handshake');
            if (typeof setApiUrl === 'function') {
              setApiUrl(targetUrl, { verified: true });
            } else {
              localStorage.setItem('microerp_api_url', targetUrl);
              localStorage.setItem('microerp_api_url_verified', JSON.stringify({ url: targetUrl, verifiedAt: new Date().toISOString() }));
            }
            if (typeof refreshApiUrl === 'function') refreshApiUrl();
            if (shopNameFromCode && state.settings && !state.settings.shopName) {
              state.settings.shopName = shopNameFromCode;
            }
            if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
            if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.syncNow === 'function') {
              SyncEngineV3.syncNow({ force: true }).catch(err => console.warn('[drawer] post-link sync:', err));
            }
            if (typeof showToast === 'function') showToast('تم التحقق من الرابط وتطبيقه فوراً بنجاح!', 'success', 3500);
            renderBody();
          } catch (err) {
            if (typeof showToast === 'function') showToast(err.message || 'تعذر التحقق من الرابط', 'error');
            applyCodeBtn.disabled = false;
            applyCodeBtn.textContent = 'فحص وتطبيق';
          }
        };
      }

      const drawerUpgradeBtn = overlay.querySelector('#drawerUpgradeSchemaV3Btn');
      if (drawerUpgradeBtn) {
        drawerUpgradeBtn.onclick = async () => {
          if (!navigator.onLine) {
            if (typeof showToast === 'function') showToast('ترقية الجداول تتطلب اتصالاً بالإنترنت', 'warning');
            return;
          }
          drawerUpgradeBtn.disabled = true;
          drawerUpgradeBtn.textContent = 'جارٍ ترقية جداول Google Sheets...';
          try {
            let res = null;
            if (typeof SyncTransportRegistry !== 'undefined' && SyncTransportRegistry && typeof SyncTransportRegistry.getSyncTransport === 'function') {
              const t = SyncTransportRegistry.getSyncTransport('gas-v3', { url: getApiUrl(), sessionToken: getSessionToken() });
              if (t && typeof t.setupOrUpgradeSchema === 'function') res = await t.setupOrUpgradeSchema();
            }
            if (!res && typeof apiPostDirect === 'function') {
              res = await apiPostDirect('setupOrUpgradeSchemaV3', {}, 30000);
            }
            if (!res || res.ok === false) {
              throw new Error((res && res.error) || 'تعذر ترقية جداول Google Sheets');
            }
            const createdCount = Array.isArray(res.createdSheets) ? res.createdSheets.length : 0;
            if (typeof showToast === 'function') {
              showToast(`تمت ترقية جداول v3 بنجاح (${createdCount} أوراق جديدة${res.serverRev !== undefined ? ' • Rev #' + res.serverRev : ''})`, 'success', 4500);
            }
            await probeServerConnection(null, { checkSchema: true });
            renderBody();
          } catch (err) {
            if (typeof showToast === 'function') showToast(err.message || 'فشلت ترقية الجداول', 'error', 4500);
            drawerUpgradeBtn.disabled = false;
            drawerUpgradeBtn.innerHTML = `${getSvgIcon('sliders', 12)} ترقية وتهيئة جداول Google Sheets إلى v3`;
          }
        };
      }

      const probeBtn = overlay.querySelector('#drawerProbeBtn');
      if (probeBtn) {
        probeBtn.onclick = async () => {
          probeBtn.disabled = true;
          probeBtn.textContent = 'جارٍ الفحص...';
          const res = await probeServerConnection(null, { checkSchema: true });
          if (typeof showToast === 'function') {
            showToast(res.ok ? `الاتصال ممتاز (${res.latencyMs}ms • v${res.meta.serverVersion})` : (res.error || 'تعذر الاتصال'), res.ok ? 'success' : 'error', 3500);
          }
          renderBody();
        };
      }

      const pullBtn = overlay.querySelector('#drawerPullCloudBtn');
      if (pullBtn) {
        pullBtn.onclick = async () => {
          close();
          if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.syncNow === 'function') {
            await SyncEngineV3.syncNow({ force: true });
          } else if (typeof syncOfflineQueue === 'function') {
            await syncOfflineQueue(true);
          }
        };
      }

      const syncNowBtn = overlay.querySelector('#drawerSyncNowBtn');
      if (syncNowBtn) {
        syncNowBtn.onclick = async () => {
          syncNowBtn.disabled = true;
          if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.syncNow === 'function') {
            await SyncEngineV3.syncNow({ force: true });
          } else {
            await syncOfflineQueue(true);
          }
          renderBody();
        };
      }

      const retryFailedBtn = overlay.querySelector('#drawerRetryFailedBtn');
      if (retryFailedBtn) {
        retryFailedBtn.onclick = () => {
          if (typeof retryAllFailedQueueItems === 'function') retryAllFailedQueueItems();
          renderBody();
        };
      }

      overlay.querySelectorAll('[data-drawer-retry]').forEach(btn => {
        btn.onclick = () => {
          if (typeof retrySingleQueueItem === 'function') retrySingleQueueItem(btn.dataset.drawerRetry);
          renderBody();
        };
      });

      const reauthBtn = overlay.querySelector('#drawerReauthBtn');
      const reauthInp = overlay.querySelector('#drawerReauthPass');
      if (reauthBtn && reauthInp) {
        const runDrawerAuth = async () => {
          const pass = reauthInp.value;
          if (!pass.trim()) return;
          reauthBtn.disabled = true;
          reauthBtn.textContent = 'جارٍ التحقق...';
          try {
            const wasRem = Boolean(localStorage.getItem('microerp_session'));
            await loginRemote(state.user.name, pass, { rememberMe: wasRem });
            hideInlineReauthBanner();
            await syncOfflineQueue(false);
            await fetchBootstrapData(false);
            if (typeof showToast === 'function') showToast('تم توثيق الجلسة ومزامنة البيانات بنجاح', 'success', 3000);
            renderBody();
          } catch (err) {
            if (typeof showToast === 'function') showToast(err.message || 'كلمة المرور غير صحيحة', 'error');
            reauthBtn.disabled = false;
            reauthBtn.textContent = 'توثيق ومزامنة';
          }
        };
        reauthBtn.onclick = runDrawerAuth;
        reauthInp.onkeydown = (e) => { if (e.key === 'Enter') runDrawerAuth(); };
      }

      const openSetBtn = overlay.querySelector('#drawerOpenSyncSettingsBtn');
      if (openSetBtn) {
        openSetBtn.onclick = () => {
          close();
          state.currentSection = 'settings';
          state.settingsTab = 'sync';
          if (typeof render === 'function') render();
        };
      }
    };

    renderBody();
    document.body.appendChild(overlay);
  }

  /* ---------------- 3. Self-Service Account Popover ---------------- */
  function openUserAccountPopover() {
    const existing = document.getElementById('odooUserPopover');
    if (existing) { existing.remove(); return; }
    if (!state.user) return;

    const health = (typeof getUserAuthHealth === 'function')
      ? getUserAuthHealth({
          PasswordState: state.user.passwordState || 'strong_pbkdf2',
          MustChangePassword: state.user.mustChangePassword
        })
      : { label: 'جلسة نشطة', tone: 'green', icon: 'shieldCheck' };

    const pop = document.createElement('div');
    pop.id = 'odooUserPopover';
    pop.className = 'odoo-user-popover';
    pop.innerHTML = `
      <div class="odoo-user-pop-head">
        <div style="font-weight:900;font-size:13.5px;color:var(--ink);">${escapeHtml(state.user.name || '')}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:4px;">
          <span style="font-size:11px;color:var(--ink-secondary);">${state.user.role === 'admin' ? 'مدير عام' : escapeHtml(state.user.role || 'موظف')}</span>
          <span class="auth-health-badge tone-${health.tone}">${getSvgIcon(health.icon, 11)} ${escapeHtml(health.label)}</span>
        </div>
      </div>
      <button type="button" class="odoo-user-pop-item" id="uPopChangePass">${getSvgIcon('key', 14)} تغيير كلمة المرور</button>
      <button type="button" class="odoo-user-pop-item" id="uPopSetPin">${getSvgIcon('grid', 14)} إعداد رمز PIN للتبديل السريع</button>
      <button type="button" class="odoo-user-pop-item" id="uPopLock">${getSvgIcon('lock', 14)} قفل الشاشة / تبديل موظف <span class="mono" style="margin-right:auto;font-size:10px;opacity:0.7;">Alt+L</span></button>
      ${state.user.role === 'admin' ? `<button type="button" class="odoo-user-pop-item" id="uPopRecovery">${getSvgIcon('shield', 14)} أكواد طوارئ المدير</button>` : ''}
      ${canUserAccessSection('settings') ? `<button type="button" class="odoo-user-pop-item" id="uPopSettings">${getSvgIcon('settings', 14)} إعدادات النظام</button>` : ''}
      <div style="height:1px;background:var(--line);margin:5px 0;"></div>
      <button type="button" class="odoo-user-pop-item danger" id="uPopLogout">${getSvgIcon('logout', 14)} تسجيل خروج كامل</button>
    `;
    document.body.appendChild(pop);

    const close = () => {
      pop.remove();
      document.removeEventListener('click', onDocClick);
    };
    const onDocClick = (e) => {
      if (!e.target.closest('#odooUserPopover') && !e.target.closest('#unifiedUserBtn')) close();
    };
    setTimeout(() => document.addEventListener('click', onDocClick), 10);

    pop.querySelector('#uPopChangePass').onclick = () => { close(); openChangeMyPasswordModal(); };
    pop.querySelector('#uPopSetPin').onclick = () => { close(); openSetMyPinModal(); };
    pop.querySelector('#uPopLock').onclick = () => { close(); if (typeof lockWorkspace === 'function') lockWorkspace(); };
    const recBtn = pop.querySelector('#uPopRecovery');
    if (recBtn) recBtn.onclick = () => { close(); openGenerateRecoveryCodesModal(); };
    const setBtn = pop.querySelector('#uPopSettings');
    if (setBtn) setBtn.onclick = () => { close(); state.currentSection = 'settings'; if (typeof render === 'function') render(); };
    pop.querySelector('#uPopLogout').onclick = () => {
      close();
      const qLen = (typeof getSyncQueue === 'function') ? getSyncQueue().length : 0;
      if (qLen > 0 && !confirm(`توجد ${qLen} عمليات محلية لم تُرفع للسحابة بعد. هل تريد تسجيل الخروج الكامل رغم ذلك؟ (استخدم "قفل الشاشة" لتبديل الموظف دون مسح الكاش)`)) {
        return;
      }
      if (typeof logout === 'function') logout();
    };
  }

  /* ---------------- 4. Change Own Password Modal ---------------- */
  function openChangeMyPasswordModal() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-content" style="max-width:440px;direction:rtl;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
          <h3 style="margin:0;font-size:15.5px;font-weight:900;display:flex;align-items:center;gap:8px;">${getSvgIcon('key', 16)} تغيير كلمة المرور</h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closeChgPw">&times;</button>
        </div>
        ${!navigator.onLine ? `<div style="padding:9px 11px;border-radius:7px;background:var(--amber-bg);color:var(--amber-text);font-size:12px;font-weight:700;margin-bottom:12px;">تغيير كلمة المرور يتطلب اتصالاً مباشراً بسحابة Google Sheets.</div>` : ''}
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div class="field" style="margin:0;">
            <label>كلمة المرور الحالية *</label>
            <input type="password" id="chgCurPass" autocomplete="current-password" placeholder="أدخل كلمتك الحالية">
          </div>
          <div class="field" style="margin:0;">
            <label>كلمة المرور الجديدة (8 أحرف فأكثر) *</label>
            <input type="password" id="chgNewPass" autocomplete="new-password" placeholder="أدخل كلمة مرور قوية">
            <div id="chgStrengthBox"></div>
          </div>
          <div class="field" style="margin:0;">
            <label>تأكيد كلمة المرور الجديدة *</label>
            <input type="password" id="chgConfPass" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور">
          </div>
          <div id="chgPwErr" class="login-err-banner" style="margin:0;"></div>
        </div>
        <div class="actions-row" style="margin-top:16px;">
          <button type="button" class="btn btn-ghost" id="cancelChgPw">إلغاء</button>
          <button type="button" class="btn btn-primary" id="saveChgPw" ${!navigator.onLine ? 'disabled' : ''}>حفظ وتحديث الجلسة</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector('#closeChgPw').onclick = close;
    overlay.querySelector('#cancelChgPw').onclick = close;

    const newInp = overlay.querySelector('#chgNewPass');
    const strBox = overlay.querySelector('#chgStrengthBox');
    const updateStr = () => {
      if (typeof evaluatePasswordStrength !== 'function') return;
      const st = evaluatePasswordStrength(newInp.value, state.user && state.user.name);
      strBox.innerHTML = newInp.value ? `
        <div class="pw-strength-wrap">
          <div class="pw-strength-bars">${[1,2,3,4].map(n => `<div class="pw-strength-seg ${n <= st.score ? 'tone-' + st.tone : ''}"></div>`).join('')}</div>
          <div style="font-size:11px;font-weight:700;color:var(--ink-secondary);">القوة: <b>${escapeHtml(st.label)}</b>${st.hints.length ? ' — ' + escapeHtml(st.hints[0]) : ''}</div>
        </div>
      ` : '';
    };
    if (newInp) newInp.oninput = updateStr;

    overlay.querySelector('#saveChgPw').onclick = async () => {
      const btn = overlay.querySelector('#saveChgPw');
      const err = overlay.querySelector('#chgPwErr');
      const cur = overlay.querySelector('#chgCurPass').value;
      const nw = newInp.value;
      const cf = overlay.querySelector('#chgConfPass').value;
      err.classList.remove('visible');
      if (!cur.trim() || nw.trim().length < 6) {
        err.textContent = 'أدخل كلمة المرور الحالية وكلمة مرور جديدة لا تقل عن 6 أحرف';
        err.classList.add('visible');
        return;
      }
      if (nw !== cf) {
        err.textContent = 'كلمتا المرور الجديدتان غير متطابقتين';
        err.classList.add('visible');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'جارٍ التحديث...';
      try {
        await changeOwnPasswordRemote(cur, nw);
        close();
        showToast('تم تغيير كلمة المرور وتشفيرها بنجاح (v2)', 'success', 3500);
      } catch (e) {
        err.textContent = e.message || 'تعذر تغيير كلمة المرور';
        err.classList.add('visible');
        btn.disabled = false;
        btn.textContent = 'حفظ وتحديث الجلسة';
      }
    };
  }

  /* ---------------- 5. Self-Service Quick PIN Modal ---------------- */
  function openSetMyPinModal() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-content" style="max-width:410px;direction:rtl;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15.5px;font-weight:900;display:flex;align-items:center;gap:8px;">${getSvgIcon('grid', 16)} رمز PIN السريع (قفل الشاشة)</h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closePinM">&times;</button>
        </div>
        <div style="font-size:12px;color:var(--ink-secondary);line-height:1.55;margin-bottom:12px;">
          يسمح لك رمز PIN المكون من 4 إلى 6 أرقام بفتح شاشة القفل (<b>Alt+L</b>) وتبديل الموظفين على جهاز الكاشير خلال ثانيتين دون فقدان الكاش أو طابور المزامنة.
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div class="field" style="margin:0;">
            <label>رمز PIN الجديد (4–6 أرقام)</label>
            <input type="password" inputmode="numeric" maxlength="6" id="myPinInp" placeholder="مثال: 4829" class="mono">
          </div>
          <div id="myPinErr" class="login-err-banner" style="margin:0;"></div>
        </div>
        <div class="actions-row" style="margin-top:16px;">
          <button type="button" class="btn btn-ghost btn-sm" id="disablePinBtn" style="color:var(--red-text);margin-left:auto;">إلغاء PIN</button>
          <button type="button" class="btn btn-ghost btn-sm" id="cancelPinM">إغلاق</button>
          <button type="button" class="btn btn-primary btn-sm" id="savePinM">حفظ الرمز</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector('#closePinM').onclick = close;
    overlay.querySelector('#cancelPinM').onclick = close;

    overlay.querySelector('#disablePinBtn').onclick = async () => {
      try {
        if (navigator.onLine && typeof setOwnPinRemote === 'function') await setOwnPinRemote('');
        else if (typeof setLocalUserPin === 'function') await setLocalUserPin(state.user.name, '');
        close();
        showToast('تم إلغاء رمز PIN السريع', 'info');
      } catch (e) { showToast(e.message || 'تعذر الإلغاء', 'error'); }
    };

    overlay.querySelector('#savePinM').onclick = async () => {
      const val = overlay.querySelector('#myPinInp').value.trim();
      const err = overlay.querySelector('#myPinErr');
      err.classList.remove('visible');
      if (!/^\d{4,6}$/.test(val)) {
        err.textContent = 'يجب إدخال 4 إلى 6 أرقام فقط (0-9)';
        err.classList.add('visible');
        return;
      }
      try {
        if (navigator.onLine && typeof setOwnPinRemote === 'function') await setOwnPinRemote(val);
        else if (typeof setLocalUserPin === 'function') await setLocalUserPin(state.user.name, val);
        close();
        showToast('تم تفعيل رمز PIN السريع بنجاح (استخدم Alt+L للقفل)', 'success', 3000);
      } catch (e) {
        err.textContent = e.message || 'تعذر حفظ الرمز';
        err.classList.add('visible');
      }
    };
  }

  /* ---------------- 6. Break-Glass Admin Recovery Codes Modals ---------------- */
  function openGenerateRecoveryCodesModal() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-content" style="max-width:480px;direction:rtl;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15.5px;font-weight:900;display:flex;align-items:center;gap:8px;">${getSvgIcon('shield', 16)} أكواد طوارئ حساب المدير</h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closeRecGen">&times;</button>
        </div>
        <div style="font-size:12.5px;color:var(--ink-secondary);line-height:1.6;margin-bottom:12px;">
          تولّد هذه الأداة <b>5 أكواد طوارئ أحادية الاستخدام</b> تُحفظ مشفّرة في خادم Google فقط. لو نسيت كلمة مرور المدير يوماً، يمكنك استعادة الدخول من شاشة الدخول مباشرة دون تعديل Google Sheets يدوياً.
        </div>
        <div id="recCodesResultBox"></div>
        <div class="actions-row" style="margin-top:14px;">
          <button type="button" class="btn btn-ghost" id="cancelRecGen">إغلاق</button>
          <button type="button" class="btn btn-primary" id="runRecGenBtn">${getSvgIcon('key', 14)} توليد 5 أكواد جديدة</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector('#closeRecGen').onclick = close;
    overlay.querySelector('#cancelRecGen').onclick = close;

    overlay.querySelector('#runRecGenBtn').onclick = async () => {
      const btn = overlay.querySelector('#runRecGenBtn');
      const box = overlay.querySelector('#recCodesResultBox');
      btn.disabled = true;
      btn.textContent = 'جارٍ التوليد...';
      try {
        const res = await generateRecoveryCodesRemote();
        const codes = (res && res.codes) || [];
        box.innerHTML = `
          <div style="padding:12px;border-radius:8px;background:var(--paper3);border:1px solid var(--line-strong);">
            <div style="font-size:11.5px;font-weight:800;color:var(--amber-text);margin-bottom:8px;">انسخ هذه الأكواد واحفظها في مكان آمن الآن — لن تُعرض مجدداً:</div>
            <div class="mono" style="display:grid;grid-template-columns:1fr;gap:5px;direction:ltr;text-align:center;font-size:14px;font-weight:800;">
              ${codes.map(c => `<div style="padding:6px;background:var(--paper2);border:1px solid var(--line);border-radius:6px;">${escapeHtml(c)}</div>`).join('')}
            </div>
            <button type="button" class="btn btn-outline btn-xs" id="copyAllRecCodesBtn" style="width:100%;margin-top:10px;">${getSvgIcon('copy', 12)} نسخ جميع الأكواد</button>
          </div>
        `;
        const cpBtn = box.querySelector('#copyAllRecCodesBtn');
        if (cpBtn) {
          cpBtn.onclick = async () => {
            try {
              await navigator.clipboard.writeText(codes.join('\n'));
              showToast('تم نسخ أكواد الطوارئ بنجاح', 'success');
            } catch (err) { showToast('انسخ الأكواد يدوياً من الصندوق', 'info'); }
          };
        }
        btn.textContent = 'تم التوليد';
      } catch (err) {
        box.innerHTML = `<div class="login-err-banner visible" style="margin:0;">${escapeHtml(err.message || 'تأكد من تحديث Google Apps Script إلى الإصدار v2.0.0')}</div>`;
        btn.disabled = false;
        btn.textContent = 'توليد 5 أكواد جديدة';
      }
    };
  }

  function openEmergencyRecoveryModal() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-content" style="max-width:460px;direction:rtl;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15.5px;font-weight:900;display:flex;align-items:center;gap:8px;">${getSvgIcon('shield', 16)} استعادة كلمة مرور المدير</h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closeEmRec">&times;</button>
        </div>
        <div style="font-size:12px;color:var(--ink-secondary);line-height:1.6;margin-bottom:12px;padding:10px 12px;border-radius:8px;background:var(--paper3);border:1px solid var(--line);">
          <b>للموظفين:</b> تواصل مع مدير النظام لإصدار كلمة مرور مؤقتة من شاشة المستخدمين.<br>
          <b>لمالك النظام (Admin):</b> استخدم أحد أكواد الطوارئ أدناه، أو افتح ملف Google Sheets واختر من القائمة العلوية: <b>🔒 ميكروERP — الأمان ← إعادة تعيين كلمة مرور</b> (لا تكتب كلمة المرور يدوياً داخل الخلية أبداً).
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div class="field" style="margin:0;">
            <label>اسم حساب المدير</label>
            <input type="text" id="emRecUser" value="admin">
          </div>
          <div class="field" style="margin:0;">
            <label>كود الطوارئ (XXXX-XXXX-XXXX)</label>
            <input type="text" id="emRecCode" placeholder="ABCD-EFGH-2345" class="mono" style="direction:ltr;text-align:center;">
          </div>
          <div class="field" style="margin:0;">
            <label>كلمة المرور الجديدة (8 أحرف فأكثر)</label>
            <input type="password" id="emRecNewPass" placeholder="أدخل كلمة مرور جديدة قوية">
          </div>
          <div id="emRecErr" class="login-err-banner" style="margin:0;"></div>
        </div>
        <div class="actions-row" style="margin-top:16px;">
          <button type="button" class="btn btn-ghost" id="cancelEmRec">إغلاق</button>
          <button type="button" class="btn btn-primary" id="submitEmRec">تعيين كلمة المرور الجديدة</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector('#closeEmRec').onclick = close;
    overlay.querySelector('#cancelEmRec').onclick = close;

    overlay.querySelector('#submitEmRec').onclick = async () => {
      const btn = overlay.querySelector('#submitEmRec');
      const err = overlay.querySelector('#emRecErr');
      const u = overlay.querySelector('#emRecUser').value.trim();
      const c = overlay.querySelector('#emRecCode').value.trim();
      const p = overlay.querySelector('#emRecNewPass').value;
      err.classList.remove('visible');
      if (!u || !c || p.trim().length < 8) {
        err.textContent = 'يرجى إدخال اسم المدير وكود الطوارئ وكلمة مرور جديدة (8 أحرف على الأقل)';
        err.classList.add('visible');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'جارٍ التحقق...';
      try {
        await adminRecoveryResetRemote(u, c, p);
        close();
        showToast('تمت استعادة وتشفير كلمة مرور المدير بنجاح — يمكنك الدخول الآن', 'success', 4500);
      } catch (e) {
        err.textContent = e.message || 'تعذر التحقق من كود الطوارئ';
        err.classList.add('visible');
        btn.disabled = false;
        btn.textContent = 'تعيين كلمة المرور الجديدة';
      }
    };
  }

  window.showInlineReauthBanner = showInlineReauthBanner;
  window.hideInlineReauthBanner = hideInlineReauthBanner;
  window.openSyncHealthDrawer = openSyncHealthDrawer;
  window.openConflictResolutionModal = openConflictResolutionModal;
  window.openUserAccountPopover = openUserAccountPopover;
  window.openChangeMyPasswordModal = openChangeMyPasswordModal;
  window.openSetMyPinModal = openSetMyPinModal;
  window.openGenerateRecoveryCodesModal = openGenerateRecoveryCodesModal;
  window.openEmergencyRecoveryModal = openEmergencyRecoveryModal;
})();
