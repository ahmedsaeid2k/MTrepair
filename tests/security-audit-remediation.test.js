import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import crypto, { webcrypto } from 'node:crypto';
import FinanceEngine from '../app-modular/js/core/09-finance-engine.js';

const ROOT_DIR = process.cwd();
const BACKEND_CODE = fs.readFileSync(
  path.join(ROOT_DIR, 'files(11)/GoogleAppsScript_Backend.gs.txt'),
  'utf8'
);

const CLIENT_CORE_FILES = [
  'app-modular/js/core/01-digits.js',
  'app-modular/js/core/02-api-sync.js',
  'app-modular/js/core/03-utils-and-mappings.js',
  'app-modular/js/core/04-chart-of-accounts.js',
  'app-modular/js/core/05-auth-and-audit.js',
  'app-modular/js/core/06-config-defaults.js',
  'app-modular/js/core/07-state.js',
  'app-modular/js/core/08-public-tracking.js',
  'app-modular/js/core/09-finance-engine.js',
  'app-modular/js/modules/09-shell-and-router.js',
  'app-modular/js/modules/17g-employee-advances-hr.js',
  'app-modular/js/modules/19-login.js'
];

function createWebStorageMock() {
  const store = Object.create(null);
  const proxy = {};

  Object.defineProperty(proxy, 'length', {
    enumerable: false,
    get() {
      return Object.keys(store).length;
    }
  });
  Object.defineProperty(proxy, 'key', {
    enumerable: false,
    value(idx) {
      const keys = Object.keys(store);
      return idx >= 0 && idx < keys.length ? keys[idx] : null;
    }
  });
  Object.defineProperty(proxy, 'getItem', {
    enumerable: false,
    value(k) {
      const key = String(k);
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    }
  });
  Object.defineProperty(proxy, 'setItem', {
    enumerable: false,
    value(k, v) {
      const key = String(k);
      const val = String(v);
      store[key] = val;
      Object.defineProperty(proxy, key, {
        configurable: true,
        enumerable: true,
        get: () => store[key],
        set: (nv) => {
          store[key] = String(nv);
        }
      });
    }
  });
  Object.defineProperty(proxy, 'removeItem', {
    enumerable: false,
    value(k) {
      const key = String(k);
      delete store[key];
      delete proxy[key];
    }
  });
  Object.defineProperty(proxy, 'clear', {
    enumerable: false,
    value() {
      for (const k of Object.keys(store)) {
        delete store[k];
        delete proxy[k];
      }
    }
  });

  return proxy;
}

function createDomStub() {
  const elementsById = new Map();
  const makeEl = (tag = 'div', id = '') => {
    const el = {
      tagName: String(tag).toUpperCase(),
      id,
      innerHTML: '',
      textContent: '',
      value: '',
      disabled: false,
      style: { setProperty() {}, removeProperty() {} },
      className: '',
      classList: {
        add() {},
        remove() {},
        toggle() {}
      },
      children: [],
      appendChild(child) {
        this.children.push(child);
        if (child && child.id) elementsById.set(child.id, child);
        return child;
      },
      remove() {},
      addEventListener() {},
      removeEventListener() {},
      setAttribute() {},
      getAttribute() {
        return null;
      },
      removeAttribute() {},
      querySelector(sel) {
        if (sel && sel.startsWith('#')) {
          const targetId = sel.slice(1);
          if (!elementsById.has(targetId)) elementsById.set(targetId, makeEl('div', targetId));
          return elementsById.get(targetId);
        }
        return makeEl('div');
      },
      querySelectorAll() {
        return [];
      },
      focus() {}
    };
    return el;
  };

  const appEl = makeEl('div', 'app');
  const toastEl = makeEl('div', 'toastContainer');
  const bodyEl = makeEl('body', '');
  elementsById.set('app', appEl);
  elementsById.set('toastContainer', toastEl);

  return {
    body: bodyEl,
    documentElement: makeEl('html'),
    getElementById(id) {
      return elementsById.get(id) || null;
    },
    createElement(tag) {
      return makeEl(tag);
    },
    querySelector(sel) {
      if (sel && sel.startsWith('#')) return elementsById.get(sel.slice(1)) || null;
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {}
  };
}

function createClientHarness({ online = true, fetchImpl = null, preSeedLocalStorage = null } = {}) {
  const localStorage = createWebStorageMock();
  const sessionStorage = createWebStorageMock();
  if (preSeedLocalStorage) {
    for (const [k, v] of Object.entries(preSeedLocalStorage)) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }

  const fetchCalls = [];
  let activeFetch =
    fetchImpl ||
    (async () => ({
      ok: true,
      json: async () => ({ ok: true })
    }));

  const navigatorObj = { onLine: online };
  const documentObj = createDomStub();

  const ctx = {
    localStorage,
    sessionStorage,
    navigator: navigatorObj,
    document: documentObj,
    crypto: webcrypto,
    TextEncoder,
    TextDecoder,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    location: { hash: '', href: 'http://localhost/' },
    console: { log() {}, info() {}, warn() {}, error() {} },
    fetch: async (url, opts) => {
      fetchCalls.push({ url, opts });
      return activeFetch(url, opts);
    },
    updateSyncStatusPill: () => {},
    render: () => {},
    renderMain: () => {},
    showToast: () => {},
    applyTheme: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {}
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.global = ctx;
  ctx.globalThis = ctx;

  vm.createContext(ctx);
  for (const relPath of CLIENT_CORE_FILES) {
    const code = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
    vm.runInContext(code, ctx, { filename: relPath });
  }
  ctx.state = vm.runInContext('state', ctx);
  ctx.DEFAULT_API_URL = vm.runInContext('DEFAULT_API_URL', ctx);
  ctx.ALLOWED_API_URLS = vm.runInContext('ALLOWED_API_URLS', ctx);

  return {
    ctx,
    localStorage,
    sessionStorage,
    navigator: navigatorObj,
    document: documentObj,
    fetchCalls,
    setFetch(fn) {
      activeFetch = fn;
    },
    setOnline(val) {
      navigatorObj.onLine = Boolean(val);
    }
  };
}

function createGasHarness(seedSheets = {}) {
  const sheets = new Map();
  const cacheMap = new Map();
  const propsMap = new Map();

  function cloneRow(row) {
    return row.slice();
  }

  function makeSheet(name, initialMatrix = []) {
    const data = initialMatrix.map(cloneRow);
    const sh = {
      getName: () => name,
      getLastRow: () => data.length,
      getLastColumn: () => (data.length > 0 ? data[0].length : 0),
      appendRow(row) {
        data.push(cloneRow(row));
      },
      clearContents() {
        data.length = 0;
      },
      deleteRow(rowNum1Based) {
        const idx = rowNum1Based - 1;
        if (idx >= 0 && idx < data.length) data.splice(idx, 1);
      },
      getDataRange() {
        return {
          getValues: () => data.map(cloneRow)
        };
      },
      getRange(row1Based, col1Based, numRows = 1, numCols = 1) {
        return {
          getValues() {
            const out = [];
            for (let r = 0; r < numRows; r++) {
              const rowIdx = row1Based - 1 + r;
              const srcRow = data[rowIdx] || [];
              const slice = [];
              for (let c = 0; c < numCols; c++) {
                const val = srcRow[col1Based - 1 + c];
                slice.push(val === undefined ? '' : val);
              }
              out.push(slice);
            }
            return out;
          },
          setValue(val) {
            const rIdx = row1Based - 1;
            const cIdx = col1Based - 1;
            while (data.length <= rIdx) data.push([]);
            while (data[rIdx].length <= cIdx) data[rIdx].push('');
            data[rIdx][cIdx] = val;
          },
          setValues(matrix) {
            for (let r = 0; r < matrix.length; r++) {
              const rIdx = row1Based - 1 + r;
              while (data.length <= rIdx) data.push([]);
              for (let c = 0; c < matrix[r].length; c++) {
                const cIdx = col1Based - 1 + c;
                while (data[rIdx].length <= cIdx) data[rIdx].push('');
                data[rIdx][cIdx] = matrix[r][c];
              }
            }
          }
        };
      },
      _rawData: data
    };
    return sh;
  }

  for (const [name, matrix] of Object.entries(seedSheets)) {
    sheets.set(name, makeSheet(name, matrix));
  }

  const spreadsheet = {
    getId: () => 'mock_spreadsheet_id',
    getName: () => 'microERP_Test',
    getSheetByName: (name) => sheets.get(name) || null,
    insertSheet(name) {
      const sh = makeSheet(name, []);
      sheets.set(name, sh);
      return sh;
    }
  };

  const scriptCache = {
    get: (k) => (cacheMap.has(k) ? cacheMap.get(k) : null),
    put: (k, v) => {
      cacheMap.set(k, String(v));
    },
    remove: (k) => {
      cacheMap.delete(k);
    }
  };

  const scriptProperties = {
    getProperty: (k) => (propsMap.has(k) ? propsMap.get(k) : null),
    setProperty: (k, v) => {
      propsMap.set(k, String(v));
    },
    deleteProperty: (k) => {
      propsMap.delete(k);
    },
    getProperties: () => Object.fromEntries(propsMap.entries())
  };

  const driveFiles = new Map();
  const uploadedDriveFiles = [];
  let driveSeq = 0;

  function makeDriveFileRecord({
    id,
    name = 'file.dat',
    mimeType = 'application/octet-stream',
    bytes = [],
    parents = [],
    description = '',
    sharingAccess = null,
    sharingPermission = null
  }) {
    const rec = {
      id,
      name,
      mimeType,
      bytes,
      parents,
      description,
      sharingAccess,
      sharingPermission,
      trashed: false,
      getId: () => rec.id,
      getName: () => rec.name,
      getDateCreated: () => new Date(),
      getDownloadUrl: () => `https://drive.google.com/uc?export=download&id=${rec.id}`,
      getDescription: () => rec.description,
      setDescription: (d) => {
        rec.description = String(d || '');
      },
      setSharing: (access, perm) => {
        rec.sharingAccess = access;
        rec.sharingPermission = perm;
      },
      getParents: () => {
        let idx = 0;
        return {
          hasNext: () => idx < rec.parents.length,
          next: () => rec.parents[idx++]
        };
      },
      makeCopy: () => ({ getId: () => 'backup_copy_1' }),
      setTrashed: (val) => {
        rec.trashed = Boolean(val);
      }
    };
    driveFiles.set(id, rec);
    return rec;
  }

  function seedDriveFile(opts) {
    return makeDriveFileRecord(opts);
  }

  const mockDriveFile = {
    getId: () => 'backup_file_1',
    getDateCreated: () => new Date(),
    makeCopy: () => ({ getId: () => 'backup_copy_1' }),
    setTrashed: () => {}
  };
  const mockFolder = {
    getId: () => 'folder_microerp_photos',
    getName: () => 'microERP_Device_Photos',
    getFiles: () => ({ hasNext: () => false }),
    createFile: (blob) => {
      driveSeq += 1;
      const rec = makeDriveFileRecord({
        id: `drive_photo_${driveSeq}`,
        name: (blob && blob.name) || `photo_${driveSeq}`,
        mimeType: (blob && blob.contentType) || 'application/octet-stream',
        bytes: (blob && blob.bytes) || [],
        parents: [mockFolder]
      });
      uploadedDriveFiles.push(rec);
      return rec;
    }
  };

  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet },
    CacheService: { getScriptCache: () => scriptCache },
    PropertiesService: { getScriptProperties: () => scriptProperties },
    LockService: {
      getScriptLock: () => ({
        waitLock() {},
        releaseLock() {}
      })
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (str) => ({
        setMimeType() {
          return this;
        },
        getContent: () => str
      })
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_alg, str) => {
        const buf = crypto.createHash('sha256').update(String(str), 'utf8').digest();
        return Array.from(buf, (b) => (b > 127 ? b - 256 : b));
      },
      formatDate: () => '2026-11-28_00-00',
      base64Decode: (b64) => Array.from(Buffer.from(b64, 'base64')),
      newBlob: (bytes, contentType, name) => ({ bytes, contentType, name })
    },
    DriveApp: {
      Access: { PRIVATE: 'PRIVATE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { NONE: 'NONE', VIEW: 'VIEW', EDIT: 'EDIT' },
      getFileById: (id) => driveFiles.get(id) || mockDriveFile,
      getFoldersByName: () => {
        let yielded = false;
        return {
          hasNext: () => !yielded,
          next: () => {
            yielded = true;
            return mockFolder;
          }
        };
      },
      createFolder: () => mockFolder
    },
    Session: {
      getScriptTimeZone: () => 'GMT+3',
      getActiveUser: () => ({ getEmail: () => 'admin@example.com' })
    },
    ScriptApp: {
      getProjectTriggers: () => [],
      newTrigger: () => ({
        timeBased: () => ({
          everyDays: () => ({
            atHour: () => ({ create: () => {} })
          })
        })
      }),
      deleteTrigger: () => {}
    },
    HtmlService: {
      createHtmlOutput: (s) => ({ setTitle: () => ({ setXFrameOptionsMode: () => s }) }),
      XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' }
    },
    console: { log() {}, info() {}, warn() {}, error() {} },
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    Error
  };

  vm.createContext(ctx);
  vm.runInContext(BACKEND_CODE, ctx, { filename: 'GoogleAppsScript_Backend.gs.txt' });
  ctx.ALLOWED_HEADERS = vm.runInContext('ALLOWED_HEADERS', ctx);
  for (const [sheetName, headers] of Object.entries(ctx.ALLOWED_HEADERS)) {
    if (!sheets.has(sheetName)) {
      sheets.set(sheetName, makeSheet(sheetName, [headers]));
    }
  }

  function callPost(body) {
    const res = ctx.doPost({ postData: { contents: JSON.stringify(body) } });
    return JSON.parse(res.getContent());
  }

  function callGet(parameter) {
    const res = ctx.doGet({ parameter });
    return JSON.parse(res.getContent());
  }

  function seedUser({
    id,
    name,
    password,
    role = 'cashier',
    sections = '',
    superuser = false,
    salary = 0,
    purchasesCreditLimit = 0,
    legacySha256 = false
  }) {
    let sh = spreadsheet.getSheetByName('Users');
    if (!sh) {
      sh = spreadsheet.insertSheet('Users');
      sh.appendRow(ctx.ALLOWED_HEADERS.Users);
    }
    const salt = legacySha256 ? '' : ctx.generateSalt();
    const storedHash = legacySha256
      ? ctx.hashPassword(password)
      : ctx.hashPasswordIterated(password, salt);
    sh.appendRow([
      id,
      name,
      storedHash,
      salt,
      role,
      sections,
      superuser,
      '',
      salary,
      purchasesCreditLimit
    ]);
    return { storedHash, salt };
  }

  function readRows(sheetName) {
    return ctx.getAllRows(sheetName);
  }

  return {
    ctx,
    sheets,
    cacheMap,
    propsMap,
    driveFiles,
    uploadedDriveFiles,
    mockFolder,
    seedDriveFile,
    callPost,
    callGet,
    seedUser,
    readRows
  };
}

