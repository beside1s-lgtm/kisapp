// 내 그룹(개인 조직도 그룹) 만들기·수정 대화상자
// 실제 학교 조직도와 별개로, 사용자가 자주 보내는 사람들을 묶어 자기 메신저 조직도에만 보이게 한다.
// 저장은 호출하는 쪽(app.js)이 messenger_prefs/{email}.custom 에 한다 — 다른 PC에서 로그인해도 유지됨.
// 명단 보기: [전체 명단] 한 명씩 + 전체 선택 / [그룹별] 조직도 그룹 단위로 한 번에 또는 펼쳐서 한 명씩
// ctx.pick 을 주면 이름 입력 없이 사람만 고르는 창으로 쓴다 (대화방 초대 등)

/**
 * @param {object} ctx
 * @param {(title: string, html: string) => HTMLElement} ctx.modal
 * @param {() => void} ctx.closeModal
 * @param {(s: any) => string} ctx.esc
 * @param {(name: string, email: string) => string} ctx.avatarHtml
 * @param {{ email: string, name: string, sub: string }[]} ctx.people  고를 수 있는 사람 (내 계정 제외, 이름순)
 * @param {{ id: string, title: string, emails: string[] }[]} ctx.groups  그룹별 보기에 쓸 조직도 그룹
 * @param {{ heading: string, desc: string, label: string, save: string }} [ctx.pick]  사람만 고르는 창 (이름 입력 없음)
 * @param {{ id?: string, title?: string, emails?: string[] } | null} group  수정할 그룹 (새로 만들 때는 null)
 * @param {string[]} initialEmails  새 그룹일 때 미리 선택해 둘 사람 (조직도에서 선택한 사람 등)
 * @param {(g: { title: string, emails: string[] }) => void} onSave
 * @param {() => void} [onCancel]
 */
