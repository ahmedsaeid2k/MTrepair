# microERP Sync Engine v3 — Formal Protocol Specification

- **Protocol Version:** `3` (`apiVersion: "3.0.0"`)
- **Primary Backend:** 100% Free Google Sheets + Google Apps Script (`GAS v3.0.0`)
- **Status:** Frozen Contract (Production Architecture)
- **Transport Architecture:** Pluggable (`SyncTransportRegistry` — GAS v3 default, swappable to Postgres/Supabase/PocketBase/LAN without rewriting ERP modules)

---

## 1. Executive Summary & Design Goals

Sync Engine v3 replaces legacy full-table `localStorage` polling with a **local-first, delta-driven, multi-device synchronization architecture** built to run at **$0/month** on Google Sheets & Google Apps Script while maintaining enterprise accounting integrity:

1. **Zero-Read Fast Path:** Idle and unchanged polls hit `CacheService` (`sync_rev`) outside `ScriptLock` and execute **0 `SpreadsheetApp` calls** (< 120 ms server time).
2. **Unlimited Local-First Persistence:** Moves offline data, outbox, tombstones, conflicts, and document aliases from 5 MB synchronous `localStorage` into `IndexedDB` (`microerp_sync_v3`), with automatic one-time zero-data-loss migration and a Node/Vitest memory fallback.
3. **Atomic Batch Push + Delta Pull (`syncBatch`):** Bundles up to 50 causally ordered mutations into a single `ScriptLock` acquisition, applies 2-phase idempotency, enforces Optimistic Concurrency Control (`_Rev`), assigns canonical server numbers for offline `PROV-` documents, records `_ChangeLog` entries, and returns RBAC-filtered deltas (`upserts` + `tombstones`).
4. **3-Way Conflict Resolution & Zero Zombie Resurrection:** Merges non-conflicting fields automatically, quarantines financial/stock conflicts for Arabic RTL side-by-side resolution, and propagates `_DeletedAt` tombstones so deleted records never resurrect.
5. **Strict Double-Entry Accounting Integrity:** Preserves `0.00` Trial Balance difference across offline multi-device merges via deterministic journal idempotency keys, balanced reversal journals on payment/expense deletion, and post-sync ledger verification.
6. **Pluggable Transport Layer:** All ERP business modules call `02-api-sync.js` / `SyncEngineV3`, which talks exclusively through `SyncTransportRegistry` (`02d-sync-transport.js`), isolating GAS specifics inside `02e-transport-gas.js`.

```mermaid
flowchart LR
    UI["ERP Modules & UI (45 Modules)"] --> Facade["02-api-sync.js (Backward-Compat Facade)"]
    Facade --> Engine["02b-sync-engine.js (SyncEngineV3)"]
    Engine --> IDB["02a-idb-store.js (IndexedDB microerp_sync_v3)"]
    Engine --> Merge["02c-sync-conflicts.js (3-Way Merge & Tombstones)"]
    Engine --> Reg["02d-sync-transport.js (SyncTransportRegistry)"]
    Reg --> GAS["02e-transport-gas.js (GasV3Transport)"]
    Reg -. "Future Swap" .-> Future["Supabase / Postgres / LAN Adapter"]
    GAS --> Cache["GAS CacheService (Fast Path: 0 Sheet Reads)"]
    GAS --> Lock["GAS ScriptLock (syncBatch <= 50 Ops)"]
    Lock --> Sheets["Google Sheets (35 Entity Sheets + _ChangeLog)"]
```

---

## 2. Core Module Load Order

`app-modular/build.js` bundles the Sync v3 core files immediately after `01-digits.js` and before `02-api-sync.js`:

