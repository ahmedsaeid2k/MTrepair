/* ============================================================
   Odoo 20 Non-Destructive Cashier PIN Lock & Fast User Switch
   Shortcut: Alt+L — preserves local cache & offline queue!
   ============================================================ */
(function initLockScreenModule() {
  function lockWorkspace() {
    if (!state || !state.user) return;
    state.isLocked = true;
    renderLockScreen();
  }

  function renderLockScreen() {
    const existing = document.getElementById('odooLockOverlay');
    if (existing) existing.remove();
    if (!state || !state.user) return;

    const shopName = (state.settings && state.settings.shopName) || 'ميكروERP';
    const qLen = (typeof getSyncQueue === 'function') ? getSyncQueue().length : 0;
    const vault = (typeof getAuthVault === 'function') ? getAuthVault() : {};
    const candidates = (state.users || []).filter(u => u && u.Name && String(u.Status || 'active').toLowerCase() !== 'disabled');
    if (!candidates.some(u => String(u.Name).toLowerCase() === String(state.user.name).toLowerCase())) {
      candidates.unshift({ Name: state.user.name, Role: state.user.role });
    }

    let selectedName = state.user.name;
    let enteredPin = '';
    let authMode = (vault[String(selectedName).toLowerCase()] && vault[String(selectedName).toLowerCase()].pinHash) ? 'pin' : 'password';

    const overlay = document.createElement('div');
    overlay.id = 'odooLockOverlay';
    overlay.className = 'lock-screen-overlay';

    const draw = () => {
      const selEntry = vault[String(selectedName).toLowerCase()];
      const hasPin = Boolean(selEntry && selEntry.pinHash);
      if (authMode === 'pin' && !hasPin) authMode = 'password';

      overlay.innerHTML = `
        <div class="lock-screen-card" role="dialog" aria-label="قفل الشاشة وتبديل الموظف">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <div style="width:40px;height:40px;border-radius:10px;background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;">${getSvgIcon('lock', 18)}</div>
              <div>
                <h3 style="margin:0;font-size:16px;font-weight:900;color:var(--ink);">الجلسة مقفلة</h3>
                <div style="font-size:11.5px;color:var(--ink-secondary);">${escapeHtml(shopName)}${qLen ? ` • ${qLen} عمليات محفوظة محلياً` : ''}</div>
              </div>
            </div>
            <span class="auth-health-badge tone-green">الكاش محفوظ</span>
          </div>

          <div>
            <div style="font-size:11.5px;font-weight:800;color:var(--ink-secondary);margin-bottom:6px;">اختر الموظف:</div>
            <div class="login-quick-chips">
              ${candidates.slice(0, 8).map(u => {
                const isSel = String(u.Name).toLowerCase() === String(selectedName).toLowerCase();
                return `
                  <button type="button" class="login-user-chip ${isSel ? 'active' : ''}" data-lock-user="${escapeHtml(u.Name)}">
                    <span class="login-user-chip-avatar">${escapeHtml(String(u.Name).slice(0, 2).toUpperCase())}</span>
                    <span>${escapeHtml(u.Name)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          ${authMode === 'pin' ? `
            <div>
              <div style="text-align:center;font-size:12px;font-weight:700;color:var(--ink-secondary);">أدخل رمز PIN لـ <b>${escapeHtml(selectedName)}</b></div>
              <div class="lock-pin-dots">
                ${[0,1,2,3,4,5].map(i => `<span class="lock-pin-dot ${i < enteredPin.length ? 'filled' : ''}"></span>`).join('')}
              </div>
              <div class="lock-pin-pad" style="margin-top:10px;">
                ${['1','2','3','4','5','6','7','8','9'].map(d => `<button type="button" class="lock-pin-key" data-pin-k="${d}">${d}</button>`).join('')}
                <button type="button" class="lock-pin-key" data-pin-k="back">⌫</button>
                <button type="button" class="lock-pin-key" data-pin-k="0">0</button>
                <button type="button" class="lock-pin-key primary" id="lockPinGoBtn">فتح</button>
              </div>
              <div style="text-align:center;margin-top:8px;">
                <button type="button" class="btn btn-ghost btn-xs" id="switchToPassModeBtn">استخدام كلمة المرور بدلاً من PIN</button>
              </div>
            </div>
          ` : `
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div class="field" style="margin:0;">
                <label>كلمة مرور <b>${escapeHtml(selectedName)}</b></label>
                <input type="password" id="lockPassInp" placeholder="أدخل كلمة المرور للفتح..." autofocus>
              </div>
              <button type="button" class="login-btn-submit" id="lockPassSubmitBtn">${getSvgIcon('unlock', 15)} فتح الجلسة</button>
              ${hasPin ? `<button type="button" class="btn btn-ghost btn-xs" id="switchToPinModeBtn">العودة لإدخال رمز PIN</button>` : ''}
            </div>
          `}

          <div id="lockErrBox" class="login-err-banner" style="margin:0;"></div>

          <div style="border-top:1px solid var(--line);padding-top:10px;display:flex;justify-content:center;">
            <button type="button" class="btn btn-ghost btn-xs" id="lockFullLogoutBtn" style="color:var(--red-text);">${getSvgIcon('logout', 13)} تسجيل خروج كامل ومسح البيانات المحلية</button>
          </div>
        </div>
      `;

      const errBox = overlay.querySelector('#lockErrBox');
      const showErr = (m) => { errBox.textContent = m; errBox.classList.add('visible'); };

      const finishUnlock = (targetUserObj) => {
        const prevName = state.user ? state.user.name : '';
        if (targetUserObj && String(targetUserObj.name || '').toLowerCase() !== String(prevName || '').toLowerCase()) {
          state.user = targetUserObj;
          if (typeof normalizeUserSections === 'function') normalizeUserSections(state.user);
          try { sessionStorage.setItem('microerp_session', JSON.stringify(state.user)); } catch (e) { console.warn('[lock] session save:', e); }
          if (typeof recordAuditLog === 'function') {
            recordAuditLog('تبديل مستخدم', 'الأمان', `تبديل سريع على الجهاز من (${prevName}) إلى (${state.user.name})`, '', 'success');
          }
        }
        state.isLocked = false;
        overlay.remove();
        document.removeEventListener('keydown', onPinKey);
        if (typeof render === 'function') render();
        if (typeof showToast === 'function') showToast(`مرحباً بعودتك، ${state.user.name}`, 'success', 2200);
      };

      const verifyPinNow = async () => {
        if (enteredPin.length < 4) { showErr('أدخل 4 أرقام على الأقل'); return; }
        const ok = (typeof verifyLocalUserPin === 'function') ? await verifyLocalUserPin(selectedName, enteredPin) : false;
        if (!ok) {
          enteredPin = '';
          draw();
          const eb = overlay.querySelector('#lockErrBox');
          if (eb) { eb.textContent = 'رمز PIN غير صحيح'; eb.classList.add('visible'); }
          return;
        }
        const vEntry = vault[String(selectedName).toLowerCase()];
        const isSameUser = String(selectedName).toLowerCase() === String(state.user.name).toLowerCase();
        if (isSameUser) {
          finishUnlock(state.user);
        } else {
          // Non-admin fast local switch; if switching to different user, mark token local until online login
          const targetRole = (vEntry && vEntry.role) || 'cashier';
          if (typeof clearAuthTokens === 'function') clearAuthTokens();
          finishUnlock({
            name: (vEntry && vEntry.name) || selectedName,
            role: targetRole,
            superuser: targetRole === 'admin' || Boolean(vEntry && vEntry.superuser),
            sections: (vEntry && vEntry.sections) || ['pos']
          });
        }
      };

      overlay.querySelectorAll('[data-lock-user]').forEach(btn => {
        btn.onclick = () => {
          selectedName = btn.dataset.lockUser;
          enteredPin = '';
          const v = vault[String(selectedName).toLowerCase()];
          authMode = (v && v.pinHash) ? 'pin' : 'password';
          draw();
        };
      });

      overlay.querySelectorAll('[data-pin-k]').forEach(btn => {
        btn.onclick = () => {
          const k = btn.dataset.pinK;
          if (k === 'back') enteredPin = enteredPin.slice(0, -1);
          else if (enteredPin.length < 6) enteredPin += k;
          draw();
        };
      });

      const pinGo = overlay.querySelector('#lockPinGoBtn');
      if (pinGo) pinGo.onclick = verifyPinNow;

      const toPass = overlay.querySelector('#switchToPassModeBtn');
      if (toPass) toPass.onclick = () => { authMode = 'password'; draw(); };
      const toPin = overlay.querySelector('#switchToPinModeBtn');
      if (toPin) toPin.onclick = () => { authMode = 'pin'; enteredPin = ''; draw(); };

      const passInp = overlay.querySelector('#lockPassInp');
      const passBtn = overlay.querySelector('#lockPassSubmitBtn');
      if (passBtn && passInp) {
        const doPassUnlock = async () => {
          const pw = passInp.value;
          if (!pw.trim()) { showErr('أدخل كلمة المرور'); return; }
          passBtn.disabled = true;
          passBtn.textContent = 'جارٍ التحقق...';
          try {
            const wasRem = Boolean(localStorage.getItem('microerp_session'));
            const res = await loginRemote(selectedName, pw, { rememberMe: wasRem });
            finishUnlock({
              name: res.name || selectedName,
              role: res.role || 'cashier',
              superuser: Boolean(res.superuser),
              Superuser: Boolean(res.superuser),
              sections: res.sections || ['pos']
            });
          } catch (err) {
            showErr(err.message || 'كلمة المرور غير صحيحة');
            passBtn.disabled = false;
            passBtn.innerHTML = `${getSvgIcon('unlock', 15)} فتح الجلسة`;
          }
        };
        passBtn.onclick = doPassUnlock;
        passInp.onkeydown = (e) => { if (e.key === 'Enter') doPassUnlock(); };
        setTimeout(() => passInp.focus(), 40);
      }

      const fullLogout = overlay.querySelector('#lockFullLogoutBtn');
      if (fullLogout) {
        fullLogout.onclick = () => {
          if (qLen > 0 && !confirm(`توجد ${qLen} عمليات غير مرفوعة في الطابور. هل تريد المتابعة لتسجيل الخروج الكامل؟`)) return;
          state.isLocked = false;
          overlay.remove();
          document.removeEventListener('keydown', onPinKey);
          if (typeof logout === 'function') logout();
        };
      }
    };

    const onPinKey = (e) => {
      if (authMode !== 'pin' || !document.getElementById('odooLockOverlay')) return;
      if (/^[0-9]$/.test(e.key) && enteredPin.length < 6) {
        enteredPin += e.key;
        draw();
      } else if (e.key === 'Backspace') {
        enteredPin = enteredPin.slice(0, -1);
        draw();
      } else if (e.key === 'Enter') {
        const go = overlay.querySelector('#lockPinGoBtn');
        if (go) go.click();
      }
    };

    document.addEventListener('keydown', onPinKey);
    draw();
    document.body.appendChild(overlay);
  }

  // Global Alt+L shortcut to lock screen instantly
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'l' || e.key === 'L' || e.code === 'KeyL')) {
        if (typeof state !== 'undefined' && state && state.user && !state.isLocked) {
          e.preventDefault();
          lockWorkspace();
        }
      }
    });
  }

  window.lockWorkspace = lockWorkspace;
  window.renderLockScreen = renderLockScreen;
})();
