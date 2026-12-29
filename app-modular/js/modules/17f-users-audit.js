/* ---------------- Users Management & Screen Customization Engine ---------------- */
function exportUsersToExcel(list){
  const rows = (list || state.users || []).map((u, idx) => {
    const secs = Array.isArray(u.Sections) ? u.Sections : String(u.Sections||'').split(',').map(s=>s.trim()).filter(Boolean);
    const secsLabels = secs.map(s => (SECTION_INFO[s]||{}).label || s).join(' + ');
    const b = (typeof computeEmployeeBalances === 'function')
      ? computeEmployeeBalances(u.Name, state)
      : { salary: Number(u.Salary)||0, purchasesCreditLimit: Number(u.PurchasesCreditLimit)||0, advancesBalance: 0, purchasesBalance: 0, totalDueFromEmployee: 0 };
    return {
      '#': idx + 1,
      'اسم المستخدم': u.Name,
      'المسمى / الدور': u.Role === 'admin' ? 'مدير عام' : (u.Role === 'cashier' ? 'كاشير' : (u.Role === 'technician' ? 'فني صيانة' : (u.Role === 'accountant' ? 'محاسب' : (u.Role === 'storekeeper' ? 'أمين مخزن' : u.Role)))),
      'الراتب الأساسي': b.salary,
      'سقف مشتريات الآجل': b.purchasesCreditLimit,
      'رصيد السلف القائمة': b.advancesBalance,
      'رصيد المشتريات الآجلة': b.purchasesBalance,
      'إجمالي المستحق على الموظف': b.totalDueFromEmployee,
      'الشاشات المسموحة': secsLabels,
      'عدد الشاشات': secs.length,
      'ملاحظات': u.Notes || ''
    };
  });
  exportToExcel(rows, `Users_Permissions_${new Date().toISOString().slice(0,10)}`);
}

