// 휴대폰 알림 세부 설정 (설정 화면)
//   · 이 기기에 저장하고, 서버 기기 등록(/api/messenger/push → messenger_push_devices.prefs)으로 보낸다
//   · 서버(Cloud Functions)가 받을 알림 종류·미리 보기·소리·방해 금지 시간을 보고 기기마다 알림을 맞춘다
//   · 앱 아이콘 숫자(badge)는 이 기기에서만 처리한다 (sw.js kis-badge off)
const KEY = 'kis_msgr_notify_prefs';
export const DEFAULT_PREFS = { on: true, chat: true, note: true, work: true, survey: true, other: true, preview: true, silent: false, badge: true, quiet: false, qs: '22:00', qe: '07:00' };

export function loadPrefs() {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULT_PREFS }; }
}
export function savePrefs(p) { localStorage.setItem(KEY, JSON.stringify(p)); }
/** 서버로 보낼 설정 (앱 아이콘 숫자는 기기 안에서만) */
export function serverPrefs(p = loadPrefs()) {
  const { badge, ...rest } = p;
  return rest;
}

const KINDS = [
  ['chat', '대화 메시지', '1:1·그룹 대화방의 새 메시지'],
  ['note', '쪽지·공지', '받은 쪽지, 전체 공지'],
  ['work', '결재·업무 요청', '결재 요청·재알림, 부서 업무 요청'],
  ['survey', '설문·의견 수합', '응답을 요청받은 설문과 의견 수합'],
  ['other', '기타 알림', '웹앱에서 보내는 일정·안내 알림'],
];
const row = (key, title, sub, p, extra = '') =>
  `<label class="set-opt np-row"><span class="np-txt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>
    <input type="checkbox" class="np-sw" role="switch" data-p="${key}" ${p[key] ? 'checked' : ''} ${extra} /></label>`;

export function prefsHtml(p, { ios, granted, pcMute }) {
  return `<div class="np">
    ${row('on', '휴대폰 알림 받기', '끄면 메신저를 닫아 둔 동안 휴대폰 알림이 오지 않습니다.', p, granted ? '' : 'disabled')}
    <fieldset class="np-sub" ${p.on && granted ? '' : 'disabled'}>
      <div class="set-h">받을 알림</div>
      ${KINDS.map(([k, t, s]) => row(k, t, s, p)).join('')}
      <div class="set-h">알림 방식</div>
      ${row('preview', '메시지 내용 미리 보기', '끄면 보낸 사람과 내용 없이 "새 메시지가 도착했습니다"로만 표시합니다.', p)}
      ${row('silent', '소리·진동 없이 받기', '알림 목록에는 그대로 쌓이고 소리·진동만 끕니다.', p)}
      <div class="set-h">방해 금지 시간</div>
      ${row('quiet', '정해진 시간에는 조용히 받기', '이 시간에 온 알림은 소리·진동 없이 알림 목록에만 쌓입니다.', p)}
      <div class="np-time ${p.quiet ? '' : 'off'}">
        <label>시작 <input type="time" data-p="qs" value="${p.qs}" ${p.quiet ? '' : 'disabled'} /></label>
        <span aria-hidden="true">~</span>
        <label>끝 <input type="time" data-p="qe" value="${p.qe}" ${p.quiet ? '' : 'disabled'} /></label>
      </div>
      <label class="set-opt np-row"><span class="np-txt"><b>PC 메신저를 켜 둔 동안 받지 않기</b><small>PC에서 이미 보고 있을 때 휴대폰이 함께 울리지 않게 합니다.</small></span>
        <input type="checkbox" class="np-sw" role="switch" id="setPcMute" ${pcMute ? 'checked' : ''} /></label>
    </fieldset>
    <div class="set-h">앱 아이콘</div>
    ${row('badge', '앱 아이콘에 읽지 않은 수 표시', '홈 화면 아이콘에 읽지 않은 대화·알림 수(배지)를 표시합니다.', p)}
    <p class="np-os">잠금 화면 표시, 화면 위에 잠깐 뜨는 알림(배너), 알림 소리 종류는 휴대폰 설정에서 바꿉니다.<br />
      ${ios ? '<b>아이폰</b>: 설정 → 알림 → KIS 메신저' : '<b>안드로이드</b>: 설정 → 애플리케이션 → KIS 메신저(또는 Chrome) → 알림'}</p>
    <p class="np-saved" aria-live="polite"></p>
  </div>`;
}

/** 설정이 바뀔 때마다 저장하고 onChange(설정, 바뀐 항목) 호출 */
export function bindPrefs(root, { onChange }) {
  const sub = root.querySelector('.np-sub');
  const time = root.querySelector('.np-time');
  root.querySelectorAll('[data-p]').forEach((el) => {
    el.addEventListener('change', () => {
      const p = loadPrefs();
      const k = el.dataset.p;
      if (el.type === 'checkbox') p[k] = el.checked;
      else if (/^([01]\d|2[0-3]):[0-5]\d$/.test(el.value)) p[k] = el.value;
      else { el.value = p[k]; return; }
      savePrefs(p);
      if (k === 'on' && sub) sub.disabled = !p.on;
      if (k === 'quiet') {
        time?.classList.toggle('off', !p.quiet);
        time?.querySelectorAll('input').forEach((i) => (i.disabled = !p.quiet));
      }
      onChange?.(p, k);
    });
  });
}
