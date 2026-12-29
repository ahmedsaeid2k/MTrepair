import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import GasV3Transport from '../app-modular/js/core/02e-transport-gas.js';

const ROOT = process.cwd();
const BACKEND_CODE = fs.readFileSync(
  path.join(ROOT, 'files(11)/GoogleAppsScript_Backend.gs.txt'),
  'utf8'
);

const VALID_GAS_URL = 'https://script.google.com/macros/s/AKfycbzSJpD2jKfkitaYOezTzLU_ejcxpSR6zmB-F-Axd9d3Rb22v4JPSkbfdMIzx08huKu0/exec';

function createGasV3Harness(options = {}) {
  const sheets = new Map();
  const cacheMap = new Map();
  const propsMap = new Map();
  const counters = {
    getActiveSpreadsheet: 0,
    waitLock: 0,
    inventorySetValue: 0,
    inventorySetValues: 0,
    menusCreated: []
  };

  function makeSheet(name, initialMatrix = []) {
    const data = initialMatrix.map(r => r.slice());
    let hidden = false;
    return {
      getName: () => name,
      getLastRow: () => data.length,
      getLastColumn: () => (data.length > 0 ? data[0].length : 0),
      getMaxRows: () => Math.max(data.length, 20),
      isHidden: () => hidden,
      hideSheet() { hidden = true; },
      clearContents() { data.length = 0; },
      copyTo() {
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
          getValue() {
            const r = data[row1 - 1];
            return r && r[col1 - 1] !== undefined ? r[col1 - 1] : '';
          },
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
            if (name === 'Inventory') counters.inventorySetValue++;
            const rIdx = row1 - 1;
            const cIdx = col1 - 1;
            while (data.length <= rIdx) data.push([]);
            while (data[rIdx].length <= cIdx) data[rIdx].push('');
            data[rIdx][cIdx] = val;
          },
          setValues(matrix) {
            if (name === 'Inventory') counters.inventorySetValues++;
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

  const spreadsheet = {
    getId: () => 'sheet_v3_test',
    getName: () => 'microERP_v3',
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet(n) {
      const sh = makeSheet(n, []);
      sheets.set(n, sh);
      return sh;
    }
  };

  const uiMenuBuilder = (menuTitle) => {
    const items = [];
    const builder = {
      addItem(label, fn) { items.push({ label, fn }); return builder; },
      addToUi() { counters.menusCreated.push({ title: menuTitle, items }); }
    };
    return builder;
  };

  const ctx = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => {
        counters.getActiveSpreadsheet++;
        return spreadsheet;
      },
      getUi: () => ({
        createMenu: (title) => uiMenuBuilder(title),
        alert() {},
        prompt: () => ({ getSelectedButton: () => 'CANCEL', getResponseText: () => '' }),
        Button: { OK: 'OK', CANCEL: 'CANCEL' },
        ButtonSet: { OK: 'OK', OK_CANCEL: 'OK_CANCEL' }
      })
    },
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
    LockService: {
      getScriptLock: () => ({
        waitLock() { counters.waitLock++; },
        releaseLock() {}
      })
    },
    ScriptApp: {
      getProjectTriggers: () => [],
      deleteTrigger() {},
      newTrigger: () => ({
        timeBased: () => ({
          everyDays: () => ({
            atHour: () => ({ create() {} })
          })
        })
      })
    },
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
      formatDate: (d) => new Date(d).toISOString().slice(0, 19)
    },
    Session: { getScriptTimeZone: () => 'GMT+3' },
    console: { log() {}, info() {}, warn() {}, error() {} },
    Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Error, Set, Map, parseInt, isNaN
  };

  vm.createContext(ctx);
  vm.runInContext(BACKEND_CODE, ctx, { filename: 'GoogleAppsScript_Backend.gs.txt' });
  const allowedHeaders = vm.runInContext('ALLOWED_HEADERS', ctx);

  if (options.minimalSchema) {
    // Minimal legacy schema for self-healing schema upgrade test
    sheets.set('Users', makeSheet('Users', [
      ['ID', 'Name', 'Password', 'Salt', 'Role', 'Sections', 'Superuser', 'Status'],
      ['u_admin', 'admin', 'Admin#2026', '', 'admin', '', true, 'active'],
      ['u_cash', 'cashier1', 'Cash#2026', '', 'cashier', 'pos', false, 'active']
    ]));
    sheets.set('Customers', makeSheet('Customers', [
      ['Name', 'Phone', 'Email'],
      ['أحمد علي', '01012345678', 'ahmed@test.com']
    ]));
    sheets.set('Receipts', makeSheet('Receipts', [
      ['ID', 'ReceiptNumber', 'CustomerName', 'Cost'],
      ['rec_legacy_1', 'MT-2026-0001', 'أحمد علي', 350]
    ]));
    sheets.set('Settings', makeSheet('Settings', [
      ['Key', 'Value'],
      ['shopName', 'ميكروتك']
    ]));
    sheets.set('AuditLog', makeSheet('AuditLog', [allowedHeaders.AuditLog]));
  } else {
    for (const [sheetName, headers] of Object.entries(allowedHeaders)) {
      sheets.set(sheetName, makeSheet(sheetName, [headers]));
    }
    // Seed default users (admin, cashier, technician)
    const uSh = sheets.get('Users');
    const uHdrs = allowedHeaders.Users;
    const addUserRow = (obj) => {
      uSh.appendRow(uHdrs.map(h => (obj[h] !== undefined ? obj[h] : '')));
    };
    addUserRow({ ID: 'u_admin', Name: 'admin', Password: 'Admin#2026', Role: 'admin', Sections: '', Superuser: true, Status: 'active' });
    addUserRow({ ID: 'u_cash', Name: 'cashier1', Password: 'Cash#2026', Role: 'cashier', Sections: 'pos', Superuser: false, Status: 'active' });
    addUserRow({ ID: 'u_tech', Name: 'tech1', Password: 'Tech#2026', Role: 'technician', Sections: 'maintenance', Superuser: false, Status: 'active' });

    // Seed settings including a secret gemini key
    const setSh = sheets.get('Settings');
    const sHdrs = allowedHeaders.Settings;
    setSh.appendRow(sHdrs.map(h => ({ Key: 'shopName', Value: 'ميكروتك للأنظمة' }[h] ?? '')));
    setSh.appendRow(sHdrs.map(h => ({ Key: 'geminiApiKey', Value: 'AIzaSySECRET_TEST_KEY_1234567890' }[h] ?? '')));

    // Seed basic CoA accounts for journal entries
    const accSh = sheets.get('Accounts');
    const aHdrs = allowedHeaders.Accounts;
    [
      { Code: '1101', Name: 'الخزينة الرئيسية', Type: 'الأصول', Nature: 'مدين' },
      { Code: '1102', Name: 'البنك', Type: 'الأصول', Nature: 'مدين' },
      { Code: '1103', Name: 'العملاء', Type: 'الأصول', Nature: 'مدين' },
      { Code: '1104', Name: 'المخزون', Type: 'الأصول', Nature: 'مدين' },
      { Code: '2101', Name: 'الموردون', Type: 'الخصوم', Nature: 'دائن' },
      { Code: '2102', Name: 'عربون العملاء', Type: 'الخصوم', Nature: 'دائن' },
      { Code: '4101', Name: 'إيرادات المبيعات', Type: 'الإيرادات', Nature: 'دائن' },
      { Code: '4201', Name: 'إيرادات متنوعة', Type: 'الإيرادات', Nature: 'دائن' },
      { Code: '5102', Name: 'تكلفة البضاعة المباعة', Type: 'المصروفات', Nature: 'مدين' },
      { Code: '5208', Name: 'مصروفات تشغيلية', Type: 'المصروفات', Nature: 'مدين' },
      { Code: '5209', Name: 'فروق الجرد', Type: 'المصروفات', Nature: 'مدين' }
    ].forEach(a => accSh.appendRow(aHdrs.map(h => (a[h] !== undefined ? a[h] : ''))));
  }

  const callPost = (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
  const callGet = (parameter) => JSON.parse(ctx.doGet({ parameter }).getContent());
  const loginAs = (name, password) => callPost({ action: 'login', name, password, rememberMe: true, deviceId: 'dev_test' });

  return { ctx, sheets, cacheMap, propsMap, counters, allowedHeaders, callPost, callGet, loginAs };
}

describe('Google Apps Script Backend v3.0.0 — Sync Engine & Gap Fixes', () => {
  it('executes CacheService Zero-Read Fast Path with 0 SpreadsheetApp calls and 0 ScriptLock waits', () => {
    const h = createGasV3Harness();
    const adminAuth = h.loginAs('admin', 'Admin#2026');
    expect(adminAuth.ok).toBe(true);
    expect(adminAuth.capabilities.syncV3).toBe(true);
    expect(adminAuth.syncProtocolVersion).toBe(3);

    // Seed SYNC_REV = 7 into PropertiesService & CacheService
    h.propsMap.set('SYNC_REV', '7');
    h.cacheMap.set('sync_rev', '7');
    h.cacheMap.set('min_sync_rev', '1');

    // Reset counters right before Fast Path calls
    h.counters.getActiveSpreadsheet = 0;
    h.counters.waitLock = 0;

    // 1. syncRevCheck over POST
    const revPost = h.callPost({
      action: 'syncRevCheck',
      sessionToken: adminAuth.sessionToken,
      sinceRev: 7
    });
    expect(revPost.ok).toBe(true);
    expect(revPost.apiVersion).toBe('3.0.0');
    expect(revPost.protocolVersion).toBe(3);
    expect(revPost.unchanged).toBe(true);
    expect(revPost.serverRev).toBe(7);
    expect(revPost.fullResyncRequired).toBe(false);
    expect(h.counters.getActiveSpreadsheet).toBe(0);
    expect(h.counters.waitLock).toBe(0);

    // 2. syncRevCheck over GET
    const revGet = h.callGet({
      action: 'syncRevCheck',
      sessionToken: adminAuth.sessionToken,
      sinceRev: '7'
    });
    expect(revGet.ok).toBe(true);
    expect(revGet.unchanged).toBe(true);
    expect(h.counters.getActiveSpreadsheet).toBe(0);
    expect(h.counters.waitLock).toBe(0);

    // 3. syncBatch with empty ops & unchanged sinceRev
    const batchFast = h.callPost({
      action: 'syncBatch',
      sessionToken: adminAuth.sessionToken,
      deviceId: 'pos_1',
      sinceRev: 7,
      ops: []
    });
    expect(batchFast.ok).toBe(true);
    expect(batchFast.unchanged).toBe(true);
    expect(batchFast.serverRev).toBe(7);
    expect(batchFast.acks).toEqual([]);
    expect(batchFast.deltas).toEqual({});
    expect(batchFast.hasMore).toBe(false);
    expect(h.counters.getActiveSpreadsheet).toBe(0);
    expect(h.counters.waitLock).toBe(0);
  });

  it('executes a 50-op syncBatch in 1 ScriptLock with causal order, 2-phase idempotency, OCC _Rev conflict, and PROV- canonical numbering', () => {
    const h = createGasV3Harness();
    const adminAuth = h.loginAs('admin', 'Admin#2026');
    const tok = adminAuth.sessionToken;

    // Build 50 causal operations in a single syncBatch:
    // 10 customers + 20 receipts (first one with PROV- number) + 15 inventory items + 5 shifts = 50 ops
    const ops = [];
    for (let i = 1; i <= 10; i++) {
      ops.push({
        clientRef: `cref_cust_${i}`,
        action: 'saveCustomer',
        collection: 'customers',
        entityId: `عميل ${i}`,
        payload: { data: { Name: `عميل ${i}`, Phone: `010000000${i}`, Title: 'أ/' } }
      });
    }
    for (let i = 1; i <= 20; i++) {
      const isProv = i === 1;
      const provNumber = isProv ? 'MT-2026-PROV-A1B2-0001' : '';
      ops.push({
        clientRef: `cref_rec_${i}`,
        action: 'saveReceipt',
        collection: 'receipts',
        entityId: `rec_batch_${i}`,
        provisionalNumber: provNumber,
        payload: {
          data: {
            ID: `rec_batch_${i}`,
            ReceiptNumber: isProv ? provNumber : `MT-2026-${String(100 + i).padStart(4, '0')}`,
            Date: '2026-12-29',
            CustomerName: `عميل ${((i - 1) % 10) + 1}`,
            Cost: 250 + i,
            OtherAccountAmount: 50,
            Status: 'قيد الفحص'
          }
        }
      });
    }
    for (let i = 1; i <= 15; i++) {
      ops.push({
        clientRef: `cref_inv_${i}`,
        action: 'saveInventoryItem',
        collection: 'inventory',
        entityId: `inv_batch_${i}`,
        payload: {
          data: {
            ID: `inv_batch_${i}`,
            Name: `صنف ${i}`,
            Category: 'صيانة',
            Quantity: 10,
            PurchasePrice: 100,
            SellPrice: 150
          }
        }
      });
    }
    for (let i = 1; i <= 5; i++) {
      ops.push({
        clientRef: `cref_shift_${i}`,
        action: 'saveShift',
        collection: 'shifts',
        entityId: `shift_batch_${i}`,
        payload: {
          data: {
            id: `shift_batch_${i}`,
            shiftNumber: i,
            cashierName: 'admin',
            openingFloat: 500,
            status: 'closed',
            actualCash: 1200
          }
        }
      });
    }

    expect(ops).toHaveLength(50);

    h.counters.waitLock = 0;
    h.counters.getActiveSpreadsheet = 0;
    const res1 = h.callPost({
      action: 'syncBatch',
      sessionToken: tok,
      deviceId: 'pos_main',
      sinceRev: 0,
      ops
    });

    expect(res1.ok).toBe(true);
    expect(res1.apiVersion).toBe('3.0.0');
    expect(res1.protocolVersion).toBe(3);
    // Executed under ONE ScriptLock and ONE SpreadsheetApp lookup!
    expect(h.counters.waitLock).toBe(1);
    expect(h.counters.getActiveSpreadsheet).toBe(1);
    expect(res1.acks).toHaveLength(50);
    expect(res1.acks.every(a => a.status === 'applied')).toBe(true);
    expect(res1.serverRev).toBe(1);

    // Provisional number atomically replaced with canonical sequential number!
    const provAck = res1.acks.find(a => a.clientRef === 'cref_rec_1');
    expect(provAck.provisionalNumber).toBe('MT-2026-PROV-A1B2-0001');
    expect(provAck.canonicalNumber).toMatch(/^MT-\d{4}-\d{4}$/);
    const savedRec1 = h.ctx.getAllRows('Receipts').find(r => r.ID === 'rec_batch_1');
    expect(savedRec1.ReceiptNumber).toBe(provAck.canonicalNumber);
    expect(Number(savedRec1._Rev)).toBe(1);

    // 2-Phase Idempotency: replaying same clientRef returns duplicate without creating extra rows
    const replayRes = h.callPost({
      action: 'syncBatch',
      sessionToken: tok,
      deviceId: 'pos_main',
      sinceRev: 1,
      ops: [ops[10]] // cref_rec_1
    });
    expect(replayRes.ok).toBe(true);
    expect(replayRes.acks[0].status).toBe('duplicate');
    expect(h.ctx.getAllRows('Receipts').filter(r => r.ID === 'rec_batch_1')).toHaveLength(1);

    // 2-Phase Idempotency on failure: failed op must NOT lock out clientRef!
    const failOp = {
      clientRef: 'cref_pay_2phase',
      action: 'savePayment',
      collection: 'payments',
      entityId: 'pay_2p_1',
      payload: { id: 'pay_2p_1', receiptId: 'rec_batch_1', amount: -50, date: '2026-12-29' } // invalid negative
    };
    const failRes = h.callPost({ action: 'syncBatch', sessionToken: tok, deviceId: 'pos_main', sinceRev: 1, ops: [failOp] });
    expect(failRes.acks[0].status).toBe('rejected');

    // Retry with fixed positive amount & SAME clientRef succeeds!
    const retryOp = {
      clientRef: 'cref_pay_2phase',
      action: 'savePayment',
      collection: 'payments',
      entityId: 'pay_2p_1',
      payload: { id: 'pay_2p_1', receiptId: 'rec_batch_1', amount: 100, date: '2026-12-29', paymentMethod: 'نقدي' }
    };
    const retryRes = h.callPost({ action: 'syncBatch', sessionToken: tok, deviceId: 'pos_main', sinceRev: 1, ops: [retryOp] });
    expect(retryRes.acks[0].status).toBe('applied');

    // OCC _Rev Conflict Detection:
    // First update rec_batch_2 cleanly (baseRev: 1 -> server updates to Rev 3)
    const updOk = h.callPost({
      action: 'syncBatch',
      sessionToken: tok,
      deviceId: 'pc_1',
      sinceRev: retryRes.serverRev,
      ops: [{
        clientRef: 'cref_occ_ok',
        action: 'saveReceipt',
        collection: 'receipts',
        entityId: 'rec_batch_2',
        baseRev: 1,
        payload: { data: { ID: 'rec_batch_2', ReceiptNumber: 'MT-2026-0102', Cost: 999, Status: 'جاهز للتسليم' } }
      }]
    });
    expect(updOk.acks[0].status).toBe('applied');
    const newServerRev = updOk.serverRev;
    expect(newServerRev).toBeGreaterThan(1);

    // Second device with stale baseRev: 1 tries to overwrite rec_batch_2 -> CONFLICT!
    const occConflict = h.callPost({
      action: 'syncBatch',
      sessionToken: tok,
      deviceId: 'pc_2',
      sinceRev: 1,
      ops: [{
        clientRef: 'cref_occ_stale',
        action: 'saveReceipt',
        collection: 'receipts',
        entityId: 'rec_batch_2',
        baseRev: 1,
        payload: { data: { ID: 'rec_batch_2', ReceiptNumber: 'MT-2026-0102', Cost: 111, Status: 'ملغي' } }
      }]
    });
    expect(occConflict.ok).toBe(true);
    expect(occConflict.acks[0].status).toBe('conflict');
    expect(occConflict.acks[0].statusCode).toBe(409);
    expect(occConflict.acks[0].serverRev).toBe(newServerRev);
    expect(occConflict.acks[0].serverRecord.Cost).toBe(999);
    // Verify server sheet was NOT overwritten by stale client!
    const rec2InSheet = h.ctx.getAllRows('Receipts').find(r => r.ID === 'rec_batch_2');
    expect(Number(rec2InSheet.Cost)).toBe(999);
  });

  it('propagates tombstones via _ChangeLog deltas and sanitizes formula injection in _ChangeLog', () => {
    const h = createGasV3Harness();
    const adminAuth = h.loginAs('admin', 'Admin#2026');
    const tok = adminAuth.sessionToken;

    // Create a receipt and a formula-like customer name
    const createRes = h.callPost({
      action: 'syncBatch',
      sessionToken: tok,
      deviceId: 'pc_1',
      sinceRev: 0,
      ops: [
        {
          clientRef: 'cref_tomb_rec',
          action: 'saveReceipt',
          collection: 'receipts',
          entityId: 'rec_del_1',
          payload: { data: { ID: 'rec_del_1', ReceiptNumber: 'MT-2026-0500', CustomerName: 'عميل حذف', Cost: 300 } }
        },
        {
          clientRef: 'cref_formula_cust',
          action: 'saveCustomer',
          collection: 'customers',
          entityId: '=HYPERLINK("http://evil","x")',
          payload: { data: { Name: '=HYPERLINK("http://evil","x")', Phone: '010999' } }
        }
      ]
    });
    expect(createRes.ok).toBe(true);
    const revAfterCreate = createRes.serverRev;

    // Verify _ChangeLog sanitized formula cell!
    const clRaw = h.sheets.get('_ChangeLog')._rawData;
    const formulaRow = clRaw.find(r => String(r[2]) === 'customers');
    expect(String(formulaRow[3]).startsWith("'=")).toBe(true);

    // Delete receipt -> records tombstone in _ChangeLog
    const delRes = h.callPost({
      action: 'syncBatch',
      sessionToken: tok,
      deviceId: 'pc_1',
      sinceRev: revAfterCreate,
      ops: [{
        clientRef: 'cref_do_del_rec',
        action: 'deleteReceipt',
        collection: 'receipts',
        entityId: 'rec_del_1',
        payload: { id: 'rec_del_1' }
      }]
    });
    expect(delRes.ok).toBe(true);
    expect(delRes.acks[0].status).toBe('applied');

    // Second device pulls deltas since revAfterCreate -> receives tombstone!
    const peerPull = h.callPost({
      action: 'syncBatch',
      sessionToken: tok,
      deviceId: 'pc_2',
      sinceRev: revAfterCreate,
      ops: []
    });
    expect(peerPull.ok).toBe(true);
    expect(peerPull.unchanged).toBe(false);
    expect(peerPull.deltas.receipts).toBeDefined();
    expect(peerPull.deltas.receipts.upserts).toEqual([]);
    expect(peerPull.deltas.receipts.tombstones).toHaveLength(1);
    expect(peerPull.deltas.receipts.tombstones[0].entityId).toBe('rec_del_1');
    expect(peerPull.deltas.receipts.tombstones[0].deletedAt).toBeTruthy();
  });

  it('enforces strict Read & Write RBAC in bootstrapChunk and syncBatch (cashier/tech never receive financial tables or secrets)', () => {
    const h = createGasV3Harness();
    const adminAuth = h.loginAs('admin', 'Admin#2026');
    const cashierAuth = h.loginAs('cashier1', 'Cash#2026');
    const techAuth = h.loginAs('tech1', 'Tech#2026');

    // Admin seeds sensitive records (expense, journal entry, purchase, receipt with device password)
    const seedRes = h.callPost({
      action: 'syncBatch',
      sessionToken: adminAuth.sessionToken,
      deviceId: 'admin_pc',
      sinceRev: 0,
      ops: [
        {
          clientRef: 'seed_exp',
          action: 'saveExpense',
          collection: 'expenses',
          entityId: 'exp_sec_1',
          payload: { data: { ID: 'exp_sec_1', Date: '2026-12-29', Category: 'إيجار', Title: 'إيجار الفرع', Amount: 5000, PaymentMethod: 'نقدي', AccountCode: '5208' } }
        },
        {
          clientRef: 'seed_pur',
          action: 'savePurchase',
          collection: 'purchases',
          entityId: 'pur_sec_1',
          payload: { id: 'pur_sec_1', date: '2026-12-29', supplier: 'مورد أ', total: 8000, amountPaid: 8000, items: [] }
        },
        {
          clientRef: 'seed_je',
          action: 'saveJournalEntry',
          collection: 'journalEntries',
          entityId: 'je_sec_1',
          payload: {
            data: {
              ID: 'je_sec_1',
              Date: '2026-12-29',
              Description: 'قيد مالي سري',
              Lines: [
                { AccountCode: '1101', Debit: 1000, Credit: 0 },
                { AccountCode: '4101', Debit: 0, Credit: 1000 }
              ]
            }
          }
        },
        {
          clientRef: 'seed_rec',
          action: 'saveReceipt',
          collection: 'receipts',
          entityId: 'rec_sec_1',
          payload: { data: { ID: 'rec_sec_1', ReceiptNumber: 'MT-2026-0700', CustomerName: 'عميل سري', Password: 'PIN-9999', PartsCost: 400, Cost: 900 } }
        }
      ]
    });
    expect(seedRes.ok).toBe(true);

    // 1. Admin chunks cover all 35 collections with passwords stripped from users
    const adminAllCols = {};
    for (let idx = 0; idx < 6; idx++) {
      const ch = h.callPost({ action: 'bootstrapChunk', sessionToken: adminAuth.sessionToken, chunkIndex: idx });
      expect(ch.ok).toBe(true);
      expect(ch.totalChunks).toBe(6);
      expect(ch.done).toBe(idx === 5);
      Object.assign(adminAllCols, ch.collections);
    }
    expect(Object.keys(adminAllCols)).toHaveLength(35);
    expect(adminAllCols.expenses).toHaveLength(1);
    expect(adminAllCols.journalEntries).toHaveLength(1);
    expect(adminAllCols.purchases).toHaveLength(1);
    expect(adminAllCols.users.every(u => u.Password === undefined && u.Salt === undefined && u.PinHash === undefined)).toBe(true);

    // 2. Cashier chunks NEVER receive journalEntries, purchases, expenses, accounts, or gemini secrets
    const cashierAllCols = {};
    for (let idx = 0; idx < 6; idx++) {
      const ch = h.callPost({ action: 'bootstrapChunk', sessionToken: cashierAuth.sessionToken, chunkIndex: idx });
      expect(ch.ok).toBe(true);
      Object.assign(cashierAllCols, ch.collections);
    }
    expect(cashierAllCols.journalEntries).toEqual([]);
    expect(cashierAllCols.purchases).toEqual([]);
    expect(cashierAllCols.expenses).toEqual([]);
    expect(cashierAllCols.accounts).toEqual([]);
    expect(cashierAllCols.settings.some(s => String(s.Key).toLowerCase().includes('gemini'))).toBe(false);

    // 3. Cashier delta pull also strips all privileged collections!
    const cashierDeltas = h.callPost({
      action: 'syncBatch',
      sessionToken: cashierAuth.sessionToken,
      deviceId: 'pos_2',
      sinceRev: 0,
      ops: []
    });
    expect(cashierDeltas.ok).toBe(true);
    expect(cashierDeltas.deltas.journalEntries).toBeUndefined();
    expect(cashierDeltas.deltas.purchases).toBeUndefined();
    expect(cashierDeltas.deltas.expenses).toBeUndefined();
    expect(cashierDeltas.deltas.accounts).toBeUndefined();

    // 4. Technician write RBAC inside syncBatch: deleteReceipt & saveExpense rejected (403), saveAuthRequest allowed!
    const techBatch = h.callPost({
      action: 'syncBatch',
      sessionToken: techAuth.sessionToken,
      deviceId: 'tech_tab',
      sinceRev: 0,
      ops: [
        { clientRef: 'tech_del', action: 'deleteReceipt', collection: 'receipts', entityId: 'rec_sec_1', payload: { id: 'rec_sec_1' } },
        { clientRef: 'tech_exp', action: 'saveExpense', collection: 'expenses', entityId: 'exp_bad', payload: { data: { ID: 'exp_bad', Amount: 100 } } },
        { clientRef: 'tech_req', action: 'saveAuthRequest', collection: 'authRequests', entityId: 'req_t1', payload: { data: { id: 'req_t1', entityType: 'صيانة', entityId: 'rec_sec_1', entityTitle: 'MT-2026-0700', reason: 'خطأ إدخال' } } }
      ]
    });
    expect(techBatch.ok).toBe(true);
    expect(techBatch.acks[0].status).toBe('rejected');
    expect(techBatch.acks[0].statusCode).toBe(403);
    expect(techBatch.acks[1].status).toBe('rejected');
    expect(techBatch.acks[1].statusCode).toBe(403);
    expect(techBatch.acks[2].status).toBe('applied');
    // Technician only receives their own authRequests and NEVER sees expenses/journalEntries
    expect(techBatch.deltas.expenses).toBeUndefined();
    expect(techBatch.deltas.journalEntries).toBeUndefined();
  });

  it('closes backend gaps: OtherAccountAmount in handleTrackReceipt, Expense_Void reversal JE, batched setValues in saveSale/savePurchase/commitStocktakeSession', () => {
    const h = createGasV3Harness();
    const adminAuth = h.loginAs('admin', 'Admin#2026');
    const tok = adminAuth.sessionToken;

    // 1. handleTrackReceipt includes OtherAccountAmount in customerTotal
    h.callPost({
      action: 'saveReceipt',
      sessionToken: tok,
      data: {
        ID: 'rec_track_1',
        ReceiptNumber: 'MT-2026-0888',
        TrackToken: 'tok_1234567890abcdef1234',
        CustomerName: 'محمد حسن',
        Cost: 400,
        OtherAccountAmount: 150,
        Deposit: 100,
        Status: 'جاهز'
      }
    });
    const trackRes = h.callGet({ action: 'trackReceipt', token: 'tok_1234567890abcdef1234' });
    expect(trackRes.found).toBe(true);
    expect(trackRes.receipt.totalCost).toBe(550);
    expect(trackRes.receipt.remaining).toBe(450);

    // 2. deleteExpense posts balanced Expense_Void reversal journal entry
    h.callPost({
      action: 'saveExpense',
      sessionToken: tok,
      data: { ID: 'exp_void_1', Date: '2026-12-29', Category: 'كهرباء', Title: 'فاتورة كهرباء', Amount: 750, Type: 'out', PaymentMethod: 'نقدي', AccountCode: '5208' }
    });
    const delExp = h.callPost({ action: 'deleteExpense', sessionToken: tok, id: 'exp_void_1' });
    expect(delExp.ok).toBe(true);
    const jes = h.ctx.getAllRows('JournalEntries');
    const expVoidJe = jes.find(j => j.ReferenceType === 'Expense_Void' && j.ReferenceID === 'exp_void_1');
    expect(expVoidJe).toBeDefined();
    expect(Number(expVoidJe.TotalDebit)).toBe(750);
    expect(Number(expVoidJe.TotalCredit)).toBe(750);

    // 3. Batched setValues in saveSale, savePurchase, commitStocktakeSession (zero N+1 setValue calls!)
    for (let i = 1; i <= 5; i++) {
      h.callPost({
        action: 'saveInventoryItem',
        sessionToken: tok,
        data: { ID: `inv_b_${i}`, Name: `Item ${i}`, Quantity: 20, PurchasePrice: 50, SellPrice: 100 }
      });
    }
    h.counters.inventorySetValue = 0;
    h.counters.inventorySetValues = 0;
    const saleRes = h.callPost({
      action: 'saveSale',
      sessionToken: tok,
      id: 'sale_batch_inv',
      date: '2026-12-29',
      total: 500,
      amountPaid: 500,
      items: [1, 2, 3, 4, 5].map(i => ({ itemId: `inv_b_${i}`, name: `Item ${i}`, qty: 1, price: 100 }))
    });
    expect(saleRes.ok).toBe(true);
    expect(h.counters.inventorySetValue).toBe(0);
    expect(h.counters.inventorySetValues).toBeGreaterThanOrEqual(1);

    h.counters.inventorySetValue = 0;
    const purRes = h.callPost({
      action: 'savePurchase',
      sessionToken: tok,
      id: 'pur_batch_inv',
      date: '2026-12-29',
      supplier: 'مورد جملة',
      total: 500,
      amountPaid: 500,
      items: [1, 2, 3, 4, 5].map(i => ({ itemId: `inv_b_${i}`, qty: 2, purchasePrice: 60 }))
    });
    expect(purRes.ok).toBe(true);
    expect(h.counters.inventorySetValue).toBe(0);

    h.counters.inventorySetValue = 0;
    const stkRes = h.callPost({
      action: 'commitStocktakeSession',
      sessionToken: tok,
      date: '2026-12-29',
      title: 'جرد نهاية العام',
      lines: [1, 2, 3, 4, 5].map(i => ({ itemId: `inv_b_${i}`, itemName: `Item ${i}`, expectedQty: 21, countedQty: 20, differenceQty: -1, unitCost: 50, totalDifferenceCost: -50 }))
    });
    expect(stkRes.ok).toBe(true);
    expect(h.counters.inventorySetValue).toBe(0);
    expect(h.ctx.getAllRows('Inventory').find(x => x.ID === 'inv_b_1').Quantity).toBe(20);
  });

  it('self-heals legacy schema via setupOrUpgradeSchemaV3 without destroying existing data and registers onOpen v3 menu', () => {
    const h = createGasV3Harness({ minimalSchema: true });
    const adminAuth = h.loginAs('admin', 'Admin#2026');
    const cashierAuth = h.loginAs('cashier1', 'Cash#2026');

    // Non-admin rejected with 403
    const denied = h.callPost({ action: 'setupOrUpgradeSchemaV3', sessionToken: cashierAuth.sessionToken });
    expect(denied.ok).toBe(false);
    expect(denied.statusCode).toBe(403);

    // Admin runs self-healing upgrade
    const upg = h.callPost({ action: 'setupOrUpgradeSchemaV3', sessionToken: adminAuth.sessionToken });
    expect(upg.ok).toBe(true);
    expect(upg.createdSheets).toContain('Shifts');
    expect(upg.createdSheets).toContain('AuthRequests');
    expect(upg.createdSheets).toContain('_ChangeLog');
    expect(upg.serverRev).toBeGreaterThanOrEqual(1);

    // Existing Customers & Receipts data preserved 100% AND new columns added!
    const custHeaders = h.sheets.get('Customers')._rawData[0];
    expect(custHeaders).toContain('Title');
    expect(custHeaders).toContain('_Rev');
    expect(custHeaders).toContain('_UpdatedAt');
    expect(custHeaders).toContain('_DeletedAt');
    expect(custHeaders).toContain('_DeviceId');
    const custRows = h.ctx.getAllRows('Customers');
    expect(custRows).toHaveLength(1);
    expect(custRows[0].Name).toBe('أحمد علي');
    expect(custRows[0].Phone).toBe('01012345678');

    const recRows = h.ctx.getAllRows('Receipts');
    expect(recRows).toHaveLength(1);
    expect(recRows[0].ID).toBe('rec_legacy_1');
    expect(Number(recRows[0].Cost)).toBe(350);

    // onOpen registers both security and Sync v3 menus
    h.ctx.onOpen();
    expect(h.counters.menusCreated.some(m => m.title.includes('الأمان'))).toBe(true);
    const v3Menu = h.counters.menusCreated.find(m => m.title.includes('المزامنة v3'));
    expect(v3Menu).toBeDefined();
    expect(v3Menu.items.map(i => i.fn)).toEqual([
      'menuUpgradeSyncV3Schema',
      'menuInstallMaintenanceTrigger',
      'menuCheckSyncV3Health'
    ]);

    // Daily maintenance task runs cleanly
    const maintRes = h.ctx.runSyncV3MaintenanceTask();
    expect(maintRes.ok).toBe(true);
  });
});

describe('GasV3Transport Client Adapter (02e-transport-gas.js)', () => {
  it('connects end-to-end with GAS v3 backend including handshake, Fast Path, syncBatch, bootstrapChunk, and silent token refresh', async () => {
    const h = createGasV3Harness();
    const adminAuth = h.loginAs('admin', 'Admin#2026');
    let currentToken = adminAuth.sessionToken;
    let currentRefresh = adminAuth.refreshToken;

    const mockFetch = vi.fn(async (_url, init) => {
      const body = JSON.parse(init.body);
      const out = h.callPost(body);
      return { ok: true, text: async () => JSON.stringify(out) };
    });

    const transport = GasV3Transport.createTransport({
      apiUrl: VALID_GAS_URL,
      getSessionToken: () => currentToken,
      getRefreshToken: () => currentRefresh,
      deviceId: 'pos_client_1',
      fetchImpl: mockFetch,
      onTokensRefreshed: (b) => {
        currentToken = b.sessionToken;
        currentRefresh = b.refreshToken;
      }
    });

    // 1. Handshake detects v3 capabilities
    const hs = await transport.handshake();
    expect(hs.ok).toBe(true);
    expect(hs.supportsV3).toBe(true);
    expect(hs.syncProtocolVersion).toBe(3);
    expect(hs.capabilities.syncV3).toBe(true);

    // 2. setupOrUpgradeSchema
    const upg = await transport.setupOrUpgradeSchema();
    expect(upg.ok).toBe(true);

    // 3. syncRevCheck Fast Path
    const revChk = await transport.syncRevCheck({ sinceRev: upg.serverRev });
    expect(revChk.ok).toBe(true);
    expect(revChk.fallbackV2).toBe(false);
    expect(revChk.unchanged).toBe(true);

    // 4. syncBatch push + delta pull
    const batchRes = await transport.syncBatch({
      sinceRev: upg.serverRev,
      ops: [{
        clientRef: 'tr_shift_1',
        action: 'saveShift',
        collection: 'shifts',
        entityId: 'shift_tr_1',
        payload: { data: { id: 'shift_tr_1', shiftNumber: 1, cashierName: 'admin', openingFloat: 300, status: 'open' } }
      }]
    });
    expect(batchRes.ok).toBe(true);
    expect(batchRes.acks[0].status).toBe('applied');
    expect(batchRes.deltas.shifts.upserts).toHaveLength(1);

    // 5. bootstrapChunk
    const chunk0 = await transport.bootstrapChunk({ chunkIndex: 0 });
    expect(chunk0.ok).toBe(true);
    expect(chunk0.totalChunks).toBe(6);
    expect(chunk0.collections.shifts).toHaveLength(1);

    // 6. Auto-refresh on expired access token
    currentToken = 'v2.invalid_expired.token';
    const afterRefresh = await transport.syncRevCheck({ sinceRev: batchRes.serverRev });
    expect(afterRefresh.ok).toBe(true);
    expect(currentToken).not.toBe('v2.invalid_expired.token');
    expect(currentToken.startsWith('v2.')).toBe(true);
  });

  it('gracefully falls back to legacy GAS v2 endpoints when connected to an older v2 deployment', async () => {
    const legacyFetch = vi.fn(async (_url, init) => {
      const body = JSON.parse(init.body);
      if (body.action === 'handshake') {
        return {
          ok: true,
          text: async () => JSON.stringify({
            ok: true,
            apiVersion: '2.0.0',
            protocolVersion: 2,
            capabilities: { postReads: true, signedTokens: true }
          })
        };
      }
      if (['syncRevCheck', 'syncBatch', 'bootstrapChunk', 'setupOrUpgradeSchemaV3'].includes(body.action)) {
        return {
          ok: true,
          text: async () => JSON.stringify({ ok: false, error: 'إجراء غير معروف', statusCode: 400 })
        };
      }
      if (body.action === 'saveCustomer') {
        return { ok: true, text: async () => JSON.stringify({ ok: true }) };
      }
      if (body.action === 'getBootstrapData') {
        return {
          ok: true,
          text: async () => JSON.stringify({
            ok: true,
            timestamp: '2026-12-29T12:00:00Z',
            customers: [{ Name: 'عميل قديم', Phone: '0101' }],
            settings: { shopName: 'ميكروتك v2' }
          })
        };
      }
      return { ok: true, text: async () => JSON.stringify({ ok: false, error: 'unexpected' }) };
    });

    const transport = GasV3Transport.createTransport({
      apiUrl: VALID_GAS_URL,
      sessionToken: 'v2.valid.token',
      deviceId: 'legacy_client',
      fetchImpl: legacyFetch
    });

    // Handshake detects legacy v2
    const hs = await transport.handshake();
    expect(hs.ok).toBe(true);
    expect(hs.supportsV3).toBe(false);

    // syncRevCheck gracefully reports fallbackV2
    const rev = await transport.syncRevCheck({ sinceRev: 5 });
    expect(rev.ok).toBe(true);
    expect(rev.fallbackV2).toBe(true);
    expect(rev.fullResyncRequired).toBe(true);

    // syncBatch falls back to individual v2 action calls
    const batch = await transport.syncBatch({
      sinceRev: 0,
      ops: [{
        clientRef: 'leg_c1',
        action: 'saveCustomer',
        collection: 'customers',
        entityId: 'عميل جديد',
        payload: { data: { Name: 'عميل جديد', Phone: '0102' } }
      }]
    });
    expect(batch.ok).toBe(true);
    expect(batch.fallbackV2).toBe(true);
    expect(batch.acks[0].status).toBe('applied');

    // bootstrapChunk falls back to getBootstrapData (normalizing settings object -> array)
    const boot = await transport.bootstrapChunk({ chunkIndex: 0 });
    expect(boot.ok).toBe(true);
    expect(boot.fallbackV2).toBe(true);
    expect(boot.done).toBe(true);
    expect(boot.collections.customers).toHaveLength(1);
    expect(boot.collections.settings).toEqual([{ Key: 'shopName', Value: 'ميكروتك v2' }]);

    // setupOrUpgradeSchema returns helpful Arabic upgrade message
    const upg = await transport.setupOrUpgradeSchema();
    expect(upg.ok).toBe(false);
    expect(upg.fallbackV2).toBe(true);
    expect(upg.error).toContain('v3.0.0');
  });

  it('auto-registers gas-v3 in SyncTransportRegistry and verifies delta pagination, authRequest resolution, and _ChangeLog pruning', () => {
    // 1. Verify UMD auto-registration in a browser-like sandbox with SyncTransportRegistry
    const registered = {};
    const transportCode = fs.readFileSync(path.join(ROOT, 'app-modular/js/core/02e-transport-gas.js'), 'utf8');
    const browserCtx = {
      SyncTransportRegistry: {
        registerSyncTransport(name, factory) { registered[name] = factory; }
      },
      console, Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Error, Promise, setTimeout, clearTimeout
    };
    browserCtx.window = browserCtx;
    browserCtx.globalThis = browserCtx;
    vm.createContext(browserCtx);
    vm.runInContext(transportCode, browserCtx);
    expect(typeof registered['gas-v3']).toBe('function');
    expect(browserCtx.GasV3Transport.name).toBe('gas-v3');

    // 2. Verify resolveAuthRequest RBAC + getShifts / getAuthRequests / getWarehouseTransfers + delta pagination + _ChangeLog pruning
    const h = createGasV3Harness();
    const adminAuth = h.loginAs('admin', 'Admin#2026');
    const techAuth = h.loginAs('tech1', 'Tech#2026');

    const reqSave = h.callPost({
      action: 'saveAuthRequest',
      sessionToken: techAuth.sessionToken,
      data: { id: 'req_101', entityType: 'صيانة', entityId: 'rec_99', entityTitle: 'MT-2026-0099', reason: 'إلغاء مكرر' }
    });
    expect(reqSave.ok).toBe(true);

    // Technician cannot resolve auth request (403)
    const techResolve = h.callPost({
      action: 'resolveAuthRequest',
      sessionToken: techAuth.sessionToken,
      id: 'req_101',
      status: 'approved'
    });
    expect(techResolve.ok).toBe(false);
    expect(techResolve.statusCode).toBe(403);

    // Admin resolves auth request
    const adminResolve = h.callPost({
      action: 'resolveAuthRequest',
      sessionToken: adminAuth.sessionToken,
      id: 'req_101',
      status: 'approved',
      notes: 'تمت المراجعة'
    });
    expect(adminResolve.ok).toBe(true);
    expect(adminResolve.authRequest.Status).toBe('approved');
    expect(adminResolve.authRequest.ResolvedBy).toBe('admin');

    // Verify new read endpoints
    expect(Array.isArray(h.callPost({ action: 'getShifts', sessionToken: adminAuth.sessionToken }))).toBe(true);
    expect(Array.isArray(h.callPost({ action: 'getAuthRequests', sessionToken: adminAuth.sessionToken }))).toBe(true);
    expect(Array.isArray(h.callPost({ action: 'getWarehouseTransfers', sessionToken: adminAuth.sessionToken }))).toBe(true);

    // Verify delta pagination (maxDeltas = 10 across multiple revs)
    for (let b = 1; b <= 3; b++) {
      const batchOps = [];
      for (let j = 1; j <= 8; j++) {
        batchOps.push({
          clientRef: `pg_${b}_${j}`,
          action: 'saveCustomer',
          collection: 'customers',
          entityId: `عميل صفحة ${b}_${j}`,
          payload: { data: { Name: `عميل صفحة ${b}_${j}`, Phone: `010${b}${j}` } }
        });
      }
      const bRes = h.callPost({ action: 'syncBatch', sessionToken: adminAuth.sessionToken, deviceId: 'dev_pg', sinceRev: 0, ops: batchOps });
      expect(bRes.ok).toBe(true);
    }

    const page1 = h.callPost({ action: 'syncBatch', sessionToken: adminAuth.sessionToken, deviceId: 'dev_reader', sinceRev: 0, maxDeltas: 10, ops: [] });
    expect(page1.ok).toBe(true);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextSinceRev).toBeLessThan(page1.serverRev);

    const page2 = h.callPost({ action: 'syncBatch', sessionToken: adminAuth.sessionToken, deviceId: 'dev_reader', sinceRev: page1.nextSinceRev, maxDeltas: 50, ops: [] });
    expect(page2.ok).toBe(true);
    expect(page2.hasMore).toBe(false);
    expect(page2.nextSinceRev).toBe(page2.serverRev);

    // Verify 30-day _ChangeLog pruning updates MIN_SYNC_REV and triggers fullResyncRequired
    const clSheet = h.sheets.get('_ChangeLog');
    const oldDateIso = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
    clSheet._rawData.splice(1, 0, [1, oldDateIso, 'customers', 'old_cust', 'upsert', 'admin', 'old_dev', 'abc']);
    const removed = h.ctx.pruneChangeLog_(clSheet, page2.serverRev);
    expect(removed).toBeGreaterThanOrEqual(1);
    const minRevAfter = h.ctx.getMinSyncRev_();
    expect(minRevAfter).toBeGreaterThanOrEqual(1);
    if (minRevAfter > 1) {
      const staleCheck = h.callPost({ action: 'syncRevCheck', sessionToken: adminAuth.sessionToken, sinceRev: 1 });
      expect(staleCheck.fullResyncRequired).toBe(true);
    }
  });

  it('enforces security audit remediations (#3a, #3b, #4, #6, #7, #8, #9): authRequest/shift ownership, idempotency formula sanitization, syncBatch allowlist, secret stripping for all roles', () => {
    const h = createGasV3Harness();
    const adminAuth = h.loginAs('admin', 'Admin#2026');
    const cashierAuth = h.loginAs('cashier1', 'Cash#2026');
    const techAuth = h.loginAs('tech1', 'Tech#2026');

    // (#3a) saveAuthRequest blocks cross-user overwrite AND blocks resetting resolved request
    const createdReq = h.callPost({
      action: 'saveAuthRequest',
      sessionToken: techAuth.sessionToken,
      data: { id: 'req_owned_1', entityType: 'صيانة', entityId: 'rec_1', entityTitle: 'MT-1', reason: 'سبب تقني' }
    });
    expect(createdReq.ok).toBe(true);

    const hijackReq = h.callPost({
      action: 'saveAuthRequest',
      sessionToken: cashierAuth.sessionToken,
      data: { id: 'req_owned_1', entityType: 'صيانة', entityId: 'rec_1', entityTitle: 'MT-1', reason: 'استيلاء' }
    });
    expect(hijackReq.ok).toBe(false);
    expect(hijackReq.statusCode).toBe(403);

    // Admin rejects req_owned_1, then tech1 tries to reopen it -> 403
    expect(h.callPost({ action: 'resolveAuthRequest', sessionToken: adminAuth.sessionToken, id: 'req_owned_1', status: 'rejected' }).ok).toBe(true);
    const reopenReq = h.callPost({
      action: 'saveAuthRequest',
      sessionToken: techAuth.sessionToken,
      data: { id: 'req_owned_1', entityType: 'صيانة', entityId: 'rec_1', entityTitle: 'MT-1', reason: 'إعادة فتح' }
    });
    expect(reopenReq.ok).toBe(false);
    expect(reopenReq.statusCode).toBe(403);

    // (#3b) recordIdempotencySuccess sanitizes formula injection in clientRef
    const formulaBatch = h.callPost({
      action: 'syncBatch',
      sessionToken: adminAuth.sessionToken,
      deviceId: 'dev_sec',
      sinceRev: 0,
      ops: [{
        clientRef: '=CMD("evil")',
        action: 'saveCustomer',
        collection: 'customers',
        entityId: 'عميل سليم',
        payload: { data: { Name: 'عميل سليم', Phone: '010555' } }
      }]
    });
    expect(formulaBatch.ok).toBe(true);
    expect(formulaBatch.acks[0].status).toBe('applied');
    const idemRows = h.sheets.get('Idempotency')._rawData;
    const lastIdem = idemRows[idemRows.length - 1];
    expect(String(lastIdem[0]).startsWith("'=")).toBe(true);

    // (#4) syncBatch denies auth/admin/secret/backup actions even for admin
    const deniedActions = [
      'saveUser', 'saveGeminiKey', 'changeOwnPassword', 'resetUserPassword',
      'setOwnPin', 'importBackup', 'exportBackup', 'setupOrUpgradeSchemaV3',
      'verifySupervisorPin', 'generateRecoveryCodes'
    ];
    const deniedRes = h.callPost({
      action: 'syncBatch',
      sessionToken: adminAuth.sessionToken,
      deviceId: 'dev_sec',
      sinceRev: 0,
      ops: deniedActions.map((act, idx) => ({ clientRef: `deny_${idx}`, action: act, payload: {} }))
    });
    expect(deniedRes.ok).toBe(true);
    expect(deniedRes.acks).toHaveLength(deniedActions.length);
    expect(deniedRes.acks.every(a => a.status === 'rejected' && a.statusCode === 403)).toBe(true);

    // (#4b) saveSetting rejects secret keys (must use saveGeminiKey -> PropertiesService)
    const badSetting = h.callPost({
      action: 'saveSetting',
      sessionToken: adminAuth.sessionToken,
      key: 'geminiApiKey',
      value: 'AIzaSyLEAKED'
    });
    expect(badSetting.ok).toBe(false);
    expect(badSetting.statusCode).toBe(400);

    // (#6) bootstrapChunk & deltas strip secret Settings keys for ALL roles (including admin!)
    const adminChunk0 = h.callPost({ action: 'bootstrapChunk', sessionToken: adminAuth.sessionToken, chunkIndex: 0 });
    expect(adminChunk0.ok).toBe(true);
    expect(adminChunk0.collections.settings.some(s => String(s.Key).toLowerCase().includes('gemini'))).toBe(false);
    expect(adminChunk0.collections.settings.some(s => s.Key === 'shopName')).toBe(true);

    // (#7) saveShift enforces cashier ownership on existing shifts (non-privileged cannot overwrite another cashier's shift)
    const ownShift = h.callPost({
      action: 'saveShift',
      sessionToken: cashierAuth.sessionToken,
      data: { id: 'shift_owner_1', shiftNumber: 1, openingFloat: 200, status: 'open' }
    });
    expect(ownShift.ok).toBe(true);
    expect(ownShift.shift.CashierName).toBe('cashier1');

    // Create a second cashier who tries to overwrite cashier1's shift -> 403
    expect(h.callPost({
      action: 'saveUser',
      sessionToken: adminAuth.sessionToken,
      data: { ID: 'u_cash2', Name: 'cashier2', Password: 'Cash2#2026', Role: 'cashier', Sections: 'pos' }
    }).ok).toBe(true);
    const cashier2Auth = h.loginAs('cashier2', 'Cash2#2026');
    const hijackShift = h.callPost({
      action: 'saveShift',
      sessionToken: cashier2Auth.sessionToken,
      data: { id: 'shift_owner_1', actualCash: 0, discrepancy: -500, status: 'closed' }
    });
    expect(hijackShift.ok).toBe(false);
    expect(hijackShift.statusCode).toBe(403);

    // Admin CAN update cashier1's shift
    const adminShiftFix = h.callPost({
      action: 'saveShift',
      sessionToken: adminAuth.sessionToken,
      data: { id: 'shift_owner_1', actualCash: 200, status: 'closed' }
    });
    expect(adminShiftFix.ok).toBe(true);

    // (#8) doGet syncRevCheck enforces requireActionRole fail-closed for unknown role
    const unknownRoleToken = h.ctx.createSession({ ID: 'u_ghost', Name: 'ghost', Role: 'unknown_role', Sections: '' });
    const revDenied = h.callGet({ action: 'syncRevCheck', sessionToken: unknownRoleToken, sinceRev: '0' });
    expect(revDenied.ok).toBe(false);
    expect(revDenied.statusCode).toBe(403);

    // (#9) GasV3Transport always enforces strict GAS URL validation (no skipUrlValidation bypass)
    const badTransport = GasV3Transport.createTransport({
      apiUrl: 'https://evil.example.com/exec',
      skipUrlValidation: true,
      fetchImpl: vi.fn()
    });
    return badTransport.handshake().then((res) => {
      expect(res.ok).toBe(false);
      expect(res.status).toBe('invalid_url');
    });
  });
});