| Order | File | Global / Export | Responsibility |
|---|---|---|---|
| 1 | `app-modular/js/core/02a-idb-store.js` | `IDBStore` | IndexedDB (`microerp_sync_v3`), legacy migration, memory fallback |
| 2 | `app-modular/js/core/02c-sync-conflicts.js` | `SyncConflicts` | 3-way merge, financial conflict detection, tombstone delta apply |
| 3 | `app-modular/js/core/02d-sync-transport.js` | `SyncTransportRegistry`, `SYNC_V3_COLLECTIONS` | Pluggable transport registry, strict GAS URL validator, `MERP3:` setup codes |
| 4 | `app-modular/js/core/02e-transport-gas.js` | `GasV3Transport` | GAS v3 transport adapter (registers `'gas-v3'`) with v2 fallback |
| 5 | `app-modular/js/core/02b-sync-engine.js` | `SyncEngineV3` | Causal outbox DAG, adaptive delta polling, leader election, chunked bootstrap |
| 6 | `app-modular/js/core/02-api-sync.js` | Legacy API globals | Backward-compatible facade over `SyncEngineV3` & `IDBStore` |

All new core modules are **pure vanilla JS UMD** (zero npm runtime dependencies, browser global + CommonJS `module.exports` for Vitest, zero `eval`/`new Function`, zero literal script-close tags, ESLint clean).

---

## 3. Frozen Registry of 35 Synced Collections

Defined canonically in `SYNC_V3_COLLECTIONS` (`02d-sync-transport.js`) and mirrored in `GoogleAppsScript_Backend.gs.txt`:

| # | `stateKey` | `sheetName` | `keyField` | Legacy `cacheKey` | Bootstrap Chunk | RBAC Group | Financial |
|---|---|---|---|---|---|---|---|
| 1 | `receipts` | `Receipts` | `ID` | `receipts` | 1 | `maintenance` | Yes |
| 2 | `customers` | `Customers` | `Name` | `customers` | 0 | `core` | Yes |
| 3 | `technicians` | `Technicians` | `Name` | `technicians` | 0 | `maintenance` | No |
| 4 | `settings` | `Settings` | `Key` | `settings` | 0 | `core` | No |
| 5 | `payments` | `Payments` | `ID` | `payments` | 1 | `maintenance` | Yes |
| 6 | `inventory` | `Inventory` | `ID` | `inventory` | 2 | `inventory` | Yes |
| 7 | `sales` | `Sales` | `ID` | `sales` | 2 | `pos` | Yes |
| 8 | `returns` | `Returns` | `ID` | `returns` | 2 | `pos` | Yes |
| 9 | `quotations` | `Quotations` | `ID` | `quotations` | 1 | `maintenance` | Yes |
| 10 | `services` | `Services` | `Name` | `services` | 0 | `core` | No |
| 11 | `purchases` | `Purchases` | `ID` | `purchases` | 3 | `inventory` | Yes |
| 12 | `purchaseReturns` | `PurchaseReturns` | `ID` | `purchase_returns` | 3 | `inventory` | Yes |
| 13 | `suppliers` | `Suppliers` | `ID` | `suppliers` | 3 | `inventory` | Yes |
| 14 | `serials` | `Serials` | `ID` | `serials` | 2 | `inventory` | No |
| 15 | `bundleItems` | `BundleItems` | `ID` | `bundle_items` | 2 | `inventory` | No |
| 16 | `stocktakeSessions` | `StocktakeSessions` | `ID` | `stocktake_sessions` | 3 | `inventory` | Yes |
| 17 | `stocktakeLines` | `StocktakeLines` | `ID` | `stocktake_lines` | 3 | `inventory` | Yes |
| 18 | `warehouseTransfers` | `Warehouse_Transfers` | `ID` | `warehouse_transfers` | 3 | `inventory` | No |
| 19 | `supplierPayments` | `SupplierPayments` | `ID` | `supplierPayments` | 3 | `accounting` | Yes |
| 20 | `expenses` | `Expenses` | `ID` | `expenses` | 4 | `accounting` | Yes |
| 21 | `accounts` | `Accounts` | `Code` | `accounts` | 4 | `accounting` | Yes |
| 22 | `journalEntries` | `JournalEntries` | `ID` | `journal` | 4 | `accounting` | Yes |
| 23 | `invoices` | `Invoices` | `ID` | `invoices` | 4 | `accounting` | Yes |
| 24 | `users` | `Users` | `ID` | `users` | 0 | `core` | No |
| 25 | `cctvSites` | `Sites` | `ID` | `cctv_sites` | 5 | `cctv` | No |
| 26 | `cctvProjects` | `Projects` | `ID` | `cctv_projects` | 5 | `cctv` | Yes |
| 27 | `cctvDevices` | `ProjectDevices` | `ID` | `cctv_devices` | 5 | `cctv` | No |
| 28 | `cctvVisits` | `ServiceVisits` | `ID` | `cctv_visits` | 5 | `cctv` | No |
| 29 | `cctvContracts` | `MaintenanceContracts` | `ID` | `cctv_contracts` | 5 | `cctv` | Yes |
| 30 | `cctvMilestones` | `ProjectMilestones` | `ID` | `cctv_milestones` | 5 | `cctv` | Yes |
| 31 | `employeeAdvances` | `EmployeeAdvances` | `ID` | `employee_advances` | 4 | `hr` | Yes |
| 32 | `employeeAdvanceRepayments` | `EmployeeAdvanceRepayments` | `ID` | `employee_advance_repayments` | 4 | `hr` | Yes |
| 33 | `payrollRuns` | `PayrollRuns` | `ID` | `payroll_runs` | 4 | `hr` | Yes |
| 34 | `shifts` | `Shifts` | `ID` | `shifts` | 0 | `pos` | Yes |
| 35 | `authRequests` | `AuthRequests` | `ID` | `auth_requests` | 0 | `admin` | No |

