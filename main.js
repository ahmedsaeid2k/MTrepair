/**
 * microERP Desktop Core (Electron Main Process)
 * Designed for High-Performance Maintenance & POS Management
 * Supports Windows (.exe) and macOS (.dmg)
 */

const { app, BrowserWindow, ipcMain, shell, Menu, dialog, session } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const appHtmlPath = path.join(__dirname, 'app-modular', 'dist', 'index.html');
const appHtmlUrl = pathToFileURL(appHtmlPath).href;
const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:', 'tel:']);
const ALLOWED_MARGIN_TYPES = new Set(['default', 'none', 'printableArea', 'custom']);
const ALLOWED_PAGE_SIZES = new Set(['A3', 'A4', 'A5', 'Legal', 'Letter', 'Tabloid']);
const ALLOWED_PERMISSIONS = new Set(['media', 'clipboard-sanitized-write']);

// Global crash & unhandled rejection visibility
process.on('unhandledRejection', (reason) => {
  console.error('[microERP Main] Unhandled promise rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[microERP Main] Uncaught exception:', err);
  if (app && typeof app.isReady === 'function' && app.isReady() && dialog && typeof dialog.showErrorBox === 'function') {
    dialog.showErrorBox('خطأ غير متوقع في تطبيق سطح المكتب', String((err && err.message) || err));
  }
});

// Enforce single instance lock
const gotTheLock = app.requestSingleInstanceLock();
let mainWindow = null;

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (isWindowAlive(mainWindow)) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => {
      event.preventDefault();
    });
    contents.setWindowOpenHandler(({ url }) => {
      if (isSafeExternalUrl(url)) {
        shell.openExternal(url).catch((err) => {
          console.warn('[microERP Main] Failed to open external URL:', err && err.message);
        });
      }
      return { action: 'deny' };
    });
    contents.on('will-navigate', (event, url) => {
      if (!isTrustedAppUrl(url)) {
        event.preventDefault();
        if (isSafeExternalUrl(url)) {
          shell.openExternal(url).catch((err) => {
            console.warn('[microERP Main] Failed to open external URL:', err && err.message);
          });
        }
      }
    });
  });

  app.whenReady().then(() => {
    if (session && session.defaultSession && typeof session.defaultSession.setPermissionRequestHandler === 'function') {
      session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
        const currentUrl = (webContents && (typeof webContents.isDestroyed !== 'function' || !webContents.isDestroyed())) ? webContents.getURL() : '';
        const allowed = isTrustedAppUrl(currentUrl) && ALLOWED_PERMISSIONS.has(permission);
        callback(allowed);
      });
      if (typeof session.defaultSession.setPermissionCheckHandler === 'function') {
        session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
          const currentUrl = (webContents && (typeof webContents.isDestroyed !== 'function' || !webContents.isDestroyed())) ? webContents.getURL() : requestingOrigin;
          return isTrustedAppUrl(currentUrl) && ALLOWED_PERMISSIONS.has(permission);
        });
      }
    }
    createMainWindow();
  }).catch((err) => {
    console.error('[microERP Main] Startup failed:', err);
    if (dialog && typeof dialog.showErrorBox === 'function') {
      dialog.showErrorBox('فشل تشغيل ميكروERP', String((err && err.message) || err));
    }
    app.quit();
  });
}

function isSafeExternalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  for (let i = 0; i < rawUrl.length; i += 1) {
    const code = rawUrl.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
      return false;
    }
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return Boolean(parsed.hostname);
    }
    if (parsed.protocol === 'mailto:') {
      return Boolean(parsed.pathname && parsed.pathname.includes('@'));
    }
    if (parsed.protocol === 'tel:') {
      return /^[+\d][\d\s().-]*$/.test(parsed.pathname);
    }
    return false;
  } catch {
    return false;
  }
}

function isTrustedAppUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'file:') return false;
    parsed.hash = '';
    return parsed.href === appHtmlUrl;
  } catch {
    return false;
  }
}

