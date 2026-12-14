// 휴대폰 화면 동작
//   · 화면 높이: 키보드가 올라오면 보이는 영역(visualViewport)에 맞춰 입력창이 키보드 바로 위에 오게 한다
//   · 길게 누르기 → 조직도 메뉴 (데스크톱의 마우스 오른쪽 버튼 메뉴와 같은 기능)
//   · 휴대폰 뒤로 가기: 열린 화면(메뉴·선택 창·사진·대화 상자·웹앱 보기·대화방)을 하나씩 닫는다
//   · 대화방 위쪽의 초대·나가기·방 없애기는 ⋯ 메뉴로 모은다 (좁은 화면)
import { openSheet } from './web-sheet.js';

const $ = (id) => document.getElementById(id);

export function initMobileUi({ mobile, view }) {
  if (!mobile) return;
  fitViewport();
  longPressMenu();
  backButtonLayers(view);
  roomMoreMenu();
  $('orgTree')?.insertAdjacentHTML('beforebegin', '<div class="org-hint">이름을 누르면 선택, <b>길게 누르면</b> 쪽지·1:1 대화 메뉴가 열립니다.</div>');
  // 휴대폰 자판의 줄바꿈 키는 줄바꿈 (보내기는 전송 버튼) — PC용 'Enter 전송' 안내를 바꾼다
  if ($('msgInput')) $('msgInput').placeholder = '메시지 입력';
}

function roomMoreMenu() {
  const head = document.querySelector('.room-head');
  if (!head || $('btnRoomMore')) return;
  const b = document.createElement('button');
  b.id = 'btnRoomMore';
  b.type = 'button';
  b.className = 'ghost small';
  b.title = '대화방 메뉴';
  b.setAttribute('aria-label', '대화방 메뉴');
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';
  b.onclick = () => {
    const actions = [['btnRoomInvite', '대화 상대 초대'], ['btnRoomLeave', '대화방 나가기'], ['btnRoomDelete', '방 없애기 (모든 참여자에게서 삭제)']]
      .filter(([id]) => $(id) && !$(id).classList.contains('hidden'))
      .map(([id, label]) => ({ label, kind: id === 'btnRoomDelete' ? 'danger' : '', onClick: () => { setTimeout(() => $(id).click(), 200); } }));
    actions.push({ label: '닫기' });
    openSheet({ title: $('roomTitle')?.textContent || '대화방', sub: $('roomMembers')?.textContent || '', actions });
  };
  head.appendChild(b);
}

function fitViewport() {
  const root = document.documentElement;
  const vv = window.visualViewport;
  const apply = () => {
    const h = vv ? vv.height : window.innerHeight;
    root.style.setProperty('--app-h', `${Math.round(h)}px`);
    root.style.setProperty('--app-top', `${Math.max(0, Math.round(vv ? vv.offsetTop : 0))}px`);
    // 키보드가 올라와 있는지 (아래 탭 숨김 등에 사용)
    root.classList.toggle('kb-open', !!vv && window.innerHeight - h > 120);
  };
  apply();
  vv?.addEventListener('resize', apply);
  vv?.addEventListener('scroll', apply);
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', () => setTimeout(apply, 300));
}

function longPressMenu() {
  const SEL = '#orgTree .person, #orgTree .grp-head, #msgList .bubble, #roomList .room-item, #roomChips .room-chip';
  let timer = null, sx = 0, sy = 0, fired = false;
  const cancel = () => { clearTimeout(timer); timer = null; };
  document.addEventListener('touchstart', (e) => {
    fired = false;
    if (e.touches.length !== 1) return cancel();
    const t = e.target.closest(SEL);
    if (!t) return;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    cancel();
    timer = setTimeout(() => {
      timer = null;
      fired = true;
      navigator.vibrate?.(15);
      e.target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: sx, clientY: sy }));
    }, 480);
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!timer) return;
    const p = e.touches[0];
    if (Math.abs(p.clientX - sx) > 10 || Math.abs(p.clientY - sy) > 10) cancel();
  }, { passive: true });
  // 메뉴를 띄운 뒤 손을 떼면 생기는 클릭(체크박스 선택·메뉴 닫힘)을 막는다
  document.addEventListener('touchend', (e) => { cancel(); if (fired) { e.preventDefault(); fired = false; } }, { passive: false });
  document.addEventListener('touchcancel', cancel, { passive: true });
  // 안드로이드가 스스로 내는 길게 누르기 메뉴 이벤트는 막고, 위에서 만든 것만 쓴다 (메뉴 두 번 방지)
  document.addEventListener('contextmenu', (e) => {
    if (e.isTrusted && e.target.closest?.('#orgTree, #msgList .bubble, #roomList .room-item, #roomChips .room-chip')) { e.preventDefault(); e.stopPropagation(); }
  }, true);
}

