/**
 * microERP Desktop Core (Electron Main Process)
 * Designed for High-Performance Maintenance & POS Management
 * Supports Windows (.exe) and macOS (.dmg)
 */

const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const appHtmlPath = path.join(__dirname, 'app-modular', 'dist', 'index.html');
const appHtmlUrl = pathToFileURL(appHtmlPath).href;
const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:', 'tel:']);

// Enforce single instance lock
const gotTheLock = app.requestSingleInstanceLock();
let mainWindow = null;

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(createMainWindow);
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

function isAuthorizedIpcEvent(event) {
  if (!event || !event.senderFrame || typeof event.senderFrame.url !== 'string') {
    return false;
  }
  if (!isTrustedAppUrl(event.senderFrame.url)) {
    return false;
  }
  if (mainWindow && event.sender && event.sender !== mainWindow.webContents) {
    return false;
  }
  return true;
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
            if (mainWindow) mainWindow.webContents.print();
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
  mainWindow.loadFile(appHtmlPath);

  // Block webview tag attachment
  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  // Intercept new window creations (e.g. WhatsApp, phone links, external websites)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Intercept navigation away from the exact bundled app HTML URL
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedAppUrl(url)) {
      event.preventDefault();
      if (isSafeExternalUrl(url)) {
        shell.openExternal(url);
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---------------- IPC Desktop API Handlers ---------------- //

// 1. Get available printers list
ipcMain.handle('get-printers', async (event) => {
  if (!isAuthorizedIpcEvent(event)) return [];
  if (!mainWindow) return [];
  try {
    return await mainWindow.webContents.getPrintersAsync();
  } catch (err) {
    console.error('Failed to get printers:', err);
    return [];
  }
});

// 2. Silent Print (Thermal receipts, direct POS printing)
ipcMain.handle('print-silent', async (event, options = {}) => {
  if (!isAuthorizedIpcEvent(event)) return { success: false, error: 'Unauthorized IPC sender' };
  if (!mainWindow) return { success: false, error: 'No active window' };
  const safeOptions = (options && typeof options === 'object') ? options : {};
  return new Promise((resolve) => {
    mainWindow.webContents.print({
      silent: true,
      printBackground: true,
      deviceName: safeOptions.deviceName || '',
      copies: safeOptions.copies || 1,
      margins: safeOptions.margins || { marginType: 'none' },
      pageSize: safeOptions.pageSize || undefined
    }, (success, errorType) => {
      resolve({ success, error: errorType });
    });
  });
});

// 3. Open system print dialog
ipcMain.handle('print-dialog', async (event, options = {}) => {
  if (!isAuthorizedIpcEvent(event)) return { success: false, error: 'Unauthorized IPC sender' };
  if (!mainWindow) return { success: false, error: 'No active window' };
  const safeOptions = (options && typeof options === 'object') ? options : {};
  return new Promise((resolve) => {
    mainWindow.webContents.print({
      printBackground: true,
      ...safeOptions,
      silent: false
    }, (success, errorType) => {
      resolve({ success, error: errorType });
    });
  });
});

// 4. Open External URL (strictly validated protocols)
ipcMain.handle('open-external', async (event, url) => {
  if (!isAuthorizedIpcEvent(event)) return false;
  if (isSafeExternalUrl(url)) {
    try {
      await shell.openExternal(url);
      return true;
    } catch (err) {
      console.warn('Failed to open external url:', err.message);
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
