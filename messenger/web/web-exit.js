// 상단바 [앱 나가기] 버튼 (휴대폰)
// 홈 화면 앱은 window.close() 로 닫히는 경우가 많지만, 휴대폰·브라우저에 따라 스크립트로 닫을 수 없으면
// 닫는 방법을 안내한다. 로그아웃이 아니므로 다음에 아이콘을 누르면 로그인된 채로 열린다.
import { openSheet } from './web-sheet.js';

const EXIT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>';

export function initExitButton({ ios, standalone }) {
  if (document.getElementById('btnAppExit')) return;
  const b = document.createElement('button');
  b.id = 'btnAppExit';
  b.className = 'ghost small';
  b.title = '앱 나가기';
  b.setAttribute('aria-label', '앱 나가기');
  b.innerHTML = EXIT_SVG;
  b.onclick = () => exitApp({ ios, standalone });
  const anchor = document.getElementById('btnWebSettings') || document.getElementById('btnLogout');
  anchor?.before(b);
}

function exitApp({ ios, standalone }) {
  try { window.close(); } catch {}
  // 닫혔으면 아래는 실행되지 않는다
  setTimeout(() => {
    if (document.visibilityState === 'hidden') return;
    const how = ios
      ? '화면 아래쪽 가장자리에서 위로 쓸어 올려 앱을 닫아 주세요.'
      : standalone
        ? '휴대폰의 <b>홈</b> 버튼을 누르거나, 목록 화면에서 <b>뒤로 가기</b>를 누르면 앱이 닫힙니다.'
        : '브라우저 탭을 닫아 주세요.';
    openSheet({
      title: '앱 나가기',
      html: `<p>이 휴대폰에서는 버튼으로 앱을 바로 닫을 수 없습니다.</p><p>${how}</p><p class="is-note">로그인은 그대로 유지되어, 다음에 아이콘을 누르면 바로 열립니다.</p>`,
      actions: [{ label: '확인', kind: 'primary' }],
    });
  }, 400);
}
