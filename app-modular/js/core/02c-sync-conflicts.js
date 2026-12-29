/* global module, exports */
/**
 * microERP Local-First Sync Engine v3 — 3-Way Conflict Merger & Tombstone Engine
 * (app-modular/js/core/02c-sync-conflicts.js)
 *
 * Pure vanilla JavaScript UMD module (Browser global `window.SyncConflicts` + CommonJS `module.exports`).
 * Responsibilities:
 *  - Field-level 3-way record merge with financial/stock conflict quarantine
 *  - Record-level delta application (never freezes an entire collection for one pending item)
 *  - Tombstone tracking & Zero Zombie Resurrection enforcement
 */
(function (root, factory) {
  const api = factory();
  if (typeof exports === 'object' && typeof module !== 'undefined') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.SyncConflicts = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  const FINANCIAL_CONFLICT_FIELDS = [
    'cost', 'Cost',
    'total', 'Total',
    'quantity', 'Quantity',
    'amountPaid', 'AmountPaid',
    'deposit', 'Deposit',
    'refunded', 'Refunded',
    'partsCost', 'PartsCost',
    'LinesJSON',
    'PurchasePrice', 'SellPrice',
    'Remaining',
    'TotalDebit', 'TotalCredit',
    'Amount', 'amount',
    'Salary', 'Debt'
  ];

  const FINANCIAL_CONFLICT_SET = new Set(FINANCIAL_CONFLICT_FIELDS);

  const METADATA_FIELDS = new Set([
    '_Rev', '_UpdatedAt', '_DeletedAt', '_DeviceId',
    '_localModifiedAt', '_localDirty', '_pk', '_id', '_collection',
    'updatedAt', 'UpdatedAt', 'updatedBy', 'UpdatedBy',
    'clientRef', 'ClientRef'
  ]);

  const COLLECTION_KEY_FIELDS = {
    customers: ['Name', 'name', 'CustomerName', 'ID', 'id'],
    technicians: ['Name', 'name', 'ID', 'id'],
    services: ['Name', 'name', 'ID', 'id'],
    accounts: ['Code', 'code', 'ID', 'id'],
    settings: ['Key', 'key', 'ID', 'id'],
    receipts: ['ID', 'id', 'ReceiptNumber', 'receiptNumber'],
    invoices: ['ID', 'id', 'InvoiceNumber', 'invoiceNumber'],
    quotations: ['ID', 'id', 'QuotationNumber', 'quotationNumber']
  };

  function isPlainObject(val) {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
  }

  function isEmptyValue(val) {
    if (val === undefined || val === null) return true;
    if (typeof val === 'string') return val.trim() === '';
    if (Array.isArray(val)) return val.length === 0;
    return false;
  }

  function normalizeKey(raw) {
    if (raw === undefined || raw === null) return '';
    return String(raw).trim().toLowerCase();
  }

  function getRecordId(record, collection) {
    if (record === undefined || record === null) return '';
    if (typeof record === 'string' || typeof record === 'number') {
      return String(record).trim();
    }
    if (!isPlainObject(record)) return '';
    const colKey = String(collection || '').trim();
    const candidates = COLLECTION_KEY_FIELDS[colKey] || ['ID', 'id', 'Code', 'code', 'Name', 'name', 'Key', 'key'];
    for (let i = 0; i < candidates.length; i++) {
      const f = candidates[i];
      if (record[f] !== undefined && record[f] !== null && String(record[f]).trim() !== '') {
        return String(record[f]).trim();
      }
    }
    // Generic fallbacks
    const fallbacks = ['ID', 'id', '_id', 'ReceiptNumber', 'receiptNumber', 'InvoiceNumber', 'invoiceNumber', 'Code', 'code', 'Name', 'name', 'Key', 'key'];
    for (let i = 0; i < fallbacks.length; i++) {
      const f = fallbacks[i];
      if (record[f] !== undefined && record[f] !== null && String(record[f]).trim() !== '') {
        return String(record[f]).trim();
      }
    }
    return '';
  }

  function getRecordMatchKeys(record, collection) {
    const keys = [];
    const primary = normalizeKey(getRecordId(record, collection));
    if (primary) keys.push(primary);
    if (isPlainObject(record)) {
      const extras = ['ID', 'id', 'ReceiptNumber', 'receiptNumber', 'InvoiceNumber', 'invoiceNumber'];
      for (let i = 0; i < extras.length; i++) {
        const val = normalizeKey(record[extras[i]]);
        if (val && keys.indexOf(val) === -1) keys.push(val);
      }
    }
    return keys;
  }

  function isEqualValue(a, b, fieldName) {
    if (a === b) return true;
    if (isEmptyValue(a) && isEmptyValue(b)) {
      // Distinguish explicit numeric 0 from empty string/null for financial fields
      const aIsZero = a === 0 || a === '0';
      const bIsZero = b === 0 || b === '0';
      if (aIsZero || bIsZero) return aIsZero && bIsZero;
      return true;
    }
    if (a === undefined || a === null || b === undefined || b === null) return false;

    // Numeric comparison for financial fields or number/numeric-string pairs
    const isFin = Boolean(fieldName && FINANCIAL_CONFLICT_SET.has(fieldName));
    if (isFin || typeof a === 'number' || typeof b === 'number') {
      const numA = Number(a);
      const numB = Number(b);
      if (!Number.isNaN(numA) && !Number.isNaN(numB) && String(a).trim() !== '' && String(b).trim() !== '') {
        return Math.abs(numA - numB) < 1e-9;
      }
    }

    if (typeof a === 'string' && typeof b === 'string') {
      return a.trim() === b.trim();
    }

    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (!isEqualValue(a[i], b[i])) return false;
      }
      return true;
    }

    if (isPlainObject(a) && isPlainObject(b)) {
      const keysA = Object.keys(a);
      const keysB = Object.keys(b);
      const allKeys = new Set(keysA.concat(keysB));
      for (const k of allKeys) {
        if (!isEqualValue(a[k], b[k], k)) return false;
      }
      return true;
    }

    return false;
  }

  function cloneValue(val) {
    if (val === undefined || val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) return val.map(cloneValue);
    const out = {};
    const keys = Object.keys(val);
    for (let i = 0; i < keys.length; i++) {
      out[keys[i]] = cloneValue(val[keys[i]]);
    }
    return out;
  }

  function buildTombstonesLookup(tombstonesInput, collection) {
    const map = new Map();
    const colPrefix = collection ? normalizeKey(collection) + '::' : '';

    const addEntry = (rawKey, meta) => {
      const k = normalizeKey(rawKey);
      if (!k) return;
      const existing = map.get(k);
      const nextRev = Number(meta && meta.rev || 0);
      const prevRev = Number(existing && existing.rev || 0);
      const nextDeletedAt = (meta && meta.deletedAt) || new Date().toISOString();
      if (!existing || nextRev >= prevRev) {
        map.set(k, {
          entityId: String((meta && meta.entityId) || rawKey).trim(),
          deletedAt: nextDeletedAt,
          rev: Math.max(nextRev, prevRev)
        });
      }
      if (colPrefix && k.startsWith(colPrefix)) {
        const bare = k.slice(colPrefix.length);
        if (bare) map.set(bare, map.get(k));
      }
    };

    if (!tombstonesInput) return map;

    if (tombstonesInput instanceof Map) {
      tombstonesInput.forEach((val, key) => {
        if (isPlainObject(val)) {
          addEntry(val.entityId || val.id || key, val);
          addEntry(key, val);
        } else {
          addEntry(key, { entityId: key, deletedAt: typeof val === 'string' ? val : new Date().toISOString(), rev: 0 });
        }
      });
    } else if (tombstonesInput instanceof Set) {
      tombstonesInput.forEach((item) => {
        if (isPlainObject(item)) {
          addEntry(item.entityId || item.id || item.ID, item);
        } else {
          addEntry(item, { entityId: item, deletedAt: new Date().toISOString(), rev: 0 });
        }
      });
    } else if (Array.isArray(tombstonesInput)) {
      for (let i = 0; i < tombstonesInput.length; i++) {
        const item = tombstonesInput[i];
        if (!item) continue;
        if (isPlainObject(item)) {
          addEntry(item.entityId || item.id || item.ID || item._id, {
            entityId: item.entityId || item.id || item.ID || item._id,
            deletedAt: item.deletedAt || item._DeletedAt || new Date().toISOString(),
            rev: Number(item.rev || item._Rev || 0)
          });
        } else {
          addEntry(item, { entityId: String(item), deletedAt: new Date().toISOString(), rev: 0 });
        }
      }
    } else if (isPlainObject(tombstonesInput)) {
      const keys = Object.keys(tombstonesInput);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const v = tombstonesInput[k];
        if (!v) continue;
        if (isPlainObject(v)) {
          addEntry(v.entityId || k, v);
          addEntry(k, v);
        } else {
          addEntry(k, { entityId: k, deletedAt: typeof v === 'string' ? v : new Date().toISOString(), rev: 0 });
        }
      }
    }

    return map;
  }

  /**
   * Checks whether a record is deleted either via its own `_DeletedAt`/`deletedAt`/`_deleted`
   * marker or via an explicit tombstones map/set/array.
   */
  function isDeletedRecord(record, tombstonesMap, collection) {
    if (!record) return false;
    if (isPlainObject(record)) {
      if (record._deleted === true) return true;
      const ownDel = record._DeletedAt || record.deletedAt || record.DeletedAt;
      if (ownDel && String(ownDel).trim() !== '') return true;
    }

    if (!tombstonesMap) return false;
    const lookup = (tombstonesMap instanceof Map)
      ? tombstonesMap
      : buildTombstonesLookup(tombstonesMap, collection);

    if (lookup.size === 0) return false;

    const colPrefix = collection ? normalizeKey(collection) + '::' : '';
    const keys = getRecordMatchKeys(record, collection);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const hit = lookup.get(k) || (colPrefix ? lookup.get(colPrefix + k) : null);
      if (hit) {
        // Tombstone permanently suppresses resurrection unless an explicit newer non-deleted rev > tombstone rev exists
        // AND the record was not itself marked deleted. For Zero Zombie Resurrection, if tombstone rev is 0 or >= record rev, it is deleted.
        const recRev = isPlainObject(record) ? Number(record._Rev || 0) : 0;
        const tombRev = Number(hit.rev || 0);
        if (tombRev === 0 || recRev === 0 || recRev <= tombRev) {
          return true;
        }
      }
    }
    return false;
  }

  function latestIsoTimestamp(a, b) {
    const sA = a ? String(a).trim() : '';
    const sB = b ? String(b).trim() : '';
    if (!sA) return sB;
    if (!sB) return sA;
    const tA = Date.parse(sA);
    const tB = Date.parse(sB);
    if (!Number.isNaN(tA) && !Number.isNaN(tB)) {
      return tA >= tB ? sA : sB;
    }
    return sA >= sB ? sA : sB;
  }

  function mergeNestedObjectsThreeWay(baseObj, localObj, serverObj, parentField, conflicts) {
    const b = isPlainObject(baseObj) ? baseObj : {};
    const l = isPlainObject(localObj) ? localObj : {};
    const s = isPlainObject(serverObj) ? serverObj : {};
    const hasBase = isPlainObject(baseObj);
    const allKeys = new Set(Object.keys(b).concat(Object.keys(l), Object.keys(s)));
    const merged = {};

    allKeys.forEach((subKey) => {
      const fullPath = parentField + '.' + subKey;
      const bVal = hasBase ? b[subKey] : undefined;
      const lVal = l[subKey];
      const sVal = s[subKey];

      if (hasBase) {
        const localChanged = !isEqualValue(lVal, bVal, subKey);
        const serverChanged = !isEqualValue(sVal, bVal, subKey);
        if (!localChanged && !serverChanged) {
          merged[subKey] = cloneValue(sVal !== undefined ? sVal : lVal);
        } else if (localChanged && !serverChanged) {
          merged[subKey] = cloneValue(lVal);
        } else if (!localChanged && serverChanged) {
          merged[subKey] = cloneValue(sVal);
        } else if (isEqualValue(lVal, sVal, subKey)) {
          merged[subKey] = cloneValue(sVal);
        } else {
          const isFinancial = FINANCIAL_CONFLICT_SET.has(subKey) || FINANCIAL_CONFLICT_SET.has(parentField);
          conflicts.push({
            field: fullPath,
            baseVal: cloneValue(bVal),
            localVal: cloneValue(lVal),
            serverVal: cloneValue(sVal),
            isFinancial
          });
          // Preserve local edit in tentative merged object until conflict is resolved
          merged[subKey] = cloneValue(lVal);
        }
      } else {
        if (isEqualValue(lVal, sVal, subKey)) {
          merged[subKey] = cloneValue(sVal !== undefined ? sVal : lVal);
        } else if (isEmptyValue(lVal) && !isEmptyValue(sVal)) {
          merged[subKey] = cloneValue(sVal);
        } else if (!isEmptyValue(lVal) && isEmptyValue(sVal)) {
          merged[subKey] = cloneValue(lVal);
        } else {
          const isFinancial = FINANCIAL_CONFLICT_SET.has(subKey) || FINANCIAL_CONFLICT_SET.has(parentField);
          conflicts.push({
            field: fullPath,
            baseVal: undefined,
            localVal: cloneValue(lVal),
            serverVal: cloneValue(sVal),
            isFinancial
          });
          merged[subKey] = cloneValue(lVal);
        }
      }
    });

    return merged;
  }

  /**
   * Performs a field-level 3-way merge between `base`, `local`, and `server` records.
   *
   * @param {Object|null} base - Common ancestor snapshot (may be null for 2-way merge).
   * @param {Object|null} local - Local modified record.
   * @param {Object|null} server - Remote server record.
   * @param {string} [collection] - Collection name for context.
   * @returns {{ status: 'merged'|'conflict'|'deleted', merged: Object|null, conflicts: Array }}
   */
  function mergeRecordThreeWay(base, local, server, collection) {
    const hasLocal = isPlainObject(local);
    const hasServer = isPlainObject(server);
    const hasBase = isPlainObject(base);

    if (!hasLocal && !hasServer) {
      return { status: 'deleted', merged: null, conflicts: [] };
    }

    // Tombstone wins (Zero Zombie Resurrection)
    if ((hasServer && isDeletedRecord(server)) || (hasLocal && isDeletedRecord(local))) {
      const deletedAt = latestIsoTimestamp(
        hasLocal ? (local._DeletedAt || local.deletedAt) : '',
        hasServer ? (server._DeletedAt || server.deletedAt) : ''
      ) || new Date().toISOString();
      const baseMerged = cloneValue(hasServer ? server : local);
      baseMerged._DeletedAt = deletedAt;
      baseMerged._Rev = Math.max(
        hasLocal ? Number(local._Rev || 0) : 0,
        hasServer ? Number(server._Rev || 0) : 0
      );
      baseMerged._UpdatedAt = latestIsoTimestamp(
        hasLocal ? local._UpdatedAt : '',
        hasServer ? server._UpdatedAt : ''
      ) || deletedAt;
      return { status: 'deleted', merged: baseMerged, conflicts: [] };
    }

    if (!hasLocal) {
      return { status: 'merged', merged: cloneValue(server), conflicts: [] };
    }
    if (!hasServer) {
      return { status: 'merged', merged: cloneValue(local), conflicts: [] };
    }

    const conflicts = [];
    const merged = {};
    const allFields = new Set(
      (hasBase ? Object.keys(base) : [])
        .concat(Object.keys(local))
        .concat(Object.keys(server))
    );

    allFields.forEach((field) => {
      if (METADATA_FIELDS.has(field)) return;

      const baseVal = hasBase ? base[field] : undefined;
      const localVal = local[field];
      const serverVal = server[field];

      // Handle nested plain objects (e.g., receipt.customer, receipt.device) at sub-field granularity
      if (isPlainObject(localVal) && isPlainObject(serverVal)) {
        merged[field] = mergeNestedObjectsThreeWay(
          hasBase && isPlainObject(baseVal) ? baseVal : null,
          localVal,
          serverVal,
          field,
          conflicts
        );
        return;
      }

      const isFinancial = FINANCIAL_CONFLICT_SET.has(field);

      if (hasBase) {
        const localChanged = !isEqualValue(localVal, baseVal, field);
        const serverChanged = !isEqualValue(serverVal, baseVal, field);

        if (!localChanged && !serverChanged) {
          merged[field] = cloneValue(serverVal !== undefined ? serverVal : localVal);
        } else if (localChanged && !serverChanged) {
          merged[field] = cloneValue(localVal);
        } else if (!localChanged && serverChanged) {
          merged[field] = cloneValue(serverVal);
        } else {
          // Both sides changed this field
          if (isEqualValue(localVal, serverVal, field)) {
            merged[field] = cloneValue(serverVal);
          } else {
            conflicts.push({
              field,
              baseVal: cloneValue(baseVal),
              localVal: cloneValue(localVal),
              serverVal: cloneValue(serverVal),
              isFinancial
            });
            // Keep local value tentatively until operator resolves conflict
            merged[field] = cloneValue(localVal);
          }
        }
      } else {
        // 2-way merge (no common ancestor snapshot)
        if (isEqualValue(localVal, serverVal, field)) {
          merged[field] = cloneValue(serverVal !== undefined ? serverVal : localVal);
        } else if (isEmptyValue(localVal) && !isEmptyValue(serverVal)) {
          merged[field] = cloneValue(serverVal);
        } else if (!isEmptyValue(localVal) && isEmptyValue(serverVal)) {
          merged[field] = cloneValue(localVal);
        } else {
          conflicts.push({
            field,
            baseVal: undefined,
            localVal: cloneValue(localVal),
            serverVal: cloneValue(serverVal),
            isFinancial
          });
          merged[field] = cloneValue(localVal);
        }
      }
    });

    // Reconstruct sync metadata cleanly
    const maxRev = Math.max(Number(local._Rev || 0), Number(server._Rev || 0));
    if (maxRev > 0) merged._Rev = maxRev;
    const latestUpd = latestIsoTimestamp(local._UpdatedAt || local.updatedAt, server._UpdatedAt || server.updatedAt);
    if (latestUpd) merged._UpdatedAt = latestUpd;
    merged._DeletedAt = '';
    if (server._DeviceId || local._DeviceId) {
      merged._DeviceId = server._DeviceId || local._DeviceId;
    }
    if (local.updatedAt || server.updatedAt) {
      merged.updatedAt = latestIsoTimestamp(local.updatedAt, server.updatedAt);
    }
    if (local.UpdatedAt || server.UpdatedAt) {
      merged.UpdatedAt = latestIsoTimestamp(local.UpdatedAt, server.UpdatedAt);
    }
    if (local.updatedBy || server.updatedBy) {
      merged.updatedBy = local.updatedBy || server.updatedBy;
    }
    if (local.UpdatedBy || server.UpdatedBy) {
      merged.UpdatedBy = local.UpdatedBy || server.UpdatedBy;
    }

    return {
      status: conflicts.length > 0 ? 'conflict' : 'merged',
      merged,
      conflicts,
      collection: collection || ''
    };
  }

  /**
   * Builds a persistable conflict record for IndexedDB and the Conflict Resolution Center UI.
   */
  function createConflictRecord(collection, entityId, localRecord, serverRecord, baseRecord, conflicts, meta) {
    const opts = meta || {};
    const conflictList = Array.isArray(conflicts) ? conflicts : [];
    const safeCol = String(collection || 'unknown');
    const safeEnt = String(entityId || getRecordId(localRecord || serverRecord, safeCol) || 'unknown');
    const nowIso = new Date().toISOString();

    return {
      id: opts.id || ('conf_' + safeCol + '_' + safeEnt.replace(/[^a-zA-Z0-9_-]/g, '_') + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
      collection: safeCol,
      entityId: safeEnt,
      status: 'open',
      hasFinancialConflict: conflictList.some(function (c) { return Boolean(c && c.isFinancial); }),
      conflicts: conflictList,
      baseRecord: baseRecord ? cloneValue(baseRecord) : null,
      localRecord: localRecord ? cloneValue(localRecord) : null,
      serverRecord: serverRecord ? cloneValue(serverRecord) : null,
      actorUser: String(opts.actorUser || ''),
      deviceId: String(opts.deviceId || ''),
      createdAt: nowIso,
      resolvedAt: null,
      resolution: null
    };
  }

  function normalizePendingSet(pendingIds) {
    const set = new Set();
    if (!pendingIds) return set;
    if (pendingIds instanceof Set) {
      pendingIds.forEach((v) => {
        const k = normalizeKey(v);
        if (k) set.add(k);
      });
    } else if (Array.isArray(pendingIds)) {
      for (let i = 0; i < pendingIds.length; i++) {
        const k = normalizeKey(pendingIds[i]);
        if (k) set.add(k);
      }
    }
    return set;
  }

  function lookupBaseSnapshot(baseSnapshots, keys) {
    if (!baseSnapshots) return null;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (baseSnapshots instanceof Map) {
        if (baseSnapshots.has(k)) return baseSnapshots.get(k);
      } else if (isPlainObject(baseSnapshots)) {
        if (Object.prototype.hasOwnProperty.call(baseSnapshots, k)) return baseSnapshots[k];
      }
    }
    return null;
  }

  /**
   * Merges delta `upserts` and `tombstones` into `localList` at record-level granularity.
   * NEVER freezes an entire table just because a single unrelated record has a pending local op.
   * Enforces Zero Zombie Resurrection via tombstones and `_DeletedAt`.
   *
   * @param {string} collection
   * @param {Array} localList
   * @param {{ upserts?: Array, tombstones?: Array }} delta
   * @param {Object} [options]
   * @returns {{ records: Array, conflicts: Array, tombstones: Array, stats: Object }}
   */
  function applyDeltaWithTombstones(collection, localList, delta, options) {
    const opts = options || {};
    const safeLocal = Array.isArray(localList) ? localList : [];
    const safeDelta = isPlainObject(delta) ? delta : {};
    const upserts = Array.isArray(safeDelta.upserts) ? safeDelta.upserts : [];
    const deltaTombstones = Array.isArray(safeDelta.tombstones) ? safeDelta.tombstones : [];
    const rowMapper = typeof opts.rowMapper === 'function' ? opts.rowMapper : null;

    // 1. Build unified tombstone lookup (existing tombstones + delta tombstones)
    const combinedTombstones = buildTombstonesLookup(opts.tombstonesMap, collection);
    const newlyRecordedTombstones = [];
    const seenTombstoneKeys = new Set();

    const registerTombstone = (entityId, deletedAt, rev) => {
      const cleanId = String(entityId || '').trim();
      const norm = normalizeKey(cleanId);
      if (!norm) return;
      const iso = (deletedAt && String(deletedAt).trim()) || new Date().toISOString();
      const entry = {
        collection: String(collection || ''),
        entityId: cleanId,
        deletedAt: iso,
        rev: Number(rev || 0)
      };
      const prev = combinedTombstones.get(norm);
      if (!prev || entry.rev >= Number(prev.rev || 0)) {
        combinedTombstones.set(norm, entry);
      }
      if (!seenTombstoneKeys.has(norm)) {
        seenTombstoneKeys.add(norm);
        newlyRecordedTombstones.push(entry);
      }
    };

    for (let i = 0; i < deltaTombstones.length; i++) {
      const t = deltaTombstones[i];
      if (!t) continue;
      if (isPlainObject(t)) {
        registerTombstone(t.entityId || t.id || t.ID || t._id, t.deletedAt || t._DeletedAt, t.rev || t._Rev);
      } else {
        registerTombstone(String(t), new Date().toISOString(), 0);
      }
    }

    const pendingSet = normalizePendingSet(opts.pendingIds);

    // 2. Index existing local records while pruning any tombstoned records
    const orderedKeys = [];
    const byPrimaryKey = new Map();
    const aliasToPrimary = new Map();
    const stats = { upserted: 0, merged: 0, deleted: 0, conflicted: 0 };

    for (let i = 0; i < safeLocal.length; i++) {
      const rec = safeLocal[i];
      if (rec === undefined || rec === null) continue;

      if (isDeletedRecord(rec, combinedTombstones, collection)) {
        const recId = getRecordId(rec, collection);
        if (recId) registerTombstone(recId, isPlainObject(rec) ? (rec._DeletedAt || rec.deletedAt) : '', isPlainObject(rec) ? rec._Rev : 0);
        stats.deleted++;
        continue;
      }

      const keys = getRecordMatchKeys(rec, collection);
      const primary = keys[0] || ('__idx_' + i);
      if (!byPrimaryKey.has(primary)) {
        orderedKeys.push(primary);
      }
      byPrimaryKey.set(primary, cloneValue(rec));
      for (let j = 0; j < keys.length; j++) {
        aliasToPrimary.set(keys[j], primary);
      }
    }

    // 3. Apply each server upsert record-by-record
    const conflicts = [];

    for (let i = 0; i < upserts.length; i++) {
      const rawUpsert = upserts[i];
      if (rawUpsert === undefined || rawUpsert === null) continue;
      const serverRec = rowMapper ? rowMapper(rawUpsert) : rawUpsert;
      if (!serverRec) continue;

      const keys = getRecordMatchKeys(serverRec, collection);
      const primaryCandidate = keys[0] || ('__srv_' + i);

      // Check tombstone / soft-delete on incoming upsert
      if (isDeletedRecord(serverRec, combinedTombstones, collection)) {
        const recId = getRecordId(serverRec, collection) || primaryCandidate;
        registerTombstone(recId, isPlainObject(serverRec) ? (serverRec._DeletedAt || serverRec.deletedAt) : '', isPlainObject(serverRec) ? serverRec._Rev : 0);
        // Remove matching local record if present
        for (let j = 0; j < keys.length; j++) {
          const existingPrimary = aliasToPrimary.get(keys[j]);
          if (existingPrimary && byPrimaryKey.has(existingPrimary)) {
            byPrimaryKey.delete(existingPrimary);
            stats.deleted++;
          }
        }
        continue;
      }

      // Find matching local record by any alias key (e.g. ID or ReceiptNumber)
      let matchedPrimary = null;
      for (let j = 0; j < keys.length; j++) {
        if (aliasToPrimary.has(keys[j])) {
          matchedPrimary = aliasToPrimary.get(keys[j]);
          break;
        }
      }

      if (!matchedPrimary || !byPrimaryKey.has(matchedPrimary)) {
        // Brand-new record from server
        if (!byPrimaryKey.has(primaryCandidate)) {
          orderedKeys.push(primaryCandidate);
        }
        byPrimaryKey.set(primaryCandidate, cloneValue(serverRec));
        for (let j = 0; j < keys.length; j++) {
          aliasToPrimary.set(keys[j], primaryCandidate);
        }
        stats.upserted++;
        continue;
      }

      const localRec = byPrimaryKey.get(matchedPrimary);
      // Primitive items (e.g., technicians string list) simply upsert cleanly
      if (!isPlainObject(localRec) || !isPlainObject(serverRec)) {
        byPrimaryKey.set(matchedPrimary, cloneValue(serverRec));
        stats.upserted++;
        continue;
      }

      const isRecordPending = keys.some(function (k) { return pendingSet.has(k); }) ||
        pendingSet.has(matchedPrimary) ||
        Boolean(localRec._localDirty);

      if (isRecordPending) {
        // THIS specific record has unpushed local edits -> perform 3-way merge
        const baseRec = lookupBaseSnapshot(opts.baseSnapshots, keys.concat([matchedPrimary]));
        const mergeRes = mergeRecordThreeWay(baseRec, localRec, serverRec, collection);

        if (mergeRes.status === 'deleted') {
          byPrimaryKey.delete(matchedPrimary);
          const delId = getRecordId(serverRec, collection) || getRecordId(localRec, collection);
          registerTombstone(delId, mergeRes.merged && mergeRes.merged._DeletedAt, mergeRes.merged && mergeRes.merged._Rev);
          stats.deleted++;
        } else if (mergeRes.status === 'conflict') {
          byPrimaryKey.set(matchedPrimary, mergeRes.merged);
          const entityId = getRecordId(localRec, collection) || getRecordId(serverRec, collection) || matchedPrimary;
          conflicts.push(createConflictRecord(
            collection,
            entityId,
            localRec,
            serverRec,
            baseRec,
            mergeRes.conflicts,
            { actorUser: opts.actorUser, deviceId: opts.deviceId }
          ));
          stats.conflicted++;
        } else {
          byPrimaryKey.set(matchedPrimary, mergeRes.merged);
          stats.merged++;
        }
      } else {
        // Record is NOT pending locally -> safe to accept newer server version
        const localRev = Number(localRec._Rev || 0);
        const serverRev = Number(serverRec._Rev || 0);
        if (localRev > 0 && serverRev > 0 && serverRev < localRev) {
          // Do not regress to an older server revision
          continue;
        }
        byPrimaryKey.set(matchedPrimary, cloneValue(serverRec));
        for (let j = 0; j < keys.length; j++) {
          aliasToPrimary.set(keys[j], matchedPrimary);
        }
        stats.upserted++;
      }
    }

    // 4. Final sweep: assemble array & guarantee Zero Zombie Resurrection
    const records = [];
    for (let i = 0; i < orderedKeys.length; i++) {
      const pk = orderedKeys[i];
      if (!byPrimaryKey.has(pk)) continue;
      const rec = byPrimaryKey.get(pk);
      if (isDeletedRecord(rec, combinedTombstones, collection)) {
        stats.deleted++;
        continue;
      }
      records.push(rec);
    }

    return {
      records,
      conflicts,
      tombstones: newlyRecordedTombstones,
      stats
    };
  }

  return {
    FINANCIAL_CONFLICT_FIELDS,
    FINANCIAL_CONFLICT_SET,
    getRecordId,
    isEqualValue,
    isDeletedRecord,
    mergeRecordThreeWay,
    createConflictRecord,
    applyDeltaWithTombstones
  };
});