function isWindowAlive(win) {
  return Boolean(win && (typeof win.isDestroyed !== 'function' || !win.isDestroyed()));
}

function isAuthorizedIpcEvent(event) {
  if (!event || !event.senderFrame || typeof event.senderFrame.url !== 'string') {
    return false;
  }
  if (!event.sender || (typeof event.sender.isDestroyed === 'function' && event.sender.isDestroyed())) {
    return false;
  }
  if (event.sender.mainFrame !== undefined && event.senderFrame !== event.sender.mainFrame) {
    return false;
  }
  if (!isTrustedAppUrl(event.senderFrame.url)) {
    return false;
  }
  if (!isWindowAlive(mainWindow) || event.sender !== mainWindow.webContents) {
    return false;
  }
  return true;
}

function sanitizePrintOptions(options, isSilent) {
  const raw = (options && typeof options === 'object' && !Array.isArray(options)) ? options : {};
  const clean = {
    silent: Boolean(isSilent),
    printBackground: raw.printBackground !== undefined ? Boolean(raw.printBackground) : true
  };

  if (typeof raw.deviceName === 'string') {
    clean.deviceName = raw.deviceName.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 256);
  } else if (isSilent) {
    clean.deviceName = '';
  }

  if (raw.copies !== undefined) {
    const c = Number(raw.copies);
    clean.copies = Number.isFinite(c) ? Math.min(50, Math.max(1, Math.round(c))) : 1;
  } else if (isSilent) {
    clean.copies = 1;
  }

  if (raw.margins && typeof raw.margins === 'object' && !Array.isArray(raw.margins)) {
    const mType = typeof raw.margins.marginType === 'string' && ALLOWED_MARGIN_TYPES.has(raw.margins.marginType)
      ? raw.margins.marginType
      : 'default';
    const cleanMargins = { marginType: mType };
    if (mType === 'custom') {
      for (const side of ['top', 'bottom', 'left', 'right']) {
        const val = Number(raw.margins[side]);
        if (Number.isFinite(val) && val >= 0 && val <= 10000) {
          cleanMargins[side] = Math.round(val);
        }
      }
    }
    clean.margins = cleanMargins;
  } else if (isSilent) {
    clean.margins = { marginType: 'none' };
  }

  if (typeof raw.pageSize === 'string' && ALLOWED_PAGE_SIZES.has(raw.pageSize)) {
    clean.pageSize = raw.pageSize;
  } else if (raw.pageSize && typeof raw.pageSize === 'object' && !Array.isArray(raw.pageSize)) {
    const w = Number(raw.pageSize.width);
    const h = Number(raw.pageSize.height);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 && w <= 2000000 && h <= 2000000) {
      clean.pageSize = { width: Math.round(w), height: Math.round(h) };
    }
  }

  if (raw.landscape !== undefined) clean.landscape = Boolean(raw.landscape);
  if (raw.color !== undefined) clean.color = Boolean(raw.color);
  if (raw.collate !== undefined) clean.collate = Boolean(raw.collate);

  if (raw.scaleFactor !== undefined) {
    const sf = Number(raw.scaleFactor);
    if (Number.isFinite(sf)) {
      clean.scaleFactor = Math.min(500, Math.max(10, Math.round(sf)));
    }
  }

  if (Array.isArray(raw.pageRanges)) {
    const ranges = [];
    for (const r of raw.pageRanges.slice(0, 50)) {
      if (r && typeof r === 'object') {
        const from = Number(r.from);
        const to = Number(r.to);
        if (Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to >= from && to <= 10000) {
          ranges.push({ from, to });
        }
      }
    }
    if (ranges.length > 0) clean.pageRanges = ranges;
  }

  return clean;
}

