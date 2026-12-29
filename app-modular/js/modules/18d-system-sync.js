function _formatStorageBytesAr(bytes) {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 KB';
  if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(2) + ' MB';
  return Math.max(1, Math.round(n / 1024)) + ' KB';
}

function _isValidGasUrlV3(url) {
  const clean = String(url || '').trim();
  if (!clean) return false;
  if (typeof isValidGasWebAppUrlStrict === 'function') return isValidGasWebAppUrlStrict(clean);
  if (typeof isValidGasWebAppUrl === 'function') return isValidGasWebAppUrl(clean);
  return /^https:\/\/script\.google\.com\/macros\/(?:u\/\d+\/)?s\/[A-Za-z0-9_-]{20,}\/exec$/.test(clean);
}

function _buildSetupCodeSafe(url, shopName) {
  if (typeof buildDeviceSetupCode === 'function') {
    try {
      return buildDeviceSetupCode(url, { shopName: shopName || '' });
    } catch (err) {
      console.warn('[sync-v3] buildDeviceSetupCode fallback:', err);
    }
  }
  const payload = JSON.stringify({ v: 3, u: String(url || '').trim(), s: String(shopName || '').trim() });
  const bytes = new TextEncoder().encode(payload);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return 'MERP3:' + b64;
}

function _parseSetupCodeSafe(rawCode) {
  const clean = String(rawCode || '').trim();
  if (typeof parseDeviceSetupCode === 'function') {
    try {
      return parseDeviceSetupCode(clean);
    } catch (err) {
      console.warn('[sync-v3] parseDeviceSetupCode fallback:', err);
    }
  }
  if (!clean.startsWith('MERP3:')) {
    return { ok: false, error: 'صيغة كود الربط غير صالحة — يجب أن يبدأ بـ MERP3:' };
  }
  try {
    let b64 = clean.slice(6).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = JSON.parse(new TextDecoder().decode(bytes));
    if (!json || Number(json.v) !== 3 || !_isValidGasUrlV3(json.u)) {
      return { ok: false, error: 'كود الربط لا يحتوي على رابط Google Apps Script صالح' };
    }
    return { ok: true, url: String(json.u).trim(), shopName: String(json.s || '').trim() };
  } catch (err) {
    return { ok: false, error: 'تعذر قراءة كود الربط — تأكد من نسخه بالكامل' };
  }
}

function _readSyncV3Telemetry(queue) {
  const syncMeta = (typeof getSyncMeta === 'function') ? getSyncMeta() : {};
  const caps = (typeof getServerCapabilities === 'function') ? getServerCapabilities() : {};
  let eng = {};
  if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.getStatus === 'function') {
    try { eng = SyncEngineV3.getStatus() || {}; } catch (err) { console.warn('[sync-v3] getStatus error:', err); }
  }
  const q = Array.isArray(queue) ? queue : [];
  const terminalCount = typeof eng.failedCount === 'number' ? eng.failedCount : q.filter(i => i.status === 'failed_terminal').length;
  const pendingCount = typeof eng.pendingCount === 'number' ? eng.pendingCount : q.filter(i => i.status !== 'failed_terminal').length;
  const protoVer = Number(eng.protocolVersion || syncMeta.syncProtocolVersion || syncMeta.protocolVersion || 1);
  const isV3 = Boolean(protoVer >= 3 || caps.syncV3 || eng.syncV3 || eng.transport === 'gas-v3');
  const currentRev = Number(eng.currentRev ?? eng.serverRev ?? eng.lastRev ?? eng.sinceRev ?? syncMeta.serverRev ?? syncMeta.syncRev ?? 0) || 0;
  const lastLatencyMs = eng.lastLatencyMs ?? eng.lastPingMs ?? syncMeta.lastPingMs ?? null;
  const isLeader = eng.isLeader !== undefined ? Boolean(eng.isLeader) : (eng.leader !== undefined ? Boolean(eng.leader) : true);
  const conflictsCount = typeof eng.conflictsCount === 'number' ? eng.conflictsCount : 0;

  return {
    syncMeta,
    caps,
    isV3,
    protocolVersion: protoVer,
    serverVersion: String(eng.serverVersion || syncMeta.syncApiVersion || syncMeta.serverVersion || ''),
    currentRev,
    lastLatencyMs,
    isLeader,
    isSyncing: Boolean(eng.isSyncing),
    pendingCount,
    terminalCount,
    totalQueue: Math.max(q.length, pendingCount + terminalCount),
    conflictsCount
  };
}

async function _invokeSchemaUpgradeV3() {
  if (typeof SyncTransportRegistry !== 'undefined' && SyncTransportRegistry && typeof SyncTransportRegistry.getSyncTransport === 'function') {
    try {
      const transport = SyncTransportRegistry.getSyncTransport('gas-v3', { url: getApiUrl(), sessionToken: typeof getSessionToken === 'function' ? getSessionToken() : '' });
      if (transport && typeof transport.setupOrUpgradeSchema === 'function') {
        return await transport.setupOrUpgradeSchema();
      }
    } catch (tErr) {
      console.warn('[sync-v3] transport setupOrUpgradeSchema fallback to direct API:', tErr);
    }
  }
  if (typeof GasV3Transport !== 'undefined' && GasV3Transport && typeof GasV3Transport.setupOrUpgradeSchema === 'function') {
    return await GasV3Transport.setupOrUpgradeSchema({ url: getApiUrl(), sessionToken: typeof getSessionToken === 'function' ? getSessionToken() : '' });
  }
  if (typeof apiPostDirect === 'function') {
    return await apiPostDirect('setupOrUpgradeSchemaV3', {}, 30000);
  }
  throw new Error('نقطة ترقية الجداول غير متاحة في هذا الوضع');
}