function backButtonLayers(view) {
  // 위에 있는 것부터 (뒤로 가기 한 번에 맨 위 하나만 닫음)
  const layers = [
    { open: () => !!document.querySelector('.ctx-menu:not(.hidden)'), close: () => document.querySelector('.ctx-menu')?.classList.add('hidden') },
    { open: () => !!document.querySelector('.kis-sheet:not(.leaving)'), close: () => [...document.querySelectorAll('.kis-sheet:not(.leaving)')].pop()?.close?.() },
    { open: () => !!document.querySelector('.img-viewer'), close: () => document.querySelector('.img-viewer')?.click() },
    { open: () => !$('modal')?.classList.contains('hidden'), close: () => $('modalClose')?.click() },
    { open: () => view.isOpen(), close: () => view.close() },
    { open: () => !!$('msgSearchBar') && !$('msgSearchBar').classList.contains('hidden'), close: () => $('msgSearchClose')?.click() },
    { open: () => !$('roomView')?.classList.contains('hidden'), close: () => $('btnRoomBack')?.click() },
  ];
  const openCount = () => layers.reduce((n, l) => n + (l.open() ? 1 : 0), 0);
  // 방문 기록의 history.state.kisLayer = 그 기록까지 열려 있던 화면 수.
  // 앱 안 웹앱 화면(iframe)에서 페이지를 옮기면 그 기록도 사이에 쌓이므로, 몇 칸인지 세지 않고
  // kisLayer 값을 보며 한 칸씩 되돌린다 (웹앱 화면 안의 이동은 뒤로 가기로 웹앱 안에서 먼저 돌아간다)
  const curLayer = () => history.state?.kisLayer || 0;
  let depth = curLayer();
  let busy = false;    // 화면 버튼으로 닫아 기록을 되돌리는 중 (그동안의 popstate 는 무시)
  let closing = false; // 뒤로 가기로 화면을 닫는 중

  async function unwindTo(target) {
    busy = true;
    try {
      for (let i = 0; i < 40 && curLayer() > target; i++) {
        const moved = new Promise((r) => {
          const t = setTimeout(r, 350); // iframe 안 기록은 popstate 가 오지 않는다
          window.addEventListener('popstate', () => { clearTimeout(t); r(); }, { once: true });
        });
        history.back();
        await moved;
      }
    } finally {
      busy = false;
      depth = curLayer();
      sync(); // 그사이 열리거나 닫힌 화면에 다시 맞춘다
    }
  }
  function sync() {
    if (busy || closing) return;
    const n = openCount();
    if (n > depth) {
      while (depth < n) { depth++; history.pushState({ kisLayer: depth }, ''); }
    } else if (n < depth) {
      unwindTo(n);
    }
  }
  window.addEventListener('popstate', () => {
    if (busy) return;
    const now = curLayer();
    if (now >= depth) { depth = now; return; }
    depth = now;
    // 뒤로 가기: 기록에서 빠진 만큼 맨 위 화면부터 닫는다
    closing = true;
    try {
      for (let i = 0; i < 10 && openCount() > now; i++) {
        const top = layers.find((l) => l.open());
        if (!top) break;
        top.close();
      }
    } finally { closing = false; }
    // 닫히지 않았거나 여러 겹이 함께 닫혔으면 기록을 다시 맞춘다
    queueMicrotask(sync);
  });
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; sync(); });
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
}
