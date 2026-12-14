// 메신저 안의 웹앱 보기 (데스크톱의 'KIS 웹앱' 창 대신) · 외부 링크 · 파일 저장
// 웹앱 바로가기(app.js openWebLink)는 /messenger-auth?next=…#t=토큰 주소를 넘긴다.
// 같은 주소(app.cjwave.kr)이므로 iframe 안에서 웹앱이 메신저 계정으로 자동 로그인된다.
import { openSheet } from './web-sheet.js';

const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');

export function createWebView({ ios }) {
  let el = null, frame = null, titleEl = null;

  function ensure() {
    if (el) return;
    el = document.createElement('div');
    el.className = 'kis-webview hidden';
    el.innerHTML = `
      <div class="wv-bar">
        <button type="button" class="wv-back" aria-label="메신저로 돌아가기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span>메신저</span></button>
        <span class="wv-title">KIS 웹앱</span>
        <button type="button" class="wv-ext" title="브라우저에서 열기" aria-label="브라우저에서 열기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg></button>
      </div>
      <div class="wv-loading" aria-hidden="true"></div>`;
    document.body.appendChild(el);
    titleEl = el.querySelector('.wv-title');
    el.querySelector('.wv-back').onclick = () => close();
    el.querySelector('.wv-ext').onclick = () => {
      let href = '';
      try { href = frame?.contentWindow.location.href; } catch {}
      if (href && href !== 'about:blank') openExternal(href);
    };
  }

  // 열 때마다 새 iframe 을 만든다: 기존 iframe 의 주소를 바꾸면 휴대폰 방문 기록에 한 칸씩 쌓여
  // 뒤로 가기가 꼬이기 때문 (새 iframe 의 첫 페이지는 기록에 남지 않음)
  function newFrame(url) {
    frame?.remove();
    frame = document.createElement('iframe');
    frame.className = 'wv-frame';
    frame.title = 'KIS 웹앱';
    frame.addEventListener('load', () => {
      el.classList.remove('loading');
      try {
        const t = frame.contentDocument?.title;
        if (t) titleEl.textContent = t.replace(/\s*[|·-]\s*KIS.*$/i, '') || 'KIS 웹앱';
      } catch {}
    });
    frame.src = url;
    el.appendChild(frame);
  }

  function open(url) {
    ensure();
    // 다른 사이트 주소는 메신저 안에 열 수 없다 (구글 드라이브 등은 외부 브라우저로)
    try {
      if (new URL(url, location.href).origin !== location.origin) return openExternal(url);
    } catch { return; }
    titleEl.textContent = 'KIS 웹앱';
    el.classList.add('loading');
    newFrame(url);
    el.classList.remove('hidden');
  }

  function close() {
    if (!el || el.classList.contains('hidden')) return;
    el.classList.add('hidden');
    frame?.remove();
    frame = null;
  }

  // 외부 링크: 새 창이 막히면(휴대폰 브라우저의 팝업 차단) 눌러서 여는 버튼을 보여 준다
  function openExternal(url) {
    if (!/^https?:\/\//.test(url)) return;
    let w = null;
    try { w = window.open(url, '_blank', 'noopener'); } catch {}
    if (w) return;
    openSheet({ title: '링크 열기', sub: url, actions: [{ label: '열기', kind: 'primary', href: url }, { label: '닫기' }] });
  }

  // 받은 파일 저장: 아이폰은 공유 시트(사진·파일 앱에 저장), 그 밖은 바로 내려받기
  function saveFile(blob, name) {
    const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
    const url = URL.createObjectURL(file);
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
    if (!ios) {
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return Promise.resolve({ success: true });
    }
    return new Promise((resolve) => {
      let done = false;
      const finish = (r) => { if (!done) { done = true; resolve(r); } };
      const canShare = !!navigator.canShare?.({ files: [file] });
      const actions = [];
      if (canShare) {
        actions.push({
          label: '저장 · 공유', kind: 'primary', keepOpen: true,
          onClick: (_e, close) => {
            navigator.share({ files: [file] })
              .then(() => { close(); finish({ success: true }); })
              .catch((err) => { if (err?.name !== 'AbortError') alert('공유하지 못했습니다: ' + (err?.message || err)); });
          },
        });
      }
      actions.push({ label: '열어 보기', kind: canShare ? '' : 'primary', href: url, onClick: () => finish({ success: true }) });
      actions.push({ label: '닫기', onClick: () => finish({ success: false, canceled: true }) });
      openSheet({ title: name, sub: `${fmtSize(file.size)} · 받기 완료`, actions, onClose: () => finish({ success: false, canceled: true }) });
    });
  }

  return {
    open,
    close,
    isOpen: () => !!el && !el.classList.contains('hidden'),
    openExternal,
    saveFile,
  };
}
