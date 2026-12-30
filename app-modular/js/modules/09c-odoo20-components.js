/* ============================================================
   microERP — Odoo 20 Reusable Components, Split-View & Undo Engine
   File: app-modular/js/modules/09c-odoo20-components.js
   Provides:
   - showUndoToast(message, onUndo, durationMs)
   - Per-user Column Chooser persisted & linked to Saved Favorites
   - Reusable Odoo 20 Faceted Control Panel (renderOdooListControlPanel / bindOdooListControlPanel)
   - Non-blocking Split-View Inspector Drawer (Receipts, Invoices, Customers, Inventory)
   ============================================================ */

(function initOdoo20Components() {
  'use strict';

  function userSuffix() {
    const u = (typeof state !== 'undefined' && state && state.user && state.user.name)
      ? String(state.user.name).trim().toLowerCase()
      : 'guest';
    return u.replace(/[^a-z0-9_\u0600-\u06FF-]/gi, '_') || 'guest';
  }

  /* ---------------- 1. Odoo 20 Undo Toast ---------------- */
  function showUndoToast(message, onUndo, durationMs) {
    const container = document.getElementById('toastContainer');
    if (!container) {
      if (typeof showToast === 'function') showToast(message, 'success');
      return;
    }
    const ms = Number(durationMs) > 1000 ? Number(durationMs) : 5500;
    const toast = document.createElement('div');
    toast.className = 'toast odoo-undo-toast';
    toast.innerHTML = `
      <span style="display:inline-flex;align-items:center;color:#34d399;">${getSvgIcon('checkCircle', 15)}</span>
      <span style="flex:1;line-height:1.4;">${escapeHtml(message)}</span>
      ${typeof onUndo === 'function' ? '<button type="button" class="odoo-undo-btn">تراجع (Undo)</button>' : ''}
      <button type="button" class="odoo-undo-close" aria-label="إغلاق">&times;</button>
      <div class="odoo-undo-bar" style="animation-duration:${ms}ms;"></div>
    `;

    let done = false;
    let timer = null;
    const dismiss = () => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(-16px)';
      toast.style.transition = 'all 0.16s ease';
      setTimeout(() => { if (toast.parentNode) toast.remove(); }, 160);
    };

    const undoBtn = toast.querySelector('.odoo-undo-btn');
    if (undoBtn && typeof onUndo === 'function') {
      undoBtn.onclick = async (e) => {
        e.stopPropagation();
        dismiss();
        try {
          await onUndo();
        } catch (err) {
          console.warn('[showUndoToast] undo callback failed:', err);
          if (typeof showToast === 'function') showToast('تعذر التراجع: ' + ((err && err.message) || err), 'error');
        }
      };
    }
    const closeBtn = toast.querySelector('.odoo-undo-close');
    if (closeBtn) closeBtn.onclick = (e) => { e.stopPropagation(); dismiss(); };

    container.appendChild(toast);
    timer = setTimeout(dismiss, ms);
  }

  /* ---------------- 2. Per-User Column Chooser (Retained in Saved Favorites) ---------------- */
  function readAllColumnsStore() {
    try {
      const raw = localStorage.getItem('microerp_odoo_cols_' + userSuffix());
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function writeAllColumnsStore(map) {
    try {
      localStorage.setItem('microerp_odoo_cols_' + userSuffix(), JSON.stringify(map || {}));
    } catch (e) {
      console.warn('[odooCols] persist failed:', e);
    }
  }

  function getOdooVisibleColumns(viewKey, colDefs) {
    const store = readAllColumnsStore();
    const saved = store[viewKey];
    const out = {};
    (colDefs || []).forEach(c => {
      if (saved && Object.prototype.hasOwnProperty.call(saved, c.key)) {
        out[c.key] = !!saved[c.key];
      } else {
        out[c.key] = c.defaultVisible !== false;
      }
    });
    return out;
  }

  function setOdooVisibleColumns(viewKey, colsMap) {
    const store = readAllColumnsStore();
    store[viewKey] = Object.assign({}, colsMap);
    writeAllColumnsStore(store);
  }

  function applyTableColumnVisibility(rootEl, visibleMap) {
    if (!rootEl || !visibleMap) return;
    Object.entries(visibleMap).forEach(([colKey, isVis]) => {
      rootEl.querySelectorAll(`[data-col-key="${colKey}"]`).forEach(cell => {
        cell.style.display = isVis ? '' : 'none';
      });
    });
  }

  /* ---------------- 3. Reusable Odoo 20 Faceted Control Panel ---------------- */
  function renderOdooListControlPanel(cfg) {
    const idPrefix = escapeHtml(cfg.idPrefix || 'fcp');
    const breadcrumb = Array.isArray(cfg.breadcrumb) ? cfg.breadcrumb : [];
    const bcHtml = breadcrumb.length
      ? `<nav class="odoo-fcp-breadcrumb" aria-label="مسار التنقل">${breadcrumb.map((b, i) => {
          const isLast = i === breadcrumb.length - 1;
          if (isLast) return `<b>${escapeHtml(b.label || b)}</b>`;
          return `<button type="button" class="odoo-fcp-bc-link" data-fcp-bc="${i}">${escapeHtml(b.label || b)}</button><span>/</span>`;
        }).join('')}</nav>`
      : '';

    const facetsHtml = (cfg.activeFacets || []).map(fc => `
      <span class="odoo-facet-pill ${fc.isGroup ? 'facet-group' : ''}">
        <span>${escapeHtml(fc.label)}</span>
        <button type="button" class="odoo-facet-remove" data-fcp-rm="${escapeHtml(fc.key)}" title="إزالة">&times;</button>
      </span>
    `).join('');

    const hasAnyActive = Boolean(cfg.searchValue || (cfg.activeFacets && cfg.activeFacets.length));
    const favs = (typeof getSavedSearchFavorites === 'function' && cfg.viewKey)
      ? getSavedSearchFavorites(cfg.viewKey)
      : [];

    const filtersColHtml = (cfg.filterOptions || []).map(opt => `
      <button type="button" class="odoo-sp-opt ${opt.active ? 'active' : ''}" data-fcp-flt="${escapeHtml(opt.key)}">
        <span>${escapeHtml(opt.label)}</span>${opt.active ? getSvgIcon('check', 12) : ''}
      </button>
    `).join('');

    const groupByColHtml = (cfg.groupByOptions || []).map(opt => `
      <button type="button" class="odoo-sp-opt ${cfg.activeGroupBy === opt.key ? 'active' : ''}" data-fcp-gb="${escapeHtml(opt.key)}">
        <span>${escapeHtml(opt.label)}</span>${cfg.activeGroupBy === opt.key ? getSvgIcon('check', 12) : ''}
      </button>
    `).join('');

    const extraSelectsHtml = cfg.popoverExtraHtml || '';

    const colDefs = Array.isArray(cfg.columns) ? cfg.columns : [];
    const visCols = colDefs.length && cfg.viewKey ? getOdooVisibleColumns(cfg.viewKey, colDefs) : {};
    const colsBtnHtml = colDefs.length ? `
      <div class="odoo-actions-menu-wrap">
        <button type="button" class="btn btn-ghost btn-sm" id="${idPrefix}ColsBtn" title="إظهار وإخفاء أعمدة الجدول">${getSvgIcon('sliders', 13)} الأعمدة ▾</button>
        <div class="odoo-actions-dropdown odoo-cols-dropdown" id="${idPrefix}ColsDropdown" style="display:none;min-width:195px;padding:8px;">
          <div style="font-size:11px;font-weight:800;color:var(--ink-secondary);padding:2px 4px 6px;border-bottom:1px solid var(--line);margin-bottom:4px;">أعمدة الجدول المرئية</div>
          ${colDefs.map(c => `
            <label style="display:flex;align-items:center;gap:8px;padding:4px 6px;margin:0;cursor:pointer;font-size:12px;font-weight:600;">
              <input type="checkbox" data-fcp-col="${escapeHtml(c.key)}" ${visCols[c.key] !== false ? 'checked' : ''} style="width:14px;height:14px;margin:0;">
              <span>${escapeHtml(c.label)}</span>
            </label>
          `).join('')}
        </div>
      </div>
    ` : '';

    const actionsMenuHtml = (cfg.menuActions && cfg.menuActions.length) ? `
      <div class="odoo-actions-menu-wrap">
        <button type="button" class="btn btn-ghost btn-sm" id="${idPrefix}ActionsBtn">${getSvgIcon('sliders', 13)} إجراءات ▾</button>
        <div class="odoo-actions-dropdown" id="${idPrefix}ActionsMenu" style="display:none;">
          ${cfg.menuActions.map(act => `
            <button type="button" ${act.id ? `id="${escapeHtml(act.id)}"` : ''} data-fcp-act="${escapeHtml(act.key || '')}" ${act.style ? `style="${escapeHtml(act.style)}"` : ''}>
              ${act.iconHtml || (act.icon ? getSvgIcon(act.icon, 13) : '')}
              <span>${escapeHtml(act.label)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    ` : '';

    const pagerHtml = cfg.pager ? `
      <div class="odoo-pager">
        <span class="mono" id="${idPrefix}PagerLbl">${cfg.pager.total === 0 ? '0' : `${cfg.pager.start + 1}-${cfg.pager.end} / ${cfg.pager.total}`}</span>
        <button type="button" class="odoo-pager-btn" id="${idPrefix}PagerPrev" ${cfg.pager.page <= 1 ? 'disabled' : ''} title="الصفحة السابقة">‹</button>
        <button type="button" class="odoo-pager-btn" id="${idPrefix}PagerNext" ${cfg.pager.page >= cfg.pager.totalPages ? 'disabled' : ''} title="الصفحة التالية">›</button>
      </div>
    ` : '';

    return `
      <div class="odoo-fcp" id="${idPrefix}ControlPanel">
        <div class="odoo-fcp-row1">
          <div class="odoo-fcp-left">
            <div>
              ${bcHtml}
              <div style="display:flex;align-items:center;gap:10px;margin-top:2px;">
                <h2 class="odoo-fcp-title">${cfg.icon ? getSvgIcon(cfg.icon, 19) : ''} ${escapeHtml(cfg.title || '')}</h2>
                <span class="mono" id="${idPrefix}CountBadge" style="font-size:11.5px;font-weight:700;color:var(--ink-secondary);background:var(--paper3);padding:2px 8px;border-radius:999px;border:1px solid var(--line);">${escapeHtml(cfg.countText || '')}</span>
              </div>
            </div>
            ${cfg.primaryAction ? `<button type="button" class="btn btn-primary btn-sm" id="${escapeHtml(cfg.primaryAction.id || (idPrefix + 'PrimaryBtn'))}" style="font-weight:800;">${getSvgIcon(cfg.primaryAction.icon || 'plus', 14)} ${escapeHtml(cfg.primaryAction.label)}</button>` : ''}
            ${actionsMenuHtml}
          </div>

          <div class="odoo-fcp-search-wrap">
            <div class="odoo-facet-box">
              <div class="odoo-facet-main">
                <span style="color:var(--ink-secondary);display:inline-flex;flex-shrink:0;">${getSvgIcon('search', 14)}</span>
                <span id="${idPrefix}FacetsSlot" style="display:inline-flex;flex-wrap:wrap;gap:4px;">${facetsHtml}</span>
                <input id="${escapeHtml(cfg.searchInputId || (idPrefix + 'SearchInp'))}" class="odoo-facet-input" placeholder="${escapeHtml(cfg.searchPlaceholder || 'بحث...')}" value="${escapeHtml(cfg.searchValue || '')}">
              </div>
              <div class="odoo-facet-controls">
                ${hasAnyActive ? `<button type="button" class="odoo-facet-remove" id="${escapeHtml(cfg.clearBtnId || (idPrefix + 'ClearBtn'))}" title="مسح الفلاتر" style="font-size:15px;padding:0 4px;">&times;</button>` : ''}
                <button type="button" class="odoo-facet-drop-btn" id="${idPrefix}PopToggle" title="تصفية، تجميع حسب، والمفضلة">▾</button>
              </div>
            </div>
            <div class="odoo-search-popover" id="${idPrefix}Popover" style="display:none;">
              <div class="odoo-sp-col">
                <div class="odoo-sp-col-title">${getSvgIcon('filter', 12)} <span>تصفية</span></div>
                ${filtersColHtml}
                ${extraSelectsHtml}
              </div>
              <div class="odoo-sp-col">
                <div class="odoo-sp-col-title">${getSvgIcon('layers', 12)} <span>تجميع حسب</span></div>
                ${groupByColHtml || '<div style="font-size:11px;color:var(--ink-secondary);padding:6px;">لا توجد خيارات تجميع إضافية.</div>'}
              </div>
              <div class="odoo-sp-col">
                <div class="odoo-sp-col-title">${getSvgIcon('star', 12)} <span>المفضلة</span></div>
                <div style="display:flex;gap:4px;margin-bottom:6px;">
                  <input type="text" id="${idPrefix}FavInp" placeholder="اسم البحث..." style="padding:5px 7px;font-size:11.5px;min-width:0;">
                  <button type="button" class="btn btn-primary btn-xs" id="${idPrefix}SaveFavBtn" style="white-space:nowrap;">حفظ</button>
                </div>
                <div style="display:flex;flex-direction:column;gap:3px;max-height:200px;overflow-y:auto;">
                  ${favs.length === 0 ? '<div style="font-size:11px;color:var(--ink-secondary);padding:6px;">لا توجد مفضلات محفوظة بعد.</div>' : favs.map(fv => `
                    <div style="display:flex;align-items:center;gap:4px;">
                      <button type="button" class="odoo-sp-opt" style="flex:1;" data-fcp-fav="${escapeHtml(fv.id)}">${escapeHtml(fv.label)}</button>
                      <button type="button" class="btn btn-ghost btn-xs" data-fcp-delfav="${escapeHtml(fv.id)}" style="color:var(--red);padding:2px 5px;" title="حذف">&times;</button>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>

          <div class="odoo-fcp-right">
            ${pagerHtml}
            ${colsBtnHtml}
            ${cfg.extraRightHtml || ''}
          </div>
        </div>
        ${cfg.chipsRibbonHtml ? `<div class="chip-group" style="gap:5px;">${cfg.chipsRibbonHtml}</div>` : ''}
      </div>
    `;
  }

  function bindOdooListControlPanel(rootEl, cfg) {
    if (!rootEl || !cfg) return;
    const p = cfg.idPrefix || 'fcp';

    // Breadcrumb clicks
    if (Array.isArray(cfg.breadcrumb)) {
      rootEl.querySelectorAll('[data-fcp-bc]').forEach(btn => {
        btn.onclick = () => {
          const entry = cfg.breadcrumb[Number(btn.dataset.fcpBc)];
          if (entry && typeof entry.onClick === 'function') entry.onClick();
        };
      });
    }

    // Actions dropdown
    const actBtn = rootEl.querySelector(`#${p}ActionsBtn`);
    const actMenu = rootEl.querySelector(`#${p}ActionsMenu`);
    const colsBtn = rootEl.querySelector(`#${p}ColsBtn`);
    const colsMenu = rootEl.querySelector(`#${p}ColsDropdown`);
    const popBtn = rootEl.querySelector(`#${p}PopToggle`);
    const popEl = rootEl.querySelector(`#${p}Popover`);

    const closeAllPopovers = () => {
      if (actMenu) actMenu.style.display = 'none';
      if (colsMenu) colsMenu.style.display = 'none';
      if (popEl) popEl.style.display = 'none';
      if (popBtn) popBtn.classList.remove('open');
    };

    if (actBtn && actMenu) {
      actBtn.onclick = (e) => {
        e.stopPropagation();
        const willOpen = actMenu.style.display === 'none';
        closeAllPopovers();
        actMenu.style.display = willOpen ? 'flex' : 'none';
      };
      actMenu.querySelectorAll('[data-fcp-act]').forEach(b => {
        b.onclick = () => {
          actMenu.style.display = 'none';
          const act = (cfg.menuActions || []).find(a => a.key === b.dataset.fcpAct);
          if (act && typeof act.onClick === 'function') act.onClick();
        };
      });
    }

    // Columns dropdown
    if (colsBtn && colsMenu && cfg.viewKey && Array.isArray(cfg.columns)) {
      const vis = getOdooVisibleColumns(cfg.viewKey, cfg.columns);
      applyTableColumnVisibility(rootEl, vis);
      colsBtn.onclick = (e) => {
        e.stopPropagation();
        const willOpen = colsMenu.style.display === 'none';
        closeAllPopovers();
        colsMenu.style.display = willOpen ? 'block' : 'none';
      };
      colsMenu.onclick = (e) => e.stopPropagation();
      colsMenu.querySelectorAll('[data-fcp-col]').forEach(cb => {
        cb.onchange = () => {
          const cur = getOdooVisibleColumns(cfg.viewKey, cfg.columns);
          cur[cb.dataset.fcpCol] = cb.checked;
          setOdooVisibleColumns(cfg.viewKey, cur);
          applyTableColumnVisibility(rootEl, cur);
          if (typeof cfg.onColumnsChange === 'function') cfg.onColumnsChange(cur);
        };
      });
    }

    // 3-Column Search Popover
    if (popBtn && popEl) {
      popBtn.onclick = (e) => {
        e.stopPropagation();
        const open = popEl.style.display === 'none';
        closeAllPopovers();
        popEl.style.display = open ? 'grid' : 'none';
        popBtn.classList.toggle('open', open);
      };
      popEl.onclick = (e) => e.stopPropagation();
      popEl.querySelectorAll('[data-fcp-flt]').forEach(b => {
        b.onclick = () => {
          popEl.style.display = 'none';
          if (typeof cfg.onFilterSelect === 'function') cfg.onFilterSelect(b.dataset.fcpFlt);
        };
      });
      popEl.querySelectorAll('[data-fcp-gb]').forEach(b => {
        b.onclick = () => {
          popEl.style.display = 'none';
          if (typeof cfg.onGroupBySelect === 'function') cfg.onGroupBySelect(b.dataset.fcpGb);
        };
      });
      const saveFavBtn = popEl.querySelector(`#${p}SaveFavBtn`);
      if (saveFavBtn && cfg.viewKey && typeof saveSearchFavorite === 'function') {
        saveFavBtn.onclick = () => {
          const inp = popEl.querySelector(`#${p}FavInp`);
          const label = (inp && inp.value.trim()) || (cfg.title || 'بحث محفوظ');
          const colsSnap = Array.isArray(cfg.columns) ? getOdooVisibleColumns(cfg.viewKey, cfg.columns) : null;
          const payload = typeof cfg.getFavoriteSnapshot === 'function' ? cfg.getFavoriteSnapshot() : {};
          payload.columns = colsSnap;
          saveSearchFavorite(cfg.viewKey, { label, filter: payload, groupBy: cfg.activeGroupBy || '' });
          if (typeof showToast === 'function') showToast('تم حفظ البحث والأعمدة في المفضلة', 'success', 2000);
          if (typeof cfg.onRerender === 'function') cfg.onRerender();
        };
      }
      popEl.querySelectorAll('[data-fcp-fav]').forEach(b => {
        b.onclick = () => {
          const favs = (typeof getSavedSearchFavorites === 'function') ? getSavedSearchFavorites(cfg.viewKey) : [];
          const found = favs.find(x => x.id === b.dataset.fcpFav);
          if (found) {
            if (found.filter && found.filter.columns && cfg.viewKey) {
              setOdooVisibleColumns(cfg.viewKey, found.filter.columns);
            }
            if (typeof cfg.onApplyFavorite === 'function') cfg.onApplyFavorite(found);
          }
        };
      });
      popEl.querySelectorAll('[data-fcp-delfav]').forEach(b => {
        b.onclick = () => {
          if (typeof deleteSearchFavorite === 'function') {
            deleteSearchFavorite(cfg.viewKey, b.dataset.fcpDelfav);
            if (typeof cfg.onRerender === 'function') cfg.onRerender();
          }
        };
      });
    }

    // Active facet pill removers
    rootEl.querySelectorAll('[data-fcp-rm]').forEach(b => {
      b.onclick = (e) => {
        e.stopPropagation();
        if (typeof cfg.onRemoveFacet === 'function') cfg.onRemoveFacet(b.dataset.fcpRm);
      };
    });

    // Pager buttons
    if (cfg.pager && typeof cfg.onPageChange === 'function') {
      const prev = rootEl.querySelector(`#${p}PagerPrev`);
      const next = rootEl.querySelector(`#${p}PagerNext`);
      if (prev) prev.onclick = () => { if (cfg.pager.page > 1) cfg.onPageChange(cfg.pager.page - 1); };
      if (next) next.onclick = () => { if (cfg.pager.page < cfg.pager.totalPages) cfg.onPageChange(cfg.pager.page + 1); };
    }

    // Close menus when clicking outside
    rootEl.addEventListener('click', (e) => {
      if (!e.target.closest('.odoo-actions-menu-wrap') && !e.target.closest('.odoo-fcp-search-wrap')) {
        if (actMenu) actMenu.style.display = 'none';
        if (colsMenu) colsMenu.style.display = 'none';
        if (popEl) popEl.style.display = 'none';
        if (popBtn) popBtn.classList.remove('open');
      }
    });
  }

  /* ---------------- 4. Odoo 20 Split-View Side Inspector Drawer ---------------- */
  function closeOdooSplitDrawer() {
    const el = document.getElementById('odooSplitDrawerOverlay');
    if (el) el.remove();
    if (window.__odooSplitKeyHandler) {
      document.removeEventListener('keydown', window.__odooSplitKeyHandler);
      window.__odooSplitKeyHandler = null;
    }
  }

  function openOdooSplitDrawer(opts) {
    closeOdooSplitDrawer();
    const list = Array.isArray(opts.list) ? opts.list : [];
    let idx = Number.isInteger(opts.index) ? opts.index : 0;

    const overlay = document.createElement('div');
    overlay.id = 'odooSplitDrawerOverlay';
    overlay.className = 'odoo-split-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'false');
    overlay.setAttribute('aria-label', opts.ariaLabel || 'معاينة سريعة للسجل');

    overlay.innerHTML = `<div class="odoo-split-panel" id="odooSplitPanel"></div>`;
    document.body.appendChild(overlay);

    const panel = overlay.querySelector('#odooSplitPanel');

    function renderCurrent() {
      const record = list.length ? list[idx] : opts.record;
      if (!record) { closeOdooSplitDrawer(); return; }
      const view = typeof opts.renderRecord === 'function' ? opts.renderRecord(record, idx, list.length) : {};
      const hasStepper = list.length > 1;
      panel.innerHTML = `
        <div class="odoo-split-head">
          <div style="min-width:0;flex:1;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h3 style="margin:0;font-size:15.5px;font-weight:800;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(view.title || '')}</h3>
              ${view.badgeHtml || ''}
            </div>
            ${view.subtitle ? `<div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">${escapeHtml(view.subtitle)}</div>` : ''}
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
            ${hasStepper ? `
              <div class="odoo-pager" style="margin-left:4px;">
                <button type="button" class="odoo-pager-btn" id="splitPrevBtn" ${idx <= 0 ? 'disabled' : ''} title="السجل السابق (Alt+→)">‹</button>
                <span class="mono" style="font-size:11px;min-width:44px;text-align:center;">${idx + 1} / ${list.length}</span>
                <button type="button" class="odoo-pager-btn" id="splitNextBtn" ${idx >= list.length - 1 ? 'disabled' : ''} title="السجل التالي (Alt+←)">›</button>
              </div>
            ` : ''}
            ${view.fullOpenLabel ? `<button type="button" class="btn btn-primary btn-xs" id="splitFullOpenBtn">${getSvgIcon('externalLink', 12)} ${escapeHtml(view.fullOpenLabel)}</button>` : ''}
            <button type="button" class="btn btn-ghost btn-xs" id="splitCloseBtn" aria-label="إغلاق" style="font-size:16px;line-height:1;">&times;</button>
          </div>
        </div>
        <div class="odoo-split-body">${view.bodyHtml || ''}</div>
        ${view.footerHtml ? `<div class="odoo-split-foot">${view.footerHtml}</div>` : ''}
      `;

      const closeBtn = panel.querySelector('#splitCloseBtn');
      if (closeBtn) closeBtn.onclick = closeOdooSplitDrawer;
      const prevBtn = panel.querySelector('#splitPrevBtn');
      if (prevBtn) prevBtn.onclick = () => { if (idx > 0) { idx--; renderCurrent(); } };
      const nextBtn = panel.querySelector('#splitNextBtn');
      if (nextBtn) nextBtn.onclick = () => { if (idx < list.length - 1) { idx++; renderCurrent(); } };
      const fullBtn = panel.querySelector('#splitFullOpenBtn');
      if (fullBtn && typeof view.onFullOpen === 'function') {
        fullBtn.onclick = () => { closeOdooSplitDrawer(); view.onFullOpen(record); };
      }
      if (typeof view.onBind === 'function') {
        view.onBind(panel, record, renderCurrent, closeOdooSplitDrawer);
      }
    }

    overlay.onclick = (e) => { if (e.target === overlay) closeOdooSplitDrawer(); };
    window.__odooSplitKeyHandler = (e) => {
      if (e.key === 'Escape') { closeOdooSplitDrawer(); return; }
      if (e.altKey && e.key === 'ArrowRight' && idx > 0) { e.preventDefault(); idx--; renderCurrent(); }
      if (e.altKey && e.key === 'ArrowLeft' && idx < list.length - 1) { e.preventDefault(); idx++; renderCurrent(); }
    };
    document.addEventListener('keydown', window.__odooSplitKeyHandler);
    renderCurrent();
  }

  /* ---------------- 5. Specialized Split-View Launchers ---------------- */
  function openReceiptSplitPreview(receiptIdOrNum, listOverride) {
    const list = Array.isArray(listOverride) && listOverride.length
      ? listOverride
      : (typeof getFilteredArchiveReceipts === 'function' ? getFilteredArchiveReceipts().slice().reverse() : (state.receipts || []));
    const idx = Math.max(0, list.findIndex(x => String(x.id) === String(receiptIdOrNum) || String(x.receiptNumber) === String(receiptIdOrNum)));
    if (!list.length) return;

    openOdooSplitDrawer({
      list: list,
      index: idx,
      ariaLabel: 'معاينة سريعة لإيصال الصيانة',
      renderRecord: (rawR) => {
        const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
        const st = (typeof STATUSES !== 'undefined' ? STATUSES.find(s => s.v === r.status) : null) || { cls: 'st-check' };
        const cName = (typeof extractCustomerName === 'function') ? extractCustomerName(r) : ((r.customer && r.customer.name) || 'عميل');
        const cPhone = (typeof extractCustomerPhone === 'function') ? extractCustomerPhone(r) : ((r.customer && r.customer.phone) || '');
        const totalDue = Number(r.cost || 0) + Number(r.partsCost || 0) + Number(r.otherAccountAmount || 0);
        const paid = Number(r.deposit || 0);
        const rem = (typeof getReceiptRemaining === 'function') ? getReceiptRemaining(r) : Math.max(0, totalDue - paid);
        const devLabel = r.device ? [r.device.category, r.device.brand === 'أخرى' ? r.device.brandOther : r.device.brand, r.device.model].filter(Boolean).join(' ') : 'جهاز';
        const stages = ['قيد الفحص', 'بانتظار موافقة العميل', 'بانتظار قطعة غيار', 'الصيانة', 'مكتمل', 'تم التسليم'];
        const curStageIdx = stages.indexOf(r.status);
        const pinned = (Array.isArray(r.chatterEvents) ? r.chatterEvents : []).filter(ev => ev && ev.pinned);
        const openActs = (Array.isArray(r.activities) ? r.activities : []).filter(a => a && !a.done);
        const activeT = (typeof getActiveBenchTimer === 'function') ? getActiveBenchTimer() : null;
        const timerHere = Boolean(activeT && String(activeT.receiptId) === String(r.id || r.receiptNumber));

        return {
          title: `إيصال #${r.receiptNumber || r.id}`,
          subtitle: `${cName} • ${cleanDate(r.receivedAt || r.date)}${r.binLocation ? ' • رف: ' + r.binLocation : ''}`,
          badgeHtml: `<span class="status-badge ${escapeHtml(st.cls)}">${escapeHtml(r.status || 'قيد الفحص')}</span>${r.qcReport && r.qcReport.passed ? ' <span class="badge" style="background:#dcfce7;color:#166534;font-size:10px;">QC ✓</span>' : ''}`,
          fullOpenLabel: 'البطاقة الكاملة',
          onFullOpen: () => { if (typeof openReceiptDetail === 'function') openReceiptDetail(r); },
          bodyHtml: `
            <div class="odoo-chevron-bar" style="margin-bottom:12px;">
              ${stages.map((sName, si) => `<button type="button" class="odoo-chevron-step ${si === curStageIdx ? 'active' : (curStageIdx > si ? 'done' : '')}" data-sp-stage="${escapeHtml(sName)}">${escapeHtml(sName)}</button>`).join('')}
            </div>

            ${pinned.length ? `
              <div class="mpro-pinned-banner" style="margin-bottom:10px;">
                <b style="font-size:11px;color:#92400e;">📌 مثبت:</b> ${pinned.map(p => escapeHtml(p.text)).join(' • ')}
              </div>
            ` : ''}

            <div class="odoo-split-fin-grid">
              <div class="odoo-split-fin-cell"><span>الإجمالي</span><b class="mono">${totalDue.toLocaleString()} ج.م</b></div>
              <div class="odoo-split-fin-cell"><span>المدفوع</span><b class="mono" style="color:var(--green);">${paid.toLocaleString()} ج.م</b></div>
              <div class="odoo-split-fin-cell"><span>المتبقي</span><b class="mono" style="color:${rem > 0 ? 'var(--red)' : 'var(--green)'};">${rem.toLocaleString()} ج.م</b></div>
            </div>

            <div class="odoo-split-section">
              <div class="odoo-split-sec-title">بيانات العميل والجهاز</div>
              <div class="odoo-split-kv"><span>العميل:</span><b>${escapeHtml(cName)}</b></div>
              <div class="odoo-split-kv"><span>الهاتف:</span><b class="mono" dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(cPhone || 'غير مسجل')}</b></div>
              <div class="odoo-split-kv"><span>الجهاز:</span><b>${escapeHtml(devLabel)}</b></div>
              <div class="odoo-split-kv"><span>الأعطال:</span><b>${escapeHtml((r.faults || []).join('، ') || '-')}</b></div>
              <div class="odoo-split-kv"><span>الفني المسؤول:</span><b>${escapeHtml(r.technician || 'غير محدد')}</b></div>
              <div class="odoo-split-kv"><span>الرف / الأولوية:</span><b>${escapeHtml(r.binLocation || '-')} / ${r.priority === 'vip' ? 'VIP ⭐' : (r.priority === 'urgent' ? 'مستعجل ⚡' : 'عادي')}</b></div>
              <div class="odoo-split-kv"><span>موعد التسليم المتوقع:</span><b class="mono">${escapeHtml(cleanDate(r.deliveryDate) || 'غير مجدول')}</b></div>
            </div>

            <div class="odoo-split-section">
              <div class="odoo-split-sec-title" style="display:flex;justify-content:space-between;align-items:center;">
                <span>الأنشطة القادمة (${openActs.length})</span>
                <button type="button" class="btn btn-xs btn-ghost" id="splitAddActBtn" style="padding:1px 7px;font-size:10.5px;">+ نشاط</button>
              </div>
              ${openActs.length === 0 ? '<div style="font-size:11.5px;color:var(--ink-secondary);">لا توجد أنشطة مجدولة.</div>' : openActs.map(a => `
                <div style="font-size:11.5px;padding:4px 0;border-bottom:1px dashed var(--line);display:flex;justify-content:space-between;">
                  <span>⏰ ${escapeHtml(a.title)}</span>
                  <span class="mono" style="font-size:10.5px;color:var(--ink-secondary);">${escapeHtml(a.dueDate)}</span>
                </div>
              `).join('')}
            </div>

            <div class="odoo-split-section">
              <div class="odoo-split-sec-title">ملاحظات وسجل النشاط السريع</div>
              <div style="font-size:12px;color:var(--ink-secondary);white-space:pre-wrap;line-height:1.55;margin-bottom:8px;">${escapeHtml(r.faultNotes || r.notes || 'لا توجد ملاحظات مسجلة.')}</div>
              <div style="display:flex;gap:6px;">
                <input type="text" id="splitQuickNoteInp" placeholder="أضف ملاحظة سريعة للإيصال..." style="padding:6px 9px;font-size:12px;">
                <button type="button" class="btn btn-primary btn-xs" id="splitQuickNoteBtn" style="white-space:nowrap;">حفظ</button>
              </div>
            </div>
          `,
          footerHtml: `
            <div style="display:flex;gap:6px;flex-wrap:wrap;width:100%;">
              <button type="button" class="btn ${timerHere ? 'btn-red' : 'btn-green'} btn-xs" id="splitTimerBtn">${timerHere ? '⏸ إيقاف المؤقت' : '▶ مؤقت'}</button>
              ${cPhone ? `<button type="button" class="btn btn-whatsapp btn-xs" id="splitWaBtn">${WA_ICON} واتساب</button>` : ''}
              <button type="button" class="btn btn-ghost btn-xs" id="splitPrintBtn">${getSvgIcon('printer', 12)} طباعة</button>
              <button type="button" class="btn btn-ghost btn-xs" id="splitStickerBtn">${getSvgIcon('tag', 12)} ملصق</button>
              <button type="button" class="btn btn-primary btn-xs" id="splitOpenFullFooterBtn" style="margin-right:auto;">تعديل كامل</button>
            </div>
          `,
          onBind: (panelEl, rec, refreshDrawer, closeDrawer) => {
            panelEl.querySelectorAll('[data-sp-stage]').forEach(btn => {
              btn.onclick = async () => {
                const target = btn.dataset.spStage;
                if (target === rec.status) return;
                if (typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.canTransitionReceiptStatus === 'function') {
                  if (!FinanceEngine.canTransitionReceiptStatus(rec.status, target)) {
                    showToast(`الانتقال المباشر من "${rec.status}" إلى "${target}" غير مسموح`, 'warning');
                    return;
                  }
                }
                if (target === 'مكتمل' && (!rec.qcReport || !rec.qcReport.passed) && typeof openPostRepairQcModal === 'function') {
                  openPostRepairQcModal(rec, async () => {
                    rec.status = 'مكتمل';
                    if (!rec.completedAt) rec.completedAt = new Date().toISOString();
                    if (typeof recordReceiptStageTransition === 'function') recordReceiptStageTransition(rec, 'مكتمل', (state.user && state.user.name) || 'نظام');
                    await saveReceiptRemote(rec);
                    refreshDrawer();
                    if (typeof window.updateArchiveListOnly === 'function') window.updateArchiveListOnly();
                    showToast('تم اجتياز فحص الجودة وتحديث المرحلة إلى مكتمل', 'success');
                  });
                  return;
                }
                if (target === 'تم التسليم' && typeof openDeliverDeviceModalDirect === 'function') {
                  closeDrawer();
                  openDeliverDeviceModalDirect(rec.id || rec.receiptNumber, rec.receiptNumber);
                  return;
                }
                const prev = rec.status;
                rec.status = target;
                if (typeof recordReceiptStageTransition === 'function') recordReceiptStageTransition(rec, target, (state.user && state.user.name) || 'نظام');
                rec.updatedAt = new Date().toISOString();
                rec.updatedBy = state.user ? state.user.name : 'نظام';
                refreshDrawer();
                if (typeof window.updateArchiveListOnly === 'function') window.updateArchiveListOnly();
                await saveReceiptRemote(rec);
                showUndoToast(`تم تحديث حالة #${rec.receiptNumber} إلى "${target}"`, async () => {
                  rec.status = prev;
                  await saveReceiptRemote(rec);
                  if (typeof window.updateArchiveListOnly === 'function') window.updateArchiveListOnly();
                  showToast('تم التراجع عن تغيير الحالة', 'info', 2000);
                });
              };
            });
            const noteBtn = panelEl.querySelector('#splitQuickNoteBtn');
            const noteInp = panelEl.querySelector('#splitQuickNoteInp');
            if (noteBtn && noteInp) {
              noteBtn.onclick = async () => {
                const txt = noteInp.value.trim();
                if (!txt) return;
                const author = (state.user && state.user.name) || 'موظف';
                const line = `[${new Date().toLocaleDateString('ar-EG')} — ${author}]: ${txt}`;
                rec.notes = rec.notes ? (rec.notes + '\n' + line) : line;
                await saveReceiptRemote(rec);
                refreshDrawer();
                showToast('تمت إضافة الملاحظة بنجاح', 'success', 1800);
              };
            }
            const splitTimerBtn = panelEl.querySelector('#splitTimerBtn');
            if (splitTimerBtn && typeof toggleBenchTimer === 'function') {
              splitTimerBtn.onclick = () => toggleBenchTimer(rec, refreshDrawer);
            }
            const splitAddActBtn = panelEl.querySelector('#splitAddActBtn');
            if (splitAddActBtn && typeof openActivitySchedulerModal === 'function') {
              splitAddActBtn.onclick = () => openActivitySchedulerModal(rec, refreshDrawer);
            }
            const waBtn = panelEl.querySelector('#splitWaBtn');
            if (waBtn) waBtn.onclick = () => { if (typeof openWhatsapp === 'function') openWhatsapp(rec); };
            const prBtn = panelEl.querySelector('#splitPrintBtn');
            if (prBtn) prBtn.onclick = () => { if (typeof openReceiptPrint === 'function') openReceiptPrint(rec, 'receipt'); };
            const stBtn = panelEl.querySelector('#splitStickerBtn');
            if (stBtn) stBtn.onclick = () => { if (typeof openStickerPrint === 'function') openStickerPrint(rec); };
            const fullFooter = panelEl.querySelector('#splitOpenFullFooterBtn');
            if (fullFooter) fullFooter.onclick = () => { closeDrawer(); if (typeof openReceiptDetail === 'function') openReceiptDetail(rec); };
          }
        };
      }
    });
  }

  function openInvoiceSplitPreview(invId, listOverride) {
    const list = Array.isArray(listOverride) && listOverride.length ? listOverride : (state.invoices || []).slice().reverse();
    const idx = Math.max(0, list.findIndex(x => String(x.ID || x.id) === String(invId)));
    if (!list.length) return;
    openOdooSplitDrawer({
      list: list,
      index: idx,
      ariaLabel: 'معاينة الفاتورة',
      renderRecord: (inv) => {
        const tot = Number(inv.Total || 0);
        const paid = Number(inv.AmountPaid || 0);
        const rem = inv.Remaining != null ? Number(inv.Remaining) : Math.max(0, tot - paid);
        const isPaid = tot > 0 && rem <= 0.01;
        return {
          title: `فاتورة ${inv.InvoiceNumber || inv.ID}`,
          subtitle: `${inv.CustomerName || 'عميل'} • ${cleanDate(inv.Date)}`,
          badgeHtml: `<span class="status-badge ${isPaid ? 'st-done' : (paid > 0 ? 'st-repair' : 'st-failed')}">${isPaid ? 'مدفوعة' : (paid > 0 ? 'جزئي' : 'آجل')}</span>`,
          fullOpenLabel: 'تعديل / سداد',
          onFullOpen: () => { if (typeof openInvoiceModalDirect === 'function') openInvoiceModalDirect(inv.ID); },
          bodyHtml: `
            <div class="odoo-split-fin-grid">
              <div class="odoo-split-fin-cell"><span>الإجمالي</span><b class="mono">${tot.toLocaleString()} ج.م</b></div>
              <div class="odoo-split-fin-cell"><span>المحصل</span><b class="mono" style="color:var(--green);">${paid.toLocaleString()} ج.م</b></div>
              <div class="odoo-split-fin-cell"><span>المتبقي</span><b class="mono" style="color:${rem > 0 ? 'var(--red)' : 'var(--green)'};">${rem.toLocaleString()} ج.م</b></div>
            </div>
            <div class="odoo-split-section">
              <div class="odoo-split-sec-title">تفاصيل الفاتورة</div>
              <div class="odoo-split-kv"><span>العميل:</span><b>${escapeHtml(inv.CustomerName || '-')}</b></div>
              <div class="odoo-split-kv"><span>الهاتف:</span><b class="mono" dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(inv.CustomerPhone || '-')}</b></div>
              <div class="odoo-split-kv"><span>المرجع:</span><b>${escapeHtml(inv.ReferenceType ? `${inv.ReferenceType} #${inv.ReferenceID}` : 'مباشر')}</b></div>
              <div class="odoo-split-kv"><span>ملخص البنود:</span><b>${escapeHtml(inv.ItemsSummary || '-')}</b></div>
            </div>
          `,
          footerHtml: `
            <div style="display:flex;gap:6px;width:100%;">
              <button type="button" class="btn btn-ghost btn-xs" id="splitInvPrintBtn">${getSvgIcon('printer', 12)} طباعة الفاتورة</button>
              <button type="button" class="btn btn-primary btn-xs" id="splitInvEditBtn" style="margin-right:auto;">تعديل / تسجيل دفعة</button>
            </div>
          `,
          onBind: (panelEl, rec, _r, closeDrawer) => {
            const pBtn = panelEl.querySelector('#splitInvPrintBtn');
            if (pBtn) pBtn.onclick = () => { if (typeof openInvoicePrint === 'function') openInvoicePrint(rec, 'invoice'); };
            const eBtn = panelEl.querySelector('#splitInvEditBtn');
            if (eBtn) eBtn.onclick = () => { closeDrawer(); if (typeof openInvoiceModalDirect === 'function') openInvoiceModalDirect(rec.ID); };
          }
        };
      }
    });
  }

  function openCustomerSplitPreview(custName, listOverride) {
    const list = Array.isArray(listOverride) && listOverride.length ? listOverride : (state.customers || []);
    const idx = Math.max(0, list.findIndex(c => String(extractCustomerName(c) || c.name) === String(custName)));
    if (!list.length) return;
    openOdooSplitDrawer({
      list: list,
      index: idx,
      ariaLabel: 'ملف العميل 360°',
      renderRecord: (c) => {
        const cName = extractCustomerName(c) || c.name || 'عميل';
        const cPhone = extractCustomerPhone(c) || c.phone || '';
        const validPhone = cPhone && cPhone !== '0000000000';
        const bal = (typeof getCustomerLiveBalance === 'function') ? getCustomerLiveBalance(cName, validPhone ? cPhone : '') : Number(c.Debt || c.debt || 0);
        const custReceipts = (state.receipts || []).filter(r => {
          const rn = extractCustomerName(r);
          const rp = extractCustomerPhone(r);
          return (rn && rn.toLowerCase() === cName.toLowerCase()) || (validPhone && rp === cPhone);
        }).slice(-6).reverse();

        return {
          title: cName,
          subtitle: validPhone ? cPhone : 'بدون هاتف مسجل',
          badgeHtml: bal > 0 ? `<span class="status-badge st-failed">مدين: ${bal.toLocaleString()} ج.م</span>` : `<span class="status-badge st-done">خالص</span>`,
          fullOpenLabel: 'تعديل العميل',
          onFullOpen: () => { if (typeof openEditCustomerModal === 'function') openEditCustomerModal(c); },
          bodyHtml: `
            <div class="odoo-split-fin-grid">
              <div class="odoo-split-fin-cell"><span>الرصيد المالي</span><b class="mono" style="color:${bal > 0 ? 'var(--red)' : 'var(--green)'};">${bal.toLocaleString()} ج.م</b></div>
              <div class="odoo-split-fin-cell"><span>أجهزة الصيانة</span><b class="mono">${custReceipts.length}</b></div>
              <div class="odoo-split-fin-cell"><span>اللقب</span><b>${escapeHtml(extractCustomerTitle(c) || '-')}</b></div>
            </div>
            <div class="odoo-split-section">
              <div class="odoo-split-sec-title">آخر أجهزة الصيانة للعميل</div>
              ${custReceipts.length === 0 ? '<div style="font-size:12px;color:var(--ink-secondary);">لا توجد أجهزة مسجلة لهذا العميل.</div>' : custReceipts.map(r => `
                <div class="odoo-bm-item" data-split-open-rcpt="${escapeHtml(r.id || r.receiptNumber)}" style="margin-bottom:6px;">
                  <div>
                    <div style="font-size:12px;font-weight:800;">#${escapeHtml(r.receiptNumber)} — ${escapeHtml((r.device && r.device.brand) || '')} ${escapeHtml((r.device && r.device.model) || '')}</div>
                    <div style="font-size:11px;color:var(--ink-secondary);">${cleanDate(r.date)}</div>
                  </div>
                  <span class="status-badge ${(STATUSES.find(s => s.v === r.status) || STATUSES[0]).cls}" style="font-size:10px;">${escapeHtml(r.status)}</span>
                </div>
              `).join('')}
            </div>
          `,
          footerHtml: `
            <div style="display:flex;gap:6px;width:100%;">
              ${validPhone ? `<a href="https://wa.me/${escapeHtml(normalizePhoneForWa(cPhone))}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-xs">${WA_ICON} واتساب</a>` : ''}
              <button type="button" class="btn btn-ghost btn-xs" id="splitCustArchBtn">${getSvgIcon('archive', 12)} عرض كل أجهزته</button>
              <button type="button" class="btn btn-primary btn-xs" id="splitCustEditBtn" style="margin-right:auto;">تعديل البيانات</button>
            </div>
          `,
          onBind: (panelEl, _rec, _r, closeDrawer) => {
            panelEl.querySelectorAll('[data-split-open-rcpt]').forEach(row => {
              row.onclick = () => {
                const target = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(row.dataset.splitOpenRcpt) : null;
                if (target && typeof openReceiptDetail === 'function') { closeDrawer(); openReceiptDetail(target); }
              };
            });
            const archBtn = panelEl.querySelector('#splitCustArchBtn');
            if (archBtn) archBtn.onclick = () => { closeDrawer(); if (typeof viewCustomerReceiptsInArchive === 'function') viewCustomerReceiptsInArchive(cName); };
            const editBtn = panelEl.querySelector('#splitCustEditBtn');
            if (editBtn) editBtn.onclick = () => { closeDrawer(); if (typeof openEditCustomerModal === 'function') openEditCustomerModal(c); };
          }
        };
      }
    });
  }

  function openInventorySplitPreview(itemId, listOverride) {
    const list = Array.isArray(listOverride) && listOverride.length ? listOverride : (state.inventory || []);
    const idx = Math.max(0, list.findIndex(x => String(x.ID) === String(itemId)));
    if (!list.length) return;
    openOdooSplitDrawer({
      list: list,
      index: idx,
      ariaLabel: 'معاينة الصنف بالمخزن',
      renderRecord: (it) => {
        const qty = Number(it.Quantity || 0);
        const minS = Number(it.MinStock || 2);
        const buy = Number(it.PurchasePrice || 0);
        const sell = Number(it.SellPrice || 0);
        const reserved = (typeof _invGetReservedQtyForItem === 'function') ? _invGetReservedQtyForItem(it.ID) : 0;
        const margin = sell > 0 ? Math.round(((sell - buy) / sell) * 100) : 0;
        return {
          title: it.Name || 'صنف',
          subtitle: `${it.Category || 'عام'} • ${it.Warehouse || 'المخزن الرئيسي'}`,
          badgeHtml: `<span class="status-badge ${qty <= 0 ? 'st-failed' : (qty <= minS ? 'st-repair' : 'st-done')}">${qty <= 0 ? 'نفد الرصيد' : (qty <= minS ? 'منخفض' : 'متوفر')}</span>`,
          fullOpenLabel: 'تعديل الصنف',
          onFullOpen: () => { if (typeof openInventoryItemModal === 'function') openInventoryItemModal(it, false); },
          bodyHtml: `
            <div class="odoo-split-fin-grid">
              <div class="odoo-split-fin-cell"><span>الكمية الفعلية</span><b class="mono">${qty} ${escapeHtml(it.Unit || 'قطعة')}</b></div>
              <div class="odoo-split-fin-cell"><span>محجوز حالياً</span><b class="mono" style="color:var(--amber-text);">${reserved}</b></div>
              <div class="odoo-split-fin-cell"><span>هامش الربح</span><b class="mono" style="color:var(--green);">${margin}%</b></div>
            </div>
            <div class="odoo-split-section">
              <div class="odoo-split-sec-title">التسعير والتخزين</div>
              <div class="odoo-split-kv"><span>سعر الشراء:</span><b class="mono">${buy.toLocaleString()} ج.م</b></div>
              <div class="odoo-split-kv"><span>سعر البيع (قطاعي):</span><b class="mono" style="color:var(--green);">${sell.toLocaleString()} ج.م</b></div>
              <div class="odoo-split-kv"><span>سعر الجملة:</span><b class="mono">${Number(it.WholesalePrice || 0).toLocaleString()} ج.م</b></div>
              <div class="odoo-split-kv"><span>الباركود / SKU:</span><b class="mono">${escapeHtml(it.Barcode || it.SKU || '-')}</b></div>
              <div class="odoo-split-kv"><span>مكان الرف:</span><b>${escapeHtml(it.ShelfLocation || '-')}</b></div>
              <div class="odoo-split-kv"><span>التوافق:</span><b>${escapeHtml(it.CompatibleModels || '-')}</b></div>
            </div>
          `,
          footerHtml: `
            <div style="display:flex;gap:6px;width:100%;">
              ${it.Barcode ? `<button type="button" class="btn btn-amber btn-xs" id="splitInvBarcodeBtn">${getSvgIcon('tag', 12)} طباعة باركود</button>` : ''}
              <button type="button" class="btn btn-primary btn-xs" id="splitInvEditBtn" style="margin-right:auto;">تعديل الصنف</button>
            </div>
          `,
          onBind: (panelEl, rec, _r, closeDrawer) => {
            const bBtn = panelEl.querySelector('#splitInvBarcodeBtn');
            if (bBtn) bBtn.onclick = () => { if (typeof printInventoryStickerDirect === 'function') printInventoryStickerDirect(rec.ID); };
            const eBtn = panelEl.querySelector('#splitInvEditBtn');
            if (eBtn) eBtn.onclick = () => { closeDrawer(); if (typeof openInventoryItemModal === 'function') openInventoryItemModal(rec, false); };
          }
        };
      }
    });
  }

  window.showUndoToast = showUndoToast;
  window.getOdooVisibleColumns = getOdooVisibleColumns;
  window.setOdooVisibleColumns = setOdooVisibleColumns;
  window.applyTableColumnVisibility = applyTableColumnVisibility;
  window.renderOdooListControlPanel = renderOdooListControlPanel;
  window.bindOdooListControlPanel = bindOdooListControlPanel;
  window.openOdooSplitDrawer = openOdooSplitDrawer;
  window.closeOdooSplitDrawer = closeOdooSplitDrawer;
  window.openReceiptSplitPreview = openReceiptSplitPreview;
  window.openInvoiceSplitPreview = openInvoiceSplitPreview;
  window.openCustomerSplitPreview = openCustomerSplitPreview;
  window.openInventorySplitPreview = openInventorySplitPreview;
})();
