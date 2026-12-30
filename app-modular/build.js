/**
 * microERP Modular Bundler & Packager
 * Combines all modular CSS and JavaScript files into a single, portable, production-ready dist/index.html.
 * Runs in pure Node.js with zero external dependencies.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const startTime = Date.now();
const rootDir = __dirname;
const distDir = path.join(rootDir, 'dist');
if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

process.stdout.write('🚀 Starting microERP Modular Build...\n');

// 0. Offline Barcode Library support
const jsBarcodeFile = path.join(rootDir, '../assets/JsBarcode.all.min.js');
if (!fs.existsSync(jsBarcodeFile)) {
  throw new Error(`Missing vendored JsBarcode file: ${jsBarcodeFile}`);
}
const barcodeJs = fs.readFileSync(jsBarcodeFile, 'utf8');
const jsBarcodeTag = `<script>\n/* Embedded JsBarcode for 100% Offline Support */\n${barcodeJs}\n</script>`;

// 1. CSS Files to bundle in exact order
const cssFiles = [
  'css/01-variables.css',
  'css/02-base.css',
  'css/03-components.css',
  'css/04-pos.css',
  'css/05-print.css',
  'css/06-odoo20-ui.css',
  'css/07-auth-sync-ui.css'
];

let combinedCss = '';
cssFiles.forEach(relPath => {
  const fullPath = path.join(rootDir, relPath);
  if (!fs.existsSync(fullPath)) throw new Error(`Missing CSS file: ${fullPath}`);
  const content = fs.readFileSync(fullPath, 'utf8');
  combinedCss += `\n/* === [File: ${relPath}] === */\n` + content + '\n';
});

if (/<\/style/i.test(combinedCss)) {
  throw new Error('Bundle safety check FAILED: raw </style tag detected inside CSS bundle.');
}

// 2. JavaScript Files to bundle in exact order
const jsFiles = [
  'js/core/00-security-hardening.js',
  'js/core/01-digits.js',
  'js/core/02a-idb-store.js',
  'js/core/02c-sync-conflicts.js',
  'js/core/02d-sync-transport.js',
  'js/core/02e-transport-gas.js',
  'js/core/02b-sync-engine.js',
  'js/core/02-api-sync.js',
  'js/core/03-utils-and-mappings.js',
  'js/core/04-chart-of-accounts.js',
  'js/core/05-auth-and-audit.js',
  'js/core/06-config-defaults.js',
  'js/core/07-state.js',
  'js/core/08-public-tracking.js',
  'js/core/09-finance-engine.js',
  'js/core/10-whatsapp-engine.js',
  'js/core/11-odoo-search-engine.js',
  'js/core/12-maintenance-pro-engine.js',
  'js/modules/09-shell-and-router.js',
  'js/modules/09b-odoo20-workspace.js',
  'js/modules/09c-odoo20-components.js',
  'js/modules/09d-odoo20-calendar.js',
  'js/modules/09e-odoo20-gantt.js',
  // Module 10: Receipts & Maintenance
  'js/modules/10a-intake-wizard.js',
  'js/modules/10b-receipts-list.js',
  'js/modules/10c-receipt-actions.js',
  'js/modules/10d-receipt-detail.js',
  'js/modules/10e-printing-labels.js',
  'js/modules/10f-maintenance-pro-widgets.js',
  'js/modules/10g-maintenance-pro-views.js',
  // Module 11: Customers CRM
  'js/modules/11a-customers-directory.js',
  'js/modules/11b-customer-history.js',
  'js/modules/11c-whatsapp.js',
  'js/modules/11d-ai-assistant.js',
  'js/modules/11e-customer-reports.js',
  // Modules 12 to 16
  'js/modules/12-invoices-quotes.js',
  'js/modules/13-treasury-expenses.js',
  'js/modules/14-inventory-warehouse.js',
  'js/modules/15-pos-retail.js',
  'js/modules/16-suppliers-purchases.js',
  // Module 17: Accounting & Finance
  'js/modules/17a-chart-accounts.js',
  'js/modules/17b-journal.js',
  'js/modules/17c-trial-balance.js',
  'js/modules/17d-income-statement.js',
  'js/modules/17e-statements.js',
  'js/modules/17f-users-audit.js',
  'js/modules/17g-employee-advances-hr.js',
  // Module 18: Settings & Administration
  'js/modules/18a-appearance.js',
  'js/modules/18b-printers.js',
  'js/modules/18c-templates.js',
  'js/modules/18d-system-sync.js',
  'js/modules/18e-barcode-studio.js',
  'js/modules/18f-backup.js',
  // Login, Projects & Boot
  'js/modules/19-login.js',
  'js/modules/19b-sync-connection-center.js',
  'js/modules/19c-lock-screen.js',
  'js/modules/21-cctv-projects.js',
  'js/modules/20-app-boot.js'
];

let combinedJs = '';
jsFiles.forEach(relPath => {
  const fullPath = path.join(rootDir, relPath);
  if (!fs.existsSync(fullPath)) throw new Error(`Missing JS file: ${fullPath}`);
  const content = fs.readFileSync(fullPath, 'utf8');
  combinedJs += `\n/* === [Module: ${relPath}] === */\n` + content + '\n';
});

// 2b. Verify disk-vs-list completeness (no silently dropped CSS/JS files)
function collectFilesRecursive(dir, ext) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full, ext));
    } else if (entry.name.endsWith(ext)) {
      results.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return results;
}

const listedCss = new Set(cssFiles);
const unlistedCss = collectFilesRecursive(path.join(rootDir, 'css'), '.css').filter(f => !listedCss.has(f));
if (unlistedCss.length > 0) {
  throw new Error(`Unlisted CSS files on disk (add to build.js): ${unlistedCss.join(', ')}`);
}

const listedJs = new Set(jsFiles);
const unlistedJs = collectFilesRecursive(path.join(rootDir, 'js'), '.js').filter(f => !listedJs.has(f));
if (unlistedJs.length > 0) {
  throw new Error(`Unlisted JS files on disk (add to build.js): ${unlistedJs.join(', ')}`);
}

// 2c. Verify no literal </script> inside inline JS bundles
if (/<\/script/i.test(barcodeJs)) {
  throw new Error('Bundle safety check FAILED: raw </script tag detected inside vendored JsBarcode.');
}
if (/<\/script/i.test(combinedJs)) {
  throw new Error('Bundle safety check FAILED: raw </script tag detected inside JS module bundle.');
}

// 2d. Verify Bundle Syntax BEFORE writing output HTML files
const tempJsFile = path.join(distDir, `_temp_verify_${process.pid}.js`);
fs.writeFileSync(tempJsFile, combinedJs);
try {
  execFileSync('node', ['-c', tempJsFile]);
  process.stdout.write('✅ Bundle JavaScript Syntax Verification: PASSED (100% Error-Free)\n');
} catch (err) {
  console.error('❌ Bundle Syntax Verification FAILED:', err.message);
  process.exit(1);
} finally {
  if (fs.existsSync(tempJsFile)) fs.unlinkSync(tempJsFile);
}

// 3. Construct Single-File Distributable HTML
const distHtml = `<!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#2563eb">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://script.google.com https://script.googleusercontent.com https://generativelanguage.googleapis.com; object-src 'none'; base-uri 'self';">
<title>ميكروERP | نظام إدارة الصيانة والمبيعات المتكامل (Production Release)</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@300;400;500;700;800;900&family=IBM+Plex+Mono:wght@400;500;600;700&display=swap" rel="stylesheet">
${jsBarcodeTag}
<style>
${combinedCss}
</style>
</head>
<body>
<div id="app"></div>
<div id="toastContainer"></div>

