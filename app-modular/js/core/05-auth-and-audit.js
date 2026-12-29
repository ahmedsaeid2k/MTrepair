/* ---------------- User Management & Auth Engine ---------------- */
// Security: DEFAULT_USERS is a UI fallback schema only — passwords are intentionally blank.
// Real credentials are authenticated against the backend (when online) or verified via the local salted Auth Vault.
const DEFAULT_USERS = [
  { ID: 'usr_admin', Name: 'admin', Password: '', Role: 'admin', Superuser: true, Sections: 'maintenance,pos,invoices,cameras,cashdrawer,daily,finance,inventory,barcode,audit,users,settings', Notes: 'المدير العام للنظام' },
  { ID: 'usr_cashier', Name: 'كاشير 1', Password: '', Role: 'cashier', Superuser: false, Sections: 'pos,cashdrawer', Notes: 'كاشير مبيعات ونقطة بيع وحركة الدرج' },
  { ID: 'usr_tech', Name: 'فني صيانة', Password: '', Role: 'technician', Superuser: false, Sections: 'maintenance', Notes: 'فني صيانة واستلام أجهزة' },
  { ID: 'usr_accountant', Name: 'محاسب', Password: '', Role: 'accountant', Superuser: false, Sections: 'daily,cashdrawer,invoices,finance,inventory', Notes: 'إدارة الحسابات واليومية والمخزون' }
];

const AUTH_VAULT_KEY = 'microerp_auth_vault';

function getAuthVault() {
  try {
    const raw = localStorage.getItem(AUTH_VAULT_KEY);
    const vault = raw ? JSON.parse(raw) : {};
    let sanitized = false;
    if (vault && typeof vault === 'object') {
      for (const k in vault) {
        if (vault[k] && (vault[k]._cred || vault[k].serverHash)) {
          delete vault[k]._cred;
          delete vault[k].serverHash;
          sanitized = true;
        }
      }
      if (sanitized) saveAuthVault(vault);
    }
    return vault;
  } catch(e) {
    return {};
  }
}

function saveAuthVault(vault) {
  try {
    localStorage.setItem(AUTH_VAULT_KEY, JSON.stringify(vault || {}));
  } catch(e) {}
}

