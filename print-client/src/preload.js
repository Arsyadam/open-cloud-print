const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  getStatus: () => ipcRenderer.invoke('get-status'),
  onStatusUpdate: (callback) => ipcRenderer.on('status-update', (event, value) => callback(value)),
  onLog: (callback) => ipcRenderer.on('log', (event, value) => callback(value))
});
