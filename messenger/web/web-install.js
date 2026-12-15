// 홈 화면에 추가(앱 설치) 안내
// 안드로이드 Chrome 은 설치 이벤트(beforeinstallprompt)로 [앱 설치] 버튼을 띄우고,
// 아이폰은 Safari 공유 메뉴에서만 설치할 수 있어 방법을 글로 안내한다.
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.querySelectorAll('.btn-install').forEach((b) => b.classList.remove('hidden'));
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  document.querySelectorAll('.btn-install').forEach((b) => b.classList.add('hidden'));
});

const SHARE_IC = '<svg class="ig-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="공유"><path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';

export function installGuideHtml({ ios, android }) {
  const steps = ios
    ? `<ol>
        <li><b>Safari</b>에서 이 주소를 엽니다. (카카오톡·네이버 앱 안의 브라우저에서는 설치할 수 없습니다)</li>
        <li>아래쪽 ${SHARE_IC} <b>공유</b> 버튼 → <b>홈 화면에 추가</b>를 누릅니다.</li>
        <li>홈 화면의 <b>KIS 메신저</b>를 열고 로그인합니다. 알림은 홈 화면 앱에서만 받을 수 있습니다.</li>
      </ol>`
    : `<ol>
        <li>${android ? '<b>Chrome</b>에서' : '브라우저에서'} 아래 <b>[앱 설치]</b>를 누르거나, 메뉴(⋮) → <b>앱 설치</b>(또는 <b>홈 화면에 추가</b>)를 누릅니다.</li>
        <li>홈 화면의 <b>KIS 메신저</b>를 열면 앱처럼 쓰고 알림도 받을 수 있습니다.</li>
      </ol>`;
  return `<div class="install-guide">
    <div class="ig-title">휴대폰에 앱으로 설치하기</div>
    ${steps}
    <button type="button" class="btn-install primary ${deferredPrompt ? '' : 'hidden'}">앱 설치</button>
  </div>`;
}

export function bindInstall(root) {
  root.querySelectorAll('.btn-install').forEach((b) => {
    b.onclick = async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice.catch(() => null);
      deferredPrompt = null;
      document.querySelectorAll('.btn-install').forEach((x) => x.classList.add('hidden'));
    };
  });
}

// ── 설치 안내 팝업 (PC 화면의 QR 로 처음 열었을 때 등) ──
// 카메라·카카오톡·네이버·구글 렌즈 등 앱 안의 브라우저(전체 화면)에서는 설치할 수 없으므로
// Chrome(안드로이드)·Safari(아이폰)로 다시 열도록 안내한다.
const UA = navigator.userAgent;
export const inAppBrowser = /; wv\)|KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|Line\/|GSA\/|DaumApps|DaumDevice|everytimeApp|Whale\/.*Mobile.*inapp/i.test(UA);
const isKakao = /KAKAOTALK/i.test(UA);

// 안드로이드: 같은 주소를 Chrome 앱으로 연다 (Chrome 이 없으면 기본 브라우저)
export function openInChrome(url) {
  const u = new URL(url, location.href);
  const fallback = encodeURIComponent(u.href);
  location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
}

const fmt = (c) => (c && c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c || '');

