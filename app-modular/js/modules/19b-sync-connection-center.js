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
    saveServiceVisit: 'زيارة صيانة كاميرات'
  };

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
      const q = (typeof getSyncQueue === 'function') ? getSyncQueue() : [];
      const pending = q.filter(i => i.status !== 'failed_terminal');
      const failed = q.filter(i => i.status === 'failed_terminal');
      const tok = (typeof getSessionToken === 'function') ? getSessionToken() : '';
      const isCloudSession = Boolean(tok && !String(tok).startsWith('offline_token_'));
      const isAdmin = Boolean(state.user && (state.user.role === 'admin' || state.user.superuser));
      const isLegacyGas = Number(meta.protocolVersion || 1) < 2 && meta.serverVersion;

      const connTone = !navigator.onLine ? 'amber' : (meta.urlStatus === 'drive_html' || meta.urlStatus === 'invalid_url' ? 'red' : 'green');
      const connLabel = !navigator.onLine ? 'غير متصل بالإنترنت' : (meta.urlStatus === 'drive_html' ? 'خطأ صلاحية Google Script' : (meta.urlStatus === 'connected' ? 'متصل بسحابة Google Sheets' : 'جاهز للفحص'));

      overlay.innerHTML = `
        <div class="odoo-bm-panel" role="dialog" aria-label="مركز حالة التزامن والاتصال" style="max-width:440px;">
          <div class="odoo-bm-head">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="color:var(--primary);display:inline-flex;">${getSvgIcon(navigator.onLine ? 'cloud' : 'cloudOff', 18)}</span>
              <div>
                <h3 style="margin:0;font-size:15px;font-weight:900;">مركز التزامن والربط السحابي</h3>
                <div style="font-size:11px;color:var(--ink-secondary);">حالة الاتصال بـ Google Sheets والجلسة الآمنة</div>
              </div>
            </div>
            <button type="button" class="btn btn-ghost btn-xs" id="closeSyncDrawerBtn" style="font-size:18px;line-height:1;">&times;</button>
          </div>

          <div class="odoo-bm-body" style="gap:12px;">
            <!-- Connection Summary Card -->
            <div class="sync-drawer-card">
              <div class="sync-drawer-kv">
                <span style="font-weight:800;color:var(--ink);">حالة الخادم</span>
                <span class="auth-health-badge tone-${connTone}">${connLabel}</span>
              </div>
              <div class="sync-drawer-kv">
                <span style="color:var(--ink-secondary);">آخر مزامنة ناجحة</span>
                <b class="mono" style="font-size:11.5px;">${formatRelativeAr(meta.lastSyncAt || meta.lastBootstrapAt)}</b>
              </div>
              <div class="sync-drawer-kv">
                <span style="color:var(--ink-secondary);">زمن الاستجابة (Ping)</span>
                <b class="mono" style="font-size:11.5px;">${meta.lastPingMs ? `${meta.lastPingMs} ms` : '—'}</b>
              </div>
              <div class="sync-drawer-kv">
                <span style="color:var(--ink-secondary);">إصدار خادم Google Script</span>
                <b class="mono" style="font-size:11.5px;">${escapeHtml(meta.serverVersion || 'غير مفحوص')}</b>
              </div>
              ${isLegacyGas && isAdmin ? `
                <div style="padding:8px 10px;border-radius:6px;background:var(--amber-bg);color:var(--amber-text);font-size:11.5px;line-height:1.5;font-weight:700;">
                  خادم Google Apps Script يعمل بإصدار قديم (${escapeHtml(meta.serverVersion)}). حدّث السكربت ثم اختر <b>Manage Deployments ← Edit ← New version</b> لتفعيل التشفير v2 والتجديد الصامت.
                </div>
              ` : ''}
              ${meta.usersSchemaStatus === 'mixed' && isAdmin ? `
                <div style="padding:8px 10px;border-radius:6px;background:var(--red-bg);color:var(--red-text);font-size:11.5px;line-height:1.5;font-weight:700;">
                  تم رصد كلمات مرور غير مشفّرة في ورقة <b>Users</b>. افتح Google Sheets وشغّل: <b>🔒 ميكروERP — الأمان ← فحص وترحيل جدول Users</b>.
                </div>
              ` : ''}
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
                <span class="mono" style="font-size:12px;font-weight:800;color:${failed.length ? 'var(--red)' : (pending.length ? 'var(--amber-text)' : 'var(--green-text)')};">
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
                          ${item.queuedBy ? `بواسطة: ${escapeHtml(item.queuedBy)} • ` : ''}${formatRelativeAr(item.timestamp)}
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
          </div>

          <div style="padding:12px 16px;border-top:1px solid var(--line);background:var(--paper3);display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-xs" id="drawerProbeBtn">${getSvgIcon('wifi', 12)} فحص الاتصال</button>
            <button type="button" class="btn btn-primary btn-xs" id="drawerPullCloudBtn">${getSvgIcon('download', 12)} سحب أحدث البيانات</button>
            ${isAdmin ? `<button type="button" class="btn btn-ghost btn-xs" id="drawerOpenSyncSettingsBtn" style="margin-right:auto;">إعدادات المزامنة</button>` : ''}
          </div>
        </div>
      `;

      const close = () => overlay.remove();
      overlay.querySelector('#closeSyncDrawerBtn').onclick = close;
      overlay.onclick = (e) => { if (e.target === overlay) close(); };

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
          if (typeof syncOfflineQueue === 'function') await syncOfflineQueue(true);
        };
      }

      const syncNowBtn = overlay.querySelector('#drawerSyncNowBtn');
      if (syncNowBtn) {
        syncNowBtn.onclick = async () => {
          syncNowBtn.disabled = true;
          await syncOfflineQueue(true);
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
  window.openUserAccountPopover = openUserAccountPopover;
  window.openChangeMyPasswordModal = openChangeMyPasswordModal;
  window.openSetMyPinModal = openSetMyPinModal;
  window.openGenerateRecoveryCodesModal = openGenerateRecoveryCodesModal;
  window.openEmergencyRecoveryModal = openEmergencyRecoveryModal;
})();
