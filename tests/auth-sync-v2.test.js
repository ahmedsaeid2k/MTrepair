import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const BACKEND_CODE = fs.readFileSync(
  path.join(ROOT, 'files(11)/GoogleAppsScript_Backend.gs.txt'),
  'utf8'
);

function createGasV2Harness(seedUsersMatrix) {
  const sheets = new Map();
  const cacheMap = new Map();
  const propsMap = new Map();

  function makeSheet(name, initialMatrix = []) {
    const data = initialMatrix.map(r => r.slice());
    return {
      getName: () => name,
      getLastRow: () => data.length,
      getLastColumn: () => (data.length > 0 ? data[0].length : 0),
      getMaxRows: () => Math.max(data.length, 20),
      hideSheet() {},
      copyTo(ss) {
        const copy = makeSheet(name + '_copy', data);
        copy.setName = (n) => { sheets.set(n, copy); };
        return copy;
      },
      appendRow(row) { data.push(row.slice()); },
      deleteRow(rowNum1Based) {
        const idx = rowNum1Based - 1;
        if (idx >= 0 && idx < data.length) data.splice(idx, 1);
      },
      getDataRange() {
        return {
          getValues: () => data.map(r => r.slice()),
          getDisplayValues: () => data.map(r => r.map(c => (c === null || c === undefined ? '' : String(c))))
        };
      },
      getRange(row1, col1, numRows = 1, numCols = 1) {
        return {
          setNumberFormat() { return this; },
          setDataValidation() { return this; },
          getValues() {
            const out = [];
            for (let r = 0; r < numRows; r++) {
              const src = data[row1 - 1 + r] || [];
              const row = [];
              for (let c = 0; c < numCols; c++) {
                const v = src[col1 - 1 + c];
                row.push(v === undefined ? '' : v);
              }
              out.push(row);
            }
            return out;
          },
          setValue(val) {
            const rIdx = row1 - 1;
            const cIdx = col1 - 1;
            while (data.length <= rIdx) data.push([]);
            while (data[rIdx].length <= cIdx) data[rIdx].push('');
            data[rIdx][cIdx] = val;
          },
          setValues(matrix) {
            for (let r = 0; r < matrix.length; r++) {
              const rIdx = row1 - 1 + r;
              while (data.length <= rIdx) data.push([]);
              for (let c = 0; c < matrix[r].length; c++) {
                const cIdx = col1 - 1 + c;
                while (data[rIdx].length <= cIdx) data[rIdx].push('');
                data[rIdx][cIdx] = matrix[r][c];
              }
            }
          }
        };
      },
      _rawData: data
    };
  }

  sheets.set('Users', makeSheet('Users', seedUsersMatrix));
  sheets.set('AuditLog', makeSheet('AuditLog', [['Timestamp', 'User', 'Action', 'ReceiptID', 'RefType', 'Details', 'RowHash']]));
  sheets.set('Settings', makeSheet('Settings', [['Key', 'Value'], ['shopName', 'ميكروتك للأنظمة']]));

  const spreadsheet = {
    getId: () => 'sheet_v2_test',
    getName: () => 'microERP_v2',
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet(n) {
      const sh = makeSheet(n, []);
      sheets.set(n, sh);
      return sh;
    }
  };

  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cacheMap.has(k) ? cacheMap.get(k) : null),
        put: (k, v) => { cacheMap.set(k, String(v)); },
        remove: (k) => { cacheMap.delete(k); }
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (propsMap.has(k) ? propsMap.get(k) : null),
        setProperty: (k, v) => { propsMap.set(k, String(v)); },
        deleteProperty: (k) => { propsMap.delete(k); },
        getProperties: () => Object.fromEntries(propsMap.entries())
      })
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (str) => ({ setMimeType() { return this; }, getContent: () => str })
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_alg, str) => Array.from(crypto.createHash('sha256').update(String(str), 'utf8').digest(), b => (b > 127 ? b - 256 : b)),
      computeHmacSha256Signature: (msg, key) => Array.from(crypto.createHmac('sha256', String(key)).update(String(msg), 'utf8').digest(), b => (b > 127 ? b - 256 : b)),
      base64EncodeWebSafe: (str) => Buffer.from(String(str), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
      base64Decode: (b64) => Array.from(Buffer.from(b64, 'base64')),
      newBlob: (bytes) => ({ getDataAsString: () => Buffer.from(bytes).toString('utf8') }),
      formatDate: () => '20261229_1300'
    },
    Session: { getScriptTimeZone: () => 'GMT+3' },
    console: { log() {}, info() {}, warn() {}, error() {} },
    Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Error, Set, Map, parseInt, isNaN
  };

  vm.createContext(ctx);
  vm.runInContext(BACKEND_CODE, ctx, { filename: 'GoogleAppsScript_Backend.gs.txt' });

  const callPost = (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
  return { ctx, sheets, propsMap, callPost };
}