async function sha256Hex(str) {
  if (typeof crypto !== 'undefined' && crypto.subtle && crypto.subtle.digest) {
    const msgBuffer = new TextEncoder().encode(str);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return fallbackSha256(str);
}

function fallbackSha256(inputStr) {
  let ascii = unescape(encodeURIComponent(String(inputStr || '')));
  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  const lengthProperty = 'length';
  let i, j;
  let result = '';

  const words = [];
  const asciiBitLength = ascii[lengthProperty] * 8;
  let hash = [];
  const k = [];
  let primeCounter = 0;

  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while (ascii[lengthProperty] % 64 - 56) ascii += '\x00';
  for (i = 0; i < ascii[lengthProperty]; i++) {
    j = ascii.charCodeAt(i);
    words[i >> 2] |= j << ((3 - i) % 4) * 8;
  }
  words[words[lengthProperty]] = ((asciiBitLength / maxWord) | 0);
  words[words[lengthProperty]] = (asciiBitLength | 0);

  for (j = 0; j < words[lengthProperty];) {
    const w = words.slice(j, j += 16);
    const oldHash = hash;
    hash = hash.slice(0, 8);

    for (i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];

      const a = hash[0], e = hash[4];
      const temp1 = hash[7]
        + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
        + ((e & hash[5]) ^ ((~e) & hash[6]))
        + k[i]
        + (w[i] = (i < 16) ? w[i] : (
            w[i - 16]
            + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
            + w[i - 7]
            + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0
        );
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
        + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
    }

    for (i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (i = 0; i < 8; i++) {
    for (j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += ((b < 16) ? 0 : '') + b.toString(16);
    }
  }
  return result;
}

async function hashPasswordWithSalt(password, salt) {
  const s = salt || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36));
  let digest = String(password).trim() + ':' + s;
  for (let i = 0; i < 50; i++) {
    digest = await sha256Hex(digest);
  }
  return { hash: digest, salt: s };
}

async function verifyLocalPassword(password, vaultEntry) {
  if (!vaultEntry || !vaultEntry.hash) return false;
  const s = vaultEntry.salt || '';
  let digest = String(password).trim() + ':' + s;
  for (let i = 0; i < 50; i++) {
    digest = await sha256Hex(digest);
  }
  return digest === vaultEntry.hash;
}

// Security: strip passwords before persisting user list to localStorage
function sanitizeUsersForStorage(users) {
  return (users || []).map(u => {
    const safe = { ...u };
    delete safe.Password;
    delete safe.password;
    return safe;
  });
}

async function loadUsers(){
  let localUsers = getCache('users', null);
  if(!localUsers || !localUsers.length){
    try {
      const perm = localStorage.getItem('microerp_users_permanent');
      if(perm) localUsers = JSON.parse(perm);
    } catch(e){}
  }
  if(!localUsers || !localUsers.length){
    localUsers = [...DEFAULT_USERS];
  } else {
    // Ensure default admin exists
    if(!localUsers.some(u => u.Name && u.Name.toLowerCase() === 'admin')){
      localUsers.unshift(DEFAULT_USERS[0]);
    }
  }

  state.users = sanitizeUsersForStorage(localUsers);
  setCache('users', state.users);

  if(navigator.onLine){
    try {
      const rows = await apiGet('getUsers');
      if(rows && Array.isArray(rows) && rows.length > 0){
        rows.forEach(r => {
          if(!r || !r.Name) return;
          const idx = state.users.findIndex(u => (u.ID && u.ID === r.ID) || (u.Name && u.Name.toLowerCase() === r.Name.toLowerCase()));
          const sanitizedR = {
            ID: r.ID,
            Name: r.Name,
            Role: r.Role,
            Sections: r.Sections,
            Superuser: !!r.Superuser,
            Status: r.Status || 'active',
            PasswordState: r.PasswordState || '',
            MustChangePassword: !!r.MustChangePassword,
            LastLoginAt: r.LastLoginAt || '',
            PasswordChangedAt: r.PasswordChangedAt || '',
            Phone: r.Phone || '',
            PinEnabled: !!r.PinEnabled,
            Salary: Number(r.Salary || 0),
            PurchasesCreditLimit: Number(r.PurchasesCreditLimit || 0),
            Notes: r.Notes || ''
          };
          if(idx > -1){
            state.users[idx] = { ...state.users[idx], ...sanitizedR };
          } else {
            state.users.push(sanitizedR);
          }
        });
        state.users = sanitizeUsersForStorage(state.users);
        setCache('users', state.users);
        try { localStorage.setItem('microerp_users_permanent', JSON.stringify(state.users)); } catch(e){}
      }
    } catch(e){
      console.warn('getUsers cloud fetch error, keeping local users:', e);
    }
  }
  return state.users;
}

async function saveUserRemote(usr){
  const hasPasswordChange = Boolean(usr && usr.Password && String(usr.Password).trim());
  if (!navigator.onLine) {
    if (hasPasswordChange || !usr.ID) {
      throw new Error('إنشاء المستخدمين أو تغيير كلمات المرور يتطلب اتصالاً مباشراً بسحابة Google Sheets لحفظها بأمان');
    }
    throw new Error('تعديل بيانات المستخدمين يتطلب اتصالاً مباشراً بالسحابة');
  }
  if(!state.user) throw new Error('يجب تسجيل الدخول لحفظ بيانات المستخدمين');
  if(!usr.ID) usr.ID = 'usr_' + Date.now();
  if(!state.users) state.users = [];
  const prevUsers = state.users.map(u => ({ ...u }));

  // Commit to cloud FIRST so server rejection rolls back cleanly (never silently drift)
  const serverRes = await apiPostDirect('saveUser', { data: usr, role: state.user.role });
  const savedFromServer = (serverRes && serverRes.user) ? serverRes.user : usr;
  const merged = { ...usr, ...savedFromServer };
  delete merged.Password;
  delete merged.password;

  const idx = state.users.findIndex(u => (u.ID && u.ID === merged.ID) || (u.Name && u.Name.trim().toLowerCase() === merged.Name.trim().toLowerCase()));
  if(idx > -1) {
    state.users[idx] = { ...state.users[idx], ...merged };
  } else {
    state.users.push(merged);
  }
  state.users = sanitizeUsersForStorage(state.users);
  setCache('users', state.users);
  try { localStorage.setItem('microerp_users_permanent', JSON.stringify(state.users)); } catch(e){ console.warn('[saveUserRemote] permanent users persist failed:', e.message); }

  // If a password was provided, update local Auth Vault with salted hash (never serverHash)
  if(hasPasswordChange){
    try {
      const cleanPass = String(usr.Password).trim();
      const { hash, salt } = await hashPasswordWithSalt(cleanPass);
      const vault = getAuthVault();
      vault[merged.Name.trim().toLowerCase()] = {
        name: merged.Name.trim(),
        role: merged.Role || 'cashier',
        superuser: !!merged.Superuser,
        sections: merged.Sections,
        hash,
        salt,
        updatedAt: Date.now()
      };
      saveAuthVault(vault);
    } catch(vaultErr){
      console.warn('Failed to update local auth vault:', vaultErr);
    }
  }

  // If the saved user is currently active, update state.user live immediately
  if(state.user && state.user.name && state.user.name.trim().toLowerCase() === merged.Name.trim().toLowerCase()){
    state.user.role = merged.Role;
    state.user.superuser = !!merged.Superuser;
    state.user.Superuser = !!merged.Superuser;
    state.user.sections = Array.isArray(merged.Sections) ? [...merged.Sections] : String(merged.Sections||'').split(',').map(s=>s.trim()).filter(Boolean);
    normalizeUserSections(state.user);
    try { sessionStorage.setItem('microerp_session', JSON.stringify(state.user)); } catch(e){ console.warn('[saveUserRemote] session update:', e); }
  }
  void prevUsers;
  return merged;
}

async function deleteUserRemote(userId){
  if(!state.user) throw new Error('يجب تسجيل الدخول لحذف المستخدمين');
  const targetUser = state.users.find(u => u.ID === userId || u.Name === userId);
  const prevUsers = [...state.users];
  state.users = sanitizeUsersForStorage(state.users.filter(u => u.ID !== userId && u.Name !== userId));
  setCache('users', state.users);
  try { localStorage.setItem('microerp_users_permanent', JSON.stringify(state.users)); } catch(e){ console.warn('[deleteUserRemote] persist failed:', e.message); }
  try {
    const vault = getAuthVault();
    if(targetUser && targetUser.Name){
      delete vault[targetUser.Name.trim().toLowerCase()];
    } else {
      delete vault[String(userId).trim().toLowerCase()];
    }
    saveAuthVault(vault);
  } catch(e){ console.warn('[deleteUserRemote] vault cleanup failed:', e.message); }
  if(navigator.onLine){
    try {
      await apiPost('deleteUser', {id: userId, role: state.user.role});
    } catch(e){
      state.users = prevUsers;
      setCache('users', sanitizeUsersForStorage(state.users));
      throw e;
    }
  }
  return true;
}

/* ---------------- Audit & Authorization System (الرقابة وسجل العمليات وتصاريح الحذف) ---------------- */

function recordAuditLog(action, section, details, refId, status = 'success'){
  const log = {
    id: 'log_' + Date.now() + '_' + Math.floor(Math.random()*1000),
    timestamp: new Date().toISOString(),
    user: state.user ? state.user.name : 'نظام',
    role: state.user ? state.user.role : 'guest',
    action: action,
    section: section,
    details: details || '',
    refId: refId ? String(refId) : '',
    status: status
  };
  if(!Array.isArray(state.auditLogs)) state.auditLogs = [];
  state.auditLogs.unshift(log);
  if(state.auditLogs.length > 250) state.auditLogs = state.auditLogs.slice(0, 250);
  setCache('audit_logs', state.auditLogs);
  if(typeof safeLocalStorageSet === 'function') {
    safeLocalStorageSet('microerp_audit_logs', state.auditLogs);
  } else {
    try { localStorage.setItem('microerp_audit_logs', JSON.stringify(state.auditLogs)); } catch(e){}
  }
  // Persist all critical security, auth, deletion, override, and financial CRUD audit events to server
  const serverAuditActions = [
    'تسجيل دخول', 'تسجيل خروج', 'محاولة وصول غير مصرح', 'طلب تصريح مشرف',
    'اعتماد تصريح حذف', 'رفض تصريح حذف', 'موافقة على حذف', 'رفض طلب حذف',
    'طلب تصريح حذف', 'محاولة حذف فاشلة', 'محاولة تصريح فاشلة',
    'تصدير بيانات', 'تغيير كلمة المرور',
    'قيد يومية يدوي', 'عكس قيد يومية', 'حذف قيد يومية',
    'تحصيل دفعة مالية', 'حذف دفعة مالية',
    'فاتورة شراء', 'مرتجع مشتريات', 'اعتماد جرد مخزني',
    'حفظ صنف مخزن', 'تعديل رصيد صنف', 'مبيعات كاشير POS',
    'حفظ فاتورة', 'حذف فاتورة', 'حفظ مصروف', 'حذف مصروف',
    'صرف سلفة', 'سداد سلفة', 'مسير رواتب', 'حفظ مستخدم', 'حذف مستخدم',
    'تحويل مخزني', 'تعديل صلاحيات', 'استعادة نسخة احتياطية'
  ];
  if(serverAuditActions.includes(action)){
    try {
      apiPost('saveAuditLog', { data: log }).catch(e => {
        console.warn('[recordAuditLog] Remote audit sync failed:', e.message);
      });
    } catch(e){
      console.warn('[recordAuditLog] Remote audit dispatch error:', e.message);
    }
  }
  return log;
}

function pushLog(msg, section = 'general'){
  return recordAuditLog('تسجيل نشاط', section, String(msg || ''));
}

function getPendingAuthCountBadge(){
  const count = (state.authRequests || []).filter(r => r.status === 'pending').length;
  if(!count) return '';
  return `<span class="badge" style="background:#ef4444;color:#fff;border-radius:10px;padding:2px 7px;font-size:11px;font-weight:900;margin-right:6px;">${count}</span>`;
}

function playNotificationChime(){
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if(!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    // Pleasant iOS-style 2-tone ping
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12); // A5
    gain.gain.setValueAtTime(0.28, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.42);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.44);
  } catch(e){}
}