function renderSyncSettings(main){
  const queue = getSyncQueue();
  const isOnline = navigator.onLine;
  const telemetry = _readSyncV3Telemetry(queue);
  const { syncMeta, isV3, serverVersion, currentRev, lastLatencyMs, isLeader, pendingCount, terminalCount, conflictsCount } = telemetry;
  const isAdmin = Boolean(state.user && (state.user.role === 'admin' || state.user.superuser));
  const storageStats = typeof getLocalStorageUsage === 'function' ? getLocalStorageUsage() : { percentUsed: 0, usedMB: '0.00', usedKB: '0', keyCount: 0, breakdown: {} };
  const activeApiUrl = getApiUrl();
  const shopNameForCode = (state.settings && state.settings.shopName) || 'MicroTech ERP';
  const currentSetupCode = _buildSetupCodeSafe(activeApiUrl, shopNameForCode);

  const ACTION_LABELS = {
    saveSale: 'تسجيل عملية بيع POS',
    saveReceipt: 'تسجيل / تعديل إيصال صيانة',
    deleteReceipt: 'حذف إيصال صيانة',
    savePayment: 'سند صرف / قبض مالي',
    deletePayment: 'حذف دفعة مالية',
    saveReturn: 'مرتجع مبيعات',
    savePurchase: 'فاتورة مشتريات',
    savePurchaseReturn: 'مرتجع مشتريات',
    saveExpense: 'تسجيل مصروف',
    saveInvoice: 'فاتورة ضريبية / رسمية',
    deleteInvoice: 'إلغاء فاتورة',
    saveCustomer: 'إضافة / تعديل عميل',
    saveInventoryItem: 'تحديث صنف مخزون',
    saveItem: 'صنف مخزون',
    saveSupplier: 'بيانات مورد',
    saveJournalEntry: 'قيد محاسبي',
    saveQuotation: 'عرض سعر',
    saveProject: 'مشروع كاميرات',
    saveServiceVisit: 'زيارة صيانة كاميرات',
    settleSaleDebt: 'سداد مديونية بيع',
    saveShift: 'حركة وردية كاشير',
    saveAuthRequest: 'طلب تصريح حذف',
    resolveAuthRequest: 'اعتماد / رفض تصريح حذف'
  };

  const queueRowsHtml = queue.map((item, idx) => {
    const actionName = ACTION_LABELS[item.action] || item.action || 'عملية غير معروفة';
    const clientRefDisplay = item.clientRef || (item.data && (item.data.clientRef || item.data.ClientRef)) || item.id || '—';
    const isTerminal = item.status === 'failed_terminal';
    const retryCount = item.retryCount || 0;
    const timeFormatted = item.timestamp ? new Date(item.timestamp).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }) : '—';

    let statusBadge = '';
    if (isTerminal) {
      statusBadge = `<span class="status-badge st-reject" style="background:#fee2e2;color:#b91c1c;font-weight:700;">فشل نهائي (${retryCount}/10)</span>`;
    } else if (retryCount > 0) {
      statusBadge = `<span class="status-badge st-repair" style="background:#fef3c7;color:#b45309;">معلق (${retryCount}/10)</span>`;
    } else {
      statusBadge = `<span class="status-badge st-new">معلق للرفع</span>`;
    }

    const errText = item.lastError ? escapeHtml(item.lastError) : '—';

    return `
      <tr>
        <td style="font-weight:700;color:var(--ink-secondary);">${idx + 1}</td>
        <td>
          <div style="font-weight:700;font-size:13px;">${escapeHtml(actionName)}</div>
          <div style="font-size:11px;color:var(--ink-secondary);font-family:monospace;" dir="ltr">${escapeHtml(item.action)}</div>
        </td>
        <td>
          <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-size:11.5px;background:var(--paper3);padding:2px 6px;border-radius:4px;" title="${escapeHtml(clientRefDisplay)}">
            ${escapeHtml(clientRefDisplay.length > 18 ? clientRefDisplay.slice(0, 16) + '...' : clientRefDisplay)}
          </span>
        </td>
        <td style="font-size:12px;color:var(--ink-secondary);">${escapeHtml(timeFormatted)}</td>
        <td>${statusBadge}</td>
        <td style="max-width:220px;">
          <div style="font-size:11.5px;color:${item.lastError ? 'var(--red-text)' : 'var(--ink-secondary)'};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${errText}">
            ${errText}
          </div>
        </td>
        <td>
          <div style="display:flex;gap:4px;justify-content:flex-end;">
            <button class="btn btn-ghost btn-sm retry-single-btn" data-id="${escapeHtml(item.id)}" title="إعادة محاولة المزامنة الفورية">${getSvgIcon("refresh", 13)}</button>
            <button class="btn btn-ghost btn-sm export-single-btn" data-id="${escapeHtml(item.id)}" title="تصدير بيانات العملية">${getSvgIcon("download", 13)}</button>
            <button class="btn btn-ghost btn-sm delete-single-btn" data-id="${escapeHtml(item.id)}" title="حذف من الطابور" style="color:var(--red);">${getSvgIcon("trash", 13)}</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  main.innerHTML = `
    ${renderSettingsNavHeader('المزامنة السحابية v3 والصيانة', 'مراقبة التزامن اللحظي (GAS v3 Delta)، صحة IndexedDB، حل التعارضات، والربط السريع مع Google Sheets')}

    <!-- 1. بطاقة حالة التزامن الحي (Sync v3 Telemetry) -->
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:16px;display:flex;align-items:center;gap:8px;">${getSvgIcon(isOnline ? 'cloud' : 'cloudOff', 18)} حالة الربط والتزامن الحي مع Google Sheets</h3>
        <div class="sync-v3-badge-row">
          <span class="auth-health-badge tone-${isOnline ? 'green' : 'amber'}">${isOnline ? 'متصل بالإنترنت' : 'وضع محلي (أوفلاين)'}</span>
          <span class="auth-health-badge tone-${isV3 ? 'blue' : 'neutral'} mono" dir="ltr" style="unicode-bidi:isolate;">${isV3 ? 'GAS v3 Delta' : (serverVersion ? 'GAS v' + escapeHtml(serverVersion) : 'GAS v3 Ready')}</span>
          <span class="auth-health-badge tone-neutral mono" id="syncSettingsRevBadge" dir="ltr" style="unicode-bidi:isolate;">Rev #${currentRev}</span>
          ${lastLatencyMs ? `<span class="auth-health-badge tone-neutral mono" dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(String(lastLatencyMs))} ms</span>` : ''}
          <span class="auth-health-badge tone-${isLeader ? 'green' : 'neutral'}" id="syncSettingsLeaderBadge">${isLeader ? 'تبويب رئيسي (Leader)' : 'تبويب تابع (Follower)'}</span>
        </div>
      </div>
      <p style="font-size:13px;color:var(--ink-secondary);line-height:1.6;margin-bottom:14px;">
        يعمل النظام بمحرك <b>Sync Engine v3</b> (تخزين محلي فائق السعة عبر <b>IndexedDB</b> ومزامنة تفاضلية <b>Delta Sync</b> بدون قراءة الجداول عند عدم وجود تغييرات)، مع حماية كاملة ضد تكرار القيود وفقدان البيانات عند انقطاع الإنترنت.
        ${syncMeta.usersSchemaStatus === 'mixed' ? `<br><b style="color:var(--red-text);">تنبيه أمان:</b> ورقة <b>Users</b> تحتوي كلمات مرور قديمة غير مشفّرة — افتح Google Sheets وشغّل <b>🔒 ميكروERP — الأمان ← فحص وترحيل جدول Users</b>.` : ''}
      </p>

      <div class="sync-v3-kpi-grid">
        <div class="sync-v3-kpi-card">
          <div class="sync-v3-kpi-label">إجمالي طابور العمليات</div>
          <div class="sync-v3-kpi-value num mono" dir="ltr" style="unicode-bidi:isolate;color:${queue.length > 0 ? 'var(--amber-text)' : 'var(--green-text)'};">${queue.length}</div>
        </div>
        <div class="sync-v3-kpi-card">
          <div class="sync-v3-kpi-label">عمليات معلقة قيد الرفع</div>
          <div class="sync-v3-kpi-value num mono" dir="ltr" style="unicode-bidi:isolate;color:var(--primary);">${pendingCount}</div>
        </div>
        <div class="sync-v3-kpi-card ${terminalCount > 0 ? 'is-danger' : ''}">
          <div class="sync-v3-kpi-label">عمليات فشل نهائي</div>
          <div class="sync-v3-kpi-value num mono" dir="ltr" style="unicode-bidi:isolate;color:${terminalCount > 0 ? 'var(--red-text)' : 'var(--ink-secondary)'};">${terminalCount}</div>
        </div>
        <div class="sync-v3-kpi-card ${conflictsCount > 0 ? 'is-alert' : ''}" id="syncSettingsConflictsCard">
          <div class="sync-v3-kpi-label">تعارضات بانتظار الحل</div>
          <div class="sync-v3-kpi-value num mono" id="syncSettingsConflictsVal" dir="ltr" style="unicode-bidi:isolate;color:${conflictsCount > 0 ? 'var(--red-text)' : 'var(--green-text)'};">${conflictsCount}</div>
        </div>
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <button class="btn btn-primary" id="forceSyncBtn">${getSvgIcon("refresh", 14)} مزامنة فورية الآن (Delta)</button>
        <button class="btn btn-ghost" id="openConflictCenterFromSettingsBtn" style="border-color:var(--line-strong);font-weight:700;">
          ${getSvgIcon("alertTriangle", 14)} مركز حل التعارضات (<span id="syncSettingsConflictsBtnCount" class="mono" dir="ltr" style="unicode-bidi:isolate;">${conflictsCount}</span>)
        </button>
        ${terminalCount > 0 ? `<button class="btn btn-ghost" id="retryFailedQueueBtn" style="color:var(--amber-text);border-color:var(--amber);">${getSvgIcon("refresh", 14)} إعادة محاولة الفشل النهائي (${terminalCount})</button>` : ''}
        ${queue.length > 0 ? `<button class="btn btn-ghost" id="exportAllQueueBtn">${getSvgIcon("download", 14)} تصدير الطابور JSON</button>` : ''}
        ${queue.length > 0 ? `<button class="btn btn-ghost" id="clearQueueBtn" style="color:var(--red);">${getSvgIcon("trash", 13)} تفريغ طابور المزامنة</button>` : ''}
        <button class="btn btn-ghost" id="reloadCloudDataBtn">${getSvgIcon("download", 14)} إعادة تحميل البيانات من السحابة</button>
      </div>
    </div>

    <!-- 2. بطاقة صحة التخزين المحلي: IndexedDB v3 + LocalStorage Legacy -->
    <div class="card" style="border-right:4px solid ${storageStats.percentUsed > 90 ? 'var(--red)' : storageStats.percentUsed > 70 ? 'var(--amber)' : 'var(--green)'};">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:15px;display:flex;align-items:center;gap:8px;">
          ${getSvgIcon('layers', 16)}
          <span>صحة التخزين المحلي (IndexedDB v3 &amp; LocalStorage)</span>
        </h3>
        <button class="btn btn-ghost btn-sm" id="smartCleanCacheBtn" style="color:var(--primary);border-color:var(--line);">
          ${getSvgIcon("trash", 13)} تنظيف الكاش الذكي (Smart Clean)
        </button>
      </div>

      <!-- IndexedDB Storage Health Panel (hydrated asynchronously via IDBStore.getStorageHealth()) -->
      <div class="sync-idb-panel" id="idbStorageHealthMount">
        <div class="sync-idb-head">
          <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:13px;">
            <span>قاعدة البيانات المحلية (IndexedDB)</span>
            <span class="auth-health-badge tone-blue mono">microerp_sync_v3</span>
          </div>
          <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-size:12px;color:var(--ink-secondary);">جارٍ فحص المساحة...</span>
        </div>
      </div>

      <!-- Legacy LocalStorage Stats -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
        <span style="font-size:12.5px;font-weight:700;color:var(--ink-secondary);">التخزين التوافقي (LocalStorage)</span>
        <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-size:12px;background:var(--paper3);padding:2px 8px;border-radius:12px;font-weight:700;">
          ${escapeHtml(String(storageStats.usedMB))} MB / ~5.00 MB (${escapeHtml(String(storageStats.percentUsed))}%)
        </span>
      </div>

      <div class="sync-meter-track">
        <div class="sync-meter-fill" style="background:${storageStats.percentUsed > 90 ? 'var(--red)' : storageStats.percentUsed > 70 ? 'var(--amber)' : 'var(--green)'};width:${Math.min(100, Number(storageStats.percentUsed || 0))}%;"></div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:8px;font-size:11.5px;">
        <div style="background:var(--paper3);padding:6px 10px;border-radius:var(--radius-sm);border:1px solid var(--line);">
          <span style="color:var(--ink-secondary);">كاش البيانات:</span>
          <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-weight:700;margin-right:4px;">${storageStats.breakdown ? storageStats.breakdown.cacheKB : 0} KB</span>
        </div>
        <div style="background:var(--paper3);padding:6px 10px;border-radius:var(--radius-sm);border:1px solid var(--line);">
          <span style="color:var(--ink-secondary);">طابور المزامنة:</span>
          <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-weight:700;margin-right:4px;">${storageStats.breakdown ? storageStats.breakdown.queueKB : 0} KB</span>
        </div>
        <div style="background:var(--paper3);padding:6px 10px;border-radius:var(--radius-sm);border:1px solid var(--line);">
          <span style="color:var(--ink-secondary);">سجلات التدقيق:</span>
          <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-weight:700;margin-right:4px;">${storageStats.breakdown ? storageStats.breakdown.auditKB : 0} KB</span>
        </div>
        <div style="background:var(--paper3);padding:6px 10px;border-radius:var(--radius-sm);border:1px solid var(--line);">
          <span style="color:var(--ink-secondary);">إعدادات النظام:</span>
          <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-weight:700;margin-right:4px;">${storageStats.breakdown ? storageStats.breakdown.settingsKB : 0} KB</span>
        </div>
        <div style="background:var(--paper3);padding:6px 10px;border-radius:var(--radius-sm);border:1px solid var(--line);">
          <span style="color:var(--ink-secondary);">عناصر التخزين:</span>
          <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-weight:700;margin-right:4px;">${storageStats.keyCount} مفتاح</span>
        </div>
      </div>
    </div>

    <!-- 3. بطاقة إعداد رابط Google Sheets السلس + ترقية الجداول بضغطة واحدة -->
    <div class="card" style="border-right:4px solid var(--primary);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:15px;display:flex;align-items:center;gap:6px;">
          <span>${getSvgIcon('link', 16)}</span>
          <span>إعدادات رابط Google Sheets وترقية الجداول (v3)</span>
        </h3>
        <span class="auth-health-badge tone-blue">تطبيق فوري بدون إعادة بناء</span>
      </div>

      <p style="font-size:12.5px;color:var(--ink-secondary);line-height:1.55;margin-bottom:12px;">
        أدخل أي رابط Web App صالح من <b>Google Apps Script</b> (ينتهي بـ <span class="mono" dir="ltr" style="unicode-bidi:isolate;">/exec</span>). يتم التحقق الإلزامي عبر <b>Handshake</b> قبل الحفظ ويُطبّق فوراً على جميع الأقسام.
      </p>

      <div class="field" style="margin-bottom:12px;">
        <label style="font-size:12px;font-weight:700;">رابط النشر النشط (Google Apps Script Web App URL):</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <input id="syncApiUrlInp" dir="ltr" style="flex:1;min-width:240px;font-size:12.5px;font-family:monospace;padding:8px 10px;" value="${escapeHtml(activeApiUrl)}" placeholder="https://script.google.com/macros/s/.../exec" ${isAdmin ? '' : 'readonly'}>
          <button type="button" class="btn btn-ghost btn-sm" id="testSyncApiBtn" style="display:inline-flex;align-items:center;gap:6px;">
            ${getSvgIcon('wifi', 13)} فحص الاتصال
          </button>
        </div>
      </div>

      <div id="syncApiTestFeedback" class="sync-feedback-box" style="margin-bottom:12px;"></div>

      ${isAdmin ? `
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" id="saveSyncApiBtn" style="font-weight:800;">${getSvgIcon('check', 13)} فحص وحفظ وتطبيق الرابط</button>
          <button class="btn btn-ghost btn-sm" id="resetSyncApiBtn" style="color:var(--ink-secondary);">استعادة الرابط الافتراضي</button>
          <button class="btn btn-outline btn-sm" id="upgradeSchemaV3Btn" style="margin-right:auto;font-weight:800;border-color:var(--primary);color:var(--primary);">
            ${getSvgIcon('sliders', 13)} ترقية وتهيئة جداول Google Sheets إلى v3
          </button>
        </div>
      ` : `
        <div style="font-size:12px;color:var(--ink-secondary);padding:8px 10px;border-radius:6px;background:var(--paper3);border:1px solid var(--line);">
          تعديل رابط الخادم السحابي أو ترقية جداول Google Sheets مقتصر على <b>المدير العام (Admin)</b> فقط.
        </div>
      `}

      <div id="schemaUpgradeV3Feedback" class="sync-feedback-box" style="margin-top:12px;"></div>
    </div>

    <!-- 4. بطاقة ربط جهاز آخر سريعاً (Setup Code MERP3) -->
    ${isAdmin ? `
    <div class="card" style="border-right:4px solid var(--green, #16a34a);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:15px;display:flex;align-items:center;gap:8px;">
          ${getSvgIcon('smartphone', 16)}
          <span>ربط جهاز آخر سريعاً (Setup Code)</span>
        </h3>
        <span class="auth-health-badge tone-green mono" dir="ltr" style="unicode-bidi:isolate;">MERP3 Quick Link</span>
      </div>
      <p style="font-size:12.5px;color:var(--ink-secondary);line-height:1.55;margin-bottom:14px;">
        انسخ كود الربط السريع لتهيئة كمبيوتر أو تابلت أو هاتف كاشير آخر خلال ثانية واحدة — الكود يحمل رابط Google Sheets واسم المؤسسة فقط <b>بدون أي كلمات مرور أو مفاتيح سرية</b>.
      </p>

      <div class="sync-setup-code-grid">
        <div class="sync-setup-code-box">
          <div style="font-size:12.5px;font-weight:800;color:var(--ink);">1. نسخ كود هذا الجهاز</div>
          <div class="sync-code-preview mono" dir="ltr" style="unicode-bidi:isolate;" title="${escapeHtml(currentSetupCode)}">${escapeHtml(currentSetupCode)}</div>
          <button type="button" class="btn btn-primary btn-sm" id="copyDeviceSetupCodeBtn" style="font-weight:800;">
            ${getSvgIcon('copy', 13)} نسخ كود الربط السريع (MERP3)
          </button>
        </div>

        <div class="sync-setup-code-box">
          <div style="font-size:12.5px;font-weight:800;color:var(--ink);">2. لصق كود من جهاز آخر</div>
          <input type="text" id="pasteDeviceSetupCodeInp" dir="ltr" class="mono" style="font-size:12px;padding:8px 10px;" placeholder="MERP3:eyJ2IjozLCJ1Ijoi...">
          <button type="button" class="btn btn-outline btn-sm" id="applyDeviceSetupCodeBtn" style="font-weight:800;">
            ${getSvgIcon('check', 13)} فحص وتطبيق كود الربط فوراً
          </button>
        </div>
      </div>

      <div id="setupCodeFeedback" class="sync-feedback-box" style="margin-top:12px;"></div>
    </div>
    ` : ''}

    <!-- 5. بطاقة استعراض وإدارة طابور المزامنة التفاعلي -->
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:15px;">سجل عناصر طابور المزامنة المحلي (Sync Queue)</h3>
        <span style="font-size:12px;color:var(--ink-secondary);">رفع مجمّع ذكي (حتى 50 عملية في دفعة واحدة) مع إعادة محاولة متدرجة</span>
      </div>

      ${queue.length === 0 ? `
        <div style="text-align:center;padding:32px 16px;color:var(--ink-secondary);background:var(--paper3);border-radius:var(--radius-sm);border:1px dashed var(--line);">
          <div style="font-size:26px;margin-bottom:8px;">✓</div>
          <div style="font-weight:700;font-size:14px;color:var(--green-text);">طابور المزامنة فارغ تماماً</div>
          <div style="font-size:12px;margin-top:4px;">كافة العمليات والبيانات تم حفظها ورفعها للسحابة بنجاح دون أي تأخير.</div>
        </div>
      ` : `
        <div class="table-container" style="max-height:420px;overflow-y:auto;border:1px solid var(--line);border-radius:var(--radius-sm);">
          <table class="table" style="margin:0;font-size:12.5px;">
            <thead style="position:sticky;top:0;background:var(--paper2);z-index:2;">
              <tr>
                <th style="width:40px;">#</th>
                <th>نوع العملية</th>
                <th>معرف الطلب (ClientRef)</th>
                <th>وقت التسجيل</th>
                <th>الحالة والمحاولات</th>
                <th>آخر استجابة / خطأ</th>
                <th style="text-align:left;">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              ${queueRowsHtml}
            </tbody>
          </table>
        </div>
      `}
    </div>

    <div class="card" style="border-right:4px solid var(--primary);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:15px;color:var(--primary);">النسخ الاحتياطي والاستعادة الشاملة</h3>
        <button class="btn btn-primary btn-sm" id="goToBackupTabBtn">${getSvgIcon("download", 13)} الانتقال لمركز النسخ الاحتياطي ↗</button>
      </div>
      <p style="font-size:12.5px;color:var(--ink-secondary);line-height:1.6;margin:0;">
        تصدير نسخة احتياطية كاملة (JSON)، استعادة البيانات، تفعيل الجدولة التلقائية على Google Drive، وتصدير جداول النظام بصيغة Excel/CSV.
      </p>
    </div>

    <div class="card" style="border-right:4px solid var(--red);">
      <h3 style="margin-top:0;font-size:15px;color:var(--red-text);">تفريغ الكاش وإعادة التهيئة المحلية</h3>
      <p style="font-size:12px;color:var(--ink-secondary);margin-bottom:12px;">
        في حال واجهت أي تعليق في المتصفح، يمكنك تفريغ الذاكرة المؤقتة المحلية وإعادة تحميل أحدث نسخة من السحابة بأمان:
      </p>
      <button class="btn btn-ghost btn-sm" id="clearLocalCacheBtn" style="color:var(--red);">${getSvgIcon("trash", 13)} تفريغ الكاش وإعادة التحميل</button>
    </div>
  `;

  attachSettingsQuickTabEvents(main);

  // Async live hydration for IndexedDB Storage Health & Unresolved Conflicts count
  (async () => {
    const idbMount = document.getElementById('idbStorageHealthMount');
    if (idbMount && typeof IDBStore !== 'undefined' && IDBStore && typeof IDBStore.getStorageHealth === 'function') {
      try {
        const h = await IDBStore.getStorageHealth();
        if (!document.contains(idbMount)) return;
        const pct = Math.min(100, Math.max(0, Number(h.percentUsed || 0)));
        const barColor = pct > 85 ? 'var(--red)' : (pct > 65 ? 'var(--amber)' : 'var(--green)');
        const backendLabel = h.backend === 'indexeddb' ? 'IndexedDB (سعة عالية)' : 'ذاكرة مؤقتة (Fallback)';
        idbMount.innerHTML = `
          <div class="sync-idb-head">
            <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:13px;">
              <span>قاعدة البيانات المحلية (IndexedDB)</span>
              <span class="auth-health-badge tone-${h.backend === 'indexeddb' ? 'green' : 'amber'}">${escapeHtml(backendLabel)}</span>
            </div>
            <span class="mono" dir="ltr" style="unicode-bidi:isolate;font-size:12px;font-weight:800;background:var(--paper2);padding:2px 8px;border-radius:12px;border:1px solid var(--line);">
              ${escapeHtml(_formatStorageBytesAr(h.usageBytes))} / ${escapeHtml(_formatStorageBytesAr(h.quotaBytes))} (${pct.toFixed(1)}%)
            </span>
          </div>
          <div class="sync-meter-track">
            <div class="sync-meter-fill" style="background:${barColor};width:${pct}%;"></div>
          </div>
          <div class="sync-idb-stats-grid">
            <div class="sync-idb-stat"><span style="color:var(--ink-secondary);">الجداول المخزنة:</span><b class="mono" dir="ltr" style="unicode-bidi:isolate;">${Number(h.collectionsCount || 0)}</b></div>
            <div class="sync-idb-stat"><span style="color:var(--ink-secondary);">عمليات Outbox:</span><b class="mono" dir="ltr" style="unicode-bidi:isolate;">${Number(h.outboxCount || 0)}</b></div>
            <div class="sync-idb-stat"><span style="color:var(--ink-secondary);">تعارضات مخزنة:</span><b class="mono" dir="ltr" style="unicode-bidi:isolate;color:${Number(h.conflictsCount || 0) > 0 ? 'var(--red-text)' : 'var(--green-text)'};">${Number(h.conflictsCount || 0)}</b></div>
          </div>
        `;
      } catch (idbErr) {
        console.warn('[sync-v3] getStorageHealth failed:', idbErr);
        if (document.contains(idbMount)) {
          idbMount.innerHTML = `<div style="font-size:12px;color:var(--ink-secondary);">IndexedDB غير متاح في هذا المتصفح — يتم العمل بالكاش المحلي التوافقي.</div>`;
        }
      }
    } else if (idbMount) {
      idbMount.innerHTML = `<div style="font-size:12px;color:var(--ink-secondary);">محرك IndexedDB جاهز للتفعيل عند تحميل الوحدة الأساسية.</div>`;
    }

    // Hydrate unresolved conflicts count asynchronously
    try {
      let unresolved = [];
      if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.listConflicts === 'function') {
        const res = await Promise.resolve(SyncEngineV3.listConflicts('open'));
        if (Array.isArray(res)) unresolved = res.filter(c => !c.status || c.status !== 'resolved');
      } else if (typeof IDBStore !== 'undefined' && IDBStore && typeof IDBStore.listConflicts === 'function') {
        const res = await IDBStore.listConflicts('open');
        if (Array.isArray(res)) unresolved = res.filter(c => !c.status || c.status !== 'resolved');
      }
      const valEl = document.getElementById('syncSettingsConflictsVal');
      const cardEl = document.getElementById('syncSettingsConflictsCard');
      const btnCountEl = document.getElementById('syncSettingsConflictsBtnCount');
      if (valEl && document.contains(valEl)) {
        valEl.textContent = String(unresolved.length);
        valEl.style.color = unresolved.length > 0 ? 'var(--red-text)' : 'var(--green-text)';
      }
      if (cardEl && document.contains(cardEl)) {
        cardEl.classList.toggle('is-alert', unresolved.length > 0);
      }
      if (btnCountEl && document.contains(btnCountEl)) {
        btnCountEl.textContent = String(unresolved.length);
      }
    } catch (confErr) {
      console.warn('[sync-v3] conflicts count hydration:', confErr);
    }
  })();

  const goToBackupBtn = document.getElementById('goToBackupTabBtn');
  if(goToBackupBtn){
    goToBackupBtn.onclick = ()=>{
      state.settingsTab = 'backup';
      const app = document.getElementById('app');
      if(state.currentSection === 'settings') renderSettingsSectionApp(app);
      else renderSettingsContent(main);
    };
  }

  const openConflictsBtn = document.getElementById('openConflictCenterFromSettingsBtn');
  if (openConflictsBtn) {
    openConflictsBtn.onclick = () => {
      if (typeof openConflictResolutionModal === 'function') {
        openConflictResolutionModal();
      } else {
        showToast('مركز حل التعارضات غير محمّل بعد', 'warning');
      }
    };
  }

  const forceSyncBtn = document.getElementById('forceSyncBtn');
  if(forceSyncBtn){
    forceSyncBtn.onclick = async ()=>{
      forceSyncBtn.disabled = true;
      try {
        if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.syncNow === 'function') {
          await SyncEngineV3.syncNow({ force: true });
        } else {
          await syncOfflineQueue(true);
        }
      } catch (err) {
        showToast('تعذرت المزامنة الفورية: ' + (err.message || err), 'error');
      } finally {
        renderSyncSettings(main);
      }
    };
  }

  const retryFailedBtn = document.getElementById('retryFailedQueueBtn');
  if(retryFailedBtn){
    retryFailedBtn.onclick = async ()=>{
      retryAllFailedQueueItems();
      renderSyncSettings(main);
    };
  }

  const exportAllBtn = document.getElementById('exportAllQueueBtn');
  if(exportAllBtn){
    exportAllBtn.onclick = ()=>{
      exportAllQueueItems();
    };
  }

  const clearQueueBtn = document.getElementById('clearQueueBtn');
  if(clearQueueBtn){
    clearQueueBtn.onclick = async ()=>{
      const ok = await openConfirmModal({
        title: 'تفريغ طابور المزامنة',
        message: 'هل ترغب في تفريغ طابور المزامنة المعلق؟ سيتم إزالة أي عمليات معلقة لم تُرفع للسحابة بعد.',
        confirmText: 'تفريغ الطابور',
        cancelText: 'إلغاء',
        confirmClass: 'btn-danger'
      });
      if(ok){
        clearOfflineSyncQueue();
        renderSyncSettings(main);
      }
    };
  }

  // Row-level action buttons
  main.querySelectorAll('.retry-single-btn').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.id;
      retrySingleQueueItem(id);
      renderSyncSettings(main);
    };
  });

  main.querySelectorAll('.export-single-btn').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.id;
      exportSingleQueueItem(id);
    };
  });

  main.querySelectorAll('.delete-single-btn').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.id;
      const ok = await openConfirmModal({
        title: 'حذف عملية من المزامنة',
        message: 'هل أنت متأكد من حذف هذه العملية من طابور المزامنة؟',
        confirmText: 'حذف',
        cancelText: 'إلغاء',
        confirmClass: 'btn-danger'
      });
      if(ok){
        deleteSingleQueueItem(id);
        renderSyncSettings(main);
      }
    };
  });

  document.getElementById('reloadCloudDataBtn').onclick = async ()=>{
    const pendingQ = getSyncQueue().filter(i => i.status !== 'failed_terminal');
    if(pendingQ.length > 0){
      const proceed = await openConfirmModal({
        title: 'تحذير: عمليات محلية غير متزامنة',
        message: `يوجد <b>${pendingQ.length}</b> عملية معلقة في طابور المزامنة لم تُرفع للسحابة بعد.<br>إعادة التحميل من السحابة قد تستبدل بعض التعديلات المحلية غير المزامنة. يُنصح بمزامنة الطابور أولاً.<br><br>هل تريد المتابعة؟`,
        confirmText: 'متابعة التحميل',
        cancelText: 'إلغاء ومزامنة أولاً',
        confirmClass: 'btn-warning'
      });
      if(!proceed){
        await syncOfflineQueue(true);
        renderSyncSettings(main);
        return;
      }
    }
    showToast('جاري جلب أحدث البيانات من السحابة...', 'info');
    if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.runChunkedBootstrap === 'function') {
      try {
        const res = await SyncEngineV3.runChunkedBootstrap({ force: true });
        if (res && res.ok) {
          showToast('تم تحديث كافة الجداول من Google Sheets بنجاح (Chunked Bootstrap v3)', 'success');
          renderSyncSettings(main);
          return;
        }
      } catch (bsErr) {
        console.warn('[sync-v3] runChunkedBootstrap fallback to legacy reload:', bsErr);
      }
    }
    const tasks = [
      ['users', loadUsers, 'users'],
      ['receipts', loadReceipts, 'receipts'],
      ['customers', loadCustomers, 'customers'],
      ['technicians', loadTechnicians, 'technicians'],
      ['settings', loadSettings, 'settings'],
      ['payments', loadPayments, 'payments'],
      ['inventory', loadInventory, 'inventory'],
      ['sales', loadSales, 'sales'],
      ['quotations', loadQuotations, 'quotations'],
      ['services', loadServices, 'services'],
      ['purchases', loadPurchases, 'purchases'],
      ['suppliers', loadSuppliers, 'suppliers'],
      ['expenses', loadExpenses, 'expenses'],
      ['accounts', loadAccounts, 'accounts'],
      ['journalEntries', loadJournalEntries, 'journal'],
      ['invoices', loadInvoices, 'invoices']
    ];
    try {
      const results = await Promise.allSettled(tasks.map(([, fn]) => fn()));
      const failed = [];
      let updatedCount = 0;
      results.forEach((res, idx) => {
        const [stateKey, , cacheKey] = tasks[idx];
        if(res.status === 'fulfilled' && res.value != null){
          state[stateKey] = res.value;
          try {
            const cacheVal = (cacheKey === 'settings' && typeof sanitizeSettingsForCache === 'function')
              ? sanitizeSettingsForCache(res.value)
              : res.value;
            setCache(cacheKey, cacheVal);
          } catch(cacheErr){
            console.warn('[sync] setCache failed for', cacheKey, cacheErr);
          }
          updatedCount++;
        } else {
          failed.push(stateKey);
          console.warn('[sync] reload failed for', stateKey, res.status === 'rejected' ? res.reason : 'empty response');
        }
      });
      if(failed.length === 0){
        showToast(`تم تحديث كافة الجداول (${updatedCount}) من السحابة بنجاح`, 'success');
      } else if(updatedCount > 0){
        showToast(`تم تحديث ${updatedCount} جدولاً وتعذر تحديث: ${failed.join(', ')}`, 'warning', 6000);
      } else {
        showToast('تعذر تحديث أي جدول من السحابة — تم الاحتفاظ بالبيانات المحلية', 'error', 6000);
      }
      renderSyncSettings(main);
    } catch(e) {
      showToast('تعذر التحديث من السحابة: ' + (e.message || e), 'error');
    }
  };

  const smartCleanBtn = document.getElementById('smartCleanCacheBtn');
  if(smartCleanBtn){
    smartCleanBtn.onclick = () => {
      const res = pruneNonEssentialCaches(true);
      showToast(`تم تنظيف الكاش بنجاح وحذف ${res.freedCount} عنصراً مؤقتاً وتحرير ${res.freedKB} كيلوبايت`, 'success');
      renderSyncSettings(main);
    };
  }

  const clearCacheBtn = document.getElementById('clearLocalCacheBtn');
  if(clearCacheBtn){
    clearCacheBtn.onclick = async () => {
      const q = getSyncQueue();
      let confirmMsg = 'هل تريد بالتأكيد تفريغ الذاكرة المؤقتة (الكاش) وإعادة التحميل من السحابة؟';
      if(q.length > 0){
        confirmMsg = `تنبيه أمان: يوجد ${q.length} عملية معلقة في طابور المزامنة لم تُرفع بعد إلى السحابة. سيتم الحفاظ عليها بأمان وحمايتها من المسح.<br><br>هل ترغب في متابعة تفريغ الكاش؟`;
      }
      const ok = await openConfirmModal({
        title: 'تفريغ الذاكرة المؤقتة (الكاش)',
        message: confirmMsg,
        confirmText: 'تفريغ الكاش وإعادة التحميل',
        cancelText: 'إلغاء',
        confirmClass: 'btn-warning'
      });
      if(ok){
        const res = typeof safePurgeLocalCache === 'function' ? safePurgeLocalCache() : { preservedQueueCount: q.length };
        showToast(`تم تفريغ الكاش بنجاح مع حماية ${res.preservedQueueCount} عملية معلقة، جاري إعادة التحميل...`, 'info');
        setTimeout(() => window.location.reload(), 700);
      }
    };
  }

  // Frictionless Google Apps Script URL Setup (Any Valid GAS Web App URL + Mandatory Handshake)
  const syncApiInp = document.getElementById('syncApiUrlInp');
  const syncApiFeedback = document.getElementById('syncApiTestFeedback');
  const testSyncApiBtn = document.getElementById('testSyncApiBtn');
  const saveSyncApiBtn = document.getElementById('saveSyncApiBtn');
  const resetSyncApiBtn = document.getElementById('resetSyncApiBtn');

  function setFeedbackBox(el, tone, html) {
    if (!el) return;
    el.className = `sync-feedback-box visible tone-${tone}`;
    el.innerHTML = html;
  }

  async function verifyGasUrlWithHandshake(url) {
    if (!_isValidGasUrlV3(url)) {
      return {
        ok: false,
        tone: 'red',
        error: 'صيغة الرابط غير صالحة — يجب أن يكون رابط Web App رسمي يبدأ بـ https://script.google.com/macros/s/ وينتهي بـ /exec'
      };
    }
    if (typeof probeServerConnection === 'function') {
      const probe = await probeServerConnection(url, { checkSchema: true });
      if (probe && probe.ok) {
        return { ok: true, tone: 'green', probe };
      }
      return {
        ok: false,
        tone: probe && probe.status === 'drive_html' ? 'amber' : 'red',
        error: (probe && probe.error) || 'تعذر التحقق من الخادم السحابي عبر Handshake'
      };
    }
    return { ok: false, tone: 'red', error: 'أداة فحص الاتصال (probeServerConnection) غير متوفرة' };
  }

  async function applyVerifiedGasUrl(url, shopNameOpt) {
    if (!state.user || (state.user.role !== 'admin' && !state.user.superuser)) {
      throw new Error('تعديل رابط الخادم السحابي مقتصر على المدير العام فقط');
    }
    const cleanUrl = String(url || '').trim();
    if (cleanUrl === DEFAULT_API_URL || !cleanUrl) {
      if (typeof setApiUrl === 'function') {
        setApiUrl('', { verified: true });
      } else {
        localStorage.removeItem('microerp_api_url');
        localStorage.removeItem('microerp_api_url_verified');
      }
    } else if (typeof setApiUrl === 'function') {
      setApiUrl(cleanUrl, { verified: true });
    } else {
      localStorage.setItem('microerp_api_url', cleanUrl);
      localStorage.setItem('microerp_api_url_verified', JSON.stringify({ url: cleanUrl, verifiedAt: new Date().toISOString() }));
    }
    if (typeof refreshApiUrl === 'function') refreshApiUrl();
    if (typeof IDBStore !== 'undefined' && IDBStore && typeof IDBStore.setMeta === 'function') {
      try { await IDBStore.setMeta('api_url', cleanUrl || DEFAULT_API_URL); } catch (mErr) { console.warn('[sync-v3] setMeta api_url:', mErr); }
    }
    if (shopNameOpt && state.settings && !state.settings.shopName) {
      state.settings.shopName = shopNameOpt;
    }
    if (typeof updateSyncStatusPill === 'function') updateSyncStatusPill();
    if (typeof SyncEngineV3 !== 'undefined' && SyncEngineV3 && typeof SyncEngineV3.syncNow === 'function') {
      SyncEngineV3.syncNow({ force: true }).catch(err => console.warn('[sync-v3] post-url-save sync:', err));
    }
  }

  if(resetSyncApiBtn && syncApiInp){
    resetSyncApiBtn.onclick = () => {
      if (!isAdmin) {
        showToast('تعديل رابط الخادم السحابي مقتصر على المدير العام فقط', 'error');
        return;
      }
      syncApiInp.value = DEFAULT_API_URL;
      if(syncApiFeedback) syncApiFeedback.className = 'sync-feedback-box';
    };
  }

  if(testSyncApiBtn && syncApiInp){
    testSyncApiBtn.onclick = async () => {
      const url = syncApiInp.value.trim();
      if(!url){
        showToast('يرجى إدخال الرابط للفحص', 'error');
        return;
      }
      testSyncApiBtn.disabled = true;
      testSyncApiBtn.textContent = 'جارٍ الفحص...';
      setFeedbackBox(syncApiFeedback, 'neutral', 'جارٍ إرسال طلب فحص Handshake إلى Google Apps Script...');

      try {
        const check = await verifyGasUrlWithHandshake(url);
        if (check.ok) {
          const p = check.probe;
          const ver = escapeHtml((p.meta && p.meta.serverVersion) || '3.0.0');
          const lat = escapeHtml(String(p.latencyMs || '—'));
          const v3Flag = Boolean((p.data && p.data.capabilities && p.data.capabilities.syncV3) || (p.meta && Number(p.meta.protocolVersion || 0) >= 3));
          setFeedbackBox(
            syncApiFeedback,
            'green',
            `✓ <b>الاتصال ناجح!</b> الخادم يعمل بكفاءة • الإصدار: <span class="mono" dir="ltr" style="unicode-bidi:isolate;">v${ver}</span> • الاستجابة: <span class="mono" dir="ltr" style="unicode-bidi:isolate;">${lat} ms</span> • ${v3Flag ? '<b>يدعم Sync v3 Delta</b>' : 'وضع متوافق v2'}`
          );
        } else {
          setFeedbackBox(syncApiFeedback, check.tone, `✕ ${escapeHtml(check.error)}`);
        }
      } catch (err) {
        setFeedbackBox(syncApiFeedback, 'red', `✕ فشل الاتصال: ${escapeHtml(err.message || 'تعذر الوصول للرابط')}`);
      } finally {
        testSyncApiBtn.disabled = false;
        testSyncApiBtn.innerHTML = `${getSvgIcon('wifi', 13)} فحص الاتصال`;
      }
    };
  }

  if(saveSyncApiBtn && syncApiInp){
    saveSyncApiBtn.onclick = async () => {
      if (!isAdmin) {
        showToast('تعديل رابط الخادم السحابي مقتصر على المدير العام فقط', 'error');
        return;
      }
      const val = syncApiInp.value.trim();
      if (!val) {
        await applyVerifiedGasUrl('');
        showToast('تمت استعادة الرابط الافتراضي وتطبيقه بنجاح', 'success');
        renderSyncSettings(main);
        return;
      }
      if (!_isValidGasUrlV3(val)) {
        const msg = 'صيغة رابط Google Apps Script غير صالحة — يجب أن ينتهي بـ /exec ومن نطاق script.google.com';
        showToast(msg, 'error');
        setFeedbackBox(syncApiFeedback, 'red', `✕ ${escapeHtml(msg)}`);
        return;
      }

      saveSyncApiBtn.disabled = true;
      const origHtml = saveSyncApiBtn.innerHTML;
      saveSyncApiBtn.textContent = 'جارٍ التحقق عبر Handshake...';
      setFeedbackBox(syncApiFeedback, 'neutral', 'جارٍ التحقق الإلزامي من الرابط قبل الحفظ...');

      try {
        const check = await verifyGasUrlWithHandshake(val);
        if (!check.ok) {
          setFeedbackBox(syncApiFeedback, check.tone, `✕ لم يتم الحفظ — فشل التحقق الإلزامي: ${escapeHtml(check.error)}`);
          showToast('فشل التحقق من الرابط — لم يتم حفظه', 'error');
          return;
        }
        await applyVerifiedGasUrl(val);
        showToast('تم التحقق من الرابط وحفظه وتطبيقه فوراً بدون إعادة بناء', 'success', 4000);
        renderSyncSettings(main);
      } catch (err) {
        setFeedbackBox(syncApiFeedback, 'red', `✕ تعذر الحفظ: ${escapeHtml(err.message || 'خطأ غير متوقع')}`);
        showToast('تعذر التحقق من الرابط', 'error');
      } finally {
        saveSyncApiBtn.disabled = false;
        saveSyncApiBtn.innerHTML = origHtml;
      }
    };
  }

  // 1-Click Schema Upgrade to v3 (Admin only)
  const upgradeSchemaBtn = document.getElementById('upgradeSchemaV3Btn');
  const upgradeFeedback = document.getElementById('schemaUpgradeV3Feedback');
  if (upgradeSchemaBtn) {
    upgradeSchemaBtn.onclick = async () => {
      if (!navigator.onLine) {
        showToast('ترقية جداول Google Sheets تتطلب اتصالاً بالإنترنت', 'warning');
        return;
      }
      upgradeSchemaBtn.disabled = true;
      const origHtml = upgradeSchemaBtn.innerHTML;
      upgradeSchemaBtn.textContent = 'جارٍ فحص وترقية جداول Google Sheets...';
      setFeedbackBox(upgradeFeedback, 'neutral', 'جارٍ تنفيذ <b>setupOrUpgradeSchemaV3</b> على ملف Google Sheets بأمان (إضافة فقط دون حذف أي بيانات)...');

      try {
        const res = await _invokeSchemaUpgradeV3();
        if (!res || res.ok === false) {
          throw new Error((res && res.error) || 'تعذر تنفيذ ترقية الجداول — تأكد من نشر سكريبت GAS v3.0.0');
        }
        const createdSheets = Array.isArray(res.createdSheets) ? res.createdSheets : [];
        let addedColsSummary = 'لا توجد أعمدة ناقصة';
        if (Array.isArray(res.addedColumns) && res.addedColumns.length > 0) {
          addedColsSummary = res.addedColumns.map(c => escapeHtml(typeof c === 'string' ? c : JSON.stringify(c))).join('، ');
        } else if (res.addedColumns && typeof res.addedColumns === 'object' && Object.keys(res.addedColumns).length > 0) {
          addedColsSummary = Object.entries(res.addedColumns)
            .map(([sh, cols]) => `<b>${escapeHtml(sh)}</b>: ${escapeHtml(Array.isArray(cols) ? cols.join(', ') : String(cols))}`)
            .join(' • ');
        }
        const revStr = res.serverRev !== undefined ? ` • <span class="mono" dir="ltr" style="unicode-bidi:isolate;">Rev #${escapeHtml(String(res.serverRev))}</span>` : '';
        setFeedbackBox(
          upgradeFeedback,
          'green',
          `✓ <b>تمت ترقية وتهيئة جداول Google Sheets إلى Sync v3 بنجاح!</b>${revStr}<br>` +
          `<div style="margin-top:4px;"><b>الأوراق المُنشأة (${createdSheets.length}):</b> ${createdSheets.length ? createdSheets.map(s => `<span class="mono" dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(s)}</span>`).join('، ') : 'جميع الأوراق موجودة مسبقاً ✓'}</div>` +
          `<div style="margin-top:2px;"><b>الأعمدة المُضافة:</b> ${addedColsSummary}</div>`
        );
        if (typeof probeServerConnection === 'function') {
          probeServerConnection(getApiUrl(), { checkSchema: true }).catch(err => console.warn('[sync-v3] post-upgrade probe:', err));
        }
        showToast('تمت ترقية وتهيئة جداول Google Sheets إلى v3 بنجاح', 'success', 4500);
      } catch (err) {
        setFeedbackBox(upgradeFeedback, 'red', `✕ فشلت ترقية الجداول: ${escapeHtml(err.message || String(err))}`);
        showToast(err.message || 'فشلت ترقية جداول Google Sheets', 'error', 5000);
      } finally {
        upgradeSchemaBtn.disabled = false;
        upgradeSchemaBtn.innerHTML = origHtml;
      }
    };
  }

  // Device Setup Code Copy & Paste (MERP3:...)
  const copyCodeBtn = document.getElementById('copyDeviceSetupCodeBtn');
  const pasteCodeInp = document.getElementById('pasteDeviceSetupCodeInp');
  const applyCodeBtn = document.getElementById('applyDeviceSetupCodeBtn');
  const setupCodeFeedback = document.getElementById('setupCodeFeedback');

  if (copyCodeBtn) {
    copyCodeBtn.onclick = async () => {
      const code = _buildSetupCodeSafe(getApiUrl(), (state.settings && state.settings.shopName) || 'MicroTech ERP');
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(code);
          showToast('تم نسخ كود الربط السريع (MERP3) — الصقه في الجهاز الآخر خلال ثانية', 'success', 3500);
          setFeedbackBox(setupCodeFeedback, 'green', '✓ تم نسخ كود الربط السريع بنجاح إلى الحافظة (بدون أي كلمات مرور).');
        } else {
          setFeedbackBox(setupCodeFeedback, 'amber', `انسخ الكود يدوياً: <code class="mono" dir="ltr" style="unicode-bidi:isolate;word-break:break-all;">${escapeHtml(code)}</code>`);
        }
      } catch (cpErr) {
        console.warn('[sync-v3] clipboard copy failed:', cpErr);
        setFeedbackBox(setupCodeFeedback, 'amber', `انسخ الكود يدوياً: <code class="mono" dir="ltr" style="unicode-bidi:isolate;word-break:break-all;">${escapeHtml(code)}</code>`);
      }
    };
  }

  if (applyCodeBtn && pasteCodeInp) {
    applyCodeBtn.onclick = async () => {
      if (!isAdmin) {
        showToast('تطبيق كود الربط السريع مقتصر على المدير العام فقط', 'error');
        return;
      }
      const raw = pasteCodeInp.value.trim();
      if (!raw) {
        showToast('الصق كود الربط (MERP3:...) أولاً', 'warning');
        return;
      }
      const parsed = _parseSetupCodeSafe(raw);
      if (!parsed || !parsed.ok || !_isValidGasUrlV3(parsed.url)) {
        const msg = (parsed && parsed.error) || 'كود الربط غير صالح';
        setFeedbackBox(setupCodeFeedback, 'red', `✕ ${escapeHtml(msg)}`);
        showToast(msg, 'error');
        return;
      }

      applyCodeBtn.disabled = true;
      const origHtml = applyCodeBtn.innerHTML;
      applyCodeBtn.textContent = 'جارٍ التحقق والربط...';
      setFeedbackBox(setupCodeFeedback, 'neutral', `جارٍ التحقق من رابط <b>${escapeHtml(parsed.shopName || 'المؤسسة')}</b> عبر Handshake...`);

      try {
        const check = await verifyGasUrlWithHandshake(parsed.url);
        if (!check.ok) {
          setFeedbackBox(setupCodeFeedback, check.tone, `✕ فشل التحقق من رابط الكود: ${escapeHtml(check.error)}`);
          showToast('تعذر الاتصال بالخادم الموجود في كود الربط', 'error');
          return;
        }
        await applyVerifiedGasUrl(parsed.url, parsed.shopName);
        if (syncApiInp) syncApiInp.value = parsed.url;
        setFeedbackBox(setupCodeFeedback, 'green', `✓ تم ربط الجهاز بنجاح مع <b>${escapeHtml(parsed.shopName || 'Google Sheets')}</b> وبدء المزامنة الفورية!`);
        showToast('تم ربط الجهاز بنجاح عبر كود MERP3!', 'success', 4000);
        renderSyncSettings(main);
      } catch (err) {
        setFeedbackBox(setupCodeFeedback, 'red', `✕ تعذر تطبيق كود الربط: ${escapeHtml(err.message || String(err))}`);
        showToast('تعذر تطبيق كود الربط', 'error');
      } finally {
        applyCodeBtn.disabled = false;
        applyCodeBtn.innerHTML = origHtml;
      }
    };
  }
}

