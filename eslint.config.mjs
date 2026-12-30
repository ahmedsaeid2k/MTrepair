import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import globals from 'globals';

// Dynamically discover all top-level symbols declared across modular files
const __configDir = path.dirname(fileURLToPath(import.meta.url));
const modularJsDir = path.join(__configDir, 'app-modular/js');
const declaredGlobals = {};

function scanDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const item of fs.readdirSync(dir)) {
    const full = path.join(dir, item);
    if (fs.statSync(full).isDirectory()) {
      scanDir(full);
    } else if (full.endsWith('.js')) {
      const code = fs.readFileSync(full, 'utf8');
      const lines = code.split('\n');
      for (const l of lines) {
        const funcMatch = l.match(/^(?:async\s+)?function\s+([a-zA-Z0-9_$]+)/);
        if (funcMatch) declaredGlobals[funcMatch[1]] = 'writable';
        const varMatch = l.match(/^(?:const|let|var)\s+([a-zA-Z0-9_$]+)/);
        if (varMatch) declaredGlobals[varMatch[1]] = 'writable';
        const winMatch = l.match(/^window\.([a-zA-Z0-9_$]+)\s*=/);
        if (winMatch) declaredGlobals[winMatch[1]] = 'writable';
      }
    }
  }
}

scanDir(modularJsDir);
declaredGlobals['JsBarcode'] = 'readonly';

// Public API of the UMD engine js/core/10-whatsapp-engine.js.
// Its exports are created inside a factory, so the scanner above cannot see them.
[
  'WhatsappEngine',
  'normalizeWaCountryCode',
  'normalizeWaPhone',
  'isValidWaPhone',
  'buildWaUrl',
  'formatWaElapsed',
  'makeWaLogEntry',
  'trimWaLog',
  'getWaNotificationsFor',
  'getLastWaNotification',
  'wasWaNotifiedWithin',
  'getWaNotifiedKeysWithin',
  'collectRecentlyNotifiedIds',
  'countWaNotificationsByKey'
].forEach((name) => { declaredGlobals[name] = 'writable'; });

// Public API of the UMD engine js/core/09-finance-engine.js.
// Its exports are created inside a factory, so the scanner above cannot see them.
[
  'FinanceEngine',
  'toEngDigits',
  'parseMoney',
  'round2',
  'formatMoney',
  'sumMoney',
  'DEFAULT_VAT_RATE',
  'calculateExclusiveVAT',
  'extractInclusiveVAT',
  'calculateInvoiceTotals',
  'calculateVATReturn',
  'calculateGrossProfit',
  'calculateNetProfit',
  'calculateInventoryValuation',
  'isBalancedEntry',
  'validateJournalEntryLines',
  'computeAccountNetBalance',
  'computeTrialBalance',
  'VALID_APP_SECTIONS',
  'checkUserSectionAccess',
  'checkActionAuthorization',
  'calculateCustomerBalance',
  'fallbackSha256',
  'sha256Hex',
  'hashPasswordWithSalt',
  'verifyLocalPassword',
  'checkEmergencyAdminBootstrap',
  'computeEmployeeBalances',
  'checkEmployeeCreditLimit',
  'buildAdvanceDisbursementJournalLines',
  'buildAdvanceRepaymentJournalLines',
  'buildEmployeePurchasePaymentJournalLines',
  'buildPayrollJournalLines',
  'tryParseJsonArray',
  'isDateInLockedPeriod',
  'RECEIPT_EXCLUDED_INVOICE_REFS',
  'ALLOWED_RECEIPT_TRANSITIONS',
  'UNIFIED_SERIAL_STATUSES',
  'canTransitionReceiptStatus',
  'normalizeRefType'
].forEach((name) => { declaredGlobals[name] = 'writable'; });

// Public API of the UMD engine js/core/11-odoo-search-engine.js & workspace modules 09b/09c/09d.
[
  'OdooSearchEngine',
  'openOdooGlobalSearch',
  'openOdooAppDrawer',
  'openOdooBookmarksDrawer',
  'quickBookmarkCurrentView',
  'toggleOdooFocusMode',
  'syncFocusModeUI',
  'openOdooShortcutsModal',
  'getPinnedApps',
  'getOdooBookmarks',
  'restoreBookmarkSnapshot',
  'getSavedSearchFavorites',
  'saveSearchFavorite',
  'deleteSearchFavorite',
  'showUndoToast',
  'getOdooVisibleColumns',
  'setOdooVisibleColumns',
  'applyTableColumnVisibility',
  'renderOdooListControlPanel',
  'bindOdooListControlPanel',
  'openOdooSplitDrawer',
  'closeOdooSplitDrawer',
  'openReceiptSplitPreview',
  'openInvoiceSplitPreview',
  'openCustomerSplitPreview',
  'openInventorySplitPreview',
  'openOdooCalendarDrawer',
  'showInlineReauthBanner',
  'hideInlineReauthBanner',
  'openSyncHealthDrawer',
  'openUserAccountPopover',
  'openChangeMyPasswordModal',
  'openSetMyPinModal',
  'openGenerateRecoveryCodesModal',
  'openEmergencyRecoveryModal',
  'lockWorkspace',
  'renderLockScreen'
].forEach((name) => { declaredGlobals[name] = 'writable'; });