---

## 4. Additive Google Sheets Schema Contract

> **Strict Non-Destructive Invariant:** No existing column or historical row is ever dropped or reordered. All Sync v3 additions are strictly additive via `ensureHeaders` and `setupOrUpgradeSchemaV3`.

### 4.1 Per-Entity Sync Metadata Columns

Appended to `ALLOWED_HEADERS` across entity sheets:

| Column | Type | Semantics |
|---|---|---|
| `_Rev` | Integer (`>= 1`) | Monotonic global revision number at which this row was last written/tombstoned. Used for Optimistic Concurrency Control (OCC). |
| `_UpdatedAt` | ISO-8601 UTC string | Server timestamp of the last committed mutation. |
| `_DeletedAt` | ISO-8601 UTC string or `""` | Non-empty marks a Tombstone (soft delete). Tombstoned rows are excluded from active lists and propagated in `deltas[col].tombstones`. |
| `_DeviceId` | String | Identifier of the client device that originated the latest mutation. |

### 4.2 Closed Schema Gaps

- `Customers`: adds `Title` (customer honorific/title preserved end-to-end).
- `Receipts`: guarantees round-trip preservation of `RefundMethod` and `RefundReason` in both sheet headers and `receiptToRow` / `rowToReceipt`.
- `Shifts`: dedicated sheet backed up and synced across devices (`ID`, shift lifecycle, cash drawer totals, variance, sync metadata).
- `AuthRequests`: dedicated sheet for cross-device manager approval notifications (`ID`, requester, action, status, resolver, sync metadata).

### 4.3 Hidden `_ChangeLog` Sheet

- **Sheet Name:** `_ChangeLog` (hidden sheet, created automatically by `setupOrUpgradeSchemaV3` / `getSheet()`).
- **Columns:** `['Rev', 'Timestamp', 'Collection', 'EntityID', 'Op', 'Actor', 'DeviceID', 'PayloadHash']`
- **Formula Injection Defense:** Every string cell passes through `sanitizeCellForSheet` before writing.
- **Retention & Compaction:** Auto-prunes rows older than **30 days** or exceeding **5,000 rows** (keeping the newest window) and persists `MIN_SYNC_REV` in `PropertiesService`. If a client sends `sinceRev < minAvailableRev`, the server responds with `fullResyncRequired: true`, triggering chunked bootstrap.
- **Revision Counter:** Stored durably in `PropertiesService.getScriptProperties().getProperty('SYNC_REV')` and mirrored hot in `CacheService.getScriptCache().put('sync_rev', ...)`.

