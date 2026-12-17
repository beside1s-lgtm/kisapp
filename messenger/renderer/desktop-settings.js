// PC 메신저 설정 창 (위쪽 톱니바퀴)
//   · 알림 설정: 팝업으로 받을 알림 종류, 작업 표시줄 숫자, 방해 금지 시간 — 이 PC에만 저장
//   · 언어: 화면 언어 (i18n.js)
//   · 바로가기: 학교 공통 바로가기 편집 (관리자만)
import { LANGS, getLang, setLang } from './i18n.js';

const KEY = 'kis_msgr_desktop_prefs';
const DEFAULTS = { chat: true, note: true, work: true, survey: true, other: true, badge: true, quiet: false, qs: '22:00', qe: '07:00' };
export const loadDesktopPrefs = () => {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
};
const savePrefs = (p) => localStorage.setItem(KEY, JSON.stringify(p));

const APPROVAL_SOURCES = ['approval_pending', 'approval_reminder', 'afterschool_evidence_vp', 'handover_vp'];
const TASK_SOURCES = ['department_task', 'department_task_update'];
/** 팝업 항목의 알림 종류 (설정의 '팝업으로 받을 알림'과 같은 구분) */
export function popupKind(p) {
  if (!p) return 'other';
  if (p.type === 'chat') return 'chat';
  if (p.group === 'approval' || p.group === 'task' || APPROVAL_SOURCES.includes(p.source) || TASK_SOURCES.includes(p.source) || String(p.id || '').startsWith('remind_')) return 'work';
  if (p.type === 'note' || p.type === 'notice') return 'note';
  if (p.type === 'survey' || p.type === 'collect') return 'survey';
  return 'other';
}
const mins = (hhmm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export function inQuiet(p, now = new Date()) {
  if (!p.quiet) return false;
  const s = mins(p.qs), e = mins(p.qe);
  if (s == null || e == null || s === e) return false;
  const t = now.getHours() * 60 + now.getMinutes();
  return s < e ? t >= s && t < e : t >= s || t < e;
}
/** 이 팝업을 띄울지 (설정에서 끈 종류·방해 금지 시간이면 띄우지 않는다. 알림함·대화 목록에는 그대로 남는다) */
export function allowPopup(item) {
  const p = loadDesktopPrefs();
  return p[popupKind(item)] !== false && !inQuiet(p);
}

const KINDS = [
  ['chat', '대화 메시지', '1:1·그룹 대화방의 새 메시지'],
  ['note', '쪽지·공지', '받은 쪽지, 전체 공지'],
  ['work', '결재·업무 요청', '결재 요청·재알림, 부서 업무 요청, 인수인계'],
  ['survey', '설문·의견 수합', '응답을 요청받은 설문과 의견 수합'],
  ['other', '기타 알림', '웹앱에서 보내는 일정·안내 알림'],
];
const sw = (key, title, sub, on) => `<label class="ds-row"><span class="ds-txt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>
  <input type="checkbox" class="ds-sw" role="switch" data-p="${key}" ${on ? 'checked' : ''} /></label>`;

/**
 * 설정 창 열기
 * @param {{ modal: (title: string, html: string) => HTMLElement, canEditShortcuts: boolean, editShortcuts: () => void, onBadgeChange: () => void }} o
 */
export function openDesktopSettings({ modal, canEditShortcuts, editShortcuts, onBadgeChange }) {
  const p = loadDesktopPrefs();
  const cur = getLang();
  const body = modal('설정', `
    <div class="ds">
      <nav class="ds-tabs" role="tablist">
        <button type="button" data-sec="notify" class="active">알림 설정</button>
        <button type="button" data-sec="lang">언어</button>
        ${canEditShortcuts ? '<button type="button" data-sec="sc">바로가기</button>' : ''}
      </nav>
      <section data-sec="notify">
        <div class="ds-h">팝업으로 받을 알림</div>
        ${KINDS.map(([k, t, s]) => sw(k, t, s, p[k])).join('')}
        <p class="muted small ds-note">끈 알림도 알림함과 대화 목록에는 그대로 쌓입니다.</p>
        <div class="ds-h">방해 금지 시간</div>
        ${sw('quiet', '정해진 시간에는 팝업 띄우지 않기', '이 시간에 온 알림은 팝업 없이 알림함·대화 목록에만 쌓입니다.', p.quiet)}
        <div class="ds-time ${p.quiet ? '' : 'off'}">
          <label>시작 <input type="time" data-p="qs" value="${p.qs}" ${p.quiet ? '' : 'disabled'} /></label>
          <span aria-hidden="true">~</span>
          <label>끝 <input type="time" data-p="qe" value="${p.qe}" ${p.quiet ? '' : 'disabled'} /></label>
        </div>
        <div class="ds-h">작업 표시줄</div>
        ${sw('badge', '작업 표시줄 아이콘에 읽지 않은 수 표시', '', p.badge)}
      </section>
      <section data-sec="lang" hidden>
        <div class="ds-h">화면 언어</div>
        <div class="ds-langs" role="radiogroup">
          ${LANGS.map(([v, label]) => `<label class="ds-lang"><input type="radio" name="dsLang" value="${v}" ${v === cur ? 'checked' : ''} /> <span data-noi18n>${label}</span></label>`).join('')}
        </div>
        <p class="muted small">메신저 화면의 버튼과 안내 문구를 이 언어로 표시합니다. 대화·쪽지 내용과 이름은 바뀌지 않습니다.</p>
      </section>
      ${canEditShortcuts ? `<section data-sec="sc" hidden>
        <div class="ds-h">바로가기</div>
        <p class="muted small">학교 공통 바로가기의 아이콘·이름·주소를 바꿉니다. 모든 교직원에게 함께 적용됩니다.</p>
        <button type="button" class="primary" id="dsEditSc">바로가기 편집하기</button>
      </section>` : ''}
      <p class="ds-saved muted small" aria-live="polite"></p>
    </div>`);
  // 탭을 바꿔도 팝업 길이에 따라 탭 메뉴가 위아래로 움직이지 않도록 설정 창은 상단에 고정
  body.closest('.modal')?.classList.add('modal-top');

  const saved = body.querySelector('.ds-saved');
  body.querySelectorAll('.ds-tabs button').forEach((b) => (b.onclick = () => {
    body.querySelectorAll('.ds-tabs button').forEach((x) => x.classList.toggle('active', x === b));
    body.querySelectorAll('section[data-sec]').forEach((s) => (s.hidden = s.dataset.sec !== b.dataset.sec));
  }));
  body.querySelectorAll('[data-p]').forEach((el) => el.addEventListener('change', () => {
    const q = loadDesktopPrefs();
    const k = el.dataset.p;
    if (el.type === 'checkbox') q[k] = el.checked;
    else if (/^([01]\d|2[0-3]):[0-5]\d$/.test(el.value)) q[k] = el.value;
    else { el.value = q[k]; return; }
    savePrefs(q);
    if (k === 'quiet') {
      body.querySelector('.ds-time')?.classList.toggle('off', !q.quiet);
      body.querySelectorAll('.ds-time input').forEach((i) => (i.disabled = !q.quiet));
    }
    if (k === 'badge') onBadgeChange?.();
    saved.textContent = '저장했습니다.';
  }));
  body.querySelectorAll('input[name=dsLang]').forEach((r) => r.addEventListener('change', () => {
    setLang(r.value);
    saved.textContent = '저장했습니다.';
  }));
  body.querySelector('#dsEditSc')?.addEventListener('click', editShortcuts);
}