function _usrCsvCell(v){
  if(typeof csvSafe === 'function') return csvSafe(v);
  const s = String(v == null ? '' : v);
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function _usrToday(){
  return (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0,10);
}

function openUserModal(editUser=null){
  const isEdit = !!editUser;
  const isCallerAdmin = Boolean(state.user && state.user.role === 'admin');
  const isSuper = editUser ? (editUser.Role === 'admin' || !!editUser.Superuser || !!editUser.superuser) : false;
  const allSectionsList = [
    { key: 'maintenance', icon: getSvgIcon('tool', 14), label: 'الصيانة والتصليح', desc: 'استلام وتسليم الأجهزة، أوامر الشغل، والتتبع' },
    { key: 'pos', icon: getSvgIcon('pos', 14), label: 'نقطة البيع (POS)', desc: 'شاشة الكاشير السريعة، الباركود، وطباعة الإيصالات' },
    { key: 'invoices', icon: getSvgIcon('invoices', 14), label: 'الفواتير الضريبية والرسمية', desc: 'إصدار الفواتير، عروض الأسعار، ومتابعة التحصيل' },
    { key: 'cameras', icon: getSvgIcon('cameras', 16), label: 'كاميرات المراقبة (القسم العام)', desc: 'كتالوج الكاميرات وعروض الأسعار والتركيب' },
    { key: 'cameras_projects', icon: getSvgIcon('cameras', 16), label: 'مشاريع الكاميرات والمواقع', desc: 'إدارة المواقع، المشاريع، خريطة القنوات، والأجهزة المركبة' },
    { key: 'cameras_visits', icon: getSvgIcon('tool', 14), label: 'مهام وزيارات التركيب والصيانة', desc: 'جدولة وتنفيذ زيارات الفنيين، تسجيل الأعطال، وتوقيع العميل' },
    { key: 'cameras_contracts', icon: getSvgIcon('fileText', 14), label: 'عقود الصيانة والضمانات', desc: 'عقود الصيانة الدورية وتتبع الضمان والتنبيهات التلقائية' },
    { key: 'cashdrawer', icon: getSvgIcon('creditCard', 14), label: 'حركة الخزينة والدرج', desc: 'إدارة درج الكاشير، مقبوضات ومدفوعات النقدية، والعهد، وتقفيل الوردية' },
    { key: 'daily', icon: getSvgIcon('daily', 16), label: 'دفتر اليومية العامة', desc: 'سجل القيود وحركات العمليات اليومية الشاملة والمصروفات الإدارية' },
    { key: 'finance', icon: getSvgIcon('finance', 16), label: 'القسم المالي والمحاسبي', desc: 'شجرة الحسابات، قيود اليومية، ميزان المراجعة، والأرباح' },
    { key: 'inventory', icon: getSvgIcon('inventory', 16), label: 'المخزن العام والمشتريات', desc: 'الأصناف، فواتير الشراء، الموردين، والتحويلات' },
    { key: 'barcode', icon: getSvgIcon('barcode', 16), label: 'استوديو طباعة الباركود', desc: 'تصميم وطباعة ملصقات الباركود للمخزن والمنتجات وإيصالات الصيانة' },
    { key: 'audit', icon: getSvgIcon('audit', 16), label: 'الرقابة والتدقيق وتصاريح العمليات', desc: 'سجل عمليات النظام الشامل، اعتماد تصاريح الحذف، ومتابعة النشاط' },
    { key: 'users', icon: getSvgIcon('users', 16), label: 'المستخدمين والصلاحيات', desc: 'إدارة المستخدمين وتعيين أدوارهم وصلاحيات الشاشات و Superuser' },
    { key: 'settings', icon: getSvgIcon('settings', 16), label: 'الإعدادات وتخصيص النظام', desc: 'المظهر، الثيمات، رسائل واتساب، وبنود الضمان (متاح حصراً للمدير العام)' }
  ];

  let selectedSections = [];
  if(editUser){
    selectedSections = Array.isArray(editUser.Sections) ? [...editUser.Sections] : String(editUser.Sections||'').split(',').map(s=>s.trim()).filter(Boolean);
  } else {
    selectedSections = ['pos', 'cashdrawer'];
  }
  const initialRole = editUser ? editUser.Role : 'cashier';
  if(initialRole !== 'admin'){
    selectedSections = selectedSections.filter(s => s !== 'settings');
  }

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:680px;max-height:92vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:12px;margin-bottom:16px;">
        <div>
          <h3 style="margin:0;font-size:17px;font-weight:900;display:flex;align-items:center;gap:8px;">
            <span>${isEdit ? 'تعديل المستخدم وتخصيص الصلاحيات' : 'إضافة مستخدم جديد وتخصيص الصلاحيات'}</span>
          </h3>
          <div style="font-size:12px;color:var(--ink-secondary);margin-top:3px;">
            تحديد بيانات الدخول وتعيين الشاشات والأقسام وصلاحية Superuser المباشرة للمستخدم
          </div>
        </div>
        <button class="btn btn-ghost btn-xs" id="closeUserModal" aria-label="إغلاق">&times;</button>
      </div>

      <div class="grid2" style="margin-bottom:12px;">
        <div class="field">
          <label>اسم المستخدم (لتسجيل الدخول) *</label>
          <input id="uModalName" value="${editUser ? escapeHtml(editUser.Name) : ''}" placeholder="مثال: أحمد الكاشير" autofocus ${isEdit && editUser.Name==='admin' ? 'readonly style="background:var(--paper3);"' : ''}>
        </div>
        <div class="field">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <label style="margin:0;">${isEdit ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور *'}</label>
            <button type="button" class="btn btn-ghost btn-xs" id="uModalGenPassBtn" style="font-size:11px;color:var(--primary);padding:1px 6px;">${getSvgIcon('key', 11)} توليد كلمة مؤقتة</button>
          </div>
          <div style="position:relative;display:flex;align-items:center;">
            <input id="uModalPassword" type="password" value="" autocomplete="new-password" placeholder="${isEdit ? 'اتركه فارغاً للإبقاء على الحالية' : '8 أحرف فأكثر'}" style="width:100%;padding-left:36px;">
            <button type="button" id="togglePassVisBtn" class="btn btn-ghost btn-xs" aria-pressed="false" style="position:absolute;left:4px;height:28px;width:28px;padding:0;display:flex;align-items:center;justify-content:center;color:var(--ink-secondary);" title="إظهار / إخفاء كلمة المرور">
              ${getSvgIcon('eye', 14)}
            </button>
          </div>
          <div id="uModalPwStrength"></div>
        </div>
      </div>

      <div class="grid2" style="margin-bottom:12px;">
        <div class="field">
          <label>رقم الهاتف / واتساب (لمشاركة بيانات الدخول)</label>
          <input id="uModalPhone" dir="ltr" style="unicode-bidi:isolate;text-align:right;" value="${editUser ? escapeHtml(editUser.Phone || '') : ''}" placeholder="01012345678">
        </div>
        <div class="field">
          <label>رمز PIN سريع (4–6 أرقام للكاشير — اختياري)</label>
          <input id="uModalPin" type="password" inputmode="numeric" maxlength="6" class="mono" value="" placeholder="${editUser && editUser.PinEnabled ? 'PIN مفعّل (اتركه فارغاً للإبقاء)' : 'مثال: 4829'}">
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 12px;border-radius:7px;background:var(--paper3);border:1px solid var(--line);margin-bottom:14px;">
        <label style="display:inline-flex;align-items:center;gap:8px;margin:0;font-size:12px;font-weight:700;cursor:pointer;">
          <input type="checkbox" id="uModalMustChange" ${editUser && editUser.MustChangePassword ? 'checked' : ''} style="width:15px;height:15px;accent-color:var(--primary);">
          <span>إلزام المستخدم بتغيير كلمة المرور عند الدخول التالي</span>
        </label>
        ${!navigator.onLine ? `<span class="auth-health-badge tone-amber">${getSvgIcon('cloudOff', 11)} يتطلب اتصالاً بالسحابة لحفظ الحساب</span>` : `<span class="auth-health-badge tone-green">${getSvgIcon('shieldCheck', 11)} تشفير v2 ذري في Google Sheets</span>`}
      </div>

      <div class="grid2" style="margin-bottom:14px;">
        <div class="field">
          <label>الدور الوظيفي / المسمى *</label>
          <select id="uModalRole" ${(!isCallerAdmin && isEdit && editUser.Role==='admin')?'disabled':''}>
            <option value="admin" ${initialRole==='admin'?'selected':''} ${!isCallerAdmin?'disabled':''}>مدير عام (كامل الصلاحيات)${!isCallerAdmin?' — حصراً للمدير':''}</option>
            <option value="cashier" ${initialRole==='cashier'?'selected':''}>كاشير ومبيعات (نقطة بيع)</option>
            <option value="technician" ${initialRole==='technician'?'selected':''}>فني صيانة واستلام</option>
            <option value="accountant" ${initialRole==='accountant'?'selected':''}>محاسب مالي وإداري</option>
            <option value="storekeeper" ${initialRole==='storekeeper'?'selected':''}>أمين مخزن ومشتريات</option>
            <option value="custom" ${(!['admin','cashier','technician','accountant','storekeeper'].includes(initialRole))?'selected':''}>مخصص (تحديد يدوي للشاشات)</option>
          </select>
        </div>
        <div class="field">
          <label>ملاحظات إضافية</label>
          <input id="uModalNotes" value="${editUser ? escapeHtml(editUser.Notes||'') : ''}" placeholder="ملاحظات حول الموظف أو الفرع">
        </div>
      </div>

      <!-- Financial & HR Profile (Salary & Credit Limit) -->
      <div class="card" style="padding:14px 16px;background:var(--paper3);border:1px solid var(--line);margin-bottom:14px;">
        <div style="font-size:13px;font-weight:900;color:var(--primary);margin-bottom:10px;display:flex;align-items:center;gap:6px;">
          <span>${getSvgIcon('creditCard', 15)}</span> الملف المالي وإعدادات الموارد البشرية (الراتب وسقف الائتمان)
        </div>
        <div class="grid2">
          <div class="field">
            <label>الراتب الشهري الأساسي (ج.م)</label>
            <input type="number" step="any" min="0" id="uModalSalary" value="${editUser ? (Number(editUser.Salary) || 0) : 0}" placeholder="مثال: 5000">
            <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">يستخدم في مسير الرواتب الشهري وحساب استقطاعات السلف</div>
          </div>
          <div class="field">
            <label>سقف مشتريات الآجل المسموح بها (ج.م)</label>
            <input type="number" step="any" min="0" id="uModalCreditLimit" value="${editUser ? (Number(editUser.PurchasesCreditLimit) || 0) : 0}" placeholder="مثال: 1500">
            <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">الحد الأقصى لمشتريات الموظف بالآجل في شاشة الكاشير (POS)</div>
          </div>
        </div>
      </div>

      <!-- Superuser Direct Authorization Box -->
      <div class="card" style="padding:14px 16px;background:rgba(239,68,68,0.03);border:1.5px solid #fca5a5;border-radius:var(--radius-sm);margin-bottom:16px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
          <div style="flex:1;">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span style="display:inline-flex;">${getSvgIcon('shield', 22)}</span>
              <div>
                <div style="color:#b91c1c;font-weight:900;font-size:14px;line-height:1.4;">
                  صلاحية الحذف والتعديل المباشر (Superuser Authorization)
                </div>
                <div style="color:#dc2626;font-weight:900;font-size:12.5px;margin-top:2px;">
                  (Superuser - بدون طلب موافقة من المدير)
                </div>
              </div>
            </div>
            <div style="font-size:12px;color:var(--ink-secondary);line-height:1.6;margin-top:6px;">
              تُمكّن المستخدم من حذف وتعديل وإلغاء المعاملات والعمليات مباشرة. أما إذا لم يتم تفعيلها، فعند قيامه بأي عملية حذف، سيطلب منه النظام إدخال سبب الحذف ويتم إرسال إشعار فوري لمدير النظام للموافقة أو الرفض (أو إدخال رمز المشرف).
            </div>
          </div>
          <div style="padding-top:4px;">
            <label style="display:inline-flex;align-items:center;gap:8px;cursor:${(!isCallerAdmin || (isEdit && editUser.Name==='admin'))?'not-allowed':'pointer'};background:var(--card-bg);border:1.5px solid ${isSuper ? '#ef4444' : 'var(--line)'};padding:7px 12px;border-radius:6px;user-select:none;transition:all 0.15s ease;opacity:${(!isCallerAdmin)?'0.7':'1'};" id="uModalSuperuserContainer">
              <input type="checkbox" id="uModalSuperuser" ${isSuper ? 'checked' : ''} ${(isEdit && editUser.Name==='admin') || !isCallerAdmin ? 'disabled' : ''} style="width:18px;height:18px;cursor:pointer;accent-color:#dc2626;">
              <span style="font-size:12px;font-weight:800;color:${isSuper ? '#dc2626' : 'var(--ink)'};" id="uModalSuperuserLbl">
                ${isSuper ? 'مفعلة (Superuser)' : 'غير مفعلة (يتطلب إذن)'}
              </span>
            </label>
          </div>
        </div>
      </div>

      <!-- Section Permissions Box -->
      <div class="card" style="padding:14px 16px;background:var(--paper3);border:1px solid var(--line);margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
          <div>
            <h4 id="uModalSecCountTitle" style="margin:0;font-size:13.5px;font-weight:900;">الشاشات والأقسام المسموح بها (${selectedSections.length} من ${allSectionsList.length} مفعّلة)</h4>
            <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">اختر الشاشات التي ستظهر للمستخدم في شاشته الرئيسية وقوائمه</div>
          </div>
          <!-- Quick Preset Buttons -->
          <div style="display:flex;gap:4px;flex-wrap:wrap;">
            <button class="btn btn-xs btn-ghost" id="presetAllBtn" type="button" title="تحديد جميع الشاشات المسموحة">الكل</button>
            <button class="btn btn-xs btn-ghost" id="presetCashierBtn" type="button">كاشير</button>
            <button class="btn btn-xs btn-ghost" id="presetTechBtn" type="button">فني</button>
            <button class="btn btn-xs btn-ghost" id="presetAccountantBtn" type="button">محاسب</button>
            <button class="btn btn-xs btn-ghost" id="presetClearBtn" type="button">إلغاء الكل</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(260px, 1fr));gap:10px;" id="uModalSecGrid">
          ${allSectionsList.map(sec => {
            const isSettings = sec.key === 'settings';
            const isChecked = selectedSections.includes(sec.key);
            const isLockedSettings = isSettings && initialRole !== 'admin';
            return `
              <label id="secLabel_${sec.key}" style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:var(--card-bg);border:1.5px solid ${isChecked ? 'var(--primary)' : 'var(--line)'};border-radius:var(--radius-sm);cursor:${isLockedSettings?'not-allowed':'pointer'};transition:all 0.15s ease;opacity:${isLockedSettings?'0.75':'1'};" class="${isChecked?'checked-sec-box':''}">
                <input type="checkbox" data-seckey="${sec.key}" ${isChecked ? 'checked' : ''} ${isLockedSettings ? 'disabled' : ''} style="margin-top:3px;width:18px;height:18px;cursor:${isLockedSettings?'not-allowed':'pointer'};">
                <div style="flex:1;">
                  <div style="font-weight:800;font-size:13px;color:var(--ink);display:flex;align-items:center;justify-content:space-between;gap:6px;">
                    <span>${sec.icon} ${sec.label}</span>
                    ${isSettings ? `<span class="badge" style="background:#fef3c7;color:#92400e;border:1px solid #fde68a;font-size:10px;padding:1px 5px;border-radius:4px;font-weight:800;">حصراً للمدير</span>` : ''}
                  </div>
                  <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;line-height:1.3;">
                    ${sec.desc}
                  </div>
                </div>
              </label>
            `;
          }).join('')}
        </div>
      </div>

      <div class="actions-row">
        <button class="btn btn-ghost" id="cancelUserModalBtn" type="button">إلغاء</button>
        <button class="btn btn-primary" id="saveUserModalBtn" type="button">${getSvgIcon("check", 14)} حفظ وتطبيق الصلاحيات</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const syncSecUI = ()=>{
    const curRole = overlay.querySelector('#uModalRole') ? overlay.querySelector('#uModalRole').value : initialRole;
    const isCurAdmin = curRole === 'admin';
    if(!isCurAdmin){
      selectedSections = selectedSections.filter(s => s !== 'settings');
    }
    const title = overlay.querySelector('#uModalSecCountTitle');
    if(title) title.textContent = `الشاشات والأقسام المسموح بها (${selectedSections.length} من ${allSectionsList.length} مفعّلة)`;
    allSectionsList.forEach(sec => {
      const isChecked = selectedSections.includes(sec.key);
      const chk = overlay.querySelector(`input[data-seckey="${sec.key}"]`);
      const lbl = overlay.querySelector(`#secLabel_${sec.key}`);
      if(sec.key === 'settings'){
        if(chk){
          chk.checked = isCurAdmin && isChecked;
          chk.disabled = !isCurAdmin;
        }
        if(lbl){
          lbl.style.opacity = isCurAdmin ? '1' : '0.75';
          lbl.style.cursor = isCurAdmin ? 'pointer' : 'not-allowed';
          lbl.style.borderColor = (isCurAdmin && isChecked) ? 'var(--primary)' : 'var(--line)';
          lbl.classList.toggle('checked-sec-box', isCurAdmin && isChecked);
        }
      } else {
        if(chk) chk.checked = isChecked;
        if(lbl){
          lbl.style.borderColor = isChecked ? 'var(--primary)' : 'var(--line)';
          lbl.classList.toggle('checked-sec-box', isChecked);
        }
      }
    });
  };

  overlay.querySelector('#closeUserModal').onclick = ()=>overlay.remove();
  overlay.querySelector('#cancelUserModalBtn').onclick = ()=>overlay.remove();

  // Superuser checkbox handler
  const suChk = overlay.querySelector('#uModalSuperuser');
  const suLbl = overlay.querySelector('#uModalSuperuserLbl');
  const suCont = overlay.querySelector('#uModalSuperuserContainer');
  if(suChk && suLbl){
    suChk.onchange = ()=>{
      suLbl.textContent = suChk.checked ? 'مفعلة (Superuser)' : 'غير مفعلة (يتطلب إذن)';
      suLbl.style.color = suChk.checked ? '#dc2626' : 'var(--ink)';
      if(suCont) suCont.style.borderColor = suChk.checked ? '#ef4444' : 'var(--line)';
    };
  }

  // Checkbox toggle handlers
  overlay.querySelectorAll('input[data-seckey]').forEach(chk => {
    chk.onchange = ()=>{
      const key = chk.dataset.seckey;
      const curRole = overlay.querySelector('#uModalRole').value;
      if(key === 'settings' && curRole !== 'admin'){
        showToast('قسم الإعدادات متاح حصراً للمدير العام', 'warning');
        chk.checked = false;
        return;
      }
      if(chk.checked){
        if(!selectedSections.includes(key)) selectedSections.push(key);
      } else {
        selectedSections = selectedSections.filter(k => k !== key);
      }
      syncSecUI();
    };
  });

  // Presets
  overlay.querySelector('#presetAllBtn').onclick = ()=>{
    const curRole = overlay.querySelector('#uModalRole').value;
    selectedSections = allSectionsList.map(s => s.key);
    if(curRole !== 'admin') selectedSections = selectedSections.filter(s => s !== 'settings');
    syncSecUI();
  };
  overlay.querySelector('#presetCashierBtn').onclick = ()=>{ selectedSections = ['pos', 'cashdrawer']; syncSecUI(); };
  overlay.querySelector('#presetTechBtn').onclick = ()=>{ selectedSections = ['maintenance']; syncSecUI(); };
  overlay.querySelector('#presetAccountantBtn').onclick = ()=>{ selectedSections = ['daily', 'cashdrawer', 'invoices', 'finance', 'inventory']; syncSecUI(); };
  overlay.querySelector('#presetClearBtn').onclick = ()=>{ selectedSections = []; syncSecUI(); };

  // Role dropdown auto preset
  const roleSel = overlay.querySelector('#uModalRole');
  roleSel.onchange = ()=>{
    const val = roleSel.value;
    if(val === 'admin') {
      selectedSections = allSectionsList.map(s => s.key);
      if(suChk) {
        suChk.checked = true;
        suChk.disabled = true;
        if(suLbl) { suLbl.textContent = 'مفعلة تلقائياً للمدير (Superuser)'; suLbl.style.color = '#dc2626'; }
        if(suCont) suCont.style.borderColor = '#ef4444';
      }
    } else {
      if(suChk && (!editUser || editUser.Name !== 'admin')) {
        suChk.disabled = false;
        if(suLbl) {
          suLbl.textContent = suChk.checked ? 'مفعلة (Superuser)' : 'غير مفعلة (يتطلب إذن)';
          suLbl.style.color = suChk.checked ? '#dc2626' : 'var(--ink)';
        }
        if(suCont) suCont.style.borderColor = suChk.checked ? '#ef4444' : 'var(--line)';
      }
      if(val === 'cashier') selectedSections = ['pos', 'cashdrawer'];
      else if(val === 'technician') selectedSections = ['maintenance'];
      else if(val === 'accountant') selectedSections = ['daily', 'cashdrawer', 'invoices', 'finance', 'inventory'];
      else if(val === 'storekeeper') selectedSections = ['inventory', 'pos'];
      // Ensure settings is never selected for non-admin
      selectedSections = selectedSections.filter(s => s !== 'settings');
    }
    syncSecUI();
  };

  const togglePassBtn = overlay.querySelector('#togglePassVisBtn');
  const pInp = overlay.querySelector('#uModalPassword');
  const strBox = overlay.querySelector('#uModalPwStrength');
  const genPassBtn = overlay.querySelector('#uModalGenPassBtn');
  const mustChangeChk = overlay.querySelector('#uModalMustChange');

  const updatePwMeter = () => {
    if (!strBox || !pInp || typeof evaluatePasswordStrength !== 'function') return;
    const uname = overlay.querySelector('#uModalName') ? overlay.querySelector('#uModalName').value : '';
    const st = evaluatePasswordStrength(pInp.value, uname);
    strBox.innerHTML = pInp.value ? `
      <div class="pw-strength-wrap">
        <div class="pw-strength-bars">${[1,2,3,4].map(n => `<div class="pw-strength-seg ${n <= st.score ? 'tone-' + st.tone : ''}"></div>`).join('')}</div>
        <div style="font-size:11px;font-weight:700;color:var(--ink-secondary);">القوة: <b>${escapeHtml(st.label)}</b>${st.hints.length ? ' — ' + escapeHtml(st.hints[0]) : ''}</div>
      </div>
    ` : '';
  };
  if (pInp) pInp.oninput = updatePwMeter;

  if(togglePassBtn && pInp){
    togglePassBtn.onclick = () => {
      const show = pInp.type === 'password';
      pInp.type = show ? 'text' : 'password';
      togglePassBtn.setAttribute('aria-pressed', show ? 'true' : 'false');
      togglePassBtn.innerHTML = getSvgIcon(show ? 'eyeOff' : 'eye', 14);
    };
  }

  if (genPassBtn && pInp) {
    genPassBtn.onclick = () => {
      const tmp = (typeof generateTempPassword === 'function') ? generateTempPassword(12) : ('Mk' + Date.now().toString(36) + '9!');
      pInp.value = tmp;
      pInp.type = 'text';
      if (togglePassBtn) {
        togglePassBtn.setAttribute('aria-pressed', 'true');
        togglePassBtn.innerHTML = getSvgIcon('eyeOff', 14);
      }
      if (mustChangeChk) mustChangeChk.checked = true;
      updatePwMeter();
    };
  }

  // Save handler (with loading guard & credential handoff modal when password was issued)
  const saveBtn = overlay.querySelector('#saveUserModalBtn');
  saveBtn.onclick = async ()=>{
    const name = overlay.querySelector('#uModalName').value.trim();
    const password = pInp ? pInp.value : '';
    const hasPass = password.trim().length > 0;
    const phone = overlay.querySelector('#uModalPhone') ? overlay.querySelector('#uModalPhone').value.trim() : '';
    const pinVal = overlay.querySelector('#uModalPin') ? overlay.querySelector('#uModalPin').value.trim() : '';
    const mustChange = mustChangeChk ? Boolean(mustChangeChk.checked) : false;
    let role = overlay.querySelector('#uModalRole').value;
    const notes = overlay.querySelector('#uModalNotes').value.trim();
    let isSuperuser = role === 'admin' || (overlay.querySelector('#uModalSuperuser') && overlay.querySelector('#uModalSuperuser').checked);

    if(!name){ showToast('يرجى إدخال اسم المستخدم', 'error'); return; }
    if(!isEdit && !hasPass){ showToast('يرجى إدخال كلمة المرور للمستخدم الجديد', 'error'); return; }
    if(hasPass && password.trim().length < 6){ showToast('كلمة المرور يجب أن تتكون من 6 أحرف على الأقل', 'error'); return; }
    if(pinVal && !/^\d{4,6}$/.test(pinVal)){ showToast('رمز PIN يجب أن يكون 4 إلى 6 أرقام فقط', 'error'); return; }

    if(!isCallerAdmin){
      if(role === 'admin' || (isEdit && editUser.Role === 'admin')){
        showToast('لا يملك حسابك صلاحية إنشاء أو تعديل حسابات المدير العام', 'error');
        return;
      }
      isSuperuser = isEdit ? Boolean(editUser.Superuser || editUser.superuser) : false;
    }

    if(role !== 'admin'){
      selectedSections = selectedSections.filter(s => s !== 'settings');
    }
    if(!selectedSections.length){ showToast('يرجى اختيار شاشة واحدة على الأقل للمستخدم', 'error'); return; }

    const salary = parseFloat(overlay.querySelector('#uModalSalary') ? overlay.querySelector('#uModalSalary').value : 0) || 0;
    const purchasesCreditLimit = parseFloat(overlay.querySelector('#uModalCreditLimit') ? overlay.querySelector('#uModalCreditLimit').value : 0) || 0;

    const userObj = {
      ID: editUser ? editUser.ID : ('usr_' + Date.now()),
      Name: name,
      Password: hasPass ? password : '',
      Pin: pinVal || '',
      MustChangePassword: mustChange,
      Phone: phone,
      Role: role,
      Superuser: isSuperuser,
      Sections: selectedSections.join(','),
      Notes: notes,
      Salary: salary,
      PurchasesCreditLimit: purchasesCreditLimit
    };

    saveBtn.disabled = true;
    saveBtn.textContent = 'جارٍ الحفظ والتشفير...';
    try{
      await saveUserRemote(userObj);
      if (pinVal && typeof setLocalUserPin === 'function') {
        await setLocalUserPin(name, pinVal);
      }

      try {
        recordAuditLog(
          isEdit ? 'تعديل مستخدم وصلاحيات' : 'إضافة مستخدم جديد',
          'users',
          `المستخدم (${name}) - الدور: ${role} - الأقسام: [${selectedSections.join(', ')}] - Superuser: ${isSuperuser ? 'مفعل' : 'معطل'}`,
          userObj.ID,
          'معتمد'
        );
      } catch(e){ console.warn('Audit log failed on user save:', e); }

      showToast(`تم حفظ وتأمين حساب (${name}) في Google Sheets بنجاح`, 'success');
      overlay.remove();
      if (hasPass) {
        showCredentialHandoffModal([{ name, pass: password, phone, mustChange }]);
      }
      const main = document.getElementById('main');
      if(main) renderUsersManagementPage(main);
    }catch(e){
      showToast('تعذر حفظ المستخدم: ' + (e.message || e), 'error', 4500);
      saveBtn.disabled = false;
      saveBtn.innerHTML = `${getSvgIcon("check", 14)} حفظ وتطبيق الصلاحيات`;
    }
  };
}

function showCredentialHandoffModal(credsList) {
  if (!Array.isArray(credsList) || !credsList.length) return;
  const shopName = (state.settings && state.settings.shopName) || 'ميكروERP';
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content" style="max-width:520px;direction:rtl;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
        <h3 style="margin:0;font-size:15.5px;font-weight:900;display:flex;align-items:center;gap:8px;">${getSvgIcon('shieldCheck', 17)} تسليم بيانات الدخول (لمرة واحدة فقط)</h3>
        <button type="button" class="btn btn-ghost btn-xs" id="closeHandoffBtn">&times;</button>
      </div>
      <div style="font-size:12px;color:var(--amber-text);background:var(--amber-bg);padding:8px 11px;border-radius:7px;margin-bottom:12px;font-weight:700;">
        كلمة المرور تم تشفيرها في Google Sheets ولن تظهر مجدداً بعد إغلاق هذه النافذة. انسخها أو أرسلها للموظف الآن.
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${credsList.map((c, idx) => `
          <div style="padding:10px 12px;border-radius:8px;background:var(--paper3);border:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div>
              <div style="font-weight:900;font-size:13px;color:var(--ink);">${escapeHtml(c.name)}</div>
              <div class="mono" style="font-size:13.5px;font-weight:800;color:var(--primary);margin-top:2px;direction:ltr;text-align:right;">${escapeHtml(c.pass)}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-outline btn-xs" data-handoff-copy="${idx}">${getSvgIcon('copy', 12)} نسخ</button>
              <button type="button" class="btn btn-whatsapp btn-xs" data-handoff-wa="${idx}">${WA_ICON} واتساب</button>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="actions-row" style="margin-top:14px;">
        <button type="button" class="btn btn-primary btn-sm" id="doneHandoffBtn">تم التسليم والإغلاق</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector('#closeHandoffBtn').onclick = close;
  modal.querySelector('#doneHandoffBtn').onclick = close;

  const buildMsg = (c) => `مرحباً ${c.name}،\nبيانات دخولك لنظام ${shopName}:\nاسم المستخدم: ${c.name}\nكلمة المرور المؤقتة: ${c.pass}\n${c.mustChange ? '(سيُطلب منك تغيير كلمة المرور فور تسجيل الدخول الأول)' : ''}`;

  modal.querySelectorAll('[data-handoff-copy]').forEach(btn => {
    btn.onclick = async () => {
      const c = credsList[Number(btn.dataset.handoffCopy)];
      if (!c) return;
      try {
        await navigator.clipboard.writeText(buildMsg(c));
        showToast('تم نسخ رسالة الدخول للموظف', 'success', 2000);
      } catch (e) { showToast('انسخ كلمة المرور يدوياً', 'info'); }
    };
  });
  modal.querySelectorAll('[data-handoff-wa]').forEach(btn => {
    btn.onclick = () => {
      const c = credsList[Number(btn.dataset.handoffWa)];
      if (!c) return;
      const msg = encodeURIComponent(buildMsg(c));
      const cleanPh = String(c.phone || '').replace(/[^\d]/g, '');
      const url = cleanPh ? `https://wa.me/${cleanPh.startsWith('0') ? '2' + cleanPh : cleanPh}?text=${msg}` : `https://wa.me/?text=${msg}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    };
  });
}

function renderUsersManagementPage(main){
  if(!canUserAccessSection('users')){
    main.innerHTML = `
      <div class="card" style="text-align:center;padding:40px 20px;border-top:4px solid var(--red);">
        <div style="display:flex;justify-content:center;margin-bottom:12px;">${getSvgIcon('alert', 48)}</div>
        <h2 style="color:var(--red);margin:0 0 8px;">غير مصرح بالدخول</h2>
        <p style="color:var(--ink-secondary);font-size:14px;max-width:480px;margin:0 auto 16px;">
          عفواً، لا يمتلك حسابك صلاحية إدارة المستخدمين وتخصيص الصلاحيات. يُسمح فقط للمدير العام ومسؤولي النظام المعتمدين بالوصول لهذه الصفحة.
        </p>
        <button class="btn btn-primary" onclick="state.currentSection=null;render();">الرجوع للمركز الرئيسي</button>
      </div>
    `;
    return;
  }

  const usersList = state.users || [];
  const totalUsers = usersList.length;
  const adminUsers = usersList.filter(u => u.Role === 'admin').length;
  const superUsers = usersList.filter(u => u.Role === 'admin' || !!u.Superuser || !!u.superuser).length;
  const cashierUsers = usersList.filter(u => u.Role === 'cashier' || String(u.Sections||'').includes('pos')).length;
  const techUsers = usersList.filter(u => u.Role === 'technician' || String(u.Sections||'').includes('maintenance')).length;

  const getUserKey = (u) => String(u.ID || u.Name || '');
  let selectedUser = usersList.find(u => getUserKey(u) === state._selectedUserId) || null;
  if(!selectedUser && state._selectedUserId){ state._selectedUserId = null; }
  const canDeleteSelected = !!(selectedUser && String(selectedUser.Name || '').toLowerCase() !== 'admin' && (!state.user || String(state.user.name || '').toLowerCase() !== String(selectedUser.Name || '').toLowerCase()));

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">${getSvgIcon("users", 22)} إدارة المستخدمين وتخصيص صلاحيات الشاشات</h2>
        <div class="subtitle mono" style="font-size:12px;color:var(--ink-secondary);">${totalUsers} مستخدم مسجل</div>
      </div>
    </div>

    <!-- KPIs -->
    <div class="stat-grid">
      <div class="stat-card blue">
        <div class="top-row"><span class="lbl">إجمالي المستخدمين المسجلين</span><div class="icon-box">${getSvgIcon("users", 18)}</div></div>
        <div class="num mono">${totalUsers}</div>
      </div>
      <div class="stat-card purple">
        <div class="top-row"><span class="lbl">مدراء بصلاحيات كاملة</span><div class="icon-box">${getSvgIcon("shield", 18)}</div></div>
        <div class="num mono">${adminUsers}</div>
      </div>
      <div class="stat-card red">
        <div class="top-row"><span class="lbl">صلاحية الحذف المباشر (Superuser)</span><div class="icon-box">${getSvgIcon("key", 18)}</div></div>
        <div class="num mono" style="color:var(--red-text);">${superUsers}</div>
      </div>
      <div class="stat-card green">
        <div class="top-row"><span class="lbl">مستخدمو نقطة البيع واليومية</span><div class="icon-box">${getSvgIcon("pos", 18)}</div></div>
        <div class="num mono">${cashierUsers}</div>
      </div>
      <div class="stat-card orange">
        <div class="top-row"><span class="lbl">فنيو الصيانة والمخزن</span><div class="icon-box">${getSvgIcon("tool", 18)}</div></div>
        <div class="num mono">${techUsers}</div>
      </div>
    </div>

    <div class="card">
      <!-- Unified Control Bar Above Table -->
      <div class="table-control-bar" id="usersTableControlBar" role="toolbar" aria-label="شريط التحكم في جدول المستخدمين">
        <div class="tcb-status ${selectedUser ? 'has-selection' : ''}" id="usersTcbStatus">
          ${selectedUser
            ? `<span>المحدد:</span><span class="tcb-selected-chip">${getSvgIcon("users", 13)} ${escapeHtml(selectedUser.Name)}</span>`
            : `<span>اضغط على أي صف لتفعيل إجراءات المستخدم</span>`}
        </div>
        <div class="tcb-actions">
          <button type="button" class="btn btn-xs btn-ghost" data-tcb-useract="advance" ${selectedUser ? '' : 'disabled'} title="صرف سلفة للمستخدم المحدد">${getSvgIcon('creditCard', 13)} سلفة</button>
          <button type="button" class="btn btn-xs btn-purple" data-tcb-useract="statement" ${selectedUser ? '' : 'disabled'} title="كشف حساب المستخدم المحدد">${getSvgIcon('fileText', 13)} كشف حساب</button>
          <button type="button" class="btn btn-xs btn-ghost" data-tcb-useract="resetPass" ${selectedUser ? '' : 'disabled'} title="إصدار كلمة مرور مؤقتة جديدة">${getSvgIcon('key', 13)} كلمة مرور مؤقتة</button>
          <button type="button" class="btn btn-xs btn-ghost" data-tcb-useract="revoke" ${selectedUser ? '' : 'disabled'} title="إنهاء جميع جلسات المستخدم المحدد">${getSvgIcon('logout', 13)} طرد الجلسات</button>
          <button type="button" class="btn btn-xs btn-primary" data-tcb-useract="edit" ${selectedUser ? '' : 'disabled'} title="تخصيص صلاحيات المستخدم المحدد">${getSvgIcon("edit", 13)} تخصيص</button>
          <button type="button" class="btn btn-xs btn-red" data-tcb-useract="del" ${canDeleteSelected ? '' : 'disabled'} title="حذف المستخدم المحدد">${getSvgIcon('trash', 13)} حذف</button>
          <span class="tcb-divider" aria-hidden="true"></span>
          <button type="button" class="btn btn-xs btn-ghost" id="navToAdvancesBtn">${getSvgIcon("creditCard", 13)} سلف ومشتريات الموظفين</button>
          <button type="button" class="btn btn-xs btn-ghost" id="navToPayrollBtn">${getSvgIcon("checkCircle", 13)} مسير الرواتب</button>
          <button type="button" class="btn btn-xs btn-ghost" id="importTechsAsUsersBtn">${getSvgIcon("users", 13)} استيراد الفنيين</button>
          <button type="button" class="btn btn-xs btn-ghost" id="exportUsersExcelBtn">${getSvgIcon("download", 13)} تصدير CSV</button>
          <button type="button" class="btn btn-xs btn-primary" id="addNewUserBtn">${getSvgIcon("plus", 13)} إضافة مستخدم</button>
        </div>
      </div>

      <div class="table-wrap table-selectable table-compact-fit">
        <table>
          <thead>
            <tr>
              <th class="tcb-check-col" aria-label="تحديد"></th>
              <th>#</th>
              <th>اسم المستخدم</th>
              <th>المسمى / الدور</th>
              <th>الراتب الأساسي</th>
              <th>سقف الآجل</th>
              <th>سلف قائمة</th>
              <th>مشتريات آجلة</th>
              <th>صلاحية Superuser</th>
              <th>أمان الحساب</th>
              <th>الشاشات المسموح بها</th>
              <th>ملاحظات</th>
            </tr>
          </thead>
          <tbody>
            ${usersList.map((u, idx)=>{
              const uKey = getUserKey(u);
              const isSelected = selectedUser && getUserKey(selectedUser) === uKey;
              const secs = Array.isArray(u.Sections) ? u.Sections : String(u.Sections||'').split(',').map(s=>s.trim()).filter(Boolean);
              const isAdmin = u.Role === 'admin';
              const isSuper = isAdmin || !!u.Superuser || !!u.superuser;
              const b = (typeof computeEmployeeBalances === 'function')
                ? computeEmployeeBalances(u.Name, state)
                : { salary: Number(u.Salary)||0, purchasesCreditLimit: Number(u.PurchasesCreditLimit)||0, advancesBalance: 0, purchasesBalance: 0, totalDueFromEmployee: 0 };

              return `
                <tr class="selectable-row ${isSelected ? 'selected-row' : ''}" data-select-uid="${escapeHtml(uKey)}">
                  <td class="tcb-check-col">
                    <input type="radio" class="tcb-radio" name="selectedUserRow" value="${escapeHtml(uKey)}" ${isSelected ? 'checked' : ''} aria-label="تحديد ${escapeHtml(u.Name)}">
                  </td>
                  <td class="mono" style="color:var(--ink-secondary);">${idx+1}</td>
                  <td>
                    <div style="font-weight:900;font-size:13px;color:var(--ink);white-space:nowrap;">${escapeHtml(u.Name)}</div>
                    ${u.ID ? `<div class="mono" style="font-size:10px;color:var(--ink-secondary);">${escapeHtml(u.ID)}</div>` : ''}
                  </td>
                  <td>
                    <span class="status-badge ${isAdmin ? 'st-done' : 'st-check'}" style="font-size:10.5px;white-space:nowrap;">
                      ${isAdmin ? 'مدير عام' : (u.Role === 'cashier' ? 'كاشير مبيعات' : (u.Role === 'technician' ? 'فني صيانة' : (u.Role === 'accountant' ? 'محاسب مالي' : (u.Role === 'storekeeper' ? 'أمين مخزن' : escapeHtml(u.Role)))))}
                    </span>
                  </td>
                  <td class="mono font-bold" style="color:var(--ink);white-space:nowrap;">${b.salary.toLocaleString()} ج.م</td>
                  <td class="mono font-bold" style="color:#0284c7;white-space:nowrap;">${b.purchasesCreditLimit.toLocaleString()} ج.م</td>
                  <td class="mono font-bold" style="color:${b.advancesBalance>0?'#b45309':'var(--ink-secondary)'};white-space:nowrap;">
                    ${b.advancesBalance>0 ? `<span class="badge red">${b.advancesBalance.toLocaleString()} ج.م</span>` : '0.00'}
                  </td>
                  <td class="mono font-bold" style="color:${b.purchasesBalance>0?'#9d174d':'var(--ink-secondary)'};white-space:nowrap;">
                    ${b.purchasesBalance>0 ? `<span class="badge orange">${b.purchasesBalance.toLocaleString()} ج.م</span>` : '0.00'}
                  </td>
                  <td style="white-space:nowrap;">
                    ${isSuper ? `
                      <span class="status-badge" style="background:#fee2e2;color:#991b1b;border:1px solid #fecaca;font-size:10.5px;font-weight:900;display:inline-flex;align-items:center;gap:4px;">
                        Superuser (مباشر)
                      </span>
                    ` : `
                      <span class="status-badge" style="background:var(--paper3);color:var(--ink-secondary);border:1px solid var(--line);font-size:10.5px;display:inline-flex;align-items:center;gap:4px;">
                        يتطلب إذن المدير
                      </span>
                    `}
                  </td>
                  <td style="white-space:nowrap;">
                    ${(() => {
                      const h = (typeof getUserAuthHealth === 'function') ? getUserAuthHealth(u) : { label: 'مشفّر', tone: 'green', icon: 'shieldCheck' };
                      return `
                        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                          <span class="auth-health-badge tone-${h.tone}">${getSvgIcon(h.icon, 11)} ${escapeHtml(h.label)}</span>
                          ${u.PinEnabled ? `<span class="auth-health-badge tone-blue">PIN</span>` : ''}
                        </div>
                      `;
                    })()}
                  </td>
                  <td>
                    <div style="display:flex;gap:3px;flex-wrap:wrap;max-width:180px;">
                      ${secs.length === 0 ? '<span style="color:var(--red);font-size:11px;">لا توجد شاشات</span>' : (
                        secs.slice(0, 3).map(s => {
                          const info = SECTION_INFO[s] || { label: s, icon: getSvgIcon('folder', 12) };
                          return `<span class="status-badge" style="background:var(--paper3);border:1px solid var(--line);font-size:10px;padding:1px 5px;white-space:nowrap;">${info.label}</span>`;
                        }).join('') + (secs.length > 3 ? `<span class="status-badge mono" style="background:var(--primary-light);color:var(--primary-text);font-size:10px;padding:1px 5px;" title="${escapeHtml(secs.join(', '))}">+${secs.length - 3}</span>` : '')
                      )}
                    </div>
                  </td>
                  <td style="font-size:11px;color:var(--ink-secondary);max-width:160px;">${escapeHtml(u.Notes || '-')}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  function updateUsersControlBarUI(){
    const u = usersList.find(x => getUserKey(x) === state._selectedUserId) || null;
    const statusEl = document.getElementById('usersTcbStatus');
    if(statusEl){
      statusEl.className = `tcb-status ${u ? 'has-selection' : ''}`;
      statusEl.innerHTML = u
        ? `<span>المحدد:</span><span class="tcb-selected-chip">${getSvgIcon("users", 13)} ${escapeHtml(u.Name)}</span>`
        : `<span>اضغط على أي صف لتفعيل إجراءات المستخدم</span>`;
    }
    const canDel = !!(u && String(u.Name || '').toLowerCase() !== 'admin' && (!state.user || String(state.user.name || '').toLowerCase() !== String(u.Name || '').toLowerCase()));
    main.querySelectorAll('[data-tcb-useract]').forEach(b => {
      const a = b.dataset.tcbUseract;
      b.disabled = (a === 'del') ? !canDel : !u;
    });
    main.querySelectorAll('tr[data-select-uid]').forEach(tr => {
      const match = tr.dataset.selectUid === state._selectedUserId;
      tr.classList.toggle('selected-row', match);
      const radio = tr.querySelector('input.tcb-radio');
      if(radio) radio.checked = match;
    });
  }

  main.querySelectorAll('tr[data-select-uid]').forEach(tr => {
    tr.onclick = () => {
      state._selectedUserId = tr.dataset.selectUid;
      updateUsersControlBarUI();
    };
    tr.ondblclick = () => {
      const u = usersList.find(x => getUserKey(x) === tr.dataset.selectUid);
      if(u) openUserModal(u);
    };
  });

  // Buttons
  document.getElementById('addNewUserBtn').onclick = ()=>openUserModal();
  document.getElementById('exportUsersExcelBtn').onclick = ()=>exportUsersToExcel(usersList);

  const navAdvBtn = document.getElementById('navToAdvancesBtn');
  if(navAdvBtn){
    navAdvBtn.onclick = () => {
      state.currentSection = 'finance';
      state.financeTab = 'advances';
      state.hrTab = 'advances';
      render();
    };
  }

  const navPayBtn = document.getElementById('navToPayrollBtn');
  if(navPayBtn){
    navPayBtn.onclick = () => {
      if(typeof openMonthlyPayrollModal === 'function'){
        openMonthlyPayrollModal(() => renderUsersManagementPage(main));
      } else {
        state.currentSection = 'finance';
        state.financeTab = 'payroll';
        state.hrTab = 'payroll';
        render();
      }
    };
  }

  const importTechBtn = document.getElementById('importTechsAsUsersBtn');
  if(importTechBtn){
    importTechBtn.onclick = async ()=>{
      const techs = state.technicians || [];
      const createdCreds = [];
      let failCount = 0;
      for(const t of techs){
        if(!state.users.some(u => u.Name.toLowerCase() === t.toLowerCase())){
          const tempPass = Array.from(crypto.getRandomValues(new Uint8Array(6))).map(b => b.toString(16).padStart(2,'0')).join('').slice(0, 10);
          try {
            await saveUserRemote({
              ID: 'usr_' + Date.now() + '_' + Math.floor(Math.random()*1000),
              Name: t,
              Password: tempPass,
              Role: 'technician',
              Sections: 'maintenance',
              Notes: 'تم استيراده تلقائياً من قائمة الفنيين — يرجى تغيير كلمة المرور'
            });
            createdCreds.push({ name: t, pass: tempPass });
          } catch(err){
            failCount++;
            console.warn('importTechsAsUsersBtn error for', t, err);
          }
        }
      }
      if(createdCreds.length > 0){
        const credModal = document.createElement('div');
        credModal.className = 'modal-overlay';
        credModal.innerHTML = `<div class="modal-content" style="max-width:480px;">
          <h3 style="margin-top:0;">تم استيراد ${createdCreds.length} فني — احفظ كلمات المرور المؤقتة</h3>
          <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:10px;">تظهر كلمات المرور مرة واحدة فقط. يرجى تسليمها وتغييرها فور أول دخول.</div>
          <div class="table-wrap"><table><thead><tr><th>المستخدم</th><th>كلمة المرور المؤقتة</th></tr></thead><tbody>
            ${createdCreds.map(c => `<tr><td><b>${escapeHtml(c.name)}</b></td><td class="mono font-bold">${escapeHtml(c.pass)}</td></tr>`).join('')}
          </tbody></table></div>
          ${failCount ? `<div style="color:var(--red);font-size:12px;margin-top:8px;">فشل استيراد ${failCount} حساب.</div>` : ''}
          <div class="actions-row" style="margin-top:12px;"><button class="btn btn-primary btn-sm" id="closeCredsBtn">تم الحفظ</button></div>
        </div>`;
        document.body.appendChild(credModal);
        credModal.querySelector('#closeCredsBtn').onclick = () => credModal.remove();
        renderUsersManagementPage(main);
      } else if(failCount > 0){
        showToast(`تعذر استيراد ${failCount} فني`, 'error');
      } else {
        showToast('جميع الفنيين مسجلون بالفعل كمستخدمين', 'info');
      }
    };
  }

  // Unified Control Bar actions
  main.querySelectorAll('[data-tcb-useract]').forEach(btn => {
    btn.onclick = async ()=>{
      const u = usersList.find(x => getUserKey(x) === state._selectedUserId);
      if(!u){
        showToast('يرجى تحديد مستخدم من الجدول أولاً', 'warning');
        return;
      }
      const act = btn.dataset.tcbUseract;

      if(act === 'advance'){
        if(typeof openDisburseAdvanceModal === 'function'){
          openDisburseAdvanceModal(u.Name, () => renderUsersManagementPage(main));
        }
        return;
      }

      if(act === 'statement'){
        if(typeof openEmployeeStatementModal === 'function'){
          openEmployeeStatementModal(u.Name);
        }
        return;
      }

      if(act === 'resetPass'){
        if(!navigator.onLine){ showToast('إصدار كلمة مرور مؤقتة يتطلب اتصالاً مباشراً بالسحابة', 'warning'); return; }
        const tmp = (typeof generateTempPassword === 'function') ? generateTempPassword(12) : ('Mk-' + Date.now().toString(36));
        if(!confirm(`سيتم توليد كلمة مرور مؤقتة جديدة للمستخدم (${u.Name}) وإنهاء جميع جلساته الحالية مع إلزامه بتغييرها عند الدخول القادم. متابعة؟`)) return;
        try {
          if(typeof resetUserPasswordRemote === 'function'){
            await resetUserPasswordRemote({ userId: u.ID || '', username: u.Name, tempPassword: tmp, mustChangePassword: true });
          } else {
            await saveUserRemote({ ...u, Password: tmp, MustChangePassword: true });
          }
          u.MustChangePassword = true;
          u.PasswordState = 'must_change';
          showCredentialHandoffModal([{ name: u.Name, pass: tmp, phone: u.Phone || '', mustChange: true }]);
          renderUsersManagementPage(main);
        } catch(err){
          showToast('تعذر إعادة تعيين كلمة المرور: ' + (err.message || err), 'error');
        }
        return;
      }

      if(act === 'revoke'){
        if(!navigator.onLine){ showToast('إنهاء الجلسات يتطلب اتصالاً بالسحابة', 'warning'); return; }
        if(!confirm(`إنهاء جميع الجلسات النشطة للمستخدم (${u.Name}) على كافة الأجهزة؟`)) return;
        try {
          if(typeof revokeUserSessionsRemote === 'function'){
            await revokeUserSessionsRemote(u.Name);
            showToast(`تم إنهاء كافة جلسات (${u.Name}) بنجاح`, 'success');
          }
        } catch(err){
          showToast('تعذر إنهاء الجلسات: ' + (err.message || err), 'error');
        }
        return;
      }

      if(act === 'edit'){
        openUserModal(u);
      }
      if(act === 'del'){
        if(String(u.Name || '').toLowerCase() === 'admin'){
          showToast('لا يمكن حذف حساب المدير العام الأساسي للنظام', 'error');
          return;
        }
        if(state.user && (String(state.user.name || '').toLowerCase() === String(u.Name || '').toLowerCase() || (u.ID && state.user.id === u.ID))){
          showToast('لا يمكنك حذف حسابك الحالي أثناء تسجيل الدخول به', 'error');
          return;
        }

        requestAdminAuthorization({
          action: 'حذف مستخدم نظام',
          entityType: 'مستخدم وصلاحيات',
          entityId: u.ID || u.Name,
          entityTitle: `المستخدم (${u.Name}) [الدور: ${u.Role}]`,
          onApproved: async ()=>{
            try{
              await deleteUserRemote(u.ID || u.Name);
              try {
                recordAuditLog('حذف مستخدم', 'users', `تم حذف حساب المستخدم (${u.Name}) والدور (${u.Role}) بنجاح`, u.ID || u.Name, 'معتمد');
              } catch(e){}
              showToast(`تم حذف المستخدم (${u.Name}) بنجاح`, 'success');
              renderUsersManagementPage(main);
            }catch(e){
              showToast('تعذر الحذف: ' + e.message, 'error');
            }
          }
        });
      }
    };
  });
}

function renderUsersSectionApp(app){
  if(!canUserAccessSection('users')){
    showToast('ليس لديك صلاحية للوصول لإدارة المستخدمين والصلاحيات', 'error');
    state.currentSection = null;
    return render();
  }

  app.innerHTML = `
    <div class="sidebar">
      ${brandHtml("إدارة المستخدمين")}
      ${sectionSwitcherHtml()}
      <div class="sidebar-nav-wrap">
        <div class="nav-section">إدارة النظام</div>
        <div class="nav-item active"><span class="nav-item-icon">${getSvgIcon("users", 16)}</span><span>المستخدمين والصلاحيات</span></div>
        ${canUserAccessSection('audit') ? `<div class="nav-item" id="usersToAuditNav"><span class="nav-item-icon">${getSvgIcon("shield", 16)}</span><span>الرقابة والتصاريح</span></div>` : ''}
        ${canUserAccessSection('settings') ? `<div class="nav-item" id="usersToSettingsNav"><span class="nav-item-icon">${getSvgIcon("settings", 16)}</span><span>الإعدادات العامة</span></div>` : ''}
      </div>
      ${sidebarFootHtml()}
    </div>
    <main id="main"></main>
  `;
  const sw = document.getElementById('switchSectionBtn');
  if(sw) sw.onclick = ()=>{ state.currentSection = null; render(); };
  attachSidebarHandlers();
  const toAud = document.getElementById('usersToAuditNav');
  if(toAud) toAud.onclick = ()=>{ state.currentSection = 'audit'; render(); };
  const toSet = document.getElementById('usersToSettingsNav');
  if(toSet) toSet.onclick = ()=>{ state.currentSection = 'settings'; render(); };
  renderUsersManagementPage(document.getElementById('main'));
}

/* ---------------- Audit & Control Section Application ---------------- */
function renderAuditSectionApp(app){
  if(!canUserAccessSection('audit')){
    showToast('ليس لديك صلاحية للوصول لمركز الرقابة والتصاريح', 'error');
    state.currentSection = null;
    return render();
  }
  if(!state.auditTab) state.auditTab = 'logs';
  const pendingCount = (state.authRequests || []).filter(r => r.status === 'pending').length;
  const hasSysNav = canUserAccessSection('users') || canUserAccessSection('settings');

  app.innerHTML = `
    <div class="sidebar">
      ${brandHtml("الرقابة والتصاريح")}
      ${sectionSwitcherHtml()}
      <div class="sidebar-nav-wrap">
        <div class="nav-section">الإدارة والرقابة</div>
        <div class="nav-item ${state.auditTab==='logs'?'active':''}" id="auditNavLogs">
          <span class="nav-item-icon">${getSvgIcon("shield", 16)}</span><span>سجل الرقابة الشامل</span>
        </div>
        <div class="nav-item ${state.auditTab==='requests'?'active':''}" id="auditNavRequests">
          <span class="nav-item-icon">${getSvgIcon("lock", 16)}</span><span>تصاريح الحذف والعمليات</span>
          ${pendingCount > 0 ? `<span class="status-badge st-reject" style="font-size:11px;padding:2px 7px;">${pendingCount}</span>` : ''}
        </div>

        ${hasSysNav ? `
          <div class="nav-section">إدارة النظام</div>
          ${canUserAccessSection('users') ? `
            <div class="nav-item" id="auditToUsersNav">
              <span class="nav-item-icon">${getSvgIcon("users", 16)}</span><span>المستخدمين والصلاحيات</span>
            </div>
          ` : ''}
          ${canUserAccessSection('settings') ? `
            <div class="nav-item" id="auditToSettingsNav">
              <span class="nav-item-icon">${getSvgIcon("settings", 16)}</span><span>الإعدادات العامة</span>
            </div>
          ` : ''}
        ` : ''}
      </div>
      ${sidebarFootHtml()}
    </div>
    <main id="main"></main>
  `;

  const sw = document.getElementById('switchSectionBtn');
  if(sw) sw.onclick = ()=>{ state.currentSection = null; render(); };
  attachSidebarHandlers();

  const navLogs = document.getElementById('auditNavLogs');
  if(navLogs) navLogs.onclick = ()=>{ state.auditTab = 'logs'; renderAuditSectionApp(app); };

  const navReqs = document.getElementById('auditNavRequests');
  if(navReqs) navReqs.onclick = ()=>{ state.auditTab = 'requests'; renderAuditSectionApp(app); };

  const toUsers = document.getElementById('auditToUsersNav');
  if(toUsers) toUsers.onclick = ()=>{ state.currentSection = 'users'; render(); };

  const toSet = document.getElementById('auditToSettingsNav');
  if(toSet) toSet.onclick = ()=>{ state.currentSection = 'settings'; render(); };

  renderAuditCenterPage(document.getElementById('main'));
  fetchServerAuditLogs().then(() => {
    const m = document.getElementById('main');
    if (m && state.currentSection === 'audit') {
      renderAuditCenterPage(m);
    }
  });
}

/* ---------------- Audit & Control Center (مركز الرقابة والتدقيق وتصاريح العمليات) ---------------- */

async function fetchServerAuditLogs(){
  if(state.user && (state.user.role === 'admin' || !!state.user.superuser || !!state.user.Superuser)){
    try {
      const res = await apiGet('getAuditLog');
      if(res && res.ok && Array.isArray(res.logs)){
        state.auditLogs = res.logs.map(r => ({
          id: r.RowHash || ('srv_' + r.Timestamp),
          timestamp: r.Timestamp ? new Date(r.Timestamp).toISOString() : new Date().toISOString(),
          user: r.User || 'نظام',
          role: r.Role || 'staff',
          action: r.Action || '',
          section: r.RefType || '',
          details: r.Details || '',
          refId: r.ReceiptID || '',
          status: r.Status || 'success',
          rowHash: r.RowHash || ''
        })).reverse();
        setCache('audit_logs', state.auditLogs);
      }
    } catch(err){
      console.warn('fetchServerAuditLogs error:', err);
    }
  }
}

function exportAuditLogsToExcel(list){
  const headers = ['#', 'التاريخ والوقت', 'المستخدم', 'الدور', 'نوع العملية', 'القسم', 'البيان والتفاصيل', 'المرجع', 'الحالة'];
  const rows = (list || []).map((l, idx) => [
    idx + 1,
    _usrCsvCell(new Date(l.timestamp).toLocaleString('ar-EG')),
    _usrCsvCell(l.user || ''),
    _usrCsvCell(l.role === 'admin' ? 'مدير عام' : 'موظف'),
    _usrCsvCell(l.action || ''),
    _usrCsvCell(l.section || ''),
    _usrCsvCell(l.details || ''),
    _usrCsvCell(l.refId || ''),
    _usrCsvCell(l.status || '')
  ]);
  downloadCSV(`audit_logs_${_usrToday()}.csv`, headers, rows);
}

function renderAuditCenterPage(main){
  if(!canUserAccessSection('audit')){
    main.innerHTML = `<div class="empty">عفواً: قسم الرقابة وتصاريح العمليات غير متاح لهذا الحساب.</div>`;
    return;
  }

  const activeTab = state.auditTab || 'logs'; // 'logs' | 'requests' | 'policies'
  const allLogs = state.auditLogs || [];
  const allRequests = state.authRequests || [];
  const pendingRequests = allRequests.filter(r => r.status === 'pending');

  // Filtering Logs
  let filteredLogs = allLogs;
  if(state.auditActionFilter && state.auditActionFilter !== 'all'){
    filteredLogs = filteredLogs.filter(l => (l.action||'').includes(state.auditActionFilter) || (l.section||'').includes(state.auditActionFilter));
  }
  if(state.auditUserFilter && state.auditUserFilter !== 'all'){
    filteredLogs = filteredLogs.filter(l => l.user === state.auditUserFilter);
  }
  if(state.auditDateFilter && state.auditDateFilter !== 'all'){
    const todayStr = new Date().toISOString().slice(0,10);
    if(state.auditDateFilter === 'today'){
      filteredLogs = filteredLogs.filter(l => (l.timestamp||'').slice(0,10) === todayStr);
    } else if(state.auditDateFilter === 'yesterday'){
      const y = new Date(); y.setDate(y.getDate()-1);
      const yStr = y.toISOString().slice(0,10);
      filteredLogs = filteredLogs.filter(l => (l.timestamp||'').slice(0,10) === yStr);
    } else if(state.auditDateFilter === 'week'){
      const w = new Date(); w.setDate(w.getDate()-7);
      const wStr = w.toISOString().slice(0,10);
      filteredLogs = filteredLogs.filter(l => (l.timestamp||'').slice(0,10) >= wStr);
    } else if(state.auditDateFilter === 'month'){
      const mStr = todayStr.slice(0,7) + '-01';
      filteredLogs = filteredLogs.filter(l => (l.timestamp||'').slice(0,10) >= mStr);
    }
  }
  if(state.auditSearchQ){
    const q = state.auditSearchQ.trim().toLowerCase();
    filteredLogs = filteredLogs.filter(l =>
      (l.action||'').toLowerCase().includes(q) ||
      (l.details||'').toLowerCase().includes(q) ||
      (l.user||'').toLowerCase().includes(q) ||
      (l.section||'').toLowerCase().includes(q) ||
      (l.refId||'').toLowerCase().includes(q)
    );
  }

  main.innerHTML = `
    <div class="top-header">
      <div>
        <h2 class="page-title">${getSvgIcon("shield", 22)} مركز الرقابة والتدقيق وتصاريح العمليات</h2>
        <div class="subtitle mono" style="font-size:12px;color:var(--ink-secondary);">${allLogs.length} حركة مسجلة</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-ghost btn-sm" id="exportAuditExcelBtn">${getSvgIcon("download", 13)} تصدير السجل Excel</button>
        <button class="btn btn-primary btn-sm" id="refreshAuditBtn">${getSvgIcon("refresh", 13)} تحديث السجل</button>
      </div>
    </div>

    <!-- KPIs -->
    <div class="stat-grid" style="grid-template-columns:repeat(auto-fit, minmax(210px, 1fr));gap:12px;margin-bottom:16px;">
      <div class="stat-card blue">
        <div class="top-row"><span class="lbl">إجمالي العمليات الموثقة</span><div class="icon-box">${getSvgIcon("fileText", 18)}</div></div>
        <div class="num mono">${allLogs.length}</div>
        <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">تسجيل لحظي مشفر للأنشطة</div>
      </div>
      <div class="stat-card red" style="${pendingRequests.length>0?'border:2px solid #ef4444;background:#fef2f2;':''}">
        <div class="top-row"><span class="lbl" style="font-weight:800;color:#b91c1c;">طلبات تصاريح حذف معلقة</span><div class="icon-box" style="background:#fee2e2;color:#b91c1c;">${getSvgIcon("clock", 18)}</div></div>
        <div class="num mono" style="color:#b91c1c;">${pendingRequests.length}</div>
        <div style="font-size:11px;color:#991b1b;margin-top:2px;">${pendingRequests.length>0?'تتطلب قراراً إدارياً الآن':'لا توجد طلبات معلقة'}</div>
      </div>
      <div class="stat-card green">
        <div class="top-row"><span class="lbl">تصاريح الحذف المعتمدة</span><div class="icon-box">${getSvgIcon("check", 18)}</div></div>
        <div class="num mono">${allRequests.filter(r=>r.status==='approved').length}</div>
        <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">حذف قانوني موثق ومصرح به</div>
      </div>
      <div class="stat-card purple">
        <div class="top-row"><span class="lbl">المستخدمين تحت الرقابة</span><div class="icon-box">${getSvgIcon("users", 18)}</div></div>
        <div class="num mono">${(state.users||[]).length}</div>
        <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">حسابات موظفين وفنيين وكاشير</div>
      </div>
    </div>

    <!-- Sub-tabs navigation -->
    <div class="chip-group" id="auditSubTabs" style="margin-bottom:14px;border-bottom:1px solid var(--line);padding-bottom:8px;">
      <div class="chip ${activeTab==='logs'?'sel':''}" data-atab="logs" style="font-weight:800;padding:8px 16px;">
        ${getSvgIcon("fileText", 14)} سجل وتتبع العمليات الشامل (${allLogs.length})
      </div>
      <div class="chip ${activeTab==='requests'?'sel':''}" data-atab="requests" style="font-weight:800;padding:8px 16px;${pendingRequests.length>0?'border-color:#ef4444;color:#b91c1c;background:#fee2e2;':''}">
        ${getSvgIcon("lock", 14)} صندوق تصاريح وطلبات الحذف ${pendingRequests.length>0?`<span class="badge" style="background:#ef4444;color:#fff;border-radius:10px;padding:1px 6px;margin-right:4px;">${pendingRequests.length}</span>`:''}
      </div>
      <div class="chip ${activeTab==='policies'?'sel':''}" data-atab="policies" style="font-weight:800;padding:8px 16px;">
        ${getSvgIcon("settings", 14)} سياسات الرقابة والصلاحيات
      </div>
    </div>

    <!-- TAB CONTENT -->
    ${activeTab === 'logs' ? `
      <!-- Filter Bar for Audit Logs -->
      <div class="filters-bar" style="margin-bottom:12px;flex-wrap:wrap;">
        <select id="auditActionFilterSelect" style="min-width:170px;">
          <option value="all" ${state.auditActionFilter==='all'?'selected':''}>كل أنواع العمليات (الكل)</option>
          <option value="حذف" ${state.auditActionFilter==='حذف'?'selected':''}>عمليات الحذف والتصاريح</option>
          <option value="تغيير حالة" ${state.auditActionFilter==='تغيير حالة'?'selected':''}>تغيير حالات الأجهزة</option>
          <option value="دفعة" ${state.auditActionFilter==='دفعة'?'selected':''}>سداد ومقبوضات نقدية</option>
          <option value="مبيعات" ${state.auditActionFilter==='مبيعات'?'selected':''}>مبيعات الكاشير POS</option>
          <option value="مخزن" ${state.auditActionFilter==='مخزن'?'selected':''}>حركات وتعديل المخزن</option>
          <option value="فاتورة" ${state.auditActionFilter==='فاتورة'?'selected':''}>الفواتير والمطبوعات</option>
          <option value="دخول" ${state.auditActionFilter==='دخول'?'selected':''}>تسجيل الدخول والأمان</option>
        </select>

        <select id="auditUserFilterSelect" style="min-width:160px;">
          <option value="all" ${state.auditUserFilter==='all'?'selected':''}>كل المستخدمين (الكل)</option>
          ${(state.users||[]).map(u => `<option value="${escapeHtml(u.Name)}" ${state.auditUserFilter===u.Name?'selected':''}>${escapeHtml(u.Name)} (${u.Role==='admin'?'مدير':'موظف'})</option>`).join('')}
        </select>

        <div class="chip-group" id="auditDateChips">
          <div class="chip ${state.auditDateFilter==='all'?'sel':''}" data-adchip="all">كل الأوقات</div>
          <div class="chip ${state.auditDateFilter==='today'?'sel':''}" data-adchip="today">اليوم</div>
          <div class="chip ${state.auditDateFilter==='yesterday'?'sel':''}" data-adchip="yesterday">أمس</div>
          <div class="chip ${state.auditDateFilter==='week'?'sel':''}" data-adchip="week">آخر 7 أيام</div>
          <div class="chip ${state.auditDateFilter==='month'?'sel':''}" data-adchip="month">هذا الشهر</div>
        </div>

        <input id="auditSearchInp" placeholder="بحث في السجل، البيان، المرجع، أو التفاصيل..." value="${escapeHtml(state.auditSearchQ||'')}" style="flex:1;min-width:200px;">
        ${(state.auditSearchQ || state.auditActionFilter!=='all' || state.auditUserFilter!=='all' || state.auditDateFilter!=='all') ? `<button class="btn btn-ghost btn-sm" id="clearAuditFilters">إعادة ضبط</button>` : ''}
      </div>

      <!-- Logs Table -->
      <div class="card">
        ${filteredLogs.length === 0 ? '<div class="empty">لا توجد حركات مسجلة في سجل الرقابة مطابقة للفلتر الحالي.</div>' : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:40px;">#</th>
                  <th>التاريخ والوقت</th>
                  <th>المستخدم والدور</th>
                  <th>نوع العملية</th>
                  <th>القسم</th>
                  <th>البيان والتفاصيل الكاملة</th>
                  <th>المرجع</th>
                  <th style="text-align:center;">الحالة والاعتماد</th>
                </tr>
              </thead>
              <tbody>
                ${filteredLogs.map((l, idx) => {
                  const isDelete = (l.action||'').includes('حذف');
                  const isPay = (l.action||'').includes('سداد') || (l.action||'').includes('دفعة');
                  const isSale = (l.action||'').includes('بيع') || (l.action||'').includes('POS');
                  const isStatus = (l.action||'').includes('حالة');

                  const safeAction = escapeHtml(l.action || '');
                  let actBadge = `<span class="badge" style="background:#f1f5f9;color:#334155;font-weight:800;border:1px solid #cbd5e1;">${safeAction}</span>`;
                  if(isDelete) actBadge = `<span class="badge" style="background:#fee2e2;color:#b91c1c;font-weight:800;border:1px solid #fecaca;">${safeAction}</span>`;
                  else if(isPay) actBadge = `<span class="badge" style="background:#e0f2fe;color:#0369a1;font-weight:800;border:1px solid #bae6fd;">${safeAction}</span>`;
                  else if(isSale) actBadge = `<span class="badge" style="background:#dcfce7;color:#15803d;font-weight:800;border:1px solid #bbf7d0;">${safeAction}</span>`;
                  else if(isStatus) actBadge = `<span class="badge" style="background:#fef3c7;color:#b45309;font-weight:800;border:1px solid #fde68a;">${safeAction}</span>`;

                  return `
                    <tr>
                      <td class="mono" style="font-size:11px;color:var(--ink-secondary);font-weight:bold;">${filteredLogs.length - idx}</td>
                      <td style="font-size:11.5px;color:var(--ink-secondary);white-space:nowrap;" class="mono">${new Date(l.timestamp).toLocaleString('ar-EG', {dateStyle:'short', timeStyle:'short'})}</td>
                      <td>
                        <div style="font-weight:800;font-size:12.5px;">${escapeHtml(l.user)}</div>
                        <div style="font-size:10.5px;color:var(--ink-secondary);">${l.role==='admin'?'مدير عام':'موظف'}</div>
                      </td>
                      <td>${actBadge}</td>
                      <td><span style="font-size:11.5px;color:var(--ink-secondary);font-weight:600;">${escapeHtml(l.section||'-')}</span></td>
                      <td style="font-size:12.5px;line-height:1.4;max-width:320px;">
                        <div>${escapeHtml(l.details||'-')}</div>
                      </td>
                      <td class="mono" style="font-size:11.5px;color:var(--primary);">${escapeHtml(l.refId||'-')}</td>
                      <td style="text-align:center;">
                        <span class="status-badge ${l.status==='مرفوض'?'st-failed':(l.status==='بتصريح فوري'?'st-done':(l.status==='بانتظار الموافقة'?'st-repair':'st-check'))}" style="font-size:10.5px;">
                          ${l.status==='بتصريح فوري'?'بتصريح فوري':(l.status==='معتمد'?'معتمد':(l.status==='مرفوض'?'مرفوض':escapeHtml(l.status||'مسجل')))}
                        </span>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    ` : ''}

    ${activeTab === 'requests' ? `
      <!-- PENDING REQUESTS -->
      <div style="margin-bottom:20px;">
        <h3 style="font-size:15px;margin-bottom:10px;display:flex;align-items:center;gap:8px;">
          <span>${getSvgIcon("clock", 14)} طلبات بانتظار قرار المدير العام</span>
          <span class="badge" style="background:${pendingRequests.length>0?'#ef4444':'#64748b'};color:#fff;">${pendingRequests.length} طلب</span>
        </h3>

        ${pendingRequests.length === 0 ? `
          <div class="card" style="padding:24px;text-align:center;color:var(--ink-secondary);background:var(--paper2);">
            <div style="margin-bottom:6px;">${getSvgIcon('check', 24)}</div>
            <div style="font-weight:700;font-size:13.5px;color:var(--ink);">صندوق التصاريح فارغ!</div>
            <div style="font-size:12px;margin-top:2px;">لا توجد أي طلبات حذف أو تعديلات معلقة من الموظفين حالياً.</div>
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:12px;">
            ${pendingRequests.map(req => `
              <div class="card" style="border-right:5px solid #ef4444;background:#fff;padding:16px;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                      <span style="display:inline-flex;">${getSvgIcon('lock', 18)}</span>
                      <span style="font-weight:900;font-size:14.5px;color:var(--ink);">${escapeHtml(req.action)}</span>
                      <span class="badge" style="background:#fee2e2;color:#b91c1c;font-weight:800;border:1px solid #fecaca;font-size:11px;">${escapeHtml(req.entityType)}</span>
                    </div>
                    <div style="font-size:13px;color:var(--ink);margin-bottom:6px;">
                      العنصر المستهدف: <b class="mono" style="color:#b91c1c;">${escapeHtml(req.entityTitle)}</b>
                    </div>
                    <div style="background:#f8fafc;border:1px dashed #cbd5e1;padding:8px 12px;border-radius:6px;margin-bottom:8px;">
                      <div style="font-size:11px;color:var(--ink-secondary);font-weight:700;">سبب طلب الحذف الموضح من الموظف:</div>
                      <div style="font-size:12.5px;color:var(--ink);font-weight:800;margin-top:2px;">"${escapeHtml(req.reason)}"</div>
                    </div>
                    <div style="font-size:11.5px;color:var(--ink-secondary);">
                      مقدم الطلب: <b>${escapeHtml(req.reqUser)}</b> • التوقيت: <span class="mono">${new Date(req.timestamp).toLocaleString('ar-EG')}</span>
                    </div>
                  </div>

                  <div style="display:flex;gap:8px;align-items:center;">
                    <button class="btn btn-green btn-sm" data-approveauth="${escapeHtml(req.id)}" style="font-weight:800;padding:8px 14px;">
                      ${getSvgIcon("check", 13)} موافقة واعتماد الحذف الآن
                    </button>
                    <button class="btn btn-red btn-sm" data-rejectauth="${escapeHtml(req.id)}" style="font-weight:800;padding:8px 14px;">
                      ${getSvgIcon("x", 13)} رفض الطلب
                    </button>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      <!-- RESOLVED REQUESTS ARCHIVE -->
      <div class="card" style="margin-top:20px;">
        <h3 style="font-size:14px;margin-bottom:10px;display:flex;align-items:center;gap:6px;">${getSvgIcon("archive", 16)} أرشيف طلبات التصاريح السابقة</h3>
        ${allRequests.filter(r => r.status !== 'pending').length === 0 ? '<div class="empty">لا توجد طلبات سابقة بالأرشيف.</div>' : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>الموظف</th>
                  <th>العملية والعنصر</th>
                  <th>سبب الحذف</th>
                  <th>القرار الإداري</th>
                  <th>المعتمد / الرافض</th>
                </tr>
              </thead>
              <tbody>
                ${allRequests.filter(r => r.status !== 'pending').map(req => `
                  <tr>
                    <td class="mono" style="font-size:11.5px;color:var(--ink-secondary);white-space:nowrap;">${cleanDate(req.timestamp)}</td>
                    <td style="font-weight:700;">${escapeHtml(req.reqUser)}</td>
                    <td>
                      <div style="font-weight:800;font-size:12.5px;">${escapeHtml(req.action)}</div>
                      <div class="mono" style="font-size:11px;color:var(--ink-secondary);">${escapeHtml(req.entityTitle)}</div>
                    </td>
                    <td style="font-size:12px;color:var(--ink);">${escapeHtml(req.reason)}</td>
                    <td>
                      <span class="status-badge ${req.status==='approved'?'st-done':'st-failed'}">
                        ${req.status==='approved'?'تمت الموافقة والحذف':'تم الرفض'}
                      </span>
                    </td>
                    <td style="font-size:12px;">${escapeHtml(req.resolvedBy||'المدير العام')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    ` : ''}

    ${activeTab === 'policies' ? `
      <!-- Security Policies Overview -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(320px, 1fr));gap:14px;">
        <div class="card" style="border-top:4px solid #16a34a;">
          <h3 style="font-size:14.5px;margin-bottom:8px;color:#15803d;display:flex;align-items:center;gap:6px;">
            <span>${getSvgIcon("lock", 16)}</span><span>سياسة الحذف الصارمة (Strict Delete Control)</span>
          </h3>
          <p style="font-size:12.5px;line-height:1.6;color:var(--ink-secondary);margin:0 0 10px;">
            مفعلة تلقائياً: لا يمكن لأي موظف عادي حذف إيصال صيانة، أو فاتورة، أو صنف مخزن، أو حركة مالية إلا بـ <b>تصريح فوري بكلمة مرور المدير</b> أو <b>تقديم طلب تصريح للإدارة</b> للمراجعة في هذا القسم.
          </p>
          <div style="background:#f0fdf4;border:1px solid #bbf7d0;padding:8px 12px;border-radius:6px;font-size:12px;color:#166534;font-weight:700;">
            النظام مؤمّن ضد الحذف العشوائي أو غير المعتمد
          </div>
        </div>

        <div class="card" style="border-top:4px solid #0284c7;">
          <h3 style="font-size:14.5px;margin-bottom:8px;color:#0369a1;display:flex;align-items:center;gap:6px;">
            <span>${getSvgIcon("wallet", 16)}</span><span>ضبط مدفوعات الصيانة ومنع الزيادة</span>
          </h3>
          <p style="font-size:12.5px;line-height:1.6;color:var(--ink-secondary);margin:0 0 10px;">
            مفعلة تلقائياً: يمنع النظام تماماً إدخال أو سداد أي مبلغ أكبر من المبلغ المتبقي على حساب الجهاز. كما يتم التحقق عند إدخال إيصال جديد من عدم تجاوز العربون للتكلفة الكلية.
          </p>
          <div style="background:#f0f9ff;border:1px solid #bae6fd;padding:8px 12px;border-radius:6px;font-size:12px;color:#075985;font-weight:700;">
            منع الأرصدة السالبة والأخطاء الحسابية
          </div>
        </div>

        <div class="card" style="border-top:4px solid #6366f1;">
          <h3 style="font-size:14.5px;margin-bottom:8px;color:#4338ca;display:flex;align-items:center;gap:6px;">
            <span>${getSvgIcon("daily", 16)}</span><span>فصل حسابات اليومية والخزينة</span>
          </h3>
          <p style="font-size:12.5px;line-height:1.6;color:var(--ink-secondary);margin:0 0 10px;">
            مفعلة تلقائياً: يتم فصل إيرادات الصيانة (ح/ 4101) عن مبيعات الكاشير POS (ح/ 4102) في بطاقات إحصائية مستقلة وشرائح تصفية وعمود حسابات صريح، مع منع ازدواجية الفواتير.
          </p>
          <div style="background:#e0e7ff;border:1px solid #c7d2fe;padding:8px 12px;border-radius:6px;font-size:12px;color:#3730a3;font-weight:700;">
            تقارير تقفيل نقدية منفصلة ودقيقة 100%
          </div>
        </div>

        <div class="card" style="border-top:4px solid #dc2626;">
          <h3 style="font-size:14.5px;margin-bottom:8px;color:#b91c1c;display:flex;align-items:center;gap:6px;">
            <span>${getSvgIcon("shield", 16)}</span><span>صلاحية Superuser (بدون طلب موافقة من المدير)</span>
          </h3>
          <p style="font-size:12.5px;line-height:1.6;color:var(--ink-secondary);margin:0 0 10px;">
            تُمكّن المستخدم من حذف وتعديل وإلغاء المعاملات والعمليات مباشرة. أما إذا لم يتم تفعيلها، فعند قيامه بأي عملية حذف، سيطلب منه النظام إدخال سبب الحذف ويتم إرسال إشعار فوري لمدير النظام للموافقة أو الرفض (أو إدخال رمز المشرف).
          </p>
          <div style="background:#fef2f2;border:1px solid #fecaca;padding:8px 12px;border-radius:6px;font-size:12px;color:#991b1b;font-weight:700;">
            تمنح للمستخدمين الموثوقين من شاشة إدارة المستخدمين
          </div>
        </div>
      </div>
    ` : ''}
  `;

  // Bindings
  document.querySelectorAll('#auditSubTabs .chip').forEach(c => {
    c.onclick = ()=>{
      state.auditTab = c.dataset.atab;
      renderAuditCenterPage(main);
    };
  });

  const actFilterSel = document.getElementById('auditActionFilterSelect');
  if(actFilterSel) actFilterSel.onchange = (e)=>{ state.auditActionFilter = e.target.value; renderAuditCenterPage(main); };

  const userFilterSel = document.getElementById('auditUserFilterSelect');
  if(userFilterSel) userFilterSel.onchange = (e)=>{ state.auditUserFilter = e.target.value; renderAuditCenterPage(main); };

  document.querySelectorAll('#auditDateChips .chip').forEach(c => {
    c.onclick = ()=>{
      state.auditDateFilter = c.dataset.adchip;
      renderAuditCenterPage(main);
    };
  });

  const searchInp = document.getElementById('auditSearchInp');
  if(searchInp) searchInp.oninput = (e)=>{ state.auditSearchQ = e.target.value; renderAuditCenterPage(main); };

  const clearBtn = document.getElementById('clearAuditFilters');
  if(clearBtn) clearBtn.onclick = ()=>{
    state.auditActionFilter = 'all';
    state.auditUserFilter = 'all';
    state.auditDateFilter = 'all';
    state.auditSearchQ = '';
    renderAuditCenterPage(main);
  };

  const refreshBtn = document.getElementById('refreshAuditBtn');
  if(refreshBtn) refreshBtn.onclick = async ()=>{
    refreshBtn.disabled = true;
    refreshBtn.textContent = 'جارٍ التحديث...';
    await fetchServerAuditLogs();
    renderAuditCenterPage(main);
  };

  const expBtn = document.getElementById('exportAuditExcelBtn');
  if(expBtn) expBtn.onclick = ()=> exportAuditLogsToExcel(filteredLogs);

  // Approve Authorization Request
  main.querySelectorAll('[data-approveauth]').forEach(btn => {
    btn.onclick = async ()=>{
      const reqId = btn.dataset.approveauth;
      const req = (state.authRequests||[]).find(x => x.id === reqId);
      if(!req) return;

      const ok = await openConfirmModal({
        title: 'اعتماد تصريح الحذف',
        message: `هل أنت متأكد من اعتماد طلب الحذف وحذف (${req.entityTitle}) نهائياً من النظام؟`,
        confirmText: 'اعتماد الحذف النهائي',
        confirmClass: 'btn-danger',
        icon: 'trash'
      });
      if(!ok) return;

      btn.disabled = true; btn.textContent = 'جارٍ التنفيذ...';
      try {
        const eType = String(req.entityType || '');
        const extraOpts = req.supervisorAuthToken ? { supervisorAuthToken: req.supervisorAuthToken } : undefined;
        let delRes = null;

        // Execute the actual deletion/reversal based on entityType
        if(eType.includes('إيصال')){
          delRes = await deleteReceiptRemote(req.entityId, extraOpts);
          if(delRes && delRes.ok === false) throw new Error(delRes.error || 'فشل حذف الإيصال');
          state.receipts = (state.receipts||[]).filter(x => String(x.id) !== String(req.entityId));
        } else if(eType.includes('فاتورة')){
          delRes = await deleteInvoiceRemote(req.entityId, extraOpts);
          if(delRes && delRes.ok === false) throw new Error(delRes.error || 'فشل حذف الفاتورة');
          state.invoices = (state.invoices||[]).filter(x => String(x.ID) !== String(req.entityId));
        } else if(eType.includes('مخزن') || eType.includes('صنف')){
          delRes = await deleteInventoryItemRemote(req.entityId, extraOpts);
          if(delRes && delRes.ok === false) throw new Error(delRes.error || 'فشل حذف الصنف');
          state.inventory = (state.inventory||[]).filter(x => String(x.ID) !== String(req.entityId));
        } else if(eType.includes('دفعة')){
          delRes = await deletePaymentRemote(req.entityId);
          if(delRes && delRes.ok === false) throw new Error(delRes.error || 'فشل حذف الدفعة');
        } else if(eType.includes('مستخدم')){
          delRes = await deleteUserRemote(req.entityId);
          if(delRes && delRes.ok === false) throw new Error(delRes.error || 'فشل حذف المستخدم');
        } else if(eType.includes('مصروف') || eType.includes('يومية') || eType.includes('حركة')){
          delRes = await deleteExpenseRemote(req.entityId, extraOpts);
          if(delRes && delRes.ok === false) throw new Error(delRes.error || 'فشل حذف الحركة');
          state.expenses = (state.expenses||[]).filter(x => String(x.ID) !== String(req.entityId));
        } else if(eType.includes('قيد') && typeof reverseJournalEntryRemote === 'function'){
          delRes = await reverseJournalEntryRemote(req.entityId, `اعتماد عكس قيد بطلب ${req.reqUser}`);
          if(delRes && delRes.ok === false) throw new Error(delRes.error || 'فشل عكس القيد');
        } else {
          throw new Error(`نوع العنصر غير مدعوم للتنفيذ التلقائي: ${eType}`);
        }

        req.status = 'approved';
        req.resolvedBy = state.user ? state.user.name : 'المدير العام';
        req.resolvedAt = new Date().toISOString();
        setCache('auth_requests', state.authRequests);
        if(typeof safeLocalStorageSet === 'function') safeLocalStorageSet('microerp_auth_requests', state.authRequests);
        else { try { localStorage.setItem('microerp_auth_requests', JSON.stringify(state.authRequests)); } catch(e){} }

        recordAuditLog('اعتماد تصريح حذف', eType, `تم اعتماد حذف (${req.entityTitle}) المطلوب من الموظف (${req.reqUser}) بواسطة المدير (${req.resolvedBy})`, req.entityId, (delRes && (delRes.queued || delRes.offline)) ? 'في انتظار المزامنة' : 'معتمد');

        if(delRes && (delRes.queued || delRes.offline)){
          showToast(`تم اعتماد الطلب ووضع الحذف في طابور المزامنة (${req.entityTitle})`, 'warning');
        } else {
          showToast(`تم اعتماد الطلب وحذف (${req.entityTitle}) بنجاح`, 'success');
        }
        renderAuditCenterPage(main);
      } catch(err){
        showToast('تعذر تنفيذ الحذف: ' + (err.message || err), 'error');
        btn.disabled = false; btn.innerHTML = `${getSvgIcon("check", 13)} موافقة واعتماد الحذف الآن`;
      }
    };
  });

  // Reject Authorization Request
  main.querySelectorAll('[data-rejectauth]').forEach(btn => {
    btn.onclick = async ()=>{
      const reqId = btn.dataset.rejectauth;
      const req = (state.authRequests||[]).find(x => x.id === reqId);
      if(!req) return;

      const ok = await openConfirmModal({
        title: 'رفض تصريح الحذف',
        message: `هل أنت متأكد من رغبتك في رفض طلب حذف (${req.entityTitle})؟`,
        confirmText: 'رفض الطلب',
        confirmClass: 'btn-amber',
        icon: 'alertTriangle'
      });
      if(!ok) return;

      req.status = 'rejected';
      req.resolvedBy = state.user ? state.user.name : 'المدير العام';
      req.resolvedAt = new Date().toISOString();
      setCache('auth_requests', state.authRequests);
      if(typeof safeLocalStorageSet === 'function') safeLocalStorageSet('microerp_auth_requests', state.authRequests);
      else { try { localStorage.setItem('microerp_auth_requests', JSON.stringify(state.authRequests)); } catch(e){} }

      recordAuditLog('رفض تصريح حذف', req.entityType, `تم رفض طلب حذف (${req.entityTitle}) المطلوب من الموظف (${req.reqUser}) بواسطة المدير (${req.resolvedBy})`, req.entityId, 'مرفوض');

      showToast(`تم رفض طلب الحذف`, 'info');
      renderAuditCenterPage(main);
    };
  });
}