---

## 5. IndexedDB Local Storage Schema (`microerp_sync_v3`, v1)

Implemented in `02a-idb-store.js` with an automatic in-memory fallback when `indexedDB` is unavailable (Node/Vitest/restricted private tabs):

| Object Store | KeyPath | Indexes | Purpose |
|---|---|---|---|
| `entities` | `['collection', '_id']` or `'_pk'` | `by_collection`, `by_updated` | Cached records for all 35 collections |
| `outbox` | `'id'` | `by_causalSeq`, `by_status`, `by_clientRef` (unique) | Durable offline mutation queue |
| `tombstones` | `'_pk'` (`collection::entityId`) | `by_collection`, `by_deletedAt` | Deleted record markers preventing resurrection |
| `conflicts` | `'id'` | `by_status` | Unresolved & resolved 3-way conflict records |
| `meta` | `'key'` | — | `lastServerRev`, `migrated_v3`, `deviceId`, `syncTelemetry` |
| `doc_aliases` | `'provisionalNumber'` | `by_canonical` | Maps offline `PROV-` numbers to canonical server numbers |

### Legacy Migration & Secret Scrubbing Rules
- Runs once on boot (`migrateLegacyLocalStorageToIdb()`), guarded by `meta.migrated_v3 === true` only after verifying written record counts match source counts.
- Migrates `microerp_cache_*`, `microerp_sync_queue`, and `microerp_sync_meta`.
- **Never** deletes protected auth/session keys and **never** persists `Password`, `password`, `Salt`, `_cred`, `sessionToken`, `refreshToken`, or `gemini.apiKey` into IndexedDB entity/outbox stores.

---

## 6. Outbox Entry Schema & Causal Ordering (DAG)

```json
{
  "id": "ob_1735474890000_a1b2c3",
  "clientRef": "550e8400-e29b-41d4-a716-446655440000",
  "causalSeq": 42,
  "dependsOn": ["ob_1735474889000_x9y8z7"],
  "collection": "payments",
  "entityId": "PAY-1735474890000",
  "action": "savePayment",
  "op": "upsert",
  "baseRev": 0,
  "payload": { "...": "..." },
  "actorUser": "cashier_1",
  "actorRole": "cashier",
  "provisionalNumber": "MT-2026-PROV-A1B2-0001",
  "status": "pending",
  "retryCount": 0,
  "nextRetryAt": 0,
  "lastError": "",
  "createdAt": "2026-12-29T12:21:30.000Z"
}
```

### Operational Rules
- **`op` values:** `'upsert' | 'delete' | 'rpc'`.
- **`status` lifecycle:** `'pending'` -> `'inflight'` -> removed on `'applied'|'duplicate'`, moved to `conflicts` on `'conflict'`, or marked `'failed_terminal'` on non-retryable 4xx/RBAC rejection or after 10 exponential backoff retries (`min(2^retry * 1000ms, 300000ms)`).
- **Causal DAG Dependencies:** Dependent operations are sorted topologically by `dependsOn` + `causalSeq` before batching (e.g. `saveCustomer` -> `saveReceipt` -> `savePayment`; `saveInventoryItem` -> `saveSale` -> `saveJournalEntry`). If a parent op fails or conflicts, dependent child ops remain queued until resolved.
- **Batch Size:** Up to **50** eligible ops per `syncBatch` HTTP POST.
- **Shared Cashier Resilience:** Each op captures `actorUser` & `actorRole` at creation time. When a shift changes on a shared terminal, the next logged-in privileged/delegated user can flush pending ops without stalling the queue; server-side RBAC always validates the authenticated session against `ACTION_ROLES`.

---

## 7. GAS v3 Wire Protocol & Endpoints

All endpoints use HTTPS `POST` with `Content-Type: text/plain;charset=utf-8` (to avoid GAS CORS preflight rejections) and JSON body containing `action` and `sessionToken` (except `handshake` and `refreshSession`).

### 7.1 `handshake` (Capability Discovery)

**Request:**
```json
{ "action": "handshake", "checkSchema": true }
```