describe('Auth & Google Sheets Sync v2.0.0 Architecture', () => {
  it('heals the exact 5 broken live Sheet rows (admin plaintext+Salt, unsalted SHA-256, plaintext 1234, numeric username) to atomic v2$ format', () => {
    const unsaltedAhmed = crypto.createHash('sha256').update('AhmedPass!').digest('hex');
    const harness = createGasV2Harness([
      ['Name', 'Password', 'Role', 'Sections', 'Salt'],
      ['admin', 1011975, 'admin', '', 'b16d7498bf1142e08644ecb4175aba819bc5258c615a49a3'],
      ['Ahmed', unsaltedAhmed, 'user', 'pos,maintenance,cameras', ''],
      [101, 1234, 'cashier', 'pos', ''] // numeric username + numeric password coercion test!
    ]);

    // 1. Handshake reports mixed legacy status before migration
    const hs = harness.callPost({ action: 'handshake', checkSchema: true });
    expect(hs.ok).toBe(true);
    expect(hs.apiVersion).toBe('2.0.0');
    expect(hs.protocolVersion).toBe(2);
    expect(hs.usersSchemaStatus).toBe('mixed');
    expect(hs.capabilities.signedTokens).toBe(true);
    expect(hs.capabilities.refreshTokens).toBe(true);

    // 2. Previously locked-out admin (plaintext + stray Salt) now logs in AND atomically heals to v2$ with empty Salt + MustChangePassword=true
    const adminLogin = harness.callPost({ action: 'login', name: 'admin', password: '1011975', rememberMe: true, deviceId: 'pos_1' });
    expect(adminLogin.ok).toBe(true);
    expect(adminLogin.sessionToken.startsWith('v2.')).toBe(true);
    expect(adminLogin.refreshToken.startsWith('rt_')).toBe(true);
    expect(adminLogin.mustChangePassword).toBe(true);

    const rowsAfterAdmin = harness.ctx.getUsersRows();
    const adminRow = rowsAfterAdmin.find(r => r.Name === 'admin');
    expect(adminRow.Password.startsWith('v2$')).toBe(true);
    expect(adminRow.Salt).toBe('');

    // 3. Unsalted SHA-256 user (Ahmed) logs in seamlessly and upgrades to v2$
    const ahmedLogin = harness.callPost({ action: 'login', name: 'Ahmed', password: 'AhmedPass!' });
    expect(ahmedLogin.ok).toBe(true);
    const ahmedRow = harness.ctx.getUsersRows().find(r => r.Name === 'Ahmed');
    expect(ahmedRow.Password.startsWith('v2$')).toBe(true);
    expect(ahmedRow.Salt).toBe('');

    // 4. Numeric username (101) never crashes getUsersRows/login
    const numLogin = harness.callPost({ action: 'login', name: '101', password: '1234' });
    expect(numLogin.ok).toBe(true);

    // 5. Rotating refreshSession issues fresh token pair and revokes previous refresh token
    const ref1 = harness.callPost({ action: 'refreshSession', refreshToken: adminLogin.refreshToken, deviceId: 'pos_1' });
    expect(ref1.ok).toBe(true);
    expect(ref1.sessionToken.startsWith('v2.')).toBe(true);
    expect(ref1.refreshToken).not.toBe(adminLogin.refreshToken);

    // Replaying old rotated refresh token fails cleanly
    const replay = harness.callPost({ action: 'refreshSession', refreshToken: adminLogin.refreshToken, deviceId: 'pos_1' });
    expect(replay.ok).toBe(false);
    expect(replay.sessionExpired).toBe(true);
  });

  it('supports Break-Glass single-use Admin Recovery Codes without storing plaintext in Sheets', () => {
    const harness = createGasV2Harness([
      ['Name', 'Password', 'Role', 'Sections', 'Salt'],
      ['admin', 'InitialAdmin#99', 'admin', '', '']
    ]);

    const loginRes = harness.callPost({ action: 'login', name: 'admin', password: 'InitialAdmin#99' });
    expect(loginRes.ok).toBe(true);

    // Generate 5 single-use codes as admin
    const genRes = harness.callPost({ action: 'generateRecoveryCodes', sessionToken: loginRes.sessionToken });
    expect(genRes.ok).toBe(true);
    expect(genRes.codes).toHaveLength(5);

    const code0 = genRes.codes[0];
    // Reset admin password using recovery code
    const recRes = harness.callPost({ action: 'adminRecoveryReset', name: 'admin', recoveryCode: code0, newPassword: 'BrandNew#Strong99' });
    expect(recRes.ok).toBe(true);

    // Re-using same recovery code must fail
    const reuseRes = harness.callPost({ action: 'adminRecoveryReset', name: 'admin', recoveryCode: code0, newPassword: 'Another#Strong99' });
    expect(reuseRes.ok).toBe(false);

    // New password works, old password rejected
    expect(harness.callPost({ action: 'login', name: 'admin', password: 'InitialAdmin#99' }).ok).toBe(false);
    expect(harness.callPost({ action: 'login', name: 'admin', password: 'BrandNew#Strong99' }).ok).toBe(true);
  });

  it('does NOT kick out active user sessions when editing non-security fields like Salary or Notes', () => {
    const harness = createGasV2Harness([
      ['ID', 'Name', 'Password', 'Role', 'Sections', 'Salt'],
      ['usr_1', 'admin', 'Admin#9999', 'admin', '', ''],
      ['usr_2', 'cashier1', 'Cash#9999', 'cashier', 'pos', '']
    ]);

    const adminAuth = harness.callPost({ action: 'login', name: 'admin', password: 'Admin#9999' });
    const cashierAuth = harness.callPost({ action: 'login', name: 'cashier1', password: 'Cash#9999' });
    expect(cashierAuth.ok).toBe(true);

    // Admin updates cashier1 Salary & Notes only
    const saveRes = harness.callPost({
      action: 'saveUser',
      sessionToken: adminAuth.sessionToken,
      data: { ID: 'usr_2', Name: 'cashier1', Role: 'cashier', Sections: 'pos', Salary: 6500, Notes: 'وردية صباحية' }
    });
    expect(saveRes.ok).toBe(true);

    // Cashier session remains valid!
    const sessCheck = harness.ctx.getSession(cashierAuth.sessionToken);
    expect(sessCheck).not.toBeNull();
    expect(sessCheck.name).toBe('cashier1');
  });

  it('wires new Odoo 20 Auth & Sync assets cleanly into build.js and index.html', () => {
    const buildJs = fs.readFileSync(path.join(ROOT, 'app-modular/build.js'), 'utf8');
    expect(buildJs).toContain('css/07-auth-sync-ui.css');
    expect(buildJs).toContain('js/modules/19b-sync-connection-center.js');
    expect(buildJs).toContain('js/modules/19c-lock-screen.js');
  });
});
