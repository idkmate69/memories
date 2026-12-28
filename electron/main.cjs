/* Memories — Electron main process (Windows desktop shell) */
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, nativeImage, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const APP_ID = 'com.hozy.memories';
const ASSETS = path.join(__dirname, 'assets');
const ICON_PATH = path.join(ASSETS, 'icon.ico');
const TRAY_ICON_PATH = path.join(ASSETS, 'tray.ico');
const DEV_URL = process.env.VITE_DEV_SERVER_URL;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

app.setAppUserModelId(APP_ID);

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {Tray | null} */
let tray = null;
let isQuitting = false;
let trayHintShown = false;
const liveNotifications = new Set();

function assetPath(file) {
  // extraResources land in process.resourcesPath/assets when packaged
  const packaged = path.join(process.resourcesPath, 'assets', file);
  if (fs.existsSync(packaged)) return packaged;
  return path.join(ASSETS, file);
}

function showMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createWindow() {
  const startHidden = process.argv.includes('--hidden');
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 840,
    minWidth: 380,
    minHeight: 560,
    show: false,
    title: 'Memories',
    icon: assetPath('icon.ico'),
    backgroundColor: '#f3f6fa',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!startHidden) mainWindow.show();
  });

  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  // External links open in the default browser, never inside the app window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const current = mainWindow.webContents.getURL();
    const isInternal = url === current || url.startsWith('file://') || (DEV_URL && url.startsWith(DEV_URL));
    if (!isInternal) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });

  // Hide to tray on close (app keeps running for notifications); real quit from tray menu.
  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    mainWindow.hide();
    if (!trayHintShown && tray && process.platform === 'win32') {
      trayHintShown = true;
      try {
        tray.displayBalloon({
          iconType: 'info',
          title: 'Memories',
          content: 'Memories still running in the tray to keep your notifications coming.',
        });
      } catch {
        /* balloon is best-effort */
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  let image = nativeImage.createFromPath(assetPath('tray.ico'));
  if (image.isEmpty()) image = nativeImage.createFromPath(assetPath('icon.ico'));
  if (image.isEmpty()) return;
  tray = new Tray(image.resize({ width: 16, height: 16 }));
  tray.setToolTip('Memories — ذكرياتنا');
  const rebuildMenu = () => {
    const autoLaunch = getAutoLaunch();
    const menu = Menu.buildFromTemplate([
      { label: 'Open Memories', click: () => showMainWindow() },
      {
        label: 'Start with Windows',
        type: 'checkbox',
        checked: autoLaunch,
        click: (item) => setAutoLaunch(item.checked),
      },
      { type: 'separator' },
      {
        label: 'Quit Memories',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
  };
  tray.on('click', () => showMainWindow());
  tray.on('double-click', () => showMainWindow());
  tray.on('right-click', () => rebuildMenu());
  rebuildMenu();
}

function getAutoLaunch() {
  if (!app.isPackaged) return false;
  // Must pass the same path/args that were registered, otherwise Windows reports false.
  return app.getLoginItemSettings({ path: process.execPath, args: ['--hidden'] }).openAtLogin;
}

function setAutoLaunch(enabled) {
  // In development process.execPath is electron.exe, so only persist the setting in packaged builds.
  if (app.isPackaged) {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: process.execPath,
      args: ['--hidden'],
    });
    return getAutoLaunch();
  }
  return enabled;
}

function showDesktopNotification(payload) {
  const title = String(payload?.title || 'Memories').slice(0, 120);
  const body = String(payload?.body || '').slice(0, 400);
  const tag = String(payload?.tag || '');
  if (!Notification.isSupported()) return;
  const n = new Notification({
    title,
    body,
    silent: true, // in-app chime handles sound so the user never gets a double ping
    icon: assetPath('icon.ico'),
    timeoutType: 'default',
  });
  liveNotifications.add(n);
  const cleanup = () => liveNotifications.delete(n);
  n.on('click', () => {
    cleanup();
    showMainWindow();
    if (mainWindow) mainWindow.webContents.send('memories:notification-click', { tag });
  });
  n.on('close', cleanup);
  n.on('failed', cleanup);
  n.show();
}

ipcMain.on('memories:notify', (_event, payload) => {
  showDesktopNotification(payload);
});

ipcMain.on('memories:flash-frame', (_event, flag) => {
  if (mainWindow && process.platform === 'win32') mainWindow.flashFrame(!!flag);
});

ipcMain.handle('memories:get-auto-launch', () => getAutoLaunch());

ipcMain.handle('memories:set-auto-launch', (_event, enabled) => setAutoLaunch(!!enabled));

ipcMain.handle('memories:open-external', async (_event, url) => {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false;
  await shell.openExternal(url);
  return true;
});

ipcMain.handle('memories:get-version', () => app.getVersion());

app.on('second-instance', () => {
  showMainWindow();
});

app.whenReady().then(() => {
  // Only notifications + camera/mic (voice notes, camera photos) are allowed in the renderer.
  const allowed = new Set(['notifications', 'media', 'clipboard-sanitized-write', 'fullscreen']);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowed.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));

  createWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else showMainWindow();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  // Stay alive in the tray so notifications keep working on Windows.
  if (process.platform !== 'win32' && process.platform !== 'darwin') app.quit();
});