**Response (backward-compatible with v2 clients + v3 capability advertisement):**
```json
{
  "ok": true,
  "apiVersion": "2.0.0",
  "protocolVersion": 2,
  "syncApiVersion": "3.0.0",
  "syncProtocolVersion": 3,
  "serverRev": 184,
  "minAvailableRev": 1,
  "serverTime": "2026-12-29T12:21:30.000Z",
  "schemaStatus": "ok",
  "missingSheets": [],
  "capabilities": {
    "syncV3": true,
    "deltaSync": true,
    "batchPush": true,
    "chunkedBootstrap": true,
    "tombstones": true,
    "occRev": true,
    "schemaUpgrade": true
  }
}
```
> **Compatibility Note:** `handshake` preserves `apiVersion: "2.0.0"` and `protocolVersion: 2` for existing v2 clients/regression tests while advertising Sync v3 via `syncApiVersion: "3.0.0"`, `syncProtocolVersion: 3`, and `capabilities.syncV3: true`. `GasV3Transport` detects `capabilities.syncV3 === true || syncProtocolVersion >= 3` and automatically falls back to legacy v2 endpoints when connected to an older deployment.

### 7.2 `syncRevCheck` (Zero-Read Fast Path)

Executes **outside `ScriptLock`**. Reads `CacheService.getScriptCache().get('sync_rev')` first; on cache hit, performs **0 `SpreadsheetApp` calls**.

**Request:**
```json
{
  "action": "syncRevCheck",
  "sessionToken": "<hmac-token>",
  "deviceId": "dev_a1b2c3d4e5f6",
  "sinceRev": 184
}
```

**Response:**
```json
{
  "ok": true,
  "apiVersion": "3.0.0",
  "protocolVersion": 3,
  "unchanged": true,
  "serverRev": 184,
  "minAvailableRev": 1,
  "fullResyncRequired": false,
  "serverTime": "2026-12-29T12:21:30.000Z"
}
```

### 7.3 `syncBatch` (Atomic Batch Push + Delta Pull)

**Request:**
```json
{
  "action": "syncBatch",
  "sessionToken": "<hmac-token>",
  "deviceId": "dev_a1b2c3d4e5f6",
  "sinceRev": 180,
  "maxDeltas": 200,
  "ops": [
    {
      "clientRef": "550e8400-e29b-41d4-a716-446655440000",
      "collection": "receipts",
      "entityId": "REC-1735474890000",
      "action": "saveReceipt",
      "op": "upsert",
      "baseRev": 12,
      "provisionalNumber": "MT-2026-PROV-A1B2-0001",
      "actorUser": "tech_1",
      "actorRole": "technician",
      "payload": { "...": "..." }
    }
  ]
}
```

**Fast Path (Pre-Lock):** When `(!ops || ops.length === 0)` AND `sinceRev >= curRev` AND `curRev > 0` AND `!fullResyncRequired`, returns immediately with `unchanged: true`, `acks: []`, `deltas: {}`, `hasMore: false`, and **0 `SpreadsheetApp` calls**.

**Batch Path (Single `ScriptLock`):**
1. Acquires `LockService.getScriptLock().waitLock(15000)` once for up to 50 ops.
2. For each op in order:
   - Enforces `requireActionRole(op.action, session)`; failures yield `{ clientRef, status: 'rejected', statusCode: 403, error }`.
   - **2-Phase Idempotency:** Checks `checkIdempotency(op.clientRef)` before execution; if already committed, returns `{ clientRef, status: 'duplicate', serverRev }`. Writes `recordIdempotencySuccess` **only after** commit succeeds.
   - **Optimistic Concurrency Control (OCC):** On update where `baseRev > 0` and server row `_Rev > baseRev`, rejects blind overwrite and returns `{ clientRef, status: 'conflict', serverRev: row._Rev, serverRecord: row }`.
   - **Provisional Document Numbering:** If payload carries a `PROV-` document number, atomically assigns `getNextServerDocNumber(...)` under lock and returns `{ provisionalNumber, canonicalNumber, canonicalId }`.
   - Appends change descriptor to batch `_ChangeLog` buffer (setting `_DeletedAt` and `Op = 'delete'` for deletions).
