// KIS 메신저 자동 업데이트 (electron-updater, generic provider)
// - 업데이트 서버: 웹앱 /api/messenger/update/<파일> → Firebase Storage messenger-updates/<파일>
// - 시작 15초 후 + 4시간마다 확인, 새 버전은 백그라운드로 받아 두고 재시작 여부를 묻는다.
// - '나중에'를 고르면 메신저를 종료할 때 자동 설치된다.
const { app, dialog } = require('electron');

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

let autoUpdater = null;
let hooks = { beforeQuit: () => {}, getWindow: () => null };
let manualCheck = false; // 트레이 '업데이트 확인'으로 직접 확인한 경우에만 결과 안내
let downloadedVersion = null;
let status = '';

function setStatus(s) {
  status = s;
  hooks.onStatus?.(s);
}

function initUpdater(opts = {}) {
  hooks = { ...hooks, ...opts };
  if (!app.isPackaged) return; // 개발 실행(npm start)에서는 업데이트하지 않음
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (err) {
    console.error('[updater] electron-updater 로드 실패:', err);
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => setStatus('업데이트 확인 중…'));
  autoUpdater.on('update-not-available', () => {
    setStatus('');
    if (manualCheck) {
      manualCheck = false;
      dialog.showMessageBox(hooks.getWindow() || undefined, {
        type: 'info', title: 'KIS 메신저', message: `최신 버전을 사용 중입니다. (v${app.getVersion()})`,
      });
    }
  });
  autoUpdater.on('update-available', (info) => setStatus(`새 버전 v${info.version} 받는 중…`));
  autoUpdater.on('download-progress', (p) => setStatus(`새 버전 받는 중… ${Math.round(p.percent || 0)}%`));
  autoUpdater.on('error', (err) => {
    console.error('[updater] 오류:', err);
    setStatus('');
    if (manualCheck) {
      manualCheck = false;
      dialog.showMessageBox(hooks.getWindow() || undefined, {
        type: 'warning', title: 'KIS 메신저', message: '업데이트를 확인하지 못했습니다.', detail: String(err?.message || err),
      });
    }
  });
  autoUpdater.on('update-downloaded', async (info) => {
    manualCheck = false;
    downloadedVersion = info.version;
    setStatus(`v${info.version} 설치 대기 (재시작 시 적용)`);
    const { response } = await dialog.showMessageBox(hooks.getWindow() || undefined, {
      type: 'info',
      title: 'KIS 메신저 업데이트',
      message: `새 버전(v${info.version})이 준비되었습니다.`,
      detail: '지금 다시 시작하면 바로 적용됩니다. [나중에]를 누르면 메신저를 종료할 때 자동으로 설치됩니다.',
      buttons: ['지금 다시 시작', '나중에'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) installNow();
  });

  setTimeout(() => check(false), 15 * 1000);
  setInterval(() => check(false), CHECK_INTERVAL_MS);
}

function check(manual) {
  if (!autoUpdater) {
    if (manual) {
      dialog.showMessageBox(hooks.getWindow() || undefined, {
        type: 'info', title: 'KIS 메신저', message: '개발 실행에서는 자동 업데이트를 사용하지 않습니다.',
      });
    }
    return;
  }
  if (downloadedVersion) {
    if (manual) installNow();
    return;
  }
  manualCheck = manual;
  autoUpdater.checkForUpdates().catch((err) => console.error('[updater] 확인 실패:', err));
}

function installNow() {
  if (!autoUpdater) return;
  hooks.beforeQuit();
  setImmediate(() => autoUpdater.quitAndInstall(true, true)); // 조용히 설치 후 자동 재실행
}

module.exports = {
  initUpdater,
  checkForUpdates: () => check(true),
  getUpdateStatus: () => status,
  hasDownloadedUpdate: () => !!downloadedVersion,
};
