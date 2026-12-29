/* global module */
/**
 * microERP Sync Engine v3 — Pluggable Transport Registry & Protocol Contract (02d-sync-transport.js)
 *
 * Pure vanilla JavaScript UMD module (zero npm dependencies, browser globals + CommonJS for Vitest).
 * Provides:
 *  - SyncTransportRegistry: register/get/list pluggable sync transports (GAS v3 default, swappable later).
 *  - SYNC_V3_COLLECTIONS: frozen metadata map for all 35 synced ERP collections.
 *  - isValidGasWebAppUrlStrict(url): strict Google Apps Script Web App URL validator.
 *  - buildDeviceSetupCode(url, meta) / parseDeviceSetupCode(code): secret-free MERP3: setup codes.
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.SyncTransportRegistry = api.SyncTransportRegistry;
    root.registerSyncTransport = api.registerSyncTransport;
    root.getSyncTransport = api.getSyncTransport;
    root.listSyncTransports = api.listSyncTransports;
    root.isValidGasWebAppUrlStrict = api.isValidGasWebAppUrlStrict;
    root.buildDeviceSetupCode = api.buildDeviceSetupCode;
    root.parseDeviceSetupCode = api.parseDeviceSetupCode;
    root.SYNC_V3_COLLECTIONS = api.SYNC_V3_COLLECTIONS;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  const PROTOCOL_VERSION = 3;
  const API_VERSION = '3.0.0';
  const SETUP_CODE_PREFIX = 'MERP3:';
  const SETUP_CODE_MAX_LENGTH = 2048;
  const MAX_SHOP_NAME_LENGTH = 80;

  /**
   * Strict regex for official Google Apps Script Web App deployment URLs.
   * Permits optional multi-account segment (/u/0/, /u/1/, ...) and requires
   * an HTTPS script.google.com/macros/.../s/<deploymentId>/exec endpoint.
   */
  const GAS_WEBAPP_URL_STRICT_REGEX = /^https:\/\/script\.google\.com\/macros\/(?:u\/\d+\/)?s\/[A-Za-z0-9_-]{20,}\/exec$/;

  /**
   * Required method names on any Sync v3 transport adapter implementation.
   */
  const TRANSPORT_INTERFACE_METHODS = Object.freeze([
    'handshake',
    'syncRevCheck',
    'syncBatch',
    'bootstrapChunk',
    'setupOrUpgradeSchema',
    'refreshAuth'
  ]);

  /**
   * Frozen metadata registry for all 35 synced microERP collections.
   * Maps stateKey -> { stateKey, sheetName, keyField, cacheKey, chunkIndex, rbacGroup, isFinancial, isSingletonMap, supportsTombstone }
   */
  const SYNC_V3_COLLECTIONS = Object.freeze({
    receipts: Object.freeze({
      stateKey: 'receipts',
      sheetName: 'Receipts',
      keyField: 'ID',
      cacheKey: 'receipts',
      chunkIndex: 1,
      rbacGroup: 'maintenance',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    customers: Object.freeze({
      stateKey: 'customers',
      sheetName: 'Customers',
      keyField: 'Name',
      cacheKey: 'customers',
      chunkIndex: 0,
      rbacGroup: 'core',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    technicians: Object.freeze({
      stateKey: 'technicians',
      sheetName: 'Technicians',
      keyField: 'Name',
      cacheKey: 'technicians',
      chunkIndex: 0,
      rbacGroup: 'maintenance',
      isFinancial: false,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    settings: Object.freeze({
      stateKey: 'settings',
      sheetName: 'Settings',
      keyField: 'Key',
      cacheKey: 'settings',
      chunkIndex: 0,
      rbacGroup: 'core',
      isFinancial: false,
      isSingletonMap: true,
      supportsTombstone: false
    }),
    payments: Object.freeze({
      stateKey: 'payments',
      sheetName: 'Payments',
      keyField: 'ID',
      cacheKey: 'payments',
      chunkIndex: 1,
      rbacGroup: 'maintenance',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    inventory: Object.freeze({
      stateKey: 'inventory',
      sheetName: 'Inventory',
      keyField: 'ID',
      cacheKey: 'inventory',
      chunkIndex: 2,
      rbacGroup: 'inventory',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    sales: Object.freeze({
      stateKey: 'sales',
      sheetName: 'Sales',
      keyField: 'ID',
      cacheKey: 'sales',
      chunkIndex: 2,
      rbacGroup: 'pos',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    returns: Object.freeze({
      stateKey: 'returns',
      sheetName: 'Returns',
      keyField: 'ID',
      cacheKey: 'returns',
      chunkIndex: 2,
      rbacGroup: 'pos',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    quotations: Object.freeze({
      stateKey: 'quotations',
      sheetName: 'Quotations',
      keyField: 'ID',
      cacheKey: 'quotations',
      chunkIndex: 1,
      rbacGroup: 'maintenance',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    services: Object.freeze({
      stateKey: 'services',
      sheetName: 'Services',
      keyField: 'Name',
      cacheKey: 'services',
      chunkIndex: 0,
      rbacGroup: 'core',
      isFinancial: false,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    purchases: Object.freeze({
      stateKey: 'purchases',
      sheetName: 'Purchases',
      keyField: 'ID',
      cacheKey: 'purchases',
      chunkIndex: 3,
      rbacGroup: 'inventory',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    purchaseReturns: Object.freeze({
      stateKey: 'purchaseReturns',
      sheetName: 'PurchaseReturns',
      keyField: 'ID',
      cacheKey: 'purchase_returns',
      chunkIndex: 3,
      rbacGroup: 'inventory',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    suppliers: Object.freeze({
      stateKey: 'suppliers',
      sheetName: 'Suppliers',
      keyField: 'ID',
      cacheKey: 'suppliers',
      chunkIndex: 3,
      rbacGroup: 'inventory',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    serials: Object.freeze({
      stateKey: 'serials',
      sheetName: 'Serials',
      keyField: 'ID',
      cacheKey: 'serials',
      chunkIndex: 2,
      rbacGroup: 'inventory',
      isFinancial: false,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    bundleItems: Object.freeze({
      stateKey: 'bundleItems',
      sheetName: 'BundleItems',
      keyField: 'ID',
      cacheKey: 'bundle_items',
      chunkIndex: 2,
      rbacGroup: 'inventory',
      isFinancial: false,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    stocktakeSessions: Object.freeze({
      stateKey: 'stocktakeSessions',
      sheetName: 'StocktakeSessions',
      keyField: 'ID',
      cacheKey: 'stocktake_sessions',
      chunkIndex: 3,
      rbacGroup: 'inventory',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    stocktakeLines: Object.freeze({
      stateKey: 'stocktakeLines',
      sheetName: 'StocktakeLines',
      keyField: 'ID',
      cacheKey: 'stocktake_lines',
      chunkIndex: 3,
      rbacGroup: 'inventory',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    warehouseTransfers: Object.freeze({
      stateKey: 'warehouseTransfers',
      sheetName: 'Warehouse_Transfers',
      keyField: 'ID',
      cacheKey: 'warehouse_transfers',
      chunkIndex: 3,
      rbacGroup: 'inventory',
      isFinancial: false,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    supplierPayments: Object.freeze({
      stateKey: 'supplierPayments',
      sheetName: 'SupplierPayments',
      keyField: 'ID',
      cacheKey: 'supplierPayments',
      chunkIndex: 3,
      rbacGroup: 'accounting',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    expenses: Object.freeze({
      stateKey: 'expenses',
      sheetName: 'Expenses',
      keyField: 'ID',
      cacheKey: 'expenses',
      chunkIndex: 4,
      rbacGroup: 'accounting',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    accounts: Object.freeze({
      stateKey: 'accounts',
      sheetName: 'Accounts',
      keyField: 'Code',
      cacheKey: 'accounts',
      chunkIndex: 4,
      rbacGroup: 'accounting',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    journalEntries: Object.freeze({
      stateKey: 'journalEntries',
      sheetName: 'JournalEntries',
      keyField: 'ID',
      cacheKey: 'journal',
      chunkIndex: 4,
      rbacGroup: 'accounting',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    invoices: Object.freeze({
      stateKey: 'invoices',
      sheetName: 'Invoices',
      keyField: 'ID',
      cacheKey: 'invoices',
      chunkIndex: 4,
      rbacGroup: 'accounting',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    users: Object.freeze({
      stateKey: 'users',
      sheetName: 'Users',
      keyField: 'ID',
      cacheKey: 'users',
      chunkIndex: 0,
      rbacGroup: 'core',
      isFinancial: false,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    cctvSites: Object.freeze({
      stateKey: 'cctvSites',
      sheetName: 'Sites',
      keyField: 'ID',
      cacheKey: 'cctv_sites',
      chunkIndex: 5,
      rbacGroup: 'cctv',
      isFinancial: false,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    cctvProjects: Object.freeze({
      stateKey: 'cctvProjects',
      sheetName: 'Projects',
      keyField: 'ID',
      cacheKey: 'cctv_projects',
      chunkIndex: 5,
      rbacGroup: 'cctv',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    cctvDevices: Object.freeze({
      stateKey: 'cctvDevices',
      sheetName: 'ProjectDevices',
      keyField: 'ID',
      cacheKey: 'cctv_devices',
      chunkIndex: 5,
      rbacGroup: 'cctv',
      isFinancial: false,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    cctvVisits: Object.freeze({
      stateKey: 'cctvVisits',
      sheetName: 'ServiceVisits',
      keyField: 'ID',
      cacheKey: 'cctv_visits',
      chunkIndex: 5,
      rbacGroup: 'cctv',
      isFinancial: false,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    cctvContracts: Object.freeze({
      stateKey: 'cctvContracts',
      sheetName: 'MaintenanceContracts',
      keyField: 'ID',
      cacheKey: 'cctv_contracts',
      chunkIndex: 5,
      rbacGroup: 'cctv',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    cctvMilestones: Object.freeze({
      stateKey: 'cctvMilestones',
      sheetName: 'ProjectMilestones',
      keyField: 'ID',
      cacheKey: 'cctv_milestones',
      chunkIndex: 5,
      rbacGroup: 'cctv',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    employeeAdvances: Object.freeze({
      stateKey: 'employeeAdvances',
      sheetName: 'EmployeeAdvances',
      keyField: 'ID',
      cacheKey: 'employee_advances',
      chunkIndex: 4,
      rbacGroup: 'hr',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    employeeAdvanceRepayments: Object.freeze({
      stateKey: 'employeeAdvanceRepayments',
      sheetName: 'EmployeeAdvanceRepayments',
      keyField: 'ID',
      cacheKey: 'employee_advance_repayments',
      chunkIndex: 4,
      rbacGroup: 'hr',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    payrollRuns: Object.freeze({
      stateKey: 'payrollRuns',
      sheetName: 'PayrollRuns',
      keyField: 'ID',
      cacheKey: 'payroll_runs',
      chunkIndex: 4,
      rbacGroup: 'hr',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    shifts: Object.freeze({
      stateKey: 'shifts',
      sheetName: 'Shifts',
      keyField: 'ID',
      cacheKey: 'shifts',
      chunkIndex: 0,
      rbacGroup: 'pos',
      isFinancial: true,
      isSingletonMap: false,
      supportsTombstone: true
    }),
    authRequests: Object.freeze({
      stateKey: 'authRequests',
      sheetName: 'AuthRequests',
      keyField: 'ID',
      cacheKey: 'auth_requests',
      chunkIndex: 0,
      rbacGroup: 'admin',
      isFinancial: false,
      isSingletonMap: false,
      supportsTombstone: true
    })
  });

  const SYNC_V3_COLLECTION_LIST = Object.freeze(Object.keys(SYNC_V3_COLLECTIONS));

  const SYNC_V3_SHEET_TO_STATE_KEY = Object.freeze(
    SYNC_V3_COLLECTION_LIST.reduce(function (acc, stateKey) {
      const meta = SYNC_V3_COLLECTIONS[stateKey];
      acc[meta.sheetName] = stateKey;
      return acc;
    }, {})
  );

  const SYNC_V3_BOOTSTRAP_CHUNKS = Object.freeze(
    [0, 1, 2, 3, 4, 5].map(function (idx) {
      return Object.freeze(
        SYNC_V3_COLLECTION_LIST.filter(function (stateKey) {
          return SYNC_V3_COLLECTIONS[stateKey].chunkIndex === idx;
        })
      );
    })
  );

  /* =========================================================================
     1. Pure UTF-8 Base64URL Encoder & Decoder (Zero Dependencies)
     ========================================================================= */

  const B64URL_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const B64URL_LOOKUP = (function () {
    const map = {};
    for (let i = 0; i < B64URL_CHARS.length; i++) {
      map[B64URL_CHARS.charAt(i)] = i;
    }
    return map;
  })();

  function utf8ToBytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      let codePoint = str.charCodeAt(i);
      if (codePoint >= 0xD800 && codePoint <= 0xDBFF && i + 1 < str.length) {
        const next = str.charCodeAt(i + 1);
        if (next >= 0xDC00 && next <= 0xDFFF) {
          codePoint = ((codePoint - 0xD800) << 10) + (next - 0xDC00) + 0x10000;
          i++;
        }
      }
      if (codePoint < 0x80) {
        bytes.push(codePoint);
      } else if (codePoint < 0x800) {
        bytes.push(0xC0 | (codePoint >> 6), 0x80 | (codePoint & 0x3F));
      } else if (codePoint < 0x10000) {
        bytes.push(
          0xE0 | (codePoint >> 12),
          0x80 | ((codePoint >> 6) & 0x3F),
          0x80 | (codePoint & 0x3F)
        );
      } else {
        bytes.push(
          0xF0 | (codePoint >> 18),
          0x80 | ((codePoint >> 12) & 0x3F),
          0x80 | ((codePoint >> 6) & 0x3F),
          0x80 | (codePoint & 0x3F)
        );
      }
    }
    return bytes;
  }

  function bytesToUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
    }
    let out = '';
    let i = 0;
    while (i < bytes.length) {
      const b0 = bytes[i++];
      if (b0 < 0x80) {
        out += String.fromCharCode(b0);
      } else if ((b0 & 0xE0) === 0xC0) {
        const b1 = bytes[i++];
        if ((b1 & 0xC0) !== 0x80) throw new Error('Invalid UTF-8 sequence');
        out += String.fromCharCode(((b0 & 0x1F) << 6) | (b1 & 0x3F));
      } else if ((b0 & 0xF0) === 0xE0) {
        const b1 = bytes[i++];
        const b2 = bytes[i++];
        if ((b1 & 0xC0) !== 0x80 || (b2 & 0xC0) !== 0x80) throw new Error('Invalid UTF-8 sequence');
        out += String.fromCharCode(((b0 & 0x0F) << 12) | ((b1 & 0x3F) << 6) | (b2 & 0x3F));
      } else if ((b0 & 0xF8) === 0xF0) {
        const b1 = bytes[i++];
        const b2 = bytes[i++];
        const b3 = bytes[i++];
        if ((b1 & 0xC0) !== 0x80 || (b2 & 0xC0) !== 0x80 || (b3 & 0xC0) !== 0x80) {
          throw new Error('Invalid UTF-8 sequence');
        }
        const cp = (((b0 & 0x07) << 18) | ((b1 & 0x3F) << 12) | ((b2 & 0x3F) << 6) | (b3 & 0x3F)) - 0x10000;
        out += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
      } else {
        throw new Error('Invalid UTF-8 leading byte');
      }
    }
    return out;
  }

  function encodeBase64UrlUtf8(str) {
    const bytes = utf8ToBytes(String(str));
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const hasB1 = i + 1 < bytes.length;
      const hasB2 = i + 2 < bytes.length;
      const b1 = hasB1 ? bytes[i + 1] : 0;
      const b2 = hasB2 ? bytes[i + 2] : 0;

      out += B64URL_CHARS.charAt(b0 >> 2);
      out += B64URL_CHARS.charAt(((b0 & 0x03) << 4) | (b1 >> 4));
      if (hasB1) {
        out += B64URL_CHARS.charAt(((b1 & 0x0F) << 2) | (b2 >> 6));
      }
      if (hasB2) {
        out += B64URL_CHARS.charAt(b2 & 0x3F);
      }
    }
    return out;
  }

  function decodeBase64UrlUtf8(encoded) {
    const clean = String(encoded || '').replace(/=+$/, '');
    if (!clean || clean.length % 4 === 1) {
      throw new Error('Malformed base64url payload length');
    }
    const bytes = [];
    for (let i = 0; i < clean.length; i += 4) {
      const c0 = B64URL_LOOKUP[clean.charAt(i)];
      const c1 = B64URL_LOOKUP[clean.charAt(i + 1)];
      const hasC2 = i + 2 < clean.length;
      const hasC3 = i + 3 < clean.length;
      const c2 = hasC2 ? B64URL_LOOKUP[clean.charAt(i + 2)] : 0;
      const c3 = hasC3 ? B64URL_LOOKUP[clean.charAt(i + 3)] : 0;

      if (c0 === undefined || c1 === undefined || (hasC2 && c2 === undefined) || (hasC3 && c3 === undefined)) {
        throw new Error('Invalid base64url character');
      }
      bytes.push((c0 << 2) | (c1 >> 4));
      if (hasC2) {
        bytes.push(((c1 & 0x0F) << 4) | (c2 >> 2));
      }
      if (hasC3) {
        bytes.push(((c2 & 0x03) << 6) | c3);
      }
    }
    return bytesToUtf8(bytes);
  }

  /* =========================================================================
     2. URL Validation & Secret-Free Device Setup Code (MERP3:)
     ========================================================================= */

  /**
   * Strictly validates that a URL is an official Google Apps Script Web App
   * HTTPS deployment endpoint (no query strings, fragments, or foreign hosts).
   */
  function isValidGasWebAppUrlStrict(url) {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed) return false;
    return GAS_WEBAPP_URL_STRICT_REGEX.test(trimmed);
  }

  /**
   * Sanitizes display shop name for inclusion in a public MERP3 setup code.
   */
  function sanitizeShopName(raw) {
    if (raw === null || raw === undefined) return '';
    return String(raw)
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_SHOP_NAME_LENGTH);
  }

  /**
   * Builds a secret-free cross-device setup code:
   *   MERP3:<base64url(JSON({ v: 3, u: url, s: shopName }))>
   * Strictly excludes tokens, passwords, and API keys.
   * Returns '' if the supplied URL fails strict GAS validation.
   */
  function buildDeviceSetupCode(url, meta) {
    const cleanUrl = typeof url === 'string' ? url.trim() : '';
    if (!isValidGasWebAppUrlStrict(cleanUrl)) {
      return '';
    }
    let rawShopName = '';
    if (typeof meta === 'string') {
      rawShopName = meta;
    } else if (meta && typeof meta === 'object') {
      rawShopName = meta.shopName !== undefined ? meta.shopName : (meta.s !== undefined ? meta.s : '');
    }
    const payload = {
      v: PROTOCOL_VERSION,
      u: cleanUrl,
      s: sanitizeShopName(rawShopName)
    };
    return SETUP_CODE_PREFIX + encodeBase64UrlUtf8(JSON.stringify(payload));
  }

  /**
   * Parses and strictly validates a MERP3: setup code.
   * Returns { ok, url, shopName, error }.
   */
  function parseDeviceSetupCode(code) {
    if (typeof code !== 'string') {
      return { ok: false, url: '', shopName: '', error: 'كود الربط غير صالح (ليس نصاً)' };
    }
    const trimmed = code.trim();
    if (!trimmed) {
      return { ok: false, url: '', shopName: '', error: 'يرجى إدخال كود الربط' };
    }
    if (trimmed.length > SETUP_CODE_MAX_LENGTH) {
      return { ok: false, url: '', shopName: '', error: 'كود الربط يتجاوز الحد الأقصى المسموح به' };
    }
    if (!trimmed.startsWith(SETUP_CODE_PREFIX)) {
      return { ok: false, url: '', shopName: '', error: 'صيغة كود الربط يجب أن تبدأ بـ MERP3:' };
    }
    const encoded = trimmed.slice(SETUP_CODE_PREFIX.length).trim();
    if (!encoded) {
      return { ok: false, url: '', shopName: '', error: 'كود الربط فارغ بعد البادئة MERP3:' };
    }

    let parsed;
    try {
      const jsonStr = decodeBase64UrlUtf8(encoded);
      parsed = JSON.parse(jsonStr);
    } catch (err) {
      return {
        ok: false,
        url: '',
        shopName: '',
        error: 'تعذر فك تشفير كود الربط: ' + (err && err.message ? err.message : 'صيغة تالفة')
      };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, url: '', shopName: '', error: 'محتوى كود الربط غير صالح' };
    }
    if (parsed.v !== PROTOCOL_VERSION) {
      return { ok: false, url: '', shopName: '', error: 'إصدار كود الربط غير مدعوم (المتوقع v3)' };
    }
    const url = typeof parsed.u === 'string' ? parsed.u.trim() : '';
    if (!isValidGasWebAppUrlStrict(url)) {
      return { ok: false, url: '', shopName: '', error: 'رابط Google Apps Script داخل كود الربط غير صالح' };
    }
    const shopName = sanitizeShopName(parsed.s);
    return { ok: true, url: url, shopName: shopName, error: '' };
  }

  /* =========================================================================
     3. Pluggable Sync Transport Registry
     ========================================================================= */

  const _transports = new Map();

  function normalizeTransportName(name) {
    return typeof name === 'string' ? name.trim().toLowerCase() : '';
  }

  /**
   * Registers a named transport factory (or pre-built transport instance).
   * Example: registerSyncTransport('gas-v3', (config) => createGasV3Transport(config))
   */
  function registerSyncTransport(name, factory) {
    const key = normalizeTransportName(name);
    if (!key) {
      throw new Error('Sync transport name must be a non-empty string');
    }
    if (typeof factory !== 'function' && (!factory || typeof factory !== 'object')) {
      throw new Error('Sync transport factory must be a function or adapter object');
    }
    _transports.set(key, factory);
    return true;
  }

  /**
   * Instantiates (or returns) a registered sync transport adapter by name.
   * Returns null if no transport is registered under that name.
   */
  function getSyncTransport(name, config) {
    const key = normalizeTransportName(name);
    if (!key || !_transports.has(key)) {
      return null;
    }
    const entry = _transports.get(key);
    const adapter = typeof entry === 'function' ? entry(config || {}) : entry;
    if (!adapter || typeof adapter !== 'object') {
      throw new Error('Sync transport factory "' + key + '" returned an invalid adapter');
    }
    return adapter;
  }

  /**
   * Lists all registered sync transport names.
   */
  function listSyncTransports() {
    return Array.from(_transports.keys());
  }

  /**
   * Checks whether a transport name is currently registered.
   */
  function hasSyncTransport(name) {
    const key = normalizeTransportName(name);
    return Boolean(key && _transports.has(key));
  }

  /**
   * Removes a registered transport (primarily for test isolation or hot-swapping).
   */
  function unregisterSyncTransport(name) {
    const key = normalizeTransportName(name);
    if (!key) return false;
    return _transports.delete(key);
  }

  /**
   * Validates that an adapter object implements all required Sync v3 transport methods.
   */
  function validateTransportAdapter(adapter) {
    if (!adapter || typeof adapter !== 'object') {
      return { ok: false, missing: TRANSPORT_INTERFACE_METHODS.slice() };
    }
    const missing = TRANSPORT_INTERFACE_METHODS.filter(function (method) {
      return typeof adapter[method] !== 'function';
    });
    return { ok: missing.length === 0, missing: missing };
  }

  /**
   * Looks up collection metadata by either stateKey ('journalEntries') or sheetName ('JournalEntries').
   */
  function getCollectionMeta(stateKeyOrSheetName) {
    if (typeof stateKeyOrSheetName !== 'string') return null;
    const key = stateKeyOrSheetName.trim();
    if (!key) return null;
    if (Object.prototype.hasOwnProperty.call(SYNC_V3_COLLECTIONS, key)) {
      return SYNC_V3_COLLECTIONS[key];
    }
    const mappedKey = SYNC_V3_SHEET_TO_STATE_KEY[key];
    return mappedKey ? SYNC_V3_COLLECTIONS[mappedKey] : null;
  }

  const SyncTransportRegistry = {
    PROTOCOL_VERSION: PROTOCOL_VERSION,
    API_VERSION: API_VERSION,
    GAS_WEBAPP_URL_STRICT_REGEX: GAS_WEBAPP_URL_STRICT_REGEX,
    TRANSPORT_INTERFACE_METHODS: TRANSPORT_INTERFACE_METHODS,
    SYNC_V3_COLLECTIONS: SYNC_V3_COLLECTIONS,
    SYNC_V3_COLLECTION_LIST: SYNC_V3_COLLECTION_LIST,
    SYNC_V3_SHEET_TO_STATE_KEY: SYNC_V3_SHEET_TO_STATE_KEY,
    SYNC_V3_BOOTSTRAP_CHUNKS: SYNC_V3_BOOTSTRAP_CHUNKS,

    registerSyncTransport: registerSyncTransport,
    getSyncTransport: getSyncTransport,
    listSyncTransports: listSyncTransports,
    hasSyncTransport: hasSyncTransport,
    unregisterSyncTransport: unregisterSyncTransport,
    validateTransportAdapter: validateTransportAdapter,
    getCollectionMeta: getCollectionMeta,

    // Ergonomic short aliases
    register: registerSyncTransport,
    get: getSyncTransport,
    list: listSyncTransports,
    has: hasSyncTransport,
    unregister: unregisterSyncTransport,

    isValidGasWebAppUrlStrict: isValidGasWebAppUrlStrict,
    buildDeviceSetupCode: buildDeviceSetupCode,
    parseDeviceSetupCode: parseDeviceSetupCode
  };

  return {
    PROTOCOL_VERSION: PROTOCOL_VERSION,
    API_VERSION: API_VERSION,
    GAS_WEBAPP_URL_STRICT_REGEX: GAS_WEBAPP_URL_STRICT_REGEX,
    TRANSPORT_INTERFACE_METHODS: TRANSPORT_INTERFACE_METHODS,
    SYNC_V3_COLLECTIONS: SYNC_V3_COLLECTIONS,
    SYNC_V3_COLLECTION_LIST: SYNC_V3_COLLECTION_LIST,
    SYNC_V3_SHEET_TO_STATE_KEY: SYNC_V3_SHEET_TO_STATE_KEY,
    SYNC_V3_BOOTSTRAP_CHUNKS: SYNC_V3_BOOTSTRAP_CHUNKS,
    SyncTransportRegistry: SyncTransportRegistry,
    registerSyncTransport: registerSyncTransport,
    getSyncTransport: getSyncTransport,
    listSyncTransports: listSyncTransports,
    hasSyncTransport: hasSyncTransport,
    unregisterSyncTransport: unregisterSyncTransport,
    validateTransportAdapter: validateTransportAdapter,
    getCollectionMeta: getCollectionMeta,
    isValidGasWebAppUrlStrict: isValidGasWebAppUrlStrict,
    buildDeviceSetupCode: buildDeviceSetupCode,
    parseDeviceSetupCode: parseDeviceSetupCode
  };
});