/* 10. AI Settings (إعدادات وتكامل Google Gemini AI) */
function renderAiSettings(main){
  const cfg = getGeminiSettings();
  const hasKey = !!cfg.apiKey;

  main.innerHTML = `
    ${renderSettingsNavHeader('الذكاء الاصطناعي (Google Gemini)', 'تكامل نماذج الذكاء الاصطناعي لتشخيص الأعطال، واقتراح القياسات، وصياغة تقارير المقايسة')}

    <div class="card" style="border-right:4px solid #7c3aed;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="display:inline-flex;">${getSvgIcon('chart', 22)}</span>
          <h3 style="margin:0;font-size:16px;">إعدادات وتكامل Google Gemini API</h3>
        </div>
        <span class="status-badge ${hasKey ? 'st-done' : 'st-repair'}">
          ${hasKey ? 'تم ضبط المفتاح بنجاح' : 'غير مهيأ (بانتظار المفتاح)'}
        </span>
      </div>

      <p style="font-size:13px;color:var(--ink-secondary);line-height:1.6;margin-bottom:16px;">
        يدعم نظام ميكروتك ERP التكامل مع أحدث نماذج <b>Google Gemini</b> الرسمية. يُستخدم الذكاء الاصطناعي كمساعد وخبير تقني للفنيين لتشخيص الأعطال واقتراح المكونات البديلة ونقاط الفحص بالآفوميتر، وصياغة تقارير مقايسة التكلفة للعميل عبر واتساب.
      </p>

      <div style="display:grid;grid-template-columns:1fr;gap:14px;max-width:680px;">
        <!-- API Key Input -->
        <div class="field">
          <label style="font-weight:700;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <span>مفتاح Google Gemini API:</span>
            <a href="https://aistudio.google.com/apikey" target="_blank" style="font-size:11.5px;color:var(--primary);text-decoration:none;font-weight:600;">
              الحصول على مفتاح مجاني من Google AI Studio ↗
            </a>
          </label>
          <div style="display:flex;gap:6px;">
            <input type="password" id="geminiApiKeyInput" value="${escapeHtml(cfg.apiKey)}" placeholder="AIzaSy..." class="mono" style="flex:1;direction:ltr;font-size:13px;padding:8px 10px;">
            <button type="button" class="btn btn-ghost btn-sm" id="toggleApiKeyVisBtn" title="إظهار/إخفاء المفتاح">${getSvgIcon("eye", 13)}</button>
          </div>
          <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:4px;">
            يتم حفظ المفتاح بأمان في المتصفح ومزامنته مع إعدادات النظام.
          </div>
        </div>

        <!-- Model Selector -->
        <div class="field">
          <label style="font-weight:700;">النموذج الافتراضي (Model):</label>
          <select id="geminiModelSelect" style="font-size:13px;padding:8px 10px;">
            <option value="gemini-3.5-flash" ${cfg.model==='gemini-3.5-flash'?'selected':''}>gemini-3.5-flash (الموصى به - متوازن وفائق الدقة في التشخيص)</option>
            <option value="gemini-3.5-flash-lite" ${cfg.model==='gemini-3.5-flash-lite'?'selected':''}>gemini-3.5-flash-lite (فائق السرعة وخفيف جداً - استجابة فورية)</option>
            <option value="gemini-3.8-flash" ${cfg.model==='gemini-3.8-flash'?'selected':''}>gemini-3.8-flash (النموذج التجريبي الأحدث)</option>
            <option value="gemini-3.1-pro-preview" ${cfg.model==='gemini-3.1-pro-preview'?'selected':''}>gemini-3.1-pro-preview (تفكير تحليلي عميق للمخططات والأعطال المعقدة)</option>
          </select>
          <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:4px;">
            نماذج Google الرسمية المحدثة والمعتمدة.
          </div>
        </div>

        <!-- System Prompt Customization -->
        <div class="field">
          <label style="font-weight:700;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <span>التعليمات التوجيهية للنظام (System Instructions):</span>
            <button type="button" class="btn btn-xs btn-ghost" id="resetSystemPromptBtn" style="font-size:11px;">استعادة النص الافتراضي</button>
          </label>
          <textarea id="geminiSystemPromptInput" rows="3" style="font-size:12.5px;line-height:1.5;">${escapeHtml(cfg.systemInstruction)}</textarea>
          <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">
            تحدد هوية وأسلوب الذكاء الاصطناعي وخبرته في إلكترونيات ميكروتك.
          </div>
        </div>

        <!-- Test Connection Result Box -->
        <div id="testConnResultBox" style="display:none;padding:10px 14px;border-radius:8px;font-size:12.5px;margin-top:4px;"></div>

        <!-- Action Buttons -->
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;">
          <button type="button" class="btn btn-primary" id="saveAiSettingsBtn" style="background:#7c3aed;border-color:#7c3aed;font-weight:700;padding:8px 20px;">
            ${getSvgIcon("check", 14)} حفظ إعدادات الذكاء الاصطناعي
          </button>
          <button type="button" class="btn btn-ghost" id="testAiConnBtn" style="font-weight:700;display:inline-flex;align-items:center;gap:6px;">
            <span>${getSvgIcon("refresh", 13)}</span> اختبار الاتصال الآن
          </button>
        </div>
      </div>
    </div>

    <!-- Quick Guide Card -->
    <div class="card" style="margin-top:16px;">
      <h3 style="margin:0 0 10px 0;font-size:15px;display:flex;align-items:center;gap:6px;">
        <span>${getSvgIcon("info", 13)}</span> كيف تحصل على مفتاح Google Gemini API مجاناً؟
      </h3>
      <ol style="font-size:13px;color:var(--ink-secondary);line-height:1.8;padding-right:20px;margin:0;">
        <li>قم بزيارة <a href="https://aistudio.google.com/apikey" target="_blank" style="color:var(--primary);font-weight:700;">Google AI Studio ↗</a> وسجل الدخول بحساب Google الخاص بك.</li>
        <li>انقر على زر <b>"Create API key"</b>.</li>
        <li>انسخ المفتاح الذي يظهر لك وضعه في حقل المفتاح أعلاه ثم اضغط <b>"اختبار الاتصال الآن"</b> ثم <b>"حفظ"</b>.</li>
        <li>حسابك يتضمن حصة مجانية كريمة من Google تكفي لآلاف عمليات الفحص الشهرية لمركز الصيانة.</li>
      </ol>
    </div>
  `;

  attachSettingsQuickTabEvents(main);

  const keyInput = document.getElementById('geminiApiKeyInput');
  const visBtn = document.getElementById('toggleApiKeyVisBtn');
  if(visBtn && keyInput){
    visBtn.onclick = () => {
      keyInput.type = keyInput.type === 'password' ? 'text' : 'password';
    };
  }

  const resetPromptBtn = document.getElementById('resetSystemPromptBtn');
  if(resetPromptBtn){
    resetPromptBtn.onclick = () => {
      document.getElementById('geminiSystemPromptInput').value = DEFAULT_GEMINI_SETTINGS.systemInstruction;
    };
  }

  const testBtn = document.getElementById('testAiConnBtn');
  const resultBox = document.getElementById('testConnResultBox');
  if(testBtn){
    testBtn.onclick = async () => {
      const k = keyInput.value.trim();
      const m = document.getElementById('geminiModelSelect').value;
      testBtn.disabled = true;
      const origHtml = testBtn.innerHTML;
      testBtn.innerHTML = '<span>جاري الاختبار...</span>';
      resultBox.style.display = 'none';

      try {
        const res = await testGeminiConnection(k, m);
        resultBox.style.display = 'block';
        resultBox.style.background = 'rgba(16,185,129,0.1)';
        resultBox.style.border = '1px solid var(--green)';
        resultBox.style.color = '#047857';
        resultBox.innerHTML = `
          <div style="font-weight:700;display:flex;align-items:center;gap:6px;">${getSvgIcon("check", 14)} الاتصال ناجح ومستقر!</div>
          <div style="font-size:11.5px;margin-top:2px;">النموذج: <b>${escapeHtml(res.model || '')}</b> • زمن الاستجابة: <b>${escapeHtml(res.latencyMs)} مللي ثانية</b> • رد الذكاء: "${escapeHtml(res.reply)}"</div>
        `;
        showToast('تم التحقق من الاتصال بنجاح', 'success');
      } catch(err){
        resultBox.style.display = 'block';
        resultBox.style.background = 'rgba(239,68,68,0.1)';
        resultBox.style.border = '1px solid var(--red)';
        resultBox.style.color = '#b91c1c';
        resultBox.innerHTML = `
          <div style="font-weight:700;display:flex;align-items:center;gap:6px;">${getSvgIcon("alert", 14)} فشل الاتصال:</div>
          <div style="font-size:11.5px;margin-top:2px;">${escapeHtml(err.message || 'حدث خطأ في الاتصال')}</div>
        `;
        showToast('فشل اختبار الاتصال', 'error');
      } finally {
        testBtn.disabled = false;
        testBtn.innerHTML = origHtml;
      }
    };
  }

  const saveBtn = document.getElementById('saveAiSettingsBtn');
  if(saveBtn){
    saveBtn.onclick = async () => {
      const k = keyInput.value.trim();
      const m = document.getElementById('geminiModelSelect').value;
      const sys = document.getElementById('geminiSystemPromptInput').value.trim();

      const newSettings = {
        enabled: true,
        apiKey: k,
        model: m,
        temperature: 0.7,
        systemInstruction: sys || DEFAULT_GEMINI_SETTINGS.systemInstruction
      };

      if(!state.settings) state.settings = {};
      // Never persist plaintext Gemini API key in localStorage cache or public Settings sheet
      state.settings.gemini = {
        ...newSettings,
        apiKey: k
      };
      const diskSafeSettings = JSON.parse(JSON.stringify(state.settings));
      if (diskSafeSettings.gemini && diskSafeSettings.gemini.apiKey) {
        delete diskSafeSettings.gemini.apiKey;
      }
      setCache('settings', diskSafeSettings);
      if(k){
        sessionStorage.setItem('microtech_gemini_api_key', k);
      } else {
        sessionStorage.removeItem('microtech_gemini_api_key');
      }
      try { localStorage.removeItem('microtech_gemini_api_key'); } catch(e){ console.warn('[ai] failed to clear legacy key:', e); }

      saveBtn.disabled = true;
      saveBtn.innerHTML = 'جاري الحفظ...';

      try {
        // Persist non-secret Gemini config (model, temperature, systemInstruction) separately
        const publicConfig = {
          enabled: true,
          model: m,
          temperature: 0.7,
          systemInstruction: sys || DEFAULT_GEMINI_SETTINGS.systemInstruction
        };
        await saveSettingRemote('geminiConfig', JSON.stringify(publicConfig));

        // Route API key ONLY through secure backend saveGeminiKey (PropertiesService)
        let keyStoredRemotely = false;
        if(k && typeof apiPostDirect === 'function'){
          try {
            const keyRes = await apiPostDirect('saveGeminiKey', { apiKey: k }, 15000);
            if(keyRes && keyRes.ok){
              keyStoredRemotely = true;
              showToast('تم حفظ مفتاح Gemini بأمان على الخادم (PropertiesService)', 'success');
            } else {
              console.warn('[ai] saveGeminiKey backend unavailable/rejected:', keyRes && keyRes.error);
            }
          } catch(keyErr){
            console.warn('[ai] saveGeminiKey error:', keyErr);
          }
        }
        if(k && !keyStoredRemotely){
          showToast('تم حفظ المفتاح في جلسة المتصفح فقط (sessionStorage) — لم يتم إرساله لجدول الإعدادات العام لأن نقطة saveGeminiKey غير متوفرة', 'warning', 7000);
        } else if(!k){
          showToast('تم تحديث إعدادات الذكاء الاصطناعي بنجاح', 'success');
        }
      } catch(err){
        console.warn('[ai] save settings error:', err);
        showToast('تم حفظ الإعدادات محلياً فقط (تعذرت المزامنة السحابية)', 'warning', 5000);
      } finally {
        saveBtn.disabled = false;
        saveBtn.innerHTML = `${getSvgIcon("check", 14)} حفظ إعدادات الذكاء الاصطناعي`;
        renderAiSettings(main);
      }
    };
  }
}

/* ============================================================
   Universal Barcode Label Studio (استوديو طباعة الباركود الشامل)
   ============================================================ */