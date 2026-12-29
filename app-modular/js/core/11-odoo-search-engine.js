/* ============================================================
   microERP — Odoo 20 Comprehensive Global Search Engine (UMD)
   File: app-modular/js/core/11-odoo-search-engine.js
   Features:
   - Arabic-aware normalization (tashkeel, hamza, teh marbuta, Arabic/Persian digits)
   - Fuzzy + multi-token + subsequence + typo-tolerant scoring
   - XSS-safe match highlighting
   - Odoo 20 search prefixes: / or > (commands), # (docs/codes), @ (people),
     $ (finance/accounts), % or * (inventory/serials/projects)
   - Smart Arabic/English intent detection (overdue, low stock, unpaid, debtors)
   - Strictly RBAC-filtered across all 14+ ERP domains
   - Per-user frequency & recency ranking
   ============================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.OdooSearchEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const SEARCH_PREFIXES = {
    '?': { scope: 'ai', label: 'اسأل الذكاء الاصطناعي', hint: 'أسئلة باللغة الطبيعية على بيانات النظام' },
    '/': { scope: 'commands', label: 'أوامر وشاشات', hint: 'تنقل سريع وإجراءات النظام' },
    '>': { scope: 'commands', label: 'أوامر وشاشات', hint: 'تنقل سريع وإجراءات النظام' },
    '#': { scope: 'documents', label: 'مستندات وأكواد', hint: 'إيصالات، فواتير، مبيعات، عروض، سيريالات' },
    '@': { scope: 'people', label: 'عملاء وموردون وموظفون', hint: 'بحث في الأشخاص وجهات الاتصال' },
    '$': { scope: 'finance', label: 'المالية والحسابات', hint: 'شجرة الحسابات، قيود، مصروفات، خزينة' },
    '%': { scope: 'inventory', label: 'المخزن والمشاريع', hint: 'الأصناف، الباركود، السيريالات، الكاميرات' },
    '*': { scope: 'inventory', label: 'المخزن والمشاريع', hint: 'الأصناف، الباركود، السيريالات، الكاميرات' }
  };

  const SCOPE_META = [
    { id: 'all', label: 'الكل', icon: 'search' },
    { id: 'receipts', label: 'الإيصالات', icon: 'maintenance' },
    { id: 'people', label: 'الأشخاص', icon: 'users' },
    { id: 'documents', label: 'المستندات', icon: 'invoices' },
    { id: 'inventory', label: 'المخزن', icon: 'package' },
    { id: 'finance', label: 'المالية', icon: 'finance' },
    { id: 'commands', label: 'الأوامر', icon: 'sliders' }
  ];

  function escapeHtmlSafe(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function normalizeQuery(str) {
    if (str == null) return '';
    return String(str)
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip tashkeel & tatweel
      .replace(/[أإآء]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[\u0660-\u0669]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x0660 + 48); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x06F0 + 48); })
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizePhoneDigits(str) {
    return normalizeQuery(str).replace(/\D/g, '');
  }

  function parseSearchInput(rawInput, forcedScope) {
    const raw = String(rawInput || '');
    const trimmed = raw.trim();
    let prefix = '';
    let scope = forcedScope && forcedScope !== 'all' ? forcedScope : 'all';
    let body = trimmed;

    if (trimmed.length > 0 && Object.prototype.hasOwnProperty.call(SEARCH_PREFIXES, trimmed[0])) {
      prefix = trimmed[0];
      if (!forcedScope || forcedScope === 'all') {
        scope = SEARCH_PREFIXES[prefix].scope;
      }
      body = trimmed.slice(1).trim();
    }

    const normalized = normalizeQuery(body);
    const tokens = normalized ? normalized.split(' ').filter(Boolean) : [];
    const digits = normalized.replace(/\D/g, '');

    return {
      raw: raw,
      prefix: prefix,
      prefixMeta: prefix ? SEARCH_PREFIXES[prefix] : null,
      scope: scope,
      query: body,
      normalized: normalized,
      tokens: tokens,
      digits: digits
    };
  }

  /**
   * Bounded Levenshtein distance (maxDist = 1 or 2) for typo tolerance.
   */
  function levenshteinBounded(a, b, maxDist) {
    const al = a.length;
    const bl = b.length;
    if (Math.abs(al - bl) > maxDist) return maxDist + 1;
    if (a === b) return 0;
    const prev = new Array(bl + 1);
    const curr = new Array(bl + 1);
    for (let j = 0; j <= bl; j++) prev[j] = j;
    for (let i = 1; i <= al; i++) {
      curr[0] = i;
      let rowMin = curr[0];
      for (let j = 1; j <= bl; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        curr[j] = val;
        if (val < rowMin) rowMin = val;
      }
      if (rowMin > maxDist) return maxDist + 1;
      for (let j = 0; j <= bl; j++) prev[j] = curr[j];
    }
    return prev[bl];
  }

  function isSubsequence(needle, haystack) {
    if (!needle || needle.length < 2 || needle.length > haystack.length) return false;
    let ni = 0;
    for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
      if (haystack[hi] === needle[ni]) ni++;
    }
    return ni === needle.length;
  }

  /**
   * Scores a candidate record against parsed search input.
   * Returns 0 if no match; higher score = stronger relevance.
   */
  function scoreCandidate(parsed, primaryText, secondaryText, extraText) {
    if (!parsed || !parsed.normalized) return 1;
    const q = parsed.normalized;
    const tokens = parsed.tokens;
    const pNorm = normalizeQuery(primaryText);
    const sNorm = normalizeQuery(secondaryText);
    const eNorm = normalizeQuery(extraText);
    const full = (pNorm + ' ' + sNorm + ' ' + eNorm).trim();
    if (!full) return 0;

    let score = 0;

    // 1. Direct primary text matches
    if (pNorm === q) score = Math.max(score, 1000);
    else if (pNorm.startsWith(q)) score = Math.max(score, 820);
    else if (pNorm.includes(' ' + q)) score = Math.max(score, 700);
    else if (pNorm.includes(q)) score = Math.max(score, 620);

    // 2. Direct secondary/extra text matches
    if (score === 0) {
      if (sNorm === q) score = 560;
      else if (sNorm.startsWith(q)) score = 500;
      else if (sNorm.includes(q)) score = 440;
      else if (eNorm.includes(q)) score = 380;
    }

    // 3. Phone / numeric digit matching (e.g. searching "101234" matches "010-1234-5678")
    if (parsed.digits.length >= 3) {
      const fullDigits = full.replace(/\D/g, '');
      if (fullDigits && fullDigits.includes(parsed.digits)) {
        const digitScore = fullDigits.endsWith(parsed.digits) ? 760 : 580;
        score = Math.max(score, digitScore);
      }
    }

    // 4. Multi-token ALL match across full haystack
    if (tokens.length > 1) {
      const allMatched = tokens.every(function (t) { return full.includes(t); });
      if (allMatched) {
        const allInPrimary = tokens.every(function (t) { return pNorm.includes(t); });
        score = Math.max(score, allInPrimary ? 660 : 480);
      }
    }

    // 5. Subsequence match on primary title (e.g. "مح عل" -> "محمد علي")
    if (score === 0 && q.length >= 2 && q.length <= 16) {
      const compactQ = q.replace(/\s+/g, '');
      const compactP = pNorm.replace(/\s+/g, '');
      if (compactQ.length >= 2 && isSubsequence(compactQ, compactP)) {
        score = 260;
      }
    }

    // 6. Typo-tolerant fuzzy match on words >= 4 chars (distance <= 1)
    if (score === 0 && tokens.length >= 1 && tokens.length <= 3) {
      const words = full.split(/\s+/).filter(function (w) { return w.length >= 3; });
      let allFuzzyOk = true;
      for (let ti = 0; ti < tokens.length; ti++) {
        const tok = tokens[ti];
        if (full.includes(tok)) continue;
        if (tok.length < 4) { allFuzzyOk = false; break; }
        const maxD = tok.length >= 7 ? 2 : 1;
        let foundWord = false;
        for (let wi = 0; wi < words.length; wi++) {
          const w = words[wi];
          const cmpTarget = w.length > tok.length + maxD ? w.slice(0, tok.length + maxD) : w;
          if (levenshteinBounded(tok, cmpTarget, maxD) <= maxD) {
            foundWord = true;
            break;
          }
        }
        if (!foundWord) { allFuzzyOk = false; break; }
      }
      if (allFuzzyOk) score = 200;
    }

    return score;
  }

  /**
   * Highlights matching query tokens in raw text with XSS-safe escaping.
   */
  function highlightMatchHtml(rawText, query) {
    const raw = rawText == null ? '' : String(rawText);
    const parsed = parseSearchInput(query);
    if (!parsed.tokens.length) return escapeHtmlSafe(raw);

    try {
      const pattern = parsed.tokens
        .filter(function (tok) { return tok.length >= 1; })
        .map(function (tok) {
          let p = '';
          for (let i = 0; i < tok.length; i++) {
            const ch = tok[i];
            if (ch === 'ا') p += '[اأإآء]';
            else if (ch === 'ه') p += '[هة]';
            else if (ch === 'ي') p += '[ييىئ]';
            else if (ch === 'و') p += '[وؤ]';
            else if (ch >= '0' && ch <= '9') {
              const ar = String.fromCharCode(0x0660 + Number(ch));
              const fa = String.fromCharCode(0x06F0 + Number(ch));
              p += '[' + ch + ar + fa + ']';
            } else {
              p += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            }
          }
          return p;
        })
        .join('|');
      if (!pattern) return escapeHtmlSafe(raw);

      const regex = new RegExp(pattern, 'gi');
      let out = '';
      let lastIdx = 0;
      let m;
      while ((m = regex.exec(raw)) !== null) {
        if (m[0].length === 0) {
          regex.lastIndex++;
          continue;
        }
        out += escapeHtmlSafe(raw.slice(lastIdx, m.index));
        out += '<mark class="odoo-hl">' + escapeHtmlSafe(m[0]) + '</mark>';
        lastIdx = m.index + m[0].length;
      }
      out += escapeHtmlSafe(raw.slice(lastIdx));
      return out;
    } catch (e) {
      return escapeHtmlSafe(raw);
    }
  }

  function safeDateStr(val) {
    if (!val) return '';
    return String(val).slice(0, 10);
  }

  function numVal(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  /**
   * Builds the catalog of built-in quick actions, smart filters, and ERP navigation screens.
   */
  function buildCommandCatalog(ctx) {
    const canAccess = ctx.canAccess;
    const isDark = ctx.state && ctx.state.theme === 'dark';
    const isFocus = !!(ctx.state && ctx.state._odooFocusMode);

    const actions = [
      {
        id: 'act:new_receipt',
        group: 'actions',
        scope: 'commands',
        section: 'maintenance',
        icon: 'plus',
        title: 'استلام جهاز صيانة جديد',
        subtitle: 'إنشاء إيصال استلام وفحص جديد (Alt+N)',
        keywords: 'استلام جهاز صيانة ايصال جديد new receipt intake repair',
        badge: 'إنشاء',
        badgeTone: 'primary',
        action: { type: 'new_receipt' }
      },
      {
        id: 'act:pos_sell',
        group: 'actions',
        scope: 'commands',
        section: 'pos',
        icon: 'pos',
        title: 'فتح شاشة الكاشير السريعة (POS)',
        subtitle: 'بيع بالباركود وإصدار إيصال فوري',
        keywords: 'كاشير نقطة بيع مبيعات باركود pos cashier sell',
        badge: 'POS',
        badgeTone: 'green',
        action: { type: 'goto_section', sec: 'pos', tab: 'sell' }
      },
      {
        id: 'act:new_invoice',
        group: 'actions',
        scope: 'commands',
        section: 'invoices',
        icon: 'invoices',
        title: 'إصدار فاتورة رسمية أو عرض أسعار',
        subtitle: 'إنشاء فاتورة ضريبية أو بيان سعر لعميل',
        keywords: 'فاتورة ضريبية بيان عرض سعر جديد invoice quote',
        badge: 'إنشاء',
        badgeTone: 'primary',
        action: { type: 'new_invoice' }
      },
      {
        id: 'act:new_item',
        group: 'actions',
        scope: 'commands',
        section: 'inventory',
        icon: 'package',
        title: 'إضافة صنف أو قطعة غيار بالمخزن',
        subtitle: 'تسجيل منتج جديد وتوليد باركود',
        keywords: 'اضافة صنف منتج مخزن قطعة غيار باركود item product stock',
        badge: 'مخزن',
        badgeTone: 'blue',
        action: { type: 'new_item' }
      },
      {
        id: 'act:new_customer',
        group: 'actions',
        scope: 'commands',
        section: 'maintenance',
        icon: 'users',
        title: 'إضافة عميل جديد للدليل',
        subtitle: 'تسجيل بيانات عميل ورقم هاتفه في CRM',
        keywords: 'اضافة عميل جديد زبون هاتف customer client crm',
        badge: 'CRM',
        badgeTone: 'blue',
        action: { type: 'new_customer' }
      },
      {
        id: 'act:daily_in',
        group: 'actions',
        scope: 'commands',
        section: 'daily',
        icon: 'trendUp',
        title: 'تسجيل سند قبض / وارد خزينة',
        subtitle: 'إيداع نقدية مباشرة في الخزينة واليومية',
        keywords: 'سند قبض وارد ايداع خزينة نقدية يومية cash in deposit',
        badge: 'خزينة',
        badgeTone: 'green',
        action: { type: 'daily_entry', mode: 'in' }
      },
      {
        id: 'act:daily_out',
        group: 'actions',
        scope: 'commands',
        section: 'daily',
        icon: 'trendDown',
        title: 'تسجيل مصروف أو سند صرف نقدي',
        subtitle: 'تسجيل نثريات أو مصروفات تشغيلية باليومية',
        keywords: 'سند صرف مصروف مصروفات نثريات يومية expense cash out',
        badge: 'مصروف',
        badgeTone: 'amber',
        action: { type: 'daily_entry', mode: 'expense' }
      },
      {
        id: 'act:barcode_studio',
        group: 'actions',
        scope: 'commands',
        section: 'barcode',
        icon: 'barcode',
        title: 'استوديو طباعة الباركود والملصقات',
        subtitle: 'طباعة ملصقات حرارية أو صفحات A4 للأصناف والأجهزة',
        keywords: 'باركود ملصق استيكر طباعة barcode label sticker',
        badge: 'طباعة',
        badgeTone: 'blue',
        action: { type: 'goto_section', sec: 'barcode' }
      },
      // Odoo 20 System UI Commands (accessible to every authenticated user)
      {
        id: 'sys:app_drawer',
        group: 'actions',
        scope: 'commands',
        section: null,
        icon: 'dashboard',
        title: 'فتح قائمة التطبيقات الشاملة (App Drawer)',
        subtitle: 'عرض كافة التطبيقات المثبتة والمفضلة (Alt+A)',
        keywords: 'تطبيقات قائمة رئيسية app drawer switcher home menu alt+a',
        badge: 'Alt+A',
        badgeTone: 'neutral',
        action: { type: 'open_app_drawer' }
      },
      {
        id: 'sys:toggle_focus',
        group: 'actions',
        scope: 'commands',
        section: null,
        icon: 'layers',
        title: isFocus ? 'إيقاف وضع التركيز (إظهار القوائم)' : 'تفعيل وضع التركيز الكامل (Focus Mode)',
        subtitle: 'إخفاء القوائم الجانبية لتوسيع مساحة الجداول والكانبان (Shift+F)',
        keywords: 'تركيز ملء الشاشة اخفاء القائمة focus mode fullscreen shift+f',
        badge: 'Shift+F',
        badgeTone: 'neutral',
        action: { type: 'toggle_focus' }
      },
      {
        id: 'sys:toggle_theme',
        group: 'actions',
        scope: 'commands',
        section: null,
        icon: isDark ? 'sun' : 'moon',
        title: isDark ? 'التبديل إلى المظهر الفاتح (Light Mode)' : 'التبديل إلى المظهر الليلي (Dark Mode)',
        subtitle: 'تغيير فوري لإضاءة واجهة أودو 20',
        keywords: 'مظهر ثيم ليلي فاتح داكن theme dark light mode',
        badge: 'مظهر',
        badgeTone: 'neutral',
        action: { type: 'toggle_theme' }
      },
      {
        id: 'sys:bookmark_current',
        group: 'actions',
        scope: 'commands',
        section: null,
        icon: 'star',
        title: 'حفظ الشاشة الحالية في المفضلة (Bookmark)',
        subtitle: 'الوصول السريع للشاشة والفلاتر النشطة عبر Alt+B',
        keywords: 'مفضلة اشارة مرجعية حفظ شاشة bookmark pin favorite alt+b',
        badge: 'Alt+B',
        badgeTone: 'amber',
        action: { type: 'bookmark_current' }
      },
      {
        id: 'sys:open_bookmarks',
        group: 'actions',
        scope: 'commands',
        section: null,
        icon: 'folder',
        title: 'فتح لوحة المفضلة والاختصارات المحفوظة',
        subtitle: 'استعراض جميع الشاشات والفلاتر المثبتة (Alt+B)',
        keywords: 'لوحة المفضلة المحفوظات bookmarks saved views alt+b',
        badge: 'Alt+B',
        badgeTone: 'neutral',
        action: { type: 'open_bookmarks' }
      },
      {
        id: 'sys:sync_now',
        group: 'actions',
        scope: 'commands',
        section: null,
        icon: 'refresh',
        title: 'مزامنة البيانات السحابية الآن',
        subtitle: 'رفع الطابور المحلي وتحديث السجلات من السحابة',
        keywords: 'مزامنة سحابة تحديث sync cloud refresh',
        badge: 'مزامنة',
        badgeTone: 'green',
        action: { type: 'sync_cloud' }
      },
      {
        id: 'sys:open_calendar',
        group: 'actions',
        scope: 'commands',
        section: null,
        icon: 'calendar',
        title: 'فتح تقويم الجدولة ومواعيد التسليم (Calendar)',
        subtitle: 'جدولة أجهزة الصيانة وزيارات الفنيين بالسحب والإفلات (Alt+C)',
        keywords: 'تقويم جدول مواعيد تسليم زيارات فنيين calendar schedule gantt alt+c',
        badge: 'Alt+C',
        badgeTone: 'primary',
        action: { type: 'open_calendar' }
      },
      {
        id: 'sys:shortcuts',
        group: 'actions',
        scope: 'commands',
        section: null,
        icon: 'help',
        title: 'عرض دليل اختصارات لوحة المفاتيح',
        subtitle: 'جميع اختصارات أودو 20 السريعة للعمل بدون فأرة (?)',
        keywords: 'اختصارات لوحة المفاتيح مساعدة shortcuts keyboard help',
        badge: '?',
        badgeTone: 'neutral',
        action: { type: 'open_shortcuts' }
      }
    ];

    // Smart Intent Filter Commands (Odoo 20 intelligent natural queries)
    const smartFilters = [
      {
        id: 'smart:delayed48h',
        group: 'smart',
        scope: 'receipts',
        section: 'maintenance',
        icon: 'clock',
        title: 'عرض الأجهزة المتأخرة بالورشة (+48 ساعة)',
        subtitle: 'تصفية فورية لأرشيف الصيانة على الأجهزة المتأخرة',
        keywords: 'متأخر متأخرة متاخر متاخره تأخير ورشة 48 ساعة delayed overdue late repair',
        badge: 'فلتر ذكي',
        badgeTone: 'amber',
        action: { type: 'archive_filter', group: 'delayed48h' }
      },
      {
        id: 'smart:ready_delivery',
        group: 'smart',
        scope: 'receipts',
        section: 'maintenance',
        icon: 'checkCircle',
        title: 'عرض الأجهزة المكتملة الجاهزة للتسليم',
        subtitle: 'تصفية فورية للأجهزة بحالة مكتمل',
        keywords: 'جاهز جاهزة مكتمل تسليم ready done completed pickup',
        badge: 'فلتر ذكي',
        badgeTone: 'green',
        action: { type: 'archive_filter', group: 'done' }
      },
      {
        id: 'smart:overdue7d',
        group: 'smart',
        scope: 'receipts',
        section: 'maintenance',
        icon: 'alert',
        title: 'عرض الأجهزة المتروكة (+7 أيام دون استلام)',
        subtitle: 'الأجهزة المكتملة المتوقفة على الرف لأكثر من أسبوع',
        keywords: 'متروك متروكة 7 ايام أسبوع لم يستلم overdue shelf',
        badge: 'فلتر ذكي',
        badgeTone: 'red',
        action: { type: 'archive_filter', group: 'overdue' }
      },
      {
        id: 'smart:kanban_board',
        group: 'smart',
        scope: 'receipts',
        section: 'maintenance',
        icon: 'layers',
        title: 'فتح لوحة كانبان الصيانة (سحب وإفلات)',
        subtitle: 'عرض خط سير الأجهزة بمراحلها التفاعلية',
        keywords: 'كانبان لوحة مراحل سحب افلات kanban board pipeline',
        badge: 'كانبان',
        badgeTone: 'primary',
        action: { type: 'archive_view', mode: 'kanban' }
      },
      {
        id: 'smart:unpaid_invoices',
        group: 'smart',
        scope: 'documents',
        section: 'invoices',
        icon: 'invoices',
        title: 'عرض الفواتير الآجلة غير المسددة',
        subtitle: 'تصفية الفواتير التي عليها رصيد متبقي مستحق',
        keywords: 'غير مدفوع غير مسدد آجل اجل مستحق مديونية ديون unpaid credit due invoices',
        badge: 'فلتر ذكي',
        badgeTone: 'red',
        action: { type: 'invoices_filter', status: 'unpaid' }
      },
      {
        id: 'smart:low_stock',
        group: 'smart',
        scope: 'inventory',
        section: 'inventory',
        icon: 'alertTriangle',
        title: 'مراجعة نواقص المخزون والأصناف المنتهية',
        subtitle: 'الانتقال للمخزن لمتابعة الأصناف منخفضة الرصيد',
        keywords: 'نقص نواقص منتهي مخزون قليل نفد low stock out of stock reorder',
        badge: 'تنبيه مخزن',
        badgeTone: 'amber',
        action: { type: 'goto_section', sec: 'inventory', tab: 'all' }
      }
    ];

    // All ERP Screens & Sub-tabs
    const screens = [
      { id: 'scr:hub', section: null, icon: 'dashboard', title: 'المركز الرئيسي ولوحة القيادة', subtitle: 'نظرة تنفيذية شاملة على كل الأقسام', keywords: 'رئيسية لوحة قيادة hub home dashboard', action: { type: 'goto_section', sec: null } },
      { id: 'scr:maint_dash', section: 'maintenance', icon: 'maintenance', title: 'الصيانة — لوحة التحكم', subtitle: 'مؤشرات الورشة والأجهزة النشطة', keywords: 'صيانة لوحة تحكم maintenance dashboard', action: { type: 'goto_section', sec: 'maintenance', tab: 'dashboard' } },
      { id: 'scr:maint_arch', section: 'maintenance', icon: 'archive', title: 'الصيانة — أرشيف الإيصالات والكانبان', subtitle: 'جدول وبطاقات ولوحة كانبان أجهزة الصيانة', keywords: 'أرشيف ارشيف إيصالات صيانة كانبان archive receipts', action: { type: 'goto_section', sec: 'maintenance', tab: 'archive' } },
      { id: 'scr:maint_cust', section: 'maintenance', icon: 'users', title: 'دليل وسجل العملاء (CRM)', subtitle: 'بيانات العملاء والأرصدة والهواتف وسجل أجهزتهم', keywords: 'عملاء دليل زبائن crm customers directory', action: { type: 'goto_section', sec: 'maintenance', tab: 'customers' } },
      { id: 'scr:maint_analytics', section: 'maintenance', icon: 'chart', title: 'الصيانة — التقارير وإنتاجية الفنيين', subtitle: 'تحليل الأعطال ونسب الإنجاز وعوائد الفنيين', keywords: 'تقارير احصائيات فنيين analytics reports', action: { type: 'goto_section', sec: 'maintenance', tab: 'analytics' } },
      { id: 'scr:pos_sell', section: 'pos', icon: 'pos', title: 'نقطة البيع (POS) — الكاشير', subtitle: 'شاشة البيع السريع والباركود والفواتير المعلقة', keywords: 'نقطة بيع كاشير pos sell', action: { type: 'goto_section', sec: 'pos', tab: 'sell' } },
      { id: 'scr:pos_log', section: 'pos', icon: 'fileText', title: 'نقطة البيع — سجل المبيعات والمرتجعات', subtitle: 'مراجعة فواتير البيع اليومية والمرتجعات', keywords: 'سجل مبيعات مرتجعات pos sales log returns', action: { type: 'goto_section', sec: 'pos', tab: 'sales' } },
      { id: 'scr:invoices', section: 'invoices', icon: 'invoices', title: 'الفواتير الضريبية وعروض الأسعار', subtitle: 'إصدار ومتابعة تحصيل الفواتير الرسمية', keywords: 'فواتير عروض اسعار invoices quotes', action: { type: 'goto_section', sec: 'invoices' } },
      { id: 'scr:cameras', section: 'cameras', icon: 'cameras', title: 'كاميرات المراقبة والمشاريع الأمنية', subtitle: 'المواقع، المشاريع، خريطة القنوات، الزيارات، والعقود', keywords: 'كاميرات مراقبة مشاريع عقود زيارات cctv cameras projects', action: { type: 'goto_section', sec: 'cameras' } },
      { id: 'scr:inventory', section: 'inventory', icon: 'inventory', title: 'المخزن العام والمخازن المتعددة', subtitle: 'إدارة الأصناف والكميات والفروع والتحويلات', keywords: 'مخزن اصناف فروع تحويلات inventory warehouse stock', action: { type: 'goto_section', sec: 'inventory', tab: 'all' } },
      { id: 'scr:inv_serials', section: 'inventory', icon: 'barcode', title: 'الأرقام التسلسلية والضمان (Serials)', subtitle: 'تتبع السيريال والـ IMEI وحالة الضمان', keywords: 'سيريال تسلسلي ضمان serials imei warranty', action: { type: 'goto_section', sec: 'inventory', tab: 'serials' } },
      { id: 'scr:cashdrawer', section: 'cashdrawer', icon: 'cashdrawer', title: 'حركة الخزينة والدرج والورديات', subtitle: 'فتح وتقفيل الورديات وجرد النقدية بالدرج', keywords: 'خزينة درج وردية شيفت كاشير cashdrawer shift', action: { type: 'goto_section', sec: 'cashdrawer' } },
      { id: 'scr:daily', section: 'daily', icon: 'daily', title: 'دفتر اليومية العامة', subtitle: 'حركة المقبوضات والمنصرفات والنثريات حسب وسيلة الدفع', keywords: 'يومية عامة مصروفات مقبوضات نثريات daily journal', action: { type: 'goto_section', sec: 'daily' } },
      { id: 'scr:fin_over', section: 'finance', icon: 'finance', title: 'المالية — النظرة العامة وبطاقات اليوميات', subtitle: 'مؤشرات دفتر الأستاذ العام وبطاقات الحسابات', keywords: 'مالية محاسبة ميزانية finance accounting overview', action: { type: 'goto_section', sec: 'finance', tab: 'overview' } },
      { id: 'scr:fin_coa', section: 'finance', icon: 'folder', title: 'شجرة الحسابات والدليل المحاسبي', subtitle: 'الأصول والخصوم والإيرادات والمصروفات', keywords: 'شجرة حسابات دليل محاسبي chart of accounts coa', action: { type: 'goto_section', sec: 'finance', tab: 'accounts' } },
      { id: 'scr:fin_je', section: 'finance', icon: 'fileText', title: 'دفتر القيود اليومية (Journal Entries)', subtitle: 'مراجعة وإضافة قيود القيد المزدوج', keywords: 'قيود يومية قيد مزدوج journal entries', action: { type: 'goto_section', sec: 'finance', tab: 'journal' } },
      { id: 'scr:fin_tb', section: 'finance', icon: 'scale', title: 'ميزان المراجعة العام', subtitle: 'توازن المدين والدائن لكافة الحسابات', keywords: 'ميزان مراجعة trial balance', action: { type: 'goto_section', sec: 'finance', tab: 'trialbalance' } },
      { id: 'scr:fin_is', section: 'finance', icon: 'trendUp', title: 'قائمة الدخل والأرباح والخسائر', subtitle: 'الإيرادات وتكلفة البضاعة وصافي الربح', keywords: 'قائمة دخل ارباح خسائر income statement profit loss', action: { type: 'goto_section', sec: 'finance', tab: 'income' } },
      { id: 'scr:fin_adv', section: 'finance', icon: 'creditCard', title: 'سلف ومشتريات الموظفين (HR)', subtitle: 'إدارة السلف وسقف الائتمان وسداد الموظفين', keywords: 'سلف موظفين عهد hr advances', action: { type: 'goto_section', sec: 'finance', tab: 'advances' } },
      { id: 'scr:fin_pay', section: 'finance', icon: 'checkCircle', title: 'مسير وصرف الرواتب الشهري', subtitle: 'اعتماد وصرف رواتب العاملين والاستقطاعات', keywords: 'رواتب مرتبات مسير payroll salary', action: { type: 'goto_section', sec: 'finance', tab: 'payroll' } },
      { id: 'scr:fin_bonus', section: 'finance', icon: 'tag', title: 'مكافآت ونسب الفنيين', subtitle: 'حساب عمولات ومكافآت فريق الصيانة', keywords: 'مكافات عمولات فنيين bonus commission', action: { type: 'goto_section', sec: 'finance', tab: 'bonus' } },
      { id: 'scr:audit', section: 'audit', icon: 'audit', title: 'الرقابة والتدقيق وتصاريح الحذف', subtitle: 'سجل العمليات الشامل وصندوق طلبات الاعتماد', keywords: 'رقابة تدقيق تصاريح حذف سجل عمليات audit logs', action: { type: 'goto_section', sec: 'audit' } },
      { id: 'scr:users', section: 'users', icon: 'users', title: 'المستخدمين والصلاحيات', subtitle: 'إدارة الحسابات والأدوار وصلاحية Superuser', keywords: 'مستخدمين صلاحيات ادوار users permissions roles', action: { type: 'goto_section', sec: 'users' } },
      { id: 'scr:settings', section: 'settings', icon: 'settings', title: 'مركز الإعدادات وتخصيص النظام', subtitle: 'المظهر، الثيمات، الطابعات، واتساب، النسخ الاحتياطي', keywords: 'اعدادات تخصيص مظهر طابعات نسخ احتياطي settings config', action: { type: 'goto_section', sec: 'settings', tab: 'appearance' } }
    ].map(function (s) {
      return Object.assign({ group: 'screens', scope: 'commands', badge: 'شاشة', badgeTone: 'neutral' }, s);
    });

    const filterAllowed = function (arr) {
      return arr.filter(function (item) {
        return !item.section || canAccess(item.section);
      });
    };

    return {
      actions: filterAllowed(actions),
      smartFilters: filterAllowed(smartFilters),
      screens: filterAllowed(screens)
    };
  }

  /**
   * Executes a comprehensive global search across all permitted ERP datasets.
   * @param {string} rawQuery
   * @param {object} appState - application state object
   * @param {object} [options] - { scope, canAccess, usageMap, limitPerGroup }
   * @returns {object} { parsed, groups, flatResults, scopeCounts, totalMatches }
   */
  function searchAll(rawQuery, appState, options) {
    const opts = options || {};
    const st = appState || {};
    const canAccess = typeof opts.canAccess === 'function' ? opts.canAccess : function () { return true; };
    const usageMap = opts.usageMap || {};
    const limitPerGroup = Number(opts.limitPerGroup) > 0 ? Number(opts.limitPerGroup) : 6;
    const parsed = parseSearchInput(rawQuery, opts.scope);
    const activeScope = parsed.scope || 'all';
    const catalog = buildCommandCatalog({ state: st, canAccess: canAccess });

    function usageBoost(id) {
      const u = usageMap[id];
      if (!u) return 0;
      return Math.min(180, (Number(u.count) || 0) * 18);
    }

    const bucketMatches = {
      smart: [],
      actions: [],
      screens: [],
      receipts: [],
      customers: [],
      invoices: [],
      sales: [],
      quotations: [],
      inventory: [],
      serials: [],
      suppliers: [],
      purchases: [],
      accounts: [],
      journal: [],
      expenses: [],
      cctv: [],
      users: []
    };

    const hasQuery = parsed.normalized.length > 0;

    // 1. Smart Intents (only when user types a query)
    if (hasQuery) {
      catalog.smartFilters.forEach(function (item) {
        const sc = scoreCandidate(parsed, item.title, item.subtitle, item.keywords);
        if (sc > 0) {
          bucketMatches.smart.push(Object.assign({}, item, { score: sc + 120 + usageBoost(item.id) }));
        }
      });
    }

    // 2. Quick Actions
    catalog.actions.forEach(function (item) {
      if (!hasQuery) {
        bucketMatches.actions.push(Object.assign({}, item, { score: 100 + usageBoost(item.id) }));
      } else {
        const sc = scoreCandidate(parsed, item.title, item.subtitle, item.keywords);
        if (sc > 0) {
          bucketMatches.actions.push(Object.assign({}, item, { score: sc + usageBoost(item.id) }));
        }
      }
    });

    // 3. Screens
    catalog.screens.forEach(function (item) {
      if (!hasQuery) {
        bucketMatches.screens.push(Object.assign({}, item, { score: 50 + usageBoost(item.id) }));
      } else {
        const sc = scoreCandidate(parsed, item.title, item.subtitle, item.keywords);
        if (sc > 0) {
          bucketMatches.screens.push(Object.assign({}, item, { score: sc + usageBoost(item.id) }));
        }
      }
    });

    // Data entity indexing (runs when query exists, or when a specific data prefix like #, @, $, % is active)
    const shouldScanData = hasQuery || Boolean(parsed.prefix && parsed.scope !== 'commands');

    if (shouldScanData) {
      // 4. Maintenance Receipts
      if (canAccess('maintenance')) {
        (st.receipts || []).forEach(function (r) {
          if (!r) return;
          const rNum = String(r.receiptNumber || r.ReceiptNumber || r.id || '');
          const cName = (r.customer && r.customer.name) || r.customerName || r.CustomerName || '';
          const cPhone = (r.customer && r.customer.phone) || r.customerPhone || r.CustomerPhone || '';
          const devs = Array.isArray(r.devices) && r.devices.length ? r.devices : (r.device ? [r.device] : []);
          const devSummary = devs.map(function (d) {
            const br = d.brand === 'أخرى' ? (d.brandOther || '') : (d.brand || '');
            return [d.category, br, d.model, d.imei, d.serial].filter(Boolean).join(' ');
          }).join(' • ');
          const faultsStr = (Array.isArray(r.faults) ? r.faults : []).join('، ');
          const extra = [cPhone, devSummary, faultsStr, r.faultNotes || '', r.technician || '', r.status || ''].join(' ');
          const sc = hasQuery ? scoreCandidate(parsed, rNum + ' ' + cName, devSummary + ' ' + cPhone, extra) : 40;
          if (sc > 0) {
            const totalDue = numVal(r.cost) + numVal(r.partsCost) + numVal(r.otherAccountAmount);
            const netPaid = Math.max(0, numVal(r.deposit) - numVal(r.refunded));
            const rem = Math.max(0, totalDue - netPaid);
            const id = 'rcpt:' + (r.id || rNum);
            bucketMatches.receipts.push({
              id: id,
              group: 'receipts',
              scope: 'receipts',
              altScopes: ['documents'],
              icon: 'maintenance',
              title: '#' + rNum + (cName ? ' — ' + cName : ''),
              subtitle: (devSummary || 'جهاز صيانة') + (cPhone ? ' • ' + cPhone : '') + (faultsStr ? ' • ' + faultsStr : ''),
              meta: rem > 0 ? ('متبقي ' + rem.toLocaleString() + ' ج.م') : 'مسدد',
              badge: r.status || 'قيد الفحص',
              badgeTone: r.status === 'مكتمل' || r.status === 'تم التسليم' ? 'green' : (r.status === 'الصيانة' ? 'amber' : 'blue'),
              score: sc + usageBoost(id),
              phone: cPhone,
              action: { type: 'open_receipt', id: String(r.id || rNum), receiptNumber: rNum },
              secondaryAction: cPhone ? { type: 'whatsapp_receipt', id: String(r.id || rNum), receiptNumber: rNum, label: 'واتساب' } : { type: 'print_receipt', id: String(r.id || rNum), receiptNumber: rNum, label: 'طباعة' }
            });
          }
        });
      }

      // 5. Customers
      if (canAccess('maintenance') || canAccess('pos') || canAccess('invoices')) {
        (st.customers || []).forEach(function (c) {
          if (!c) return;
          const name = String(c.name || c.Name || '').trim();
          const title = String(c.title || c.Title || '').trim();
          const phone = String(c.phone || c.Phone || '').trim();
          const email = String(c.email || c.Email || '').trim();
          const notes = String(c.notes || c.Notes || c.address || '').trim();
          if (!name && !phone) return;
          const sc = hasQuery ? scoreCandidate(parsed, (title ? title + ' ' : '') + name, phone, email + ' ' + notes) : 35;
          if (sc > 0) {
            const debt = numVal(c.Debt != null ? c.Debt : c.debt);
            const id = 'cust:' + (c.ID || c.id || name);
            bucketMatches.customers.push({
              id: id,
              group: 'customers',
              scope: 'people',
              icon: 'user',
              title: (title ? title + ' / ' : '') + name,
              subtitle: (phone && phone !== '0000000000' ? phone : 'بدون هاتف') + (notes ? ' • ' + notes : ''),
              meta: debt > 0 ? ('مدين ' + debt.toLocaleString() + ' ج.م') : '',
              badge: 'عميل',
              badgeTone: debt > 0 ? 'red' : 'blue',
              score: sc + usageBoost(id),
              phone: phone,
              action: { type: 'open_customer', name: name, phone: phone },
              secondaryAction: (phone && phone !== '0000000000') ? { type: 'whatsapp_phone', phone: phone, name: name, label: 'واتساب' } : null
            });
          }
        });
      }

      // 6. Invoices (supports both PascalCase & camelCase!)
      if (canAccess('invoices')) {
        (st.invoices || []).forEach(function (inv) {
          if (!inv) return;
          const invNum = String(inv.InvoiceNumber || inv.invoiceNumber || inv.Number || inv.ID || inv.id || '');
          const cName = String(inv.CustomerName || inv.customerName || '');
          const cPhone = String(inv.CustomerPhone || inv.customerPhone || '');
          const ref = String(inv.ReferenceID || inv.referenceId || '');
          const summary = String(inv.ItemsSummary || inv.itemsSummary || '');
          const sc = hasQuery ? scoreCandidate(parsed, invNum + ' ' + cName, cPhone + ' ' + ref, summary + ' ' + (inv.Status || '')) : 35;
          if (sc > 0) {
            const total = numVal(inv.Total != null ? inv.Total : (inv.netTotal != null ? inv.netTotal : inv.total));
            const paid = numVal(inv.AmountPaid != null ? inv.AmountPaid : inv.paidAmount);
            const rem = inv.Remaining != null ? numVal(inv.Remaining) : Math.max(0, total - paid);
            const isPaid = Boolean(inv.isPaid) || inv.Status === 'مدفوعة بالكامل' || (total > 0 && rem <= 0.01);
            const invId = String(inv.ID || inv.id || invNum);
            const id = 'inv:' + invId;
            bucketMatches.invoices.push({
              id: id,
              group: 'invoices',
              scope: 'documents',
              icon: 'invoices',
              title: invNum + (cName ? ' — ' + cName : ''),
              subtitle: 'الإجمالي: ' + total.toLocaleString() + ' ج.م' + (rem > 0 ? ' • متبقي: ' + rem.toLocaleString() + ' ج.م' : '') + (inv.Date || inv.date ? ' • ' + safeDateStr(inv.Date || inv.date) : ''),
              badge: isPaid ? 'مسددة' : (paid > 0 ? 'جزئي' : 'آجل'),
              badgeTone: isPaid ? 'green' : (paid > 0 ? 'amber' : 'red'),
              score: sc + usageBoost(id),
              action: { type: 'open_invoice', id: invId, invoiceNumber: invNum }
            });
          }
        });
      }

      // 7. POS Sales
      if (canAccess('pos')) {
        (st.sales || []).forEach(function (s) {
          if (!s) return;
          const sId = String(s.ID || s.id || s.InvoiceNum || '');
          const cName = String(s.CustomerName || s.customerName || 'عميل نقدي');
          const cPhone = String(s.CustomerPhone || s.customerPhone || '');
          const itemsStr = String(s.ItemsSummary || s.itemsSummary || '');
          const sc = hasQuery ? scoreCandidate(parsed, sId + ' ' + cName, itemsStr, cPhone + ' ' + (s.PaymentMethod || '') + ' ' + safeDateStr(s.Date || s.date)) : 30;
          if (sc > 0) {
            const total = numVal(s.Total != null ? s.Total : s.total);
            const id = 'sale:' + sId;
            bucketMatches.sales.push({
              id: id,
              group: 'sales',
              scope: 'documents',
              icon: 'pos',
              title: 'مبيعات POS #' + sId + ' — ' + cName,
              subtitle: (itemsStr || 'فاتورة كاشير') + ' • ' + safeDateStr(s.Date || s.date),
              meta: total.toLocaleString() + ' ج.م',
              badge: s.PaymentMethod || 'كاش',
              badgeTone: 'green',
              score: sc + usageBoost(id),
              action: { type: 'open_sale', id: sId }
            });
          }
        });
      }

      // 8. Quotations
      if (canAccess('invoices') || canAccess('cameras')) {
        (st.quotations || []).forEach(function (q) {
          if (!q) return;
          const qId = String(q.QuotationNumber || q.ID || q.id || '');
          const cName = String(q.CustomerName || q.customerName || q.ClientName || '');
          const title = String(q.Title || q.Subject || q.Notes || '');
          const sc = hasQuery ? scoreCandidate(parsed, qId + ' ' + cName, title, String(q.CustomerPhone || '')) : 28;
          if (sc > 0) {
            const total = numVal(q.Total != null ? q.Total : q.total);
            const id = 'quo:' + qId;
            bucketMatches.quotations.push({
              id: id,
              group: 'quotations',
              scope: 'documents',
              icon: 'fileText',
              title: 'عرض سعر ' + qId + (cName ? ' — ' + cName : ''),
              subtitle: (title || 'بيان أسعار') + ' • ' + total.toLocaleString() + ' ج.م',
              badge: 'عرض سعر',
              badgeTone: 'blue',
              score: sc + usageBoost(id),
              action: { type: 'goto_section', sec: 'invoices' }
            });
          }
        });
      }

      // 9. Inventory Items
      if (canAccess('inventory') || canAccess('pos') || canAccess('maintenance')) {
        (st.inventory || []).forEach(function (item) {
          if (!item) return;
          const name = String(item.Name || item.name || '');
          const bc = String(item.Barcode || item.barcode || '');
          const sku = String(item.SKU || item.sku || '');
          const cat = String(item.Category || item.category || '');
          const wh = String(item.Warehouse || item.warehouse || '');
          const sc = hasQuery ? scoreCandidate(parsed, name, bc + ' ' + sku, cat + ' ' + wh) : 32;
          if (sc > 0) {
            const qty = numVal(item.Quantity != null ? item.Quantity : item.qty);
            const minQty = numVal(item.MinStock != null ? item.MinStock : 3);
            const price = numVal(item.SellPrice != null ? item.SellPrice : item.Price);
            const itemId = String(item.ID || item.id || name);
            const id = 'invitem:' + itemId;
            bucketMatches.inventory.push({
              id: id,
              group: 'inventory',
              scope: 'inventory',
              icon: 'package',
              title: name,
              subtitle: 'الرصيد: ' + qty + ' • السعر: ' + price.toLocaleString() + ' ج.م' + (bc ? ' • باركود: ' + bc : '') + (wh ? ' • ' + wh : ''),
              badge: qty <= 0 ? 'نفد الرصيد' : (qty <= minQty ? 'منخفض (' + qty + ')' : (cat || 'صنف')),
              badgeTone: qty <= 0 ? 'red' : (qty <= minQty ? 'amber' : 'green'),
              score: sc + usageBoost(id),
              action: { type: 'open_inventory_item', id: itemId, name: name, barcode: bc }
            });
          }
        });
      }

      // 10. Serials / IMEI
      if (canAccess('inventory') || canAccess('pos')) {
        (st.serials || []).forEach(function (sr) {
          if (!sr) return;
          const sn = String(sr.SerialNumber || sr.Serial || sr.serial || '');
          const itemName = String(sr.ItemName || sr.itemName || '');
          const cust = String(sr.CustomerName || sr.SoldTo || '');
          if (!sn) return;
          const sc = hasQuery ? scoreCandidate(parsed, sn, itemName, cust + ' ' + (sr.Status || '')) : 26;
          if (sc > 0) {
            const id = 'ser:' + sn;
            bucketMatches.serials.push({
              id: id,
              group: 'serials',
              scope: 'inventory',
              altScopes: ['documents'],
              icon: 'barcode',
              title: 'سيريال: ' + sn,
              subtitle: (itemName || 'صنف مسجل') + (cust ? ' • العميل: ' + cust : ''),
              badge: sr.Status || 'In Stock',
              badgeTone: sr.Status === 'Sold' ? 'blue' : 'green',
              score: sc + usageBoost(id),
              action: { type: 'goto_section', sec: 'inventory', tab: 'serials' }
            });
          }
        });
      }

      // 11. Suppliers
      if (canAccess('inventory') || canAccess('finance')) {
        (st.suppliers || []).forEach(function (sup) {
          if (!sup) return;
          const name = String(sup.Name || sup.name || '');
          const phone = String(sup.Phone || sup.phone || '');
          const notes = String(sup.Notes || sup.notes || '');
          if (!name) return;
          const sc = hasQuery ? scoreCandidate(parsed, name, phone, notes) : 28;
          if (sc > 0) {
            const id = 'sup:' + (sup.ID || name);
            bucketMatches.suppliers.push({
              id: id,
              group: 'suppliers',
              scope: 'people',
              icon: 'truck',
              title: (sup.Title ? sup.Title + ' / ' : '') + name,
              subtitle: (phone || 'بدون هاتف') + (notes ? ' • ' + notes : ''),
              badge: 'مورد',
              badgeTone: 'amber',
              score: sc + usageBoost(id),
              action: { type: 'open_supplier', name: name }
            });
          }
        });
      }

      // 12. Chart of Accounts
      if (canAccess('finance')) {
        (st.accounts || []).forEach(function (acc) {
          if (!acc) return;
          const code = String(acc.Code || acc.code || '');
          const name = String(acc.Name || acc.name || '');
          const nature = String(acc.Nature || acc.nature || '');
          const sc = hasQuery ? scoreCandidate(parsed, code + ' ' + name, nature, String(acc.Type || '')) : 28;
          if (sc > 0) {
            const id = 'acc:' + code;
            bucketMatches.accounts.push({
              id: id,
              group: 'accounts',
              scope: 'finance',
              icon: 'folder',
              title: code + ' — ' + name,
              subtitle: 'دليل الحسابات • الطبيعة: ' + (nature || '-'),
              badge: nature || 'حساب',
              badgeTone: nature === 'مدين' ? 'blue' : 'green',
              score: sc + usageBoost(id),
              action: { type: 'open_account', code: code }
            });
          }
        });

        // 13. Journal Entries
        (st.journalEntries || []).forEach(function (je) {
          if (!je) return;
          const num = String(je.EntryNumber || je.ID || '');
          const desc = String(je.Description || je.Notes || '');
          const ref = String(je.Reference || je.RefID || '');
          const sc = hasQuery ? scoreCandidate(parsed, num + ' ' + desc, ref, safeDateStr(je.Date)) : 24;
          if (sc > 0) {
            const id = 'je:' + num;
            bucketMatches.journal.push({
              id: id,
              group: 'journal',
              scope: 'finance',
              altScopes: ['documents'],
              icon: 'fileText',
              title: 'قيد ' + num + (desc ? ' — ' + desc : ''),
              subtitle: safeDateStr(je.Date) + (ref ? ' • مرجع: ' + ref : ''),
              badge: 'قيد يومية',
              badgeTone: 'neutral',
              score: sc + usageBoost(id),
              action: { type: 'goto_section', sec: 'finance', tab: 'journal' }
            });
          }
        });
      }

      // 14. Expenses
      if (canAccess('daily') || canAccess('finance')) {
        (st.expenses || []).forEach(function (ex) {
          if (!ex) return;
          const title = String(ex.Title || ex.Description || ex.Category || '');
          const cat = String(ex.Category || '');
          const sup = String(ex.Supplier || '');
          if (!title) return;
          const sc = hasQuery ? scoreCandidate(parsed, title, cat + ' ' + sup, safeDateStr(ex.Date) + ' ' + String(ex.Notes || '')) : 22;
          if (sc > 0) {
            const amt = numVal(ex.Amount);
            const id = 'exp:' + (ex.ID || (title + safeDateStr(ex.Date)));
            bucketMatches.expenses.push({
              id: id,
              group: 'expenses',
              scope: 'finance',
              icon: 'wallet',
              title: title,
              subtitle: (cat ? cat + ' • ' : '') + safeDateStr(ex.Date) + (sup ? ' • ' + sup : ''),
              meta: amt.toLocaleString() + ' ج.م',
              badge: 'مصروف',
              badgeTone: 'red',
              score: sc + usageBoost(id),
              action: { type: 'goto_section', sec: 'daily' }
            });
          }
        });
      }

      // 15. CCTV Projects & Sites
      if (canAccess('cameras')) {
        (st.cctvProjects || []).forEach(function (p) {
          if (!p) return;
          const name = String(p.ProjectName || p.Title || p.Name || p.ID || '');
          const cust = String(p.CustomerName || p.ClientName || '');
          const sc = hasQuery ? scoreCandidate(parsed, name, cust, String(p.Status || '') + ' ' + String(p.Location || '')) : 25;
          if (sc > 0) {
            const id = 'cctv:' + (p.ID || name);
            bucketMatches.cctv.push({
              id: id,
              group: 'cctv',
              scope: 'inventory',
              icon: 'cameras',
              title: 'مشروع كاميرات: ' + name,
              subtitle: (cust || '') + (p.ContractValue ? ' • القيمة: ' + numVal(p.ContractValue).toLocaleString() + ' ج.م' : ''),
              badge: p.Status || 'مشروع',
              badgeTone: 'blue',
              score: sc + usageBoost(id),
              action: { type: 'goto_section', sec: 'cameras' }
            });
          }
        });
      }

      // 16. Users / Employees
      if (canAccess('users') || canAccess('finance')) {
        (st.users || []).forEach(function (u) {
          if (!u) return;
          const name = String(u.Name || u.name || '');
          const role = String(u.Role || u.role || '');
          if (!name) return;
          const sc = hasQuery ? scoreCandidate(parsed, name, role, String(u.Notes || '')) : 20;
          if (sc > 0) {
            const id = 'usr:' + name;
            bucketMatches.users.push({
              id: id,
              group: 'users',
              scope: 'people',
              icon: 'shield',
              title: name,
              subtitle: 'موظف / مستخدم • الدور: ' + role,
              badge: role === 'admin' ? 'مدير عام' : role,
              badgeTone: role === 'admin' ? 'primary' : 'neutral',
              score: sc + usageBoost(id),
              action: { type: 'goto_section', sec: canAccess('users') ? 'users' : 'finance', tab: canAccess('users') ? undefined : 'advances' }
            });
          }
        });
      }
    }

    // Compute live scope counts before applying scope filter
    const allBucketsList = Object.keys(bucketMatches);
    const scopeCounts = {
      all: 0,
      receipts: 0,
      people: 0,
      documents: 0,
      inventory: 0,
      finance: 0,
      commands: 0
    };

    allBucketsList.forEach(function (k) {
      bucketMatches[k].sort(function (a, b) { return b.score - a.score; });
      bucketMatches[k].forEach(function (item) {
        scopeCounts.all++;
        if (Object.prototype.hasOwnProperty.call(scopeCounts, item.scope)) {
          scopeCounts[item.scope]++;
        }
        if (Array.isArray(item.altScopes)) {
          item.altScopes.forEach(function (as) {
            if (Object.prototype.hasOwnProperty.call(scopeCounts, as)) scopeCounts[as]++;
          });
        }
      });
    });

    function matchesScope(item) {
      if (activeScope === 'all') return true;
      if (item.scope === activeScope) return true;
      if (Array.isArray(item.altScopes) && item.altScopes.includes(activeScope)) return true;
      return false;
    }

    const GROUP_CONFIG = [
      { key: 'smart', label: 'اقتراحات وفلاتر ذكية' },
      { key: 'receipts', label: 'إيصالات الصيانة والأجهزة' },
      { key: 'customers', label: 'العملاء (CRM)' },
      { key: 'invoices', label: 'الفواتير الضريبية والرسمية' },
      { key: 'inventory', label: 'المخزن والأصناف' },
      { key: 'sales', label: 'مبيعات نقطة البيع (POS)' },
      { key: 'serials', label: 'الأرقام التسلسلية والضمان' },
      { key: 'quotations', label: 'عروض الأسعار' },
      { key: 'suppliers', label: 'الموردون' },
      { key: 'accounts', label: 'شجرة الحسابات' },
      { key: 'journal', label: 'القيود اليومية' },
      { key: 'expenses', label: 'المصروفات واليومية' },
      { key: 'cctv', label: 'مشاريع كاميرات المراقبة' },
      { key: 'users', label: 'المستخدمون والموظفون' },
      { key: 'actions', label: 'إجراءات سريعة وأوامر النظام' },
      { key: 'screens', label: 'الشاشات والأقسام' }
    ];

    const groups = [];
    const flatResults = [];
    let totalMatches = 0;

    GROUP_CONFIG.forEach(function (gc) {
      const items = (bucketMatches[gc.key] || []).filter(matchesScope);
      if (!items.length) return;
      totalMatches += items.length;
      const cap = activeScope === 'all' ? limitPerGroup : Math.max(limitPerGroup * 2, 12);
      const sliced = items.slice(0, cap);
      groups.push({
        key: gc.key,
        label: gc.label,
        total: items.length,
        items: sliced
      });
      sliced.forEach(function (it) { flatResults.push(it); });
    });

    return {
      parsed: parsed,
      groups: groups,
      flatResults: flatResults,
      scopeCounts: scopeCounts,
      totalMatches: totalMatches
    };
  }

  /**
   * Odoo 20 Natural-Language "Ask AI" Local Analytics Engine (0ms, Offline-First, RBAC-Safe).
   * Parses Arabic & English executive queries over live ERP state and returns structured insights + clickable items.
   */
  function answerNaturalQuery(rawQuestion, appState, options) {
    const opts = options || {};
    const st = appState || {};
    const canAccess = typeof opts.canAccess === 'function' ? opts.canAccess : function () { return true; };
    const cleanQ = String(rawQuestion || '').replace(/^\?\s*/, '').trim();
    const norm = normalizeQuery(cleanQ);
    const numMatch = norm.match(/\b(\d+(?:\.\d+)?)\b/);
    const threshold = numMatch ? Number(numMatch[1]) : null;
    const todayIso = new Date().toISOString().slice(0, 10);

    const suggestions = [
      'ملخص اليوم المالي والتشغيلي',
      'ما الأجهزة المتأخرة بالورشة؟',
      'من العملاء الذين عليهم مديونية؟',
      'ما الفواتير الآجلة غير المسددة؟',
      'ما نواقص المخزن والأصناف المنتهية؟',
      'تقرير ضغط العمل وأداء الفنيين'
    ];

    if (!norm) {
      return {
        intent: 'prompt',
        headline: 'مساعد البحث الذكي (Odoo 20 Ask AI)',
        summary: 'اكتب سؤالك باللغة العربية أو الإنجليزية للحصول على تحليل فوري ومباشر من بيانات النظام مع روابط تفتح السجلات مباشرة.',
        kpis: [],
        items: [],
        suggestions: suggestions
      };
    }

    const hasAny = function (words) {
      return words.some(function (w) { return norm.includes(normalizeQuery(w)); });
    };

    // 1. Overdue / Delayed Maintenance Repairs
    if (hasAny(['متأخر', 'متاخر', 'متروك', 'تأخير', 'تاخير', 'تجاوز', 'overdue', 'delayed', 'late'])) {
      if (!canAccess('maintenance')) {
        return { intent: 'denied', headline: 'غير مصرح', summary: 'ليس لديك صلاحية للوصول إلى بيانات قسم الصيانة.', kpis: [], items: [], suggestions: suggestions };
      }
      const hoursLimit = threshold && hasAny(['ساعة', 'ساعه', 'hour']) ? threshold : (hasAny(['يوم', 'ايام', 'أيام', 'اسبوع', 'أسبوع', 'متروك']) ? (threshold || 7) * 24 : 48);
      const isShelfCheck = hasAny(['متروك', 'رف', 'استلام', 'اسبوع', 'أسبوع']);
      const matched = (st.receipts || []).filter(function (r) {
        if (!r) return false;
        if (isShelfCheck) {
          if (r.status !== 'مكتمل') return false;
        } else {
          if (r.status === 'مكتمل' || r.status === 'تم التسليم' || r.status === 'ملغي' || r.status === 'تعذرت الصيانة' || r.status === 'رفض العميل') return false;
        }
        const dStr = r.receivedAt || r.date || r.Date || '';
        const t = new Date(dStr).getTime();
        if (isNaN(t)) return false;
        return ((Date.now() - t) / 3600000) >= hoursLimit;
      });
      const totalRem = matched.reduce(function (s, r) {
        return s + Math.max(0, numVal(r.cost) + numVal(r.partsCost) + numVal(r.otherAccountAmount) - Math.max(0, numVal(r.deposit) - numVal(r.refunded)));
      }, 0);
      return {
        intent: 'delayed_repairs',
        headline: isShelfCheck ? 'الأجهزة المكتملة المتروكة دون استلام' : 'الأجهزة المتأخرة بالورشة',
        summary: matched.length
          ? 'تم رصد ' + matched.length + ' جهاز ' + (isShelfCheck ? 'جاهز للاستلام ولم يُسلم بعد' : 'تجاوز المدة المحددة (' + hoursLimit + ' ساعة) بالورشة') + ' بإجمالي متبقي ' + totalRem.toLocaleString() + ' ج.م.'
          : 'ممتاز! لا توجد أجهزة متأخرة مطابقة لهذا المعيار حالياً.',
        kpis: [
          { label: 'عدد الأجهزة', value: String(matched.length), tone: matched.length ? 'amber' : 'green' },
          { label: 'إجمالي المتبقي', value: totalRem.toLocaleString() + ' ج.م', tone: 'blue' }
        ],
        items: matched.slice(0, 8).map(function (r) {
          const rNum = String(r.receiptNumber || r.id || '');
          const cName = (r.customer && r.customer.name) || r.customerName || 'عميل';
          const rem = Math.max(0, numVal(r.cost) + numVal(r.partsCost) - numVal(r.deposit));
          return {
            id: 'ai_rcpt:' + (r.id || rNum),
            icon: 'clock',
            title: '#' + rNum + ' — ' + cName,
            subtitle: ((r.device && r.device.brand) || '') + ' ' + ((r.device && r.device.model) || '') + ' • الفني: ' + (r.technician || 'غير محدد'),
            meta: rem.toLocaleString() + ' ج.م',
            badge: r.status || 'متأخر',
            badgeTone: 'amber',
            action: { type: 'open_receipt', id: String(r.id || rNum), receiptNumber: rNum }
          };
        }),
        suggestions: suggestions
      };
    }

    // 2. Ready for pickup
    if (hasAny(['جاهز', 'مكتمل', 'للاستلام', 'ready', 'pickup'])) {
      if (!canAccess('maintenance')) {
        return { intent: 'denied', headline: 'غير مصرح', summary: 'ليس لديك صلاحية للوصول إلى قسم الصيانة.', kpis: [], items: [], suggestions: suggestions };
      }
      const ready = (st.receipts || []).filter(function (r) { return r && r.status === 'مكتمل'; });
      const totalRem = ready.reduce(function (s, r) {
        return s + Math.max(0, numVal(r.cost) + numVal(r.partsCost) - Math.max(0, numVal(r.deposit) - numVal(r.refunded)));
      }, 0);
      return {
        intent: 'ready_repairs',
        headline: 'الأجهزة المكتملة الجاهزة للتسليم',
        summary: 'يوجد حالياً ' + ready.length + ' جهاز مكتمل الصيانة وجاهز للتسليم، بقيمة مستحقة للتحصيل ' + totalRem.toLocaleString() + ' ج.م.',
        kpis: [
          { label: 'جاهز للتسليم', value: String(ready.length), tone: 'green' },
          { label: 'متوقع تحصيله', value: totalRem.toLocaleString() + ' ج.م', tone: 'primary' }
        ],
        items: ready.slice(0, 8).map(function (r) {
          const rNum = String(r.receiptNumber || r.id || '');
          const cName = (r.customer && r.customer.name) || 'عميل';
          const rem = Math.max(0, numVal(r.cost) + numVal(r.partsCost) - numVal(r.deposit));
          return {
            id: 'ai_ready:' + (r.id || rNum),
            icon: 'checkCircle',
            title: '#' + rNum + ' — ' + cName,
            subtitle: ((r.device && r.device.category) || 'جهاز') + ' ' + ((r.device && r.device.model) || ''),
            meta: rem > 0 ? ('متبقي ' + rem.toLocaleString() + ' ج.م') : 'مسدد',
            badge: 'مكتمل',
            badgeTone: 'green',
            action: { type: 'open_receipt', id: String(r.id || rNum), receiptNumber: rNum }
          };
        }),
        suggestions: suggestions
      };
    }

    // 3. Customer Debts / Top Debtors
    if (hasAny(['مدين', 'مديونيه', 'مديونية', 'ديون', 'عملاء عليهم', 'مستحق على', 'debt', 'debtor'])) {
      if (!canAccess('maintenance') && !canAccess('invoices') && !canAccess('finance')) {
        return { intent: 'denied', headline: 'غير مصرح', summary: 'ليس لديك صلاحية لاستعراض أرصدة العملاء.', kpis: [], items: [], suggestions: suggestions };
      }
      const minDebt = threshold != null ? threshold : 0.01;
      const debtors = (st.customers || []).map(function (c) {
        const name = String(c.name || c.Name || '').trim();
        const phone = String(c.phone || c.Phone || '').trim();
        const debt = numVal(c.Debt != null ? c.Debt : c.debt);
        return { c: c, name: name, phone: phone, debt: debt };
      }).filter(function (x) { return x.name && x.debt >= minDebt; })
        .sort(function (a, b) { return b.debt - a.debt; });

      const totalDebt = debtors.reduce(function (s, x) { return s + x.debt; }, 0);
      return {
        intent: 'customer_debts',
        headline: threshold != null ? ('العملاء الذين تتجاوز مديونيتهم ' + threshold.toLocaleString() + ' ج.م') : 'أعلى العملاء مديونية',
        summary: debtors.length
          ? 'يوجد ' + debtors.length + ' عميل لديهم أرصدة مدينة بإجمالي ' + totalDebt.toLocaleString() + ' ج.م.'
          : 'لا يوجد عملاء بمديونية مطابقة للمعيار المحدد.',
        kpis: [
          { label: 'عدد العملاء المدينين', value: String(debtors.length), tone: debtors.length ? 'red' : 'green' },
          { label: 'إجمالي المديونيات', value: totalDebt.toLocaleString() + ' ج.م', tone: 'red' }
        ],
        items: debtors.slice(0, 8).map(function (x) {
          return {
            id: 'ai_debt:' + (x.c.ID || x.name),
            icon: 'user',
            title: x.name,
            subtitle: x.phone || 'بدون هاتف',
            meta: x.debt.toLocaleString() + ' ج.م',
            badge: 'مدين',
            badgeTone: 'red',
            action: { type: 'open_customer', name: x.name, phone: x.phone }
          };
        }),
        suggestions: suggestions
      };
    }

    // 4. Unpaid / Credit Invoices
    if (hasAny(['فاتوره', 'فاتورة', 'فواتير', 'آجل', 'اجل', 'غير مدفوع', 'غير مسدد', 'unpaid', 'invoice'])) {
      if (!canAccess('invoices')) {
        return { intent: 'denied', headline: 'غير مصرح', summary: 'ليس لديك صلاحية للوصول إلى الفواتير.', kpis: [], items: [], suggestions: suggestions };
      }
      const minRem = threshold != null ? threshold : 0.01;
      const openInvs = (st.invoices || []).filter(function (inv) {
        if (!inv) return false;
        const tot = numVal(inv.Total != null ? inv.Total : inv.total);
        const paid = numVal(inv.AmountPaid != null ? inv.AmountPaid : inv.paidAmount);
        const rem = inv.Remaining != null ? numVal(inv.Remaining) : Math.max(0, tot - paid);
        return rem >= minRem;
      });
      const totalRem = openInvs.reduce(function (s, inv) {
        const tot = numVal(inv.Total != null ? inv.Total : inv.total);
        const paid = numVal(inv.AmountPaid != null ? inv.AmountPaid : inv.paidAmount);
        return s + (inv.Remaining != null ? numVal(inv.Remaining) : Math.max(0, tot - paid));
      }, 0);
      return {
        intent: 'unpaid_invoices',
        headline: 'الفواتير الآجلة والمستحقات المفتوحة',
        summary: openInvs.length
          ? 'توجد ' + openInvs.length + ' فاتورة غير مسددة بالكامل بإجمالي متبقي ' + totalRem.toLocaleString() + ' ج.م.'
          : 'جميع الفواتير المسجلة مسددة بالكامل.',
        kpis: [
          { label: 'فواتير مفتوحة', value: String(openInvs.length), tone: openInvs.length ? 'amber' : 'green' },
          { label: 'إجمالي المتبقي', value: totalRem.toLocaleString() + ' ج.م', tone: 'red' }
        ],
        items: openInvs.slice(0, 8).map(function (inv) {
          const num = String(inv.InvoiceNumber || inv.invoiceNumber || inv.ID || '');
          const tot = numVal(inv.Total != null ? inv.Total : inv.total);
          const paid = numVal(inv.AmountPaid != null ? inv.AmountPaid : inv.paidAmount);
          const rem = inv.Remaining != null ? numVal(inv.Remaining) : Math.max(0, tot - paid);
          return {
            id: 'ai_inv:' + (inv.ID || num),
            icon: 'invoices',
            title: num + ' — ' + (inv.CustomerName || inv.customerName || 'عميل'),
            subtitle: 'الإجمالي: ' + tot.toLocaleString() + ' ج.م • المدفوع: ' + paid.toLocaleString() + ' ج.م',
            meta: 'متبقي ' + rem.toLocaleString() + ' ج.م',
            badge: paid > 0 ? 'جزئي' : 'آجل',
            badgeTone: paid > 0 ? 'amber' : 'red',
            action: { type: 'open_invoice', id: String(inv.ID || inv.id || num), invoiceNumber: num }
          };
        }),
        suggestions: suggestions
      };
    }

    // 5. Low / Out of Stock Inventory
    if (hasAny(['نقص', 'نواقص', 'مخزن', 'مخزون', 'نفد', 'منتهي', 'صنف', 'اصناف', 'قطع', 'stock', 'inventory', 'low'])) {
      if (!canAccess('inventory') && !canAccess('pos')) {
        return { intent: 'denied', headline: 'غير مصرح', summary: 'ليس لديك صلاحية للوصول إلى المخزون.', kpis: [], items: [], suggestions: suggestions };
      }
      const lowItems = (st.inventory || []).filter(function (it) {
        if (!it) return false;
        const qty = numVal(it.Quantity != null ? it.Quantity : it.qty);
        const minQ = threshold != null ? threshold : numVal(it.MinStock != null ? it.MinStock : 3);
        return qty <= minQ;
      }).sort(function (a, b) { return numVal(a.Quantity) - numVal(b.Quantity); });
      const outCount = lowItems.filter(function (it) { return numVal(it.Quantity) <= 0; }).length;
      return {
        intent: 'low_stock',
        headline: 'تقرير نواقص المخزون وحد الأمان',
        summary: lowItems.length
          ? 'يوجد ' + lowItems.length + ' صنف وصل لحد الأمان أو أقل (منها ' + outCount + ' صنف برصيد صفري منتهٍ).'
          : 'أرصدة المخزن ممتازة ولا توجد نواقص حالياً.',
        kpis: [
          { label: 'أصناف منخفضة', value: String(lowItems.length), tone: lowItems.length ? 'amber' : 'green' },
          { label: 'رصيد صفري', value: String(outCount), tone: outCount ? 'red' : 'green' }
        ],
        items: lowItems.slice(0, 8).map(function (it) {
          const qty = numVal(it.Quantity);
          return {
            id: 'ai_itm:' + (it.ID || it.Name),
            icon: 'package',
            title: String(it.Name || ''),
            subtitle: (it.Category || 'عام') + (it.Warehouse ? ' • ' + it.Warehouse : '') + ' • سعر البيع: ' + numVal(it.SellPrice).toLocaleString() + ' ج.م',
            meta: 'الرصيد: ' + qty,
            badge: qty <= 0 ? 'منتهي' : 'منخفض',
            badgeTone: qty <= 0 ? 'red' : 'amber',
            action: { type: 'open_inventory_item', id: String(it.ID || ''), name: String(it.Name || ''), barcode: String(it.Barcode || '') }
          };
        }),
        suggestions: suggestions
      };
    }

    // 6. Technician Workload & Performance
    if (hasAny(['فني', 'فنيين', 'ورشه', 'ورشة', 'ضغط', 'اداء', 'أداء', 'كفاءه', 'كفاءة', 'tech', 'workload'])) {
      if (!canAccess('maintenance')) {
        return { intent: 'denied', headline: 'غير مصرح', summary: 'ليس لديك صلاحية للوصول إلى تقارير الفنيين.', kpis: [], items: [], suggestions: suggestions };
      }
      const map = {};
      (st.receipts || []).forEach(function (r) {
        if (!r) return;
        const tech = String(r.technician || 'غير محدد').trim() || 'غير محدد';
        if (!map[tech]) map[tech] = { tech: tech, active: 0, done: 0, revenue: 0 };
        if (r.status === 'مكتمل' || r.status === 'تم التسليم') map[tech].done++;
        else if (r.status !== 'ملغي' && r.status !== 'رفض العميل' && r.status !== 'تعذرت الصيانة') map[tech].active++;
        map[tech].revenue += numVal(r.cost);
      });
      const ranked = Object.values(map).sort(function (a, b) { return (b.active + b.done) - (a.active + a.done); });
      return {
        intent: 'tech_performance',
        headline: 'توزيع ضغط العمل وإنتاجية الفنيين',
        summary: ranked.length
          ? 'تم تحليل سجل ' + ranked.length + ' فني؛ الأكثر إنجازاً/انشغالاً حالياً هو "' + ranked[0].tech + '" (' + ranked[0].active + ' قيد العمل، ' + ranked[0].done + ' مكتمل).'
          : 'لا توجد إيصالات مسندة لفنيين بعد.',
        kpis: [
          { label: 'عدد الفنيين', value: String(ranked.length), tone: 'blue' },
          { label: 'إجمالي الأجهزة النشطة', value: String(ranked.reduce(function (s, x) { return s + x.active; }, 0)), tone: 'amber' }
        ],
        items: ranked.slice(0, 6).map(function (t) {
          return {
            id: 'ai_tech:' + t.tech,
            icon: 'users',
            title: t.tech,
            subtitle: 'قيد العمل: ' + t.active + ' • مكتمل/مُسلّم: ' + t.done,
            meta: t.revenue.toLocaleString() + ' ج.م',
            badge: t.active > 4 ? 'ضغط مرتفع' : 'متوازن',
            badgeTone: t.active > 4 ? 'amber' : 'green',
            action: { type: 'goto_section', sec: 'maintenance', tab: 'analytics' }
          };
        }),
        suggestions: suggestions
      };
    }

    // 7. Executive Daily & Financial Summary / Revenue Comparison
    if (hasAny(['ملخص', 'اليوم', 'ايراد', 'إيراد', 'ربح', 'ارباح', 'أرباح', 'خزينه', 'خزينة', 'مبيعات', 'مقارنه', 'مقارنة', 'summary', 'today', 'revenue', 'profit', 'cash'])) {
      const maintActive = canAccess('maintenance') ? (st.receipts || []).filter(function (r) { return r && (r.status === 'قيد الفحص' || r.status === 'الصيانة' || r.status === 'بانتظار موافقة العميل' || r.status === 'بانتظار قطعة غيار'); }).length : 0;
      const maintReady = canAccess('maintenance') ? (st.receipts || []).filter(function (r) { return r && r.status === 'مكتمل'; }).length : 0;
      const todaySales = canAccess('pos') ? (st.sales || []).filter(function (s) { return safeDateStr(s.Date || s.date) === todayIso; }).reduce(function (sum, s) { return sum + numVal(s.Total || s.total); }, 0) : 0;
      const todayIn = (canAccess('daily') || canAccess('finance')) ? (st.payments || []).filter(function (p) { return safeDateStr(p.Date || p.date) === todayIso; }).reduce(function (sum, p) { return sum + numVal(p.Amount || p.amount); }, 0) : 0;
      const todayOut = (canAccess('daily') || canAccess('finance')) ? (st.expenses || []).filter(function (e) { return safeDateStr(e.Date || e.date) === todayIso; }).reduce(function (sum, e) { return sum + numVal(e.Amount || e.amount); }, 0) : 0;
      const totalMaintVal = canAccess('maintenance') ? (st.receipts || []).reduce(function (s, r) { return s + numVal(r.cost) + numVal(r.partsCost); }, 0) : 0;
      const totalPosVal = canAccess('pos') ? (st.sales || []).reduce(function (s, x) { return s + numVal(x.Total || x.total); }, 0) : 0;

      const kpis = [];
      if (canAccess('daily') || canAccess('finance')) {
        kpis.push({ label: 'مقبوضات اليوم', value: todayIn.toLocaleString() + ' ج.م', tone: 'green' });
        kpis.push({ label: 'مصروفات اليوم', value: todayOut.toLocaleString() + ' ج.م', tone: 'red' });
      }
      if (canAccess('pos')) kpis.push({ label: 'مبيعات POS اليوم', value: todaySales.toLocaleString() + ' ج.م', tone: 'primary' });
      if (canAccess('maintenance')) kpis.push({ label: 'الورشة الآن', value: maintActive + ' نشط • ' + maintReady + ' جاهز', tone: 'blue' });

      return {
        intent: 'executive_summary',
        headline: 'الملخص التنفيذي والمالي الفوري',
        summary: 'مقارنة الإيرادات المسجلة: إجمالي الصيانة ' + totalMaintVal.toLocaleString() + ' ج.م مقابل مبيعات الكاشير POS ' + totalPosVal.toLocaleString() + ' ج.م. صافي حركة النقدية اليوم: ' + (todayIn - todayOut >= 0 ? '+' : '') + (todayIn - todayOut).toLocaleString() + ' ج.م.',
        kpis: kpis,
        items: [
          canAccess('finance') ? { id: 'ai_sum_fin', icon: 'finance', title: 'فتح لوحة المحاسبة وقائمة الدخل', subtitle: 'عرض الأرباح وميزان المراجعة من دفتر الأستاذ', badge: 'المالية', badgeTone: 'primary', action: { type: 'goto_section', sec: 'finance', tab: 'overview' } } : null,
          canAccess('daily') ? { id: 'ai_sum_day', icon: 'daily', title: 'مراجعة دفتر اليومية العامة', subtitle: 'تفصيل المقبوضات والمنصرفات حسب وسيلة الدفع', badge: 'اليومية', badgeTone: 'green', action: { type: 'goto_section', sec: 'daily' } } : null,
          canAccess('maintenance') ? { id: 'ai_sum_arch', icon: 'maintenance', title: 'فتح لوحة كانبان الورشة', subtitle: maintActive + ' جهاز قيد العمل • ' + maintReady + ' جاهز للتسليم', badge: 'كانبان', badgeTone: 'blue', action: { type: 'archive_view', mode: 'kanban' } } : null
        ].filter(Boolean),
        suggestions: suggestions
      };
    }

    // 8. General Smart Search Synthesis Fallback
    const fallback = searchAll(cleanQ, st, { canAccess: canAccess, limitPerGroup: 4 });
    return {
      intent: 'general_search',
      headline: 'نتائج التحليل السريع لـ "' + cleanQ + '"',
      summary: fallback.totalMatches
        ? 'تم العثور على ' + fallback.totalMatches + ' سجل مطابق في النظام. يمكنك فتح أي نتيجة مباشرة أو طلب تحليل أعمق عبر Gemini.'
        : 'لم أجد سجلات مباشرة مطابقة لهذا النص. جرّب أحد الأسئلة الجاهزة أدناه أو استخدم زر التحليل عبر Gemini.',
      kpis: [{ label: 'السجلات المطابقة', value: String(fallback.totalMatches), tone: fallback.totalMatches ? 'primary' : 'neutral' }],
      items: fallback.flatResults.slice(0, 6),
      suggestions: suggestions
    };
  }

  return {
    SEARCH_PREFIXES: SEARCH_PREFIXES,
    SCOPE_META: SCOPE_META,
    escapeHtmlSafe: escapeHtmlSafe,
    normalizeQuery: normalizeQuery,
    normalizePhoneDigits: normalizePhoneDigits,
    parseSearchInput: parseSearchInput,
    levenshteinBounded: levenshteinBounded,
    isSubsequence: isSubsequence,
    scoreCandidate: scoreCandidate,
    highlightMatchHtml: highlightMatchHtml,
    searchAll: searchAll,
    answerNaturalQuery: answerNaturalQuery
  };
});
