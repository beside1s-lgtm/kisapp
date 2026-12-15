// KIS 메신저 — 웹(휴대폰) 실행 어댑터
// 데스크톱(Electron)은 preload.js 가 window.kis 를 만든다. 웹앱 주소(/messenger)에서 열면 이 파일이
// 같은 모양의 window.kis 를 만들어 renderer(app.js·popup.html)를 수정 없이 그대로 쓰게 한다.
//   팝업 창        → 화면 위쪽 알림 카드(iframe, popup.html 그대로)   web-popups.js
//   웹앱 창        → 메신저 안의 웹앱 보기(iframe)                      web-view.js
//   로그인         → 웹앱 계정 연결(/messenger-link?mode=web) · PC 연결 코드   web-login.js
//   알림           → 서비스워커 웹 푸시(앱을 닫아도 도착)               web-push.js
//   터치·화면 크기 → 길게 누르기 메뉴, 뒤로 가기, 키보드 높이            web-mobile.js
import { createPopups } from './web-popups.js';
import { createWebView } from './web-view.js';
import { initLoginUi } from './web-login.js';
import { createPush } from './web-push.js';
import { initMobileUi } from './web-mobile.js';
import { initExitButton } from './web-exit.js';
import { initInstallPrompt } from './web-install.js';

const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const android = /Android/.test(ua);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const touch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const mobile = ios || android || (touch && Math.min(screen.width, screen.height) < 820);

const root = document.documentElement;
root.classList.add('kis-web');
if (mobile) root.classList.add('kis-mobile');
if (touch) root.classList.add('kis-touch');
if (ios) root.classList.add('kis-ios');
if (standalone) root.classList.add('kis-standalone');

const LOGIN_STATE_KEY = 'kis_msgr_login_state';
const randomHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');

// 웹앱 계정 연결(/messenger-link?mode=web)에서 돌아올 때: #login=<커스텀 토큰>&state=<요청 때 만든 값>
// (휴대폰 알림을 눌러 열 때는 #nav=<이동할 곳> — 이미 열린 화면에서 주소만 바뀌어도 처리)
let pendingToken = null;
let pendingNav = null;
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  const token = h.get('login');
  const nav = h.get('nav');
  if (!token && !nav) return;
  // 토큰이 주소창·방문 기록에 남지 않도록 바로 지운다
  history.replaceState(history.state, '', location.pathname + location.search);
  if (token) {
    const ok = h.get('state') && h.get('state') === sessionStorage.getItem(LOGIN_STATE_KEY);
    sessionStorage.removeItem(LOGIN_STATE_KEY);
    if (!ok) console.warn('로그인 요청 정보가 맞지 않아 무시합니다.');
    else if (window.kis) window.kis.loginWithToken(token);
    else pendingToken = token;
  }
  if (nav) {
    try {
      const p = JSON.parse(nav);
      if (window.kis) navigate(p);
      else pendingNav = p;
    } catch {}
  }
}
readHash();
window.addEventListener('hashchange', readHash);

const listeners = { navigate: [], popupAck: [], popupAction: null, loginToken: null };
let authBridge = null; // app.js 가 로그인 후 넘겨주는 { email, name, getIdToken }
let appIsReady = false;

function navigate(p) {
  if (!p) return;
  if (!appIsReady) { pendingNav = p; return; }
  listeners.navigate.forEach((cb) => { try { cb(p); } catch (e) { console.warn(e); } });
}

const popups = createPopups({
  onAction: async (action) => {
    if (!listeners.popupAction) return { ok: false, error: '메신저가 준비되지 않았습니다.' };
    try { return { ok: true, ...(await listeners.popupAction(action)) }; } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  },
  onOpen: (item) => navigate(item),
  onAck: (item) => listeners.popupAck.forEach((cb) => cb(item)),
});
const view = createWebView({ ios });
const push = createPush({ ios, android, standalone, getAuth: () => authBridge, onNavigate: navigate });

async function apiJson(res) {
  const j = await res.json().catch(() => ({}));
  if (!res.ok && j.success === undefined) j.success = false;
  if (!res.ok && !j.error) j.error = `요청 실패 (${res.status})`;
  return j;
}

window.kis = {
  isWeb: true,
  isPackaged: true,
  touch, mobile, ios, android, standalone,
  appUrl: location.origin,

  // ── 로그인 ──
  startLogin: () => {
    const state = randomHex(16);
    sessionStorage.setItem(LOGIN_STATE_KEY, state);
    location.href = `/messenger-link?mode=web&state=${state}`;
    return new Promise(() => {}); // 페이지가 넘어가므로 끝나지 않는다
  },
  onLoginToken: (cb) => {
    listeners.loginToken = cb;
    if (pendingToken) { const t = pendingToken; pendingToken = null; cb(t); }
  },
  loginWithToken: (t) => (listeners.loginToken ? listeners.loginToken(t) : (pendingToken = t)),
  needLogin: () => {},
  setAuthBridge: (b) => {
    authBridge = b;
    if (!b) { appIsReady = false; popups.closeAll(); view.close(); }
    push.onAuthChanged();
    installPrompt.onAuthChanged(!!b);
  },
  beforeLogout: () => push.unregisterDevice(),
  appReady: () => {
    appIsReady = true;
    const p = pendingNav;
    pendingNav = null;
    if (p) setTimeout(() => navigate(p), 300);
  },

  // ── 팝업(화면 위 알림 카드) ──
  showPopup: (item) => {
    if (document.visibilityState === 'visible') popups.show(item);
    else push.notifyLocal(item); // 앱이 뒤로 가 있으면 휴대폰 알림으로
  },
  onPopupAction: (cb) => { listeners.popupAction = cb; },
  onNavigate: (cb) => listeners.navigate.push(cb),
  onPopupAck: (cb) => listeners.popupAck.push(cb),

  // ── 웹앱·외부 링크 ──
  getWebToken: async (_appUrl, idToken) => apiJson(await fetch('/api/messenger/token', { method: 'POST', headers: { Authorization: `Bearer ${idToken}` } })),
  openWeb: (url) => view.open(url),
  openExternal: (url) => view.openExternal(url),

  // ── 파일 (웹앱 API: Google Drive 'KIS 메신저 파일') ──
  uploadFile: async ({ idToken, name, type, data }) => {
    const form = new FormData();
    form.append('file', new Blob([data], { type: type || 'application/octet-stream' }), name);
    return apiJson(await fetch('/api/messenger/files', { method: 'POST', headers: { Authorization: `Bearer ${idToken}` }, body: form }));
  },
  downloadFile: async ({ idToken, id, name }) => {
    const res = await fetch(`/api/messenger/files?id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${idToken}` } });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      return { success: false, error: j.error || `다운로드 실패 (${res.status})` };
    }
    const blob = await res.blob();
    return view.saveFile(blob, name);
  },

  // 앱 아이콘 숫자는 web-push.js 가 '읽지 않은 대화방 + 알림' 으로 맞춘다 (app.js 는 알림 수만 넘김)
  setBadge: () => {},
};

// popup.html(iframe)이 부모 창의 이 연결 함수로 window.kis 를 받는다
window.__kisPopupBridge = (win) => popups.bridgeFor(win);

initLoginUi({ ios, android, standalone });
const installPrompt = initInstallPrompt({ ios, android, standalone });
initMobileUi({ mobile, view });
push.init();
if (mobile || standalone) initExitButton({ ios, standalone });
