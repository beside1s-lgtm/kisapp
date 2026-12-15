// 휴대폰 로그인 화면 보강
//   1) 웹앱 계정으로 로그인: 데스크톱과 같은 '메신저 연결' 화면(/messenger-link?mode=web)을 거쳐 돌아온다
//   2) 연결 코드로 로그인: PC 메신저 [휴대폰 연결] 또는 웹앱 /messenger-phone 에서 받은 8자리 코드
//      (아이폰 홈 화면 앱은 Safari 와 로그인 정보가 따로 저장되므로 코드 로그인이 가장 확실하다)
//   3) 홈 화면에 추가(설치) 안내
import { installGuideHtml, bindInstall, showInstallSheet, inAppBrowser } from './web-install.js';

const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;
const normCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const fmtCode = (s) => { const c = normCode(s).slice(0, 8); return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c; };

export function initLoginUi({ ios, android, standalone }) {
  const box = document.querySelector('#login .login-box');
  if (!box) return;
  // 웹앱 주소 설정은 데스크톱 전용 — app.js 가 이 입력칸을 쓰므로 지우지 않고 숨긴다
  const details = box.querySelector('details');
  if (details) details.hidden = true;
  const desc = box.querySelector('p');
  if (desc) desc.innerHTML = 'PC 없이 이 휴대폰에서 <b>학교 Google 계정</b>으로 바로 로그인할 수 있습니다.<br />한 번 로그인하면 로그아웃하기 전까지 유지됩니다.';

  const wrap = document.createElement('div');
  wrap.className = 'code-login';
  wrap.innerHTML = `
    <div class="or"><span>또는 연결 코드로 로그인</span></div>
    <label for="linkCode" class="code-label">PC에서 받은 연결 코드</label>
    <div class="code-row">
      <input id="linkCode" type="text" inputmode="text" autocomplete="one-time-code" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="9" placeholder="ABCD-2345" aria-describedby="codeHelp codeErr" />
      <button id="btnCode" type="button" class="primary">로그인</button>
    </div>
    <p id="codeErr" class="code-err" role="alert"></p>
    <p id="codeHelp" class="code-help">PC의 KIS 메신저 위쪽 <b>[휴대폰 연결]</b> 버튼, 또는 PC 웹앱 주소 <b>${location.host}/messenger-phone</b> 에서 코드를 확인하세요. 코드는 5분 동안 한 번만 쓸 수 있습니다.</p>
    ${standalone ? '' : installGuideHtml({ ios, android })}`;
  box.appendChild(wrap);
  if (!standalone) bindInstall(wrap);

  const input = wrap.querySelector('#linkCode');
  const btn = wrap.querySelector('#btnCode');
  const err = wrap.querySelector('#codeErr');
  const setErr = (msg) => {
    err.textContent = msg || '';
    input.classList.toggle('invalid', !!msg);
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (msg) input.focus();
  };
  input.addEventListener('input', () => {
    const pos = input.value.length;
    input.value = fmtCode(input.value);
    if (pos >= input.value.length) input.setSelectionRange(input.value.length, input.value.length);
    if (err.textContent) setErr('');
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); claim(); } });
  btn.onclick = () => claim();

  async function claim() {
    const code = normCode(input.value);
    if (!CODE_RE.test(code)) { setErr('연결 코드 8자리를 정확히 입력해 주세요. (예: ABCD-2345)'); return false; }
    btn.disabled = true;
    const label = btn.textContent;
    btn.innerHTML = '<span class="spin" aria-hidden="true"></span>확인 중';
    try {
      const res = await fetch('/api/messenger/link-claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
      const j = await res.json().catch(() => ({}));
      if (!j.success || !j.token) throw new Error(j.error || `로그인하지 못했습니다. (${res.status})`);
      setErr('');
      input.value = '';
      document.getElementById('loginMsg').textContent = '로그인하는 중…';
      window.kis.loginWithToken(j.token);
      return true;
    } catch (e) {
      setErr(e.message || String(e));
      return false;
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  // PC 화면의 QR 로 열었을 때 (?code=)
  //  - 설치한 앱: 바로 로그인
  //  - 안드로이드 Chrome: 바로 로그인 + 설치 안내 팝업 (Chrome 과 설치한 앱은 로그인 정보를 함께 쓰므로 앱을 열면 로그인되어 있다)
  //  - 아이폰 Safari·앱 안의 브라우저(카메라·카카오톡 등 전체 화면): 코드를 쓰지 않고 설치 안내 팝업 먼저
  //    (여기서 로그인하면 설치한 앱과 로그인 정보가 달라 코드만 사라진다)
  const qs = new URLSearchParams(location.search);
  const fromQr = normCode(qs.get('code'));
  const phone = ios || android;
  const HINT_KEY = 'kis_msgr_install_hint'; // 설치 안내를 마지막으로 보여 준 때 (하루 한 번)
  if (fromQr) {
    if (phone && !standalone) localStorage.setItem(HINT_KEY, String(Date.now()));
    history.replaceState(history.state, '', location.pathname);
    input.value = fmtCode(fromQr);
    if (standalone || !phone) setTimeout(claim, 300);
    else if (ios || inAppBrowser) {
      wrap.querySelector('.install-guide')?.classList.add('emph');
      showInstallSheet({ ios, android, code: fromQr, onUseHere: () => claim() });
    } else {
      claim().then((ok) => showInstallSheet({ ios, android, loggedIn: ok }));
    }
  } else if (phone && !standalone) {
    // 브라우저로 들어온 경우: 하루 한 번 설치 안내
    const last = Number(localStorage.getItem(HINT_KEY) || 0);
    if (Date.now() - last > 864e5) {
      localStorage.setItem(HINT_KEY, String(Date.now()));
      setTimeout(() => showInstallSheet({ ios, android }), 1200);
    }
  }
}