export function openGroupForm(ctx, group, initialEmails, onSave, onCancel) {
  const { modal, closeModal, esc, avatarHtml, people } = ctx;
  const isEdit = !!group?.id;
  const pick = ctx.pick || null;
  const byEmail = new Map(people.map((p) => [p.email, p]));
  const groups = (ctx.groups || [])
    .filter((g) => g.id !== group?.id)
    .map((g) => ({ ...g, emails: [...new Set(g.emails)].filter((e) => byEmail.has(e)) }))
    .filter((g) => g.emails.length);
  const picked = new Set(((isEdit ? group.emails : initialEmails) || []).filter((e) => byEmail.has(e)));
  const openGroups = new Set();
  let view = 'all';

  const body = modal(pick ? pick.heading : isEdit ? '내 그룹 수정' : '내 그룹 만들기', `
    <div class="muted small">${esc(pick ? pick.desc : '학교 조직도와 별개로 내 메신저에만 보이는 그룹입니다. 다른 PC에서 로그인해도 그대로 유지됩니다.')}</div>
    <div class="${pick ? 'hidden' : ''}">
    <label for="gfTitle">그룹 이름 <span class="req" aria-hidden="true">*</span><span class="sr-only">(필수)</span></label>
    <input id="gfTitle" maxlength="30" value="${esc(group?.title || '')}" aria-required="true" aria-describedby="gfTitleErr" />
    <div id="gfTitleErr" class="field-err hidden">그룹 이름을 입력해 주세요. (예: 학년 협의회, 동아리 지도교사)</div>
    </div>
    <div class="gf-head"><span class="gf-label">${esc(pick ? pick.label : '구성원')} <b id="gfCount">0</b>명</span>
      <button id="gfClear" class="ghost small" type="button">선택 해제</button></div>
    <div id="gfChips" class="chips"></div>
    <div class="gf-tabs" role="tablist">
      <button type="button" role="tab" class="seg active" data-view="all" aria-selected="true">전체 명단</button>
      <button type="button" role="tab" class="seg" data-view="group" aria-selected="false">그룹별</button>
    </div>
    <input id="gfSearch" type="search" placeholder="이름·부서·직책 검색" />
    <div id="gfList" class="gf-list" role="tabpanel"></div>
    <div id="gfMemErr" class="field-err hidden">${pick ? '초대할 사람을' : '구성원을'} 1명 이상 선택해 주세요.</div>
    <div class="row"><button id="gfCancel" class="ghost" type="button">취소</button><span style="flex:1"></span>
      <button id="gfSave" class="primary" type="button">${esc(pick ? pick.save : isEdit ? '저장' : '만들기')}</button></div>`);

  const $q = (sel) => body.querySelector(sel);
  const matches = (p, q) => !q || p.name.toLowerCase().includes(q) || p.sub.toLowerCase().includes(q);
  const personRow = (p) => `
    <label class="person gf-person">
      <input type="checkbox" class="gf-chk" data-email="${esc(p.email)}" ${picked.has(p.email) ? 'checked' : ''} />
      ${avatarHtml(p.name, p.email)}<span class="name">${esc(p.name)}</span><span class="tag">${esc(p.sub)}</span>
    </label>`;
  // 체크 상태: 모두 선택 → checked, 일부 → indeterminate(가운데 줄)
  const triState = (el, emails) => {
    const n = emails.filter((e) => picked.has(e)).length;
    el.checked = !!emails.length && n === emails.length;
    el.indeterminate = n > 0 && n < emails.length;
  };

  const drawPicked = () => {
    const list = [...picked];
    $q('#gfCount').textContent = list.length;
    $q('#gfChips').innerHTML = list.map((e) => `<span class="chip">${esc(byEmail.get(e).name)}<button type="button" class="chip-x" data-x="${esc(e)}" aria-label="${esc(byEmail.get(e).name)} 빼기">×</button></span>`).join('');
  };

  // 화면에 보이는 사람 목록(체크박스 묶음 단위) — 전체 선택·그룹 선택이 이 목록에 적용된다
  let visibleAll = [];
  const visibleOfGroup = new Map();

  const drawList = () => {
    const q = $q('#gfSearch').value.trim().toLowerCase();
    const box = $q('#gfList');
    if (view === 'all') {
      const list = people.filter((p) => matches(p, q));
      visibleAll = list.map((p) => p.email);
      box.innerHTML = list.length
        ? `<label class="person gf-all"><input type="checkbox" id="gfAll" />
             <span class="name">${q ? '검색 결과 전체 선택' : '전체 선택'}</span><span class="tag">${list.length}명</span></label>` + list.map(personRow).join('')
        : '<div class="empty">검색 결과가 없습니다.</div>';
      if (list.length) triState($q('#gfAll'), visibleAll);
    } else {
      visibleOfGroup.clear();
      const html = groups.map((g, gi) => {
        // 그룹 이름이 검색어와 맞으면 그룹 전체, 아니면 맞는 사람만
        const titleHit = q && g.title.toLowerCase().includes(q);
        const ms = g.emails.map((e) => byEmail.get(e)).filter((p) => titleHit || matches(p, q));
        if (!ms.length) return '';
        visibleOfGroup.set(gi, ms.map((p) => p.email));
        const open = openGroups.has(gi) || (q && !titleHit);
        const n = ms.filter((p) => picked.has(p.email)).length;
        return `<div class="gf-grp ${open ? 'open' : ''}" data-gi="${gi}">
          <div class="gf-grp-head">
            <button type="button" class="gf-caret" data-toggle="${gi}" aria-expanded="${open}" aria-label="${esc(g.title)} 명단 ${open ? '접기' : '펼치기'}">${open ? '▾' : '▸'}</button>
            <label class="gf-grp-label"><input type="checkbox" class="gf-gchk" data-gi="${gi}" />
              <span class="gf-grp-title">${g.custom ? '<span class="mine-star">★</span>' : ''}${esc(g.title)}</span></label>
            <span class="cnt ${n ? 'on' : ''}">${n ? `${n}/` : ''}${ms.length}</span>
          </div>
          ${open ? `<div class="gf-grp-body">${ms.map(personRow).join('')}</div>` : ''}
        </div>`;
      }).join('');
      box.innerHTML = html || '<div class="empty">검색 결과가 없습니다.</div>';
      box.querySelectorAll('.gf-gchk').forEach((el) => triState(el, visibleOfGroup.get(Number(el.dataset.gi)) || []));
    }
  };
  const refresh = () => { $q('#gfMemErr').classList.add('hidden'); drawPicked(); drawList(); };
  const setMany = (emails, on) => { emails.forEach((e) => (on ? picked.add(e) : picked.delete(e))); refresh(); };
  drawPicked();
  drawList();

  $q('.gf-tabs').addEventListener('click', (e) => {
    const v = e.target.dataset?.view;
    if (!v || v === view) return;
    view = v;
    $q('.gf-tabs').querySelectorAll('[data-view]').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === v);
      b.setAttribute('aria-selected', String(b.dataset.view === v));
    });
    $q('#gfSearch').placeholder = v === 'all' ? '이름·부서·직책 검색' : '그룹 이름·이름 검색';
    drawList();
  });
  $q('#gfSearch').oninput = drawList;
  $q('#gfList').addEventListener('click', (e) => {
    const t = e.target.closest('[data-toggle]');
    if (!t) return;
    const gi = Number(t.dataset.toggle);
    openGroups.has(gi) ? openGroups.delete(gi) : openGroups.add(gi);
    drawList();
  });
  $q('#gfList').addEventListener('change', (e) => {
    const el = e.target;
    if (el.classList.contains('gf-chk')) {
      el.checked ? picked.add(el.dataset.email) : picked.delete(el.dataset.email);
      refresh();
    } else if (el.id === 'gfAll') {
      setMany(visibleAll, el.checked);
    } else if (el.classList.contains('gf-gchk')) {
      setMany(visibleOfGroup.get(Number(el.dataset.gi)) || [], el.checked);
    }
  });
  $q('#gfChips').addEventListener('click', (e) => {
    const x = e.target.dataset?.x;
    if (!x) return;
    picked.delete(x);
    refresh();
  });
  $q('#gfClear').onclick = () => { picked.clear(); refresh(); };
  $q('#gfTitle').oninput = () => { $q('#gfTitle').classList.remove('invalid'); $q('#gfTitleErr').classList.add('hidden'); };
  $q('#gfCancel').onclick = () => { closeModal(); onCancel?.(); };
  $q('#gfSave').onclick = () => {
    const title = $q('#gfTitle').value.trim();
    const emails = [...picked];
    if (!title && !pick) {
      $q('#gfTitle').classList.add('invalid');
      $q('#gfTitleErr').classList.remove('hidden');
      $q('#gfTitle').focus();
      return;
    }
    if (!emails.length) {
      $q('#gfMemErr').classList.remove('hidden');
      $q('#gfSearch').focus();
      return;
    }
    closeModal();
    onSave({ title, emails });
  };
  setTimeout(() => $q(pick ? '#gfSearch' : '#gfTitle').focus(), 0);
}
