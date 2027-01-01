const { app, BrowserWindow, shell, dialog, Menu } = require('electron');
const path = require('node:path');

const APP_URL = process.env.TIME_APP_URL || 'https://time-official.vercel.app';
const ICON_PATH = path.join(__dirname, '..', 'public', 'desktop_icon.ico');
const FALLBACK_HTML = path.join(__dirname, '..', 'dist', 'index.html');
const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 hours

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 640,
    title: 'TIME',
    icon: ICON_PATH,
    backgroundColor: '#EEF2F6',
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  Menu.setApplicationMenu(null);

  // Show window immediately on double-click so launch feels instant
  // (instead of staying invisible until remote Vercel finishes loading).
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Load the live Vercel URL so UI/feature updates arrive automatically
  // (matching capacitor.config.json used by TIME.apk). Fall back to bundled
  // dist/index.html when offline.
  let loadedFallback = false;
  let finishedRemote = false;

  const loadOfflineFallback = () => {
    if (loadedFallback || finishedRemote || !mainWindow || mainWindow.isDestroyed()) return;
    loadedFallback = true;
    mainWindow.loadFile(FALLBACK_HTML).catch(() => {});
  };

  // Fall back to bundled dist/index.html if remote load stalls on slow/offline Wi-Fi.
  const fallbackTimer = setTimeout(loadOfflineFallback, 4000);

  mainWindow.webContents.on('did-finish-load', () => {
    if (!loadedFallback) {
      finishedRemote = true;
      clearTimeout(fallbackTimer);
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, _errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || loadedFallback) return;
    if (validatedURL && validatedURL.startsWith(APP_URL)) {
      clearTimeout(fallbackTimer);
      loadOfflineFallback();
    }
  });

  mainWindow.loadURL(APP_URL).catch(() => {
    clearTimeout(fallbackTimer);
    loadOfflineFallback();
  });

  mainWindow.on('closed', () => {
    clearTimeout(fallbackTimer);
    mainWindow = null;
  });
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-downloaded', (info) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    dialog
      .showMessageBox(mainWindow, {
        type: 'info',
        title: 'TIME Update Ready',
        message: `Version ${info.version} has been downloaded.`,
        detail: 'Restart TIME now to apply the update, or it will install automatically when you quit.',
        buttons: ['Restart & Update', 'Later'],
        defaultId: 0,
        cancelId: 1,
      })
      .then((result) => {
        if (result.response === 0) {
          autoUpdater.quitAndInstall();
        }
      })
      .catch(() => {});
  });

  autoUpdater.on('error', () => {
    // Fail silently when offline or when no release is published yet.
  });

  const check = () => {
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  };

  check();
  setInterval(check, UPDATE_CHECK_INTERVAL_MS);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('com.time.chronometer');
    createWindow();
    // Keep updater startup and disk reads off the cold launch path.
    setTimeout(setupAutoUpdater, 5000);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