function createMainWindow() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  const isDev = !app.isPackaged;

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'ميكروERP | نظام إدارة الصيانة والمبيعات المتكامل',
    icon: iconPath,
    autoHideMenuBar: true,
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      sandbox: true,
      webviewTag: false
    }
  });

  // Build standard native menu for keyboard shortcuts (Reload, Zoom, DevTools, Fullscreen)
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{
      label: 'microERP',
      submenu: [
        { role: 'about', label: 'حول البرنامج' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide', label: 'إخفاء microERP' },
        { role: 'hideOthers', label: 'إخفاء البقية' },
        { role: 'unhide', label: 'إظهار الكل' },
        { type: 'separator' },
        { role: 'quit', label: 'إنهاء البرنامج' }
      ]
    }] : []),
    {
      label: 'ملف',
      submenu: [
        {
          label: 'طباعة فورية',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (isWindowAlive(mainWindow)) {
              mainWindow.webContents.print({ printBackground: true }, (success, errorType) => {
                if (!success && errorType && errorType !== 'cancelled') {
                  console.error('[microERP Main] Menu print failed:', errorType);
                  if (dialog && typeof dialog.showErrorBox === 'function') {
                    dialog.showErrorBox('فشلت الطباعة', `تعذر إتمام أمر الطباعة: ${errorType}`);
                  }
                }
              });
            }
          }
        },
        { type: 'separator' },
        isMac ? { role: 'close', label: 'إغلاق النافذة' } : { role: 'quit', label: 'خروج' }
      ]
    },
    {
      label: 'تعديل',
      submenu: [
        { role: 'undo', label: 'تراجع' },
        { role: 'redo', label: 'إعادة' },
        { type: 'separator' },
        { role: 'cut', label: 'قص' },
        { role: 'copy', label: 'نسخ' },
        { role: 'paste', label: 'لصق' },
        { role: 'selectAll', label: 'تحديد الكل' }
      ]
    },
    {
      label: 'عرض',
      submenu: [
        { role: 'reload', label: 'تحديث الشاشة' },
        { role: 'forceReload', label: 'تحديث إجباري' },
        ...(isDev ? [
          {
            label: 'أدوات المطور (F12)',
            accelerator: 'F12',
            click: () => mainWindow.webContents.toggleDevTools()
          }
        ] : []),
        { type: 'separator' },
        { role: 'resetZoom', label: 'الحجم الطبيعي' },
        { role: 'zoomIn', label: 'تكبير (+)' },
        { role: 'zoomOut', label: 'تصغير (-)' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'ملء الشاشة' }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);

  // Load the production-bundled single-page app
  Promise.resolve(mainWindow.loadFile(appHtmlPath)).catch((err) => {
    console.error('[microERP Main] Failed to load app HTML:', err);
    if (dialog && typeof dialog.showErrorBox === 'function') {
      dialog.showErrorBox('فشل تحميل واجهة النظام', `تعذر تحميل ملف التطبيق:\n${appHtmlPath}\n\n${(err && err.message) || err}`);
    }
  });

  if (typeof mainWindow.webContents.on === 'function') {
    mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return;
      console.error('[microERP Main] did-fail-load:', errorCode, errorDescription, validatedURL);
      if (isWindowAlive(mainWindow) && dialog && typeof dialog.showMessageBox === 'function') {
        dialog.showMessageBox(mainWindow, {
          type: 'error',
          title: 'تعذر تحميل التطبيق',
          message: 'فشل تحميل واجهة ميكروERP.',
          detail: `رمز الخطأ: ${errorCode}\n${errorDescription}`,
          buttons: ['إعادة المحاولة', 'إغلاق']
        }).then((res) => {
          if (res.response === 0 && isWindowAlive(mainWindow)) {
            Promise.resolve(mainWindow.loadFile(appHtmlPath)).catch((err) => console.error('Retry loadFile failed:', err));
          }
        }).catch((err) => console.warn('showMessageBox failed:', err));
      }
    });

    mainWindow.webContents.on('render-process-gone', (_event, details) => {
      console.error('[microERP Main] Renderer process gone:', details);
      if (details && details.reason === 'clean-exit') return;
      if (isWindowAlive(mainWindow) && dialog && typeof dialog.showMessageBox === 'function') {
        dialog.showMessageBox(mainWindow, {
          type: 'error',
          title: 'توقفت واجهة النظام',
          message: 'تعطلت عملية العرض بشكل غير متوقع.',
          detail: `السبب: ${(details && details.reason) || 'unknown'}`,
          buttons: ['إعادة التحميل', 'إغلاق التطبيق']
        }).then((res) => {
          if (res.response === 0 && isWindowAlive(mainWindow)) {
            mainWindow.reload();
          } else {
            app.quit();
          }
        }).catch((err) => console.warn('showMessageBox failed:', err));
      }
    });
  }

  mainWindow.on('unresponsive', () => {
    console.warn('[microERP Main] Main window became unresponsive');
    if (isWindowAlive(mainWindow) && dialog && typeof dialog.showMessageBox === 'function') {
      dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: 'البرنامج لا يستجيب',
        message: 'واجهة ميكروERP لا تستجيب حالياً. هل ترغب في إعادة التحميل؟',
        buttons: ['انتظار', 'إعادة التحميل']
      }).then((res) => {
        if (res.response === 1 && isWindowAlive(mainWindow)) {
          mainWindow.reload();
        }
      }).catch((err) => console.warn('showMessageBox failed:', err));
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---------------- IPC Desktop API Handlers ---------------- //

// 1. Get available printers list (structured response distinguishes 0 printers from IPC errors)
ipcMain.handle('get-printers', async (event) => {
  if (!isAuthorizedIpcEvent(event)) {
    return { ok: false, printers: [], error: 'Unauthorized IPC sender' };
  }
  if (!isWindowAlive(mainWindow)) {
    return { ok: false, printers: [], error: 'No active window' };
  }
  try {
    const printers = await mainWindow.webContents.getPrintersAsync();
    return { ok: true, printers: Array.isArray(printers) ? printers : [], error: null };
  } catch (err) {
    console.error('Failed to get printers:', err);
    return { ok: false, printers: [], error: String((err && err.message) || err) };
  }
});

// 2. Silent Print (Thermal receipts, direct POS printing)
ipcMain.handle('print-silent', async (event, options = {}) => {
  if (!isAuthorizedIpcEvent(event)) return { success: false, error: 'Unauthorized IPC sender' };
  if (!isWindowAlive(mainWindow)) return { success: false, error: 'No active window' };
  const printOpts = sanitizePrintOptions(options, true);
  return new Promise((resolve) => {
    mainWindow.webContents.print(printOpts, (success, errorType) => {
      resolve({ success, error: errorType });
    });
  });
});

// 3. Open system print dialog
ipcMain.handle('print-dialog', async (event, options = {}) => {
  if (!isAuthorizedIpcEvent(event)) return { success: false, error: 'Unauthorized IPC sender' };
  if (!isWindowAlive(mainWindow)) return { success: false, error: 'No active window' };
  const printOpts = sanitizePrintOptions(options, false);
  return new Promise((resolve) => {
    mainWindow.webContents.print(printOpts, (success, errorType) => {
      resolve({ success, error: errorType });
    });
  });
});

// 4. Open External URL (strictly validated protocols)
ipcMain.handle('open-external', async (event, url) => {
  if (!isAuthorizedIpcEvent(event)) return false;
  if (typeof url === 'string' && isSafeExternalUrl(url)) {
    try {
      await shell.openExternal(url);
      return true;
    } catch (err) {
      console.warn('Failed to open external url:', err && err.message);
      return false;
    }
  }
  return false;
});

// 5. Get App Version
ipcMain.handle('get-app-version', (event) => {
  if (!isAuthorizedIpcEvent(event)) return null;
  return app.getVersion();
});

// Window lifecycle for macOS and Windows
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});