3. Increments `SYNC_REV` once, writes compacted `_ChangeLog` rows in a single batch `setValues`, and refreshes `CacheService` (`sync_rev`).
4. Queries `_ChangeLog` for `Rev > sinceRev` (capped by `maxDeltas`), filters collections by caller's Read RBAC, fetches affected rows, strips secrets, and returns:

**Response:**
```json
{
  "ok": true,
  "apiVersion": "3.0.0",
  "protocolVersion": 3,
  "unchanged": false,
  "serverRev": 185,
  "minAvailableRev": 1,
  "fullResyncRequired": false,
  "serverTime": "2026-12-29T12:21:31.000Z",
  "acks": [
    {
      "clientRef": "550e8400-e29b-41d4-a716-446655440000",
      "status": "applied",
      "serverRev": 185,
      "canonicalId": "REC-1735474890000",
      "canonicalNumber": "MT-2026-0150",
      "provisionalNumber": "MT-2026-PROV-A1B2-0001",
      "serverRecord": null,
      "error": "",
      "statusCode": 200
    }
  ],
  "deltas": {
    "receipts": {
      "upserts": [ { "ID": "REC-...", "_Rev": 185, "_UpdatedAt": "...", "_DeletedAt": "", "_DeviceId": "..." } ],
      "tombstones": [ { "entityId": "REC-OLD", "deletedAt": "2026-12-29T12:20:00.000Z", "rev": 184 } ]
    }
  },
  "hasMore": false,
  "nextSinceRev": 185
}
```

### 7.4 `bootstrapChunk` (Paginated Initial Hydration)

Executes **outside `ScriptLock`** to keep cold starts fast and avoid GAS 6-minute execution ceilings on large spreadsheets.

- **Chunks (`chunkIndex` 0..5, `totalChunks: 6`):**
  - **Chunk 0 (Core & Auth):** `settings`, `users`, `customers`, `technicians`, `services`, `shifts`, `authRequests`
  - **Chunk 1 (Maintenance):** `receipts`, `payments`, `quotations`
  - **Chunk 2 (POS & Stock):** `inventory`, `sales`, `returns`, `serials`, `bundleItems`
  - **Chunk 3 (Supply Chain):** `purchases`, `purchaseReturns`, `suppliers`, `supplierPayments`, `stocktakeSessions`, `stocktakeLines`, `warehouseTransfers`
  - **Chunk 4 (Accounting & HR):** `accounts`, `journalEntries`, `invoices`, `expenses`, `employeeAdvances`, `employeeAdvanceRepayments`, `payrollRuns`
  - **Chunk 5 (CCTV Projects):** `cctvSites`, `cctvProjects`, `cctvDevices`, `cctvVisits`, `cctvContracts`, `cctvMilestones`

**Request:**
```json
{ "action": "bootstrapChunk", "sessionToken": "<hmac-token>", "chunkIndex": 0 }
```

**Response:**
```json
{
  "ok": true,
  "apiVersion": "3.0.0",
  "protocolVersion": 3,
  "chunkIndex": 0,
  "totalChunks": 6,
  "serverRev": 185,
  "collections": {
    "settings": { "...": "..." },
    "customers": [ "..." ]
  },
  "done": false
}
```

### 7.5 `setupOrUpgradeSchemaV3` (Admin Self-Healing Upgrade)

Admin-only POST endpoint (`ACTION_ROLES['setupOrUpgradeSchemaV3'] = ['admin']`). Creates any missing sheets (including `Shifts`, `AuthRequests`, `_ChangeLog`) and appends any missing `ALLOWED_HEADERS` columns (`_Rev`, `_UpdatedAt`, `_DeletedAt`, `_DeviceId`, `Customers.Title`, etc.) without modifying existing cells.

