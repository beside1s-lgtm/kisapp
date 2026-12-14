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