// Public API of Sync Engine v3 UMD modules (02a/02b/02c/02d/02e), accounting integrity, & UI helpers.
[
  'IDBStore',
  'SyncConflicts',
  'SyncTransportRegistry',
  'registerSyncTransport',
  'getSyncTransport',
  'listSyncTransports',
  'isValidGasWebAppUrlStrict',
  'buildDeviceSetupCode',
  'parseDeviceSetupCode',
  'SYNC_V3_COLLECTIONS',
  'GasV3Transport',
  'SyncEngineV3',
  'openConflictResolutionModal',
  'remapProvisionalReferencesInState',
  'buildJournalIdempotencyKey',
  'deduplicateJournalEntries',
  'verifyLedgerIntegrityAfterSync',
  'generateProvisionalDocNumber',
  'setApiUrl'
].forEach((name) => { declaredGlobals[name] = 'writable'; });

// Public API of Maintenance Pro & Odoo 20 UMD Engine (12-maintenance-pro-engine.js) & Modules (09e, 10f, 10g).
[
  'MaintenanceProEngine',
  'DEFAULT_REPAIR_TEAMS',
  'DEFAULT_QA_CHECKLISTS',
  'POST_REPAIR_QC_ITEMS',
  'EXT_RECEIPT_KEYS',
  'getChecklistTemplateForCategory',
  'inferRepairTeam',
  'isHighRiskIntake',
  'estimateRepairHours',
  'normalizePartLine',
  'computeReceiptPartsTotals',
  'computeReceiptFinancialBreakdown',
  'recordReceiptStageTransition',
  'computeReceiptStageDurationsHours',
  'computeMaintenanceCmmsMetrics',
  'computeSmartReorderSuggestions',
  'computeReceiptFieldDiffs',
  'appendChatterEvent',
  'getReceiptActivityStatus',
  'doesReceiptNeedAction',
  'findSimilarSolvedReceipts',
  'findCompatibleInventoryParts',
  'computeTechnicianCommissions',
  'packReceiptExtJson',
  'unpackReceiptExtJson',
  'renderOdooMaintenanceGantt',
  'attachOdooGanttHandlers',
  'renderPatternLockSvg',
  'mountPatternLockCanvas',
  'mountSignaturePad',
  'renderPreIntakeChecklistHtml',
  'bindPreIntakeChecklist',
  'openPostRepairQcModal',
  'wipeReceiptCredentialsOnDelivery',
  'anchorWarrantyFromDelivery',
  'openSecureDeliveryProtocolModal',
  'openTechHandoffModal',
  'openOutsourceRepairModal',
  'openPartRemoveOrRmaModal',
  'openPartRfqModal',
  'openActivitySchedulerModal',
  'openQuickActivityPopover',
  'getActiveBenchTimer',
  'formatBenchDuration',
  'startBenchTimer',
  'stopBenchTimer',
  'toggleBenchTimer',
  'syncBenchTimerTopbarPill',
  'renderMyBenchView',
  'renderMaintenanceAnalyticsPro',
  'renderWorkshopEquipmentCmms',
  'renderSmartReorderView',
  'renderRmaAndPartRequestsView',
  'openAiAgentQuoteApprovalModal',
  'openAiIntakeOcrApprovalModal'
].forEach((name) => { declaredGlobals[name] = 'writable'; });

export default [
  {
    ignores: [
      'app-modular/dist/**',
      'dist/**',
      'dist-desktop/**',
      'node_modules/**',
      'assets/**'
    ]
  },
  // 1. Root & Build Node scripts
  {
    files: ['*.js', 'app-modular/build.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: {
        ...globals.node
      }
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { vars: 'all', args: 'none', caughtErrors: 'none' }],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-loss-of-precision': 'error',
      'no-redeclare': 'warn',
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-unreachable': 'error',
      'valid-typeof': 'error',
      'use-isnan': 'error'
    }
  },
  // 2. Automated Unit Tests (ES Modules / Vitest)
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser
      }
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { vars: 'all', args: 'none', caughtErrors: 'none' }],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-loss-of-precision': 'error',
      'no-redeclare': 'warn',
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-unreachable': 'error',
      'valid-typeof': 'error',
      'use-isnan': 'error'
    }
  },
  // 3. Modular ERP Core & Modules (browser-only globals; no Node.js globals leak)
  {
    files: ['app-modular/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: {
        ...globals.browser,
        ...declaredGlobals
      }
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none' }],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-loss-of-precision': 'error',
      'no-redeclare': 'off',
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-unreachable': 'error',
      'valid-typeof': 'error',
      'use-isnan': 'error'
    }
  },
  // 4. UMD core engines expose CommonJS `module` guard for Vitest/Node imports
  {
    files: [
      'app-modular/js/core/02a-idb-store.js',
      'app-modular/js/core/02b-sync-engine.js',
      'app-modular/js/core/02c-sync-conflicts.js',
      'app-modular/js/core/02d-sync-transport.js',
      'app-modular/js/core/02e-transport-gas.js',
      'app-modular/js/core/09-finance-engine.js',
      'app-modular/js/core/10-whatsapp-engine.js',
      'app-modular/js/core/11-odoo-search-engine.js',
      'app-modular/js/core/12-maintenance-pro-engine.js'
    ],
    languageOptions: {
      globals: {
        module: 'readonly'
      }
    }
  },
  // 5. Intentional runtime eval-blocker override
  {
    files: ['app-modular/js/core/00-security-hardening.js'],
    rules: {
      'no-eval': 'off'
    }
  }
];
