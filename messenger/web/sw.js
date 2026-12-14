// KIS 메신저(휴대폰) 서비스워커 — 범위: /messenger/
//   · 웹 푸시 수신 → 휴대폰 알림 표시, 알림을 누르면 메신저를 열고 해당 대화방·알림으로 이동
//   · 화면 파일은 항상 최신을 먼저 받고(network-first), 인터넷이 끊기면 저장해 둔 것을 쓴다
// 빌드 표시는 scripts/sync-messenger-web.mjs 가 파일 내용으로 바꿔 넣는다 (내용이 바뀌면 새 서비스워커 설치)
const BUILD = '__BUILD__';
const CACHE = `kis-messenger-${BUILD}`;
const SHELL = ['index.html', 'styles.css', 'mobile.css', 'app.js', 'config.js', 'icons.js', 'org-groups.js', 'room-groups.js', 'global-search.js', 'popup.html',
  'platform-web.js', 'web-popups.js', 'web-view.js', 'web-sheet.js', 'web-login.js', 'web-install.js', 'web-push.js', 'web-mobile.js',
  'assets/logo.png', 'icons/icon-192.png', 'icons/badge-96.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('kis-messenger-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith('/messenger/')) return;
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      // 주소 뒤에 값이 붙은 요청(popup.html?data=… 등)은 저장하지 않는다 (저장소가 끝없이 커지지 않게)
      if (res.ok && res.type === 'basic' && !url.search) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch (e) {
      const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (hit) return hit;
      if (req.mode === 'navigate') return (await caches.match('index.html')) || Response.error();
      throw e;
    }
  })());
});

// 사파리(아이폰·맥)는 푸시를 받을 때마다 알림을 꼭 보여야 한다 (안 보이면 구독이 끊길 수 있음)
const mustShow = () => {
  const ua = self.navigator.userAgent || '';
  return /iPhone|iPad|iPod|Macintosh/.test(ua) && !/Chrome|Chromium|CriOS|Firefox|FxiOS|Edg/.test(ua);
};

// ── 앱 아이콘 숫자 ──
// 앱이 열려 있을 때 알려 준 숫자(읽지 않은 대화방 + 알림)와 대화방 목록에, 그 뒤 푸시로 온 새 대화방·알림을 더한다.
// (서비스워커는 언제든 꺼졌다 켜지므로 Cache 저장소에 둔다)
const STATE_CACHE = 'kis-msgr-state';
const BADGE_KEY = 'badge-state';
async function loadBadge() {
  try {
    const r = await (await caches.open(STATE_CACHE)).match(BADGE_KEY);
    if (r) return await r.json();
  } catch {}
  return { count: 0, rooms: [], items: [] };
}
async function saveBadge(s) {
  try { await (await caches.open(STATE_CACHE)).put(BADGE_KEY, new Response(JSON.stringify(s))); } catch {}
}
async function setBadge(n) {
  try { await (n > 0 ? self.navigator.setAppBadge?.(n) : self.navigator.clearAppBadge?.()); } catch {}
}
self.addEventListener('message', (event) => {
  const d = event.data;
  if (d?.type !== 'kis-badge') return;
  const rooms = Array.isArray(d.rooms) ? d.rooms.filter((x) => typeof x === 'string').slice(0, 500) : [];
  // off: 설정에서 '앱 아이콘에 숫자 표시'를 끔 → 푸시가 와도 숫자를 올리지 않는다
  event.waitUntil(saveBadge({ count: d.off ? 0 : Math.max(0, Number(d.count) || 0), rooms, items: [], off: !!d.off }).then(() => (d.off ? setBadge(0) : null)));
});
async function countPush(nav) {
  if (!nav) return;
  const s = await loadBadge();
  if (s.off) return;
  if (nav.type === 'chat' && nav.roomId) {
    if (s.rooms.includes(nav.roomId)) return;
    s.rooms.push(nav.roomId);
  } else if (nav.id) {
    if (s.items.includes(nav.id)) return;
    s.items = [...s.items, nav.id].slice(-300);
  } else return;
  s.count += 1;
  await saveBadge(s);
  await setBadge(s.count);
}

self.addEventListener('push', (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch { p = { title: 'KIS 메신저', body: event.data?.text() || '' }; }
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const visible = wins.some((c) => c.visibilityState === 'visible' && new URL(c.url).pathname.startsWith('/messenger/'));
    // 메신저가 화면에 떠 있으면 앱이 숫자를 맞추고 위쪽 알림 카드를 띄우므로 휴대폰 알림은 생략
    if (!visible) await countPush(p.nav);
    if (visible && !mustShow()) return;
    const tag = p.tag || undefined;
    await self.registration.showNotification(p.title || 'KIS 메신저', {
      body: p.body || '',
      tag,
      renotify: !!tag,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      timestamp: p.ts || Date.now(),
      silent: !!p.silent, // 설정: 소리·진동 없이 / 방해 금지 시간
      data: { nav: p.nav || null },
    });
    if (visible && tag) {
      const shown = await self.registration.getNotifications({ tag });
      shown.forEach((n) => n.close());
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const nav = event.notification.data?.nav || null;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((c) => new URL(c.url).pathname.startsWith('/messenger/'));
    if (w) {
      try { await w.focus(); } catch {}
      if (nav) w.postMessage({ type: 'kis-nav', nav });
      return;
    }
    await self.clients.openWindow('index.html' + (nav ? '#nav=' + encodeURIComponent(JSON.stringify(nav)) : ''));
  })());
});
