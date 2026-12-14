// KIS 메신저 휴대폰 알림 — 알림 내용 만들기 (Firestore 없이 동작하는 순수 함수, test/payload.test.js 로 검사)
// 데스크톱 메신저(messenger/renderer/app.js)의 팝업 규칙과 같게 맞춘다.

// 결재·업무 요청 출처 (app.js APPROVAL_SOURCES·TASK_SOURCES 와 같음)
export const APPROVAL_SOURCES = ['approval_pending', 'approval_reminder', 'afterschool_evidence_vp', 'handover_vp'];
export const TASK_SOURCES = ['department_task', 'department_task_update'];
const KIND = { note: '쪽지', notice: '전체 공지', popup: '알림', survey: '설문 요청', collect: '의견 수합 요청' };
// 이보다 오래된 메시지는 알리지 않는다 (함수가 늦게 실행되거나 다시 실행될 때 옛 알림이 가지 않게)
export const MAX_AGE_MS = 10 * 60 * 1000;

export function toMs(t) {
  if (!t) return 0;
  if (typeof t.toMillis === 'function') return t.toMillis();
  if (t instanceof Date) return t.getTime();
  if (typeof t === 'number') return t;
  if (typeof t === 'string') return Date.parse(t) || 0;
  if (typeof t._seconds === 'number') return t._seconds * 1000;
  if (typeof t.seconds === 'number') return t.seconds * 1000;
  return 0;
}

export function clip(s, n) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

/**
 * 대화방 문서가 바뀌었을 때 알림을 보낼지와 받을 사람.
 * 새 메시지(lastMessage.at 이 바뀜)일 때만, 보낸 사람을 뺀 참여자에게. 읽음 표시·참여자 변경만 있으면 보내지 않는다.
 */
export function roomPushPlan(before, after, now = Date.now()) {
  const lm = after?.lastMessage;
  if (!lm || !lm.senderEmail) return null;
  const at = toMs(lm.at);
  if (!at || now - at > MAX_AGE_MS) return null;
  if (before?.lastMessage && toMs(before.lastMessage.at) === at) return null;
  const members = Array.isArray(after.memberEmails) ? after.memberEmails : [];
  const recipients = [...new Set(members.filter((e) => typeof e === 'string' && e && e !== lm.senderEmail))];
  return recipients.length ? { recipients, at } : null;
}

/** 이름이 없는 그룹 대화방 제목: 참여자 이름 (app.js roomName 과 같게, 길면 '외 N명') */
export function groupRoomTitle(room, nameOf, max = 4) {
  if (room?.name) return room.name;
  const emails = Array.isArray(room?.memberEmails) ? room.memberEmails : [];
  const names = emails.slice(0, max).map((e) => nameOf(e) || String(e).split('@')[0]);
  const rest = emails.length - names.length;
  return names.join(', ') + (rest > 0 ? ` 외 ${rest}명` : '') || '그룹 대화';
}

/** 대화 메시지 알림: 1:1 은 '보낸 사람 / 내용', 그룹은 '방 이름 / 보낸 사람: 내용' (같은 방은 알림 1개로 갱신) */
export function chatPayload(roomId, room, groupTitle) {
  const lm = room.lastMessage;
  const dm = room.type === 'dm';
  const text = clip(lm.text, 200);
  return {
    title: clip(dm ? lm.senderName || '새 메시지' : groupTitle || room.name || '그룹 대화', 80),
    body: dm || lm.system ? text : `${lm.senderName || ''}: ${text}`,
    tag: `chat-${roomId}`,
    ts: toMs(lm.at) || Date.now(),
    nav: { type: 'chat', roomId },
  };
}

/** 알림함 항목이 생겼을 때 알림을 보낼지 */
export function shouldPushInbox(it, now = Date.now()) {
  if (!it || it.read) return false;
  const at = toMs(it.createdAt);
  return !at || now - at <= MAX_AGE_MS;
}

/** 알림함 항목 알림: '[종류] 제목 / 보낸 사람: 내용' — 누르면 메신저에서 그 알림(또는 업무 화면)을 연다 */
export function inboxPayload(id, it) {
  const label = APPROVAL_SOURCES.includes(it.source) ? '결재 요청' : TASK_SOURCES.includes(it.source) ? '업무 요청' : KIND[it.type] || '알림';
  const attach = Array.isArray(it.attachments) && it.attachments.length ? '📎 ' : '';
  return {
    title: clip(`[${label}] ${attach}${it.title || ''}`, 100),
    body: clip(`${it.fromName ? `${it.fromName}: ` : ''}${it.body || ''}`, 240),
    tag: `inbox-${id}`,
    ts: toMs(it.createdAt) || Date.now(),
    nav: { type: it.type || 'popup', id, link: typeof it.link === 'string' && it.link.startsWith('/') ? it.link : null },
  };
}