describe('Security Audit Remediation Regression Suite (15 Confirmed Findings)', () => {
  describe('1. Supervisor PIN Hardcoded Backdoor & Emergency Bootstrap Removal', () => {
    it('rejects "admin" and "123456" online when server returns 401 and offline against salted vault', async () => {
      const harness = createClientHarness({
        online: true,
        fetchImpl: async () => ({
          ok: false,
          json: async () => ({ ok: false, valid: false, error: 'كلمة مرور المشرف غير صحيحة', statusCode: 401 })
        })
      });

      const realAdminCreds = await FinanceEngine.hashPasswordWithSalt('StrongAdmin#909');
      harness.ctx.saveAuthVault({
        realadmin: {
          name: 'RealAdmin',
          role: 'admin',
          superuser: true,
          hash: realAdminCreds.hash,
          salt: realAdminCreds.salt
        }
      });

      // Online: server 401 must fail closed without falling back to vault or hardcoded pins
      expect(await harness.ctx.verifySupervisorPin('admin')).toBeNull();
      expect(await harness.ctx.verifySupervisorPin('123456')).toBeNull();
      expect(await harness.ctx.verifySupervisorPin('StrongAdmin#909')).toBeNull();

      // Offline: hardcoded default passwords must still fail; real salted admin password passes
      harness.setOnline(false);
      expect(await harness.ctx.verifySupervisorPin('admin')).toBeNull();
      expect(await harness.ctx.verifySupervisorPin('123456')).toBeNull();
      expect(await harness.ctx.verifySupervisorPin('StrongAdmin#909')).toBe('RealAdmin');
    });

    it('permanently disables checkEmergencyAdminBootstrap in 09-finance-engine.js', () => {
      expect(FinanceEngine.checkEmergencyAdminBootstrap('admin', 'admin')).toBeNull();
      expect(FinanceEngine.checkEmergencyAdminBootstrap('admin', '123456')).toBeNull();
      expect(FinanceEngine.checkEmergencyAdminBootstrap('ADMIN', 'admin')).toBeNull();
    });
  });

  describe('2. Online Login Fails Closed on Server 401/429 Rejections (isServerError)', () => {
    it('does not fall back to microerp_auth_vault when backend rejects login with 401 or 429', async () => {
      const harness = createClientHarness({ online: true });
      const creds = await FinanceEngine.hashPasswordWithSalt('OldPass!123');
      harness.ctx.saveAuthVault({
        cashier1: {
          name: 'cashier1',
          role: 'admin',
          superuser: true,
          sections: 'pos,audit',
          hash: creds.hash,
          salt: creds.salt
        }
      });

      harness.setFetch(async () => ({
        ok: false,
        json: async () => ({ error: 'بيانات الدخول غير صحيحة', statusCode: 401 })
      }));
      await expect(harness.ctx.loginRemote('cashier1', 'OldPass!123')).rejects.toMatchObject({
        isServerError: true,
        statusCode: 401
      });

      harness.setFetch(async () => ({
        ok: false,
        json: async () => ({ error: 'تم تجاوز عدد محاولات الدخول المسموح', statusCode: 429 })
      }));
      await expect(harness.ctx.loginRemote('cashier1', 'OldPass!123')).rejects.toMatchObject({
        isServerError: true,
        statusCode: 429
      });
    });
  });

  describe('3. No serverHash Persistence, Disabled trySilentReauth, and Backend verifyPassword Raw-Hash Rejection', () => {
    it('loginRemote and saveUserRemote never store serverHash in vault, and trySilentReauth returns false', async () => {
      const harness = createClientHarness({
        online: true,
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({
            ok: true,
            name: 'cashier1',
            role: 'cashier',
            superuser: false,
            sections: 'pos',
            sessionToken: 'server_tok_12345678901234567890'
          })
        })
      });

      await harness.ctx.loginRemote('cashier1', 'CashierSecret!99');
      harness.ctx.state.user = { name: 'admin', role: 'admin', superuser: true };
      await harness.ctx.saveUserRemote({
        ID: 'u2',
        Name: 'admin2',
        Password: 'AdminSecret!88',
        Role: 'admin',
        Superuser: true,
        Sections: 'pos,users'
      });

      const rawVault = JSON.parse(harness.localStorage.getItem('microerp_auth_vault'));
      expect(rawVault.cashier1).toBeDefined();
      expect(rawVault.cashier1.serverHash).toBeUndefined();
      expect(rawVault.cashier1._cred).toBeUndefined();
      expect(rawVault.cashier1.salt).toBeTruthy();
      expect(rawVault.cashier1.hash).toBeTruthy();

      expect(rawVault.admin2).toBeDefined();
      expect(rawVault.admin2.serverHash).toBeUndefined();
      expect(rawVault.admin2._cred).toBeUndefined();

      const callsBeforeReauth = harness.fetchCalls.length;
      const renewed = await harness.ctx.trySilentReauth();
      expect(renewed).toBe(false);
      expect(harness.fetchCalls.length).toBe(callsBeforeReauth);
    });

    it('backend verifyPassword and login reject raw PBKDF2 hash and raw 64-hex legacy SHA-256 hash', () => {
      const gas = createGasHarness();
      const pbkdf2 = gas.seedUser({
        id: 'u_pbkdf2',
        name: 'pbkdf2_admin',
        password: 'RealPassword#1',
        role: 'admin',
        superuser: true
      });
      const legacy = gas.seedUser({
        id: 'u_legacy',
        name: 'legacy_admin',
        password: 'LegacyPassword#2',
        role: 'admin',
        superuser: true,
        legacySha256: true
      });

      expect(gas.ctx.verifyPassword(pbkdf2.storedHash, pbkdf2.storedHash, pbkdf2.salt)).toBe(false);
      expect(gas.ctx.verifyPassword('RealPassword#1', pbkdf2.storedHash, pbkdf2.salt)).toBe(true);

      expect(gas.ctx.verifyPassword(legacy.storedHash, legacy.storedHash, '')).toBe(false);
      expect(gas.ctx.verifyPassword('LegacyPassword#2', legacy.storedHash, '')).toBe(true);

      const res1 = gas.callPost({ action: 'login', name: 'pbkdf2_admin', password: pbkdf2.storedHash });
      expect(res1.statusCode).toBe(401);
      const res2 = gas.callPost({ action: 'login', name: 'legacy_admin', password: legacy.storedHash });
      expect(res2.statusCode).toBe(401);
    });
  });

  describe('4. Complete Logout Storage & State Cleanup', () => {
    it('clears session, token, auth vault, Gemini API key, and all microerp_cache_* keys', () => {
      const harness = createClientHarness({
        online: false,
        preSeedLocalStorage: {
          microerp_session: JSON.stringify({ name: 'admin', role: 'admin' }),
          microerp_session_token: 'tok_12345678901234567890',
          microerp_auth_vault: JSON.stringify({ admin: { hash: 'abc', salt: 'def' } }),
          microtech_gemini_api_key: 'AIzaSy_DUMMY_KEY',
          microerp_cache_settings: JSON.stringify({ data: { shopName: 'X' } }),
          microerp_cache_receipts: JSON.stringify({ data: [{ receiptNumber: 'MT-2026-0001' }] }),
          microerp_cache_getBootstrapData: JSON.stringify({ data: { ok: true } }),
          microerp_cache_users: JSON.stringify({ data: [{ Name: 'admin' }] })
        }
      });
      harness.sessionStorage.setItem('microerp_session', '{"name":"admin"}');
      harness.sessionStorage.setItem('microerp_session_token', 'tok_12345678901234567890');
      harness.sessionStorage.setItem('microtech_gemini_api_key', 'AIzaSy_DUMMY_KEY');

      harness.ctx.state.user = { name: 'admin', role: 'admin' };
      harness.ctx.state.sessionToken = 'tok_12345678901234567890';
      harness.ctx.state.settings = { gemini: { apiKey: 'AIzaSy_DUMMY_KEY' } };
      harness.ctx.state.receipts = [{ id: 'rec_1' }];

      harness.ctx.logout();

      expect(harness.localStorage.getItem('microerp_session')).toBeNull();
      expect(harness.sessionStorage.getItem('microerp_session')).toBeNull();
      expect(harness.localStorage.getItem('microerp_session_token')).toBeNull();
      expect(harness.sessionStorage.getItem('microerp_session_token')).toBeNull();
      expect(harness.localStorage.getItem('microerp_auth_vault')).toBeNull();
      expect(harness.localStorage.getItem('microtech_gemini_api_key')).toBeNull();
      expect(harness.sessionStorage.getItem('microtech_gemini_api_key')).toBeNull();
      expect(harness.localStorage.getItem('microerp_cache_settings')).toBeNull();
      expect(harness.localStorage.getItem('microerp_cache_receipts')).toBeNull();
      expect(harness.localStorage.getItem('microerp_cache_getBootstrapData')).toBeNull();
      expect(harness.localStorage.getItem('microerp_cache_users')).toBeNull();

      expect(harness.ctx.state.user).toBeNull();
      expect(harness.ctx.state.sessionToken).toBeNull();
      expect(harness.ctx.state.settings).toEqual({});
      expect(harness.ctx.state.receipts).toEqual([]);
    });
  });

  describe('5. Login Screen API Override Removal & Pinned API URL', () => {
    it('removes #loginApiSettingsBtn and openApiSettingsModal from 19-login.js and pins getApiUrl to ALLOWED_API_URLS', () => {
      const loginJs = fs.readFileSync(path.join(ROOT_DIR, 'app-modular/js/modules/19-login.js'), 'utf8');
      expect(loginJs).not.toContain('loginApiSettingsBtn');
      expect(loginJs).not.toContain('openApiSettingsModal');

      const harness = createClientHarness({
        preSeedLocalStorage: {
          microerp_api_url: 'https://script.google.com/macros/s/AKfycb_ATTACKER_EVIL/exec'
        }
      });

      const html = harness.ctx.loginScreen();
      expect(html).not.toContain('loginApiSettingsBtn');

      const url = harness.ctx.getApiUrl();
      expect(harness.ctx.DEFAULT_API_URL).toBe(
        'https://script.google.com/macros/s/AKfycbzSJpD2jKfkitaYOezTzLU_ejcxpSR6zmB-F-Axd9d3Rb22v4JPSkbfdMIzx08huKu0/exec'
      );
      expect(url).toBe(harness.ctx.DEFAULT_API_URL);
      expect(harness.ctx.ALLOWED_API_URLS).toEqual([harness.ctx.DEFAULT_API_URL]);
      expect(harness.localStorage.getItem('microerp_api_url')).toBeNull();
    });
  });

  describe('6. Gemini API Key Stripped from Caches & Never Queued Offline', () => {
    it('scrubs apiKey in sanitizeSettingsForCache, setCache, loadSettings, and saveSettingRemote without offline queueing', async () => {
      const harness = createClientHarness({ online: true });
      const secretKey = 'AIzaSy_AUDIT_SECRET_KEY_0000';

      const sanitizedObj = harness.ctx.sanitizeSettingsForCache({
        shopName: 'Shop',
        gemini: { apiKey: secretKey, model: 'gemini-2.0-flash' }
      });
      expect(sanitizedObj.gemini.apiKey).toBeUndefined();
      expect(sanitizedObj.gemini.model).toBe('gemini-2.0-flash');

      const sanitizedStr = harness.ctx.sanitizeSettingsForCache({
        gemini: JSON.stringify({ apiKey: secretKey, model: 'gemini-2.0-flash' })
      });
      expect(JSON.parse(sanitizedStr.gemini).apiKey).toBeUndefined();

      harness.ctx.setCache('getBootstrapData', {
        ok: true,
        settings: { gemini: JSON.stringify({ apiKey: secretKey, enabled: true }) }
      });
      const cachedBoot = harness.localStorage.getItem('microerp_cache_getBootstrapData');
      expect(cachedBoot).not.toContain(secretKey);

      // Admin saves gemini while offline -> must throw (via apiPostDirect) and NOT enter sync queue or cache
      harness.setOnline(false);
      await expect(
        harness.ctx.saveSettingRemote('gemini', JSON.stringify({ apiKey: secretKey, enabled: true }))
      ).rejects.toThrow();
      expect(harness.localStorage.getItem('microerp_cache_settings')).not.toContain(secretKey);
      expect(harness.ctx.getSyncQueue()).toHaveLength(0);
      expect(harness.ctx.addToSyncQueue('saveSetting', { key: 'gemini', value: secretKey })).toBe(false);
      expect(harness.ctx.getSyncQueue()).toHaveLength(0);

      // Non-admin loadSettings omits 'gemini' -> stale state.settings.gemini is deleted
      harness.setOnline(true);
      harness.ctx.state.settings.gemini = JSON.stringify({ apiKey: secretKey });
      harness.setFetch(async () => ({
        ok: true,
        json: async () => ({ shopName: 'NonAdminView' })
      }));
      const loaded = await harness.ctx.loadSettings();
      expect(loaded.gemini).toBeUndefined();
      expect(harness.localStorage.getItem('microerp_cache_settings')).not.toContain(secretKey);
    });
  });

  describe('7. Backend Paid Invoice Step-Up Authorization & Anti-Replay', () => {
    let gas;
    let cashierTok;

    beforeEach(() => {
      gas = createGasHarness({
        Invoices: [
          ['ID', 'InvoiceNumber', 'Type', 'Date', 'DueDate', 'CustomerName', 'CustomerPhone', 'CustomerTaxNumber', 'CustomerAddress', 'ItemsSummary', 'ItemsJSON', 'Subtotal', 'TaxPercent', 'TaxAmount', 'IsTaxInclusive', 'Discount', 'Total', 'AmountPaid', 'Remaining', 'Status', 'PaymentMethod', 'ReferenceType', 'ReferenceID', 'Notes', 'By'],
          ['inv_1', 'INV-2026-0001', '', '2026-11-01', '2026-11-01', 'Cust1', '', '', '', 'SSD', '[{"Name":"SSD","Qty":1,"Price":500}]', 500, 0, 0, false, 0, 500, 500, 0, 'مدفوعة', 'نقدي', '', '', '', 'admin1']
        ]
      });
      gas.seedUser({ id: 'u1', name: 'admin1', password: 'AdminPass#1', role: 'admin', superuser: true });
      gas.seedUser({ id: 'u2', name: 'cashier1', password: 'CashPass#1', role: 'cashier', sections: 'pos,invoices' });
      gas.seedUser({ id: 'u3', name: 'cashier2', password: 'CashPass#2', role: 'cashier', sections: 'pos,invoices' });

      cashierTok = gas.callPost({ action: 'login', name: 'cashier1', password: 'CashPass#1' }).sessionToken;
    });

    it('rejects forged body.supervisorAuth and binds supervisorAuthToken to actor, action, invId, and single-use', () => {
      expect(gas.ctx.verifyAdminRole({ supervisorAuth: 'admin1' }, { role: 'cashier', superuser: false })).toBe(false);

      // Forged body.supervisorAuth must fail closed with 403
      const forgedRes = gas.callPost({
        action: 'saveInvoice',
        sessionToken: cashierTok,
        supervisorAuth: 'forged_admin',
        data: {
          ID: 'inv_1',
          InvoiceNumber: 'INV-2026-0001',
          CustomerName: 'Cust1',
          ItemsJSON: '[{"Name":"SSD","Qty":1,"Price":1}]',
          Subtotal: 1,
          Total: 1,
          AmountPaid: 500,
          Remaining: 0
        }
      });
      expect(forgedRes.statusCode).toBe(403);

      // Step-up token bound to wrong targetId ('inv_OTHER') must be rejected for 'inv_1'
      const wrongTargetPin = gas.callPost({
        action: 'verifySupervisorPin',
        sessionToken: cashierTok,
        pin: 'AdminPass#1',
        targetAction: 'saveInvoice',
        targetId: 'inv_OTHER'
      });
      expect(wrongTargetPin.valid).toBe(true);
      const wrongTargetSave = gas.callPost({
        action: 'saveInvoice',
        sessionToken: cashierTok,
        supervisorAuthToken: wrongTargetPin.supervisorAuthToken,
        data: {
          ID: 'inv_1',
          InvoiceNumber: 'INV-2026-0001',
          CustomerName: 'Cust1',
          ItemsJSON: '[{"Name":"SSD","Qty":1,"Price":1}]',
          Subtotal: 1,
          Total: 1,
          AmountPaid: 500,
          Remaining: 0
        }
      });
      expect(wrongTargetSave.statusCode).toBe(403);

      // Step-up token issued for cashier2 must be rejected when used by cashier1
      const cashier2Tok = gas.callPost({ action: 'login', name: 'cashier2', password: 'CashPass#2' }).sessionToken;
      const otherActorPin = gas.callPost({
        action: 'verifySupervisorPin',
        sessionToken: cashier2Tok,
        pin: 'AdminPass#1',
        targetAction: 'saveInvoice',
        targetId: 'inv_1'
      });
      const wrongActorSave = gas.callPost({
        action: 'saveInvoice',
        sessionToken: cashierTok,
        supervisorAuthToken: otherActorPin.supervisorAuthToken,
        data: {
          ID: 'inv_1',
          InvoiceNumber: 'INV-2026-0001',
          CustomerName: 'Cust1',
          ItemsJSON: '[{"Name":"SSD","Qty":1,"Price":1}]',
          Subtotal: 1,
          Total: 1,
          AmountPaid: 500,
          Remaining: 0
        }
      });
      expect(wrongActorSave.statusCode).toBe(403);

      // Valid bound token succeeds once and fails on replay
      const validPin = gas.callPost({
        action: 'verifySupervisorPin',
        sessionToken: cashierTok,
        pin: 'AdminPass#1',
        targetAction: 'saveInvoice',
        targetId: 'inv_1'
      });
      expect(validPin.supervisorAuthToken).toBeTruthy();

      const okRes = gas.callPost({
        action: 'saveInvoice',
        sessionToken: cashierTok,
        supervisorAuthToken: validPin.supervisorAuthToken,
        data: {
          ID: 'inv_1',
          InvoiceNumber: 'INV-2026-0001',
          CustomerName: 'Cust1',
          ItemsJSON: '[{"Name":"SSD","Qty":1,"Price":450}]',
          Subtotal: 450,
          Total: 450,
          AmountPaid: 450,
          Remaining: 0
        }
      });
      expect(okRes.ok).toBe(true);

      const replayRes = gas.callPost({
        action: 'saveInvoice',
        sessionToken: cashierTok,
        supervisorAuthToken: validPin.supervisorAuthToken,
        data: {
          ID: 'inv_1',
          InvoiceNumber: 'INV-2026-0001',
          CustomerName: 'Cust1',
          ItemsJSON: '[{"Name":"SSD","Qty":1,"Price":10}]',
          Subtotal: 10,
          Total: 10,
          AmountPaid: 10,
          Remaining: 0
        }
      });
      expect(replayRes.statusCode).toBe(403);
    });
  });

  describe('8. Immediate Session Revocation on saveUser & deleteUser via authVersion', () => {
    it('immediately invalidates active sessionTokens when a user is demoted or deleted', () => {
      const gas = createGasHarness({
        Receipts: [
          ['ID', 'ReceiptNumber', 'TrackToken', 'Date', 'CustomerName', 'Cost'],
          ['rec_1', 'MT-2026-0001', 'tok_1234567890123456', '2026-11-01', 'Cust', 100]
        ]
      });
      gas.seedUser({ id: 'u1', name: 'admin1', password: 'Pass1#Strong', role: 'admin', superuser: true });
      gas.seedUser({ id: 'u2', name: 'admin2', password: 'Pass2#Strong', role: 'admin', superuser: true });

      const adm1Tok = gas.callPost({ action: 'login', name: 'admin1', password: 'Pass1#Strong' }).sessionToken;
      const adm2Tok = gas.callPost({ action: 'login', name: 'admin2', password: 'Pass2#Strong' }).sessionToken;

      expect(gas.callGet({ action: 'getAuditLog', sessionToken: adm2Tok }).ok).toBe(true);

      // Demote admin2 via saveUser -> old adm2Tok must immediately become invalid (401)
      const saveRes = gas.callPost({
        action: 'saveUser',
        sessionToken: adm1Tok,
        data: { ID: 'u2', Name: 'admin2', Role: 'cashier', Superuser: false, Sections: 'pos' }
      });
      expect(saveRes.ok).toBe(true);
      expect(gas.ctx.getSession(adm2Tok)).toBeNull();
      expect(gas.callGet({ action: 'getAuditLog', sessionToken: adm2Tok }).statusCode).toBe(401);

      // Re-login admin2, then deleteUser -> new token must immediately be revoked (401)
      const adm2Tok2 = gas.callPost({ action: 'login', name: 'admin2', password: 'Pass2#Strong' }).sessionToken;
      expect(adm2Tok2).toBeTruthy();

      const delRes = gas.callPost({ action: 'deleteUser', sessionToken: adm1Tok, id: 'u2' });
      expect(delRes.ok).toBe(true);
      expect(gas.ctx.getSession(adm2Tok2)).toBeNull();
      expect(gas.callPost({ action: 'deleteReceipt', sessionToken: adm2Tok2, id: 'rec_1' }).statusCode).toBe(401);
      expect(gas.readRows('Receipts')).toHaveLength(1);
    });
  });

  describe('9. Public Tracking Enumeration, Rate-Limit Bypass, Unauthenticated Sync, & Offline Scrubbing', () => {
    it('backend rejects sequential MT-YYYY-NNNN lookup, omits trackToken/faultNotes, and rate-limits ignoring rotating sessionToken', () => {
      const gas = createGasHarness({
        Receipts: [
          ['ID', 'ReceiptNumber', 'TrackToken', 'Date', 'CustomerName', 'Category', 'Brand', 'Model', 'Faults', 'FaultNotes', 'Status', 'Cost', 'Deposit', 'Refunded', 'Paid', 'DeliveryDate'],
          ['rec_1', 'MT-2026-0001', 'SECRET20CHARTOKEN123', '2026-11-01', 'أحمد محمد', 'لابتوب', 'Dell', 'XPS', 'لا يعمل', 'ملاحظة داخلية حساسة', 'قيد الفحص', 1500, 500, 0, false, '2026-11-05']
        ]
      });

      // Sequential lookup rejected on GET and POST
      const seqGet = gas.callGet({ action: 'trackReceipt', r: 'MT-2026-0001' });
      expect(seqGet.found).not.toBe(true);
      expect(seqGet.statusCode).toBe(400);

      const seqPost = gas.callPost({ action: 'trackReceipt', r: 'MT-2026-0001' });
      expect(seqPost.found).not.toBe(true);
      expect(seqPost.statusCode).toBe(400);

      // Valid TrackToken succeeds without disclosing trackToken or faultNotes
      const tokRes = gas.callGet({ action: 'trackReceipt', t: 'SECRET20CHARTOKEN123' });
      expect(tokRes.found).toBe(true);
      expect(tokRes.receipt.receiptNumber).toBe('MT-2026-0001');
      expect(tokRes.receipt.trackToken).toBeUndefined();
      expect(tokRes.receipt.faultNotes).toBeUndefined();
      expect(tokRes.receipt.customer.name).toBe('أحمد ***');

      // Rotating sessionToken params cannot bypass the 60/min public_track_get bucket
      let blockedCount = 0;
      for (let i = 0; i < 65; i++) {
        const r = gas.callGet({
          action: 'trackReceipt',
          t: 'SECRET20CHARTOKEN123',
          sessionToken: 'rotating_fake_tok_' + i
        });
        if (r.statusCode === 429) blockedCount++;
      }
      expect(blockedCount).toBeGreaterThan(0);
    });

    it('client syncMissingReceiptsFromCloud requires state.user and offline renderPublicTrackingPortal scrubs device passwords & masks customer name', async () => {
      const harness = createClientHarness({
        online: true,
        preSeedLocalStorage: {
          microerp_cache_receipts: JSON.stringify({
            _cacheTimestamp: Date.now(),
            data: [
              {
                id: 'rec_1',
                receiptNumber: 'MT-2026-0001',
                trackToken: 'SECRET20CHARTOKEN123',
                password: 'ROOT_PASS_99',
                customer: { name: 'أحمد محمد علي', phone: '01012345678' },
                device: { category: 'لابتوب', brand: 'Dell', model: 'XPS', password: 'BIOS_PASS_77' },
                devices: [
                  { category: 'لابتوب', brand: 'Dell', model: 'XPS', password: 'DEV0_PASS_11', passcode: 'PIN_00' },
                  { category: 'هاتف', brand: 'Apple', model: '15', password: 'DEV1_PASS_22' }
                ],
                partsList: [{ name: 'شاشة أصلية', cost: 400 }],
                partsCost: 400,
                cost: 1500,
                deposit: 500,
                status: 'قيد الفحص'
              }
            ]
          })
        }
      });

      // Unauthenticated: syncMissingReceiptsFromCloud must do 0 network requests
      harness.ctx.state.user = null;
      const count = await harness.ctx.syncMissingReceiptsFromCloud();
      expect(count).toBe(0);
      expect(harness.fetchCalls).toHaveLength(0);

      // Offline public tracking portal must scrub passwords and mask customer name
      harness.setOnline(false);
      await harness.ctx.renderPublicTrackingPortal('MT-2026-0001');
      const renderedHtml = harness.document.getElementById('app').innerHTML;
      expect(renderedHtml).not.toContain('أحمد محمد علي');
      expect(renderedHtml).not.toContain('01012345678');
      expect(renderedHtml).not.toContain('ROOT_PASS_99');
      expect(renderedHtml).not.toContain('BIOS_PASS_77');
      expect(renderedHtml).not.toContain('DEV0_PASS_11');
      expect(renderedHtml).not.toContain('DEV1_PASS_22');
      expect(renderedHtml).not.toContain('شاشة أصلية');
    });
  });

  describe('10. Backend Role/Section Read Gating & Receipt Column Redaction', () => {
    it('enforces role/section checks on getBootstrapData and individual read getters, redacting Receipts.Password & PartsCost', () => {
      const gas = createGasHarness({
        Receipts: [
          ['ID', 'ReceiptNumber', 'TrackToken', 'CustomerName', 'CustomerPhone', 'Password', 'PartsCost', 'Cost'],
          ['rec_1', 'MT-2026-0001', 'tok_1234567890123456', 'Ali', '01012345678', 'BiosPin#99', 400, 1200]
        ],
        Customers: [['Name', 'Phone', 'Debt'], ['Ali', '01012345678', 200]],
        Sales: [['ID', 'Total', 'CustomerPhone'], ['sale_1', 1800, '01122334455']],
        Invoices: [['ID', 'InvoiceNumber', 'CustomerTaxNumber', 'Total'], ['inv_1', 'INV-1', '999-888', 12000]],
        Sites: [['ID', 'SiteName', 'Coordinates'], ['site_1', 'HQ', '30.04,31.23']],
        MaintenanceContracts: [['ID', 'AnnualValue'], ['mc_1', 18000]],
        Purchases: [['ID', 'Total'], ['pur_1', 5000]],
        EmployeeAdvances: [['ID', 'EmployeeName', 'Amount'], ['adv_1', 'Tech', 1000]]
      });

      gas.seedUser({ id: 'u_adm', name: 'admin1', password: 'PassAdmin#1', role: 'admin', superuser: true });
      gas.seedUser({ id: 'u_cash', name: 'cashier1', password: 'PassCash#1', role: 'cashier', sections: 'pos,cashdrawer' });
      gas.seedUser({ id: 'u_tech', name: 'tech1', password: 'PassTech#1', role: 'technician', sections: 'maintenance' });
      gas.seedUser({ id: 'u_acc', name: 'acc1', password: 'PassAcc#1', role: 'accountant', sections: 'daily,cashdrawer,invoices,finance,inventory' });

      const admTok = gas.callPost({ action: 'login', name: 'admin1', password: 'PassAdmin#1' }).sessionToken;
      const cashTok = gas.callPost({ action: 'login', name: 'cashier1', password: 'PassCash#1' }).sessionToken;
      const techTok = gas.callPost({ action: 'login', name: 'tech1', password: 'PassTech#1' }).sessionToken;
      const accTok = gas.callPost({ action: 'login', name: 'acc1', password: 'PassAcc#1' }).sessionToken;

      // Cashier (pos,cashdrawer): denied receipts, invoices, sites, contracts, purchases, advances
      const cashBoot = gas.callPost({ action: 'getBootstrapData', sessionToken: cashTok });
      expect(cashBoot.ok).toBe(true);
      expect(cashBoot.sales).toHaveLength(1);
      expect(cashBoot.receipts).toEqual([]);
      expect(cashBoot.invoices).toEqual([]);
      expect(cashBoot.cctvSites).toEqual([]);
      expect(cashBoot.cctvContracts).toEqual([]);
      expect(cashBoot.purchases).toEqual([]);
      expect(cashBoot.employeeAdvances).toEqual([]);

      expect(gas.callGet({ action: 'getReceipts', sessionToken: cashTok }).statusCode).toBe(403);
      expect(gas.callGet({ action: 'getInvoices', sessionToken: cashTok }).statusCode).toBe(403);
      expect(gas.callGet({ action: 'getSites', sessionToken: cashTok }).statusCode).toBe(403);
      expect(gas.callGet({ action: 'getMaintenanceContracts', sessionToken: cashTok }).statusCode).toBe(403);
      expect(gas.callGet({ action: 'getEmployeeAdvances', sessionToken: cashTok }).statusCode).toBe(403);
      expect(gas.callGet({ action: 'getSales', sessionToken: cashTok })).toHaveLength(1);

      // Technician (maintenance): gets receipts with Password & PartsCost; denied sales, invoices, expenses
      const techBoot = gas.callPost({ action: 'getBootstrapData', sessionToken: techTok });
      expect(techBoot.receipts).toHaveLength(1);
      expect(techBoot.receipts[0].Password).toBe('BiosPin#99');
      expect(techBoot.sales).toEqual([]);
      expect(techBoot.invoices).toEqual([]);
      expect(gas.callGet({ action: 'getSales', sessionToken: techTok }).statusCode).toBe(403);
      expect(gas.callGet({ action: 'getInvoices', sessionToken: techTok }).statusCode).toBe(403);
      expect(gas.callGet({ action: 'getExpenses', sessionToken: techTok }).statusCode).toBe(403);

      // Accountant without maintenance: gets receipts with PartsCost, but Password is redacted!
      const accReceipts = gas.callGet({ action: 'getReceipts', sessionToken: accTok });
      expect(accReceipts).toHaveLength(1);
      expect(accReceipts[0].Password).toBeUndefined();
      expect(accReceipts[0].PartsCost).toBe(400);

      // Admin: full access including Password & PartsCost
      const admReceipts = gas.callGet({ action: 'getReceipts', sessionToken: admTok });
      expect(admReceipts[0].Password).toBe('BiosPin#99');
      expect(admReceipts[0].PartsCost).toBe(400);
    });
  });

  describe('11. Backend Idempotency Key Normalization & Duplicate Mutation Suppression', () => {
    it('recordIdempotencySuccess writes "idem_" cache key and suppresses duplicate saveSale & savePurchase replays', () => {
      const gas = createGasHarness({
        Inventory: [['ID', 'Name', 'Quantity', 'PurchasePrice', 'SellPrice'], ['item_1', 'Screen', 10, 50, 100]],
        Customers: [['Name', 'Phone', 'Debt'], ['Cust A', '0100', 0]],
        Suppliers: [['ID', 'Name', 'Debt'], ['sup_1', 'Sup A', 0]]
      });
      gas.seedUser({ id: 'u1', name: 'cashier1', password: 'CashPass#1', role: 'cashier', sections: 'pos' });
      gas.seedUser({ id: 'u2', name: 'acc1', password: 'AccPass#1', role: 'accountant', sections: 'finance,inventory' });

      const cashTok = gas.callPost({ action: 'login', name: 'cashier1', password: 'CashPass#1' }).sessionToken;
      const accTok = gas.callPost({ action: 'login', name: 'acc1', password: 'AccPass#1' }).sessionToken;

      // Direct unit check on recordIdempotencySuccess -> checkIdempotency action-scoped hashed cache key ('idem_')
      const longKey = 'k'.repeat(70);
      const expectedCacheKey = 'idem_' + gas.ctx.hashPassword('saveSale:' + longKey).slice(0, 40);
      gas.ctx.recordIdempotencySuccess(longKey, 'saveSale', 'cashier1', 'test');
      expect(gas.cacheMap.has(expectedCacheKey)).toBe(true);
      // Clear Idempotency sheet to prove CacheService 'idem_' hit works standalone
      const idemSh = gas.sheets.get('Idempotency');
      idemSh.clearContents();
      idemSh.appendRow(['Key', 'Action', 'CreatedAt', 'User', 'Details']);
      expect(gas.ctx.checkIdempotency(longKey, 'saveSale', 'cashier1', '')).toBe(true);
      // Different action with same key must NOT collide
      expect(gas.ctx.checkIdempotency(longKey, 'savePurchase', 'cashier1', '')).toBe(false);

      // Replay saveSale with identical clientRef
      const salePayload = {
        action: 'saveSale',
        sessionToken: cashTok,
        clientRef: 'dup-sale-ref-123',
        total: 200,
        amountPaid: 100,
        customerName: 'Cust A',
        itemsSummary: 'Screen x2',
        items: [{ itemId: 'item_1', qty: 2, price: 100 }]
      };
      const sale1 = gas.callPost(salePayload);
      const sale2 = gas.callPost(salePayload);
      expect(sale1.ok).toBe(true);
      expect(sale2.ok).toBe(true);
      expect(sale2.duplicateSuppressed).toBe(true);
      expect(gas.readRows('Sales')).toHaveLength(1);
      expect(gas.readRows('Inventory')[0].Quantity).toBe(8);
      expect(gas.readRows('Customers')[0].Debt).toBe(100);

      // Replay savePurchase with identical clientRef
      const purPayload = {
        action: 'savePurchase',
        sessionToken: accTok,
        clientRef: 'dup-pur-ref-456',
        supplier: 'Sup A',
        itemsSummary: 'Screen x3',
        total: 150,
        amountPaid: 150,
        items: [{ itemId: 'item_1', qty: 3, purchasePrice: 50 }]
      };
      const pur1 = gas.callPost(purPayload);
      const pur2 = gas.callPost(purPayload);
      expect(pur1.ok).toBe(true);
      expect(pur2.ok).toBe(true);
      expect(pur2.duplicateSuppressed).toBe(true);
      expect(gas.readRows('Purchases')).toHaveLength(1);
      expect(gas.readRows('Inventory')[0].Quantity).toBe(11);
    });
  });

  describe('12. Negative/Invalid Quantities & Policy Validation on Server and Client Calculators', () => {
    it('backend saveSale, saveReturn, and saveInvoice reject negative inputs and unrelated saveReturn items', () => {
      const gas = createGasHarness({
        Inventory: [
          ['ID', 'Name', 'Quantity', 'PurchasePrice', 'SellPrice'],
          ['item_1', 'Screen', 6, 40, 100],
          ['item_2', 'ExpensiveChip', 5, 500, 900]
        ],
        Sales: [
          ['ID', 'Date', 'ItemsJSON', 'Total', 'AmountPaid', 'CustomerName'],
          ['sale_valid', new Date().toISOString().slice(0, 10), '[{"itemId":"item_1","qty":1,"price":100}]', 100, 100, 'Cust']
        ]
      });
      gas.seedUser({ id: 'u1', name: 'cashier1', password: 'CashPass#1', role: 'cashier', sections: 'pos,invoices' });
      const cashTok = gas.callPost({ action: 'login', name: 'cashier1', password: 'CashPass#1' }).sessionToken;

      // Negative qty / total in saveSale -> 400
      const negSale = gas.callPost({
        action: 'saveSale',
        sessionToken: cashTok,
        total: -500,
        amountPaid: 0,
        allowNegativeStock: true,
        itemsSummary: 'Neg',
        items: [{ itemId: 'item_1', qty: -10, price: 50 }]
      });
      expect(negSale.statusCode).toBe(400);
      expect(gas.readRows('Inventory')[0].Quantity).toBe(6);

      // Client-spoofed allowNegativeStock: true must not bypass server allowNegativeStock: false
      const overStockSale = gas.callPost({
        action: 'saveSale',
        sessionToken: cashTok,
        total: 1000,
        amountPaid: 1000,
        allowNegativeStock: true,
        itemsSummary: 'Over',
        items: [{ itemId: 'item_1', qty: 10, price: 100 }]
      });
      expect(overStockSale.statusCode).toBe(400);

      // Arbitrary unrelated item in saveReturn -> 400
      const badReturn = gas.callPost({
        action: 'saveReturn',
        sessionToken: cashTok,
        saleId: 'sale_valid',
        clientRef: 'ret-bad-1',
        refundAmount: 1,
        items: [{ itemId: 'item_2', qty: 50, restocked: true }]
      });
      expect(badReturn.statusCode).toBe(400);
      expect(gas.readRows('Inventory')[1].Quantity).toBe(5);

      // Negative qty in saveReturn -> 400
      const negReturn = gas.callPost({
        action: 'saveReturn',
        sessionToken: cashTok,
        saleId: 'sale_valid',
        clientRef: 'ret-bad-2',
        refundAmount: 10,
        items: [{ itemId: 'item_1', qty: -2, restocked: true }]
      });
      expect(negReturn.statusCode).toBe(400);

      // Negative amounts in saveInvoice -> 400
      const negInv = gas.callPost({
        action: 'saveInvoice',
        sessionToken: cashTok,
        data: {
          ID: 'inv_neg',
          InvoiceNumber: 'INV-2026-9999',
          Subtotal: -500,
          Discount: -100,
          Total: -400,
          AmountPaid: -400,
          Remaining: 0
        }
      });
      expect(negInv.statusCode).toBe(400);
    });

    it('client calculateInvoiceTotals and computeDocTotals clamp negative quantities, prices, discounts, and shipping', () => {
      const invTotals = FinanceEngine.calculateInvoiceTotals(
        [{ qty: -2, price: 500 }, { qty: 2, price: -100 }],
        { discount: -100, shipping: -50, isTaxable: true, taxRate: -0.14 }
      );
      expect(invTotals.subtotal).toBe(0);
      expect(invTotals.discount).toBe(0);
      expect(invTotals.shipping).toBe(0);
      expect(invTotals.grandTotal).toBe(0);

      const harness = createClientHarness();
      const docTotals = harness.ctx.computeDocTotals({
        items: [{ Qty: -2, Price: 500 }],
        discount: -50,
        taxPercent: -14
      });
      expect(docTotals.subtotal).toBe(0);
      expect(docTotals.discount).toBe(0);
      expect(docTotals.total).toBe(0);
    });
  });

  describe('13. HR Payroll Validation, Sub-Ledger/GL Sync, & Backend HR Endpoints', () => {
    it('executeMonthlyPayrollAction rejects negative inputs & duplicate months, and clamps deductions before mutating advances', async () => {
      const harness = createClientHarness({ online: false });
      harness.ctx.state.user = { name: 'admin', role: 'admin' };
      harness.ctx.state.employeeAdvances = [
        {
          ID: 'adv_1',
          EmployeeName: 'EmpA',
          Amount: 2000,
          RemainingBalance: 2000,
          Status: 'active'
        }
      ];
      harness.ctx.state.payrollRuns = [];
      harness.ctx.state.journalEntries = [];

      // Negative values rejected before any mutation
      await expect(
        harness.ctx.executeMonthlyPayrollAction({
          month: '2026-12',
          employeesData: [{ employeeName: 'EmpA', baseSalary: -500, bonus: 0, penalties: -100, advanceDeduction: -200, purchaseDeduction: 0 }]
        })
      ).rejects.toThrow();
      expect(harness.ctx.state.employeeAdvances[0].RemainingBalance).toBe(2000);
      expect(harness.ctx.state.payrollRuns).toHaveLength(0);

      // Deduction exceeding gross (gross=1000, advanceDeduction=1500) must clamp to 1000 in BOTH sub-ledger and GL Cr 1106
      await harness.ctx.executeMonthlyPayrollAction({
        month: '2026-11',
        employeesData: [{ employeeName: 'EmpA', baseSalary: 1000, bonus: 0, penalties: 0, advanceDeduction: 1500, purchaseDeduction: 0 }]
      });

      expect(harness.ctx.state.employeeAdvances[0].RemainingBalance).toBe(1000);
      expect(harness.ctx.state.payrollRuns).toHaveLength(1);
      expect(harness.ctx.state.payrollRuns[0].TotalAdvancesDeducted).toBe(1000);

      const payrollJe = harness.ctx.state.journalEntries.find((j) => j.ReferenceType === 'Payroll_Run');
      expect(payrollJe).toBeDefined();
      const lines = typeof payrollJe.LinesJSON === 'string' ? JSON.parse(payrollJe.LinesJSON) : payrollJe.Lines;
      const cr1106 = lines.find((l) => l.AccountCode === '1106');
      expect(cr1106.Credit).toBe(1000);
      expect(FinanceEngine.isBalancedEntry(lines)).toBe(true);

      // Duplicate month run must be rejected
      await expect(
        harness.ctx.executeMonthlyPayrollAction({
          month: '2026-11',
          employeesData: [{ employeeName: 'EmpA', baseSalary: 1000, bonus: 0, penalties: 0, advanceDeduction: 0, purchaseDeduction: 0 }]
        })
      ).rejects.toThrow();
    });

    it('backend implements saveEmployeeAdvance, savePayrollRun, getEmployeeAdvances and persists Salary & PurchasesCreditLimit', () => {
      const gas = createGasHarness();
      gas.seedUser({ id: 'u1', name: 'admin1', password: 'AdminPass#1', role: 'admin', superuser: true });
      const admTok = gas.callPost({ action: 'login', name: 'admin1', password: 'AdminPass#1' }).sessionToken;

      // saveUser persists Salary & PurchasesCreditLimit, and getUsers / getBootstrapData return them
      const savedUser = gas.callPost({
        action: 'saveUser',
        sessionToken: admTok,
        data: {
          ID: 'u_emp',
          Name: 'EmpUser',
          Password: 'EmpPass#1',
          Role: 'technician',
          Sections: 'maintenance',
          Salary: 5000,
          PurchasesCreditLimit: 1500
        }
      });
      expect(savedUser.ok).toBe(true);
      const usersList = gas.callGet({ action: 'getUsers', sessionToken: admTok });
      const empRec = usersList.find((u) => u.Name === 'EmpUser');
      expect(empRec.Salary).toBe(5000);
      expect(empRec.PurchasesCreditLimit).toBe(1500);

      const boot = gas.callPost({ action: 'getBootstrapData', sessionToken: admTok });
      expect(boot.users.find((u) => u.Name === 'EmpUser').PurchasesCreditLimit).toBe(1500);

      // saveEmployeeAdvance + getEmployeeAdvances
      const advRes = gas.callPost({
        action: 'saveEmployeeAdvance',
        sessionToken: admTok,
        data: { ID: 'adv_1', EmployeeName: 'EmpUser', Amount: 1200, RemainingBalance: 1200 }
      });
      expect(advRes.ok).toBe(true);
      const fetchedAdvs = gas.callGet({ action: 'getEmployeeAdvances', sessionToken: admTok });
      expect(fetchedAdvs).toHaveLength(1);
      expect(fetchedAdvs[0].Amount).toBe(1200);

      // savePayrollRun rejects negative fields and duplicate month
      const negPay = gas.callPost({
        action: 'savePayrollRun',
        sessionToken: admTok,
        data: { ID: 'pay_neg', Month: '2026-10', TotalGross: -100 }
      });
      expect(negPay.statusCode).toBe(400);

      const okPay = gas.callPost({
        action: 'savePayrollRun',
        sessionToken: admTok,
        data: { ID: 'pay_1', Month: '2026-11', TotalGross: 5000, TotalNetPaid: 5000 }
      });
      expect(okPay.ok).toBe(true);

      const dupPay = gas.callPost({
        action: 'savePayrollRun',
        sessionToken: admTok,
        data: { ID: 'pay_2', Month: '2026-11', TotalGross: 5000, TotalNetPaid: 5000 }
      });
      expect(dupPay.statusCode).toBe(409);
    });
  });

  describe('14. Backup Restore Module-Scoped ALLOWED_HEADERS & Live Users Preservation', () => {
    it('restores allowed sheets without ReferenceError while preserving live SHEET_USERS intact', () => {
      const gas = createGasHarness({
        Customers: [['Name', 'Phone', 'Email', 'Address', 'TaxNumber', 'Debt', 'Notes']]
      });
      gas.seedUser({ id: 'u1', name: 'admin1', password: 'RealAdminPass#1', role: 'admin', superuser: true });
      gas.seedUser({ id: 'u2', name: 'cashier1', password: 'RealCashPass#1', role: 'cashier', superuser: false });
      const admTok = gas.callPost({ action: 'login', name: 'admin1', password: 'RealAdminPass#1' }).sessionToken;

      const res = gas.callPost({
        action: 'importBackup',
        sessionToken: admTok,
        confirmed: true,
        backup: {
          appName: 'microERP',
          schemaVersion: 10,
          timestamp: '2026-11-01T00:00:00Z',
          sheets: {
            Users: [
              { ID: 'u2', Name: 'cashier1', Role: 'admin', Superuser: true },
              { ID: 'u3', Name: 'ghost_admin', Role: 'admin', Superuser: true, Password: 'evil_plaintext_password' }
            ],
            Customers: [
              { Name: 'Restored Cust', Phone: '01099998888', Debt: 50, EvilCol: 'ignored' }
            ]
          }
        }
      });

      expect(res.ok).toBe(true);
      expect(res.restoredSheets).toContain('Customers');
      expect(res.restoredSheets).not.toContain('Users');

      const liveUsers = gas.readRows('Users');
      expect(liveUsers).toHaveLength(2);
      const cashier = liveUsers.find((u) => u.Name === 'cashier1');
      expect(cashier.Role).toBe('cashier');
      expect(gas.ctx.parseBool(cashier.Superuser)).toBe(false);
      expect(liveUsers.find((u) => u.Name === 'ghost_admin')).toBeUndefined();

      const restoredCustomers = gas.readRows('Customers');
      expect(restoredCustomers).toHaveLength(1);
      expect(restoredCustomers[0].Name).toBe('Restored Cust');
      expect(restoredCustomers[0].EvilCol).toBeUndefined();
    });
  });

  describe('15. Local Vendored JsBarcode & CSP Without cdnjs.cloudflare.com', () => {
    it('app-modular/index.html and app-modular/build.js use local assets/JsBarcode.all.min.js and omit cdnjs.cloudflare.com from CSP', () => {
      const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'app-modular/index.html'), 'utf8');
      const buildJs = fs.readFileSync(path.join(ROOT_DIR, 'app-modular/build.js'), 'utf8');
      const vendoredBarcodePath = path.join(ROOT_DIR, 'assets/JsBarcode.all.min.js');

      expect(fs.existsSync(vendoredBarcodePath)).toBe(true);
      expect(indexHtml).toContain('../assets/JsBarcode.all.min.js');
      expect(indexHtml).not.toContain('cdnjs.cloudflare.com');

      expect(buildJs).toContain('../assets/JsBarcode.all.min.js');
      expect(buildJs).toContain('Missing vendored JsBarcode file');
      expect(buildJs).not.toContain('cdnjs.cloudflare.com');
    });
  });

  describe('16. Reviewer Gap-Closure & Cross-File Contract Regressions', () => {
    it('loadUsers preserves Salary & PurchasesCreditLimit and backend HR handlers enforce Date-month dedup, array validation, and server journals', () => {
      const client = createClientHarness({
        fetchImpl: async () => ({
          ok: true,
          json: async () => [
            {
              ID: 'u_emp',
              Name: 'Emp1',
              Role: 'cashier',
              Sections: 'pos',
              Superuser: false,
              Salary: 6500,
              PurchasesCreditLimit: 1800,
              Notes: 'test'
            }
          ]
        })
      });
      client.ctx.state.user = { name: 'admin', role: 'admin', superuser: true };
      client.ctx.state.sessionToken = 'tok_adm';
      client.localStorage.setItem('microerp_session_token', 'tok_adm');

      return client.ctx.loadUsers().then((users) => {
        const emp = users.find((u) => u.Name === 'Emp1');
        expect(emp).toBeDefined();
        expect(emp.Salary).toBe(6500);
        expect(emp.PurchasesCreditLimit).toBe(1800);

        const gas = createGasHarness({
          PayrollRuns: [
            ['ID', 'Month', 'Date', 'TotalGross', 'TotalNetPaid'],
            ['pay_existing', new Date('2026-11-01T00:00:00Z'), '2026-11-01', 4000, 4000]
          ]
        });
        gas.seedUser({ id: 'u1', name: 'admin1', password: 'AdminPass#1', role: 'admin', superuser: true });
        const admTok = gas.callPost({ action: 'login', name: 'admin1', password: 'AdminPass#1' }).sessionToken;

        // Date-cell formatted Month still blocks duplicate November payroll run with 409
        const dupDateMonth = gas.callPost({
          action: 'savePayrollRun',
          sessionToken: admTok,
          data: { ID: 'pay_dup', Month: '2026-11', TotalGross: 5000, TotalNetPaid: 5000 }
        });
        expect(dupDateMonth.statusCode).toBe(409);

        // EmployeesJSON passed as raw array with negative field -> 400
        const negArrPay = gas.callPost({
          action: 'savePayrollRun',
          sessionToken: admTok,
          data: {
            ID: 'pay_neg_arr',
            Month: '2026-12',
            TotalGross: 5000,
            TotalNetPaid: 5000,
            EmployeesJSON: [{ employeeName: 'Emp1', baseSalary: -200, netSalary: 5000 }]
          }
        });
        expect(negArrPay.statusCode).toBe(400);

        // Valid saveEmployeeAdvance + savePayrollRun post balanced server-side JournalEntries
        const advRes = gas.callPost({
          action: 'saveEmployeeAdvance',
          sessionToken: admTok,
          data: { ID: 'adv_je_1', EmployeeName: 'Emp1', Amount: 1000, RemainingBalance: 1000 }
        });
        expect(advRes.ok).toBe(true);

        const decPay = gas.callPost({
          action: 'savePayrollRun',
          sessionToken: admTok,
          data: { ID: 'pay_dec', Month: '2026-12', TotalGross: 5000, TotalAdvancesDeducted: 500, TotalNetPaid: 4500 }
        });
        expect(decPay.ok).toBe(true);
        const journals = gas.readRows('JournalEntries');
        expect(journals.some((j) => j.ReferenceType === 'Employee_Advance' && j.ReferenceID === 'adv_je_1')).toBe(true);
        expect(journals.some((j) => j.ReferenceType === 'Payroll_Run' && j.ReferenceID === 'pay_dec')).toBe(true);
      });
    });

    it('redacts Receipts.Devices passcodes for accountants and grants CCTV read access for cameras_projects section', () => {
      const gas = createGasHarness({
        Receipts: [
          ['ID', 'ReceiptNumber', 'CustomerName', 'DeviceBrand', 'Password', 'Devices', 'PartsCost'],
          ['r1', 'MT-2026-001', 'Cust1', 'iPhone', 'RootPin99', JSON.stringify([{ model: 'iPhone', password: 'DeviceSecret#88' }]), 250]
        ],
        Sites: [['ID', 'SiteName'], ['site_1', 'HQ']],
        Projects: [['ID', 'ProjectName'], ['proj_1', 'Cam Install']]
      });
      gas.seedUser({ id: 'u_acc', name: 'acc1', password: 'AccPass#1', role: 'accountant', sections: 'invoices,finance' });
      gas.seedUser({ id: 'u_cam', name: 'cam1', password: 'CamPass#1', role: 'technician', sections: 'cameras_projects' });

      const accTok = gas.callPost({ action: 'login', name: 'acc1', password: 'AccPass#1' }).sessionToken;
      const accReceipts = gas.callGet({ action: 'getReceipts', sessionToken: accTok });
      expect(accReceipts).toHaveLength(1);
      expect(accReceipts[0].Password).toBeUndefined();
      const parsedDevs = JSON.parse(accReceipts[0].Devices);
      expect(parsedDevs[0].password).toBeUndefined();

      const camTok = gas.callPost({ action: 'login', name: 'cam1', password: 'CamPass#1' }).sessionToken;
      const camBoot = gas.callGet({ action: 'getBootstrapData', sessionToken: camTok });
      expect(camBoot.cctvSites).toHaveLength(1);
      expect(camBoot.cctvProjects).toHaveLength(1);
      expect(gas.callGet({ action: 'getSites', sessionToken: camTok })).toHaveLength(1);
    });

    it('binds saveSale & saveReturn supervisor tokens to exact targetId, blocks discount_cap/items bypasses, and aligns partially-paid saveInvoice', () => {
      const gas = createGasHarness({
        Inventory: [['ID', 'Name', 'Quantity', 'PurchasePrice', 'SellPrice'], ['p1', 'Router', 10, 500, 1000]],
        Sales: [
          ['ID', 'Date', 'ItemsJSON', 'Total', 'AmountPaid', 'CustomerName'],
          ['sale_old', '2020-01-01', JSON.stringify([{ itemId: 'p1', name: 'Router', qty: 1, price: 1000 }]), 1000, 1000, 'Cust'],
          ['sale_other', '2020-01-01', JSON.stringify([{ itemId: 'p1', name: 'Router', qty: 1, price: 1000 }]), 1000, 1000, 'Cust']
        ],
        Invoices: [
          ['ID', 'InvoiceNumber', 'CustomerName', 'ItemsJSON', 'Subtotal', 'Discount', 'TaxAmount', 'Total', 'AmountPaid', 'Remaining', 'Status'],
          ['inv_part', 'INV-2026-001', 'Ahmed', '[{"Name":"Work","Qty":1,"Price":1000}]', 1000, 0, 0, 1000, 400, 600, 'مدفوعة جزئياً']
        ]
      });
      gas.seedUser({ id: 'u_adm', name: 'admin1', password: 'AdminPass#1', role: 'admin', superuser: true });
      gas.seedUser({ id: 'u_cash', name: 'cashier1', password: 'CashPass#1', role: 'cashier', sections: 'pos,invoices' });

      const admTok = gas.callPost({ action: 'login', name: 'admin1', password: 'AdminPass#1' }).sessionToken;
      const cashTok = gas.callPost({ action: 'login', name: 'cashier1', password: 'CashPass#1' }).sessionToken;

      // Cross-target supervisorAuthToken rejected on saveSale
      const saleStepUp = gas.callPost({
        action: 'verifySupervisorPin',
        sessionToken: cashTok,
        pin: 'AdminPass#1',
        targetAction: 'saveSale',
        targetId: 'sale_A'
      });
      expect(saleStepUp.valid).toBe(true);
      const wrongTargetSale = gas.callPost({
        action: 'saveSale',
        sessionToken: cashTok,
        id: 'sale_B',
        total: 100,
        amountPaid: 100,
        itemsSummary: 'Router',
        items: [{ itemId: 'p1', qty: 1, price: 1000 }],
        supervisorAuthToken: saleStepUp.supervisorAuthToken
      });
      expect(wrongTargetSale.statusCode).toBe(403);

      // Discount_cap markdown bypass (discount: 1, total: 1 on 1000 EGP item) rejected with 403
      const markdownBypass = gas.callPost({
        action: 'saveSale',
        sessionToken: cashTok,
        id: 'sale_disc_bypass',
        discount: 1,
        total: 1,
        amountPaid: 1,
        itemsSummary: 'Router',
        items: [{ itemId: 'p1', qty: 1, price: 1000 }]
      });
      expect(markdownBypass.statusCode).toBe(403);

      // Missing items or mismatched itemsJson rejected with 400
      const emptySale = gas.callPost({ action: 'saveSale', sessionToken: cashTok, total: 100, itemsSummary: 'None' });
      expect(emptySale.statusCode).toBe(400);
      const mismatchSale = gas.callPost({
        action: 'saveSale',
        sessionToken: cashTok,
        total: 1000,
        itemsSummary: 'Mismatch',
        items: [{ itemId: 'p1', qty: 1, price: 1000 }],
        itemsJson: JSON.stringify([{ itemId: 'p1', qty: 1, price: 900 }])
      });
      expect(mismatchSale.statusCode).toBe(400);

      // saveReturn rejects empty items, missing itemId/name, and cross-target supervisor token
      expect(gas.callPost({ action: 'saveReturn', sessionToken: cashTok, saleId: 'sale_old', clientRef: 'r_empty', refundAmount: 10, items: [] }).statusCode).toBe(400);
      expect(gas.callPost({ action: 'saveReturn', sessionToken: cashTok, saleId: 'sale_old', clientRef: 'r_noid', refundAmount: 10, items: [{ qty: 1 }] }).statusCode).toBe(400);
      const retStepUp = gas.callPost({
        action: 'verifySupervisorPin',
        sessionToken: cashTok,
        pin: 'AdminPass#1',
        targetAction: 'saveReturn',
        targetId: 'sale_old'
      });
      expect(retStepUp.valid).toBe(true);
      const wrongTargetRet = gas.callPost({
        action: 'saveReturn',
        sessionToken: cashTok,
        saleId: 'sale_other',
        clientRef: 'r_cross',
        refundAmount: 100,
        items: [{ itemId: 'p1', qty: 1, restocked: false }],
        supervisorAuthToken: retStepUp.supervisorAuthToken
      });
      expect(wrongTargetRet.statusCode).toBe(403);

      // Collecting an additional partial payment without altering customer/items/total succeeds, whereas customer change requires step-up
      const collectRes = gas.callPost({
        action: 'saveInvoice',
        sessionToken: cashTok,
        data: {
          ID: 'inv_part',
          InvoiceNumber: 'INV-2026-001',
          CustomerName: 'Ahmed',
          ItemsJSON: '[{"Name":"Work","Qty":1,"Price":1000}]',
          Subtotal: 1000,
          Discount: 0,
          TaxAmount: 0,
          Total: 1000,
          AmountPaid: 700,
          Remaining: 300,
          Status: 'مدفوعة جزئياً'
        }
      });
      expect(collectRes.ok).toBe(true);

      const custTamper = gas.callPost({
        action: 'saveInvoice',
        sessionToken: cashTok,
        data: {
          ID: 'inv_part',
          InvoiceNumber: 'INV-2026-001',
          CustomerName: 'Mallory',
          ItemsJSON: '[{"Name":"Work","Qty":1,"Price":1000}]',
          Subtotal: 1000,
          Discount: 0,
          TaxAmount: 0,
          Total: 1000,
          AmountPaid: 700,
          Remaining: 300,
          Status: 'مدفوعة جزئياً'
        }
      });
      expect(custTamper.statusCode).toBe(403);
      expect(gas.readRows('Invoices')[0].AmountPaid).toBe(700);
      expect(admTok).toBeTruthy();
    });

    it('client apiPost rethrows server 4xx errors without offline-queueing, saveSaleRemote preserves extraOpts.id, and offline tracking/logout scrub secrets', async () => {
      let postMode = '403';
      const client = createClientHarness({
        fetchImpl: async () => {
          if (postMode === '403') {
            return { ok: true, json: async () => ({ error: 'غير مصرح', statusCode: 403 }) };
          }
          return { ok: true, json: async () => ({ ok: true }) };
        }
      });
      client.ctx.state.user = { name: 'cashier1', role: 'cashier', sections: 'pos' };
      client.ctx.state.sessionToken = 'tok_cash';

      await expect(client.ctx.apiPost('saveReturn', { saleId: 's1', supervisorAuthToken: 'sup_123' })).rejects.toMatchObject({
        isServerError: true,
        statusCode: 403
      });
      expect(JSON.parse(client.localStorage.getItem('microerp_sync_queue') || '[]')).toHaveLength(0);

      postMode = 'ok';
      const saleOut = await client.ctx.saveSaleRemote('Router', '[]', 1000, 'Cust', '010', 'نقدي', 1000, [], 0, 0, [], false, { id: 'sale_CUSTOM_999' });
      expect(saleOut.sale.ID).toBe('sale_CUSTOM_999');

      // Offline tracking scrubs PascalCase Password & Devices[*].Password
      client.setOnline(false);
      client.localStorage.setItem('microerp_cache_receipts', JSON.stringify([
        {
          trackToken: 'tok_pascal_secret_12345',
          receiptNumber: 'MT-PASCAL-1',
          CustomerName: 'Mohamed Ali',
          Password: 'RootSecretPascal',
          Devices: JSON.stringify([{ model: 'PC', Password: 'DevSecretPascal' }])
        }
      ]));
      await client.ctx.renderPublicTrackingPortal('tok_pascal_secret_12345');
      const renderedHtml = client.ctx.document.getElementById('app').innerHTML;
      expect(renderedHtml).not.toContain('RootSecretPascal');
      expect(renderedHtml).not.toContain('DevSecretPascal');

      // logout clears in-memory SWR cache as well as localStorage caches
      client.setOnline(true);
      client.ctx.logout();
      expect(client.localStorage.getItem('microerp_cache_receipts')).toBeNull();
      expect(typeof client.ctx.clearApiMemoryCaches).toBe('function');
    });
  });

  describe('17. Electron Main Process & CI/Build Hardening', () => {
    function createElectronMainHarness() {
      const appHandlers = {};
      const webContentsHandlers = {};
      const ipcHandlers = {};
      let windowOpenHandler = null;
      let createdBrowserWindowOpts = null;
      let loadedFilePath = null;
      const openExternalCalls = [];
      const printCalls = [];
      const printersMock = [{ name: 'POS-80', isDefault: true }];

      const mockWebContents = {
        on(event, fn) {
          webContentsHandlers[event] = fn;
        },
        setWindowOpenHandler(fn) {
          windowOpenHandler = fn;
        },
        getPrintersAsync: async () => printersMock,
        print(opts, cb) {
          printCalls.push(opts);
          if (typeof cb === 'function') cb(true, '');
        },
        toggleDevTools() {}
      };

      const mockWindow = {
        webContents: mockWebContents,
        isMinimized: () => false,
        restore() {},
        focus() {},
        loadFile(filePath) {
          loadedFilePath = filePath;
        },
        on() {}
      };

      class MockBrowserWindow {
        constructor(opts) {
          createdBrowserWindowOpts = opts;
          return mockWindow;
        }
        static getAllWindows() {
          return [mockWindow];
        }
      }

      const electronMock = {
        app: {
          requestSingleInstanceLock: () => true,
          isPackaged: true,
          getVersion: () => '1.0.0',
          on(event, fn) {
            appHandlers[event] = fn;
          },
          whenReady: () => ({
            then(fn) {
              fn();
              return Promise.resolve();
            }
          }),
          quit() {}
        },
        BrowserWindow: MockBrowserWindow,
        ipcMain: {
          handle(channel, fn) {
            ipcHandlers[channel] = fn;
          }
        },
        shell: {
          openExternal: async (url) => {
            openExternalCalls.push(url);
          }
        },
        Menu: {
          buildFromTemplate: (t) => t,
          setApplicationMenu() {}
        }
      };

      const mainPath = path.join(ROOT_DIR, 'main.js');
      const mainCode = fs.readFileSync(mainPath, 'utf8');
      const ctx = {
        __dirname: ROOT_DIR,
        __filename: mainPath,
        process,
        Buffer,
        URL,
        Promise,
        Set,
        console: { log() {}, info() {}, warn() {}, error() {} },
        require(mod) {
          if (mod === 'electron') return electronMock;
          if (mod === 'path') return path;
          if (mod === 'url') return { pathToFileURL };
          throw new Error(`Unexpected require in main.js test harness: ${mod}`);
        },
        module: { exports: {} },
        exports: {}
      };
      ctx.global = ctx;
      ctx.globalThis = ctx;

      vm.createContext(ctx);
      vm.runInContext(mainCode, ctx, { filename: 'main.js' });

      return {
        ctx,
        appHtmlUrl: vm.runInContext('appHtmlUrl', ctx),
        isSafeExternalUrl: vm.runInContext('isSafeExternalUrl', ctx),
        isTrustedAppUrl: vm.runInContext('isTrustedAppUrl', ctx),
        isAuthorizedIpcEvent: vm.runInContext('isAuthorizedIpcEvent', ctx),
        appHandlers,
        webContentsHandlers,
        ipcHandlers,
        mockWebContents,
        get windowOpenHandler() {
          return windowOpenHandler;
        },
        get createdBrowserWindowOpts() {
          return createdBrowserWindowOpts;
        },
        get loadedFilePath() {
          return loadedFilePath;
        },
        openExternalCalls,
        printCalls
      };
    }

    it('pins will-navigate to exact appHtmlUrl, blocks webview attachment, and enforces secure BrowserWindow preferences', () => {
      const h = createElectronMainHarness();
      const expectedAppUrl = pathToFileURL(path.join(ROOT_DIR, 'app-modular', 'dist', 'index.html')).href;
      expect(h.appHtmlUrl).toBe(expectedAppUrl);
      expect(h.loadedFilePath).toBe(path.join(ROOT_DIR, 'app-modular', 'dist', 'index.html'));

      const wp = h.createdBrowserWindowOpts.webPreferences;
      expect(wp.contextIsolation).toBe(true);
      expect(wp.nodeIntegration).toBe(false);
      expect(wp.sandbox).toBe(true);
      expect(wp.webviewTag).toBe(false);

      // will-attach-webview always calls preventDefault() (registered via app 'web-contents-created')
      if (!h.webContentsHandlers['will-attach-webview'] && typeof h.appHandlers['web-contents-created'] === 'function') {
        h.appHandlers['web-contents-created'](null, h.mockWebContents);
      }
      let webviewPrevented = false;
      h.webContentsHandlers['will-attach-webview']({
        preventDefault() {
          webviewPrevented = true;
        }
      });
      expect(webviewPrevented).toBe(true);

      // Exact app URL (with or without hash) is permitted without preventDefault
      let exactPrevented = false;
      h.webContentsHandlers['will-navigate'](
        { preventDefault() { exactPrevented = true; } },
        `${expectedAppUrl}#/pos`
      );
      expect(exactPrevented).toBe(false);

      // Sibling/arbitrary file:// URLs, query-tampered URLs, and javascript: are blocked & NOT opened externally
      const blockedLocalUrls = [
        'file:///etc/passwd',
        pathToFileURL(path.join(ROOT_DIR, 'index.html')).href,
        `${expectedAppUrl}?inject=1`,
        'javascript:alert(1)'
      ];
      for (const badUrl of blockedLocalUrls) {
        let prevented = false;
        h.webContentsHandlers['will-navigate'](
          { preventDefault() { prevented = true; } },
          badUrl
        );
        expect(prevented).toBe(true);
      }
      expect(h.openExternalCalls).toHaveLength(0);

      // Safe external https URL is prevented from in-app navigation and delegated to shell.openExternal
      let extPrevented = false;
      h.webContentsHandlers['will-navigate'](
        { preventDefault() { extPrevented = true; } },
        'https://wa.me/201000000000'
      );
      expect(extPrevented).toBe(true);
      expect(h.openExternalCalls).toEqual(['https://wa.me/201000000000']);
    });

    it('gates all IPC handlers on senderFrame.url matching appHtmlUrl and locks print-dialog silent: false', async () => {
      const h = createElectronMainHarness();
      const validFrame = { url: `${h.appHtmlUrl}#/receipts` };
      h.mockWebContents.mainFrame = validFrame;
      const validEvent = {
        senderFrame: validFrame,
        sender: h.mockWebContents
      };

      const invalidEvents = [
        null,
        {},
        { senderFrame: null, sender: h.mockWebContents },
        { senderFrame: { url: 'file:///tmp/attacker.html' }, sender: h.mockWebContents },
        { senderFrame: { url: 'https://evil.example/' }, sender: h.mockWebContents },
        { senderFrame: { url: `${h.appHtmlUrl}?foo=bar` }, sender: h.mockWebContents },
        { senderFrame: { url: h.appHtmlUrl }, sender: { different: true } }
      ];

      for (const badEv of invalidEvents) {
        expect(await h.ipcHandlers['get-printers'](badEv)).toEqual({
          ok: false,
          printers: [],
          error: 'Unauthorized IPC sender'
        });
        expect(await h.ipcHandlers['print-silent'](badEv, { copies: 1 })).toEqual({
          success: false,
          error: 'Unauthorized IPC sender'
        });
        expect(await h.ipcHandlers['print-dialog'](badEv, { copies: 1 })).toEqual({
          success: false,
          error: 'Unauthorized IPC sender'
        });
        expect(await h.ipcHandlers['open-external'](badEv, 'https://example.com')).toBe(false);
        expect(h.ipcHandlers['get-app-version'](badEv)).toBeNull();
      }
      expect(h.printCalls).toHaveLength(0);
      expect(h.openExternalCalls).toHaveLength(0);

      // Authorized IPC calls succeed, and print-dialog cannot be overridden to silent: true
      expect(await h.ipcHandlers['get-printers'](validEvent)).toEqual({
        ok: true,
        printers: [{ name: 'POS-80', isDefault: true }],
        error: null
      });
      expect(h.ipcHandlers['get-app-version'](validEvent)).toBe('1.0.0');

      const dialogRes = await h.ipcHandlers['print-dialog'](validEvent, { silent: true, copies: 3 });
      expect(dialogRes).toEqual({ success: true, error: '' });
      expect(h.printCalls[0].silent).toBe(false);
      expect(h.printCalls[0].copies).toBe(3);

      const silentRes = await h.ipcHandlers['print-silent'](validEvent, { copies: 2 });
      expect(silentRes).toEqual({ success: true, error: '' });
      expect(h.printCalls[1].silent).toBe(true);
      expect(h.printCalls[1].copies).toBe(2);
    });

    it('enforces strict isSafeExternalUrl validation for allowed protocols and rejects malformed/dangerous URLs', () => {
      const h = createElectronMainHarness();

      expect(h.isSafeExternalUrl('https://wa.me/201000000000?text=hi')).toBe(true);
      expect(h.isSafeExternalUrl('http://localhost:8080/status')).toBe(true);
      expect(h.isSafeExternalUrl('mailto:support@microtech.eg')).toBe(true);
      expect(h.isSafeExternalUrl('tel:+201000000000')).toBe(true);

      const dangerousOrInvalid = [
        '',
        null,
        undefined,
        'javascript:alert(1)',
        'file:///etc/passwd',
        'data:text/html,<script>alert(1)</script>',
        'vbscript:msgbox(1)',
        'https://',
        'mailto:not-an-email',
        'tel:notaphone',
        'https://example.com/\nX-Header: 1',
        'https://example.com/\x7f',
        'not a url at all'
      ];
      for (const candidate of dangerousOrInvalid) {
        expect(h.isSafeExternalUrl(candidate)).toBe(false);
      }
    });

    it('hardens ci.yml, build-desktop.yml, and package.json supply-chain controls', () => {
      const ciYml = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/ci.yml'), 'utf8');
      const buildYml = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/build-desktop.yml'), 'utf8');
      const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));

      // ci.yml: least-privilege permissions, strict npm ci, HTML parity check, SHA-pinned actions
      expect(ciYml).toMatch(/^permissions:\s*\n\s*contents:\s*read/m);
      expect(ciYml).toContain('run: npm ci');
      expect(ciYml).not.toContain('npm install');
      expect(ciYml).toContain('git diff --exit-code index.html app-modular/dist/index.html');
      const ciUses = [...ciYml.matchAll(/uses:\s*([^\s#]+)/g)].map((m) => m[1]);
      expect(ciUses.length).toBeGreaterThanOrEqual(2);
      for (const ref of ciUses) {
        expect(ref).toMatch(/@[0-9a-f]{40}$/);
      }

      // build-desktop.yml: least-privilege permissions, strict npm ci, verify/lint/test gate, checksums, no GH_TOKEN, SHA-pinned actions
      expect(buildYml).toMatch(/^permissions:\s*\n\s*contents:\s*read/m);
      expect(buildYml).not.toContain('npm install');
      expect(buildYml).not.toContain('GH_TOKEN');
      expect(buildYml).toContain('npm run verify && npm run lint && npm test');
      expect(buildYml).toContain('dist-desktop/SHA256SUMS.txt');
      const buildUses = [...buildYml.matchAll(/uses:\s*([^\s#]+)/g)].map((m) => m[1]);
      expect(buildUses.length).toBeGreaterThanOrEqual(6);
      for (const ref of buildUses) {
        expect(ref).toMatch(/@[0-9a-f]{40}$/);
      }

      // package.json: explicit publish: null disables electron-builder auto-publishing
      expect(Object.prototype.hasOwnProperty.call(pkg.build, 'publish')).toBe(true);
      expect(pkg.build.publish).toBeNull();
    });
  });

  describe('18. GAS uploadPhoto Validation, Private ACL & deleteReceipt Drive Cleanup', () => {
    // Minimal valid magic-byte payloads for JPEG, PNG, and WEBP
    const JPEG_B64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]).toString('base64');
    const PNG_B64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]).toString('base64');
    const WEBP_B64 = Buffer.from([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
      0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20
    ]).toString('base64');

    it('rejects missing, disallowed MIME, spoofed magic bytes, and >5 MB uploads, while storing valid images with private ACL & metadata', () => {
      const gas = createGasHarness();
      gas.seedUser({ id: 'u_tech', name: 'tech1', password: 'TechPass#1', role: 'technician', sections: 'maintenance' });
      const techTok = gas.callPost({ action: 'login', name: 'tech1', password: 'TechPass#1' }).sessionToken;

      // Missing image payload
      expect(gas.callPost({ action: 'uploadPhoto', sessionToken: techTok }).statusCode).toBe(400);

      // Disallowed SVG data URI
      const svgB64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf8').toString('base64');
      expect(gas.callPost({
        action: 'uploadPhoto',
        sessionToken: techTok,
        base64: `data:image/svg+xml;base64,${svgB64}`
      }).statusCode).toBe(400);

      // Spoofed MIME header: declares image/png but bytes are JPEG
      expect(gas.callPost({
        action: 'uploadPhoto',
        sessionToken: techTok,
        base64: `data:image/png;base64,${JPEG_B64}`
      }).statusCode).toBe(400);

      // Non-image HTML payload disguised with image/jpeg data URI
      const htmlB64 = Buffer.from('<html><script>alert(1)</script></html>', 'utf8').toString('base64');
      expect(gas.callPost({
        action: 'uploadPhoto',
        sessionToken: techTok,
        base64: `data:image/jpeg;base64,${htmlB64}`
      }).statusCode).toBe(400);

      // Oversized (> 5 MB = 5,242,881 bytes) -> 413
      const overBuf = Buffer.alloc(5242881, 0x41);
      overBuf[0] = 0xff;
      overBuf[1] = 0xd8;
      overBuf[2] = 0xff;
      expect(gas.callPost({
        action: 'uploadPhoto',
        sessionToken: techTok,
        base64: `data:image/jpeg;base64,${overBuf.toString('base64')}`
      }).statusCode).toBe(413);

      // Valid JPEG with traversal filename -> sanitized filename with forced .jpg extension, private ACL, and tracked metadata
      const jpgRes = gas.callPost({
        action: 'uploadPhoto',
        sessionToken: techTok,
        receiptNumber: '../../MT-2026-0009;drop',
        name: '../../evil<script>.png',
        base64: `data:image/jpeg;base64,${JPEG_B64}`
      });
      expect(jpgRes.ok).toBe(true);
      expect(jpgRes.mimeType).toBe('image/jpeg');
      expect(jpgRes.sharing).toBe('PRIVATE');
      expect(jpgRes.fileName).toBe('evil_script.jpg');
      expect(jpgRes.fileName).not.toContain('..');
      expect(jpgRes.fileName).not.toContain('/');

      const storedJpg = gas.driveFiles.get(jpgRes.fileId);
      expect(storedJpg.sharingAccess).toBe('PRIVATE');
      expect(storedJpg.sharingPermission).toBe('NONE');
      const meta = JSON.parse(storedJpg.description);
      expect(meta.app).toBe('microERP');
      expect(meta.folder).toBe('microERP_Device_Photos');
      expect(meta.uploadedBy).toBe('tech1');

      // Valid PNG & WEBP also accepted
      const pngRes = gas.callPost({
        action: 'uploadPhoto',
        sessionToken: techTok,
        name: 'front.png',
        base64: `data:image/png;base64,${PNG_B64}`
      });
      expect(pngRes.ok).toBe(true);
      expect(pngRes.mimeType).toBe('image/png');
      expect(pngRes.fileName).toBe('front.png');

      const webpRes = gas.callPost({
        action: 'uploadPhoto',
        sessionToken: techTok,
        name: 'back.webp',
        base64: `data:image/webp;base64,${WEBP_B64}`
      });
      expect(webpRes.ok).toBe(true);
      expect(webpRes.mimeType).toBe('image/webp');
      expect(webpRes.fileName).toBe('back.webp');
    });

    it('deleteReceipt revokes sharing and trashes app-owned Drive photos while leaving unrelated Drive files untouched', () => {
      const gas = createGasHarness({
        Receipts: [
          ['ID', 'ReceiptNumber', 'CustomerName', 'Photo', 'PhotosJSON', 'Devices'],
          [
            'rec_photo_del_1',
            'MT-2026-0777',
            'Karim',
            'https://drive.google.com/uc?export=view&id=file_owned_folder',
            JSON.stringify([
              { fileId: 'file_owned_meta' },
              { url: 'https://drive.google.com/file/d/file_unrelated_ext/view' }
            ]),
            JSON.stringify([{ model: 'iPhone', photos: ['https://lh3.googleusercontent.com/d/file_owned_dev'] }])
          ]
        ]
      });
      gas.seedUser({ id: 'u_adm', name: 'admin1', password: 'AdminPass#1', role: 'admin', superuser: true });
      gas.seedUser({ id: 'u_cash', name: 'cashier1', password: 'CashPass#1', role: 'cashier', sections: 'pos' });

      const ownedByFolder = gas.seedDriveFile({
        id: 'file_owned_folder',
        parents: [gas.mockFolder],
        sharingAccess: 'ANYONE_WITH_LINK',
        sharingPermission: 'VIEW'
      });
      const ownedByMeta = gas.seedDriveFile({
        id: 'file_owned_meta',
        parents: [],
        description: JSON.stringify({ app: 'microERP', folder: 'microERP_Device_Photos' }),
        sharingAccess: 'ANYONE_WITH_LINK',
        sharingPermission: 'VIEW'
      });
      const ownedByDev = gas.seedDriveFile({
        id: 'file_owned_dev',
        parents: [gas.mockFolder],
        sharingAccess: 'ANYONE_WITH_LINK',
        sharingPermission: 'VIEW'
      });
      const unrelatedFile = gas.seedDriveFile({
        id: 'file_unrelated_ext',
        parents: [{ getId: () => 'other_folder', getName: () => 'PersonalDrive' }],
        description: 'Personal tax scan',
        sharingAccess: 'ANYONE_WITH_LINK',
        sharingPermission: 'VIEW'
      });

      const cashTok = gas.callPost({ action: 'login', name: 'cashier1', password: 'CashPass#1' }).sessionToken;
      const admTok = gas.callPost({ action: 'login', name: 'admin1', password: 'AdminPass#1' }).sessionToken;

      // Non-admin rejected
      expect(gas.callPost({ action: 'deleteReceipt', sessionToken: cashTok, id: 'rec_photo_del_1' }).statusCode).toBe(403);
      expect(ownedByFolder.trashed).toBe(false);

      // Admin delete cleans up all 3 app-owned photos and spares unrelated Drive file
      const delRes = gas.callPost({ action: 'deleteReceipt', sessionToken: admTok, id: 'rec_photo_del_1' });
      expect(delRes.ok).toBe(true);
      expect(delRes.cleanedPhotoCount).toBe(3);
      expect(delRes.cleanedPhotoFileIds).toEqual(
        expect.arrayContaining(['file_owned_folder', 'file_owned_meta', 'file_owned_dev'])
      );
      expect(delRes.cleanedPhotoFileIds).not.toContain('file_unrelated_ext');

      for (const owned of [ownedByFolder, ownedByMeta, ownedByDev]) {
        expect(owned.sharingAccess).toBe('PRIVATE');
        expect(owned.sharingPermission).toBe('NONE');
        expect(owned.trashed).toBe(true);
      }

      expect(unrelatedFile.trashed).toBe(false);
      expect(unrelatedFile.sharingAccess).toBe('ANYONE_WITH_LINK');
      expect(unrelatedFile.sharingPermission).toBe('VIEW');
    });
  });

  describe('19. Client Stored-XSS & Inline onclick Attribute XSS Remediation', () => {
    function createXssUiHarness() {
      const localStorage = createWebStorageMock();
      const sessionStorage = createWebStorageMock();
      const elementsById = new Map();

      function makeUiEl(tag = 'div', id = '') {
        const el = {
          tagName: String(tag).toUpperCase(),
          id,
          innerHTML: '',
          textContent: '',
          value: '',
          checked: false,
          disabled: false,
          dataset: {},
          style: { setProperty() {}, removeProperty() {} },
          className: '',
          classList: {
            add() {},
            remove() {},
            toggle() {},
            contains: () => false
          },
          parentNode: null,
          parentElement: null,
          children: [],
          appendChild(child) {
            if (child) {
              child.parentNode = this;
              child.parentElement = this;
              this.children.push(child);
              if (child.id) elementsById.set(child.id, child);
            }
            return child;
          },
          remove() {
            if (this.id) elementsById.delete(this.id);
            if (this.parentNode && Array.isArray(this.parentNode.children)) {
              const idx = this.parentNode.children.indexOf(this);
              if (idx >= 0) this.parentNode.children.splice(idx, 1);
            }
            this.parentNode = null;
            this.parentElement = null;
          },
          addEventListener() {},
          removeEventListener() {},
          setAttribute() {},
          getAttribute() {
            return null;
          },
          removeAttribute() {},
          closest() {
            return null;
          },
          querySelector(sel) {
            if (sel && sel.startsWith('#')) {
              const targetId = sel.slice(1);
              if (!elementsById.has(targetId)) elementsById.set(targetId, makeUiEl('div', targetId));
              return elementsById.get(targetId);
            }
            return makeUiEl('div');
          },
          querySelectorAll() {
            return [];
          },
          focus() {}
        };
        return el;
      }

      const appEl = makeUiEl('div', 'app');
      const toastEl = makeUiEl('div', 'toastContainer');
      const mainEl = makeUiEl('div', 'main');
      const slotEl = makeUiEl('div', 'unifiedSelectionTopSlot');
      const bodyEl = makeUiEl('body', '');
      elementsById.set('app', appEl);
      elementsById.set('toastContainer', toastEl);
      elementsById.set('main', mainEl);
      elementsById.set('unifiedSelectionTopSlot', slotEl);

      const TRANSIENT_IDS = new Set([
        'printMount',
        'unifiedSelectionBar',
        'receiptDetailModalOverlay',
        'receiptActionSheetOverlay',
        'customerActionSheetOverlay'
      ]);

      const documentObj = {
        body: bodyEl,
        documentElement: makeUiEl('html'),
        getElementById(id) {
          if (elementsById.has(id)) return elementsById.get(id);
          if (TRANSIENT_IDS.has(id) || String(id).endsWith('Overlay')) return null;
          const el = makeUiEl('div', id);
          elementsById.set(id, el);
          return el;
        },
        createElement(tag) {
          return makeUiEl(tag);
        },
        querySelector(sel) {
          if (sel && sel.startsWith('#')) return this.getElementById(sel.slice(1));
          return null;
        },
        querySelectorAll() {
          return [];
        },
        addEventListener() {}
      };

      const ctx = {
        localStorage,
        sessionStorage,
        navigator: { onLine: true },
        document: documentObj,
        crypto: webcrypto,
        TextEncoder,
        TextDecoder,
        URLSearchParams,
        AbortController,
        setTimeout,
        clearTimeout,
        setInterval: () => 1,
        clearInterval: () => {},
        location: { hash: '', href: 'http://localhost/' },
        console: { log() {}, info() {}, warn() {}, error() {} },
        fetch: async () => ({ ok: true, json: async () => ({ ok: true }) }),
        JsBarcode: () => {},
        QRCodeGenerator: { toSvg: () => '<svg></svg>' },
        applyTheme: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => {}
      };
      ctx.window = ctx;
      ctx.self = ctx;
      ctx.global = ctx;
      ctx.globalThis = ctx;

      const buildJs = fs.readFileSync(path.join(ROOT_DIR, 'app-modular/build.js'), 'utf8');
      const jsFilesMatch = buildJs.match(/const jsFiles = \[([\s\S]*?)\];/);
      const relFiles = [...jsFilesMatch[1].matchAll(/'([^']+\.js)'/g)]
        .map((m) => m[1])
        .filter((f) => f !== 'js/modules/20-app-boot.js');

      vm.createContext(ctx);
      for (const rel of relFiles) {
        const full = path.join(ROOT_DIR, 'app-modular', rel);
        vm.runInContext(fs.readFileSync(full, 'utf8'), ctx, { filename: rel });
      }
      ctx.state = vm.runInContext('state', ctx);
      return { ctx, documentObj, appEl, toastEl, mainEl, elementsById };
    }

    it('escapes stored-XSS payloads across 03-utils, 09-shell, 10d, 11b, 11e, 17f, and 18e, and strips single quotes in extractCustomerTitle', () => {
      const { ctx, documentObj, appEl, toastEl } = createXssUiHarness();
      const xss = '<img src=x onerror=alert(1)>';
      const taXss = '</textarea><script>alert(1)</script>';

      // 03-utils: extractCustomerTitle strips single/double/backtick quotes
      expect(ctx.extractCustomerTitle("'أستاذ'")).toBe('أستاذ');
      expect(ctx.extractCustomerTitle({ CustomerTitle: '"`مهندس`\'' })).toBe('مهندس');

      // 03-utils: showToast escapes HTML
      ctx.showToast(xss, 'info', 5000);
      expect(toastEl.children[0].innerHTML).not.toContain('<img');
      expect(toastEl.children[0].innerHTML).toContain('&lt;img src=x onerror=alert(1)&gt;');

      // 09-shell: renderExecutiveCommandCenter escapes shopName, logoUrl, user.name, and recentOps
      ctx.state.user = { name: `Admin${xss}`, role: 'admin', sections: 'all' };
      ctx.state.settings = { shopName: `Shop${xss}`, logoUrl: `" onerror="alert(1)` };
      ctx.state.receipts = [{ id: 'r1', receiptNumber: `MT${xss}`, customerName: `Cust${xss}`, deviceType: `Dev${xss}`, status: `St${xss}` }];
      ctx.renderExecutiveCommandCenter(appEl);
      expect(appEl.innerHTML).not.toContain('<img src=x');
      expect(appEl.innerHTML).not.toContain('" onerror="alert(1)');
      expect(appEl.innerHTML).toContain('&lt;img src=x onerror=alert(1)&gt;');

      // 10d: openReceiptDetail escapes faultNotes inside #eFaultNotes textarea
      ctx.state.technicians = [`Tech${xss}`];
      ctx.openReceiptDetail({
        id: 'r_xss',
        receiptNumber: `MT-${xss}`,
        customer: { name: `Cust${xss}`, phone: '0100' },
        device: { category: 'Phone', brand: 'Apple', model: '15' },
        faultNotes: taXss,
        faults: [],
        status: 'قيد الفحص'
      });
      const detailOverlay = documentObj.body.children[documentObj.body.children.length - 1];
      expect(detailOverlay.innerHTML).not.toContain('</textarea><script>');
      expect(detailOverlay.innerHTML).toContain('&lt;/textarea&gt;&lt;script&gt;alert(1)&lt;/script&gt;');

      // 11b: openReIntakeDeviceModal escapes previousReceipt.receiptNumber inside #reIntakeNotes
      ctx.openReIntakeDeviceModal({
        id: 'r_prev',
        receiptNumber: taXss,
        customer: { name: 'Ali', phone: '010' },
        device: { category: 'Laptop', brand: 'Dell', model: 'XPS' },
        faults: []
      });
      const reIntakeOverlay = documentObj.body.children[documentObj.body.children.length - 1];
      expect(reIntakeOverlay.innerHTML).not.toContain('</textarea><script>');
      expect(reIntakeOverlay.innerHTML).toContain('&lt;/textarea&gt;&lt;script&gt;alert(1)&lt;/script&gt;');

      // 11e: openInvoiceModal & openInvoicePrint escape CustomerName, Items, Notes
      const xssInv = {
        ID: 'inv_xss',
        InvoiceNumber: `INV${xss}`,
        Date: '2026-11-29',
        DueDate: '2026-11-29',
        CustomerName: `Cust${xss}`,
        CustomerPhone: '01012345678',
        CustomerTaxNumber: `TX${xss}`,
        CustomerAddress: `Addr${xss}`,
        Items: [{ Name: `Item${xss}`, Qty: 1, Price: 100 }],
        Subtotal: 100,
        TaxPercent: 0,
        TaxAmount: 0,
        Discount: 0,
        Total: 100,
        AmountPaid: 0,
        Remaining: 100,
        Status: 'غير مدفوعة (آجلة)',
        PaymentMethod: 'نقدي',
        Notes: taXss
      };
      ctx.openInvoiceModal(xssInv);
      const invOverlay = documentObj.body.children[documentObj.body.children.length - 1];
      expect(invOverlay.innerHTML).not.toContain('<img src=x');
      expect(invOverlay.innerHTML).not.toContain('</textarea><script>');

      ctx.openInvoicePrint(xssInv, 'invoice');
      const printMount = documentObj.getElementById('printMount');
      expect(printMount.innerHTML).not.toContain('<img src=x');
      expect(printMount.innerHTML).toContain('&lt;img src=x onerror=alert(1)&gt;');

      // 17f: renderAuditCenterPage escapes audit action & request status/id
      const auditMain = documentObj.createElement('div');
      ctx.state.auditTab = 'logs';
      ctx.state.auditLogs = [{ id: 'a1', timestamp: '2026-11-29T00:00:00Z', user: 'u1', action: xss, section: 'sec', details: xss }];
      ctx.state.authRequests = [{ id: `req${xss}`, status: `st${xss}`, action: xss }];
      ctx.renderAuditCenterPage(auditMain);
      expect(auditMain.innerHTML).not.toContain('<img src=x');
      expect(auditMain.innerHTML).toContain('&lt;img src=x onerror=alert(1)&gt;');

      // 18e: renderBarcodeStudioContent escapes option labels/values
      const bsMain = documentObj.createElement('div');
      ctx.state.barcodeTab = 'inventory';
      ctx.state.barcodeStudio.customBarcode = '';
      ctx.state.inventory = [{ id: `itm${xss}`, Name: `Part${xss}`, SellPrice: 50, Barcode: `BC${xss}` }];
      ctx.renderBarcodeStudioContent(bsMain);
      expect(bsMain.innerHTML).not.toContain('<img src=x');
      expect(bsMain.innerHTML).toContain('&lt;img src=x onerror=alert(1)&gt;');
    });

    it('eliminates inline onclick/escapeJsString across 10b, 10c, and 16 and safely delegates via escaped data-* attributes', () => {
      const targetFiles = [
        'app-modular/js/modules/10b-receipts-list.js',
        'app-modular/js/modules/10c-receipt-actions.js',
        'app-modular/js/modules/16-suppliers-purchases.js'
      ];
      for (const rel of targetFiles) {
        const src = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
        expect(src).not.toMatch(/\bon(?:click|dblclick|change)\s*=\s*["']/i);
        expect(src).not.toMatch(/\bescapeJsString\b/);
      }

      const { ctx, documentObj, mainEl } = createXssUiHarness();
      const attrXss = `') ; alert(1); // " <img src=x onerror=alert(1)>`;

      // 10b: archiveTable & archiveCards escape data-* attributes with zero inline handlers
      const receipt = {
        id: `id_${attrXss}`,
        receiptNumber: `MT_${attrXss}`,
        customer: { name: `Ali${attrXss}`, phone: '', title: '' },
        device: { category: 'Phone', brand: 'Samsung', model: 'S24' },
        faults: [],
        status: 'قيد الفحص',
        cost: 100
      };
      const tableHtml = ctx.archiveTable([receipt]);
      const cardsHtml = ctx.archiveCards([receipt]);
      expect(tableHtml).not.toMatch(/\bon(?:click|dblclick|change)\s*=/i);
      expect(cardsHtml).not.toMatch(/\bon(?:click|dblclick|change)\s*=/i);
      expect(tableHtml).not.toContain('<img src=x');
      expect(cardsHtml).not.toContain('<img src=x');
      expect(tableHtml).toContain('data-receipt-id=');
      expect(cardsHtml).toContain('data-receipt-id=');

      // 16: renderSuppliers escapes data-sup-name with zero inline handlers
      ctx.state.suppliers = [{ Name: `Sup${attrXss}`, Phone: '01000000001', Notes: `Note${attrXss}` }];
      ctx.renderSuppliers(mainEl);
      expect(mainEl.innerHTML).not.toMatch(/\bon(?:click|dblclick)\s*=/i);
      expect(mainEl.innerHTML).not.toContain('<img src=x');
      expect(mainEl.innerHTML).toContain('data-sup-name=');

      // 10c: renderUnifiedSelectionBar & openCustomerActionSheet escape data-* and dispatch via dataset
      const statementCalls = [];
      ctx.openCustomerStatementModal = (name, phone) => {
        statementCalls.push({ name, phone });
      };
      ctx.state.tab = 'customers';
      ctx.state.selectedCustomerId = `Cust${attrXss}`;
      ctx.state.customers = [{ name: `Cust${attrXss}`, phone: '01099', email: 'a@b.c' }];
      ctx.renderUnifiedSelectionBar();
      const bar = documentObj.getElementById('unifiedSelectionBar');
      expect(bar.innerHTML).not.toMatch(/\bonclick\s*=/i);
      expect(bar.innerHTML).not.toContain('<img src=x');
      expect(bar.innerHTML).toContain('data-bar-action="cust-statement"');

      // Simulate click on selection bar button carrying raw dataset values
      const fakeBtn = {
        dataset: { barAction: 'cust-statement', custName: `Cust${attrXss}`, custPhone: '01099' }
      };
      bar.onclick({ target: { closest: () => fakeBtn } });
      expect(statementCalls).toEqual([{ name: `Cust${attrXss}`, phone: '01099' }]);

      // 10c: openCustomerActionSheet escapes HTML/attributes and omits inline onclick
      ctx.openCustomerActionSheet(`Cust${attrXss}`, `010${attrXss}`, '', `mail${attrXss}@x.com`);
      const custSheet = documentObj.body.children[documentObj.body.children.length - 1];
      expect(custSheet.innerHTML).not.toMatch(/\bonclick\s*=/i);
      expect(custSheet.innerHTML).not.toContain('<img src=x');
      expect(custSheet.innerHTML).toContain('data-cust-sheet-action=');
    });
  });
});