**Response:**
```json
{
  "ok": true,
  "createdSheets": ["Shifts", "AuthRequests", "_ChangeLog"],
  "addedColumns": { "Receipts": ["_Rev", "_UpdatedAt", "_DeletedAt", "_DeviceId"] },
  "serverRev": 185
}
```

---

## 8. Conflict Resolution, Tombstones & Financial Integrity

### 8.1 3-Way Merge Rules (`02c-sync-conflicts.js`)
- Compares `(base, local, server)` field by field:
  - Only `local` changed -> accept `local`.
  - Only `server` changed -> accept `server`.
  - Both changed to equal values -> accept value.
  - Both changed to different values -> quarantine into `conflicts` store (especially for any field in `FINANCIAL_CONFLICT_FIELDS`: `cost`, `Cost`, `total`, `Total`, `quantity`, `Quantity`, `amountPaid`, `AmountPaid`, `deposit`, `Deposit`, `refunded`, `Refunded`, `partsCost`, `PartsCost`, `LinesJSON`, `PurchasePrice`, `SellPrice`, `Remaining`, `TotalDebit`, `TotalCredit`, `Amount`, `amount`, `Salary`, `Debt`).
- Record-level delta merging (`applyDeltaWithTombstones`): merges `upserts` **record-by-record** so 1 pending local edit never freezes syncing for unrelated records in the same collection.

### 8.2 Tombstone Anti-Resurrection
- Deleting an entity sets `_DeletedAt = ISO_NOW` on the server sheet (or logs `Op = 'delete'` in `_ChangeLog` when hard-removed) and emits an entry in `deltas[collection].tombstones`.
- Clients persist tombstones in IndexedDB (`tombstones` store) and filter them during `applyDeltaWithTombstones` and `mergeCloudReceiptsWithLocal` so stale caches on offline devices can **never** resurrect a deleted record.

### 8.3 Provisional Document Numbering & Remapping
- Offline devices generate collision-free provisional numbers:
  - Receipts: `MT-YYYY-PROV-<dev4>-XXXX`
  - Invoices: `INV-YYYY-PROV-<dev4>-XXXX`
  - Quotations: `QUO-YYYY-PROV-<dev4>-XXXX`
- On `syncBatch` ack returning `{ provisionalNumber, canonicalNumber, canonicalId }`, `SyncEngineV3` saves the mapping in `IDBStore.doc_aliases` and invokes `remapProvisionalReferencesInState(state, aliases)` to atomically update references across `receipts`, `invoices`, `payments`, `journalEntries`, `sales`, `quotations`, and `returns`.

### 8.4 Double-Entry Accounting Invariants
- `buildJournalIdempotencyKey(refType, refId, suffix)` ensures retried or multi-device financial postings never duplicate journal entries.
- `deletePayment` and `deleteExpense` post balanced reversal entries (`Receipt_Payment_Void`, `Expense_Void`) rather than silently leaving orphaned ledger balances.
- `verifyLedgerIntegrityAfterSync(appState)` verifies:
  1. Every posted journal entry satisfies `isBalancedEntry` (`Math.abs(debit - credit) < 0.01`).
  2. Trial Balance `difference === 0`.
  3. Zero duplicate `ReferenceType + ReferenceID` postings.
  4. Zero corrupted/negative/NaN inventory WAC (`PurchasePrice`).

---

## 9. Adaptive Polling, Leader Election & GAS Free Quota Budget

### 9.1 Adaptive Polling Schedule
| State | Poll Interval | Endpoint Used |
|---|---|---|
| Active user interaction | 12–15 s | `syncRevCheck` / `syncBatch` Fast Path |
| Idle (> 2 min no input) | 45–60 s | `syncRevCheck` Fast Path |
| Tab hidden (`document.hidden`) | Paused | — |
| Focus / Visibility / `online` | Immediate catch-up | `syncBatch` |

### 9.2 Multi-Tab Leader Election
- Uses `navigator.locks.request('microerp_sync_v3_leader', ...)` (with `localStorage` lease heartbeat fallback).
- Only the single elected leader tab polls Google Sheets; received deltas and acks are fanned out to all sibling tabs in `< 10 ms` via `BroadcastChannel('microerp_sync_v3')`.

