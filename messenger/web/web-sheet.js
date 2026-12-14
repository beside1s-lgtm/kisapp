// 휴대폰 아래쪽에서 올라오는 선택 창 (파일 저장·링크 열기·알림 설정 등 공용)
// actions: [{ label, kind: 'primary'|'danger'|'', onClick, href, keepOpen }]
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function openSheet({ title, sub = '', html = '', actions = [], onClose } = {}) {
  const el = document.createElement('div');
  el.className = 'kis-sheet';
  el.innerHTML = `<div class="ks-panel" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="ks-grip" aria-hidden="true"></div>
      ${title ? `<div class="ks-title">${esc(title)}</div>` : ''}
      ${sub ? `<div class="ks-sub">${esc(sub)}</div>` : ''}
      ${html ? `<div class="ks-body">${html}</div>` : ''}
      <div class="ks-actions">${actions.map((a, i) => (a.href
        ? `<a class="ks-btn ${a.kind || ''}" data-i="${i}" href="${esc(a.href)}" ${a.download ? `download="${esc(a.download)}"` : ''} target="_blank" rel="noopener">${esc(a.label)}</a>`
        : `<button type="button" class="ks-btn ${a.kind || ''}" data-i="${i}">${esc(a.label)}</button>`)).join('')}</div>
    </div>`;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 160);
    onClose?.();
  };
  el.addEventListener('click', (e) => {
    if (e.target === el) return close(); // 바깥(어두운 부분) 누르면 닫힘
    const b = e.target.closest('.ks-btn');
    if (!b) return;
    const a = actions[Number(b.dataset.i)];
    if (!a) return;
    const r = a.onClick?.(e, close);
    if (!a.keepOpen && r !== false) close();
  });
  document.body.appendChild(el);
  el.close = close;
  return el;
}
