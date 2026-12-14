// 휴대폰 화면 위쪽 알림 카드 — 데스크톱 팝업 창(main.js openPopup)과 같은 규칙
//   · popup.html 을 iframe 으로 그대로 띄운다 (바로 응답·바로 처리 양식 포함)
//   · 결재 요청·업무 요청 묶음은 카드를 새로 띄우지 않고 열린 카드의 건수만 올린다
//   · 한꺼번에 3장까지, 넘치면 오래된 것부터 닫는다 (알림함에는 남아 있음)
const BASE_H = 190; // main.js POPUP_H
const MAX_CARDS = 3;

export function createPopups({ onAction, onOpen, onAck }) {
  const cards = []; // { frame, group, queue, update }
  let wrap = null;

  function ensureWrap() {
    if (wrap) return wrap;
    wrap = document.createElement('div');
    wrap.className = 'kis-popups';
    document.body.appendChild(wrap);
    return wrap;
  }

  function fit(card) {
    const max = Math.max(BASE_H, window.innerHeight - 32);
    card.frame.style.height = Math.min(card.h, max) + 'px';
  }

  function close(card) {
    const i = cards.indexOf(card);
    if (i >= 0) cards.splice(i, 1);
    card.frame.classList.add('leaving');
    setTimeout(() => card.frame.remove(), 160);
  }

  function show(item) {
    // 묶음 알림: 같은 묶음 카드가 열려 있으면 그 카드의 건수만 올린다
    if (item?.group) {
      const g = cards.find((c) => c.group === item.group);
      if (g) {
        if (g.update) g.update(item);
        else g.queue.push(item);
        return;
      }
    }
    while (cards.length >= MAX_CARDS) close(cards[0]);
    const frame = document.createElement('iframe');
    frame.className = 'kis-popup';
    frame.title = '메신저 알림';
    const card = { frame, group: item?.group || null, queue: [], update: null, h: BASE_H };
    cards.push(card);
    fit(card);
    frame.src = 'popup.html?data=' + encodeURIComponent(JSON.stringify(item || {}));
    ensureWrap().prepend(frame); // 새 알림이 맨 위
    navigator.vibrate?.(30);
  }

  // popup.html 이 쓰는 window.kis (데스크톱 preload 의 팝업 쪽 API 와 같은 모양)
  function bridgeFor(win) {
    const card = cards.find((c) => c.frame.contentWindow === win);
    if (!card) return null;
    return {
      isWeb: true,
      closePopup: () => close(card),
      resizePopup: (h) => { card.h = Math.max(BASE_H, Math.round(Number(h) || 0)); fit(card); },
      popupAction: (action) => onAction(action),
      openFromPopup: (item) => { close(card); onOpen(item); },
      ackFromPopup: (item) => onAck(item),
      onPopupUpdate: (cb) => { card.update = cb; card.queue.splice(0).forEach((it) => cb(it)); },
    };
  }

  window.addEventListener('resize', () => cards.forEach(fit));

  return {
    show,
    bridgeFor,
    closeAll: () => cards.slice().forEach(close),
    count: () => cards.length,
  };
}