// code: 아직 쓰지 않은 연결 코드(아이폰·앱 안 브라우저) / onUseHere: [여기서 그냥 쓰기]
export function showInstallSheet({ ios, android, code = '', loggedIn = false, onUseHere } = {}) {
  const here = location.origin + location.pathname;
  const withCode = code ? `${here}?code=${code}` : here;
  let html;
  const actions = [];
  if (ios) {
    html = `${inAppBrowser ? `<p class="is-warn">지금 화면은 ${isKakao ? '카카오톡' : '앱'} 안의 브라우저라 설치할 수 없습니다. <b>Safari</b>로 열어 주세요.</p>` : ''}
      <ol class="is-steps">
        <li>${inAppBrowser ? '아래 버튼(또는 오른쪽 아래 메뉴 → <b>Safari로 열기</b>)으로 Safari에서 엽니다.' : '화면 아래 ' + SHARE_IC + ' <b>공유</b> 버튼을 누릅니다.'}</li>
        <li>${inAppBrowser ? 'Safari에서 ' + SHARE_IC + ' <b>공유</b> → ' : ''}<b>홈 화면에 추가</b>를 누릅니다.</li>
        <li>홈 화면의 <b>KIS 메신저</b> 아이콘으로 앱을 엽니다.</li>
        ${code ? `<li>앱에서 아래 연결 코드를 입력하면 로그인됩니다. 한 번 로그인하면 로그아웃하기 전까지 유지됩니다.</li>` : '<li>한 번 로그인하면 로그아웃하기 전까지 유지됩니다.</li>'}
      </ol>
      ${code ? `<div class="is-code" aria-label="연결 코드">${fmt(code)}</div><p class="is-note">코드는 PC 화면에 표시된 뒤 5분 동안 쓸 수 있습니다. 시간이 지나면 PC에서 새 코드를 받으세요.</p>` : ''}`;
    if (inAppBrowser && isKakao) actions.push({ label: 'Safari로 열기', kind: 'primary', onClick: () => { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(withCode); } });
  } else {
    if (inAppBrowser) {
      html = `<p class="is-warn">지금 화면은 앱 안의 브라우저라 앱을 설치할 수 없습니다.</p>
        <ol class="is-steps">
          <li>아래 <b>[Chrome에서 열기]</b>를 누릅니다.</li>
          <li>Chrome에서 로그인되면 <b>[앱 설치]</b>를 누릅니다.</li>
          <li>다음부터는 홈 화면의 <b>KIS 메신저</b> 아이콘으로 엽니다. 로그아웃하기 전까지 로그인이 유지됩니다.</li>
        </ol>`;
      actions.push({ label: 'Chrome에서 열기', kind: 'primary', onClick: () => openInChrome(withCode) });
    } else {
      html = `<p>${loggedIn ? '로그인되었습니다. ' : ''}앱으로 설치하면 홈 화면 아이콘으로 바로 열고, 메신저를 닫아 두어도 알림을 받을 수 있습니다.</p>
        <ol class="is-steps">
          <li>아래 <b>[앱 설치]</b>를 누릅니다. 버튼이 없으면 Chrome 메뉴(⋮) → <b>앱 설치</b>(또는 <b>홈 화면에 추가</b>)를 누릅니다.</li>
          <li>다음부터는 홈 화면의 <b>KIS 메신저</b> 아이콘으로 엽니다. 로그아웃하기 전까지 로그인이 유지됩니다.</li>
        </ol>
        <p class="is-note">메뉴가 보이지 않는 전체 화면이면 <b>[Chrome에서 열기]</b>를 누른 뒤 설치하세요.</p>
        <button type="button" class="btn-install ks-btn primary ${deferredPrompt ? '' : 'hidden'}">앱 설치</button>`;
      if (android) actions.push({ label: 'Chrome에서 열기', onClick: () => openInChrome(code ? withCode : here) });
    }
  }
  if (onUseHere) actions.push({ label: '설치하지 않고 여기서 쓰기', onClick: () => { onUseHere(); } });
  actions.push({ label: '닫기' });
  return import('./web-sheet.js').then(({ openSheet }) => {
    const el = openSheet({ title: '휴대폰에 KIS 메신저 설치', html, actions });
    el.classList.add('install-sheet');
    bindInstall(el);
    return el;
  });
}

// ── 로그인한 뒤에도 설치 안내 (휴대폰 브라우저·앱 안 브라우저로 쓰는 중일 때) ──
// 아이폰만: 아이폰은 홈 화면에 추가한 앱에서만 알림을 받을 수 있으므로, Safari 로 쓰는 중이면
// 메신저 화면 위쪽에 [설치하기] 띠를 두고 하루 한 번 설치 안내 팝업을 띄운다.
// 안드로이드는 Chrome 에서도 알림이 오므로 설치를 권하지 않는다 (통합포털과 오가며 브라우저로 써도 됨).
const HINT_KEY = 'kis_msgr_install_hint'; // 설치 안내 팝업을 마지막으로 보여 준 때 (web-login.js 와 같은 키)
const LATER_KEY = 'kis_msgr_install_later'; // [나중에] 누른 뒤 띠를 숨길 때까지
export function initInstallPrompt({ ios, android, standalone }) {
  if (!ios || standalone) return { onAuthChanged() {} };
  let banner = null;
  const open = () => showInstallSheet({ ios, android });
  function render(loggedIn) {
    const main = document.getElementById('main');
    const show = loggedIn && main && Date.now() > Number(localStorage.getItem(LATER_KEY) || 0);
    if (!show) { banner?.remove(); banner = null; return; }
    if (banner) return;
    banner = document.createElement('div');
    banner.className = 'kis-banner install-banner';
    banner.innerHTML = `<span class="kb-text">${inAppBrowser ? '지금은 다른 앱 안의 화면입니다. ' : ''}<b>홈 화면에 KIS 메신저 앱</b>을 설치하면 다음부터 아이콘만 눌러 바로 열고, 로그인도 유지됩니다.</span>
      <button type="button" class="kb-act primary small">설치하기</button><button type="button" class="kb-later ghost small">나중에</button>`;
    main.querySelector('.top')?.after(banner);
    banner.querySelector('.kb-act').onclick = open;
    banner.querySelector('.kb-later').onclick = () => {
      localStorage.setItem(LATER_KEY, String(Date.now() + 864e5));
      render(true);
    };
  }
  window.addEventListener('appinstalled', () => { banner?.remove(); banner = null; });
  return {
    onAuthChanged(loggedIn) {
      render(loggedIn);
      if (!loggedIn) return;
      const last = Number(localStorage.getItem(HINT_KEY) || 0);
      if (Date.now() - last > 864e5) {
        localStorage.setItem(HINT_KEY, String(Date.now()));
        setTimeout(open, 1500);
      }
    },
  };
}
