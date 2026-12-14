const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kis', {
  isPackaged: process.argv.includes('--kis-packaged'),
  startLogin: (appUrl) => ipcRenderer.invoke('login:start', appUrl),
  showPopup: (item) => ipcRenderer.send('popup:show', item),
  closePopup: () => ipcRenderer.send('popup:close'),
  openFromPopup: (item) => ipcRenderer.send('popup:open', item),
  ackFromPopup: (item) => ipcRenderer.send('popup:ack', item),
  resizePopup: (h) => ipcRenderer.send('popup:resize', h),
  popupAction: (action) => ipcRenderer.invoke('popup:action', action),
  onPopupAction: (cb) => ipcRenderer.on('popup-action', async (_e, a) => {
    let res;
    try { res = { ok: true, ...(await cb(a)) }; } catch (err) { res = { ok: false, error: err?.message || String(err) }; }
    ipcRenderer.send('action-result', { ...res, reqId: a.reqId });
  }),
  getWebToken: (appUrl, idToken) => ipcRenderer.invoke('web:token', { appUrl, idToken }),
  openWeb: (url) => ipcRenderer.send('web:open', url),
  uploadFile: (args) => ipcRenderer.invoke('file:upload', args),
  downloadFile: (args) => ipcRenderer.invoke('file:download', args),
  needLogin: () => ipcRenderer.send('auth:need-login'),
  setBadge: (n) => ipcRenderer.send('badge', n),
  openExternal: (url) => ipcRenderer.send('open-external', url),
  refocus: () => ipcRenderer.send('win:refocus'),
  readClipboardImage: () => ipcRenderer.invoke('clipboard:image'),
  onNavigate: (cb) => ipcRenderer.on('navigate', (_e, p) => cb(p)),
  onPopupAck: (cb) => ipcRenderer.on('popup-ack', (_e, p) => cb(p)),
  // 묶음 팝업 창: 같은 묶음 알림이 더 도착함 (건수 증가)
  onPopupUpdate: (cb) => ipcRenderer.on('popup-update', (_e, p) => cb(p)),
});
