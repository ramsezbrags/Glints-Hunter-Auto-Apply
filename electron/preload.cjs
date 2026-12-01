const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('glintsAPI', {
  loadState: () => ipcRenderer.invoke('load-state'),
  saveConfig: (cfg) => ipcRenderer.invoke('save-config', cfg),
  resetConfig: () => ipcRenderer.invoke('reset-config'),
  saveAccount: (creds) => ipcRenderer.invoke('save-account', creds),
  resetAccount: () => ipcRenderer.invoke('reset-account'),
  testLogin: () => ipcRenderer.invoke('test-login'),
  startBot: (opts) => ipcRenderer.invoke('start-bot', opts),
  stopBot: () => ipcRenderer.invoke('stop-bot'),
  onEvent: (cb) => ipcRenderer.on('bot-event', (_e, data) => cb(data)),
});