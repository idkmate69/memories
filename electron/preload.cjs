/* Memories — Electron preload bridge (context-isolated, no Node exposed to the page) */
const { contextBridge, ipcRenderer } = require('electron');

const clickListeners = new Set();

ipcRenderer.on('memories:notification-click', (_event, data) => {
  for (const listener of Array.from(clickListeners)) {
    try {
      listener(data || {});
    } catch {
      /* listener errors must not break the bridge */
    }
  }
});

contextBridge.exposeInMainWorld('memoriesDesktop', {
  isDesktop: true,
  platform: process.platform,
  notify: (payload) => ipcRenderer.send('memories:notify', payload || {}),
  onNotificationClick: (listener) => {
    clickListeners.add(listener);
    return () => clickListeners.delete(listener);
  },
  flashFrame: (flag) => ipcRenderer.send('memories:flash-frame', !!flag),
  getAutoLaunch: () => ipcRenderer.invoke('memories:get-auto-launch'),
  setAutoLaunch: (enabled) => ipcRenderer.invoke('memories:set-auto-launch', !!enabled),
  openExternal: (url) => ipcRenderer.invoke('memories:open-external', url),
  getVersion: () => ipcRenderer.invoke('memories:get-version'),
});
