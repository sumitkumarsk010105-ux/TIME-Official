const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('timeDesktop', {
  isElectron: true,
  platform: process.platform,
});
