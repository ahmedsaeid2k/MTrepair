/* ============================================================
   microERP — Odoo 20 Workspace Experience Layer
   File: app-modular/js/modules/09b-odoo20-workspace.js
   Provides:
   - Odoo 20 Global Search Command Palette (Ctrl+K / /)
   - Odoo 20 Full-Screen App Drawer with Pinning & Live Filter (Alt+A)
   - Odoo 20 Contextual Bookmarks Drawer (Alt+B)
   - Odoo 20 Focus Mode (Shift+F)
   - Odoo 20 Keyboard Shortcuts Help (?) & Global Keybindings
   - Per-user search frequency tracking & saved search favorites
   ============================================================ */

(function initOdoo20Workspace() {
  'use strict';

  function getUserKeySuffix() {
    const u = (typeof state !== 'undefined' && state && state.user && state.user.name)
      ? String(state.user.name).trim().toLowerCase()
      : 'guest';
    return u.replace(/[^a-z0-9_\u0600-\u06FF-]/gi, '_') || 'guest';
  }

  /* ---------------- Per-User Persistence Helpers ---------------- */
  function readUserJson(prefix, fallback) {
    try {
      const raw = localStorage.getItem(prefix + '_' + getUserKeySuffix());
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed != null ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeUserJson(prefix, val) {
    try {
      localStorage.setItem(prefix + '_' + getUserKeySuffix(), JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getSearchUsageMap() {
    const m = readUserJson('microerp_odoo_usage', {});
    return (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
  }

  function recordSearchUsage(item) {
    if (!item || !item.id) return;
    const map = getSearchUsageMap();
    const cur = map[item.id] || { count: 0 };
    map[item.id] = {
      id: item.id,
      title: item.title || '',
      subtitle: item.subtitle || '',
      icon: item.icon || 'search',
      badge: item.badge || '',
      badgeTone: item.badgeTone || 'neutral',
      action: item.action || null,
      count: (Number(cur.count) || 0) + 1,
      lastAt: Date.now()
    };
    // Keep top 40 most recent/frequent items bounded
    const entries = Object.values(map).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0)).slice(0, 40);
    const trimmed = {};
    entries.forEach(en => { trimmed[en.id] = en; });
    writeUserJson('microerp_odoo_usage', trimmed);
  }

  function getRecentSearchItems() {
    const map = getSearchUsageMap();
    return Object.values(map)
      .filter(it => it && it.action && it.title)
      .sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0))
      .slice(0, 6);
  }

  function getPinnedApps() {
    const list = readUserJson('microerp_odoo_pinned_apps', null);
    if (Array.isArray(list)) return list;
    return ['maintenance', 'pos', 'inventory', 'finance'];
  }

  function togglePinApp(secKey) {
    const cur = getPinnedApps();
    const idx = cur.indexOf(secKey);
    if (idx > -1) cur.splice(idx, 1);
    else cur.unshift(secKey);
    writeUserJson('microerp_odoo_pinned_apps', cur);
    return cur;
  }

  function getOdooBookmarks() {
    const list = readUserJson('microerp_odoo_bookmarks', []);
    return Array.isArray(list) ? list : [];
  }

  function saveOdooBookmarks(list) {
    writeUserJson('microerp_odoo_bookmarks', Array.isArray(list) ? list : []);
  }

  function getSavedSearchFavorites(viewKey) {
    const all = readUserJson('microerp_odoo_saved_filters', {});
    const arr = all && Array.isArray(all[viewKey]) ? all[viewKey] : [];
    return arr;
  }

  function saveSearchFavorite(viewKey, fav) {
    const all = readUserJson('microerp_odoo_saved_filters', {});
    const list = Array.isArray(all[viewKey]) ? all[viewKey] : [];
    list.unshift({
      id: 'fav_' + Date.now(),
      label: fav.label,
      filter: fav.filter || {},
      groupBy: fav.groupBy || '',
      viewMode: fav.viewMode || ''
    });
    all[viewKey] = list.slice(0, 15);
    writeUserJson('microerp_odoo_saved_filters', all);
    return all[viewKey];
  }

  function deleteSearchFavorite(viewKey, favId) {
    const all = readUserJson('microerp_odoo_saved_filters', {});
    const list = Array.isArray(all[viewKey]) ? all[viewKey] : [];
    all[viewKey] = list.filter(x => x.id !== favId);
    writeUserJson('microerp_odoo_saved_filters', all);
    return all[viewKey];
  }

  /* ---------------- Odoo 20 Focus Mode (Shift+F) ---------------- */
  function syncFocusModeUI() {
    const active = !!(state && state._odooFocusMode);
    if (document.body && document.body.classList) {
      document.body.classList.toggle('odoo-focus-mode', active);
    }
    const tbBtn = document.getElementById('unifiedFocusBtn');
    if (tbBtn) tbBtn.classList.toggle('active-toggle', active);

    let pill = document.getElementById('odooFocusExitPill');
    if (active) {
      if (!pill) {
        pill = document.createElement('button');
        pill.id = 'odooFocusExitPill';
        pill.type = 'button';
        pill.className = 'odoo-focus-pill';
        pill.innerHTML = '<span class="odoo-focus-dot"></span><span>وضع التركيز مُفعّل</span><span class="utb-kbd" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.25);">Shift+F</span>';
        pill.onclick = () => toggleOdooFocusMode(false);
        document.body.appendChild(pill);
      }
    } else if (pill) {
      pill.remove();
    }
  }

  function toggleOdooFocusMode(forceState) {
    if (!state) return;
    state._odooFocusMode = forceState !== undefined ? !!forceState : !state._odooFocusMode;
    syncFocusModeUI();
    if (typeof showToast === 'function') {
      showToast(state._odooFocusMode ? 'تم تفعيل وضع التركيز (Shift+F للخروج)' : 'تم إيقاف وضع التركيز', 'info', 2000);
    }
  }

  /* ---------------- Contextual Bookmarks (Alt+B) ---------------- */
  function captureCurrentViewSnapshot() {
    const sec = state.currentSection;
    let label = (typeof getUnifiedTopbarSubtitle === 'function') ? getUnifiedTopbarSubtitle() : 'المركز الرئيسي';
    const snap = {
      sec: sec,
      tab: state.tab || '',
      financeTab: state.financeTab || '',
      invHubTab: state.invHubTab || '',
      posTab: state.posTab || '',
      settingsTab: state.settingsTab || '',
      archiveFilter: (sec === 'maintenance' && state.tab === 'archive' && state.archiveFilter)
        ? Object.assign({}, state.archiveFilter)
        : null,
      maintenanceViewMode: (sec === 'maintenance' && state.tab === 'archive') ? (state.maintenanceViewMode || 'table') : null,
      invoiceStatusFilter: (sec === 'invoices') ? (state.invoiceStatusFilter || 'all') : null
    };
    if (snap.archiveFilter) {
      const parts = [];
      if (snap.archiveFilter.group && snap.archiveFilter.group !== 'all') {
        const gObj = (typeof STATUS_GROUPS !== 'undefined' && STATUS_GROUPS[snap.archiveFilter.group]);
        parts.push(gObj ? gObj.label : snap.archiveFilter.group);
      }
      if (snap.archiveFilter.tech) parts.push('الفني: ' + snap.archiveFilter.tech);
      if (snap.archiveFilter.q) parts.push('"' + snap.archiveFilter.q + '"');
      if (parts.length) label += ' — ' + parts.join(' • ');
    }
    return { label, snap };
  }

  async function restoreBookmarkSnapshot(bm) {
    if (!bm || !bm.snap) return;
    if (typeof confirmDiscardDirtyChanges === 'function' && !(await confirmDiscardDirtyChanges())) return;
    const s = bm.snap;
    if (s.sec && typeof canUserAccessSection === 'function' && !canUserAccessSection(s.sec)) {
      if (typeof showToast === 'function') showToast('ليس لديك صلاحية لفتح هذه المفضلة', 'error');
      return;
    }
    state.currentSection = s.sec || null;
    if (s.tab) state.tab = s.tab;
    if (s.financeTab) state.financeTab = s.financeTab;
    if (s.invHubTab) state.invHubTab = s.invHubTab;
    if (s.posTab) state.posTab = s.posTab;
    if (s.settingsTab) state.settingsTab = s.settingsTab;
    if (s.archiveFilter) state.archiveFilter = Object.assign({ q: '', status: '', tech: '', group: 'all' }, s.archiveFilter);
    if (s.maintenanceViewMode) state.maintenanceViewMode = s.maintenanceViewMode;
    if (s.invoiceStatusFilter) state.invoiceStatusFilter = s.invoiceStatusFilter;
    if (typeof render === 'function') render();
    if (typeof showToast === 'function') showToast('تم الانتقال إلى: ' + bm.label, 'success', 2000);
  }

  function quickBookmarkCurrentView(customLabel) {
    const cap = captureCurrentViewSnapshot();
    const list = getOdooBookmarks();
    const label = String(customLabel || cap.label).trim() || cap.label;
    const bm = {
      id: 'bm_' + Date.now(),
      label: label,
      createdAt: Date.now(),
      snap: cap.snap
    };
    list.unshift(bm);
    saveOdooBookmarks(list.slice(0, 25));
    if (typeof showToast === 'function') showToast('تم حفظ الشاشة في المفضلة (Alt+B)', 'success', 2200);
    return bm;
  }

  function openOdooBookmarksDrawer() {
    const existing = document.getElementById('odooBookmarksOverlay');
    if (existing) { existing.remove(); return; }

    const overlay = document.createElement('div');
    overlay.id = 'odooBookmarksOverlay';
    overlay.className = 'odoo-bm-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'المفضلة والاختصارات المحفوظة');

    const cap = captureCurrentViewSnapshot();

    function drawList() {
      const list = getOdooBookmarks();
      const body = overlay.querySelector('#odooBmListBody');
      if (!body) return;
      if (!list.length) {
        body.innerHTML = '<div style="text-align:center;padding:28px 12px;color:var(--ink-secondary);font-size:12.5px;">لا توجد شاشات محفوظة بعد.<br>احفظ الشاشة الحالية أو أي فلتر مخصص للعودة إليه بضغطة واحدة.</div>';
        return;
      }
      body.innerHTML = list.map(bm => `
        <div class="odoo-bm-item" data-bm-open="${escapeHtml(bm.id)}">
          <div style="display:flex;align-items:center;gap:9px;min-width:0;">
            <span style="color:#d97706;display:inline-flex;flex-shrink:0;">${getSvgIcon('star', 15)}</span>
            <div style="min-width:0;">
              <div style="font-size:12.5px;font-weight:800;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(bm.label)}</div>
              <div style="font-size:10.5px;color:var(--ink-secondary);">${escapeHtml((bm.snap && bm.snap.sec && SECTION_INFO[bm.snap.sec] && SECTION_INFO[bm.snap.sec].label) || 'المركز الرئيسي')}</div>
            </div>
          </div>
          <button type="button" class="btn btn-ghost btn-xs" data-bm-del="${escapeHtml(bm.id)}" title="حذف من المفضلة" style="color:var(--red);padding:3px 6px;">${getSvgIcon('trash', 13)}</button>
        </div>
      `).join('');

      body.querySelectorAll('[data-bm-open]').forEach(row => {
        row.onclick = (e) => {
          if (e.target.closest('[data-bm-del]')) return;
          const found = getOdooBookmarks().find(x => x.id === row.dataset.bmOpen);
          closeFn();
          if (found) restoreBookmarkSnapshot(found);
        };
      });
      body.querySelectorAll('[data-bm-del]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          saveOdooBookmarks(getOdooBookmarks().filter(x => x.id !== btn.dataset.bmDel));
          drawList();
        };
      });
    }

    overlay.innerHTML = `
      <div class="odoo-bm-panel">
        <div class="odoo-bm-head">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="color:#d97706;display:inline-flex;">${getSvgIcon('star', 16)}</span>
            <b style="font-size:14px;">المفضلة والاختصارات</b>
          </div>
          <button type="button" class="btn btn-ghost btn-xs" id="odooBmClose">&times;</button>
        </div>
        <div style="padding:12px 14px;border-bottom:1px solid var(--line);background:var(--paper);">
          <label style="font-size:11px;margin-bottom:5px;">حفظ الشاشة الحالية مع الفلاتر النشطة:</label>
          <div style="display:flex;gap:6px;">
            <input type="text" id="odooBmTitleInput" value="${escapeHtml(cap.label)}" placeholder="اسم المفضلة..." style="padding:7px 10px;font-size:12px;">
            <button type="button" class="btn btn-primary btn-sm" id="odooBmSaveNowBtn" style="white-space:nowrap;">حفظ</button>
          </div>
        </div>
        <div class="odoo-bm-body" id="odooBmListBody"></div>
      </div>
    `;

    document.body.appendChild(overlay);
    const closeFn = () => {
      overlay.remove();
      document.removeEventListener('keydown', escFn);
    };
    const escFn = (e) => { if (e.key === 'Escape') closeFn(); };
    document.addEventListener('keydown', escFn);
    overlay.onclick = (e) => { if (e.target === overlay) closeFn(); };
    overlay.querySelector('#odooBmClose').onclick = closeFn;
    overlay.querySelector('#odooBmSaveNowBtn').onclick = () => {
      const inp = overlay.querySelector('#odooBmTitleInput');
      quickBookmarkCurrentView(inp ? inp.value : '');
      drawList();
    };
    drawList();
  }

  /* ---------------- Execute Search / Command Action ---------------- */
  async function executeOdooSearchAction(action, itemMeta) {
    if (!action || !action.type) return;
    if (itemMeta) recordSearchUsage(itemMeta);

    const t = action.type;
    if (t === 'open_app_drawer') { openOdooAppDrawer(); return; }
    if (t === 'toggle_focus') { toggleOdooFocusMode(); return; }
    if (t === 'toggle_theme') {
      if (typeof applyTheme === 'function') {
        applyTheme(state.theme === 'dark' ? 'light' : 'dark');
        if (typeof render === 'function') render();
      }
      return;
    }
    if (t === 'bookmark_current') { quickBookmarkCurrentView(); return; }
    if (t === 'open_bookmarks') { openOdooBookmarksDrawer(); return; }
    if (t === 'open_shortcuts') { openOdooShortcutsModal(); return; }
    if (t === 'open_calendar') {
      if (typeof openOdooCalendarDrawer === 'function') openOdooCalendarDrawer();
      return;
    }
    if (t === 'sync_cloud') {
      if (typeof syncOfflineQueue === 'function') syncOfflineQueue(true);
      return;
    }

    if (typeof confirmDiscardDirtyChanges === 'function' && !(await confirmDiscardDirtyChanges())) return;

    if (t === 'goto_section') {
      const targetSec = action.sec || null;
      if (targetSec && typeof canUserAccessSection === 'function' && !canUserAccessSection(targetSec)) {
        showToast('ليس لديك صلاحية للوصول لهذا القسم', 'error');
        return;
      }
      state.currentSection = targetSec;
      if (action.tab) {
        if (targetSec === 'maintenance') state.tab = action.tab;
        else if (targetSec === 'finance') {
          state.financeTab = action.tab;
          if (action.tab === 'advances') state.hrTab = 'advances';
          else if (action.tab === 'payroll') state.hrTab = 'payroll';
        }
        else if (targetSec === 'inventory') state.invHubTab = action.tab;
        else if (targetSec === 'pos') state.posTab = action.tab;
        else if (targetSec === 'settings') state.settingsTab = action.tab;
      }
      render();
      return;
    }

    if (t === 'new_receipt') {
      if (!canUserAccessSection('maintenance')) return showToast('ليس لديك صلاحية الصيانة', 'error');
      state.currentSection = 'maintenance';
      state.tab = 'new';
      render();
      if (typeof startNewDraft === 'function') startNewDraft();
      return;
    }
    if (t === 'new_invoice') {
      if (!canUserAccessSection('invoices')) return showToast('ليس لديك صلاحية الفواتير', 'error');
      state.currentSection = 'invoices';
      render();
      if (typeof openInvoiceModal === 'function') openInvoiceModal();
      return;
    }
    if (t === 'new_item') {
      if (!canUserAccessSection('inventory')) return showToast('ليس لديك صلاحية المخزن', 'error');
      state.currentSection = 'inventory';
      render();
      if (typeof openInventoryItemModal === 'function') openInventoryItemModal();
      else if (typeof openItemModal === 'function') openItemModal();
      return;
    }
    if (t === 'new_customer') {
      if (!canUserAccessSection('maintenance')) return showToast('ليس لديك صلاحية العملاء', 'error');
      state.currentSection = 'maintenance';
      state.tab = 'customers';
      render();
      if (typeof openEditCustomerModal === 'function') openEditCustomerModal(null);
      return;
    }
    if (t === 'daily_entry') {
      if (!canUserAccessSection('daily') && !canUserAccessSection('cashdrawer')) return showToast('ليس لديك صلاحية اليومية', 'error');
      if (typeof openRecordTransactionModal === 'function') {
        openRecordTransactionModal(action.mode || 'expense');
      } else {
        state.currentSection = 'daily';
        render();
      }
      return;
    }
    if (t === 'archive_filter') {
      if (!canUserAccessSection('maintenance')) return;
      state.currentSection = 'maintenance';
      state.tab = 'archive';
      state.archiveFilter = Object.assign({ q: '', status: '', tech: '', group: 'all' }, { group: action.group || 'all' });
      render();
      return;
    }
    if (t === 'archive_view') {
      if (!canUserAccessSection('maintenance')) return;
      state.currentSection = 'maintenance';
      state.tab = 'archive';
      state.maintenanceViewMode = action.mode || 'kanban';
      try { localStorage.setItem('microerp_maint_view_mode', state.maintenanceViewMode); } catch (err) { console.warn('[odoo20] view mode persist failed:', err); }
      render();
      return;
    }
    if (t === 'invoices_filter') {
      if (!canUserAccessSection('invoices')) return;
      state.currentSection = 'invoices';
      state.invoiceStatusFilter = action.status || 'all';
      render();
      return;
    }
    if (t === 'open_receipt') {
      const r = (typeof findReceiptByIdOrNum === 'function')
        ? findReceiptByIdOrNum(action.id, action.receiptNumber)
        : (state.receipts || []).find(x => String(x.id) === String(action.id) || String(x.receiptNumber) === String(action.receiptNumber));
      if (r) {
        state.currentSection = 'maintenance';
        state.tab = 'archive';
        render();
        if (typeof openReceiptDetail === 'function') openReceiptDetail(r);
      }
      return;
    }
    if (t === 'whatsapp_receipt') {
      const r = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(action.id, action.receiptNumber) : null;
      if (r && typeof openWhatsapp === 'function') openWhatsapp(r);
      return;
    }
    if (t === 'print_receipt') {
      const r = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(action.id, action.receiptNumber) : null;
      if (r && typeof openReceiptPrint === 'function') openReceiptPrint(r, 'receipt');
      return;
    }
    if (t === 'open_customer') {
      state.currentSection = 'maintenance';
      state.tab = 'customers';
      state.custSearch = action.name || action.phone || '';
      render();
      return;
    }
    if (t === 'whatsapp_phone') {
      if (action.phone && typeof normalizePhoneForWa === 'function') {
        const waNum = normalizePhoneForWa(action.phone);
        if (waNum) window.open('https://wa.me/' + encodeURIComponent(waNum), '_blank', 'noopener,noreferrer');
      }
      return;
    }
    if (t === 'open_invoice') {
      const inv = (state.invoices || []).find(x => String(x.ID || x.id) === String(action.id) || String(x.InvoiceNumber || x.invoiceNumber) === String(action.invoiceNumber));
      state.currentSection = 'invoices';
      state.invoiceSearchQ = action.invoiceNumber || '';
      render();
      if (inv && typeof openInvoicePrint === 'function') {
        openInvoicePrint(inv, 'invoice');
      }
      return;
    }
    if (t === 'open_sale') {
      state.currentSection = 'pos';
      state.posTab = 'sales';
      render();
      return;
    }
    if (t === 'open_inventory_item') {
      state.currentSection = 'inventory';
      state.invHubTab = 'all';
      state.invSearchQ = action.name || action.barcode || '';
      render();
      return;
    }
    if (t === 'open_supplier') {
      state.currentSection = 'inventory';
      state.invHubTab = 'suppliers';
      render();
      if (typeof openSupplierStatementModal === 'function' && action.name) {
        openSupplierStatementModal(action.name);
      }
      return;
    }
    if (t === 'open_account') {
      state.currentSection = 'finance';
      state.financeTab = 'accounts';
      state.accountSearchQuery = action.code || '';
      render();
    }
  }

  /* ---------------- Odoo 20 Comprehensive Global Search Modal ---------------- */
  function openOdooGlobalSearch(initialQuery) {
    const existing = document.getElementById('cmdPaletteModal');
    if (existing) existing.remove();

    const engine = (typeof OdooSearchEngine !== 'undefined') ? OdooSearchEngine : null;
    if (!engine) return;

    let activeScope = 'all';
    let selectedIdx = 0;
    let currentFlat = [];

    const overlay = document.createElement('div');
    overlay.id = 'cmdPaletteModal';
    overlay.className = 'odoo-search-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'محرك البحث الشامل — أودو 20');

    overlay.innerHTML = `
      <div class="odoo-search-dialog">
        <div class="odoo-search-head">
          <span class="odoo-search-icon">${getSvgIcon('search', 18)}</span>
          <span id="odooSearchPrefixBadge" class="odoo-prefix-pill" style="display:none;"></span>
          <input type="text" id="cmdSearchInput" class="odoo-search-input" placeholder="ابحث في كل النظام: إيصالات، عملاء، فواتير، أصناف، حسابات، أو اكتب / للأوامر..." value="${escapeHtml(initialQuery || '')}" autocomplete="off" spellcheck="false">
          <button type="button" id="odooSearchClearBtn" class="odoo-search-clear" title="مسح البحث" style="display:none;">&times;</button>
          <span class="utb-kbd">ESC</span>
        </div>

        <div class="odoo-prefix-bar" id="odooPrefixBar">
          <span style="font-weight:700;color:var(--ink-muted);">بادئات ذكية:</span>
          <button type="button" class="odoo-prefix-chip" data-pfx="?"><code>?</code> اسأل AI</button>
          <button type="button" class="odoo-prefix-chip" data-pfx="/"><code>/</code> أوامر وشاشات</button>
          <button type="button" class="odoo-prefix-chip" data-pfx="#"><code>#</code> إيصالات وفواتير</button>
          <button type="button" class="odoo-prefix-chip" data-pfx="@"><code>@</code> عملاء وموردون</button>
          <button type="button" class="odoo-prefix-chip" data-pfx="$"><code>$</code> مالية وحسابات</button>
          <button type="button" class="odoo-prefix-chip" data-pfx="%"><code>%</code> مخزن وسيريال</button>
        </div>

        <div class="odoo-search-scopes" id="odooSearchScopes"></div>
        <div class="odoo-search-body" id="cmdResultsBox"></div>

        <div class="odoo-search-foot">
          <div class="odoo-kbd-legend">
            <span><span class="utb-kbd">↑↓</span> تنقل</span>
            <span><span class="utb-kbd">↵</span> فتح</span>
            <span><span class="utb-kbd">Alt+↵</span> إجراء سريع</span>
            <span><span class="utb-kbd">Tab</span> تبديل الفئة</span>
          </div>
          <span id="odooSearchStatusTxt" class="mono" style="font-size:11px;font-weight:700;"></span>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    const input = overlay.querySelector('#cmdSearchInput');
    const resultsBox = overlay.querySelector('#cmdResultsBox');
    const scopesBar = overlay.querySelector('#odooSearchScopes');
    const prefixBadge = overlay.querySelector('#odooSearchPrefixBadge');
    const clearBtn = overlay.querySelector('#odooSearchClearBtn');
    const statusTxt = overlay.querySelector('#odooSearchStatusTxt');

    const closeModal = () => {
      overlay.remove();
      document.removeEventListener('keydown', keyHandler);
    };

    function renderRowHtml(item, flatIndex, queryStr) {
      const isSel = flatIndex === selectedIdx;
      const titleHtml = queryStr ? engine.highlightMatchHtml(item.title, queryStr) : escapeHtml(item.title);
      const subHtml = queryStr ? engine.highlightMatchHtml(item.subtitle || '', queryStr) : escapeHtml(item.subtitle || '');
      const tone = item.badgeTone || 'neutral';
      const secBtnHtml = item.secondaryAction
        ? `<button type="button" class="odoo-sr-sec-btn" data-sec-idx="${flatIndex}" title="${escapeHtml(item.secondaryAction.label || '')}">${escapeHtml(item.secondaryAction.label || '')}</button>`
        : '';

      return `
        <div class="odoo-search-row ${isSel ? 'active' : ''}" data-res-idx="${flatIndex}" role="option" aria-selected="${isSel ? 'true' : 'false'}">
          <div class="odoo-sr-main">
            <span class="odoo-sr-icon">${getSvgIcon(item.icon || 'search', 15)}</span>
            <div class="odoo-sr-text">
              <div class="odoo-sr-title">${titleHtml}</div>
              ${item.subtitle ? `<div class="odoo-sr-sub">${subHtml}</div>` : ''}
            </div>
          </div>
          <div class="odoo-sr-right">
            ${item.meta ? `<span class="odoo-sr-meta">${escapeHtml(item.meta)}</span>` : ''}
            ${secBtnHtml}
            ${item.badge ? `<span class="odoo-sr-badge tone-${escapeHtml(tone)}">${escapeHtml(item.badge)}</span>` : ''}
          </div>
        </div>
      `;
    }

    function updateSelectionVisual() {
      const rows = resultsBox.querySelectorAll('.odoo-search-row');
      rows.forEach(r => {
        const idx = Number(r.dataset.resIdx);
        const on = idx === selectedIdx;
        r.classList.toggle('active', on);
        r.setAttribute('aria-selected', on ? 'true' : 'false');
        if (on && typeof r.scrollIntoView === 'function') {
          r.scrollIntoView({ block: 'nearest' });
        }
      });
    }

    function runSearchRender() {
      const rawVal = input.value || '';
      clearBtn.style.display = rawVal ? 'inline-flex' : 'none';

      const usageMap = getSearchUsageMap();
      const res = engine.searchAll(rawVal, state, {
        scope: activeScope,
        canAccess: (sec) => (typeof canUserAccessSection === 'function' ? canUserAccessSection(sec) : true),
        usageMap: usageMap,
        limitPerGroup: 6
      });

      // Prefix pill indicator
      if (res.parsed.prefixMeta) {
        prefixBadge.textContent = res.parsed.prefix + ' ' + res.parsed.prefixMeta.label;
        prefixBadge.style.display = 'inline-flex';
      } else {
        prefixBadge.style.display = 'none';
      }

      // Render Scope Filter Tabs
      scopesBar.innerHTML = engine.SCOPE_META.map(sc => {
        const cnt = res.scopeCounts[sc.id] || 0;
        const isActive = (activeScope === sc.id) || (activeScope === 'all' && res.parsed.scope === sc.id);
        return `
          <button type="button" class="odoo-scope-tab ${isActive ? 'active' : ''}" data-scope-id="${sc.id}">
            ${getSvgIcon(sc.icon, 12)}
            <span>${sc.label}</span>
            ${(rawVal.trim() || sc.id === 'commands') ? `<span class="odoo-scope-count">${cnt}</span>` : ''}
          </button>
        `;
      }).join('');

      scopesBar.querySelectorAll('[data-scope-id]').forEach(btn => {
        btn.onclick = () => {
          activeScope = btn.dataset.scopeId;
          selectedIdx = 0;
          runSearchRender();
          input.focus();
        };
      });

      // Odoo 20 Ask AI Mode (? prefix)
      if (res.parsed.prefix === '?' && typeof engine.answerNaturalQuery === 'function') {
        const aiAns = engine.answerNaturalQuery(res.parsed.query, state, {
          canAccess: (sec) => (typeof canUserAccessSection === 'function' ? canUserAccessSection(sec) : true)
        });
        currentFlat = [];
        const kpiHtml = (aiAns.kpis || []).length
          ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">${aiAns.kpis.map(k => `
              <div class="odoo-ai-kpi tone-${escapeHtml(k.tone || 'neutral')}">
                <span style="font-size:10.5px;opacity:0.85;">${escapeHtml(k.label)}</span>
                <b class="mono" style="font-size:13.5px;">${escapeHtml(k.value)}</b>
              </div>
            `).join('')}</div>`
          : '';
        let aiHtml = `
          <div class="odoo-ai-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div style="font-size:14px;font-weight:800;color:var(--ink);display:flex;align-items:center;gap:6px;">
                <span style="color:var(--primary);display:inline-flex;">${getSvgIcon('chart', 15)}</span>
                <span>${escapeHtml(aiAns.headline)}</span>
              </div>
              ${res.parsed.query ? `<button type="button" class="btn btn-ghost btn-xs" id="odooAskGeminiDeepBtn" style="font-weight:800;">${getSvgIcon('refresh', 12)} تحليل أعمق بـ Gemini</button>` : ''}
            </div>
            <div style="font-size:12.5px;color:var(--ink-secondary);margin-top:6px;line-height:1.55;">${escapeHtml(aiAns.summary)}</div>
            ${kpiHtml}
            <div id="odooGeminiDeepOutput" style="display:none;margin-top:10px;padding:10px;border-radius:7px;background:var(--paper2);border:1px solid var(--line-strong);font-size:12px;line-height:1.65;white-space:pre-wrap;"></div>
          </div>
        `;
        if (Array.isArray(aiAns.items) && aiAns.items.length) {
          aiHtml += `<div class="odoo-search-group-hdr"><span>السجلات المرتبطة بالإجابة</span><span class="mono">${aiAns.items.length}</span></div>`;
          aiAns.items.forEach(item => {
            const flatIdx = currentFlat.length;
            currentFlat.push(item);
            aiHtml += renderRowHtml(item, flatIdx, '');
          });
        }
        if (Array.isArray(aiAns.suggestions) && aiAns.suggestions.length) {
          aiHtml += `
            <div style="padding:10px 8px 4px;">
              <div style="font-size:11px;font-weight:800;color:var(--ink-muted);margin-bottom:6px;">أسئلة مقترحة سريعة:</div>
              <div style="display:flex;flex-wrap:wrap;gap:5px;">
                ${aiAns.suggestions.map(sg => `<button type="button" class="odoo-prefix-chip" data-ai-suggest="${escapeHtml(sg)}">${escapeHtml(sg)}</button>`).join('')}
              </div>
            </div>
          `;
        }
        resultsBox.innerHTML = aiHtml;
        statusTxt.textContent = 'Ask AI • تحليل فوري محلي';
        resultsBox.querySelectorAll('[data-ai-suggest]').forEach(btn => {
          btn.onclick = () => {
            input.value = '? ' + btn.dataset.aiSuggest;
            selectedIdx = 0;
            runSearchRender();
            input.focus();
          };
        });
        const deepBtn = resultsBox.querySelector('#odooAskGeminiDeepBtn');
        if (deepBtn) {
          deepBtn.onclick = async () => {
            const outBox = resultsBox.querySelector('#odooGeminiDeepOutput');
            if (typeof callGeminiAI !== 'function') {
              showToast('خدمة Gemini غير مفعّلة في هذا الوضع', 'info');
              return;
            }
            const gSet = (typeof getGeminiSettings === 'function') ? getGeminiSettings() : {};
            if (!gSet.apiKey && !gSet.useBackendProxy) {
              showToast('أضف مفتاح Gemini API من الإعدادات > الذكاء الاصطناعي لتفعيل التحليل العميق', 'warning', 3500);
              return;
            }
            deepBtn.disabled = true;
            deepBtn.textContent = 'جارٍ التحليل...';
            if (outBox) { outBox.style.display = 'block'; outBox.textContent = 'جارٍ استشارة Gemini على ملخص البيانات...'; }
            try {
              const ctxSummary = `سؤال المستخدم: ${res.parsed.query}\nملخص محلي: ${aiAns.summary}\nمؤشرات: ${(aiAns.kpis || []).map(k => k.label + ': ' + k.value).join(' | ')}`;
              const reply = await callGeminiAI({
                prompt: `أجب بإيجاز عملي ومباشر بالعربية كمدير عمليات ERP على السؤال التالي بناءً على الأرقام المرفقة فقط دون اختراع أرقام:\n${ctxSummary}`,
                maxTokens: 512,
                temperature: 0.3
              });
              const textOut = typeof reply === 'string' ? reply : ((reply && reply.text) || '');
              if (outBox) outBox.textContent = textOut || 'لم يتم استلام رد.';
            } catch (gErr) {
              if (outBox) outBox.textContent = 'تعذر الاتصال بـ Gemini: ' + ((gErr && gErr.message) || gErr);
            } finally {
              deepBtn.disabled = false;
              deepBtn.textContent = 'تحليل أعمق بـ Gemini';
            }
          };
        }
        resultsBox.querySelectorAll('.odoo-search-row').forEach(row => {
          row.onmouseenter = () => { selectedIdx = Number(row.dataset.resIdx); updateSelectionVisual(); };
          row.onclick = () => {
            const item = currentFlat[Number(row.dataset.resIdx)];
            if (!item) return;
            closeModal();
            executeOdooSearchAction(item.action, item);
          };
        });
        return;
      }

      // Build results HTML
      currentFlat = [];
      let html = '';

      // If empty query and scope is 'all', show Recent & Bookmarks first (Odoo 20 style!)
      if (!rawVal.trim() && activeScope === 'all') {
        const recents = getRecentSearchItems();
        const bookmarks = getOdooBookmarks().slice(0, 4);

        if (bookmarks.length > 0) {
          html += `<div class="odoo-search-group-hdr"><span>المفضلة المحفوظة (Bookmarks)</span><span class="mono">${bookmarks.length}</span></div>`;
          bookmarks.forEach(bm => {
            const flatIdx = currentFlat.length;
            const entry = {
              id: bm.id,
              icon: 'star',
              title: bm.label,
              subtitle: (bm.snap && bm.snap.sec && SECTION_INFO[bm.snap.sec] && SECTION_INFO[bm.snap.sec].label) || 'المركز الرئيسي',
              badge: 'مفضلة',
              badgeTone: 'amber',
              _bookmark: bm
            };
            currentFlat.push(entry);
            html += renderRowHtml(entry, flatIdx, '');
          });
        }

        if (recents.length > 0) {
          html += `<div class="odoo-search-group-hdr"><span>الأكثر استخداماً وزيارة مؤخراً</span><span class="mono">${recents.length}</span></div>`;
          recents.forEach(rc => {
            const flatIdx = currentFlat.length;
            currentFlat.push(rc);
            html += renderRowHtml(rc, flatIdx, '');
          });
        }
      }

      res.groups.forEach(g => {
        html += `<div class="odoo-search-group-hdr"><span>${escapeHtml(g.label)}</span><span class="mono">${g.items.length}${g.total > g.items.length ? ' / ' + g.total : ''}</span></div>`;
        g.items.forEach(item => {
          const flatIdx = currentFlat.length;
          currentFlat.push(item);
          html += renderRowHtml(item, flatIdx, res.parsed.query);
        });
      });

      if (!currentFlat.length) {
        html = `
          <div style="text-align:center;padding:36px 16px;color:var(--ink-secondary);">
            <div style="margin-bottom:8px;opacity:0.5;">${getSvgIcon('search', 30)}</div>
            <div style="font-size:13.5px;font-weight:800;color:var(--ink);">لم يتم العثور على نتائج مطابقة لـ "${escapeHtml(rawVal)}"</div>
            <div style="font-size:12px;margin-top:4px;">جرّب استخدام بادئات مثل <b>#</b> للمستندات أو <b>@</b> للعملاء أو <b>/</b> للأوامر</div>
          </div>
        `;
      }

      if (selectedIdx >= currentFlat.length) selectedIdx = Math.max(0, currentFlat.length - 1);
      resultsBox.innerHTML = html;
      statusTxt.textContent = rawVal.trim() ? `${res.totalMatches} نتيجة مطابقة` : `${currentFlat.length} عنصر جاهز`;

      // Click handlers
      resultsBox.querySelectorAll('.odoo-search-row').forEach(row => {
        row.onmouseenter = () => {
          selectedIdx = Number(row.dataset.resIdx);
          updateSelectionVisual();
        };
        row.onclick = (e) => {
          const secBtn = e.target.closest('[data-sec-idx]');
          if (secBtn) {
            e.stopPropagation();
            const item = currentFlat[Number(secBtn.dataset.secIdx)];
            if (item && item.secondaryAction) {
              closeModal();
              executeOdooSearchAction(item.secondaryAction, item);
            }
            return;
          }
          const item = currentFlat[Number(row.dataset.resIdx)];
          if (!item) return;
          closeModal();
          if (item._bookmark) {
            restoreBookmarkSnapshot(item._bookmark);
          } else {
            executeOdooSearchAction(item.action, item);
          }
        };
      });
    }

    const keyHandler = (e) => {
      if (!document.getElementById('cmdPaletteModal')) {
        document.removeEventListener('keydown', keyHandler);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (currentFlat.length) {
          selectedIdx = (selectedIdx + 1) % currentFlat.length;
          updateSelectionVisual();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentFlat.length) {
          selectedIdx = (selectedIdx - 1 + currentFlat.length) % currentFlat.length;
          updateSelectionVisual();
        }
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const ids = engine.SCOPE_META.map(s => s.id);
        const curPos = Math.max(0, ids.indexOf(activeScope));
        const nextPos = e.shiftKey ? (curPos - 1 + ids.length) % ids.length : (curPos + 1) % ids.length;
        activeScope = ids[nextPos];
        selectedIdx = 0;
        runSearchRender();
      } else if (e.key === 'Enter') {
        const item = currentFlat[selectedIdx];
        if (!item) return;
        e.preventDefault();
        closeModal();
        if (item._bookmark) {
          restoreBookmarkSnapshot(item._bookmark);
        } else if (e.altKey && item.secondaryAction) {
          executeOdooSearchAction(item.secondaryAction, item);
        } else {
          executeOdooSearchAction(item.action, item);
        }
      }
    };

    document.addEventListener('keydown', keyHandler);
    overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };
    clearBtn.onclick = () => {
      input.value = '';
      activeScope = 'all';
      selectedIdx = 0;
      runSearchRender();
      input.focus();
    };
    overlay.querySelectorAll('[data-pfx]').forEach(btn => {
      btn.onclick = () => {
        const pfx = btn.dataset.pfx;
        const rawTrim = input.value.trim();
        const prevPfx = rawTrim.length && /^[?/>#@$%*]/.test(rawTrim[0]) ? rawTrim[0] : '';
        const cur = rawTrim.replace(/^[?/>#@$%*]\s*/, '');
        if ((pfx === '/' || pfx === '?') && prevPfx && prevPfx !== pfx) {
          input.value = pfx === '?' ? '? ' : '/';
        } else {
          input.value = pfx + (cur ? ' ' + cur : (pfx === '?' ? ' ' : ''));
        }
        activeScope = 'all';
        selectedIdx = 0;
        runSearchRender();
        input.focus();
      };
    });

    input.oninput = () => {
      selectedIdx = 0;
      runSearchRender();
    };

    runSearchRender();
    setTimeout(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }, 10);
  }

  /* ---------------- Odoo 20 Full-Screen App Drawer (Alt+A) ---------------- */
  function getAppLiveKpi(secKey) {
    if (secKey === 'maintenance') {
      const n = (state.receipts || []).filter(r => r.status === 'قيد الفحص' || r.status === 'الصيانة').length;
      return n ? `${n} قيد العمل` : `${(state.receipts || []).length} إيصال`;
    }
    if (secKey === 'inventory') {
      const low = (state.inventory || []).filter(i => Number(i.Quantity || 0) <= Number(i.MinStock || 3)).length;
      return low ? `${low} منخفض` : `${(state.inventory || []).length} صنف`;
    }
    if (secKey === 'invoices') {
      const unpaid = (state.invoices || []).filter(i => Number(i.Remaining || 0) > 0.01).length;
      return unpaid ? `${unpaid} آجل` : `${(state.invoices || []).length} فاتورة`;
    }
    if (secKey === 'audit') {
      const pending = (state.authRequests || []).filter(r => r.status === 'pending').length;
      return pending ? `${pending} تصريح معلق` : 'الرقابة';
    }
    if (secKey === 'cameras') {
      return `${(state.cctvProjects || []).length} مشروع`;
    }
    return '';
  }

  function openOdooAppDrawer() {
    const existing = document.getElementById('odooAppSwitcherOverlay');
    if (existing) { existing.remove(); return; }

    const overlay = document.createElement('div');
    overlay.id = 'odooAppSwitcherOverlay';
    overlay.className = 'odoo-drawer-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'قائمة تطبيقات النظام — أودو 20');

    overlay.innerHTML = `
      <div class="odoo-drawer-card">
        <div class="odoo-drawer-top">
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:800;display:flex;align-items:center;gap:8px;">
              ${getSvgIcon('dashboard', 18)}
              <span>تطبيقات ${escapeHtml((state.settings && state.settings.shopName) || 'ميكروERP')}</span>
            </h3>
            <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">ابحث، ثبّت تطبيقاتك المفضلة بنجمة، أو اضغط Enter للفتح الفوري</div>
          </div>
          <div class="odoo-drawer-search">
            <span class="odoo-drawer-search-ico">${getSvgIcon('search', 14)}</span>
            <input type="text" id="odooDrawerFilterInp" placeholder="تصفية التطبيقات... (Alt+A)" autocomplete="off">
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="odooDrawerCloseBtn" aria-label="إغلاق">&times;</button>
        </div>
        <div class="odoo-drawer-body" id="odooDrawerBody"></div>
      </div>
    `;

    document.body.appendChild(overlay);
    const filterInp = overlay.querySelector('#odooDrawerFilterInp');
    const bodyEl = overlay.querySelector('#odooDrawerBody');
    let firstVisibleKey = null;

    const closeFn = () => {
      overlay.remove();
      document.removeEventListener('keydown', escFn);
    };
    const escFn = (e) => {
      if (e.key === 'Escape') closeFn();
    };
    document.addEventListener('keydown', escFn);
    overlay.onclick = (e) => { if (e.target === overlay) closeFn(); };
    overlay.querySelector('#odooDrawerCloseBtn').onclick = closeFn;

    async function launchSection(target) {
      if (target && !canUserAccessSection(target)) {
        showToast('ليس لديك صلاحية للوصول لهذا القسم', 'error');
        return;
      }
      if (typeof confirmDiscardDirtyChanges === 'function' && !(await confirmDiscardDirtyChanges())) return;
      closeFn();
      state.currentSection = target || null;
      render();
    }

    function drawApps() {
      const q = (typeof OdooSearchEngine !== 'undefined')
        ? OdooSearchEngine.normalizeQuery(filterInp.value)
        : String(filterInp.value || '').trim().toLowerCase();
      const pinned = getPinnedApps();
      const allowed = Object.entries(SECTION_INFO).filter(([key]) => canUserAccessSection(key));

      const filtered = allowed.filter(([key, info]) => {
        if (!q) return true;
        const norm = (typeof OdooSearchEngine !== 'undefined')
          ? OdooSearchEngine.normalizeQuery(info.label + ' ' + info.desc + ' ' + key)
          : (info.label + ' ' + info.desc + ' ' + key).toLowerCase();
        return norm.includes(q);
      });

      firstVisibleKey = filtered.length ? filtered[0][0] : '';

      const renderTile = (key, info) => {
        const isPin = pinned.includes(key);
        const kpi = getAppLiveKpi(key);
        return `
          <div class="odoo-app-tile ${state.currentSection === key ? 'active' : ''}" data-as-sec="${escapeHtml(key)}" role="button" tabindex="0">
            <button type="button" class="odoo-app-pin-btn ${isPin ? 'pinned' : ''}" data-pin-sec="${escapeHtml(key)}" title="${isPin ? 'إلغاء التثبيت' : 'تثبيت في المفضلة'}">
              ${getSvgIcon('star', 14)}
            </button>
            <div class="odoo-app-tile-icon" style="background:${escapeHtml(info.gradient || 'var(--primary)')};">
              ${getSvgIcon(info.iconName || 'dashboard', 22)}
            </div>
            <div class="odoo-app-tile-lbl">${escapeHtml(info.label)}</div>
            ${kpi ? `<span class="odoo-app-tile-kpi">${escapeHtml(kpi)}</span>` : ''}
          </div>
        `;
      };

      let html = '';

      if (!q) {
        const pinnedEntries = allowed.filter(([key]) => pinned.includes(key));
        html += `
          <div>
            <div class="odoo-drawer-section-lbl">${getSvgIcon('star', 13)} <span>التطبيقات المثبتة والوصول السريع</span></div>
            <div class="odoo-drawer-grid">
              <div class="odoo-app-tile ${!state.currentSection ? 'active' : ''}" data-as-sec="" role="button" tabindex="0">
                <div class="odoo-app-tile-icon" style="background:var(--primary);">${getSvgIcon('dashboard', 22)}</div>
                <div class="odoo-app-tile-lbl">المركز الرئيسي</div>
                <span class="odoo-app-tile-kpi">Hub</span>
              </div>
              ${pinnedEntries.map(([k, info]) => renderTile(k, info)).join('')}
            </div>
          </div>
        `;

        // Group remaining by groupTitle
        const groupsMap = new Map();
        allowed.forEach(([k, info]) => {
          const gTitle = info.groupTitle || 'أقسام أخرى';
          if (!groupsMap.has(gTitle)) groupsMap.set(gTitle, []);
          groupsMap.get(gTitle).push([k, info]);
        });
        groupsMap.forEach((entries, gTitle) => {
          html += `
            <div>
              <div class="odoo-drawer-section-lbl">${escapeHtml(gTitle)}</div>
              <div class="odoo-drawer-grid">${entries.map(([k, info]) => renderTile(k, info)).join('')}</div>
            </div>
          `;
        });
      } else {
        html = filtered.length
          ? `<div class="odoo-drawer-grid">${filtered.map(([k, info]) => renderTile(k, info)).join('')}</div>`
          : `<div style="text-align:center;padding:30px;color:var(--ink-secondary);">لا يوجد تطبيق مطابق لـ "${escapeHtml(filterInp.value)}"</div>`;
      }

      bodyEl.innerHTML = html;

      bodyEl.querySelectorAll('[data-pin-sec]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          togglePinApp(btn.dataset.pinSec);
          drawApps();
        };
      });
      bodyEl.querySelectorAll('[data-as-sec]').forEach(tile => {
        tile.onclick = (e) => {
          if (e.target.closest('[data-pin-sec]')) return;
          launchSection(tile.dataset.asSec || null);
        };
        tile.onkeydown = (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            launchSection(tile.dataset.asSec || null);
          }
        };
      });
    }

    filterInp.oninput = drawApps;
    filterInp.onkeydown = (e) => {
      if (e.key === 'Enter' && firstVisibleKey) {
        e.preventDefault();
        launchSection(firstVisibleKey);
      }
    };

    drawApps();
    setTimeout(() => filterInp.focus(), 10);
  }

  /* ---------------- Odoo 20 Keyboard Shortcuts Help Modal (?) ---------------- */
  function openOdooShortcutsModal() {
    const existing = document.getElementById('odooShortcutsModal');
    if (existing) { existing.remove(); return; }

    const shortcuts = [
      { keys: 'Ctrl+K / /', desc: 'فتح محرك البحث الشامل (أودو 20)' },
      { keys: '?', desc: 'دليل الاختصارات (أو اكتب ? داخل البحث لـ Ask AI)' },
      { keys: 'Alt+A', desc: 'فتح قائمة التطبيقات الشاملة (App Drawer)' },
      { keys: 'Alt+B', desc: 'فتح لوحة المفضلة وحفظ الشاشة الحالية' },
      { keys: 'Alt+C', desc: 'فتح تقويم الجدولة ومواعيد التسليم والزيارات' },
      { keys: 'Shift+F', desc: 'تفعيل / إيقاف وضع التركيز الكامل (Focus Mode)' },
      { keys: 'Ctrl+B', desc: 'طي / إظهار القائمة الجانبية' },
      { keys: 'Alt+N', desc: 'إنشاء سجل جديد حسب الشاشة المفتوحة' },
      { keys: 'F6 / F7', desc: 'تعليق واسترجاع سلة الكاشير (في POS)' }
    ];

    const overlay = document.createElement('div');
    overlay.id = 'odooShortcutsModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '11500';
    overlay.innerHTML = `
      <div class="modal-content" style="max-width:600px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px;">
          <h3 style="margin:0;font-size:16px;font-weight:800;display:flex;align-items:center;gap:8px;">
            ${getSvgIcon('sliders', 17)} <span>اختصارات لوحة المفاتيح — معايير أودو 20</span>
          </h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closeOdooShortcutsBtn">&times;</button>
        </div>
        <div class="odoo-shortcuts-grid">
          ${shortcuts.map(s => `
            <div class="odoo-shortcut-row">
              <span>${escapeHtml(s.desc)}</span>
              <span class="utb-kbd" dir="ltr">${escapeHtml(s.keys)}</span>
            </div>
          `).join('')}
        </div>
        <div style="margin-top:14px;padding:10px 12px;background:var(--paper3);border-radius:8px;border:1px solid var(--line);font-size:11.5px;color:var(--ink-secondary);line-height:1.6;">
          <b>بادئات محرك البحث الشامل:</b>
          اكتب <code>/</code> للأوامر والشاشات، <code>#</code> للإيصالات والفواتير، <code>@</code> للعملاء والموردين، <code>$</code> للمالية والحسابات، <code>%</code> للمخزن والسيريال.
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const closeFn = () => {
      overlay.remove();
      document.removeEventListener('keydown', escFn);
    };
    const escFn = (e) => { if (e.key === 'Escape') closeFn(); };
    document.addEventListener('keydown', escFn);
    overlay.onclick = (e) => { if (e.target === overlay) closeFn(); };
    overlay.querySelector('#closeOdooShortcutsBtn').onclick = closeFn;
  }

  /* ---------------- Context-Aware Quick Create (Alt+N) ---------------- */
  function triggerContextQuickNew() {
    if (!state || !state.user) return;
    const sec = state.currentSection;
    if (sec === 'maintenance' && canUserAccessSection('maintenance')) {
      state.tab = 'new';
      render();
      if (typeof startNewDraft === 'function') startNewDraft();
    } else if (sec === 'invoices' && canUserAccessSection('invoices')) {
      if (typeof openInvoiceModal === 'function') openInvoiceModal();
    } else if (sec === 'inventory' && canUserAccessSection('inventory')) {
      if (typeof openInventoryItemModal === 'function') openInventoryItemModal();
    } else if ((sec === 'daily' || sec === 'cashdrawer') && typeof openRecordTransactionModal === 'function') {
      openRecordTransactionModal('expense');
    } else {
      openOdooGlobalSearch('/');
    }
  }

  /* ---------------- Register Odoo 20 Global Keyboard Shortcuts ---------------- */
  if (typeof window !== 'undefined' && !window.__odoo20ShortcutsRegistered) {
    window.__odoo20ShortcutsRegistered = true;
    window.addEventListener('keydown', function (e) {
      if (!state || !state.user) return;
      const active = document.activeElement;
      const tag = active ? active.tagName.toLowerCase() : '';
      const isEditing = tag === 'input' || tag === 'textarea' || tag === 'select' || (active && active.isContentEditable);
      const anyModalOpen = !!document.querySelector('.odoo-search-overlay, .odoo-drawer-overlay, .modal-overlay');

      // "/" outside inputs opens Odoo 20 Global Search immediately
      if (!isEditing && !anyModalOpen && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/') {
        e.preventDefault();
        openOdooGlobalSearch('');
        return;
      }

      // "?" outside inputs opens shortcuts cheatsheet
      if (!isEditing && !anyModalOpen && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '?') {
        e.preventDefault();
        openOdooShortcutsModal();
        return;
      }

      // Alt+A -> App Drawer
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'a' || e.key === 'A' || e.key === 'ش')) {
        e.preventDefault();
        openOdooAppDrawer();
        return;
      }

      // Alt+B -> Contextual Bookmarks Drawer
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'b' || e.key === 'B' || e.key === 'لا')) {
        e.preventDefault();
        openOdooBookmarksDrawer();
        return;
      }

      // Alt+C -> Interactive Calendar & Schedule Side Panel
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'c' || e.key === 'C' || e.key === 'ؤ')) {
        e.preventDefault();
        if (typeof openOdooCalendarDrawer === 'function') openOdooCalendarDrawer();
        return;
      }

      // Alt+N -> Context-aware quick create
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'n' || e.key === 'N' || e.key === 'ى')) {
        e.preventDefault();
        triggerContextQuickNew();
        return;
      }

      // Shift+F outside inputs -> Focus Mode toggle
      if (!isEditing && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'F' || e.key === 'f' || e.key === 'ب')) {
        e.preventDefault();
        toggleOdooFocusMode();
      }
    });
  }

  /* ---------------- Expose Public Helpers ---------------- */
  window.openOdooGlobalSearch = openOdooGlobalSearch;
  window.openOdooAppDrawer = openOdooAppDrawer;
  window.openOdooBookmarksDrawer = openOdooBookmarksDrawer;
  window.quickBookmarkCurrentView = quickBookmarkCurrentView;
  window.toggleOdooFocusMode = toggleOdooFocusMode;
  window.syncFocusModeUI = syncFocusModeUI;
  window.openOdooShortcutsModal = openOdooShortcutsModal;
  window.getPinnedApps = getPinnedApps;
  window.getOdooBookmarks = getOdooBookmarks;
  window.restoreBookmarkSnapshot = restoreBookmarkSnapshot;
  window.getSavedSearchFavorites = getSavedSearchFavorites;
  window.saveSearchFavorite = saveSearchFavorite;
  window.deleteSearchFavorite = deleteSearchFavorite;
})();