<script>
${combinedJs}
</script>
</body>
</html>
`;

// 4. Atomic write via temp file + rename to prevent corrupting dist/index.html or root index.html
function writeFileAtomic(targetPath, content) {
  const tmpPath = `${targetPath}.tmp.${process.pid}`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    if (fs.existsSync(tmpPath)) {
      try { fs.unlinkSync(tmpPath); } catch (_) { /* ignore cleanup error */ }
    }
    throw err;
  }
}

const outputPath = path.join(distDir, 'index.html');
writeFileAtomic(outputPath, distHtml);

// Output to repository root for GitHub Pages web deployment
const rootHtmlPath = path.join(rootDir, '..', 'index.html');
writeFileAtomic(rootHtmlPath, distHtml);

const elapsed = Date.now() - startTime;
const stats = fs.statSync(outputPath);
process.stdout.write(`\n🎉 Build completed successfully in ${elapsed}ms!\n`);
process.stdout.write(`📦 Output: ${outputPath}\n`);
process.stdout.write(`📊 Total Size: ${(stats.size / 1024 / 1024).toFixed(2)} MB (${stats.size.toLocaleString()} bytes)\n`);
process.stdout.write(`📁 Bundled: ${cssFiles.length} CSS files + ${jsFiles.length} JS modules.\n`);