function updateNotificationBellBadge(){
  const count = (state.authRequests || []).filter(r => r.status === 'pending').length;
  document.querySelectorAll('.notification-bell-badge').forEach(b => {
    b.textContent = count;
    b.style.display = count > 0 ? 'inline-block' : 'none';
  });
}

function notifySupervisorNewAuthRequest(req){
  playNotificationChime();

  const existing = document.getElementById('supervisorAuthAlertBanner');
  if(existing) existing.remove();

  const banner = document.createElement('div');
  banner.id = 'supervisorAuthAlertBanner';
  banner.className = 'ios-floating-alert';
  banner.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;flex:1;">
      <div class="ios-alert-bell-pulse">${getSvgIcon('bell', 18)}</div>
      <div style="text-align:right;">
        <div style="font-weight:900;font-size:13.5px;color:var(--ink);display:flex;align-items:center;gap:6px;">
          <span>تنبيه إداري: طلب تصريح حذف جديد!</span>
          <span class="status-badge" style="background:#fee2e2;color:#b91c1c;border:1px solid #fecaca;font-size:10.5px;">مطلوب موافقة</span>
        </div>
        <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">
          الموظف: <b>${escapeHtml(req.reqUser)}</b> • العنصر: <b>${escapeHtml(req.entityType)} — ${escapeHtml(req.entityTitle)}</b>
        </div>
        <div style="font-size:11.5px;color:#b91c1c;margin-top:2px;font-weight:700;">
          السبب: "${escapeHtml(req.reason)}"
        </div>
      </div>
    </div>
    <div style="display:flex;gap:8px;align-items:center;">
      <button class="btn btn-sm btn-primary" id="openPendingAuthReqBtn" style="font-weight:900;padding:6px 14px;border-radius:10px;">
        مراجعة واعتماد الآن
      </button>
      <button class="btn btn-sm btn-ghost" id="dismissAuthBannerBtn" style="border-radius:10px;font-size:16px;line-height:1;">&times;</button>
    </div>
  `;

  document.body.appendChild(banner);

  banner.querySelector('#dismissAuthBannerBtn').onclick = ()=>banner.remove();
  banner.querySelector('#openPendingAuthReqBtn').onclick = ()=>{
    banner.remove();
    state.currentSection = 'audit';
    state.auditTab = 'requests';
    render();
  };

  setTimeout(()=>{
    if(document.getElementById('supervisorAuthAlertBanner')) {
      banner.remove();
    }
  }, 16000);

  updateNotificationBellBadge();
}

function openNotificationCenterModal(){
  const pending = (state.authRequests || []).filter(r => r.status === 'pending');
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.style.zIndex = '13000';

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:560px;max-height:85vh;overflow-y:auto;border-radius:22px;padding:24px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:12px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="ios-alert-bell-pulse" style="animation:none;width:36px;height:36px;">${getSvgIcon('bell', 18)}</div>
          <div>
            <h3 style="margin:0;font-size:16px;font-weight:900;">مركز الإشعارات وتصاريح الحذف</h3>
            <div style="font-size:11.5px;color:var(--ink-secondary);">${pending.length} طلبات معلقة بانتظار قرار الإدارة</div>
          </div>
        </div>
        <button class="btn btn-ghost btn-xs" id="closeNotifModalBtn" style="font-size:18px;line-height:1;">&times;</button>
      </div>

      ${pending.length === 0 ? `
        <div style="text-align:center;padding:32px 16px;color:var(--ink-secondary);">
          <div style="display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:50%;background:var(--paper3);color:var(--ink-secondary);margin-bottom:8px;">${getSvgIcon('check', 24)}</div>
          <div style="font-weight:800;font-size:14px;color:var(--ink);">لا توجد أي طلبات تصريح معلقة حالياً</div>
          <div style="font-size:12px;margin-top:2px;">كافة العمليات مؤمنة ومحدثة بالكامل</div>
        </div>
      ` : `
        <div style="display:flex;flex-direction:column;gap:12px;">
          ${pending.map(req => `
            <div class="card" style="border-right:4px solid #ef4444;padding:14px;background:var(--paper2);">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;">
                <div>
                  <div style="font-weight:800;font-size:13px;color:var(--ink);">${escapeHtml(req.action)}: <span style="color:#b91c1c;">${escapeHtml(req.entityType)} — ${escapeHtml(req.entityTitle)}</span></div>
                  <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">
                    الموظف: <b>${escapeHtml(req.reqUser)}</b> • ${new Date(req.timestamp).toLocaleTimeString('ar-EG', {hour:'2-digit', minute:'2-digit'})}
                  </div>
                  <div style="font-size:12px;background:var(--paper3);border-radius:6px;padding:6px 10px;margin-top:6px;color:var(--ink);">
                    السبب: "${escapeHtml(req.reason)}"
                  </div>
                </div>
                <div style="display:flex;gap:6px;align-items:center;">
                  <button class="btn btn-xs btn-green" data-notifapprove="${req.id}" style="font-weight:800;display:inline-flex;align-items:center;gap:4px;">${getSvgIcon('check', 12)} اعتماد</button>
                  <button class="btn btn-xs btn-red" data-notifreject="${req.id}" style="font-weight:800;display:inline-flex;align-items:center;gap:4px;">${getSvgIcon('x', 12)} رفض</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `}

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:18px;border-top:1px solid var(--line);padding-top:12px;">
        <button class="btn btn-sm btn-ghost" id="viewAllAuditCenterBtn" style="display:inline-flex;align-items:center;gap:6px;">${getSvgIcon('shield', 14)} فتح قسم الرقابة بالكامل</button>
        <button class="btn btn-sm btn-primary" id="closeNotifModalBtn2">إغلاق</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const close = ()=> overlay.remove();
  overlay.querySelector('#closeNotifModalBtn').onclick = close;
  overlay.querySelector('#closeNotifModalBtn2').onclick = close;

  overlay.querySelector('#viewAllAuditCenterBtn').onclick = ()=>{
    close();
    state.currentSection = 'audit';
    state.auditTab = 'requests';
    render();
  };

  overlay.querySelectorAll('[data-notifapprove]').forEach(btn => {
    btn.onclick = async ()=>{
      const rid = btn.dataset.notifapprove;
      const r = state.authRequests.find(x => x.id === rid);
      if(!r) return;
      btn.disabled = true;
      btn.textContent = 'جارٍ الاعتماد...';
      try {
        // Execute actual deletion first [U7]; fail loudly on unknown entityType
        if(r.entityType === 'صيانة' || r.entityType === 'إيصال صيانة'){
          await deleteReceiptRemote(r.entityId);
        } else if(r.entityType === 'فاتورة' || r.entityType === 'فاتورة ضريبية'){
          await deleteInvoiceRemote(r.entityId);
        } else if(r.entityType === 'صنف مخزن' || r.entityType === 'منتج'){
          await deleteItemRemote(r.entityId);
        } else if(r.entityType === 'قيد يومية' || r.entityType === 'حركة مالية'){
          await deleteJournalEntryRemote(r.entityId);
        } else if(r.entityType === 'دفعة' || r.entityType === 'دفعة مالية'){
          await deletePaymentRemote(r.entityId);
        } else if(r.entityType === 'مصروف'){
          await deleteExpenseRemote(r.entityId);
        } else if(r.entityType === 'مستخدم'){
          await deleteUserRemote(r.entityId);
        } else {
          throw new Error(`نوع العنصر غير مدعوم للحذف التلقائي: (${r.entityType})`);
        }

        // Only mark approved and write audit log after execution succeeds
        r.status = 'approved';
        r.resolvedAt = new Date().toISOString();
        r.resolvedBy = state.user ? state.user.name : 'المدير العام';
        setCache('auth_requests', state.authRequests);
        try { localStorage.setItem('microerp_auth_requests', JSON.stringify(state.authRequests)); } catch(e){}
        recordAuditLog('موافقة على حذف', r.entityType, `تم اعتماد طلب الحذف لـ (${r.entityTitle}) بناء على طلب (${r.reqUser})`, r.entityId, 'معتمد');

        showToast(`تمت الموافقة وحذف (${r.entityTitle}) بنجاح`, 'success');
        close();
        render();
      } catch(err){
        showToast('تعذر التنفيذ: ' + err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'موافقة';
      }
    };
  });

  overlay.querySelectorAll('[data-notifreject]').forEach(btn => {
    btn.onclick = ()=>{
      const rid = btn.dataset.notifreject;
      const r = state.authRequests.find(x => x.id === rid);
      if(!r) return;
      r.status = 'rejected';
      r.resolvedAt = new Date().toISOString();
      r.resolvedBy = state.user ? state.user.name : 'المدير العام';
      setCache('auth_requests', state.authRequests);
      try { localStorage.setItem('microerp_auth_requests', JSON.stringify(state.authRequests)); } catch(e){}
      recordAuditLog('رفض طلب حذف', r.entityType, `تم رفض طلب حذف (${r.entityTitle}) المقدم من (${r.reqUser})`, r.entityId, 'مرفوض');
      showToast('تم رفض طلب الحذف بنجاح', 'info');
      close();
      render();
    };
  });
}

async function verifySupervisorPinWithToken(pass, targetAction, targetId){
  const clean = String(pass||'').trim();
  if(!clean) return null;

  // 1. If online, verify directly with server and fail closed on rejection/error
  if(navigator.onLine){
    try {
      const payload = { pin: clean };
      if (targetAction) payload.targetAction = targetAction;
      if (targetId != null && targetId !== '') payload.targetId = String(targetId);
      const res = await apiPostDirect('verifySupervisorPin', payload, 15000);
      if(res && res.valid && res.adminName){
        return {
          adminName: res.adminName,
          supervisorAuthToken: res.supervisorAuthToken || ''
        };
      }
    } catch(e) {
      console.warn('Supervisor PIN remote verification failed:', e.message);
    }
    return null;
  }

  // 2. Offline-only fallback: verify strictly against salted admin/superuser entries in local Auth Vault
  try {
    const vault = getAuthVault();
    for (const uname in vault) {
      const u = vault[uname];
      if (u && (u.role === 'admin' || u.superuser)) {
        const isMatch = await verifyLocalPassword(clean, u);
        if (isMatch) {
          return {
            adminName: u.name || uname,
            supervisorAuthToken: ''
          };
        }
      }
    }
  } catch(e){}

  return null;
}

async function verifySupervisorPin(pass, targetAction, targetId){
  const res = await verifySupervisorPinWithToken(pass, targetAction, targetId);
  return res ? res.adminName : null;
}

/**
 * نافذة طلب موافقة وتصريح المشرف للعمليات المالية الحساسة (خصم استثنائي، بيع بأقل من التكلفة...)
 * تعيد كائن Promise: { approved: true, adminName, supervisorAuthToken } أو { approved: false }
 */
function promptSupervisorApproval({ action, targetAction, targetId, reason, details }){
  return new Promise((resolve) => {
    const currentUser = state.user || { name: 'مستخدم', role: 'staff' };
    const isSuperuser = currentUser.role === 'admin' || !!currentUser.superuser || !!currentUser.Superuser;
    if(isSuperuser){
      openConfirmModal({
        title: 'تأكيد إداري مباشر',
        message: `${action}\n${details || reason || ''}\n\nهل تؤكد الموافقة والمتابعة؟`,
        confirmText: 'تأكيد ومتابعة',
        confirmClass: 'btn-primary',
        icon: 'check',
        onConfirm: () => {
          recordAuditLog(action, 'رقابة مالية', `${action}: ${details || reason || ''} - تم الاعتماد مباشرة بواسطة المدير (${currentUser.name})`, '');
          resolve({ approved: true, adminName: currentUser.name, supervisorAuthToken: '' });
        },
        onCancel: () => resolve({ approved: false })
      });
      return;
    }

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '13000';
    overlay.innerHTML = `
      <div class="modal-content" style="max-width:460px;border:1px solid #fde68a;padding:22px;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,0.3);">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <div style="width:36px;height:36px;border-radius:50%;background:rgba(245,158,11,0.15);color:var(--amber);display:flex;align-items:center;justify-content:center;font-size:18px;">🔑</div>
            <div>
              <h3 style="margin:0;font-size:16px;color:#b45309;">تصريح مشرف مطلوب</h3>
              <div style="font-size:11px;color:var(--ink-secondary);">${escapeHtml(action)}</div>
            </div>
          </div>
          <button class="btn btn-ghost btn-xs" id="closeSupervisorApprovalModal" style="font-size:18px;line-height:1;">&times;</button>
        </div>

        <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px;margin-bottom:14px;font-size:12.5px;color:#92400e;line-height:1.5;">
          <b>تفاصيل العملية:</b> ${escapeHtml(details || reason || action)}
          <div style="margin-top:4px;font-size:11.5px;color:var(--ink-secondary);">الموظف الحالي: <b>${escapeHtml(currentUser.name)}</b></div>
        </div>

        <div class="field" style="margin-bottom:16px;">
          <label style="font-size:12.5px;font-weight:700;">كلمة مرور المدير العام أو المشرف *</label>
          <input id="supervisorApprovalPinInp" type="password" placeholder="أدخل كلمة مرور المشرف للتصريح..." style="font-size:14px;">
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn btn-ghost btn-sm" id="cancelSupervisorApprovalBtn">إلغاء</button>
          <button class="btn btn-primary btn-sm" id="confirmSupervisorApprovalBtn" style="font-weight:800;">اعتماد ومتابعة ↩️</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const closeOverlay = () => {
      overlay.remove();
      resolve({ approved: false });
    };

    overlay.querySelector('#closeSupervisorApprovalModal').onclick = closeOverlay;
    overlay.querySelector('#cancelSupervisorApprovalBtn').onclick = closeOverlay;

    const pinInp = overlay.querySelector('#supervisorApprovalPinInp');
    setTimeout(() => pinInp && pinInp.focus(), 50);

    const confirmBtn = overlay.querySelector('#confirmSupervisorApprovalBtn');
    const doVerify = async () => {
      const pin = pinInp.value.trim();
      if(!pin){
        showToast('يرجى إدخال كلمة مرور المشرف أو المدير', 'error');
        pinInp.focus();
        return;
      }
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'جارٍ التحقق...';
      try {
        const res = await verifySupervisorPinWithToken(pin, targetAction, targetId);
        if(!res || !res.adminName){
          showToast('كلمة مرور المشرف غير صحيحة! تم رفض التصريح', 'error');
          recordAuditLog('محاولة تصريح فاشلة', 'رقابة مالية', `محاولة تصريح غير مصرح بها لـ (${action}) من الموظف (${currentUser.name}) - كلمة سر خاطئة`, '');
          pinInp.value = '';
          pinInp.focus();
          confirmBtn.disabled = false;
          confirmBtn.textContent = 'اعتماد ومتابعة ↩️';
          return;
        }

        const adminName = res.adminName;
        recordAuditLog(action, 'رقابة مالية', `${action}: ${details || reason || ''} - تم الاعتماد بواسطة المشرف (${adminName}) للموظف (${currentUser.name})`, '');
        overlay.remove();
        showToast(`تم اعتماد التصريح بنجاح بواسطة (${adminName})`, 'success');
        resolve({ approved: true, adminName, supervisorAuthToken: res.supervisorAuthToken || '' });
      } catch(e) {
        showToast('تعذر الاتصال للتحقق من كلمة المرور', 'error');
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'اعتماد ومتابعة ↩️';
      }
    };

    confirmBtn.onclick = doVerify;
    pinInp.onkeydown = (e) => { if(e.key === 'Enter') doVerify(); };
  });
}
window.promptSupervisorApproval = promptSupervisorApproval;

/**
 * دالة طلب تصريح الحذف أو الإجراء الحساس
 * إذا كان المستخدم مدير عام -> تأكيد مباشر وتسجيل في سجل الرقابة
 * إذا كان موظف -> إظهار نافذة التصريح الفوري بكلمة سر المدير أو إرسال طلب للإدارة
 */
function requestAdminAuthorization({ action, entityType, entityId, entityTitle, onApproved, onCancel }){
  const currentUser = state.user || { name: 'مستخدم', role: 'staff' };

  // 1. إذا كان المستخدم الحالي مدير عام (Admin) أو لديه صلاحية Superuser (الحذف المباشر بدون إذن)
  const isSuperuser = currentUser.role === 'admin' || !!currentUser.superuser || !!currentUser.Superuser;
  if(isSuperuser){
    openConfirmModal({
      title: 'تأكيد إداري مباشر',
      message: `هل أنت متأكد من رغبتك في ${action} (${entityTitle})؟\nسيتم توثيق هذه العملية في سجل الرقابة والتدقيق.`,
      confirmText: `تأكيد ${action}`,
      confirmClass: 'btn-danger',
      icon: 'alertTriangle',
      onConfirm: () => {
        recordAuditLog(action, entityType, `تم الإجراء مباشرة بواسطة المستخدم المصرح له (${currentUser.name}) [Superuser]`, entityId, 'معتمد');
        onApproved(currentUser.name);
      },
      onCancel: () => {
        if(typeof onCancel === 'function') onCancel();
      }
    });
    return;
  }

  // 2. إذا كان المستخدم لا يمتلك صلاحية Superuser -> إظهار نافذة تصريح المدير
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.style.zIndex = '12000';

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:490px;border-top:4px solid #ef4444;padding:22px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:rgba(239,68,68,0.1);color:var(--red);flex-shrink:0;">${getSvgIcon('lock', 20)}</div>
          <div>
            <h3 style="margin:0;font-size:16px;color:#b91c1c;">تصريح حذف مطلوب من الإدارة</h3>
            <div style="font-size:11px;color:#dc2626;font-weight:700;">بدون صلاحية Superuser (موافقة المدير مطلوبة)</div>
          </div>
        </div>
        <button class="btn btn-ghost btn-xs" id="closeAuthModal" style="font-size:18px;line-height:1;">&times;</button>
      </div>

      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:12px;margin-bottom:14px;font-size:12.5px;color:#991b1b;line-height:1.5;">
        <b>تنبيه الأمان والرقابة:</b> هذا الحساب لا يمتلك <b>صلاحية Superuser (الحذف والتعديل المباشر)</b>. لحماية البيانات والمحاسبة، يلزم إدخال رمز المشرف أو إرسال طلب اعتماد فوري لمدير النظام.
        <div style="margin-top:6px;color:var(--ink);">
          العنصر المطلوب حذفه: <b style="color:#b91c1c;">${escapeHtml(entityType)} — ${escapeHtml(entityTitle)}</b>
        </div>
        <div style="margin-top:2px;font-size:11.5px;color:var(--ink-secondary);">الموظف مقدم الطلب: <b>${escapeHtml(currentUser.name)}</b></div>
      </div>

      <!-- Tab Switcher -->
      <div class="chip-group" style="margin-bottom:14px;">
        <div class="chip sel" id="authTabPinBtn" style="flex:1;justify-content:center;font-weight:700;display:inline-flex;align-items:center;gap:6px;">${getSvgIcon('key', 14)} تصريح فوري بالمحل</div>
        <div class="chip" id="authTabReqBtn" style="flex:1;justify-content:center;font-weight:700;display:inline-flex;align-items:center;gap:6px;">${getSvgIcon('send', 14)} إرسال طلب للإدارة</div>
      </div>

      <!-- Mode 1: Instant Supervisor PIN / Password -->
      <div id="authModePin">
        <div class="field">
          <label style="font-size:12.5px;font-weight:700;">كلمة مرور المدير العام أو المشرف</label>
          <input id="supervisorPasswordInp" type="password" placeholder="أدخل كلمة مرور المدير للتصريح الفوري..." style="font-size:14px;">
          <div style="font-size:11px;color:var(--ink-secondary);margin-top:4px;">يمكن للمدير كتابة كلمة المرور فورياً للاعتماد المباشر.</div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button class="btn btn-ghost btn-sm" id="cancelAuthPinBtn">إلغاء</button>
          <button class="btn btn-red btn-sm" id="confirmSupervisorPinBtn" style="font-weight:800;display:inline-flex;align-items:center;gap:6px;">${getSvgIcon('lock', 14)} اعتماد وتنفيذ الحذف</button>
        </div>
      </div>

      <!-- Mode 2: Submit Request for Admin Review -->
      <div id="authModeReq" style="display:none;">
        <div class="field">
          <label style="font-size:12.5px;font-weight:700;">سبب طلب الحذف (إلزامي للإدارة)</label>
          <textarea id="authRequestReasonInp" rows="3" placeholder="اكتب سبب طلب حذف هذا العنصر بالتفصيل..." style="font-size:13px;"></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button class="btn btn-ghost btn-sm" id="cancelAuthReqBtn">إلغاء</button>
          <button class="btn btn-primary btn-sm" id="sendAuthRequestBtn" style="font-weight:800;display:inline-flex;align-items:center;gap:6px;">${getSvgIcon('send', 14)} إرسال الطلب للإدارة</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = ()=> overlay.remove();
  overlay.querySelector('#closeAuthModal').onclick = close;
  overlay.querySelector('#cancelAuthPinBtn').onclick = close;
  overlay.querySelector('#cancelAuthReqBtn').onclick = close;

  const pinTab = overlay.querySelector('#authTabPinBtn');
  const reqTab = overlay.querySelector('#authTabReqBtn');
  const modePin = overlay.querySelector('#authModePin');
  const modeReq = overlay.querySelector('#authModeReq');

  pinTab.onclick = ()=>{
    pinTab.classList.add('sel');
    reqTab.classList.remove('sel');
    modePin.style.display = 'block';
    modeReq.style.display = 'none';
  };
  reqTab.onclick = ()=>{
    reqTab.classList.add('sel');
    pinTab.classList.remove('sel');
    modePin.style.display = 'none';
    modeReq.style.display = 'block';
  };

  // 1. Submit Supervisor Password
  overlay.querySelector('#confirmSupervisorPinBtn').onclick = async ()=>{
    const btn = overlay.querySelector('#confirmSupervisorPinBtn');
    const passInp = overlay.querySelector('#supervisorPasswordInp');
    const pass = passInp.value;
    if(!pass.trim()){
      showToast('يرجى إدخال كلمة مرور المشرف أو المدير', 'error');
      passInp.focus();
      return;
    }

    btn.disabled = true;
    const oldBtnText = btn.innerHTML;
    btn.innerHTML = 'جارٍ التحقق...';

    try {
      const authRes = await verifySupervisorPinWithToken(pass, action, entityId);
      if(!authRes || !authRes.adminName){
        showToast('كلمة مرور المدير غير صحيحة! تم رفض التصريح', 'error');
        recordAuditLog('محاولة حذف فاشلة', entityType, `محاولة حذف غير مصرح بها لـ (${entityTitle}) من الموظف (${currentUser.name}) - كلمة سر خاطئة`, entityId, 'مرفوض');
        passInp.value = '';
        passInp.focus();
        btn.disabled = false;
        btn.innerHTML = oldBtnText;
        return;
      }

      const adminName = authRes.adminName;
      recordAuditLog(action, entityType, `تم التصريح الفوري من المشرف (${adminName}) للموظف (${currentUser.name})`, entityId, 'بتصريح فوري');
      close();
      showToast(`تم التصريح بنجاح بواسطة (${adminName})`, 'success');
      onApproved(adminName, authRes.supervisorAuthToken || '');
    } catch(err) {
      showToast('حدث خطأ أثناء الاتصال بالخادم للتحقق من التصريح', 'error');
      btn.disabled = false;
      btn.innerHTML = oldBtnText;
    }
  };

  // 2. Send Authorization Request to Admin Box
  overlay.querySelector('#sendAuthRequestBtn').onclick = async ()=>{
    const reason = overlay.querySelector('#authRequestReasonInp').value.trim();
    if(!reason){
      showToast('يرجى ذكر سبب طلب الحذف للإدارة', 'error');
      overlay.querySelector('#authRequestReasonInp').focus();
      return;
    }

    const reqObj = {
      id: 'req_' + Date.now(),
      timestamp: new Date().toISOString(),
      reqUser: currentUser.name,
      action: action,
      entityType: entityType,
      entityId: entityId,
      entityTitle: entityTitle,
      reason: reason,
      status: 'pending'
    };

    if(!Array.isArray(state.authRequests)) state.authRequests = [];
    state.authRequests.unshift(reqObj);
    setCache('auth_requests', state.authRequests);
    try { localStorage.setItem('microerp_auth_requests', JSON.stringify(state.authRequests)); } catch(e){}

    recordAuditLog('طلب تصريح حذف', entityType, `الموظف (${currentUser.name}) أرسل طلب حذف (${entityTitle}) - السبب: ${reason}`, entityId, 'بانتظار الموافقة');

    try {
      apiPost('saveAuthRequest', { data: reqObj }).catch(e => {
        console.warn('[requestAdminAuthorization] Failed to sync auth request:', e.message);
        if (typeof showToast === 'function') showToast('تم حفظ طلب التصريح محلياً فقط — تعذر إرساله للسحابة', 'warning');
      });
    } catch(e){
      console.warn('[requestAdminAuthorization] Dispatch error:', e.message);
    }

    close();
    showToast('تم إرسال طلب تصريح الحذف للإدارة بنجاح، وستتم مراجعته من قسم الرقابة', 'info');
    notifySupervisorNewAuthRequest(reqObj);
  };
}

async function loginRemote(name, password, opts){
  const options = opts || {};
  const cleanName = String(name||'').trim();
  const cleanPass = String(password||'');
  const trimmedPass = cleanPass.trim();

  if(!cleanName || !trimmedPass){
    const valErr = new Error('يرجى إدخال اسم المستخدم وكلمة المرور');
    valErr.isValidationError = true;
    throw valErr;
  }

  const getEffectiveSections = (userRec, fallback) => {
    if(!userRec) return fallback || ['pos'];
    const r = userRec.Role || userRec.role;
    if(r === 'admin'){
      return ['maintenance', 'pos', 'invoices', 'cameras', 'cameras_projects', 'cameras_visits', 'cameras_contracts', 'cashdrawer', 'daily', 'finance', 'inventory', 'barcode', 'audit', 'users', 'settings'];
    }
    const raw = userRec.Sections || userRec.sections || fallback;
    const arr = Array.isArray(raw) ? raw : String(raw||'').split(',').map(s=>s.trim()).filter(Boolean);
    return arr.length ? arr : ['pos'];
  };

  const remEl = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('loginRemember') : null;
  const shouldRemember = options.rememberMe !== undefined ? Boolean(options.rememberMe) : (remEl ? Boolean(remEl.checked) : true);

  let remoteSuccess = false;
  let remoteRes = null;
  let remoteError = null;

  // 1. If online (and not explicitly requesting offline vault login), authenticate against GAS backend
  if(navigator.onLine && !options.forceOffline){
    try {
      const devId = (typeof getDeviceId === 'function') ? getDeviceId() : 'web';
      const res = await apiPostDirect('login', {
        name: cleanName,
        password: cleanPass,
        rememberMe: shouldRemember,
        deviceId: devId
      }, options.timeoutMs || 25000);
      if(res && !res.error && res.name && res.name.toLowerCase() === cleanName.toLowerCase()){
        remoteSuccess = true;
        remoteRes = res;
      } else if(res && res.error){
        remoteError = res.error;
      }
    } catch(netErr){
      if (netErr && (netErr.isServerError || (netErr.statusCode && netErr.statusCode >= 400))) {
        netErr.isAuthFailure = (netErr.statusCode === 401 || netErr.statusCode === 429);
        throw netErr;
      }
      console.warn('[auth] Remote server login unavailable while online:', netErr.message);
      const connErr = new Error('تعذر الاتصال بخادم التحقق حالياً؛ يرجى التحقق من الشبكة والمحاولة مرة أخرى');
      connErr.isNetworkError = true;
      throw connErr;
    }
  }

  if(remoteError){
    const authErr = new Error(remoteError);
    authErr.isAuthFailure = true;
    authErr.isServerError = true;
    authErr.statusCode = 401;
    throw authErr;
  }

  // 2. Remote login succeeded
  if(remoteSuccess && remoteRes){
    if (remoteRes.capabilities && typeof setServerCapabilities === 'function') {
      setServerCapabilities(remoteRes.capabilities);
    }
    if (remoteRes.sessionToken) {
      if (typeof setAuthTokens === 'function') {
        setAuthTokens({
          sessionToken: remoteRes.sessionToken,
          refreshToken: remoteRes.refreshToken || null,
          expiresAt: remoteRes.expiresAt || null,
          rememberMe: shouldRemember
        });
      } else {
        state.sessionToken = remoteRes.sessionToken;
        try {
          sessionStorage.setItem('microerp_session_token', remoteRes.sessionToken);
          if (shouldRemember) localStorage.setItem('microerp_session_token', remoteRes.sessionToken);
          else localStorage.removeItem('microerp_session_token');
        } catch(e) { console.warn('[auth] token storage:', e); }
      }
    }
    if (typeof updateSyncMeta === 'function') {
      updateSyncMeta({
        urlStatus: 'connected',
        sessionState: 'valid',
        sessionExpiresAt: remoteRes.expiresAt || null,
        serverVersion: remoteRes.apiVersion || getSyncMeta().serverVersion || '1.1.0',
        protocolVersion: Number(remoteRes.protocolVersion || 1)
      });
    }

    const effectiveRole = remoteRes.role || 'cashier';
    const isSuper = effectiveRole === 'admin' || !!remoteRes.superuser || !!remoteRes.Superuser;
    const effectiveSecs = getEffectiveSections(remoteRes, remoteRes.sections);

    const userObj = {
      ID: remoteRes.id || remoteRes.ID || ('usr_' + Date.now()),
      Name: remoteRes.name,
      Role: effectiveRole,
      Superuser: isSuper,
      Sections: effectiveSecs,
      PasswordState: remoteRes.passwordState || 'strong_pbkdf2',
      MustChangePassword: Boolean(remoteRes.mustChangePassword),
      PinEnabled: Boolean(remoteRes.pinEnabled),
      Phone: remoteRes.phone || ''
    };

    if(!state.users) state.users = [];
    const idx = state.users.findIndex(u=>u.Name && u.Name.toLowerCase() === cleanName.toLowerCase());
    if(idx > -1) state.users[idx] = { ...state.users[idx], ...userObj }; else state.users.push(userObj);

    setCache('users', sanitizeUsersForStorage(state.users));
    try { localStorage.setItem('microerp_users_permanent', JSON.stringify(sanitizeUsersForStorage(state.users))); } catch(e){ console.warn('[auth] permanent users save:', e); }

    // Cache salted verifier in local Auth Vault (non-destructive across Remember Me toggles for non-admin shift reliability when remembered)
    try {
      const vault = getAuthVault();
      const prevEntry = vault[cleanName.toLowerCase()] || {};
      if (shouldRemember) {
        const { hash, salt } = await hashPasswordWithSalt(trimmedPass);
        vault[cleanName.toLowerCase()] = {
          name: remoteRes.name,
          role: effectiveRole,
          superuser: isSuper,
          sections: effectiveSecs,
          hash,
          salt,
          pinHash: prevEntry.pinHash || '',
          pinSalt: prevEntry.pinSalt || '',
          lastLogin: Date.now()
        };
      } else {
        delete vault[cleanName.toLowerCase()];
      }
      saveAuthVault(vault);
    } catch(vaultErr){ console.warn('[auth] vault update:', vaultErr); }

    return {
      id: userObj.ID,
      name: remoteRes.name,
      role: effectiveRole,
      superuser: isSuper,
      Superuser: isSuper,
      sections: effectiveSecs,
      sessionToken: remoteRes.sessionToken,
      refreshToken: remoteRes.refreshToken || null,
      expiresAt: remoteRes.expiresAt || null,
      mustChangePassword: Boolean(remoteRes.mustChangePassword),
      passwordState: remoteRes.passwordState || 'strong_pbkdf2',
      pinEnabled: Boolean(remoteRes.pinEnabled),
      phone: remoteRes.phone || '',
      isOffline: false
    };
  }

  // 3. Fallback to local Auth Vault (Offline or explicit offline mode)
  const vault = getAuthVault();
  const vaultUser = vault[cleanName.toLowerCase()];
  if(vaultUser){
    // Enforce 7-day offline lease freshness
    const maxOfflineLeaseMs = 7 * 24 * 60 * 60 * 1000;
    const lastVerified = Number(vaultUser.lastLogin || vaultUser.updatedAt || 0);
    if (lastVerified && (Date.now() - lastVerified > maxOfflineLeaseMs)) {
      const leaseErr = new Error('انتهت مهلة الدخول المحلي لهذا الحساب (7 أيام) — يلزم تسجيل الدخول أونلاين لتجديد الصلاحية');
      leaseErr.isAuthFailure = true;
      throw leaseErr;
    }
    const valid = await verifyLocalPassword(trimmedPass, vaultUser);
    if(valid){
      const effectiveRole = vaultUser.role || 'cashier';
      const isSuper = effectiveRole === 'admin' || !!vaultUser.superuser;
      const effectiveSecs = getEffectiveSections(vaultUser, vaultUser.sections);
      if (typeof updateSyncMeta === 'function') updateSyncMeta({ sessionState: 'local_only' });
      return {
        name: vaultUser.name,
        role: effectiveRole,
        superuser: isSuper,
        Superuser: isSuper,
        sections: effectiveSecs,
        sessionToken: 'offline_token_' + Date.now(),
        isOffline: true
      };
    }
  }

  const badErr = new Error('اسم المستخدم أو كلمة المرور غير صحيحة');
  badErr.isAuthFailure = true;
  throw badErr;
}

/* ============================================================
   Odoo 20 Password Policy, Auth Health, PIN & Session Helpers
   ============================================================ */
function evaluatePasswordStrength(pass, username) {
  const s = String(pass || '');
  const u = String(username || '').trim().toLowerCase();
  if (!s) return { score: 0, label: 'أدخل كلمة المرور', tone: 'neutral', hints: [] };
  const hints = [];
  let score = 0;
  if (s.length >= 8) score++; else hints.push('8 أحرف على الأقل');
  if (s.length >= 11) score++;
  if (/[a-z]/.test(s) && /[A-Z]/.test(s)) score++;
  else if (/[a-zA-Z\u0600-\u06FF]/.test(s) && /\d/.test(s)) score++;
  else hints.push('امزج بين الحروف والأرقام');
  if (/[^a-zA-Z0-9\u0600-\u06FF\s]/.test(s) || (/[A-Z]/.test(s) && /[a-z]/.test(s) && /\d/.test(s))) score++;

  const commonBad = ['1234', '12345', '123456', '12345678', 'admin', 'password', '0000', '1111'];
  if (commonBad.includes(s.trim().toLowerCase()) || (u && s.trim().toLowerCase() === u)) {
    return { score: 1, label: 'ضعيفة جداً (مرفوضة)', tone: 'red', hints: ['تجنب الأرقام الشائعة أو اسم المستخدم'] };
  }
  const clamped = Math.max(1, Math.min(4, score));
  const map = [
    null,
    { label: 'ضعيفة', tone: 'red' },
    { label: 'متوسطة', tone: 'amber' },
    { label: 'جيدة', tone: 'blue' },
    { label: 'قوية', tone: 'green' }
  ];
  return { score: clamped, label: map[clamped].label, tone: map[clamped].tone, hints };
}

function generateTempPassword(len = 12) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let raw = '';
  for (let i = 0; i < len; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return raw.slice(0, 4) + '-' + raw.slice(4, 8) + '-' + raw.slice(8);
}

function getUserAuthHealth(u) {
  if (!u) return { code: 'empty', label: 'غير معروف', tone: 'neutral', icon: 'help' };
  if (String(u.Status || 'active').toLowerCase() === 'disabled') {
    return { code: 'disabled', label: 'حساب موقوف', tone: 'red', icon: 'lock' };
  }
  if (u.MustChangePassword) {
    return { code: 'must_change', label: 'مؤقت — بانتظار التغيير', tone: 'amber', icon: 'clock' };
  }
  const ps = String(u.PasswordState || '').trim();
  if (ps === 'strong_pbkdf2') return { code: 'strong_pbkdf2', label: 'آمن ومشفّر v2', tone: 'green', icon: 'shieldCheck' };
  if (ps === 'legacy_upgrade') return { code: 'legacy_upgrade', label: 'ترقية تلقائية عند الدخول', tone: 'blue', icon: 'shield' };
  if (ps === 'plaintext_risk' || ps === 'empty') return { code: 'plaintext_risk', label: 'يحتاج تحديث فوري', tone: 'red', icon: 'shieldAlert' };
  return { code: 'unknown', label: 'غير مفحوص (حدّث السحابة)', tone: 'neutral', icon: 'info' };
}

function syncVaultWithCloudUsers(cloudUsers) {
  if (!Array.isArray(cloudUsers) || !cloudUsers.length) return;
  try {
    const vault = getAuthVault();
    const activeNames = new Set(
      cloudUsers
        .filter(u => u && u.Name && String(u.Status || 'active').toLowerCase() !== 'disabled')
        .map(u => String(u.Name).trim().toLowerCase())
    );
    let changed = false;
    Object.keys(vault).forEach(k => {
      if (!activeNames.has(k)) {
        delete vault[k];
        changed = true;
      }
    });
    if (changed) saveAuthVault(vault);
  } catch (e) { console.warn('[syncVaultWithCloudUsers]:', e); }
}

async function setLocalUserPin(username, pin) {
  const key = String(username || '').trim().toLowerCase();
  if (!key) return false;
  const vault = getAuthVault();
  const entry = vault[key] || { name: username };
  if (!pin) {
    delete entry.pinHash;
    delete entry.pinSalt;
  } else {
    const { hash, salt } = await hashPasswordWithSalt(String(pin).trim());
    entry.pinHash = hash;
    entry.pinSalt = salt;
  }
  vault[key] = entry;
  saveAuthVault(vault);
  return true;
}

async function verifyLocalUserPin(username, pin) {
  const key = String(username || '').trim().toLowerCase();
  const vault = getAuthVault();
  const entry = vault[key];
  if (!entry || !entry.pinHash) return false;
  return verifyLocalPassword(String(pin || '').trim(), { hash: entry.pinHash, salt: entry.pinSalt || '' });
}

async function changeOwnPasswordRemote(currentPassword, newPassword) {
  const wasRemembered = Boolean(localStorage.getItem('microerp_session'));
  const res = await apiPostDirect('changeOwnPassword', {
    currentPassword: String(currentPassword || ''),
    newPassword: String(newPassword || ''),
    rememberMe: wasRemembered,
    deviceId: typeof getDeviceId === 'function' ? getDeviceId() : 'web'
  });
  if (res && res.ok && res.sessionToken) {
    if (typeof setAuthTokens === 'function') {
      setAuthTokens({
        sessionToken: res.sessionToken,
        refreshToken: res.refreshToken || null,
        expiresAt: res.expiresAt || null,
        rememberMe: wasRemembered
      });
    }
    if (state.user) {
      state.user.mustChangePassword = false;
      state.user.passwordState = 'strong_pbkdf2';
    }
  }
  return res;
}

async function resetUserPasswordRemote({ userId, username, tempPassword, mustChangePassword = true }) {
  return apiPostDirect('resetUserPassword', { userId, username, tempPassword, mustChangePassword });
}

async function fetchUserSessions(username) {
  return apiGet('getUserSessions', { username: username || (state.user && state.user.name) || '', _force: true });
}

async function revokeUserSessionsRemote(username, sessionId) {
  return apiPostDirect('revokeUserSessions', { username, sessionId: sessionId || '' });
}

async function setOwnPinRemote(pin, currentPassword) {
  const res = await apiPostDirect('setOwnPin', { pin: String(pin || ''), currentPassword: String(currentPassword || '') });
  if (res && res.ok && state.user && state.user.name) {
    await setLocalUserPin(state.user.name, pin);
    state.user.pinEnabled = Boolean(pin);
  }
  return res;
}

async function generateRecoveryCodesRemote() {
  return apiPostDirect('generateRecoveryCodes', {});
}

async function adminRecoveryResetRemote(name, recoveryCode, newPassword) {
  return apiPostDirect('adminRecoveryReset', { name, recoveryCode, newPassword });
}
