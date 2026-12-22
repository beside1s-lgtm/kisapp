// KIS 메신저 - Electron 메인 프로세스
// - 트레이 상주, 단일 인스턴스, 윈도 시작 시 자동 실행
// - 우측 하단 알림 팝업 창 (쿨메신저 스타일)
// - 웹앱 로그인 연동: 시스템 브라우저로 웹앱을 열고, 로컬 루프백(127.0.0.1)으로 커스텀 토큰을 받는다.
const { app, BrowserWindow, Tray, Menu, ipcMain, shell, screen, nativeImage, dialog, clipboard } = require('electron');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { initUpdater, checkForUpdates, getUpdateStatus } = require('./updater');

app.setAppUserModelId('net.kshcm.kis-messenger');

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let mainWin = null;
let tray = null;
let quitting = false;
const popups = []; // 열려 있는 팝업 창 (아래에서 위로 쌓임)

const ICON = path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
const TRAY_ICON = path.join(__dirname, 'assets', 'tray.png');

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 420,
    height: 720,
    minWidth: 360,
    minHeight: 500,
    title: 'KIS 메신저',
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false,
      // 설치본이면 운영 웹앱 주소, 개발 실행(npm start)이면 localhost 를 기본값으로 쓴다
      additionalArguments: app.isPackaged ? ['--kis-packaged'] : [],
    },
  });
  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWin.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      mainWin.hide();
    }
  });
  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

function showMain(payload) {
  if (!mainWin) return;
  mainWin.show();
  mainWin.focus();
  if (payload) mainWin.webContents.send('navigate', payload);
}

function createTray() {
  let img = nativeImage.createFromPath(TRAY_ICON);
  if (img.isEmpty()) img = nativeImage.createEmpty();
  tray = new Tray(img);
  tray.setToolTip('KIS 메신저');
  refreshTrayMenu();
  tray.on('click', () => showMain());
}

function refreshTrayMenu() {
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      { label: '열기', click: () => showMain() },
      { type: 'separator' },
      { label: `버전 v${app.getVersion()}${getUpdateStatus() ? ` · ${getUpdateStatus()}` : ''}`, enabled: false },
      { label: '업데이트 확인', click: () => checkForUpdates() },
      { type: 'separator' },
      {
        label: '윈도 시작 시 자동 실행',
        type: 'checkbox',
        checked: isAutoStart(),
        click: (item) => { setAutoStart(item.checked); refreshTrayMenu(); },
      },
      { type: 'separator' },
      { label: '종료', click: () => { quitting = true; app.quit(); } },
    ])
  );
}

// ── 윈도 시작 시 자동 실행 ─────────────────────────────
// 개발 실행(npm start)에서는 electron.exe 에 앱 경로를 넘겨야 앱이 뜬다.
function loginItemArgs() {
  return app.isPackaged ? ['--hidden'] : [app.getAppPath(), '--hidden'];
}
function setAutoStart(on) {
  app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: loginItemArgs() });
}
function isAutoStart() {
  return app.getLoginItemSettings({ path: process.execPath, args: loginItemArgs() }).openAtLogin;
}

// ── 팝업 창 ───────────────────────────────────────────
const POPUP_W = 340;
const POPUP_H = 190;
const GAP = 8;

// 팝업마다 높이가 다를 수 있다 (바로 처리 양식을 펼치면 커짐). 아래에서 위로 쌓는다.
function layoutPopups() {
  const { workArea } = screen.getPrimaryDisplay();
  let bottom = workArea.y + workArea.height;
  popups.forEach((w) => {
    if (w.isDestroyed()) return;
    const h = Math.min(w.__h || POPUP_H, workArea.height - 20);
    const x = workArea.x + workArea.width - POPUP_W - 12;
    bottom -= h + GAP;
    w.setBounds({ x, y: Math.max(workArea.y, bottom), width: POPUP_W, height: h });
  });
}

