// 대화 목록 그룹(필터 칩)·상단 고정
// 저장은 호출하는 쪽(app.js)이 messenger_prefs/{email} 에 한다 — 다른 PC에서 로그인해도 유지됨.
//   roomPins   : 상단 고정한 대화방 id (먼저 고정한 것이 위)
//   roomGroups : 내가 만든 대화방 그룹 [{ id, title, roomIds }] (칩 순서 = 배열 순서)
// 필터 값: 'all' 전체 · 'unread' 안읽음 · 그 외 = 그룹 id

const arr = (v) => (Array.isArray(v) ? v : []);

/** Firestore 문서 → 대화 목록 설정 (잘못된 값은 버린다) */
export function normRoomPrefs(d = {}) {
  return {
    roomPins: [...new Set(arr(d.roomPins).map(String))],
    roomGroups: arr(d.roomGroups)
      .filter((g) => g && g.id && g.title)
      .map((g) => ({ id: String(g.id), title: String(g.title).slice(0, 30), roomIds: [...new Set(arr(g.roomIds).map(String))] })),
  };
}

/**
 * 필터·고정을 적용한 대화 목록. rooms 는 최근 대화 순으로 정렬돼 있어야 한다.
 * 고정한 방은 (필터에 해당할 때) 맨 위에, 고정한 순서대로.
 */
export function orderRooms(rooms, { filter, pins, groups, isUnread }) {
  let list = rooms;
  if (filter === 'unread') list = rooms.filter(isUnread);
  else if (filter !== 'all') {
    const g = groups.find((x) => x.id === filter);
    const ids = new Set(g ? g.roomIds : []);
    list = rooms.filter((r) => ids.has(r.id));
  }
  const pinIdx = new Map(pins.map((id, i) => [id, i]));
  const pinned = list.filter((r) => pinIdx.has(r.id)).sort((a, b) => pinIdx.get(a.id) - pinIdx.get(b.id));
  return [...pinned, ...list.filter((r) => !pinIdx.has(r.id))];
}

/** 필터 칩 [전체] [안읽음 n] [그룹...] [+] */
export function chipsHtml({ filter, groups, rooms, isUnread, esc }) {
  const unreadIds = new Set(rooms.filter(isUnread).map((r) => r.id));
  const roomIds = new Set(rooms.map((r) => r.id));
  const chip = (id, label, n, extra = '') =>
    `<button type="button" class="room-chip${filter === id ? ' active' : ''}" data-f="${esc(id)}" role="tab" aria-selected="${filter === id}"${extra}>${label}${n ? `<span class="cnum">${n > 99 ? '99+' : n}</span>` : ''}</button>`;
  return [
    chip('all', '전체', 0),
    chip('unread', '안읽음', unreadIds.size),
    ...groups.map((g) => chip(g.id, esc(g.title), g.roomIds.filter((id) => unreadIds.has(id)).length,
      ` data-group="1" title="${esc(g.title)} · 대화방 ${g.roomIds.filter((id) => roomIds.has(id)).length}개 (우클릭: 수정·삭제)"`)),
    '<button type="button" class="room-chip add" data-add="1" title="대화방 그룹 만들기" aria-label="대화방 그룹 만들기">＋</button>',
  ].join('');
}

/**
 * 대화방 그룹 만들기·수정 대화상자: 이름 + 넣을 대화방 고르기
 * @param {object} ctx { modal, closeModal, esc, rooms: [{ id, name, avatar, sub }] }
 * @param {{ id?: string, title?: string, roomIds?: string[] } | null} group
 * @param {string[]} initialIds 새 그룹일 때 미리 넣을 대화방
 * @param {(g: { title: string, roomIds: string[] }) => void} onSave
 * @param {(() => void) | null} onDelete 수정일 때만
 */
export function openRoomGroupForm(ctx, group, initialIds, onSave, onDelete) {
  const { modal, closeModal, esc, rooms } = ctx;
  const isEdit = !!group?.id;
  const picked = new Set((isEdit ? group.roomIds : initialIds) || []);
  const body = modal(isEdit ? '대화방 그룹 수정' : '대화방 그룹 만들기', `
    <label for="rgTitle">그룹 이름 <span style="color:var(--danger)">*</span><span class="sr-only">(필수)</span></label>
    <input id="rgTitle" maxlength="30" placeholder="예: 학년 협의, 동아리, 가족" value="${esc(group?.title || '')}" />
    <div id="rgErr" class="field-err hidden" role="alert">그룹 이름을 입력해 주세요.</div>
    <label>넣을 대화방 <span id="rgCnt" class="muted small"></span></label>
    <input id="rgFind" type="search" placeholder="대화방 이름 검색" />
    <div id="rgList" class="rg-list"></div>
    <div class="row">
      <button id="rgSave" class="primary">${isEdit ? '저장' : '만들기'}</button>
      ${isEdit && onDelete ? '<button id="rgDel" class="danger">그룹 삭제</button>' : ''}
    </div>`);
  const draw = () => {
    const q = body.querySelector('#rgFind').value.trim().toLowerCase();
    const list = q ? rooms.filter((r) => r.name.toLowerCase().includes(q)) : rooms;
    body.querySelector('#rgList').innerHTML = list.map((r) => `
      <label class="rg-row"><input type="checkbox" data-id="${esc(r.id)}" ${picked.has(r.id) ? 'checked' : ''} />
        ${r.avatar}<span class="rg-name">${esc(r.name)}</span><span class="muted small">${esc(r.sub || '')}</span></label>`).join('')
      || '<div class="muted small" style="padding:12px">대화방이 없습니다.</div>';
    body.querySelector('#rgCnt').textContent = `${picked.size}개 선택`;
  };
  draw();
  body.querySelector('#rgFind').oninput = draw;
  body.querySelector('#rgList').onchange = (e) => {
    const id = e.target.dataset?.id;
    if (!id) return;
    e.target.checked ? picked.add(id) : picked.delete(id);
    body.querySelector('#rgCnt').textContent = `${picked.size}개 선택`;
  };
  const title = body.querySelector('#rgTitle');
  title.oninput = () => { title.classList.remove('invalid'); body.querySelector('#rgErr').classList.add('hidden'); };
  body.querySelector('#rgSave').onclick = () => {
    const t = title.value.trim();
    if (!t) {
      title.classList.add('invalid');
      body.querySelector('#rgErr').classList.remove('hidden');
      title.focus();
      return;
    }
    // 목록 순서(최근 대화 순)대로 저장
    onSave({ title: t, roomIds: rooms.map((r) => r.id).filter((id) => picked.has(id)) });
    closeModal();
  };
  body.querySelector('#rgDel')?.addEventListener('click', () => { if (onDelete() !== false) closeModal(); });
  if (!isEdit) title.focus();
}