### 9.3 Google Apps Script Free Quota Budget
- With CacheService Fast Path (< 120 ms per unchanged poll, 0 `SpreadsheetApp` calls), 5 concurrent shop devices polling every 15 s for 10 hours/day consume:
  - ~12,000 requests/day total -> ~24 minutes/day execution time (well within GAS free-tier 90 min/day execution quota and 20,000+ URL executions).
  - With multi-tab leader election, multiple browser tabs on the same PC add **0 extra server calls**.

---

## 10. Pluggable Transport Interface & Device Setup Code (`MERP3:`)

### 10.1 Transport Registry (`02d-sync-transport.js`)

```js
SyncTransportRegistry.registerSyncTransport('gas-v3', (config) => createGasV3Transport(config));
const transport = SyncTransportRegistry.getSyncTransport('gas-v3', { url, getSessionToken });
```

Every registered transport adapter MUST implement these 6 async methods:
1. `handshake(opts)` -> capability & schema status
2. `syncRevCheck({ deviceId, sinceRev })` -> fast-path revision check
3. `syncBatch({ deviceId, sinceRev, ops, maxDeltas })` -> atomic push + delta pull
4. `bootstrapChunk({ chunkIndex })` -> paginated hydration chunk `0..5`
5. `setupOrUpgradeSchema()` -> additive backend schema provisioning
6. `refreshAuth({ refreshToken, deviceId })` -> rotating session token renewal

### 10.2 Swapping Backends Without Rewriting ERP
To migrate from Google Sheets to Supabase, PostgreSQL/REST, PocketBase, or a LAN Node/SQLite server in the future:
1. Implement a single adapter file (e.g. `02f-transport-postgres.js`) implementing the 6 methods above.
2. Call `registerSyncTransport('postgres-v3', factory)`.
3. Select `'postgres-v3'` in `SyncEngineV3.init({ transportName: 'postgres-v3' })`.
Zero ERP business modules, UI views, conflict resolvers, or IndexedDB stores need to change.

### 10.3 Strict GAS Web App URL Validation
Removes the legacy single-URL `ALLOWED_API_URLS` hardcode while enforcing strict host/path validation:
```regex
^https:\/\/script\.google\.com\/macros\/(?:u\/\d+\/)?s\/[A-Za-z0-9_-]{20,}\/exec$
```
Before persisting a custom URL in Settings, the UI runs `probeServerConnection(url)` (`handshake`) to verify reachability and JSON validity.

### 10.4 Secret-Free Device Setup Code (`MERP3:`)
- **Format:** `MERP3:` + UTF-8 Base64URL encoding of compact JSON:
  ```json
  { "v": 3, "u": "https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec", "s": "Shop Name" }
  ```
- **Security Invariant:** Contains **zero secrets** — never includes passwords, PIN hashes, session tokens, refresh tokens, or Gemini API keys. Each newly paired device still signs in with its own user credentials.
- **Helpers:** `buildDeviceSetupCode(url, { shopName })` and `parseDeviceSetupCode(code)` -> `{ ok, url, shopName, error }`.

---

## 11. Security & RBAC Enforcement

- **Read RBAC:** Both `bootstrapChunk` and `syncBatch` deltas filter collections by the authenticated user's role & sections (e.g. cashiers/technicians never receive `journalEntries`, `accounts`, `purchases`, `expenses`, `payrollRuns`, or `gemini` secrets).
- **Write RBAC:** Every op inside `syncBatch` is individually checked via `requireActionRole(op.action, session)`.
- **Secret Stripping:** Server responses strip `Password`, `Salt`, `PinHash`, and `gemini.apiKey` for non-privileged roles; client IndexedDB never persists credentials.
- **XSS & CSP:** Conflict resolution UI escapes every rendered value via `escapeHtml` and isolates LTR numbers/IDs (`dir="ltr" style="unicode-bidi:isolate;"`). Existing CSP (`script.google.com`, `script.googleusercontent.com`) requires zero new untrusted origins.
