// 대화·쪽지 내용 통합 검색 (대화 목록 검색창)
// Firestore 에는 본문 검색 기능이 없으므로, 내가 참여한 대화방마다 최근 메시지(PER_ROOM 건)를 받아 와
// 이 PC 메모리에서 찾는다. 대화방의 마지막 메시지 시각이 그대로면 다시 받지 않는다(캐시).
// 쪽지: 받은 쪽지(알림함 items, type 'note') + 보낸 쪽지(messenger_notes, fromEmail = 나)

export const PER_ROOM = 1000;
const MAX_MSG_RESULTS = 150;

/** 검색어 부분만 <mark>로 감싼다 (원문을 잘라 각각 escape 하므로 HTML이 깨지지 않음) */
export function highlight(text, q, esc) {
  const s = String(text || ''), low = s.toLowerCase();
  if (!q) return esc(s);
  let out = '', from = 0, at;
  while ((at = low.indexOf(q, from)) >= 0) {
    out += esc(s.slice(from, at)) + `<mark>${esc(s.slice(at, at + q.length))}</mark>`;
    from = at + q.length;
  }
  return out + esc(s.slice(from));
}

/** 일치 부분이 보이도록 앞뒤를 잘라낸 한 줄 */
export function snippet(text, q, max = 70) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  const at = q ? s.toLowerCase().indexOf(q) : -1;
  if (s.length <= max || at < 0) return s.length > max ? s.slice(0, max) + '…' : s;
  const start = Math.max(0, Math.min(at - 20, s.length - max));
  return (start > 0 ? '…' : '') + s.slice(start, start + max) + (start + max < s.length ? '…' : '');
}

/**
 * @param {object} deps
 * @param {() => any[]} deps.getRooms                  내 대화방 목록
 * @param {(roomId: string) => Promise<any[]>} deps.fetchMsgs  최근 메시지 (최신순 아니어도 됨)
 * @param {(room: any) => number} deps.lastAt          대화방 마지막 메시지 시각(ms) — 캐시 확인용
 * @param {(m: any) => string} deps.textOf             메시지 검색 대상 글 (파일은 파일 이름)
 * @param {() => Promise<any[]>} deps.getNotes          [{ box: 'recv'|'sent', id, title, body, who, at(ms) }]
 * @param {(t: any) => number} deps.ms                  시각 → ms
 */
export function createGlobalSearch(deps) {
  const cache = new Map(); // roomId -> { at, msgs }
  async function roomMsgs(r) {
    const at = deps.lastAt(r);
    const c = cache.get(r.id);
    if (c && c.at === at) return c.msgs;
    const msgs = await deps.fetchMsgs(r.id);
    cache.set(r.id, { at, msgs });
    return msgs;
  }
  /** @returns {Promise<{ msgs: { room: any, m: any, at: number }[], notes: any[], more: boolean }>} */
  async function search(q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return { msgs: [], notes: [], more: false };
    const rooms = deps.getRooms();
    const [perRoom, notes] = await Promise.all([
      Promise.all(rooms.map((r) => roomMsgs(r).then((list) => list
        .filter((m) => !m.system && deps.textOf(m).toLowerCase().includes(q))
        .map((m) => ({ room: r, m, at: deps.ms(m.createdAt) }))).catch(() => []))),
      deps.getNotes().catch(() => []),
    ]);
    const msgs = perRoom.flat().sort((a, b) => b.at - a.at);
    const noteHits = notes
      .filter((n) => [n.title, n.body, n.who].join('\n').toLowerCase().includes(q))
      .sort((a, b) => b.at - a.at);
    return { msgs: msgs.slice(0, MAX_MSG_RESULTS), notes: noteHits.slice(0, 100), more: msgs.length > MAX_MSG_RESULTS };
  }
  return { search, clear: () => cache.clear() };
}