function openPopup(item) {
  // 묶음 팝업(결재 요청·업무 요청): 같은 묶음 창이 열려 있으면 새 창을 띄우지 않고 그 창의 건수만 올린다
  if (item?.group) {
    const g = popups.find((x) => !x.isDestroyed() && x.__group === item.group);
    if (g) {
      if (g.__loaded) g.webContents.send('popup-update', item);
      else g.__queue.push(item);
      if (mainWin && !mainWin.isFocused()) mainWin.flashFrame(true);
      return;
    }
  }
  // 화면에 너무 많이 쌓이면 가장 오래된 것부터 닫는다
  while (popups.length >= 4) {
    const old = popups.shift();
    if (old && !old.isDestroyed()) old.close();
  }
  const w = new BrowserWindow({
    width: POPUP_W,
    height: POPUP_H,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    focusable: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  w.setAlwaysOnTop(true, 'screen-saver');
  w.__group = item?.group || null;
  w.__loaded = false;
  w.__queue = []; // 창이 뜨기 전에 도착한 같은 묶음 알림
  w.webContents.once('did-finish-load', () => {
    w.__loaded = true;
    w.__queue.splice(0).forEach((it) => w.webContents.send('popup-update', it));
  });
  w.loadFile(path.join(__dirname, 'renderer', 'popup.html'), { query: { data: JSON.stringify(item) } });
  w.once('ready-to-show', () => w.showInactive());
  w.on('closed', () => {
    const idx = popups.indexOf(w);
    if (idx >= 0) popups.splice(idx, 1);
    layoutPopups();
  });
  popups.push(w);
  layoutPopups();
  if (mainWin && !mainWin.isFocused()) mainWin.flashFrame(true);
}

// ── 웹앱 로그인 연동 (루프백) ──────────────────────────
let loginServer = null;
function startLogin(appUrl) {
  return new Promise((resolve, reject) => {
    if (loginServer) { try { loginServer.close(); } catch {} }
    const state = crypto.randomBytes(16).toString('hex');
    loginServer = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname !== '/callback') { res.writeHead(404); res.end(); return; }
      const ok = u.searchParams.get('state') === state && u.searchParams.get('token');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<html><body style="font-family:sans-serif;text-align:center;padding-top:80px">${ok ? 'KIS 메신저 로그인이 완료되었습니다. 이 창을 닫아도 됩니다.' : '로그인 정보가 올바르지 않습니다.'}</body></html>`);
      loginServer.close();
      loginServer = null;
      if (ok) { showMain(); resolve(u.searchParams.get('token')); }
      else reject(new Error('state mismatch'));
    });
    loginServer.listen(0, '127.0.0.1', () => {
      const port = loginServer.address().port;
      shell.openExternal(`${appUrl.replace(/\/$/, '')}/messenger-link?port=${port}&state=${state}`);
    });
    setTimeout(() => {
      if (loginServer) { loginServer.close(); loginServer = null; reject(new Error('timeout')); }
    }, 5 * 60 * 1000);
  });
}

// ── IPC ───────────────────────────────────────────────
ipcMain.handle('login:start', (_e, appUrl) => startLogin(appUrl));
ipcMain.on('popup:show', (_e, item) => openPopup(item));
ipcMain.on('popup:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());
ipcMain.on('popup:open', (e, item) => {
  BrowserWindow.fromWebContents(e.sender)?.close();
  // 웹앱 링크가 있는 알림은 메신저 창을 띄우지 않고 브라우저로 바로 이동
  if (item?.link) mainWin?.webContents.send('navigate', item);
  else showMain(item);
});
ipcMain.on('popup:resize', (e, h, quiet) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w) return;
  w.__h = Math.max(POPUP_H, Math.round(h));
  if (!quiet) w.focus();
  layoutPopups();
});
// 팝업에서 바로 처리(설문 응답·업무 제출) → 메인 렌더러가 Firestore 에 기록
ipcMain.handle('popup:action', (_e, action) => {
  if (!mainWin) return { ok: false, error: '메신저가 준비되지 않았습니다.' };
  return new Promise((resolve) => {
    const reqId = crypto.randomBytes(8).toString('hex');
    const onResult = (_ev, res) => {
      if (res.reqId !== reqId) return;
      ipcMain.removeListener('action-result', onResult);
      resolve(res);
    };
    ipcMain.on('action-result', onResult);
    mainWin.webContents.send('popup-action', { ...action, reqId });
    // 파일 제출은 업로드 시간이 걸리므로 3분까지 기다린다
    setTimeout(() => { ipcMain.removeListener('action-result', onResult); resolve({ ok: false, error: '응답 시간이 초과되었습니다.' }); }, action?.file ? 180000 : 20000);
  });
});
ipcMain.on('popup:ack', (_e, item) => mainWin?.webContents.send('popup-ack', item));
ipcMain.on('badge', (_e, count) => {
  tray?.setToolTip(count > 0 ? `KIS 메신저 - 읽지 않은 알림 ${count}건` : 'KIS 메신저');
  if (process.platform === 'win32' && mainWin) {
    mainWin.setOverlayIcon(null, '');
  }
});
ipcMain.on('auth:need-login', () => showMain());
// alert/confirm 뒤 키보드 입력이 안 되는 Windows 문제: 창 포커스를 한 번 놓았다가 다시 잡는다
ipcMain.on('win:refocus', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w || w.isDestroyed()) return;
  w.blur();
  w.focus();
  w.webContents.focus();
});
// 대화방 붙여넣기: 브라우저가 이미지 데이터를 주지 않을 때 시스템 클립보드의 이미지를 PNG로
ipcMain.handle('clipboard:image', () => {
  const img = clipboard.readImage();
  return img.isEmpty() ? null : new Uint8Array(img.toPNG());
});

// ── 웹앱 바로가기 창 ───────────────────────────────────
// 웹앱 페이지를 메신저 창으로 연다 (방과후 강좌 신청, 출석부·출근부, 결재 등). 로그인은 메신저 계정을 이어받는다.
let webWin = null;
ipcMain.handle('web:token', async (_e, { appUrl, idToken }) => {
  const res = await fetch(`${appUrl.replace(/\/$/, '')}/api/messenger/token`, { method: 'POST', headers: { Authorization: `Bearer ${idToken}` } });
  return res.json();
});
// ── 쪽지 첨부파일 (웹앱 API 경유, Google Drive 중앙 저장소) ──
ipcMain.handle('file:upload', async (_e, { appUrl, idToken, name, type, data }) => {
  const form = new FormData();
  form.append('file', new Blob([Buffer.from(data)], { type: type || 'application/octet-stream' }), name);
  const res = await fetch(`${appUrl.replace(/\/$/, '')}/api/messenger/files`, { method: 'POST', headers: { Authorization: `Bearer ${idToken}` }, body: form });
  return res.json();
});
ipcMain.handle('file:download', async (e, { appUrl, idToken, id, name }) => {
  const res = await fetch(`${appUrl.replace(/\/$/, '')}/api/messenger/files?id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${idToken}` } });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    return { success: false, error: j.error || `다운로드 실패 (${res.status})` };
  }
  const win = BrowserWindow.fromWebContents(e.sender);
  const { canceled, filePath } = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), name) });
  if (canceled || !filePath) return { success: false, canceled: true };
  require('fs').writeFileSync(filePath, Buffer.from(await res.arrayBuffer()));
  shell.showItemInFolder(filePath);
  return { success: true, filePath };
});

ipcMain.on('web:open', (_e, url) => {
  if (!/^https?:\/\//.test(url)) return;
  const origin = new URL(url).origin;
  if (!webWin || webWin.isDestroyed()) {
    webWin = new BrowserWindow({
      width: 1200,
      height: 860,
      title: 'KIS 웹앱',
      icon: ICON,
      autoHideMenuBar: true,
      webPreferences: { partition: 'persist:kisweb', contextIsolation: true, nodeIntegration: false },
    });
    // 같은 웹앱 안의 새 창(인쇄 미리보기 등)은 허용, 외부 링크는 기본 브라우저로
    webWin.webContents.setWindowOpenHandler(({ url: u }) => {
      try {
        if (new URL(u).origin === origin || u === 'about:blank') return { action: 'allow' };
      } catch {}
      shell.openExternal(u);
      return { action: 'deny' };
    });
  }
  webWin.loadURL(url);
  webWin.show();
  webWin.focus();
});
ipcMain.on('open-external', (_e, url) => {
  if (/^https?:\/\//.test(url)) shell.openExternal(url);
});

app.on('second-instance', () => showMain());
app.whenReady().then(() => {
  // 처음 실행할 때만 자동 실행을 켠다 (이후엔 트레이 메뉴의 사용자 선택을 따름)
  const flag = path.join(app.getPath('userData'), 'autostart-initialized');
  if (!require('fs').existsSync(flag)) {
    setAutoStart(true);
    require('fs').writeFileSync(flag, '1');
  }
  createMainWindow();
  createTray();
  initUpdater({
    beforeQuit: () => { quitting = true; },
    getWindow: () => (mainWin && mainWin.isVisible() ? mainWin : null),
    onStatus: () => refreshTrayMenu(),
  });
  // 자동 실행(--hidden)이면 창을 숨긴 채 트레이로 시작. 로그인이 필요하면 렌더러가 창을 띄운다.
  if (process.argv.includes('--hidden')) mainWin.hide();
});
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', (e) => e.preventDefault());
