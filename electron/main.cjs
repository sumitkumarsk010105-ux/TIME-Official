const { app, BrowserWindow, shell, dialog, Menu } = require('electron');
const path = require('node:path');
const { autoUpdater } = require('electron-updater');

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
    backgroundColor: '#0B0C0E',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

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
  mainWindow.webContents.on('did-fail-load', (_event, _errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || loadedFallback) return;
    if (validatedURL && validatedURL.startsWith(APP_URL)) {
      loadedFallback = true;
      mainWindow?.loadFile(FALLBACK_HTML).catch(() => {});
    }
  });

  mainWindow.loadURL(APP_URL).catch(() => {
    if (!loadedFallback) {
      loadedFallback = true;
      mainWindow?.loadFile(FALLBACK_HTML).catch(() => {});
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;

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

  setTimeout(check, 5000);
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
    setupAutoUpdater();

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
