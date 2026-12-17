// 휴대폰 알림 (웹 푸시)
//   · 서비스워커(sw.js)를 등록하고, 알림을 허용하면 이 기기를 서버(/api/messenger/push)에 등록한다
//   · 새 대화·알림함 항목이 생기면 서버(Cloud Functions messengerPush*)가 등록된 기기로 푸시를 보낸다
//   · 앱이 화면에 떠 있을 때는 서비스워커가 알림을 생략하고, 앱이 화면 위쪽 알림 카드를 띄운다
//   · 설정: 알림 켜기·테스트, PC 메신저를 켜 둔 동안 휴대폰 알림 끄기, 로그아웃
import { openSheet } from './web-sheet.js';
import { installGuideHtml, bindInstall } from './web-install.js';
import { loadPrefs, serverPrefs, prefsHtml, bindPrefs } from './web-notify-settings.js';
import { LANGS, getLang, setLang } from './i18n.js';

const DEVICE_KEY = 'kis_msgr_device';
const REG_KEY = 'kis_msgr_push_reg';
const PCMUTE_KEY = 'kis_msgr_pcmute';
const BANNER_KEY = 'kis_msgr_banner_until';

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
function deviceId() {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!/^[a-f0-9]{32}$/.test(id || '')) {
    id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

export function createPush({ ios, android, standalone, getAuth, onNavigate }) {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const platform = ios ? 'ios' : android ? 'android' : 'web';
  let swReg = null;
  let applyBadge = null; // 앱 아이콘 숫자 다시 맞추기 (설정 바꿀 때)

  function status() {
    if (!supported) return ios && !standalone ? 'ios-browser' : 'unsupported';
    return Notification.permission; // 'default' | 'granted' | 'denied'
  }

  async function authHeader() {
    const a = getAuth();
    const t = a ? await a.getIdToken() : null;
    if (!t) throw new Error('로그인이 필요합니다.');
    return { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' };
  }

  async function api(method, body) {
    const res = await fetch('/api/messenger/push', { method, headers: await authHeader(), body: JSON.stringify(body || {}) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.success) throw new Error(j.error || `요청 실패 (${res.status})`);
    return j;
  }

  // ── 구독·기기 등록 ──
  async function subscribe() {
    const reg = swReg || (await navigator.serviceWorker.ready);
    const kr = await fetch('/api/messenger/push', { cache: 'no-store' });
    const { publicKey } = await kr.json();
    if (!publicKey) throw new Error('알림 서버 키를 받지 못했습니다.');
    let sub = await reg.pushManager.getSubscription();
    const cur = sub?.options?.applicationServerKey;
    if (sub && cur && b64url(cur) !== publicKey) { await sub.unsubscribe().catch(() => {}); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64url(publicKey) });
    return sub;
  }
  async function registerDevice(force = false) {
    const a = getAuth();
    if (!a || status() !== 'granted') return;
    const sub = await subscribe();
    const pcMute = localStorage.getItem(PCMUTE_KEY) === '1';
    const prefs = serverPrefs();
    const tz = -new Date().getTimezoneOffset(); // 방해 금지 시간을 이 휴대폰 시각으로 계산
    const sig = JSON.stringify([pcMute, prefs, tz]);
    const prev = JSON.parse(localStorage.getItem(REG_KEY) || 'null');
    // 같은 계정·같은 구독·같은 설정이면 하루에 한 번만 다시 알린다 (기기 정보 갱신)
    if (!force && prev && prev.email === a.email && prev.endpoint === sub.endpoint && prev.sig === sig && Date.now() - prev.at < 24 * 3600 * 1000) return;
    await api('POST', { deviceId: deviceId(), subscription: sub.toJSON(), platform, pcMute, prefs, tz });
    localStorage.setItem(REG_KEY, JSON.stringify({ email: a.email, endpoint: sub.endpoint, sig, at: Date.now() }));
  }
  async function unregisterDevice() {
    try {
      if (getAuth()) await withTimeout(api('DELETE', { deviceId: deviceId() }), 4000);
    } catch (e) { console.warn('알림 기기 해제 실패:', e); }
    try {
      const sub = await (swReg || (await withTimeout(navigator.serviceWorker.ready, 2000)))?.pushManager.getSubscription();
      await sub?.unsubscribe();
    } catch {}
    localStorage.removeItem(REG_KEY);
  }

  async function enable() {
    if (status() === 'ios-browser') return showInstall();
    if (!supported) return alert('이 브라우저는 알림을 지원하지 않습니다.');
    const p = await Notification.requestPermission();
    if (p !== 'granted') {
      renderBanner();
      if (p === 'denied') alert('알림이 차단되었습니다. 휴대폰 설정에서 이 앱(또는 브라우저)의 알림을 허용해 주세요.');
      return false;
    }
    try {
      await registerDevice(true);
      renderBanner();
      return true;
    } catch (e) {
      alert('알림을 켜지 못했습니다: ' + (e.message || e));
      return false;
    }
  }

  // 이 기기가 지금 계정으로 서버 푸시에 등록돼 있는지
  const pushRegistered = () => {
    const prev = JSON.parse(localStorage.getItem(REG_KEY) || 'null');
    return !!prev && prev.email === getAuth()?.email;
  };

  // ── 앱이 뒤에 있을 때 앱이 직접 띄우는 알림 ──
  // 새 대화·알림함 항목은 서버 푸시로 오므로(등록된 기기) 여기서는 앱 안에서만 생기는 재알림만 띄운다 (두 번 울리지 않게)
  async function notifyLocal(item) {
    if (status() !== 'granted' || !item) return;
    if (pushRegistered() && (item.type === 'chat' || item.src === 'inbox')) return;
    const reg = swReg || (await navigator.serviceWorker.getRegistration());
    if (!reg) return;
    const chat = item.type === 'chat';
    const tag = chat ? `chat-${item.roomId}` : item.group ? `grp-${item.group}` : `inbox-${item.id || Date.now()}`;
    const nav = chat ? { type: 'chat', roomId: item.roomId } : { type: item.type, id: item.id || null, link: item.link || null, ids: item.ids || null };
    const title = chat ? item.title : (item.title || 'KIS 메신저');
    const body = chat ? `${item.fromName ? item.fromName + ': ' : ''}${item.body || ''}` : `${item.fromName ? item.fromName + ': ' : ''}${item.body || ''}`;
    reg.showNotification(String(title).slice(0, 120), { body: body.slice(0, 300), tag, renotify: true, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', data: { nav } }).catch(() => {});
  }

  // ── 위쪽 안내 띠 (알림 켜기·설치 안내) ──
  let banner = null;
  function renderBanner() {
    const st = status();
    const until = Number(localStorage.getItem(BANNER_KEY) || 0);
    const main = document.getElementById('main');
    const show = getAuth() && main && Date.now() > until && ['ios-browser', 'default', 'denied'].includes(st);
    if (!show) { banner?.remove(); banner = null; return; }
    if (!banner) {
      banner = document.createElement('div');
      banner.className = 'kis-banner';
      main.querySelector('.top')?.after(banner);
    }
    const msg = {
      'ios-browser': '아이폰은 <b>홈 화면에 추가</b>한 KIS 메신저 앱에서 알림을 받을 수 있습니다.',
      default: '새 메시지·결재·업무 요청을 <b>휴대폰 알림</b>으로 받으려면 알림을 켜 주세요.',
      denied: '알림이 꺼져 있습니다. 휴대폰 <b>설정 → 알림</b>에서 이 앱(브라우저)의 알림을 허용해 주세요.',
    }[st];
    const act = st === 'ios-browser' ? '설치 방법' : st === 'default' ? '알림 켜기' : '';
    banner.innerHTML = `<span class="kb-text">${msg}</span>${act ? `<button type="button" class="kb-act primary small">${act}</button>` : ''}<button type="button" class="kb-later ghost small">나중에</button>`;
    banner.querySelector('.kb-act')?.addEventListener('click', () => enable());
    banner.querySelector('.kb-later').onclick = () => {
      localStorage.setItem(BANNER_KEY, String(Date.now() + 3 * 24 * 3600 * 1000));
      renderBanner();
    };
  }

  function showInstall() {
    const el = openSheet({ title: '홈 화면에 추가', html: installGuideHtml({ ios, android }), actions: [{ label: '닫기' }] });
    bindInstall(el);
  }

  // ── 설정 ──
  function openSettings() {
    const a = getAuth();
    const st = status();
    const stText = {
      granted: '<b class="ok">켜짐</b> — 앱을 닫아도 새 메시지·업무 요청이 휴대폰 알림으로 옵니다.',
      default: '<b>꺼짐</b> — 아래 [알림 켜기]를 누르세요.',
      denied: '<b class="bad">차단됨</b> — 휴대폰 설정 → 알림에서 허용해 주세요.',
      'ios-browser': '<b>설치 필요</b> — 아이폰은 홈 화면에 추가한 앱에서만 알림을 받을 수 있습니다.',
      unsupported: '<b>지원 안 함</b> — 이 브라우저는 알림을 받을 수 없습니다.',
    }[st];
    const pcMute = localStorage.getItem(PCMUTE_KEY) === '1';
    const html = `
      <div class="set-sec"><div class="set-h">휴대폰 알림</div><div class="set-v">${stText}</div></div>
      ${prefsHtml(loadPrefs(), { ios, granted: st === 'granted', pcMute })}
      <div class="set-sec"><div class="set-h">언어</div>
        <select id="setLang" aria-label="화면 언어">${LANGS.map(([v, l]) => `<option value="${v}" data-noi18n ${v === getLang() ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${standalone ? '' : installGuideHtml({ ios, android })}
      <div class="set-sec muted small">${a ? `${a.name || ''} (${a.email})` : ''} · KIS 메신저 휴대폰</div>`;
    const actions = [];
    if (st === 'granted') {
      actions.push({
        label: '알림 테스트', keepOpen: true,
        onClick: async (e) => {
          const b = e.target.closest('.ks-btn');
          b.disabled = true;
          b.textContent = '보내는 중…';
          try {
            await registerDevice(true);
            await api('POST', { action: 'test' });
            b.textContent = '보냈습니다 (알림함 확인)';
          } catch (err) {
            b.textContent = '알림 테스트';
            b.disabled = false;
            alert('테스트 알림을 보내지 못했습니다: ' + (err.message || err));
          }
        },
      });
    } else if (st === 'default' || st === 'ios-browser') {
      actions.push({ label: st === 'ios-browser' ? '설치 방법' : '알림 켜기', kind: 'primary', onClick: () => { enable(); } });
    }
    actions.push({ label: '로그아웃', kind: 'danger', onClick: () => { if (confirm('이 휴대폰에서 로그아웃할까요?\n로그아웃하면 이 휴대폰으로 알림이 오지 않습니다.')) document.getElementById('btnLogout').click(); } });
    actions.push({ label: '닫기' });
    const el = openSheet({ title: '설정', html, actions });
    bindInstall(el);
    // 알림 세부 설정: 바꿀 때마다 이 기기에 저장하고, 잠시 뒤 서버 기기 정보에 한 번에 반영
    const saved = el.querySelector('.np-saved');
    let timer = null;
    const sync = () => {
      clearTimeout(timer);
      if (st !== 'granted') { if (saved) saved.textContent = '저장했습니다. 알림을 켜면 적용됩니다.'; return; }
      if (saved) saved.textContent = '저장하는 중…';
      timer = setTimeout(async () => {
        try { await registerDevice(true); if (saved) saved.textContent = '저장했습니다.'; }
        catch (err) { if (saved) saved.textContent = '저장하지 못했습니다: ' + (err.message || err); }
      }, 700);
    };
    bindPrefs(el, { onChange: (_p, k) => (k === 'badge' ? applyBadge?.() : sync()) });
    el.querySelector('#setLang')?.addEventListener('change', (e) => setLang(e.target.value)); // 화면 언어 (이 휴대폰에만)
    el.querySelector('#setPcMute')?.addEventListener('change', (e) => {
      localStorage.setItem(PCMUTE_KEY, e.target.checked ? '1' : '0');
      sync();
    });
  }

  // 상단바 설정 버튼 (휴대폰 화면)
  function addSettingsButton() {
    if (document.getElementById('btnWebSettings')) return;
    const b = document.createElement('button');
    b.id = 'btnWebSettings';
    b.className = 'ghost small';
    b.title = '설정';
    b.setAttribute('aria-label', '설정');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>';
    b.onclick = openSettings;
    document.getElementById('btnLogout')?.before(b);
  }

  // 앱 아이콘 숫자: 읽지 않은 대화방 + 읽지 않은 쪽지 + 읽지 않은 알림.
  // 서비스워커에도 알려 두면, 앱이 닫혀 있을 때 오는 푸시마다 서비스워커가 이어서 센다 (sw.js kis-badge)
  function startBadgeSync() {
    const els = ['bRooms', 'bNotes', 'bInbox'].map((id) => document.getElementById(id)).filter(Boolean);
    const apply = () => {
      if (!getAuth()) return;
      if (!loadPrefs().badge) {
        // 설정에서 '앱 아이콘에 읽지 않은 수 표시'를 끔
        try { navigator.clearAppBadge?.()?.catch?.(() => {}); } catch {}
        navigator.serviceWorker?.controller?.postMessage({ type: 'kis-badge', count: 0, rooms: [], off: true });
        return;
      }
      const n = els.reduce((s, el) => s + (Number(el.textContent) || 0), 0);
      try { n > 0 ? navigator.setAppBadge?.(n)?.catch?.(() => {}) : navigator.clearAppBadge?.()?.catch?.(() => {}); } catch {}
      const rooms = [...document.querySelectorAll('#roomList .room-item.unread')].map((el) => el.dataset.id).filter(Boolean);
      navigator.serviceWorker?.controller?.postMessage({ type: 'kis-badge', count: n, rooms });
    };
    applyBadge = apply;
    const mo = new MutationObserver(apply);
    els.forEach((el) => mo.observe(el, { childList: true, characterData: true, subtree: true }));
    // 다시 열었을 때: 그동안 PC에서 읽은 것까지 반영된 숫자로 (실시간 목록이 새로 받아질 시간을 두고)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') { apply(); setTimeout(apply, 3000); }
    });
  }

  function init() {
    addSettingsButton();
    startBadgeSync();
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').then((r) => { swReg = r; }).catch((e) => console.warn('서비스워커 등록 실패:', e));
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data?.type === 'kis-nav') onNavigate(e.data.nav);
    });
    // 앱을 다시 열면 이미 본 휴대폰 알림은 알림 센터에서 지운다
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      (swReg ? Promise.resolve(swReg) : navigator.serviceWorker.getRegistration())
        .then((r) => r?.getNotifications()).then((ns) => ns?.forEach((n) => n.close())).catch(() => {});
    });
  }

  return {
    init,
    status,
    enable,
    notifyLocal,
    unregisterDevice,
    // 로그인·로그아웃 때: 안내 띠를 다시 그리고, 알림이 허용돼 있으면 이 기기를 (다시) 등록
    onAuthChanged: () => {
      renderBanner();
      if (getAuth() && status() === 'granted') registerDevice().catch((e) => console.warn('알림 기기 등록 실패:', e));
    },
  };
}
