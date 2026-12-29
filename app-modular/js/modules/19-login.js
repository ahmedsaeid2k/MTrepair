/* ---------------- Odoo 20 Split-Panel Login Screen ---------------- */
function loginScreen(){
  const shopName = (state.settings && state.settings.shopName) || 'ميكروERP';
  const rawLogo = (state.settings && state.settings.logoUrl) || '';
  const safeLogo = rawLogo
    ? (typeof safeImageUrl === 'function' ? safeImageUrl(rawLogo) : escapeHtml(rawLogo))
    : '';
  const isDark = state.theme === 'dark';
  const isOnline = navigator.onLine;
  const meta = (typeof getSyncMeta === 'function') ? getSyncMeta() : {};
  const pendingCount = (typeof getSyncQueue === 'function') ? getSyncQueue().length : 0;
  const lastSyncTxt = (meta.lastSyncAt || meta.lastBootstrapAt)
    ? new Date(meta.lastSyncAt || meta.lastBootstrapAt).toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })
    : 'لم تتم بعد';

  const quickUsers = (Array.isArray(state.users) ? state.users : [])
    .filter(u => u && u.Name && String(u.Status || 'active').toLowerCase() !== 'disabled')
    .slice(0, 6);

  return `
  <div class="login-canvas">
    <div class="login-topbar">
      <div id="loginNetStatus">
        ${isOnline ? `
          <span class="badge" style="background:var(--green-bg);color:var(--green-text);border:1px solid rgba(22,163,74,0.25);padding:5px 12px;border-radius:var(--radius-sm);font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:7px;">
            <span class="login-status-dot ok"></span>
            متصل بالشبكة
          </span>
        ` : `
          <span class="badge" style="background:var(--amber-bg);color:var(--amber-text);border:1px solid rgba(217,119,6,0.28);padding:5px 12px;border-radius:var(--radius-sm);font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:7px;">
            <span class="login-status-dot warn"></span>
            الوضع المحلي (أوفلاين)
          </span>
        `}
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <button type="button" class="btn btn-ghost" id="loginThemeToggle" style="border-radius:var(--radius-sm);padding:5px 12px;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:6px;background:var(--paper2);border:1px solid var(--line);cursor:pointer;">
          ${isDark ? `${getSvgIcon('sun', 14)} الوضع الفاتح` : `${getSvgIcon('moon', 14)} الوضع الليلي`}
        </button>
      </div>
    </div>

    <div class="login-split-card">
      <!-- Brand & Live Cloud Sync Status Panel (Right in RTL) -->
      <aside class="login-brand-panel">
        <div>
          <div class="login-brand-logo-wrap">
            ${safeLogo ? `<img src="${escapeHtml(safeLogo)}" alt="">` : getSvgIcon('logo', 26)}
          </div>
          <h1 class="login-brand-title">${escapeHtml(shopName)}</h1>
          <div class="login-brand-sub">
            نظام إدارة مراكز الصيانة، المبيعات، والمخازن المتصل بسحابة Google Sheets
          </div>
        </div>

        <div class="login-cloud-card" id="loginCloudStatusCard">
          <div class="login-cloud-row">
            <span class="login-cloud-status" id="loginCloudStateText">
              <span class="login-status-dot ${isOnline ? 'checking' : 'warn'}" id="loginCloudDot"></span>
              <span>${isOnline ? 'جارٍ فحص خادم Google Sheets...' : 'الوضع المحلي جاهز للعمل'}</span>
            </span>
            <button type="button" class="login-probe-btn" id="loginProbeCloudBtn" title="إعادة فحص الاتصال بالسحابة">
              ${getSvgIcon('refresh', 11)} فحص
            </button>
          </div>
          <div class="login-cloud-meta" id="loginCloudMetaLine">
            <span>آخر مزامنة: <b class="mono">${escapeHtml(lastSyncTxt)}</b></span>
            ${pendingCount > 0 ? `<span class="mono" style="background:rgba(251,191,36,0.22);color:#fef3c7;padding:1px 7px;border-radius:99px;">${pendingCount} عمليات معلقة</span>` : ''}
          </div>
          <div id="loginCloudHintLine" style="font-size:11px;color:rgba(255,255,255,0.85);display:none;line-height:1.5;"></div>
        </div>

        <div class="login-brand-foot">
          <span style="display:inline-flex;align-items:center;gap:5px;">${getSvgIcon('shieldCheck', 13)} تشفير كلمات مرور v2 + جلسات موقّعة</span>
          <span class="mono" style="opacity:0.85;">Odoo 20 UI</span>
        </div>
      </aside>

      <!-- Focused Login / Forced Password Change Panel (Left in RTL) -->
      <section class="login-form-panel" id="loginFormPanel">
        <h2 class="login-form-heading">تسجيل الدخول</h2>
        <div class="login-form-sub">أدخل اسم المستخدم وكلمة المرور للوصول إلى مساحة عملك</div>

        <!-- Rate Limiting / Lockout Banner -->
        <div class="login-lockout-banner" id="loginLockoutBanner">
          <div style="display:flex;align-items:center;gap:6px;">
            ${getSvgIcon('alert', 15)}
            <span>تم إيقاف المحاولات مؤقتاً لأسباب أمنية</span>
          </div>
          <div>يرجى الانتظار <span class="mono" id="lockoutTimerVal">30</span> ثانية قبل إعادة المحاولة.</div>
        </div>

        ${quickUsers.length > 0 ? `
          <div class="login-quick-users-wrap">
            <div style="font-size:11px;font-weight:800;color:var(--ink-secondary);">اختيار سريع للموظف:</div>
            <div class="login-quick-chips" id="loginQuickChips">
              ${quickUsers.map(u => `
                <button type="button" class="login-user-chip" data-quick-user="${escapeHtml(u.Name)}">
                  <span class="login-user-chip-avatar">${escapeHtml(String(u.Name).slice(0, 2).toUpperCase())}</span>
                  <span>${escapeHtml(u.Name)}</span>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div style="display:flex;flex-direction:column;gap:14px;">
          <div class="field" style="margin:0;">
            <label for="loginName" style="font-size:12px;font-weight:800;margin-bottom:6px;display:flex;align-items:center;gap:6px;color:var(--ink);">
              ${getSvgIcon('user', 14)}
              <span>اسم المستخدم</span>
            </label>
            <input id="loginName" placeholder="أدخل اسم المستخدم" autofocus autocomplete="username" style="padding:10px 12px;font-size:13.5px;border-radius:var(--radius-sm);">
          </div>

          <div class="field" style="margin:0;">
            <label for="loginPass" style="font-size:12px;font-weight:800;margin-bottom:6px;display:flex;align-items:center;gap:6px;color:var(--ink);">
              ${getSvgIcon('key', 14)}
              <span>كلمة المرور</span>
            </label>
            <div class="login-input-wrap">
              <input id="loginPass" type="password" placeholder="••••••••" autocomplete="current-password" style="padding:10px 12px;padding-left:40px;font-size:14px;border-radius:var(--radius-sm);">
              <button type="button" class="login-toggle-pass-btn" id="loginTogglePass" aria-label="إظهار أو إخفاء كلمة المرور" aria-pressed="false" title="إظهار / إخفاء كلمة المرور" tabindex="-1">${getSvgIcon('eye', 15)}</button>
            </div>
            <div class="login-caps-alert" id="loginCapsAlert">
              ${getSvgIcon('alert', 13)}
              <span id="loginCapsAlertText">زر Caps Lock مفعّل — انتبه لحالة الأحرف</span>
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;color:var(--ink-secondary);cursor:pointer;user-select:none;margin:0;">
              <input type="checkbox" id="loginRemember" style="width:15px;height:15px;accent-color:var(--primary);cursor:pointer;">
              <span>تذكرني على هذا الجهاز</span>
            </label>
            <button type="button" class="btn btn-ghost btn-xs" id="loginForgotBtn" style="font-size:11.5px;font-weight:700;color:var(--primary);padding:2px 6px;">نسيت كلمة المرور؟</button>
          </div>

          <button class="login-btn-submit" id="loginBtn" type="button">
            <span id="loginBtnIcon" style="display:inline-flex;align-items:center;">${getSvgIcon('lock', 15)}</span>
            <span id="loginBtnText">تسجيل الدخول للنظام</span>
            <span style="margin-right:auto;display:inline-flex;align-items:center;">${getSvgIcon('arrowLeft', 13)}</span>
          </button>

          <button type="button" class="btn btn-outline btn-sm" id="loginOfflineFallbackBtn" style="display:none;width:100%;font-weight:800;">
            ${getSvgIcon('cloudOff', 14)} الدخول بالوضع المحلي المحفوظ (أوفلاين)
          </button>
        </div>

        <div class="login-err-banner" id="loginErr"></div>
      </section>
    </div>
  </div>`;
}

function attachLogin(){
  let lockoutInterval = null;

  const checkLockout = () => {
    try {
      const lockoutUntil = parseInt(localStorage.getItem('microerp_lockout_until') || '0', 10);
      const banner = document.getElementById('loginLockoutBanner');
      const timerVal = document.getElementById('lockoutTimerVal');
      const btn = document.getElementById('loginBtn');
      const nameInput = document.getElementById('loginName');
      const passInput = document.getElementById('loginPass');

      if(lockoutUntil && Date.now() < lockoutUntil){
        const remaining = Math.ceil((lockoutUntil - Date.now()) / 1000);
        if(banner) banner.classList.add('visible');
        if(timerVal) timerVal.textContent = remaining;
        if(btn) btn.disabled = true;
        if(nameInput) nameInput.disabled = true;
        if(passInput) passInput.disabled = true;

        if(!lockoutInterval){
          lockoutInterval = setInterval(() => {
            const left = Math.ceil((lockoutUntil - Date.now()) / 1000);
            if(left <= 0){
              clearInterval(lockoutInterval);
              lockoutInterval = null;
              localStorage.removeItem('microerp_lockout_until');
              localStorage.setItem('microerp_failed_attempts', '0');
              if(banner) banner.classList.remove('visible');
              if(btn) btn.disabled = false;
              if(nameInput) nameInput.disabled = false;
              if(passInput) passInput.disabled = false;
            } else {
              if(timerVal) timerVal.textContent = left;
            }
          }, 1000);
        }
        return true;
      } else {
        if(lockoutInterval){
          clearInterval(lockoutInterval);
          lockoutInterval = null;
        }
        if(banner) banner.classList.remove('visible');
        if(btn) btn.disabled = false;
        if(nameInput) nameInput.disabled = false;
        if(passInput) passInput.disabled = false;
        return false;
      }
    } catch(e){
      return false;
    }
  };

  checkLockout();

  // Background live cloud probe (non-blocking — updates Brand Panel status & latency)
  const runCloudProbe = async () => {
    const stateText = document.getElementById('loginCloudStateText');
    const hintLine = document.getElementById('loginCloudHintLine');
    if (!navigator.onLine) {
      if (stateText) stateText.innerHTML = `<span class="login-status-dot warn"></span><span>الوضع المحلي جاهز (دون إنترنت)</span>`;
      if (hintLine) hintLine.style.display = 'none';
      return;
    }
    if (typeof probeServerConnection !== 'function') return;
    if (stateText) stateText.innerHTML = `<span class="login-status-dot checking"></span><span>جارٍ فحص اتصال Google Sheets...</span>`;
    const res = await probeServerConnection(null, { checkSchema: true });
    if (!document.getElementById('loginCloudStateText')) return;
    if (res.ok) {
      const ver = res.meta && res.meta.serverVersion ? `v${res.meta.serverVersion}` : '';
      stateText.innerHTML = `<span class="login-status-dot ok"></span><span>متصل بسحابة Google Sheets</span> <span class="mono" dir="ltr" style="unicode-bidi:isolate;white-space:nowrap;font-size:10.5px;opacity:0.85;">(${res.latencyMs}ms${ver ? ' • ' + ver : ''})</span>`;
      if (hintLine) {
        if (res.meta && res.meta.usersSchemaStatus === 'mixed') {
          hintLine.style.display = 'block';
          hintLine.textContent = 'تنبيه أمان: توجد كلمات مرور قديمة في جدول Users — بعد الدخول استخدم قائمة الأمان في Google Sheets للترحيل.';
        } else {
          hintLine.style.display = 'none';
        }
      }
    } else {
      stateText.innerHTML = `<span class="login-status-dot err"></span><span>تعذر الوصول لخادم Google Sheets</span>`;
      if (hintLine) {
        hintLine.style.display = 'block';
        hintLine.textContent = res.error || 'تأكد من اتصال الإنترنت أو إعدادات نشر Google Apps Script.';
      }
    }
  };
  runCloudProbe();

  const probeBtn = document.getElementById('loginProbeCloudBtn');
  if (probeBtn) probeBtn.onclick = runCloudProbe;

  // Quick-User Avatar Chips
  const nameInput = document.getElementById('loginName');
  const passInput = document.getElementById('loginPass');
  document.querySelectorAll('[data-quick-user]').forEach(chip => {
    chip.onclick = () => {
      document.querySelectorAll('[data-quick-user]').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      if (nameInput) nameInput.value = chip.dataset.quickUser;
      if (passInput) passInput.focus();
    };
  });

  // Password Visibility Toggle (flips eye <-> eyeOff & aria-pressed)
  const togglePassBtn = document.getElementById('loginTogglePass');
  if(togglePassBtn && passInput){
    togglePassBtn.onclick = (e) => {
      e.preventDefault();
      const show = passInput.type === 'password';
      passInput.type = show ? 'text' : 'password';
      togglePassBtn.setAttribute('aria-pressed', show ? 'true' : 'false');
      togglePassBtn.innerHTML = getSvgIcon(show ? 'eyeOff' : 'eye', 15);
      passInput.focus();
    };
  }

  // Caps Lock & Arabic-Indic Digits Detection
  const capsAlert = document.getElementById('loginCapsAlert');
  const capsText = document.getElementById('loginCapsAlertText');
  const checkInputAlerts = (e) => {
    if (!capsAlert || !capsText) return;
    const hasArabicDigits = passInput && /[\u0660-\u0669\u06F0-\u06F9]/.test(passInput.value);
    const isCaps = e && e.getModifierState ? e.getModifierState('CapsLock') : false;
    if (hasArabicDigits) {
      capsText.textContent = 'تنبّه: لوحة المفاتيح تكتب أرقاماً عربية (٠-٩) — تأكد من مطابقتها لكلمة المرور';
      capsAlert.classList.add('visible');
    } else if (isCaps) {
      capsText.textContent = 'زر Caps Lock مفعّل — انتبه لحالة الأحرف الكبيرة';
      capsAlert.classList.add('visible');
    } else {
      capsAlert.classList.remove('visible');
    }
  };
  if(passInput) {
    passInput.addEventListener('keyup', checkInputAlerts);
    passInput.addEventListener('keydown', checkInputAlerts);
    passInput.addEventListener('input', checkInputAlerts);
  }

  // Forgot Password / Emergency Admin Recovery
  const forgotBtn = document.getElementById('loginForgotBtn');
  if (forgotBtn) {
    forgotBtn.onclick = () => {
      if (typeof openEmergencyRecoveryModal === 'function') {
        openEmergencyRecoveryModal();
      } else {
        showToast('تواصل مع مدير النظام لإصدار كلمة مرور مؤقتة، أو استخدم قائمة الأمان في Google Sheets', 'info', 4500);
      }
    };
  }

  // Theme Toggle Button
  const themeToggle = document.getElementById('loginThemeToggle');
  if(themeToggle){
    themeToggle.onclick = () => {
      const nextTheme = (state.theme === 'dark') ? 'light' : 'dark';
      applyTheme(nextTheme);
      const app = document.getElementById('app');
      if(app) {
        if(window.__loginNetStatusHandler){
          window.removeEventListener('online', window.__loginNetStatusHandler);
          window.removeEventListener('offline', window.__loginNetStatusHandler);
          window.__loginNetStatusHandler = null;
        }
        if(lockoutInterval){
          clearInterval(lockoutInterval);
          lockoutInterval = null;
        }
        app.innerHTML = loginScreen();
        attachLogin();
      }
    };
  }

  // Live Network Status Listeners
  const updateNetStatus = () => {
    const statusContainer = document.getElementById('loginNetStatus');
    if(!statusContainer) return;
    if(navigator.onLine){
      statusContainer.innerHTML = `
        <span class="badge" style="background:var(--green-bg);color:var(--green-text);border:1px solid rgba(22,163,74,0.25);padding:5px 12px;border-radius:var(--radius-sm);font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:7px;">
          <span class="login-status-dot ok"></span>
          متصل بالشبكة
        </span>
      `;
      runCloudProbe();
    } else {
      statusContainer.innerHTML = `
        <span class="badge" style="background:var(--amber-bg);color:var(--amber-text);border:1px solid rgba(217,119,6,0.28);padding:5px 12px;border-radius:var(--radius-sm);font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:7px;">
          <span class="login-status-dot warn"></span>
          الوضع المحلي (أوفلاين)
        </span>
      `;
    }
  };
  if(window.__loginNetStatusHandler){
    window.removeEventListener('online', window.__loginNetStatusHandler);
    window.removeEventListener('offline', window.__loginNetStatusHandler);
  }
  window.__loginNetStatusHandler = updateNetStatus;
  window.addEventListener('online', updateNetStatus);
  window.addEventListener('offline', updateNetStatus);

  // Forced Password Change Step inside the same Odoo 20 Split Card
  const renderMustChangePasswordStep = (currentPassword, onComplete) => {
    const panel = document.getElementById('loginFormPanel');
    if (!panel) { onComplete(); return; }
    panel.innerHTML = `
      <h2 class="login-form-heading">تعيين كلمة مرور جديدة</h2>
      <div class="login-form-sub">لحماية حسابك (${escapeHtml(state.user.name)})، يرجى اختيار كلمة مرور شخصية قوية بدلاً من كلمة المرور المؤقتة.</div>
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div class="field" style="margin:0;">
          <label>كلمة المرور الجديدة (8 أحرف فأكثر) *</label>
          <input type="password" id="forceNewPassInp" autocomplete="new-password" placeholder="أدخل كلمة مرور قوية" autofocus>
          <div id="forcePwStrength"></div>
        </div>
        <div class="field" style="margin:0;">
          <label>تأكيد كلمة المرور الجديدة *</label>
          <input type="password" id="forceConfPassInp" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور">
        </div>
        <button type="button" class="login-btn-submit" id="forceSavePassBtn">${getSvgIcon('shieldCheck', 15)} حفظ الكلمة الجديدة والدخول</button>
        <div class="login-err-banner" id="forcePwErr" style="margin:0;"></div>
      </div>
    `;
    const nwInp = panel.querySelector('#forceNewPassInp');
    const cfInp = panel.querySelector('#forceConfPassInp');
    const stBox = panel.querySelector('#forcePwStrength');
    const errBox = panel.querySelector('#forcePwErr');
    const saveBtn = panel.querySelector('#forceSavePassBtn');

    if (nwInp && typeof evaluatePasswordStrength === 'function') {
      nwInp.oninput = () => {
        const st = evaluatePasswordStrength(nwInp.value, state.user.name);
        stBox.innerHTML = nwInp.value ? `
          <div class="pw-strength-wrap">
            <div class="pw-strength-bars">${[1,2,3,4].map(n => `<div class="pw-strength-seg ${n <= st.score ? 'tone-' + st.tone : ''}"></div>`).join('')}</div>
            <div style="font-size:11px;font-weight:700;color:var(--ink-secondary);">القوة: <b>${escapeHtml(st.label)}</b></div>
          </div>
        ` : '';
      };
    }

    saveBtn.onclick = async () => {
      errBox.classList.remove('visible');
      const nw = nwInp.value;
      const cf = cfInp.value;
      if (nw.trim().length < 6) {
        errBox.textContent = 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل';
        errBox.classList.add('visible');
        return;
      }
      if (nw !== cf) {
        errBox.textContent = 'كلمتا المرور غير متطابقتين';
        errBox.classList.add('visible');
        return;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = 'جارٍ التشفير والحفظ...';
      try {
        await changeOwnPasswordRemote(currentPassword, nw);
        showToast('تم تعيين كلمة المرور الجديدة وتأمين حسابك بنجاح', 'success', 3000);
        onComplete();
      } catch (err) {
        errBox.textContent = err.message || 'تعذر حفظ كلمة المرور الجديدة';
        errBox.classList.add('visible');
        saveBtn.disabled = false;
        saveBtn.innerHTML = `${getSvgIcon('shieldCheck', 15)} حفظ الكلمة الجديدة والدخول`;
      }
    };
  };

  // Login Submit Handler
  const doLogin = async (forceOfflineMode = false) => {
    if(checkLockout()) return;

    const btn = document.getElementById('loginBtn');
    const btnText = document.getElementById('loginBtnText');
    const btnIcon = document.getElementById('loginBtnIcon');
    const nameEl = document.getElementById('loginName');
    const passEl = document.getElementById('loginPass');
    const err = document.getElementById('loginErr');
    const offlineFallbackBtn = document.getElementById('loginOfflineFallbackBtn');

    const name = (nameEl ? nameEl.value : '').trim();
    const pass = (passEl ? passEl.value : '');
    const rememberCheckbox = document.getElementById('loginRemember');
    const rememberMe = rememberCheckbox ? Boolean(rememberCheckbox.checked) : false;

    if(err){
      err.textContent = '';
      err.classList.remove('visible');
    }
    if (offlineFallbackBtn) offlineFallbackBtn.style.display = 'none';

    if(!name || !pass.trim()){
      if(err){
        err.textContent = 'يرجى إدخال اسم المستخدم وكلمة المرور';
        err.classList.add('visible');
      }
      return;
    }

    if(btn){
      btn.disabled = true;
      if(btnText) btnText.textContent = forceOfflineMode ? 'جارٍ التحقق محلياً...' : 'جارٍ التحقق وتأمين الجلسة...';
      if(btnIcon) btnIcon.innerHTML = getSvgIcon('lock', 15);
    }

    try {
      const res = await loginRemote(name, pass, { rememberMe, forceOffline: forceOfflineMode });

      try {
        localStorage.removeItem('microerp_failed_attempts');
        localStorage.removeItem('microerp_lockout_until');
      } catch(e){ console.warn('[login] clear attempts:', e); }

      let sections;
      const allSecs = ['maintenance', 'pos', 'invoices', 'cameras', 'cameras_projects', 'cameras_visits', 'cameras_contracts', 'cashdrawer', 'daily', 'finance', 'inventory', 'barcode', 'audit', 'users', 'settings'];
      const effectiveRole = String(res.role || 'cashier').toLowerCase();
      const isSuper = effectiveRole === 'admin' || !!res.superuser || !!res.Superuser;

      if(effectiveRole === 'admin'){
        sections = allSecs;
      } else if(res.sections){
        sections = Array.isArray(res.sections) ? [...res.sections] : String(res.sections).split(',').map(s=>s.trim()).filter(Boolean);
      } else {
        sections = ['pos'];
      }
      sections = sections.filter(s => s !== 'settings' || effectiveRole === 'admin');
      if(!sections.length) sections = ['pos'];

      state.user = {
        id: res.id || '',
        name: res.name || name,
        role: effectiveRole,
        superuser: isSuper,
        Superuser: isSuper,
        sections: sections,
        mustChangePassword: Boolean(res.mustChangePassword),
        passwordState: res.passwordState || 'strong_pbkdf2',
        pinEnabled: Boolean(res.pinEnabled)
      };
      normalizeUserSections(state.user);

      try {
        sessionStorage.setItem('microerp_session', JSON.stringify(state.user));
        if(res.sessionToken){
          sessionStorage.setItem('microerp_session_token', res.sessionToken);
          state.sessionToken = res.sessionToken;
        }
        if (rememberMe) {
          localStorage.setItem('microerp_session', JSON.stringify(state.user));
          if(res.sessionToken) localStorage.setItem('microerp_session_token', res.sessionToken);
        } else {
          localStorage.removeItem('microerp_session');
          localStorage.removeItem('microerp_session_token');
          localStorage.removeItem('microerp_refresh_token');
        }
      } catch(e){ console.warn('[login] session persist:', e); }

      try {
        recordAuditLog('دخول', 'الأمان', `تسجيل دخول ناجح للمستخدم: ${state.user.name} (الدور: ${state.user.role})`, '', 'success');
      } catch(e){ console.warn('[login] audit:', e); }

      if(lockoutInterval){
        clearInterval(lockoutInterval);
        lockoutInterval = null;
      }
      if(window.__loginNetStatusHandler){
        window.removeEventListener('online', window.__loginNetStatusHandler);
        window.removeEventListener('offline', window.__loginNetStatusHandler);
        window.__loginNetStatusHandler = null;
      }

      const proceedToApp = async () => {
        if(res && res.isOffline){
          showToast('تم تسجيل الدخول بنجاح (الوضع المحلي — أوفلاين)', 'info');
        } else {
          showToast('تم تسجيل الدخول بنجاح وتوثيق الجلسة السحابية', 'success');
        }
        await init();
      };

      if (res && res.mustChangePassword && !res.isOffline && typeof changeOwnPasswordRemote === 'function') {
        renderMustChangePasswordStep(pass, proceedToApp);
      } else {
        await proceedToApp();
      }
    } catch(e){
      // NEVER increment lockout counter on network/timeout errors — ONLY on real auth failures!
      const isNetFail = Boolean(e && e.isNetworkError);
      let failedAttempts = 0;

      if (!isNetFail) {
        try {
          failedAttempts = parseInt(localStorage.getItem('microerp_failed_attempts') || '0', 10) + 1;
          localStorage.setItem('microerp_failed_attempts', String(failedAttempts));
          if(failedAttempts >= 5){
            const lockoutTime = Date.now() + 30000;
            localStorage.setItem('microerp_lockout_until', String(lockoutTime));
            recordAuditLog('أمان', 'الأمان', `تم قفل محاولات الدخول لمدة 30 ثانية لتكرار الأخطاء (${failedAttempts} محاولات)`, '', 'تحذير');
          } else {
            recordAuditLog('دخول', 'الأمان', `محاولة دخول فاشلة للمستخدم (${name}) - المحاولة ${failedAttempts} من 5`, '', 'فشل');
          }
        } catch(errLog){ console.warn('[login] attempt log:', errLog); }
      } else if (offlineFallbackBtn && typeof getAuthVault === 'function') {
        const vault = getAuthVault();
        if (vault[name.toLowerCase()]) {
          offlineFallbackBtn.style.display = 'inline-flex';
          offlineFallbackBtn.onclick = () => doLogin(true);
        }
      }

      if(err){
        if (failedAttempts >= 5) {
          err.textContent = 'تم استنفاد المحاولات المسموحة. تم إيقاف تسجيل الدخول مؤقتاً لمدة 30 ثانية.';
        } else if (isNetFail) {
          err.textContent = e.message || 'تعذر الوصول إلى خادم Google Sheets. تحقق من اتصال الإنترنت أو استخدم الدخول المحلي إن وُجد.';
        } else {
          const left = Math.max(0, 5 - failedAttempts);
          err.textContent = `${e.message || 'اسم المستخدم أو كلمة المرور غير صحيحة'}${left > 0 && failedAttempts > 0 ? ` (متبقٍ ${left} محاولات)` : ''}`;
        }
        err.classList.add('visible');
      }

      if(btn){
        btn.disabled = false;
        if(btnText) btnText.textContent = 'تسجيل الدخول للنظام';
        if(btnIcon) btnIcon.innerHTML = getSvgIcon('lock', 15);
      }

      checkLockout();
    }
  };

  const loginBtn = document.getElementById('loginBtn');
  if(loginBtn) loginBtn.onclick = () => doLogin(false);

  if(passInput) passInput.onkeydown = (e) => { if(e.key === 'Enter') doLogin(false); };
  if(nameInput) nameInput.onkeydown = (e) => { if(e.key === 'Enter') doLogin(false); };
}
