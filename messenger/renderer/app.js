// KIS 메신저 - 렌더러 (메인 창)
// 웹앱과 같은 Firestore 를 직접 사용한다.
//   settings/orgStructure            : 웹앱 조직도 (실시간 반영)
//   users/{email}                    : 교직원 프로필
//   messenger_rooms/{id}             : 대화방 (+ messages 하위 컬렉션)
//   messenger_inbox/{email}/items    : 개인 알림함 (쪽지·공지·웹앱 팝업·설문 요청) → 데스크탑 팝업
//   messenger_notes/{id}             : 보낸 쪽지/공지 원본 (수신 확인 집계)
//   messenger_surveys/{id}           : 설문·의견 수합 (+ responses/{email})
import './i18n.js'; // 화면 언어 (설정 → 언어)
import { firebaseConfig, kisbusConfig, DEFAULT_APP_URL, FIREBASE_VER } from './config.js';
import { openDesktopSettings, allowPopup, loadDesktopPrefs } from './desktop-settings.js';
import { SC_ICON_MAP, UI_ICONS, svgIcon } from './icons.js';
import { openGroupForm } from './org-groups.js';
import { normRoomPrefs, orderRooms, chipsHtml, openRoomGroupForm } from './room-groups.js';
import { createGlobalSearch, highlight, snippet, PER_ROOM } from './global-search.js';

const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VER}`;
// Firebase 모듈 4개를 한꺼번에 받는다 (하나씩 차례로 받으면 휴대폰 데이터망에서 첫 화면이 오래 걸림)
const [{ initializeApp }, fbAuth, fs, fbStorage] = await Promise.all(
  ['app', 'auth', 'firestore', 'storage'].map((m) => import(`${CDN}/firebase-${m}.js`)),
);
const { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, signInWithCustomToken, signOut } = fbAuth;
const {
  getFirestore, collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, orderBy, limit,
  serverTimestamp, writeBatch, arrayRemove, arrayUnion, Timestamp,
} = fs;
// 웹앱 업무 파일 제출 (웹앱 uploadTaskSubmissionFile 과 같은 버킷·경로)
const { getStorage, ref: storageRef, uploadBytes, getDownloadURL } = fbStorage;
const TASK_BUCKET = 'gs://studio-9153973571-7837c.firebasestorage.app';

const fbApp = initializeApp(firebaseConfig, 'kis-messenger');
// 자동 로그인: 로그인 정보를 PC에 저장해 다음 실행 때 다시 로그인하지 않는다 (로그아웃 전까지 유지)
const auth = initializeAuth(fbApp, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
const db = getFirestore(fbApp);

const NON_STAFF_ROLES = ['학부모', '학생', 'parent', 'student'];
const NOTICE_ROLES = ['admin', '관리자', '교장', '교감', '부장', '행정실장'];

// ── 상태 ───────────────────────────────────────────────
const S = {
  me: null, // { email, name, role, isAdmin }
  staff: new Map(), // email -> profile
  org: {},
  selected: new Set(),
  rooms: [],
  roomsReady: false,
  openRoomId: null,
  inbox: [],
  unsubs: [],
  roomUnsub: null,
  workMode: 'todo',
  roomFilter: 'all', // 대화 목록 칩: 'all' · 'unread' · 대화방 그룹 id
  noteMode: 'recv', // 쪽지함: 'recv' 받은 쪽지 · 'sent' 보낸 쪽지
  search: { q: '', loading: false, res: null }, // 대화·쪽지 통합 검색 결과
  jumpTo: null, // 검색 결과에서 연 대화방에서 찾아갈 메시지 { roomId, msgId }
  flashMsg: null, // 잠깐 강조할 메시지 { id, until }
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const enc = (email) => email.replace(/\./g, ',');
const lc = (e) => String(e || '').trim().toLowerCase();
const nameOf = (email) => S.staff.get(lc(email))?.name || email?.split('@')[0] || '';
const toDate = (t) => (t?.toDate ? t.toDate() : t ? new Date(t) : null);
function fmtTime(t) {
  const d = toDate(t);
  if (!d) return '';
  const now = new Date();
  const hm = d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}
// 이름 기반 아바타 색상 (같은 이름은 항상 같은 색)
const avHue = (name) => { let h = 0; for (const c of String(name || '')) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
// 구글 프로필 사진(users.photoURL — 웹앱 로그인 시 저장)이 있으면 사진, 없거나 불러오지 못하면 이름 이니셜
const avatarHtml = (name, email, photo) => {
  const url = photo || (email ? S.staff.get(lc(email))?.photoURL : '') || '';
  const img = /^https:\/\//.test(url) ? `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.remove()" />` : '';
  return `<span class="avatar" style="--h:${avHue(name)}">${esc(String(name || '').slice(-2))}${img}</span>`;
};
$('btnLogout').innerHTML = svgIcon(UI_ICONS['log-out'], 17);
$('btnPhone').innerHTML = svgIcon(UI_ICONS.smartphone, 17);
// 휴대폰(웹) 버전은 자기가 열린 웹앱 주소를 쓴다 (messenger/web/platform-web.js)
const appUrl = () => window.kis.appUrl || localStorage.getItem('kis_app_url') || DEFAULT_APP_URL;
// Windows 데스크톱(Electron): alert/confirm 창을 닫은 뒤 입력칸에 글자가 안 쳐지는 문제가 있어
// 창 포커스를 다시 잡고, 쓰던 입력칸으로 커서를 돌려 놓는다
if (!window.kis.isWeb) {
  for (const k of ['alert', 'confirm']) {
    const orig = window[k].bind(window);
    window[k] = (...args) => {
      const before = document.activeElement;
      const r = orig(...args);
      window.kis.refocus?.();
      setTimeout(() => { if (before && before !== document.body && before.isConnected) before.focus?.(); }, 60);
      return r;
    };
  }
}
// 팝업 띄우기 — PC 설정 → 알림 설정에서 끈 종류·방해 금지 시간이면 띄우지 않는다 (알림함·대화 목록에는 그대로 남음)
// (window.kis 는 preload 가 넘긴 객체라 고치지 않고 여기서 감싼다)
const showPopup = (item) => (window.kis.isWeb || allowPopup(item) ? window.kis.showPopup(item) : undefined);

// ── 로그인 ─────────────────────────────────────────────
$('appUrl').value = appUrl();
$('btnSaveUrl').onclick = () => { localStorage.setItem('kis_app_url', $('appUrl').value.trim()); $('loginMsg').textContent = '저장했습니다.'; };
$('btnLogin').onclick = async () => {
  $('btnLogin').disabled = true;
  $('loginMsg').textContent = '브라우저에서 로그인을 기다리는 중…';
  try {
    const token = await window.kis.startLogin(appUrl());
    await signInWithCustomToken(auth, token);
  } catch (e) {
    $('loginMsg').textContent = '로그인에 실패했습니다: ' + (e.message || e);
  } finally {
    $('btnLogin').disabled = false;
  }
};
// 휴대폰(웹) 버전: 웹앱 계정 연결에서 돌아왔거나 연결 코드로 받은 토큰으로 로그인 (데스크톱에는 없는 함수)
window.kis.onLoginToken?.((token) => {
  $('loginMsg').textContent = '로그인하는 중…';
  signInWithCustomToken(auth, token).catch((e) => { $('loginMsg').textContent = '로그인에 실패했습니다: ' + (e.message || e); });
});
$('btnLogout').onclick = async () => {
  try { await window.kis.beforeLogout?.(); } catch {} // 휴대폰: 이 기기 알림 해제
  signOut(auth);
};
$('btnPhone').onclick = () => openWebLink('/messenger-phone'); // PC: 휴대폰 연결 코드·QR (웹앱 화면)

onAuthStateChanged(auth, async (user) => {
  stopAll();
  if (!user) {
    window.kis.setAuthBridge?.(null);
    $('login').classList.remove('hidden');
    $('main').classList.add('hidden');
    window.kis.needLogin(); // 트레이로 숨어 시작했어도 로그인 창을 띄운다
    return;
  }
  const email = lc(user.email || user.uid);
  const snap = await getDoc(doc(db, 'users', email));
  const p = snap.exists() ? snap.data() : null;
  if (!p || (NON_STAFF_ROLES.includes(p.role) && !p.isAdmin)) {
    $('loginMsg').textContent = '교직원 계정만 사용할 수 있습니다.';
    await signOut(auth);
    return;
  }
  S.me = { email, name: p.name || email, role: p.role || '', dept: p.dept || '', isAdmin: !!p.isAdmin };
  $('meName').textContent = S.me.name;
  $('meAv').outerHTML = avatarHtml(S.me.name, email, p.photoURL).replace('class="avatar"', 'class="avatar me-av" id="meAv"');
  $('meRole').textContent = S.me.role;
  $('btnNotice').classList.toggle('hidden', !canNotice());
  $('login').classList.add('hidden');
  $('main').classList.remove('hidden');
  await Promise.all([loadStaff(), loadPrefs()]); // 교직원 명단·개인 설정을 동시에
  startListeners();
  startDutyReminder();
  startPresence();
  // 휴대폰(웹) 버전: 알림 기기 등록·웹 API 호출에 쓰는 로그인 정보
  window.kis.setAuthBridge?.({ email, name: S.me.name, getIdToken: () => auth.currentUser?.getIdToken() });
  // 접속할 때마다 아직 제출하지 않은 업무를 다시 팝업 (마감 지난 업무는 빨강·흰색 깜빡임)
  setTimeout(() => runTaskReminder(), 1500);
  startMorningTaskReminder();
});

function runTaskReminder() {
  const now = new Date();
  // 아침 알림 시각 이후에 접속해 이미 알렸으면, 그날 아침 알림은 다시 띄우지 않는다
  if (now.getHours() * 60 + now.getMinutes() >= MORNING_REMIND_MIN) localStorage.setItem(remindDayKey(), ymdLocal(now));
  remindPendingTasks().catch((e) => console.warn('미처리 업무 알림 실패:', e));
  // 결재하지 않은 문서: 평일 08:30 이후 하루 한 번 (알림함 고정 ID로 중복 방지)
  remindPendingApprovals().catch((e) => console.warn('미처리 결재 알림 실패:', e));
  // 인수인계 작성 요청: 수신함 팝업이 먼저 뜰 수 있도록 조금 늦게 검사 (같은 접속에서 이미 띄웠으면 생략)
  setTimeout(() => remindPendingHandover().catch((e) => console.warn('인수인계 알림 실패:', e)), 4000);
}

// ── 인수인계서 작성 요청 재알림 ─────────────────────────
// 웹앱 교무부장 [팝업 발송]으로 공지가 켜져 있고(잠금 아님), 내가 대상 교원인데 아직 제출하지 않았으면 팝업.
// 제출 판정은 웹앱 교무부장 명렬표와 같음: 제출 완료(작성자 수정 불가 상태) 문서가 1건이라도 있으면 완료.
const HANDOVER_EDITABLE = ['DRAFT', 'REJECTED', 'REVISION_REQUESTED'];
let handoverPopupShownThisSession = false;
async function getMyPendingHandoverNotice() {
  if (!S.me) return null;
  const ns = await getDoc(doc(db, 'settings', 'handover_notice'));
  if (!ns.exists()) return null;
  const n = ns.data();
  if (!n.active) return null;
  const year = n.year;
  const lock = await getDoc(doc(db, 'settings', `handover_lock_${year}`)).catch(() => null);
  if (lock?.exists() && lock.data().isLocked) return null;
  const me = S.me.email;
  if (n.recipientEmails?.length && !n.recipientEmails.map(lc).includes(me)) return null;
  if (n.eligibleEmails?.length && !n.eligibleEmails.map(lc).includes(me)) return null;
  if (!n.eligibleEmails?.length && !n.recipientEmails?.length) return null; // 대상 목록 없는 옛 공지는 메신저에서 띄우지 않음
  const ds = await getDocs(query(collection(db, 'handover_documents'), where('authorEmail', '==', me)));
  const submitted = ds.docs.map((d) => d.data()).some((d) => !d.isFixture && d.year === year && d.status && !HANDOVER_EDITABLE.includes(d.status));
  return submitted ? null : n;
}
// 내가 차년도 인수자로 지정됐는데 아직 확인·서명하지 않은 인계서 (웹앱 isHandoverAwaitingSuccessorSignature 와 같은 기준, 잠금 시 제외)
const HANDOVER_SUCCESSOR_QUEUE = ['SUBMITTED_WAITING_ACADEMIC_HEAD', 'SUBMITTED_WAITING_SUCCESSOR', 'ASSIGNED_TO_SUCCESSOR'];
let successorPopupShownThisSession = false;
async function getMyUncheckedSuccessorHandovers() {
  if (!S.me) return [];
  const me = lc(S.me.email);
  // 분장표로 연결된 인수자 목록(targetSuccessorEmails) + 예전 단일 인수자(targetSuccessorEmail)
  const [single, multi] = await Promise.all([
    getDocs(query(collection(db, 'handover_documents'), where('targetSuccessorEmail', '==', me))),
    getDocs(query(collection(db, 'handover_documents'), where('targetSuccessorEmails', 'array-contains', me))),
  ]);
  const byId = new Map();
  [single, multi].forEach((snap) => snap.docs.forEach((d) => byId.set(d.id, d.data())));
  const receiversOf = (d) => (Array.isArray(d.targetSuccessorEmails) && d.targetSuccessorEmails.length ? d.targetSuccessorEmails.map(lc) : [lc(d.targetSuccessorEmail)].filter(Boolean));
  // 인수자가 여럿이면 '내' 확인 기록(successorChecks)만 본다 — 웹앱 isHandoverAwaitingSuccessorSignature(doc, me) 와 같은 기준
  const checkedByMe = (d) => (d.successorChecks ? Boolean(d.successorChecks[me]) : Boolean(d.successorChecked));
  const list = [...byId.values()].filter((d) => !d.isFixture && HANDOVER_SUCCESSOR_QUEUE.includes(d.status) && receiversOf(d).includes(me) && !checkedByMe(d));
  if (!list.length) return [];
  const year = list[0].year;
  const lock = await getDoc(doc(db, 'settings', `handover_lock_${year}`)).catch(() => null);
  if (lock?.exists() && lock.data().isLocked) return [];
  return list;
}
async function remindSuccessorHandover() {
  if (successorPopupShownThisSession) return;
  const list = await getMyUncheckedSuccessorHandovers();
  if (!list.length || successorPopupShownThisSession) return;
  successorPopupShownThisSession = true;
  const duties = [...new Set(list.map((d) => d.primaryDuty).filter(Boolean))];
  showPopup({
    type: 'popup',
    id: 'remind_handover_successor',
    kindLabel: '⏰ 인수 확인 대기',
    title: `[인수 확인 요청] 업무 인수인계서 ${list.length}건`,
    body: `인계받을 인수인계서를 확인하고 서명해 주세요.
인수 업무: ${duties.join(', ') || '-'}
확인을 마칠 때까지 메신저를 켤 때마다 알려 드립니다.`,
    fromName: '인수인계 알림',
    link: '/handover-write?type=receive',
    linkLabel: '인수 확인하기',
    at: new Date().toISOString(),
  });
}
// ── 비품 인계서 (학급·특별실) — 업무 인수인계와 같은 절차 ──
// 작성 요청: settings/fixture_handover_notice 가 켜져 있고 내가 대상인데 제출한 비품 인계서가 없으면 팝업
// 인수 확인: 내가 인수자로 지정된 비품 인계서 중 아직 확인·서명하지 않은 것이 있으면 팝업
const FIXTURE_EDITABLE = ['DRAFT', 'REJECTED'];
let fixtureSuccessorPopupShownThisSession = false;
async function isHandoverLocked(year) {
  const lock = await getDoc(doc(db, 'settings', `handover_lock_${year}`)).catch(() => null);
  return !!(lock?.exists() && lock.data().isLocked);
}
async function getMyPendingFixtureNotice() {
  if (!S.me) return null;
  const ns = await getDoc(doc(db, 'settings', 'fixture_handover_notice'));
  if (!ns.exists()) return null;
  const n = ns.data();
  if (!n.active || (await isHandoverLocked(n.year))) return null;
  const me = S.me.email;
  if (n.recipientEmails?.length && !n.recipientEmails.map(lc).includes(me)) return null;
  if (!n.eligibleEmails?.map(lc).includes(me)) return null;
  const ds = await getDocs(query(collection(db, 'handover_documents'), where('authorEmail', '==', me)));
  const submitted = ds.docs.map((d) => d.data()).some((d) => d.isFixture && d.year === n.year && d.status && !FIXTURE_EDITABLE.includes(d.status));
  return submitted ? null : n;
}
async function getMyUncheckedFixtures() {
  if (!S.me) return [];
  const ds = await getDocs(query(collection(db, 'handover_documents'), where('successorEmail', '==', S.me.email)));
  const list = ds.docs.map((d) => d.data()).filter((d) => d.isFixture && d.status === 'SUBMITTED_WAITING_SUCCESSOR' && !d.successorChecked);
  if (!list.length || (await isHandoverLocked(list[0].year))) return [];
  return list;
}
const fixtureRoom = (d) => (d.type === 'CLASSROOM' ? `${d.grade || '?'}학년 ${d.classNum || '?'}반` : d.roomName || '특별실');
async function remindFixtureHandover() {
  // 비품 인계서 작성 요청은 업무 인수인계서와 합쳐 remindPendingHandover 에서 1건으로 알린다
  if (!fixtureSuccessorPopupShownThisSession) {
    const list = await getMyUncheckedFixtures();
    if (list.length && !fixtureSuccessorPopupShownThisSession) {
      fixtureSuccessorPopupShownThisSession = true;
      showPopup({
        type: 'popup', id: 'remind_fixture_successor', kindLabel: '⏰ 비품 인수 확인 대기',
        title: `[비품 인수 확인 요청] 비품 인계서 ${list.length}건`,
        body: `인계받을 비품 인계서를 확인하고 서명해 주세요.
인수 학급·특별실: ${[...new Set(list.map(fixtureRoom))].join(', ')}
확인을 마칠 때까지 메신저를 켤 때마다 알려 드립니다.`,
        fromName: '인수인계 알림', link: '/handover-write?type=fixture-receive', linkLabel: '인수 확인하기', at: new Date().toISOString(),
      });
    }
  }
}

// 인수인계서 제출 기한 판정 (웹앱 src/lib/handover/handoverDeadline.ts 와 같은 기준: D-1 부터 임박 → 깜빡임)
function handoverDeadlineInfo(deadline) {
  if (!deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return null;
  const [y, m, d] = deadline.split('-').map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const daysLeft = Math.round((new Date(y, m - 1, d).getTime() - today) / 86400000);
  const label = daysLeft > 0 ? `D-${daysLeft}` : daysLeft === 0 ? '오늘 마감' : `마감 ${-daysLeft}일 지남`;
  return { daysLeft, label, urgent: daysLeft <= 1 };
}

// 업무·비품 인수인계서 통합 작성 요청: 둘 중 하나라도 미제출이면 팝업 1건 (작성 창에서 탭으로 선택)
async function getMyPendingHandoverWrite() {
  const [duty, fixture] = await Promise.all([
    getMyPendingHandoverNotice().catch(() => null),
    getMyPendingFixtureNotice().catch(() => null),
  ]);
  if (!duty && !fixture) return null;
  return {
    notice: duty || fixture,
    label: duty && fixture ? '업무 인수인계서 · 비품 인계서' : duty ? '업무 인수인계서' : '비품 인계서',
    statusText: await myHandoverStatusText((duty || fixture).year, !!duty, !!fixture).catch(() => ''),
    // 작성 창을 바로 열지 않고 학년 말 인수인계 페이지(업무 선택 화면)로 이동
    // 미제출 인계서마다 바로가기 버튼: 첫 번째는 기본 버튼, 나머지는 extraLinks 로 팝업에 함께 표시
    link: duty ? HANDOVER_LINK_DUTY : HANDOVER_LINK_FIXTURE,
    linkLabel: duty ? '업무 인계서로' : '비품 인계서로',
    extraLinks: duty && fixture ? [{ label: '비품 인계서로', link: HANDOVER_LINK_FIXTURE }] : [],
  };
}

const HANDOVER_LINK_DUTY = '/teacher/handover?mainTab=duty&tab=my';
const HANDOVER_LINK_FIXTURE = '/teacher/handover?mainTab=fixture';
// 내 인계서 상태를 종류별로 풀어 쓴다: 임시저장만 하고 '작성했다'고 여기거나, 업무만 내고 비품을 잊은 경우를 바로 알 수 있게
async function myHandoverStatusText(year, dutyPending, fixturePending) {
  const ds = await getDocs(query(collection(db, 'handover_documents'), where('authorEmail', '==', S.me.email)));
  const mine = ds.docs.map((d) => d.data()).filter((d) => d.year === year);
  const line = (label, list, editable, pending) => {
    // 팝업 본문은 4줄까지만 보이므로 한 줄에 들어가게 짧게 쓴다
    if (!pending) return list.some((d) => d.status && !editable.includes(d.status)) ? `✅ ${label}: 제출 완료` : null;
    if (list.some((d) => d.status === 'DRAFT')) return `📝 ${label}: 임시저장만 됨 (제출 필요)`;
    if (list.some((d) => d.status === 'REJECTED' || d.status === 'REVISION_REQUESTED')) return `↩️ ${label}: 반려됨 (다시 제출)`;
    return `⬜ ${label}: 미제출`;
  };
  return [
    line('업무 인수인계서', mine.filter((d) => !d.isFixture), HANDOVER_EDITABLE, dutyPending),
    // 비품 인계서가 따로 있다는 것을 모르는 교원이 많아 무엇인지 함께 적는다
    line('비품 인계서(학급·특별실)', mine.filter((d) => d.isFixture), FIXTURE_EDITABLE, fixturePending),
  ].filter(Boolean).join('\n');
}

// 작성 요청 재알림은 하루 한 번만 (메신저를 다시 켜거나 재로그인할 때마다 뜨지 않게). 새로 보낸 작성 요청 팝업은 따로 뜬다.
const handoverRemindDayKey = () => `kis_handover_remind_day_${S.me?.email || ''}`;
async function remindPendingHandover() {
  remindSuccessorHandover().catch((e) => console.warn('인수 확인 알림 실패:', e));
  setTimeout(() => remindFixtureHandover().catch((e) => console.warn('비품 인수인계 알림 실패:', e)), 600);
  if (handoverPopupShownThisSession) return;
  if (localStorage.getItem(handoverRemindDayKey()) === ymdLocal(new Date())) return;
  const w = await getMyPendingHandoverWrite();
  if (!w || handoverPopupShownThisSession) return;
  handoverPopupShownThisSession = true;
  localStorage.setItem(handoverRemindDayKey(), ymdLocal(new Date()));
  const dl = handoverDeadlineInfo(w.notice.deadline);
  showPopup({
    type: 'popup',
    id: 'remind_handover',
    kindLabel: dl?.urgent ? '🚨 인수인계서 마감 임박' : '⏰ 인수인계서 미제출',
    title: `[${dl?.urgent ? (dl.daysLeft > 0 ? `마감 임박 ${dl.label}` : dl.label) : '미제출'}] ${w.notice.title || '학년 말 인수인계서 작성 요청'}`,
    urgent: !!dl?.urgent,
    // 제출 현황을 맨 앞에 (본문은 4줄까지만 보임)
    body: `${w.statusText || `미제출: ${w.label}`}${dl ? `\n제출 기한: ${w.notice.deadline} (${dl.label})` : ''}\n${w.notice.message || ''}\n요청: ${w.notice.requestedByName || '교무부장'} · 모두 제출할 때까지 하루 한 번 알려 드립니다.`,
    fromName: w.notice.requestedByName || '',
    link: w.link,
    linkLabel: w.linkLabel,
    extraLinks: w.extraLinks,
    at: new Date().toISOString(),
  });
}

// ── 매일 아침 미처리 업무 재알림: 메신저를 켜 둔 채로 지내는 교사에게도 평일 08:30 에 다시 알린다 ──
const MORNING_REMIND_MIN = 8 * 60 + 30;
const remindDayKey = () => `kis_task_remind_day_${S.me?.email || ''}`;
let morningRemindTimer = null;
function startMorningTaskReminder() {
  clearInterval(morningRemindTimer);
  const tick = () => {
    if (!S.me) return;
    const now = new Date();
    const dow = now.getDay();
    if (dow === 0 || dow === 6) return; // 주말 제외
    if (now.getHours() * 60 + now.getMinutes() < MORNING_REMIND_MIN) return;
    if (localStorage.getItem(remindDayKey()) === ymdLocal(now)) return; // 오늘 이미 알림
    // 인수인계 미제출·인수 미확인도 매일 아침 다시 알린다 (기한 임박 시 깜빡임)
    handoverPopupShownThisSession = false;
    successorPopupShownThisSession = false;
    fixtureSuccessorPopupShownThisSession = false;
    runTaskReminder();
  };
  morningRemindTimer = setInterval(tick, 60 * 1000);
}

// ── 미처리 업무 재알림 ─────────────────────────────────
// 메신저를 켜거나 로그인할 때마다, 나에게 할당됐지만 아직 제출하지 않은 웹앱 업무를 팝업으로 다시 띄운다.
// 업무 요청 묶음 팝업 1개로 띄운다: 1건이면 그 업무(바로 처리 가능), 여러 건이면 급한 순(마감 지난 것 → 마감 가까운 것) 목록 + 건수.
const ymdLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function isTaskSubmittedByMe(task) {
  const subs = task.submissions || {};
  return !!subs[S.me.email] || Object.values(subs).some((x) => lc(x?.submitterEmail) === S.me.email);
}
// 지금도 내가 처리해야 하는 업무인가: 대상자에 포함 + 미제출 + 마감(closed)·요청자 완료 확인 전
// 웹앱 '나의 업무'에서 내 목록에서 숨긴 완료 업무 (hiddenBy) — 메신저 업무 탭에서도 제외
const isHiddenByMe = (task) => (task.hiddenBy || []).some((e) => lc(e) === S.me.email);
// 전출 건강기록부 요청: 보건교사 중 누구든 [출력 완료](또는 예전 방식의 파일 제출)를 하면 끝난 업무
// (웹앱 transferHealthRecordService.isHealthRecordReady 와 같은 기준 — 개인정보 보호로 파일은 올리지 않는다)
const isHealthRecordUploaded = (task) => !!task.transferHealthRecord && Object.values(task.submissions || {}).some((x) => x?.submittedAt || x?.fileUrl);
function isTaskStillMine(task) {
  const assigned = (task.targetEmails || []).some((e) => lc(e) === S.me.email);
  return assigned && task.status !== 'closed' && !task.requesterConfirmedAt && !isTaskSubmittedByMe(task) && !isHealthRecordUploaded(task);
}
// 마감일 당일부터 '마감' (YYYY-MM-DD 문자열 비교)
const isTaskDue = (task) => !!task.deadline && task.deadline <= ymdLocal(new Date());

async function remindPendingTasks() {
  if (!S.me) return;
  // 결재 중이면 보류했다가 끝난 뒤 그때의 미처리 업무로 다시 만든다
  await showGroupPopup(buildTaskReminderPopup);
}

async function buildTaskReminderPopup() {
  if (!S.me) return null;
  const snap = await getDocs(query(collection(db, 'department_tasks'), where('targetEmails', 'array-contains', S.me.email)));
  const pending = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter(isTaskStillMine)
    .sort((a, b) => (isTaskDue(b) - isTaskDue(a)) || (a.deadline || '9999').localeCompare(b.deadline || '9999'));
  if (!pending.length) return null;

  const today = ymdLocal(new Date());
  const entryOf = (t) => {
    const due = isTaskDue(t);
    return {
      type: 'popup',
      id: `remind_${t.id}`,
      key: `task:${t.id}`,
      reminder: true,
      kindLabel: due ? '🚨 마감 지난 업무' : '⏰ 미처리 업무',
      urgent: due,
      title: `${due ? '[마감 지남] ' : '[미처리 업무] '}${t.title}`,
      short: `${due ? '[마감 지남] ' : ''}${t.title} (마감 ${t.deadline || '미지정'})`,
      body: [
        `요청자: ${t.creatorName || ''}${t.creatorDept ? ` (${t.creatorDept})` : ''}`,
        `마감: ${t.deadline || '미지정'}${due ? (t.deadline === today ? ' — 오늘 마감입니다!' : ' — 기한이 지났습니다!') : ''}`,
        (t.description || '').trim(),
      ].filter(Boolean).join('\n'),
      fromName: t.creatorName || '',
      link: `/inbox?task=${encodeURIComponent(t.id)}`,
      at: new Date().toISOString(),
    };
  };
  if (pending.length === 1) {
    // 1건: 팝업에서 바로 처리할 수 있도록 업무 정보를 붙인다
    const e = entryOf(pending[0]);
    const p = await buildPopupItem({ ...e, createdAt: new Date() });
    return { ...p, group: 'task', key: e.key, reminder: true, kindLabel: e.kindLabel, urgent: e.urgent, short: e.short };
  }
  const dueN = pending.filter(isTaskDue).length;
  return {
    type: 'popup',
    group: 'task',
    id: 'remind_tasks',
    kindLabel: dueN ? '🚨 마감 지난 업무' : '⏰ 미처리 업무',
    title: `처리하지 않은 업무가 ${pending.length}건 있습니다${dueN ? ` (마감 지남 ${dueN}건)` : ''}`,
    fromName: '업무 알림',
    link: '/inbox?task=assigned',
    at: new Date().toISOString(),
    entries: pending.map(entryOf),
  };
}

// ── 미처리 결재 문서 하루 1회 재알림 ──────────────────────
// 어제 이전에 도착해 아직 결재하지 않은 문서가 있으면 평일 08:30 이후(그 뒤에 처음 켜면 그때) 하루 한 번 알린다.
// 알림함에 날짜 고정 ID(remind_approval_YYYY-MM-DD)로 넣으므로 PC가 여러 대이거나 웹앱이 먼저 알렸으면 다시 띄우지 않는다.
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const isCarriedOver = (d) => !d.arrivedAt || d.arrivedAt < startOfToday();
async function remindPendingApprovals() {
  if (!S.me) return;
  const now = new Date();
  const dow = now.getDay();
  if (dow === 0 || dow === 6) return; // 주말 제외
  if (now.getHours() * 60 + now.getMinutes() < MORNING_REMIND_MIN) return;
  const ref = doc(db, 'messenger_inbox', S.me.email, 'items', `remind_approval_${ymdLocal(now)}`);
  if ((await getDoc(ref)).exists()) return;
  const mine = await getMyPendingApprovals(true);
  const old = mine.filter(isCarriedOver);
  if (!old.length) return;
  await setDoc(ref, {
    type: 'popup',
    source: 'approval_reminder',
    title: `[결재 대기] 결재하지 않은 문서가 ${mine.length}건 있습니다`,
    body: `어제 이전에 도착한 문서 ${old.length}건을 포함해 결재 대기 문서가 ${mine.length}건 있습니다.\n` +
      mine.slice(0, 10).map((d) => `· ${d.title}${d.requesterName ? ` — ${d.requesterName}` : ''}`).join('\n') +
      (mine.length > 10 ? `\n· 외 ${mine.length - 10}건` : ''),
    link: '/inbox',
    fromName: '전자결재',
    read: false,
    popped: false,
    createdAt: serverTimestamp(),
  });
}

// 지금 내 차례인 결재 대기 문서 (웹앱 notificationService.subscribePendingApprovals 와 같은 기준:
// 진행 중 문서의 현재 단계 결재자 이메일 또는 이름이 나). 짧은 시간 안의 반복 조회는 캐시로 대신한다.
let myApprovalsCache = { at: 0, list: [] };
const validDate = (t) => { const d = toDate(t); return d && !Number.isNaN(d.getTime()) ? d : null; };
async function getMyPendingApprovals(fresh = false) {
  if (!S.me) return [];
  if (!fresh && Date.now() - myApprovalsCache.at < 20000) return myApprovalsCache.list;
  const snap = await getDocs(query(collection(db, 'approvals'), where('status', '==', 'pending')));
  const myName = (S.me.name || '').trim();
  const list = [];
  snap.forEach((d) => {
    const x = d.data();
    const step = x.currentStep;
    const ap = typeof step === 'number' && step >= 0 ? (x.approvers || [])[step] : null;
    if (!ap) return;
    const mineTurn = lc(ap.email) === S.me.email || (myName && (ap.name || '').trim() === myName);
    if (!mineTurn) return;
    // 내 차례가 된 시각: 앞 결재자의 결재 시각, 첫 결재자면 상신 시각
    const arrivedAt = (step > 0 && validDate(x.approvers[step - 1]?.approvedAt)) || validDate(x.createdAt);
    list.push({ id: d.id, title: x.title || x.formTitle || '전자결재 문서', requesterName: x.requesterName || '', arrivedAt });
  });
  list.sort((a, b) => (b.arrivedAt?.getTime() || 0) - (a.arrivedAt?.getTime() || 0));
  myApprovalsCache = { at: Date.now(), list };
  return list;
}

// ── 접속 상태 기록: 웹앱은 메신저 실행 중인 교사에게 브라우저 알림을 생략한다 ──
let presenceTimer = null;
function startPresence() {
  clearInterval(presenceTimer);
  // 휴대폰(웹) 버전은 기록하지 않는다: 'PC 메신저 실행 중' 표시이므로 (웹앱 알림 생략·휴대폰 알림 끄기 옵션 판단)
  if (window.kis.isWeb) return;
  const beat = () => S.me && setDoc(doc(db, 'messenger_presence', S.me.email), { lastSeen: serverTimestamp(), name: S.me.name }).catch(() => {});
  beat();
  presenceTimer = setInterval(beat, 2 * 60 * 1000);
}

// ── 등교지도 근무 사전 알림 (전날 11:40, 금요일은 다음 주 월요일 근무) ──
// 웹앱 notificationService.checkAndScheduleDutyNotification 과 같은 규칙.
// 메신저가 자기 알림함에 고정 ID(duty_YYYY-MM-DD)로 넣으므로 중복 발송되지 않는다.
const kisbusDb = getFirestore(initializeApp(kisbusConfig, 'kisbus'));
let dutyTimer = null;
function startDutyReminder() {
  clearInterval(dutyTimer);
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const check = async () => {
    if (!S.me) return;
    const now = new Date();
    const dow = now.getDay();
    if (dow < 1 || dow > 5) return;
    if (now.getHours() * 60 + now.getMinutes() < 11 * 60 + 40) return;
    const target = new Date(now);
    target.setDate(now.getDate() + (dow === 5 ? 3 : 1));
    const dateStr = ymd(target);
    const itemRef = doc(db, 'messenger_inbox', S.me.email, 'items', `duty_${dateStr}`);
    if ((await getDoc(itemRef)).exists()) return;
    const snap = await getDoc(doc(kisbusDb, 'config', 'morningGateDutyMulti'));
    if (!snap.exists()) return;
    const cfg = snap.data();
    let slot = null;
    for (const rows of Object.values(cfg.schedules || {})) {
      for (const row of rows || []) {
        for (const [dKey, s] of Object.entries(row.days || {})) {
          if (s && !s.isHoliday && s.dateStr === dateStr && (s.teacherName || '').trim() === S.me.name.trim()) slot = { ...s, dayOfWeekName: s.dayOfWeekName || dKey };
        }
      }
    }
    if (!slot) return;
    const st = cfg.startTimeStr || '07:40';
    const et = cfg.endTimeStr || '08:20';
    const md = `${target.getMonth() + 1}/${target.getDate()}`;
    const isMon = dow === 5;
    await setDoc(itemRef, {
      type: 'popup',
      title: isMon ? '[등교지도 알림] 월요일 아침 등교지도 근무일입니다' : `[등교지도 알림] 내일(${slot.dayOfWeekName}) 아침 등교지도 근무일입니다`,
      body: `${isMon ? '다음 주 월요일' : `내일(${slot.dayOfWeekName}요일`}${isMon ? `(${md})` : `, ${md})`} 아침 ${st}~${et} 등교지도 근무일입니다. 잊지 말고 준비해 주세요.`,
      link: '/teacher/bus',
      fromName: '등교지도',
      source: 'duty_reminder',
      read: false,
      popped: false,
      createdAt: serverTimestamp(),
    });
  };
  check().catch((e) => console.warn('등교지도 알림 확인 실패:', e));
  dutyTimer = setInterval(() => check().catch(() => {}), 5 * 60 * 1000);
}

function canNotice() {
  const o = S.org || {};
  return S.me.isAdmin || NOTICE_ROLES.includes(S.me.role) ||
    [o.principal, o.vicePrincipal, o.academicHead, o.administrativeHead].map(lc).includes(S.me.email);
}

function stopAll() {
  S.unsubs.forEach((u) => u());
  S.unsubs = [];
  clearInterval(dutyTimer);
  clearInterval(presenceTimer);
  clearInterval(morningRemindTimer);
  clearInterval(heldTimer);
  S.held = [];
  S.approvingAt = 0;
  myApprovalsCache = { at: 0, list: [] };
  S.roomUnsub?.();
  S.roomUnsub = null;
  S.roomsReady = false;
  S.inboxReady = false;
}

async function loadStaff() {
  const snap = await getDocs(collection(db, 'users'));
  S.staff.clear();
  snap.forEach((d) => {
    const p = d.data();
    if (NON_STAFF_ROLES.includes(p.role) && !p.isAdmin) return;
    S.staff.set(lc(p.email || d.id), { ...p, email: lc(p.email || d.id) });
  });
}

function startListeners() {
  // 상단바 바로가기 (관리자가 바꾸면 모든 교직원 메신저에 바로 반영)
  S.unsubs.push(onSnapshot(doc(db, 'settings', 'messengerShortcuts'), (s) => {
    S.shortcuts = s.exists() && Array.isArray(s.data().items) ? s.data().items : DEFAULT_SHORTCUTS;
    renderShortcuts();
  }));
  S.unsubs.push(onSnapshot(doc(db, 'settings', 'googleDriveConfig'), (s) => {
    S.driveUrl = (s.exists() && s.data().rootFolderUrl) || '';
  }));
  // 조직도: 웹앱 설정 변경이 바로 반영된다
  S.unsubs.push(onSnapshot(doc(db, 'settings', 'orgStructure'), (s) => {
    S.org = s.exists() ? s.data() : {};
    renderShortcuts();
    $('btnNotice').classList.toggle('hidden', !canNotice());
    renderOrg();
  }));

  // 대화방
  S.unsubs.push(onSnapshot(query(collection(db, 'messenger_rooms'), where('memberEmails', 'array-contains', S.me.email)), (s) => {
    const prev = new Map(S.rooms.map((r) => [r.id, r]));
    S.rooms = s.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (toDate(b.updatedAt)?.getTime() || 0) - (toDate(a.updatedAt)?.getTime() || 0));
    if (S.roomsReady) {
      for (const r of S.rooms) {
        const lm = r.lastMessage;
        const before = prev.get(r.id)?.lastMessage;
        const isNew = lm && lm.senderEmail !== S.me.email && toDate(lm.at)?.getTime() !== toDate(before?.at)?.getTime();
        if (isNew && !(S.openRoomId === r.id && document.hasFocus())) {
          showPopup({ type: 'chat', roomId: r.id, title: roomName(r), body: lm.text, fromName: lm.senderName, at: toDate(lm.at)?.toISOString() });
        }
      }
    }
    S.roomsReady = true;
    renderRooms();
    // 보고 있던 방이 없어졌으면(다른 참여자가 방 없애기) 대화창을 닫는다
    if (S.openRoomId && !curRoom()) $('btnRoomBack').onclick();
    else if (S.openRoomId) renderRoomHead();
  }));

  // 결재 중 여부: 웹앱이 결재 화면에서 작업하는 동안 messenger_prefs/{email}.approvingAt 을 갱신한다
  S.unsubs.push(onSnapshot(prefsRef(), (s) => {
    const was = isApprovingNow();
    S.approvingAt = validDate(s.data()?.approvingAt)?.getTime() || 0;
    if (was && !isApprovingNow()) flushHeldPopups();
    // 대화방 그룹·상단 고정: 다른 PC에서 바꿔도 바로 반영
    if (s.exists()) { Object.assign(S.prefs, normRoomPrefs(s.data())); renderRooms(); }
  }, () => {}));
  clearInterval(heldTimer);
  heldTimer = setInterval(() => flushHeldPopups(), 20 * 1000);

  // 개인 알림함
  S.unsubs.push(onSnapshot(query(collection(db, 'messenger_inbox', S.me.email, 'items'), orderBy('createdAt', 'desc'), limit(300)), (s) => {
    S.inbox = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    for (const it of S.inbox) {
      if (shouldPopInbox(it)) {
        markPopped(it);
        if (popupGroupOf(it)) {
          // 결재 요청·업무 요청: 묶음 팝업 하나에 건수만 올린다 (결재 중이면 보류했다가 끝나면 띄운다)
          const id = it.id;
          showGroupPopup(async () => {
            const cur = S.inbox.find((x) => x.id === id);
            return cur && !cur.read ? buildPopupItem(cur) : null; // 그사이 알림함에서 읽었으면 생략
          }).catch((e) => console.warn('묶음 팝업 실패:', e));
        } else {
          buildPopupItem(it).then((p) => { if (!p.skip) showPopup(p); });
        }
      }
    }
    renderInbox();
    if (S.workMode === 'todo') renderWork();
    // 휴대폰(웹) 버전: 알림을 눌러 앱이 열렸으면 알림함을 받은 뒤 해당 대화방·알림으로 이동
    if (!S.inboxReady) { S.inboxReady = true; window.kis.appReady?.(); }
  }));
}

// 팝업으로 띄울 알림함 항목인지.
// 데스크톱: 알림함 popped 표시로 한 번만 띄운다 (PC가 여러 대여도 한 번).
// 휴대폰(웹): popped 를 바꾸지 않고(PC 메신저 팝업이 사라지지 않게) 이 기기에서 띄운 것만 따로 기억한다.
//   PC 메신저가 먼저 popped 로 바꿨더라도 방금(2분 안) 온 알림이면 휴대폰 화면에도 띄운다.
const WEB_SHOWN_KEY = 'kis_msgr_shown';
const webShown = new Set(window.kis.isWeb ? JSON.parse(localStorage.getItem(WEB_SHOWN_KEY) || '[]') : []);
function shouldPopInbox(it) {
  if (it.read) return false;
  if (!window.kis.isWeb) return !it.popped;
  if (webShown.has(it.id)) return false;
  const fresh = Date.now() - (toDate(it.createdAt)?.getTime() || 0) < 2 * 60 * 1000;
  return !it.popped || fresh;
}
function markPopped(it) {
  if (!window.kis.isWeb) {
    updateDoc(doc(db, 'messenger_inbox', S.me.email, 'items', it.id), { popped: true }).catch(() => {});
    return;
  }
  webShown.add(it.id);
  localStorage.setItem(WEB_SHOWN_KEY, JSON.stringify([...webShown].slice(-300)));
}

// ── 상단바 바로가기 (settings/messengerShortcuts, 시스템 관리자가 편집) ──
// type: app = 웹앱 경로(메신저 창, 자동 로그인) / drive = 중앙 저장소 공유 드라이브 / url = 외부 링크(기본 브라우저)
const DEFAULT_SHORTCUTS = [
  { id: 'app', icon: 'kis', label: 'KIS 웹앱', type: 'app', url: '/' },
  { id: 'drive', icon: '📁', label: '공유 드라이브', type: 'drive', url: '' },
  { id: 'home', icon: '🏫', label: '학교 홈페이지', type: 'url', url: '' },
];
// 'kis' = KIS 로고 이미지(assets/logo.png), 나머지는 이모지
const SC_ICONS = ['kis', '🖥️', '📁', '🏫', '🌐', '📅', '📚', '📝', '📊', '📢', '🍱', '🚌', '🏥', '⚽', '🎵', '🔗', '📧', '☎️', '🗂️', '✅', '⭐'];
S.shortcuts = DEFAULT_SHORTCUTS;
S.driveUrl = '';
function canManageShortcuts() {
  const o = S.org || {};
  return S.me.isAdmin || ['admin', '관리자'].includes(S.me.role) || (o.systemManagers || []).map(lc).includes(S.me.email);
}
function renderShortcuts() {
  const list = S.shortcuts.filter((s) => s.type === 'drive' || s.type === 'app' || s.url);
  // 저장값(이모지)을 Lucide SVG 아이콘 타일로 표시 (매핑이 없는 값은 이모지 그대로)
  const scIcon = (ic) => {
    if (ic === 'kis') return '<img class="sc-logo" src="../assets/logo.png" alt="KIS" />';
    const m = SC_ICON_MAP[ic || '🔗'];
    return m ? `<span class="sc-ic" style="--c:${m.color}">${svgIcon(m.body, 17)}</span>` : esc(ic);
  };
  $('shortcuts').innerHTML = list.map((s, i) => `<button data-sc="${i}" title="${esc(s.label)}" aria-label="${esc(s.label)}">${scIcon(s.icon)}</button>`).join('') +
    (S.me ? `<button class="gear" id="scEdit" title="설정" aria-label="설정">${svgIcon(UI_ICONS.settings, 17)}</button>` : '');
  $('shortcuts').querySelectorAll('[data-sc]').forEach((b) => (b.onclick = () => openShortcut(list[Number(b.dataset.sc)])));
  // 설정: 알림 설정·언어·바로가기 편집(관리자) — 휴대폰은 따로 (web-push.js)
  $('scEdit')?.addEventListener('click', () => openDesktopSettings({ modal, canEditShortcuts: canManageShortcuts(), editShortcuts, onBadgeChange: renderInbox }));
}
function openShortcut(s) {
  if (s.type === 'app') return openWebLink(s.url || '/');
  if (s.type === 'drive') {
    const url = s.url || S.driveUrl;
    return url ? window.kis.openExternal(url) : alert('웹앱 설정에 공유 드라이브(중앙 저장소) 주소가 등록되어 있지 않습니다.');
  }
  window.kis.openExternal(s.url);
}
function editShortcuts() {
  let list = S.shortcuts.map((s) => ({ ...s }));
  const body = modal('바로가기 편집 (전체 교직원 공통)', `
    <div class="muted small">아이콘·이름·종류·주소를 정하세요. 이름은 마우스를 올리면 보입니다.<br/>
    종류 — 웹앱: 웹앱 경로(예: /teacher/afterschool) · 공유 드라이브: 비워 두면 중앙 저장소 · 링크: https://… 주소</div>
    <div id="scList"></div>
    <div class="row"><button id="scAdd" class="small">+ 바로가기 추가</button><span style="flex:1"></span><button id="scSave" class="primary">저장</button></div>`);
  const draw = () => {
    body.querySelector('#scList').innerHTML = list.map((s, i) => `
      <div class="sc-row" data-i="${i}">
        <select class="sc-icon" data-f="icon">${SC_ICONS.concat(SC_ICONS.includes(s.icon) ? [] : [s.icon || '🔗']).map((ic) => `<option value="${ic}" ${ic === s.icon ? 'selected' : ''}>${ic === 'kis' ? 'KIS 로고' : ic}</option>`).join('')}</select>
        <input class="sc-label" data-f="label" value="${esc(s.label)}" placeholder="이름" />
        <select class="sc-type" data-f="type">
          <option value="url" ${s.type === 'url' ? 'selected' : ''}>링크</option>
          <option value="app" ${s.type === 'app' ? 'selected' : ''}>웹앱</option>
          <option value="drive" ${s.type === 'drive' ? 'selected' : ''}>공유 드라이브</option>
        </select>
        <input class="sc-url" data-f="url" value="${esc(s.url)}" placeholder="${s.type === 'app' ? '/경로' : s.type === 'drive' ? '비우면 중앙 저장소' : 'https://'}" />
        <button class="small" data-mv="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="small" data-mv="1" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="small" data-del>삭제</button>
      </div>`).join('') || '<div class="empty">바로가기가 없습니다.</div>';
  };
  draw();
  const listEl = body.querySelector('#scList');
  listEl.addEventListener('input', (e) => { const i = e.target.closest('.sc-row')?.dataset.i; if (i != null && e.target.dataset.f) list[i][e.target.dataset.f] = e.target.value; });
  listEl.addEventListener('change', (e) => { const i = e.target.closest('.sc-row')?.dataset.i; if (i != null && e.target.dataset.f) { list[i][e.target.dataset.f] = e.target.value; if (e.target.dataset.f === 'type') draw(); } });
  listEl.addEventListener('click', (e) => {
    const i = Number(e.target.closest('.sc-row')?.dataset.i);
    if (Number.isNaN(i)) return;
    if (e.target.dataset.mv) { const j = i + Number(e.target.dataset.mv); [list[i], list[j]] = [list[j], list[i]]; draw(); }
    if (e.target.hasAttribute('data-del')) { list.splice(i, 1); draw(); }
  });
  body.querySelector('#scAdd').onclick = () => { list.push({ id: 'sc_' + Date.now(), icon: '🔗', label: '', type: 'url', url: '' }); draw(); };
  body.querySelector('#scSave').onclick = async () => {
    for (const s of list) {
      if (!s.label.trim()) return alert('이름이 비어 있는 바로가기가 있습니다.');
      if (s.type === 'url' && !/^https?:\/\//.test(s.url.trim())) return alert(`'${s.label}': 링크는 http:// 또는 https:// 로 시작해야 합니다.`);
      if (s.type === 'app' && s.url && !s.url.startsWith('/')) return alert(`'${s.label}': 웹앱 경로는 / 로 시작해야 합니다.`);
    }
    await setDoc(doc(db, 'settings', 'messengerShortcuts'), {
      items: list.map((s) => ({ id: s.id, icon: s.icon, label: s.label.trim(), type: s.type, url: s.url.trim() })),
      updatedBy: S.me.email, updatedAt: serverTimestamp(),
    });
    closeModal();
  };
}

// ── 탭 ─────────────────────────────────────────────────
document.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
function showTab(t) {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
  document.querySelectorAll('.tab').forEach((el) => el.classList.toggle('hidden', el.id !== 'tab-' + t));
  if (t === 'work') renderWork();
  if (t === 'notes') renderNotes(true);
  if (t === 'rooms') updateChipsNext(); // 숨겨져 있던 동안은 칩 너비를 잴 수 없었으므로
}

// ── 웹앱 바로가기: 웹앱 해당 페이지를 메신저 창으로 연다 (메신저 로그인 이어받기) ──
async function openWebLink(link) {
  // 외부 사이트(예: 전출자 평가 요청의 NEIS)는 자동 로그인 없이 기본 브라우저로 연다
  if (/^https?:\/\//i.test(link)) { window.kis.openExternal(link); return; }
  const base = appUrl().replace(/\/$/, '');
  const path = link.startsWith('/') ? link : '/' + link;
  try {
    const idToken = await auth.currentUser.getIdToken();
    const r = await window.kis.getWebToken(base, idToken);
    if (!r?.success) throw new Error(r?.error || '토큰 발급 실패');
    window.kis.openWeb(`${base}/messenger-auth?next=${encodeURIComponent(path)}#t=${encodeURIComponent(r.token)}&e=${encodeURIComponent(r.email)}`);
  } catch (e) {
    console.warn('웹앱 자동 로그인 실패, 기본 브라우저로 엽니다:', e);
    window.kis.openExternal(base + path);
  }
}

// ── 묶음 팝업: 결재 요청·업무 요청은 건마다 창을 띄우지 않고, 처음 뜬 창 하나에 건수만 올린다 (결재 문서와 업무 요청은 따로 묶음) ──
// 같은 묶음(group) 창이 열려 있으면 메인 프로세스가 새 창 대신 그 창으로 보낸다 (main.js openPopup).
const APPROVAL_SOURCES = ['approval_pending', 'approval_reminder', 'afterschool_evidence_vp', 'handover_vp'];
const TASK_SOURCES = ['department_task', 'department_task_update'];
const popupGroupOf = (it) => (APPROVAL_SOURCES.includes(it.source) ? 'approval' : TASK_SOURCES.includes(it.source) ? 'task' : null);

// ── 결재 중에는 묶음 팝업을 띄우지 않는다 ──
// 웹앱(브라우저·메신저 웹 창)의 결재 화면(결재함·문서 보기·방과후 증빙 결재)에서 실제로 작업하는 동안 웹앱이
// messenger_prefs/{email}.approvingAt 을 1분마다 갱신한다. 그동안 온 결재·업무 알림은 모아 두었다가,
// 결재가 끝나면(갱신이 3분 넘게 끊기면) 그때도 남아 있는 것만 묶음 팝업 하나로 띄운다.
const APPROVING_FRESH_MS = 3 * 60 * 1000;
S.approvingAt = 0;
S.held = []; // 보류한 팝업 (띄울 때 최신 상태로 다시 만드는 함수)
let heldTimer = null;
const isApprovingNow = () => !!S.approvingAt && Math.abs(Date.now() - S.approvingAt) < APPROVING_FRESH_MS;
async function showGroupPopup(make) {
  if (isApprovingNow()) { S.held.push(make); return; }
  const p = await make();
  if (p && !p.skip) showPopup(p);
}
let flushing = false;
async function flushHeldPopups() {
  if (flushing || !S.held.length || isApprovingNow()) return;
  flushing = true;
  try {
    const list = S.held.splice(0);
    myApprovalsCache.at = 0; // 결재하는 동안 바뀐 상태로 다시 확인
    for (const make of list) {
      try {
        const p = await make();
        if (p && !p.skip) showPopup(p);
      } catch (e) {
        console.warn('보류한 팝업 표시 실패:', e);
      }
    }
  } finally {
    flushing = false;
  }
}

// 결재 대기 알림(메일 본문을 옮긴 글)에서 제목·기안자를 뽑는다
const normText = (s) => String(s || '').replace(/\s+/g, ' ').trim();
function parseApprovalMail(body) {
  const b = String(body || '');
  return { title: normText(b.match(/제목:\s*(.+)/)?.[1]), requester: normText(b.match(/기안자:\s*([^(\n]+)/)?.[1]) };
}

// ── 팝업에서 바로 처리할 수 있도록 내용 첨부 ──
// 메신저 설문·의견 수합: 문항 / 웹앱 업무 요청(확인·체크·의견 작성형): 업무 정보
const QUICK_TASK_TYPES = ['acknowledgment', 'simple_check', 'text_response', 'file_submission'];
async function buildPopupItem(it) {
  // src: 'inbox' — 알림함 항목 (휴대폰은 서버 푸시로도 오므로 앱이 뒤에 있을 때 따로 알리지 않는다)
  const p = { type: it.type, id: it.id, source: it.source || null, src: 'inbox', title: (it.attachments?.length ? '📎 ' : '') + it.title, body: it.body, fromName: it.fromName, link: it.link || null, at: toDate(it.createdAt)?.toISOString() };
  const group = popupGroupOf(it);
  if (group) { p.group = group; p.key = `inbox:${it.id}`; p.short = it.title; }
  try {
    // 결재 대기 알림: 이미 결재했거나(웹앱에서 처리) 더는 내 차례가 아니면 띄우지 않는다. 해당 문서를 찾으면 그 문서로 바로 연다.
    if (it.source === 'approval_pending') {
      const mine = await getMyPendingApprovals();
      const { title, requester } = parseApprovalMail(it.body);
      const same = title ? mine.filter((d) => normText(d.title) === title) : [];
      const match = same.find((d) => !requester || normText(d.requesterName) === requester) || same[0];
      const fresh = Date.now() - (validDate(it.createdAt)?.getTime() || 0) < 2 * 60 * 1000;
      // 제목이 맞는 문서가 없어도 방금 온 알림이면 띄운다 (제목 표기 차이로 놓치지 않도록)
      if (!mine.length || (title && !match && !fresh)) p.skip = true;
      if (match) { p.key = `doc:${match.id}`; p.link = `/documents/${match.id}`; p.linkLabel = '결재하기'; }
      if (title) p.short = `${title}${requester ? ` — ${requester}` : ''}`;
      p.pendingTotal = mine.length;
    }
    // 미처리 결재 하루 1회 재알림: 띄우는 시점의 결재 대기 문서로 목록을 만든다
    if (it.source === 'approval_reminder') {
      const mine = await getMyPendingApprovals(true);
      if (!mine.some(isCarriedOver)) p.skip = true;
      else {
        p.kindLabel = '⏰ 미처리 결재';
        p.title = `결재하지 않은 문서가 ${mine.length}건 있습니다`;
        p.entries = mine.map((d) => ({
          type: 'popup',
          key: `doc:${d.id}`,
          reminder: true,
          kindLabel: '⏰ 미처리 결재',
          title: d.title,
          short: `${d.title}${d.requesterName ? ` — ${d.requesterName}` : ''}`,
          body: [`기안자: ${d.requesterName || '-'}`, d.arrivedAt ? `도착: ${fmtTime(d.arrivedAt)}` : '', isCarriedOver(d) ? '어제 이전에 도착해 아직 결재하지 않은 문서입니다.' : ''].filter(Boolean).join('\n'),
          fromName: '전자결재',
          link: `/documents/${d.id}`,
          linkLabel: '결재하기',
          pendingTotal: mine.length,
          at: p.at,
        }));
      }
    }
    if ((it.type === 'survey' || it.type === 'collect') && it.refId) {
      const s = await getDoc(doc(db, 'messenger_surveys', it.refId));
      if (s.exists()) {
        const sv = s.data();
        const closed = sv.closed || (sv.deadline && toDate(sv.deadline) < new Date());
        // 익명 설문을 이미 제출했으면 팝업에서 다시 응답하지 않는다
        const answeredAnon = sv.anonymous && (await getDoc(doc(db, 'messenger_surveys', it.refId, 'responses', S.me.email))).exists();
        if (!closed && !answeredAnon) {
          p.survey = {
            id: it.refId, kind: sv.kind, desc: sv.desc || '', questions: sv.questions,
            note: sv.anonymous ? '🔒 익명으로 제출되며 제출 후 수정할 수 없습니다.' : sv.allowFiles ? '파일 첨부는 메신저 창의 알림함에서 할 수 있습니다.' : '',
          };
        }
      }
    }
    // 회비 납부 안내·독촉 (웹앱 staffDevFinanceService): 이미 납부 확인·면제됐으면 띄우지 않고, 입금 QR을 함께 보여 준다
    if (it.source === 'staff_development_dues' || it.source === 'staff_development_dues_remind') {
      if (it.pay?.image) { p.pay = it.pay; p.linkLabel = '입금하기'; }
      const [groupId, roundId] = String(it.refId || '').split('/');
      if (groupId && roundId) {
        const r = await getDoc(doc(db, 'staff_development', groupId, 'dues_rounds', roundId));
        const mine = r.exists() ? (r.data().payers || []).find((x) => lc(x.email) === S.me.email) : null;
        if (!r.exists() || (mine && mine.status !== 'unpaid')) p.skip = true;
      }
    }
    // 인수인계서 작성 요청(업무·비품 통합): 둘 다 제출했거나 대상이 아니거나 공지가 꺼졌으면 띄우지 않는다
    if (it.source === 'handover' || it.source === 'fixture_handover') {
      const w = await getMyPendingHandoverWrite();
      if (!w) p.skip = true;
      else {
        handoverPopupShownThisSession = true;
        if (handoverDeadlineInfo(w.notice.deadline)?.urgent) p.urgent = true; // 기한 임박 → 깜빡임 경고
        // 보낸 시점 안내 대신 지금 내 제출 현황(무엇이 미제출인지)을 보여 준다
        if (w.statusText) {
          const dl = handoverDeadlineInfo(w.notice.deadline);
          p.body = `${w.statusText}${dl ? `\n제출 기한: ${w.notice.deadline} (${dl.label})` : ''}\n${w.notice.message || ''}`;
        }
      }
      // 미제출 인계서로 바로 이동 (예전에 보낸 /handover-write 링크도 전환)
      p.link = w?.link || HANDOVER_LINK_DUTY;
      p.linkLabel = w?.linkLabel || '인수인계 페이지 열기';
      p.extraLinks = w?.extraLinks || [];
    }
    if (it.source === 'fixture_handover_successor') {
      if (!(await getMyUncheckedFixtures()).length) p.skip = true;
      else fixtureSuccessorPopupShownThisSession = true;
      p.link = '/handover-write?type=fixture-receive';
      p.linkLabel = '인수 확인하기';
    }
    // 인수 확인 요청: 이미 모두 확인·서명했으면 띄우지 않는다
    if (it.source === 'handover_successor') {
      if (!(await getMyUncheckedSuccessorHandovers()).length) p.skip = true;
      else successorPopupShownThisSession = true;
      p.link = '/handover-write?type=receive';
      p.linkLabel = '인수 확인하기';
    }
    // 전출자 평가 입력 요청 (웹앱 transferEvalService): 이미 [입력 완료]했으면(웹·메신저 어디서든) 다시 띄우지 않는다
    if (it.source === 'transfer_eval_request') {
      const s = it.refId ? await getDoc(doc(db, 'master_students', it.refId)) : null;
      const pending = s?.exists() ? (s.data().transferEvalRequest?.pendingEmails || []) : [];
      if (!pending.some((e) => lc(e) === S.me.email)) p.skip = true;
      else p.evalReq = { masterId: it.refId };
      p.linkLabel = '입력하러 가기';
    }
    // 전출 학생 PAPS 기록 확인 요청 (웹앱 transferPapsService): 이미 누가 답했으면 띄우지 않는다. 팝업에서 바로 답할 수 있다.
    if (it.source === 'transfer_paps_request') {
      const masterId = decodeURIComponent((it.link || '').match(/[?&]student=([^&]+)/)?.[1] || '');
      const s = masterId ? await getDoc(doc(db, 'master_students', masterId)) : null;
      const req = s?.exists() ? s.data().transferPapsRequest : null;
      if (!req || req.status !== 'requested') p.skip = true;
      else p.papsReq = { masterId, missing: (req.missingFactors || []).map((f) => (f === '체질량지수(BMI)' ? 'BMI(키/몸무게)' : f)) };
      p.linkLabel = '입력하러 가기';
    }
    const taskId = (it.link || '').match(/[?&]task=([^&]+)/)?.[1];
    if (taskId) {
      const t = await getDoc(doc(db, 'department_tasks', decodeURIComponent(taskId)));
      if (t.exists()) {
        const task = t.data();
        // 업무 요청 알림인데 이미 제출했거나·대상자가 아니거나(위임 등)·마감/완료 처리된 업무 → 팝업을 띄우지 않는다
        if ((it.source === 'department_task' || it.source === 'department_task_update') && !isTaskStillMine(task)) p.skip = true;
        // 묶음 팝업 목록: 같은 업무의 요청·변경 알림은 한 줄로
        if (group === 'task') { p.key = `task:${t.id}`; p.short = `${task.title || it.title}${task.creatorName ? ` — ${task.creatorName}` : ''}`; }
        // 마감일이 됐는데 아직 제출하지 않은 업무 → 팝업 빨강·흰색 깜빡임
        if (isTaskStillMine(task) && isTaskDue(task)) p.urgent = true;
        const byGrade = Object.values(task.targetNames || {}).some((n) => /[1-6]학년/.test(String(n)));
        if (QUICK_TASK_TYPES.includes(task.taskType) && task.status !== 'closed' && !byGrade) {
          p.task = { id: t.id, taskType: task.taskType, description: task.description || '', deadline: task.deadline || '', submitted: !!task.submissions?.[S.me.email] };
          // 전출 건강기록부: 파일 없이 [출력 완료]만 누른다 (예전 파일 제출형 요청도 같게)
          if (task.transferHealthRecord) { p.task.taskType = 'simple_check'; p.task.btnLabel = '출력 완료'; }
        }
      }
    }
  } catch (e) {
    console.warn('팝업 내용 첨부 실패:', e);
  }
  return p;
}

// 팝업에서 보낸 처리 요청 실행
window.kis.onPopupAction(async (a) => {
  const it = S.inbox.find((x) => x.id === a.itemId);
  if (a.kind === 'survey') {
    const sv = (await getDoc(doc(db, 'messenger_surveys', a.surveyId))).data();
    if (!sv) throw new Error('삭제된 설문입니다.');
    await saveSurveyResponse(a.surveyId, sv, a.answers);
  } else if (a.kind === 'task') {
    await submitWebTask(a.taskId, a.note || '', a.file || null);
  } else if (a.kind === 'eval') {
    await completeEvalRequest(a.masterId);
  } else if (a.kind === 'paps') {
    await respondPapsRequest(a.masterId, a.status);
  } else {
    throw new Error('알 수 없는 요청입니다.');
  }
  await markInboxRead(it);
  if (S.workMode === 'todo') renderWork();
  return {};
});

// 전출자 평가 입력 요청: [입력 완료] (웹앱 transferEvalService.completeTransferEval 과 같은 형식)
async function completeEvalRequest(masterId) {
  const ref = doc(db, 'master_students', masterId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('학생 계정이 없습니다 (이미 전학 처리됨).');
  const s = snap.data();
  const cur = s.transferEvalRequest;
  if (!cur) throw new Error('평가 입력 요청을 찾지 못했습니다.');
  const nowIso = new Date().toISOString();
  const targets = (cur.targets || []).map((x) => (lc(x.email) === S.me.email ? { ...x, status: 'done', doneAt: nowIso } : x));
  await updateDoc(ref, { transferEvalRequest: { ...cur, targets, pendingEmails: (cur.pendingEmails || []).filter((e) => lc(e) !== S.me.email) } });
  const g = String(s.grade || '').replace(/[^0-9]/g, ''), c = String(s.classNum || '').replace(/반$/, '');
  const label = [g ? `${g}학년` : '', c ? `${c}반` : '', s.studentNum ? `${s.studentNum}번` : '', s.nameKo || s.name || ''].filter(Boolean).join(' ');
  if (cur.requestedBy) {
    deliver([cur.requestedBy], {
      type: 'popup',
      title: `전출자 평가 입력 완료: ${label}`,
      body: `${S.me.name} 선생님이 ${label}의 교과 평가를 NEIS에 입력했습니다.`,
      link: '/teacher/homeroom?transfer=checklist',
      fromEmail: S.me.email,
      fromName: S.me.name,
      source: 'transfer_eval_done',
    }).catch((e) => console.warn('담임 알림 실패:', e));
  }
}

// 전출 학생 PAPS 기록 확인 요청에 답한다 (웹앱 transferPapsService.respondTransferPapsRequest 와 같은 형식)
// status: 'entered'(입력 완료) | 'not_measured'(PAPS 측정 미실시). 답하면 요청한 담임에게 알림을 보낸다.
async function respondPapsRequest(masterId, status) {
  if (!['entered', 'not_measured'].includes(status)) throw new Error('알 수 없는 응답입니다.');
  const ref = doc(db, 'master_students', masterId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('학생 계정이 없습니다 (이미 전학 처리됨).');
  const s = snap.data();
  const cur = s.transferPapsRequest;
  if (!cur) throw new Error('확인 요청을 찾지 못했습니다.');
  const nowIso = new Date().toISOString();
  await updateDoc(ref, { transferPapsRequest: { ...cur, status, respondedAt: nowIso, responderEmail: S.me.email, responderName: S.me.name } });
  const g = String(s.grade || '').replace(/학년$/, ''), c = String(s.classNum || '').replace(/반$/, '');
  const label = [g ? `${g}학년` : '', c ? `${c}반` : '', s.studentNum ? `${s.studentNum}번` : '', s.nameKo || s.name || ''].filter(Boolean).join(' ');
  if (cur.requestedBy) {
    deliver([cur.requestedBy], {
      type: 'popup',
      title: status === 'entered' ? `PAPS 기록 입력 완료: ${label}` : `PAPS 측정 미실시: ${label}`,
      body: status === 'entered'
        ? `${S.me.name} 선생님이 ${label}의 PAPS 기록을 입력했습니다. 전출 체크리스트에서 [PAPS 기록 내려받기]로 받으세요.`
        : `${S.me.name} 선생님이 ${label}은(는) 아직 PAPS 측정을 하지 않았다고 답했습니다. 보낼 PAPS 기록이 없으니 건강기록부만 인계하면 됩니다.`,
      link: '/teacher/homeroom?transfer=checklist',
      fromEmail: S.me.email,
      fromName: S.me.name,
      source: 'transfer_paps_response',
    }).catch((e) => console.warn('담임 알림 실패:', e));
  }
}

// 웹앱 업무 요청 제출 (웹앱 submitDepartmentTaskResponse 와 같은 형식, 확인·체크·의견 작성·파일 제출형)
// file: { name, type, data(Uint8Array) } — 팝업에서 넘어온 파일 1개 (웹앱도 제출당 파일 1개)
async function submitWebTask(taskId, note, file = null) {
  const ref = doc(db, 'department_tasks', taskId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('존재하지 않는 업무입니다.');
  const task = snap.data();
  if (task.status === 'closed') throw new Error('마감된 업무입니다.');
  const prev = task.submissions?.[S.me.email] || {};
  let fileUrl = prev.fileUrl, fileName = prev.fileName;
  if (file?.data) {
    const safeEmail = S.me.email.replace(/[^a-zA-Z0-9]/g, '_');
    const fref = storageRef(getStorage(fbApp, TASK_BUCKET), `department_tasks/${taskId}/${safeEmail}_${Date.now()}_${file.name}`);
    await uploadBytes(fref, new Blob([file.data], { type: file.type || 'application/octet-stream' }), { contentType: file.type || 'application/octet-stream' });
    fileUrl = await getDownloadURL(fref);
    fileName = file.name;
  }
  const healthRecord = !!task.transferHealthRecord;
  if (task.taskType === 'file_submission' && !fileUrl && !healthRecord) throw new Error('제출할 파일을 선택해 주세요.');
  const nowIso = new Date().toISOString();
  const submission = { submitterEmail: S.me.email, submitterName: S.me.name, submittedAt: nowIso, status: 'submitted' };
  if (note) submission.note = note;
  else if (healthRecord) submission.note = '출력 완료';
  if (fileUrl) { submission.fileUrl = fileUrl; submission.fileName = fileName || '첨부파일'; }
  const subs = { ...(task.submissions || {}), [S.me.email]: submission };
  const targets = [...new Set((task.targetEmails || []).map(lc).filter(Boolean))];
  const allDone = healthRecord || (task.category !== 'routine' && targets.length > 0 &&
    targets.every((e) => subs[e] || Object.values(subs).some((x) => lc(x?.submitterEmail) === e)));
  const updates = { submissions: subs, updatedAt: nowIso };
  if (allDone) { updates.status = 'completed'; updates.completedAt = task.completedAt || nowIso; }
  await setDoc(ref, updates, { merge: true });
  // 전출 건강기록부 출력 완료 → 담임에게 '보건실에서 받아 가세요' (웹앱 notifyHomeroomPrinted 와 같은 내용, 실패해도 처리는 유지)
  if (healthRecord && task.creatorEmail) {
    const info = task.transferHealthRecord || {};
    const [g, c] = String(info.gradeClass || '').split('-');
    const label = [g ? `${g}학년` : '', c ? `${c}반` : '', info.studentNum ? `${info.studentNum}번` : '', info.studentName || ''].filter(Boolean).join(' ');
    deliver([task.creatorEmail], {
      type: 'popup',
      title: `건강기록부 출력 완료: ${label}`,
      body: `${S.me.name} 선생님이 ${label} 학생의 건강기록부를 출력했습니다. 보건실에 가서 출력물을 받아 오세요. 받은 뒤 전출 체크리스트의 [보건실에서 건강기록부 출력물 받기]를 체크해 주세요.`,
      link: '/teacher/homeroom?transfer=checklist',
      fromEmail: S.me.email,
      fromName: S.me.name,
      source: 'transfer_health_record_printed',
    }).catch((e) => console.warn('담임 알림 실패:', e));
  }
}

// 묶음 팝업의 [확인]·[바로가기]: 묶인 알림을 모두 읽음 처리
const markIdsRead = (ids) => (ids || []).forEach((id) => markInboxRead(S.inbox.find((x) => x.id === id)).catch(() => {}));
window.kis.onNavigate((p) => {
  if (p.type === 'chat' && p.roomId) { showTab('rooms'); openRoom(p.roomId); return; }
  const it = S.inbox.find((x) => x.id === p.id);
  if (p.link) { markInboxRead(it); markIdsRead(p.ids); openWebLink(p.link); return; }
  const isNote = (it?.type || p.type) === 'note';
  showTab(isNote ? 'notes' : 'inbox');
  if (isNote) setNoteMode('recv');
  if (it) openInboxItem(it);
});
window.kis.onPopupAck((p) => {
  if (p.id) markInboxRead(S.inbox.find((x) => x.id === p.id));
  markIdsRead(p.ids);
});

// ── 조직도 ─────────────────────────────────────────────
// 그룹마다 고정 id 를 두고, 교사별 순서·접힘 상태를 messenger_prefs/{email} 에 저장한다.
function buildGroups() {
  const o = S.org || {};
  const groups = [];
  const used = new Set();
  // 같은 그룹 안에 같은 사람이 여러 역할로 나오면 한 줄로 합치고 역할을 이어 붙인다
  const add = (id, title, members) => {
    const map = new Map();
    for (const m of members) {
      const e = lc(m.email);
      if (!e) continue;
      const cur = map.get(e);
      if (cur) { if (m.tag && !cur.tags.includes(m.tag)) cur.tags.push(m.tag); }
      else map.set(e, { email: e, tags: m.tag ? [m.tag] : [] });
    }
    const list = [...map.values()].map((m) => ({ email: m.email, tag: m.tags.join(' · ') }));
    list.forEach((m) => used.add(m.email));
    if (list.length) groups.push({ id, title, members: list });
  };

  add('admin', '학교 관리자', [
    { email: o.principal, tag: '교장' },
    { email: o.vicePrincipal, tag: '교감' },
    { email: o.administrativeHead, tag: '행정실장' },
  ]);

  // 부장: 교무부장 + 부서 부장 + 학년부장
  const heads = [{ email: o.academicHead, tag: '교무부장' }];
  for (const d of o.departments || []) if (d.headEmail) heads.push({ email: d.headEmail, tag: `${d.name || '부서'} 부장` });
  for (const [g, e] of Object.entries(o.gradeHeads || {})) heads.push({ email: e, tag: `${gradeLabel(g)} 부장` });
  add('heads', '부장', heads);

  const grades = new Set([...Object.keys(o.gradeHeads || {}), ...Object.keys(o.gradeSubjects || {}), ...Object.keys(o.homerooms || {}).map((k) => k.split('-')[0])]);
  const gradeTitles = new Set([...grades].map(gradeLabel));
  const deptIntoGrade = {}; // 학년명과 같은 부서 → 해당 학년 그룹에 합침
  for (const d of o.departments || []) {
    const ms = [];
    if (d.headEmail) ms.push({ email: d.headEmail, tag: '부장' });
    for (const e of d.memberEmails || []) if (lc(e) !== lc(d.headEmail)) ms.push({ email: e, tag: (o.deptMemberDuties?.[d.id]?.[e] || []).join(', ') });
    if (gradeTitles.has((d.name || '').trim())) { deptIntoGrade[d.name.trim()] = ms; continue; }
    add(`dept:${d.id || d.name}`, d.name || '부서', ms);
  }

  // 원어민: 학년 소속 중 이름이 영어인 교사는 학년 그룹에서 빼서 'N학년 원어민' 그룹으로
  const isNative = (e) => /^[A-Za-z][A-Za-z\s.'-]*$/.test((S.staff.get(lc(e))?.name || '').trim());
  const gnum = (g) => (isNaN(Number(g)) ? 99 : Number(g));
  for (const g of [...grades].sort((a, b) => gnum(a) - gnum(b))) {
    const ms = [];
    if (o.gradeHeads?.[g]) ms.push({ email: o.gradeHeads[g], tag: '학년부장' });
    Object.entries(o.homerooms || {})
      .filter(([k]) => k.split('-')[0] === g)
      .sort(([a], [b]) => Number(a.split('-')[1]) - Number(b.split('-')[1]))
      .forEach(([k, e]) => ms.push({ email: e, tag: `${k}반 담임` }));
    (o.gradeSubjects?.[g] || []).forEach((e) => ms.push({ email: e, tag: '교과' }));
    ms.push(...(deptIntoGrade[gradeLabel(g)] || []));
    add(`grade:${g}`, gradeLabel(g), ms.filter((m) => !isNative(m.email)));
    // 학년별 원어민 그룹 (해당 학년 그룹 바로 아래)
    add(`native:${g}`, `${gradeLabel(g)} 원어민`, ms.filter((m) => isNative(m.email)).map((m) => ({ email: m.email, tag: m.tag === '교과' ? '' : m.tag })));
  }

  // 교과전담: 영어·AI·체육 등 전담 그룹을 하나로 묶고 과목명을 역할로 표시
  const subj = [];
  for (const sg of o.subjectTeacherGroups || []) (sg.teacherEmails || []).forEach((e) => subj.push({ email: e, tag: sg.categoryName }));
  add('subject', '교과전담', subj);

  const rest = [...S.staff.values()].filter((p) => !used.has(p.email)).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
  add('etc', '기타 교직원', rest.map((p) => ({ email: p.email, tag: p.role })));

  // 내 그룹 (개인 조직도): 학교 조직도 앞에 둔다. 교직원 명단(users)이나 학교 조직도 어디에도 없는 사람(퇴직 등)은 표시하지 않는다
  // (일반강사처럼 users 계정 없이 조직도 부서에만 등록된 사람도 유지)
  const mine = (S.prefs.custom || []).map((c) => ({
    id: c.id, title: c.title, custom: true,
    members: (c.emails || []).map(lc).filter((e) => S.staff.has(e) || used.has(e)).map((e) => ({ email: e, tag: staffSub(e) })),
  }));
  groups.unshift(...mine);

  // 저장된 순서 적용 (저장 이후 새로 생긴 그룹은 기본 위치대로 뒤에)
  const order = S.prefs.order || [];
  const rank = (g) => { const i = order.indexOf(g.id); return i < 0 ? order.length + groups.indexOf(g) : i; };
  return [...groups].sort((a, b) => rank(a) - rank(b));
}
function gradeLabel(g) {
  if (String(g).includes('유치원')) return '유치원';
  return /^\d+$/.test(String(g)) ? `${g}학년` : String(g);
}

// 개인 조직도 설정
// messenger_prefs/{email}: order(그룹 순서) · closed(접힌 그룹) · hidden(숨긴 그룹) · custom(내 그룹 [{id,title,emails}])
//   + 대화 목록: roomPins(상단 고정 대화방) · roomGroups(대화방 그룹 [{id,title,roomIds}]) — room-groups.js
// 계정별로 Firestore에 저장되므로 다른 PC에서 로그인해도 그대로 유지된다.
const emptyPrefs = () => ({ order: [], closed: [], hidden: [], custom: [], roomPins: [], roomGroups: [] });
S.prefs = emptyPrefs();
const prefsRef = () => doc(db, 'messenger_prefs', S.me.email);
const arr = (v) => (Array.isArray(v) ? v : []);
async function loadPrefs() {
  try {
    const s = await getDoc(prefsRef());
    const d = s.exists() ? s.data() : {};
    S.prefs = {
      order: arr(d.order), closed: arr(d.closed), hidden: arr(d.hidden),
      custom: arr(d.custom).filter((c) => c && c.id && c.title).map((c) => ({ id: String(c.id), title: String(c.title), emails: arr(c.emails).map(lc) })),
      ...normRoomPrefs(d),
    };
  } catch { S.prefs = emptyPrefs(); }
}
function savePrefs() {
  const { order, closed, hidden, custom } = S.prefs;
  // merge: 웹앱이 같은 문서에 적는 결재 중 표시(approvingAt)를 지우지 않도록
  setDoc(prefsRef(), { order, closed, hidden, custom, updatedAt: serverTimestamp() }, { merge: true }).catch((e) => {
    console.warn('조직도 설정 저장 실패:', e);
    alert('내 조직도 설정을 저장하지 못했습니다. 네트워크 연결을 확인해 주세요.\n' + (e.message || e));
  });
}
const staffSub = (e) => { const p = S.staff.get(lc(e)) || {}; return [p.dept, p.role].filter(Boolean).join(' · '); };
// 내 그룹 만들기/수정 (org-groups.js 대화상자) → 저장 후 then() 호출
// 사람 고르기 창에 쓸 명단: 교직원 명단 + 조직도 그룹에만 있는 사람(일반강사 등), exclude는 뺀다
function pickerData(exclude = []) {
  const all = buildGroups();
  const emails = new Set([...S.staff.keys(), ...all.flatMap((g) => g.members.map((m) => m.email))]);
  [S.me.email, ...exclude].forEach((e) => emails.delete(e));
  const people = [...emails].map((e) => ({ email: e, name: nameOf(e), sub: staffSub(e) || all.flatMap((g) => g.members).find((m) => m.email === e)?.tag || '' }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const groups = all.map((g) => ({ id: g.id, title: g.title, custom: !!g.custom, emails: g.members.map((m) => m.email) }));
  return { people, groups };
}
function editMyGroup(group, initialEmails = [], then) {
  const { people, groups } = pickerData();
  openGroupForm({ modal, closeModal, esc, avatarHtml, people, groups }, group, initialEmails.filter((e) => e !== S.me.email), ({ title, emails }) => {
    if (group?.id) {
      S.prefs.custom = S.prefs.custom.map((c) => (c.id === group.id ? { ...c, title, emails } : c));
    } else {
      const id = 'my:' + Date.now().toString(36);
      S.prefs.custom = [...S.prefs.custom, { id, title, emails }];
      // 새 그룹은 맨 위에
      const ids = buildGroups().map((g) => g.id).filter((x) => x !== id);
      S.prefs.order = [id, ...ids];
    }
    savePrefs();
    renderOrg();
    then?.();
  }, then);
}
function deleteMyGroup(id) {
  const g = S.prefs.custom.find((c) => c.id === id);
  if (!g || !confirm(`'${g.title}' 그룹을 삭제할까요?\n내 메신저 조직도에서만 사라지며, 학교 조직도와 다른 사람에게는 영향이 없습니다.`)) return false;
  S.prefs.custom = S.prefs.custom.filter((c) => c.id !== id);
  for (const k of ['order', 'closed', 'hidden']) S.prefs[k] = S.prefs[k].filter((x) => x !== id);
  savePrefs();
  renderOrg();
  return true;
}
function setGroupHidden(id, hide) {
  const set = new Set(S.prefs.hidden);
  hide ? set.add(id) : set.delete(id);
  S.prefs.hidden = [...set];
  savePrefs();
  renderOrg();
}

function renderOrg() {
  const q = $('orgSearch').value.trim().toLowerCase();
  const closedSet = new Set(S.prefs.closed);
  const hiddenSet = new Set(S.prefs.hidden);
  const all = buildGroups();
  const html = all.map((g) => {
    // 숨긴 그룹은 평소엔 감추고, 검색할 때는 그 그룹 사람도 찾을 수 있게 포함
    if (hiddenSet.has(g.id) && !q) return '';
    const ms = g.members.filter((m) => !q || g.title.toLowerCase().includes(q) || nameOf(m.email).toLowerCase().includes(q) || (m.tag || '').toLowerCase().includes(q));
    if (!ms.length) return '';
    const allSel = ms.every((m) => S.selected.has(m.email));
    const closed = closedSet.has(g.id) && !q;
    return `<div class="grp ${closed ? 'closed' : ''} ${g.custom ? 'mine' : ''}" data-g="${esc(g.id)}" data-title="${esc(g.title)}" ${g.custom ? 'data-custom="1"' : ''}>
      <div class="grp-head"><span class="caret">${closed ? '▸' : '▾'}</span>
        <input type="checkbox" class="gchk" ${allSel ? 'checked' : ''} data-emails="${esc(ms.map((m) => m.email).join(','))}" />
        ${g.custom ? '<span class="mine-star" title="내 그룹">★</span>' : ''}${esc(g.title)} <span class="cnt">${ms.length}</span></div>
      <div class="grp-body">${ms.map((m) => `
        <label class="person ${m.email === S.me.email ? 'me' : ''}">
          <input type="checkbox" class="pchk" data-email="${esc(m.email)}" ${S.selected.has(m.email) ? 'checked' : ''} />
          ${avatarHtml(nameOf(m.email), m.email)}
          <span class="name">${esc(nameOf(m.email))}</span><span class="tag">${esc(m.tag || '')}</span>
        </label>`).join('')}</div></div>`;
  }).join('');
  const nHidden = all.filter((g) => hiddenSet.has(g.id)).length;
  $('orgTree').innerHTML = (html || '<div class="empty">표시할 교직원이 없습니다.</div>') +
    (nHidden && !q ? `<button class="hidden-note" id="hiddenNote" type="button">숨긴 그룹 ${nHidden}개 · 편집에서 다시 표시</button>` : '');
  updateSelBar();
}
$('orgSearch').oninput = renderOrg;
$('orgTree').addEventListener('click', (e) => {
  if (e.target.id === 'hiddenNote') return $('btnOrgEdit').onclick();
  const head = e.target.closest('.grp-head');
  if (head && !e.target.classList.contains('gchk')) {
    const id = head.parentElement.dataset.g;
    const set = new Set(S.prefs.closed);
    set.has(id) ? set.delete(id) : set.add(id);
    S.prefs.closed = [...set];
    savePrefs();
    renderOrg();
  }
});

// 조직도 편집: 그룹 순서(↑↓) · 기본 펼침 · 표시/숨김 · 내 그룹 만들기/수정/삭제
$('btnOrgEdit').onclick = () => {
  const toList = () => buildGroups().map((g) => ({
    id: g.id, title: g.title, custom: !!g.custom, count: g.members.length,
    open: !S.prefs.closed.includes(g.id), shown: !S.prefs.hidden.includes(g.id),
  }));
  let list = toList();
  const body = modal('내 조직도 편집', `
    <div class="muted small">이 설정은 내 메신저에만 적용되며 학교 조직도는 바뀌지 않습니다. 다른 PC에서 로그인해도 그대로 유지됩니다.</div>
    <div class="row"><button id="oeNew" class="small">★ 내 그룹 만들기</button><span style="flex:1"></span>
      <span class="muted small">표시 · 펼침 · 순서</span></div>
    <div id="oeList"></div>
    <div class="row"><button id="oeReset" class="ghost small" title="순서·펼침·숨김을 처음 상태로 (내 그룹은 유지)">기본값으로</button><span style="flex:1"></span><button id="oeSave" class="primary">저장</button></div>`);
  const draw = () => {
    body.querySelector('#oeList').innerHTML = list.map((g, i) => `
      <div class="oe-row ${g.shown ? '' : 'off'}" data-i="${i}">
        <span class="oe-title">${g.custom ? '<span class="mine-star">★</span>' : ''}${esc(g.title)} <span class="muted small">${g.count}</span></span>
        ${g.custom ? `<button class="ghost small" data-edit title="그룹 이름·구성원 수정">수정</button><button class="ghost small oe-del" data-del title="내 그룹 삭제">삭제</button>` : ''}
        <label class="small" title="조직도에 이 그룹 표시"><input type="checkbox" data-shown ${g.shown ? 'checked' : ''} /> 표시</label>
        <label class="small" title="조직도를 열 때 펼쳐 둠"><input type="checkbox" data-open ${g.open ? 'checked' : ''} ${g.shown ? '' : 'disabled'} /> 펼침</label>
        <button class="small" data-mv="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">↑</button>
        <button class="small" data-mv="1" ${i === list.length - 1 ? 'disabled' : ''} aria-label="아래로">↓</button>
        <button class="small" data-top ${i === 0 ? 'disabled' : ''}>맨 위</button>
      </div>`).join('');
  };
  // 편집 중인 상태를 설정에 반영 (내 그룹 만들기·수정으로 대화상자를 오갈 때 변경이 사라지지 않도록)
  const commit = () => {
    S.prefs.order = list.map((g) => g.id);
    S.prefs.closed = list.filter((g) => !g.open).map((g) => g.id);
    S.prefs.hidden = list.filter((g) => !g.shown).map((g) => g.id);
  };
  const reopen = () => $('btnOrgEdit').onclick();
  draw();
  body.querySelector('#oeList').addEventListener('click', (e) => {
    const i = Number(e.target.closest('.oe-row')?.dataset.i);
    if (Number.isNaN(i)) return;
    if (e.target.dataset.mv) {
      const j = i + Number(e.target.dataset.mv);
      [list[i], list[j]] = [list[j], list[i]];
      draw();
    } else if (e.target.hasAttribute('data-top')) {
      list.unshift(list.splice(i, 1)[0]);
      draw();
    } else if (e.target.hasAttribute('data-edit')) {
      commit();
      const c = S.prefs.custom.find((x) => x.id === list[i].id);
      if (c) editMyGroup(c, [], reopen);
    } else if (e.target.hasAttribute('data-del')) {
      commit();
      if (deleteMyGroup(list[i].id)) { list = toList(); draw(); }
    }
  });
  body.querySelector('#oeList').addEventListener('change', (e) => {
    const i = Number(e.target.closest('.oe-row')?.dataset.i);
    if (e.target.hasAttribute('data-open')) list[i].open = e.target.checked;
    if (e.target.hasAttribute('data-shown')) { list[i].shown = e.target.checked; draw(); }
  });
  body.querySelector('#oeNew').onclick = () => { commit(); editMyGroup(null, selectedOthers(), reopen); };
  body.querySelector('#oeReset').onclick = () => {
    S.prefs = { ...emptyPrefs(), custom: S.prefs.custom };
    list = toList();
    draw();
  };
  body.querySelector('#oeSave').onclick = () => {
    commit();
    savePrefs();
    closeModal();
    renderOrg();
  };
};
$('orgTree').addEventListener('change', (e) => {
  if (e.target.classList.contains('pchk')) {
    e.target.checked ? S.selected.add(e.target.dataset.email) : S.selected.delete(e.target.dataset.email);
  } else if (e.target.classList.contains('gchk')) {
    e.target.dataset.emails.split(',').forEach((m) => (e.target.checked ? S.selected.add(m) : S.selected.delete(m)));
  }
  renderOrg();
});
// 이름 더블클릭 → 바로 쪽지 보내기 (1:1 대화는 우클릭 메뉴)
// 첫 클릭의 체크박스 change → renderOrg()가 목록을 다시 그려 두 클릭의 대상 요소가 달라지므로
// 브라우저 'dblclick'은 발생하지 않는다. 대신 click 이벤트의 연속 클릭 횟수(e.detail)로 판별한다.
$('orgTree').addEventListener('click', (e) => {
  if (e.button !== 0 || e.detail !== 2) return;
  const p = e.target.closest('.person');
  if (!p || e.target.classList.contains('pchk')) return;
  const email = p.querySelector('.pchk')?.dataset.email;
  if (!email) return;
  window.getSelection()?.removeAllRanges();
  composeNote([email]);
});

// 우클릭 메뉴: 그룹 제목 → 그룹 전체, 이름 → 그 사람에게 바로 쪽지/대화방
const ctxMenu = document.createElement('div');
ctxMenu.className = 'ctx-menu hidden';
document.body.appendChild(ctxMenu);
const hideCtx = () => ctxMenu.classList.add('hidden');
document.addEventListener('click', hideCtx);
document.addEventListener('keydown', (e) => e.key === 'Escape' && hideCtx());
window.addEventListener('blur', hideCtx);
$('orgTree').addEventListener('scroll', hideCtx);
$('orgTree').addEventListener('contextmenu', (e) => {
  const person = e.target.closest('.person');
  const head = e.target.closest('.grp-head');
  if (!person && !head) return;
  e.preventDefault();
  // 내 이름 우클릭 → 나에게 쪽지 (메모·팝업 확인용)
  const isSelf = person && lc(person.querySelector('.pchk').dataset.email) === lc(S.me.email);
  const emails = isSelf ? [S.me.email] : (person ? [person.querySelector('.pchk').dataset.email] : head.querySelector('.gchk').dataset.emails.split(','))
    .filter((m) => m && m !== S.me.email);
  if (!emails.length) return hideCtx();
  const label = isSelf ? '나' : person ? `${nameOf(emails[0])} 선생님` : `${head.parentElement.dataset.title || '그룹'} (${emails.length}명)`;
  const items = isSelf ? [['✉️ 나에게 쪽지', () => composeNote(emails)]] : [
    ['✉️ 쪽지 보내기', () => composeNote(emails)],
    [person ? '💬 1:1 대화' : '💬 대화방 만들기', () => (person ? openDm(emails[0]) : createRoomDialog(emails))],
    ['📋 설문 · 의견 수합', () => composeSurvey(emails)],
  ];
  // 그룹 제목: 내 그룹 관리 · 숨기기
  if (head && !person) {
    const gEl = head.parentElement;
    const gid = gEl.dataset.g;
    if (gEl.dataset.custom) {
      const c = S.prefs.custom.find((x) => x.id === gid);
      items.push(['✏️ 내 그룹 수정', () => c && editMyGroup(c)], ['🗑️ 내 그룹 삭제', () => deleteMyGroup(gid)]);
    } else {
      items.push(['★ 이 명단으로 내 그룹 만들기', () => editMyGroup(null, emails)]);
    }
    items.push(['🙈 이 그룹 숨기기', () => setGroupHidden(gid, true)]);
  }
  showCtxMenu(e, label, items);
});
function showCtxMenu(e, label, items) {
  ctxMenu.innerHTML = `<div class="ctx-title">${esc(label)}</div>` + items.map(([t], i) => `<button data-i="${i}">${t}</button>`).join('');
  ctxMenu.querySelectorAll('button').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); hideCtx(); items[Number(b.dataset.i)][1](); }));
  ctxMenu.classList.remove('hidden');
  const { innerWidth: W, innerHeight: H } = window;
  const r = ctxMenu.getBoundingClientRect();
  ctxMenu.style.left = Math.max(4, Math.min(e.clientX, W - r.width - 4)) + 'px';
  ctxMenu.style.top = Math.max(4, Math.min(e.clientY, H - r.height - 4)) + 'px';
}
// 복사 (클립보드 API가 막힌 환경은 예전 방식으로) + 잠깐 '복사했습니다' 표시
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.style.cssText = 'position:fixed;opacity:0;left:-9999px';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } finally { ta.remove(); }
  }
  const t = document.createElement('div');
  t.className = 'copy-toast';
  t.textContent = '복사했습니다';
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 1300);
}

function updateSelBar() {
  const n = [...S.selected].filter((e) => e !== S.me.email).length;
  $('selCount').textContent = `${n}명 선택`;
  $('selCount').closest('.selbar')?.classList.toggle('has-sel', n > 0); // 휴대폰: 선택했을 때만 막대 표시
}
const selectedOthers = () => [...S.selected].filter((e) => e !== S.me.email);
$('btnClearSel').onclick = () => { S.selected.clear(); renderOrg(); };
$('btnMyGroup').onclick = () => editMyGroup(null, selectedOthers());
$('btnNote').onclick = () => composeNote(selectedOthers());
$('btnRoom').onclick = () => createRoomDialog(selectedOthers());
$('btnSurvey').onclick = () => composeSurvey(selectedOthers());
$('btnNotice').onclick = () => composeNote([...S.staff.keys()].filter((e) => e !== S.me.email), { notice: true });

// ── 모달 ───────────────────────────────────────────────
function modal(title, html) {
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = html;
  $('modal').classList.remove('modal-top'); // 상단 고정은 설정 창에서만 (desktop-settings.js)
  $('modal').classList.remove('hidden');
  return $('modalBody');
}
const closeModal = () => $('modal').classList.add('hidden');
$('modalClose').onclick = closeModal;
const chips = (emails) => `<div class="chips">${emails.slice(0, 40).map((e) => `<span class="chip">${esc(nameOf(e))}</span>`).join('')}${emails.length > 40 ? `<span class="chip">외 ${emails.length - 40}명</span>` : ''}</div>`;

// 수신자들의 알림함에 항목을 넣는다 (500건 단위 배치)
async function deliver(emails, item) {
  const list = [...new Set(emails.map(lc))];
  for (let i = 0; i < list.length; i += 400) {
    const b = writeBatch(db);
    for (const e of list.slice(i, i + 400)) {
      b.set(doc(collection(db, 'messenger_inbox', e, 'items')), { ...item, read: false, popped: false, createdAt: serverTimestamp() });
    }
    await b.commit();
  }
}

// ── 첨부파일 (웹앱 API → Google Drive 중앙 저장소 'KIS 메신저 파일', 30일 보관) ──
const MAX_FILE = 25 * 1024 * 1024;
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
async function uploadAttachment(file) {
  const idToken = await auth.currentUser.getIdToken();
  const r = await window.kis.uploadFile({ appUrl: appUrl(), idToken, name: file.name, type: file.type, data: new Uint8Array(await file.arrayBuffer()) });
  if (!r?.success) throw new Error(r?.error || '업로드 실패');
  return { id: r.file.id, name: r.file.name, size: r.file.size, expiresAt: r.file.expiresAt };
}
function attachmentList(list) {
  if (!list?.length) return '';
  return `<div class="attach">${list.map((a, i) => {
    const expired = a.expiresAt && new Date(a.expiresAt) < new Date();
    return `<div class="attach-row">📎 <span class="attach-name">${esc(a.name)}</span> <span class="muted small">${fmtSize(a.size || 0)}</span>
      ${expired ? '<span class="muted small">보관 기간 만료</span>' : `<button class="small" data-dl="${i}">저장</button>`}</div>`;
  }).join('')}<div class="muted small">첨부파일은 보낸 날부터 30일 동안 보관됩니다.</div></div>`;
}
function bindAttachments(root, list) {
  root.querySelectorAll('[data-dl]').forEach((b) => (b.onclick = async () => {
    const a = list[Number(b.dataset.dl)];
    b.disabled = true;
    b.textContent = '받는 중…';
    try {
      const idToken = await auth.currentUser.getIdToken();
      const r = await window.kis.downloadFile({ appUrl: appUrl(), idToken, id: a.id, name: a.name });
      if (!r?.success && !r?.canceled) alert(r?.error || '다운로드 실패');
    } finally {
      b.disabled = false;
      b.textContent = '저장';
    }
  }));
}

// ── 쪽지 / 전체 공지 ───────────────────────────────────
function composeNote(to, opts = {}) {
  if (!to.length) return alert('조직도에서 받는 사람을 선택해 주세요.');
  const body = modal(opts.notice ? '전체 공지' : '쪽지 보내기', `
    <label>받는 사람 (${to.length}명)</label>${chips(to)}
    <label>제목</label><input id="nTitle" value="${esc(opts.title || '')}" />
    <label>내용</label><textarea id="nBody" rows="8"></textarea>
    <label>첨부파일 <span class="muted small">(파일당 25MB 이하 · 30일 보관 후 자동 삭제)</span></label>
    <input id="nFiles" type="file" multiple />
    <div id="nFileList" class="muted small"></div>
    <label class="row"><input type="checkbox" id="nPopup" checked style="width:auto" /> 상대방 화면에 팝업으로 표시</label>
    <button id="nSend" class="primary">보내기</button>`);
  body.querySelector('#nFiles').onchange = (e) => {
    $('nFileList').textContent = [...e.target.files].map((f) => `${f.name} (${fmtSize(f.size)})`).join(', ');
  };
  body.querySelector('#nSend').onclick = async () => {
    const title = $('nTitle').value.trim();
    const text = $('nBody').value.trim();
    const files = [...$('nFiles').files];
    if (!text && !files.length) return alert('내용을 입력하거나 파일을 첨부해 주세요.');
    const big = files.find((f) => f.size > MAX_FILE);
    if (big) return alert(`${big.name}: 파일당 25MB 이하만 보낼 수 있습니다.`);
    $('nSend').disabled = true;
    let attachments = [];
    try {
      for (let i = 0; i < files.length; i++) {
        $('nSend').textContent = `파일 올리는 중 (${i + 1}/${files.length})…`;
        attachments.push(await uploadAttachment(files[i]));
      }
    } catch (e) {
      $('nSend').disabled = false;
      $('nSend').textContent = '보내기';
      return alert('파일 업로드 실패: ' + (e.message || e));
    }
    const type = opts.notice ? 'notice' : 'note';
    const subject = title || text.slice(0, 30) || `파일 ${attachments.length}개`;
    const ref = await addDoc(collection(db, 'messenger_notes'), {
      type, title: subject, body: text, attachments, to, fromEmail: S.me.email, fromName: S.me.name, createdAt: serverTimestamp(), readBy: {},
    });
    await deliver(to, { type, refId: ref.id, title: subject, body: text || attachments.map((a) => '📎 ' + a.name).join('\n'), attachments, fromEmail: S.me.email, fromName: S.me.name, popped: !$('nPopup').checked });
    closeModal();
    sentCache.at = 0; // 보낸 쪽지함 새로 고침
    if (S.noteMode === 'sent' && !$('tab-notes').classList.contains('hidden')) renderNotes(true);
    if (!opts.reply) { S.selected.clear(); renderOrg(); }
  };
}

// ── 알림함 ─────────────────────────────────────────────
const KIND = { note: ['쪽지', ''], notice: ['공지', 'notice'], popup: ['웹앱', 'popup'], survey: ['설문', 'survey'], collect: ['수합', 'survey'] };
$('inboxFilter').onchange = renderInbox;
// 쪽지(type 'note')는 [쪽지] 메뉴에서 보고, 알림함에는 공지·웹앱 알림·설문만 둔다 (알림함 문서는 하나 — 팝업도 한 번)
const isNoteItem = (i) => i.type === 'note';
function renderInbox() {
  const f = $('inboxFilter').value;
  const others = S.inbox.filter((i) => !isNoteItem(i));
  const list = others.filter((i) => f === 'all' || i.type === f || (f === 'survey' && i.type === 'collect'));
  const unread = others.filter((i) => !i.read).length;
  const noteUnread = S.inbox.filter((i) => isNoteItem(i) && !i.read).length;
  $('bInbox').textContent = unread || '';
  $('bNotes').textContent = noteUnread || '';
  window.kis.setBadge(window.kis.isWeb || loadDesktopPrefs().badge ? unread + noteUnread : 0); // 설정: 작업 표시줄 숫자
  if (S.noteMode === 'recv') renderNotes();
  else $('nRecvNum').textContent = noteUnread || '';
  $('inboxList').innerHTML = list.map((i) => {
    const [label, cls] = KIND[i.type] || ['알림', ''];
    return `<div class="item ${i.read ? '' : 'unread'}" data-id="${i.id}">
      <div class="body"><div class="title"><span class="kind ${cls}">${label}</span>${i.attachments?.length ? '📎 ' : ''}${esc(i.title)}</div>
      <div class="sub">${esc(i.fromName || '')} · ${esc((i.body || '').replace(/\s+/g, ' '))}</div></div>
      <div class="time">${fmtTime(i.createdAt)}<button class="del-btn" data-del="${i.id}" title="삭제">🗑</button></div></div>`;
  }).join('') || '<div class="empty">받은 알림이 없습니다.</div>';
}
// 알림함 삭제 (내 알림함 항목만 지운다 — 보낸 사람의 원본·확인 현황, 첨부파일에는 영향 없음)
const inboxRef = (id) => doc(db, 'messenger_inbox', S.me.email, 'items', id);
async function deleteInboxItems(ids) {
  for (let i = 0; i < ids.length; i += 400) {
    const b = writeBatch(db);
    ids.slice(i, i + 400).forEach((id) => b.delete(inboxRef(id)));
    await b.commit();
  }
}
$('btnDelRead').onclick = async () => {
  const ids = S.inbox.filter((i) => i.read && !isNoteItem(i)).map((i) => i.id);
  if (!ids.length) return alert('삭제할 읽은 알림이 없습니다.');
  if (!confirm(`읽은 알림 ${ids.length}건을 삭제할까요?\n삭제한 알림은 되돌릴 수 없습니다.`)) return;
  await deleteInboxItems(ids).catch((e) => alert('삭제 실패: ' + (e.message || e)));
};
$('inboxList').onclick = (e) => {
  const del = e.target.closest('.del-btn');
  if (del) {
    e.stopPropagation();
    if (confirm('이 알림을 삭제할까요?')) deleteDoc(inboxRef(del.dataset.del)).catch((er) => alert('삭제 실패: ' + (er.message || er)));
    return;
  }
  const el = e.target.closest('.item');
  if (el) openInboxItem(S.inbox.find((x) => x.id === el.dataset.id));
};
$('btnReadAll').onclick = async () => {
  const b = writeBatch(db);
  S.inbox.filter((i) => !i.read && !isNoteItem(i)).slice(0, 400).forEach((i) => b.update(doc(db, 'messenger_inbox', S.me.email, 'items', i.id), { read: true, popped: true }));
  await b.commit();
};
async function markInboxRead(it) {
  if (!it || it.read) return;
  await updateDoc(doc(db, 'messenger_inbox', S.me.email, 'items', it.id), { read: true, popped: true });
  if ((it.type === 'note' || it.type === 'notice') && it.refId) {
    updateDoc(doc(db, 'messenger_notes', it.refId), { [`readBy.${enc(S.me.email)}`]: serverTimestamp() }).catch(() => {});
  }
}
// q: 검색 결과에서 열었을 때 강조할 검색어
function openInboxItem(it, q = '') {
  if (!it) return;
  markInboxRead(it);
  if (it.type === 'survey' || it.type === 'collect') return openSurveyRespond(it.refId);
  const body = modal(isNoteItem(it) ? '받은 쪽지' : KIND[it.type]?.[0] || '알림', `
    <div><b>${highlight(it.title, q, esc)}</b></div>
    <div class="muted small">${esc(it.fromName || '')} · ${fmtTime(it.createdAt)}</div>
    <div class="detail-body">${highlight(it.body, q, esc)}</div>
    ${it.pay?.image ? `<div style="text-align:center;margin:10px 0"><img src="${esc(it.pay.image)}" alt="입금 QR" style="width:200px;height:200px;object-fit:contain;border:1px solid #E6E8EC;border-radius:8px;background:#fff" /><div><b>${esc(it.pay.amount)}</b></div><div class="muted small">${esc(it.pay.account || '')}</div></div>` : ''}
    ${attachmentList(it.attachments)}
    <div class="row">
      ${it.link ? `<button id="iLink" class="primary">${it.pay?.image ? '입금하기' : '웹앱에서 열기'}</button>` : ''}
      ${it.fromEmail && it.type !== 'popup' ? '<button id="iReply">답장</button><button id="iChat">대화하기</button>' : ''}
      <button id="iDel" class="danger">삭제</button>
    </div>`);
  body.querySelector('#iDel').addEventListener('click', async () => {
    if (!confirm('이 알림을 삭제할까요?')) return;
    try { await deleteDoc(inboxRef(it.id)); closeModal(); } catch (e) { alert('삭제 실패: ' + (e.message || e)); }
  });
  bindAttachments(body, it.attachments);
  body.querySelector('#iLink')?.addEventListener('click', () => { closeModal(); openWebLink(it.link); });
  body.querySelector('#iReply')?.addEventListener('click', () => composeNote([it.fromEmail], { title: 'Re: ' + it.title, reply: true }));
  body.querySelector('#iChat')?.addEventListener('click', () => { closeModal(); openDm(it.fromEmail); });
}

// ── 쪽지함: 받은 쪽지(알림함 items 중 type 'note') · 보낸 쪽지(messenger_notes) ──
document.querySelectorAll('[data-note]').forEach((b) => (b.onclick = () => setNoteMode(b.dataset.note)));
function setNoteMode(m) {
  S.noteMode = m;
  document.querySelectorAll('[data-note]').forEach((b) => b.classList.toggle('active', b.dataset.note === m));
  $('btnNoteReadAll').classList.toggle('hidden', m !== 'recv');
  $('btnNoteDelRead').classList.toggle('hidden', m !== 'recv');
  renderNotes(true);
}
const noteMatch = (q, ...parts) => !q || parts.join('\n').toLowerCase().includes(q);
let noteSeq = 0;
// fresh: 보낸 쪽지를 서버에서 다시 읽는다 (탭을 열거나 바꿀 때)
async function renderNotes(fresh = false) {
  if (!S.me) return;
  const seq = ++noteSeq;
  const q = ($('noteSearch').value || '').trim().toLowerCase();
  const recvAll = S.inbox.filter(isNoteItem);
  $('nRecvNum').textContent = recvAll.filter((i) => !i.read).length || '';
  if (S.noteMode === 'recv') {
    const list = recvAll.filter((i) => noteMatch(q, i.title, i.body, i.fromName));
    $('noteList').innerHTML = list.map((i) => {
      const from = i.fromName || nameOf(i.fromEmail);
      return `<div class="item note-item ${i.read ? '' : 'unread'}" data-id="${i.id}">
        ${avatarHtml(from, i.fromEmail)}
        <div class="body"><div class="title">${i.attachments?.length ? '📎 ' : ''}${highlight(i.title, q, esc)}</div>
        <div class="sub">${highlight(from, q, esc)} · ${highlight(snippet(i.body, q), q, esc)}</div></div>
        <div class="time">${fmtTime(i.createdAt)}<button class="del-btn" data-del="${i.id}" title="삭제" aria-label="쪽지 삭제">🗑</button></div></div>`;
    }).join('') || `<div class="empty">${q ? '검색 결과가 없습니다.' : '받은 쪽지가 없습니다.'}</div>`;
    return;
  }
  if (!sentCache.at || fresh) $('noteList').innerHTML ||= '<div class="gs-note">불러오는 중…</div>';
  let sent;
  try { sent = await loadSentNotes(fresh); } catch (e) {
    if (seq === noteSeq) $('noteList').innerHTML = `<div class="gs-note err">보낸 쪽지를 불러오지 못했습니다: ${esc(e.message || e)}</div>`;
    return;
  }
  if (seq !== noteSeq || S.noteMode !== 'sent') return;
  const list = sent.slice(0, 300).filter((n) => noteMatch(q, n.title, n.body, (n.to || []).map(nameOf).join(' ')));
  $('noteList').innerHTML = list.map((n) => {
    const to = n.to || [];
    const read = Object.keys(n.readBy || {}).length;
    return `<div class="item note-item" data-n="${n.id}">
      ${to.length === 1 ? avatarHtml(nameOf(to[0]), to[0]) : `<span class="avatar note-multi" aria-hidden="true">${to.length}</span>`}
      <div class="body"><div class="title">${n.type === 'notice' ? '<span class="kind notice">공지</span>' : ''}${n.attachments?.length ? '📎 ' : ''}${highlight(n.title, q, esc)}</div>
      <div class="sub">→ ${highlight(toNames(to), q, esc)} · ${read >= to.length && to.length ? '모두 읽음' : `읽음 ${read}/${to.length}`}</div></div>
      <div class="time">${fmtTime(n.createdAt)}</div></div>`;
  }).join('') || `<div class="empty">${q ? '검색 결과가 없습니다.' : '보낸 쪽지가 없습니다.'}</div>`;
}
let noteSearchTimer = 0;
$('noteSearch').addEventListener('input', () => { clearTimeout(noteSearchTimer); noteSearchTimer = setTimeout(() => renderNotes(), 150); });
$('noteList').onclick = (e) => {
  const q = ($('noteSearch').value || '').trim().toLowerCase();
  const del = e.target.closest('.del-btn');
  if (del) {
    e.stopPropagation();
    if (confirm('이 쪽지를 삭제할까요?\n내 쪽지함에서만 지워지며 보낸 사람에게는 영향이 없습니다.')) deleteDoc(inboxRef(del.dataset.del)).catch((er) => alert('삭제 실패: ' + (er.message || er)));
    return;
  }
  const el = e.target.closest('.item');
  if (!el) return;
  if (el.dataset.n) return openNoteStatus(el.dataset.n, q);
  openInboxItem(S.inbox.find((x) => x.id === el.dataset.id), q);
};
$('btnNoteReadAll').onclick = async () => {
  const list = S.inbox.filter((i) => isNoteItem(i) && !i.read);
  if (!list.length) return;
  const b = writeBatch(db);
  list.slice(0, 400).forEach((i) => b.update(inboxRef(i.id), { read: true, popped: true }));
  await b.commit().catch((e) => alert('읽음 처리 실패: ' + (e.message || e)));
  // 보낸 사람의 확인 현황에도 읽음으로 남긴다
  list.slice(0, 400).forEach((i) => i.refId && updateDoc(doc(db, 'messenger_notes', i.refId), { [`readBy.${enc(S.me.email)}`]: serverTimestamp() }).catch(() => {}));
};
$('btnNoteDelRead').onclick = async () => {
  const ids = S.inbox.filter((i) => i.read && isNoteItem(i)).map((i) => i.id);
  if (!ids.length) return alert('삭제할 읽은 쪽지가 없습니다.');
  if (!confirm(`읽은 쪽지 ${ids.length}건을 삭제할까요?\n삭제한 쪽지는 되돌릴 수 없습니다.`)) return;
  await deleteInboxItems(ids).catch((e) => alert('삭제 실패: ' + (e.message || e)));
};
// 쪽지 쓰기: 받는 사람 고르기 → 쪽지 작성
$('btnNoteNew').onclick = () => {
  const { people, groups } = pickerData();
  openGroupForm({
    modal, closeModal, esc, avatarHtml, people, groups,
    pick: { heading: '쪽지 받는 사람', desc: '쪽지를 받을 사람을 고르세요.', label: '받는 사람', save: '다음' },
  }, null, [], ({ emails }) => composeNote(emails, { reply: true }));
};

// ── 대화방 ─────────────────────────────────────────────
function roomName(r) {
  if (r.type === 'dm') return (r.memberEmails || []).filter((e) => e !== S.me.email).map(nameOf).join(', ') || '나와의 대화';
  return r.name || (r.memberEmails || []).map(nameOf).join(', ');
}
const lastReadMs = (r, email) => toDate(r.lastRead?.[enc(email)])?.getTime() || 0;
function isRoomUnread(r) {
  const lm = r.lastMessage;
  return lm && lm.senderEmail !== S.me.email && (toDate(lm.at)?.getTime() || 0) > lastReadMs(r, S.me.email);
}
// 대화 목록용 시각: 오늘 → 오전 9:12 / 어제 / 올해 → 12/8 / 그 외 → 2025.12.8
function fmtListTime(t) {
  const d = toDate(t);
  if (!d) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return '어제';
  return d.getFullYear() === now.getFullYear() ? `${d.getMonth() + 1}/${d.getDate()}` : `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
}
// 단체방 아바타: 다른 참여자 2명을 겹쳐 표시
function roomAvatar(r) {
  const others = (r.memberEmails || []).filter((e) => e !== S.me.email);
  if (r.type === 'dm') return avatarHtml(roomName(r), others[0]);
  if (others.length < 2) return avatarHtml(others[0] ? nameOf(others[0]) : roomName(r), others[0]);
  return `<span class="avatar-stack">${avatarHtml(nameOf(others[0]), others[0])}${avatarHtml(nameOf(others[1]), others[1])}</span>`;
}
function roomItemHtml(r) {
  const lm = r.lastMessage;
  const unread = isRoomUnread(r);
  const cnt = (r.memberEmails || []).length;
  const pinned = S.prefs.roomPins.includes(r.id);
  const who = !lm || lm.system ? '' : lm.senderEmail === S.me.email ? '나: ' : r.type === 'dm' ? '' : `${lm.senderName}: `;
  return `<div class="item room-item ${unread ? 'unread' : ''}${pinned ? ' pinned' : ''}" data-id="${r.id}">
      ${roomAvatar(r)}
      <div class="body">
        <div class="title-row"><span class="title">${esc(roomName(r))}</span>${r.type === 'dm' ? '' : `<span class="cnt">${cnt}</span>`}${pinned ? PIN_SVG : ''}</div>
        <div class="sub">${lm ? esc(who + String(lm.text || '').replace(/\s+/g, ' ')) : '<span class="muted">아직 대화가 없습니다</span>'}</div>
      </div>
      <div class="side"><span class="time">${fmtListTime(lm?.at)}</span>${unread ? '<span class="new-dot" title="안 읽은 메시지"></span>' : ''}</div>
    </div>`;
}
function renderRooms() {
  $('bRooms').textContent = S.rooms.filter(isRoomUnread).length || '';
  const q = ($('roomSearch').value || '').trim().toLowerCase();
  $('roomChipsWrap').classList.toggle('hidden', !!q);
  if (q) return renderRoomSearch(q);
  const groups = S.prefs.roomGroups;
  if (!['all', 'unread'].includes(S.roomFilter) && !groups.some((g) => g.id === S.roomFilter)) S.roomFilter = 'all';
  $('roomChips').innerHTML = chipsHtml({ filter: S.roomFilter, groups, rooms: S.rooms, isUnread: isRoomUnread, esc });
  updateChipsNext();
  const list = orderRooms(S.rooms, { filter: S.roomFilter, pins: S.prefs.roomPins, groups, isUnread: isRoomUnread });
  $('roomList').innerHTML = list.map(roomItemHtml).join('') || (
    S.roomFilter === 'unread' ? '<div class="empty">안 읽은 대화방이 없습니다.</div>'
      : S.roomFilter !== 'all' ? '<div class="empty">이 그룹에 넣은 대화방이 없습니다.<br/>대화방을 우클릭해 그룹에 넣거나,<br/>그룹 칩을 우클릭해 수정하세요.</div>'
        : '<div class="empty">대화방이 없습니다.<br/>조직도에서 선택 후 [대화방]을 누르거나 이름을 더블클릭하세요.</div>');
}

// ── 대화방 그룹(필터 칩) · 상단 고정 ─────────────────────
const PIN_SVG = '<svg class="pin-ic" viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="상단 고정"><path d="M15.3 3.3a1 1 0 0 1 1.4 0l4 4a1 1 0 0 1 0 1.4l-1.2 1.2a1 1 0 0 1-1 .25l-3.1 3.1.4 3.2a1 1 0 0 1-.28.83l-1 1a1 1 0 0 1-1.42 0L9.6 14.8l-4.9 4.9a1 1 0 0 1-1.4-1.4l4.9-4.9-3.5-3.5a1 1 0 0 1 0-1.42l1-1a1 1 0 0 1 .83-.28l3.2.4 3.1-3.1a1 1 0 0 1 .25-1z"/></svg>';
function saveRoomPrefs() {
  const { roomPins, roomGroups } = S.prefs;
  // merge: 같은 문서의 조직도 설정·결재 중 표시(approvingAt)를 지우지 않도록
  setDoc(prefsRef(), { roomPins, roomGroups, updatedAt: serverTimestamp() }, { merge: true }).catch((e) => {
    console.warn('대화 목록 설정 저장 실패:', e);
    alert('대화방 그룹·고정 설정을 저장하지 못했습니다. 네트워크 연결을 확인해 주세요.\n' + (e.message || e));
  });
}
function setRoomFilter(f) {
  S.roomFilter = f;
  renderRooms();
  $('roomList').scrollTop = 0;
  $('roomChips').querySelector('.room-chip.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function togglePin(id) {
  const pins = S.prefs.roomPins;
  S.prefs.roomPins = pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id];
  saveRoomPrefs();
  renderRooms();
}
function toggleRoomInGroup(gid, rid) {
  S.prefs.roomGroups = S.prefs.roomGroups.map((g) => (g.id !== gid ? g
    : { ...g, roomIds: g.roomIds.includes(rid) ? g.roomIds.filter((x) => x !== rid) : [...g.roomIds, rid] }));
  saveRoomPrefs();
  renderRooms();
}
function editRoomGroup(group, initialIds = []) {
  const rooms = S.rooms.map((r) => ({ id: r.id, name: roomName(r), avatar: roomAvatar(r), sub: r.type === 'dm' ? '' : `${(r.memberEmails || []).length}명` }));
  openRoomGroupForm({ modal, closeModal, esc, rooms }, group, initialIds, ({ title, roomIds }) => {
    if (group?.id) {
      // 목록에 없는(나간) 대화방 id 는 정리하고 저장
      S.prefs.roomGroups = S.prefs.roomGroups.map((g) => (g.id === group.id ? { ...g, title, roomIds } : g));
    } else {
      const id = 'rg:' + Date.now().toString(36);
      S.prefs.roomGroups = [...S.prefs.roomGroups, { id, title, roomIds }];
      S.roomFilter = id;
    }
    saveRoomPrefs();
    renderRooms();
  }, group?.id ? () => deleteRoomGroup(group.id) : null);
}
function deleteRoomGroup(id) {
  const g = S.prefs.roomGroups.find((x) => x.id === id);
  if (!g || !confirm(`'${g.title}' 그룹을 삭제할까요?\n그룹만 없어지고 대화방과 대화 내용은 그대로 남습니다.`)) return false;
  S.prefs.roomGroups = S.prefs.roomGroups.filter((x) => x.id !== id);
  if (S.roomFilter === id) S.roomFilter = 'all';
  saveRoomPrefs();
  renderRooms();
}
function moveRoomGroup(id, d) {
  const list = [...S.prefs.roomGroups];
  const i = list.findIndex((g) => g.id === id), j = i + d;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  S.prefs.roomGroups = list;
  saveRoomPrefs();
  renderRooms();
}
// 칩이 가로로 넘치면 오른쪽 › 버튼으로 넘겨 본다 (마우스 휠도 가로로)
function updateChipsNext() {
  const c = $('roomChips');
  $('roomChipsNext').classList.toggle('hidden', c.scrollLeft + c.clientWidth >= c.scrollWidth - 2);
}
$('roomChips').addEventListener('scroll', updateChipsNext, { passive: true });
window.addEventListener('resize', updateChipsNext);
$('roomChips').addEventListener('wheel', (e) => {
  const c = $('roomChips');
  if (c.scrollWidth <= c.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  e.preventDefault();
  c.scrollLeft += e.deltaY;
}, { passive: false });
$('roomChipsNext').onclick = () => $('roomChips').scrollBy({ left: Math.max(120, $('roomChips').clientWidth * 0.7), behavior: 'smooth' });
$('roomChips').onclick = (e) => {
  const b = e.target.closest('.room-chip');
  if (!b) return;
  if (b.dataset.add) return editRoomGroup(null);
  setRoomFilter(b.dataset.f);
};
$('roomChips').addEventListener('contextmenu', (e) => {
  const b = e.target.closest('.room-chip');
  if (!b) return;
  e.preventDefault();
  const g = S.prefs.roomGroups.find((x) => x.id === b.dataset.f);
  if (!g) return showCtxMenu(e, '대화방 그룹', [['➕ 새 그룹 만들기', () => editRoomGroup(null)]]);
  const i = S.prefs.roomGroups.indexOf(g), n = S.prefs.roomGroups.length;
  const items = [['✏️ 그룹 수정 (이름·대화방)', () => editRoomGroup(g)]];
  if (i > 0) items.push(['◀ 앞으로 옮기기', () => moveRoomGroup(g.id, -1)]);
  if (i < n - 1) items.push(['▶ 뒤로 옮기기', () => moveRoomGroup(g.id, 1)]);
  items.push(['🗑️ 그룹 삭제', () => deleteRoomGroup(g.id)]);
  showCtxMenu(e, g.title, items);
});
// 대화방 우클릭(휴대폰은 길게 누르기): 상단 고정 · 그룹에 넣기/빼기
$('roomList').addEventListener('contextmenu', (e) => {
  const el = e.target.closest('.room-item[data-id]');
  if (!el) return;
  e.preventDefault();
  const r = S.rooms.find((x) => x.id === el.dataset.id);
  if (!r) return;
  const items = [
    [S.prefs.roomPins.includes(r.id) ? '📌 상단 고정 해제' : '📌 상단 고정', () => togglePin(r.id)],
    ...S.prefs.roomGroups.map((g) => [g.roomIds.includes(r.id) ? `✓ '${esc(g.title)}' 그룹에서 빼기` : `📁 '${esc(g.title)}' 그룹에 넣기`, () => toggleRoomInGroup(g.id, r.id)]),
    ['➕ 새 그룹 만들어 넣기', () => editRoomGroup(null, [r.id])],
  ];
  if (isRoomUnread(r)) items.push(['✔️ 읽음으로 표시', () => updateDoc(doc(db, 'messenger_rooms', r.id), { [`lastRead.${enc(S.me.email)}`]: serverTimestamp() }).catch(() => {})]);
  showCtxMenu(e, roomName(r), items);
});
$('roomList').addEventListener('scroll', hideCtx, { passive: true });

// ── 대화·쪽지 통합 검색 (global-search.js) ──────────────────
let sentCache = { at: 0, list: [] };
async function loadSentNotes(fresh = false) {
  if (!fresh && sentCache.at && Date.now() - sentCache.at < 60 * 1000) return sentCache.list;
  const snap = await getDocs(query(collection(db, 'messenger_notes'), where('fromEmail', '==', S.me.email)));
  const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0));
  sentCache = { at: Date.now(), list };
  return list;
}
const toMs = (t) => toDate(t)?.getTime() || 0;
const toNames = (to) => { const t = to || []; return t.slice(0, 3).map(nameOf).join(', ') + (t.length > 3 ? ` 외 ${t.length - 3}명` : ''); };
const gsearch = createGlobalSearch({
  getRooms: () => S.rooms,
  fetchMsgs: async (id) => (await getDocs(query(collection(db, 'messenger_rooms', id, 'messages'), orderBy('createdAt', 'desc'), limit(PER_ROOM))))
    .docs.map((d) => ({ id: d.id, ...d.data() })),
  lastAt: (r) => toMs(r.lastMessage?.at) || toMs(r.updatedAt),
  textOf: (m) => msgTextOf(m),
  ms: toMs,
  getNotes: async () => [
    ...S.inbox.filter(isNoteItem).map((i) => ({ box: 'recv', id: i.id, title: i.title, body: i.body, who: i.fromName || nameOf(i.fromEmail), at: toMs(i.createdAt) })),
    ...(await loadSentNotes()).map((n) => ({ box: 'sent', id: n.id, notice: n.type === 'notice', title: n.title, body: n.body, who: toNames(n.to), at: toMs(n.createdAt) })),
  ],
});
let gsSeq = 0, gsTimer = 0;
function runGlobalSearch(q) {
  const seq = ++gsSeq;
  S.search = { q, loading: true, res: null };
  renderRooms();
  gsearch.search(q).then((res) => {
    if (seq !== gsSeq) return;
    S.search = { q, loading: false, res };
    renderRooms();
  }).catch((e) => {
    if (seq !== gsSeq) return;
    S.search = { q, loading: false, res: { msgs: [], notes: [], error: e.message || String(e) } };
    renderRooms();
  });
}
function renderRoomSearch(q) {
  const sec = (t, n) => `<div class="list-sec">${t}${n != null ? ` <span>${n}</span>` : ''}</div>`;
  const named = S.rooms.filter((r) => [roomName(r), ...(r.memberEmails || []).map(nameOf)].join(' ').toLowerCase().includes(q));
  let html = named.length ? sec('대화방', named.length) + orderRooms(named, { filter: 'all', pins: S.prefs.roomPins, groups: [], isUnread: isRoomUnread }).map(roomItemHtml).join('') : '';
  const st = S.search;
  if (st.q !== q || !st.res) {
    html += sec('대화 내용 · 쪽지') + '<div class="gs-note">대화 내용과 쪽지를 찾는 중…</div>';
  } else {
    const { msgs, notes, more, error } = st.res;
    if (error) html += `<div class="gs-note err">검색하지 못했습니다: ${esc(error)}</div>`;
    html += sec('대화 내용', msgs.length + (more ? '+' : '')) + (msgs.map(({ room, m }) => {
      const who = m.senderEmail === S.me.email ? '나' : m.senderName || nameOf(m.senderEmail);
      return `<div class="item gs-hit" data-jr="${esc(room.id)}" data-jm="${esc(m.id)}">
        ${roomAvatar(room)}
        <div class="body"><div class="title-row"><span class="title">${esc(roomName(room))}</span></div>
        <div class="sub"><b class="gs-who">${esc(who)}</b> ${highlight(snippet(msgTextOf(m), q), q, esc)}</div></div>
        <div class="time">${fmtListTime(m.createdAt)}</div></div>`;
    }).join('') || '<div class="gs-note">일치하는 대화가 없습니다.</div>')
      + (more ? '<div class="gs-note">결과가 많아 최근 것만 보여 줍니다. 검색어를 더 자세히 입력해 보세요.</div>' : '');
    html += sec('쪽지', notes.length) + (notes.map((n) => `<div class="item gs-hit" data-nb="${n.box}" data-nid="${esc(n.id)}">
        <div class="body"><div class="title"><span class="kind ${n.notice ? 'notice' : ''}">${n.box === 'recv' ? '받은 쪽지' : n.notice ? '보낸 공지' : '보낸 쪽지'}</span>${highlight(n.title, q, esc)}</div>
        <div class="sub">${n.box === 'recv' ? '' : '→ '}${highlight(n.who, q, esc)} · ${highlight(snippet(n.body, q), q, esc)}</div></div>
        <div class="time">${fmtTime(n.at)}</div></div>`).join('') || '<div class="gs-note">일치하는 쪽지가 없습니다.</div>');
  }
  $('roomList').innerHTML = html;
}
$('roomSearch').oninput = () => {
  clearTimeout(gsTimer);
  const q = $('roomSearch').value.trim().toLowerCase();
  if (!q) { gsSeq++; S.search = { q: '', loading: false, res: null }; return renderRooms(); }
  if (S.search.q !== q) S.search = { q, loading: true, res: null };
  renderRooms(); // 대화방 이름은 바로, 내용은 잠시 뒤
  gsTimer = setTimeout(() => runGlobalSearch(q), 350);
};
$('roomSearch').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  const q = $('roomSearch').value.trim().toLowerCase();
  if (!q) return;
  clearTimeout(gsTimer);
  runGlobalSearch(q);
});
// 검색 결과 → 대화방을 열고 그 메시지로 스크롤 + 잠시 강조 (방 안 검색창에 같은 검색어를 넣어 일치 부분도 표시)
function jumpToMessage(roomId, msgId, q) {
  if (!S.rooms.some((r) => r.id === roomId)) return alert('대화방을 찾을 수 없습니다.');
  showTab('rooms');
  openRoom(roomId);
  $('msgSearchBar').classList.remove('hidden');
  $('msgSearch').value = q;
  msgQuery = q; msgHits = []; msgHitIdx = -1;
  S.jumpTo = { roomId, msgId };
  subscribeRoom(roomId, ROOM_SEARCH_LIMIT);
}
function handleJump(id, fromCache) {
  const j = S.jumpTo;
  if (!j || j.roomId !== id) return;
  const mi = roomMsgs.findIndex((m) => m.id === j.msgId);
  if (mi < 0 && fromCache) return; // 서버 결과를 기다린다
  S.jumpTo = null;
  if (mi < 0) return; // 그사이 지워진 메시지
  S.flashMsg = { id: j.msgId, until: Date.now() + 2600 };
  const hi = msgHits.indexOf(mi);
  if (hi >= 0) { msgHitIdx = hi; goToHit(); }
  const el = $('msgList').querySelector(`.msg[data-mi="${mi}"]`);
  if (hi < 0) el?.scrollIntoView({ block: 'center' });
  el?.classList.add('flash');
}
// 쪽지 검색 결과 → 쪽지함에서 해당 쪽지 상세
function openNoteFromSearch(box, id, q) {
  showTab('notes');
  setNoteMode(box);
  if (box === 'recv') {
    const it = S.inbox.find((x) => x.id === id);
    return it ? openInboxItem(it, q) : alert('쪽지를 찾을 수 없습니다. 삭제되었을 수 있습니다.');
  }
  openNoteStatus(id, q);
}
$('roomList').onclick = (e) => {
  const el = e.target.closest('.item');
  if (!el) return;
  const q = ($('roomSearch').value || '').trim().toLowerCase();
  if (el.dataset.jr) return jumpToMessage(el.dataset.jr, el.dataset.jm, q);
  if (el.dataset.nb) return openNoteFromSearch(el.dataset.nb, el.dataset.nid, q);
  openRoom(el.dataset.id);
};

async function openDm(email) {
  if (!email || email === S.me.email) return;
  const dmKey = [S.me.email, email].sort().join('|');
  const ex = S.rooms.find((r) => r.dmKey === dmKey);
  const id = ex ? ex.id : (await addDoc(collection(db, 'messenger_rooms'), {
    type: 'dm', dmKey, memberEmails: [S.me.email, email], createdBy: S.me.email, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), lastRead: {},
  })).id;
  showTab('rooms');
  openRoom(id);
}
function createRoomDialog(members) {
  if (!members.length) return alert('조직도에서 대화 상대를 선택해 주세요.');
  if (members.length === 1) return openDm(members[0]);
  const body = modal('대화방 만들기', `
    <label>참여자 (${members.length + 1}명)</label>${chips([S.me.email, ...members])}
    <label>대화방 이름</label><input id="rName" placeholder="예: 3학년 협의회" />
    <button id="rCreate" class="primary">만들기</button>`);
  body.querySelector('#rCreate').onclick = async () => {
    const ref = await addDoc(collection(db, 'messenger_rooms'), {
      type: 'group', name: $('rName').value.trim(), memberEmails: [S.me.email, ...members], createdBy: S.me.email,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), lastRead: {},
    });
    await addDoc(collection(db, 'messenger_rooms', ref.id, 'messages'), { system: true, text: `${S.me.name}님이 대화방을 만들었습니다.`, createdAt: serverTimestamp() });
    closeModal();
    S.selected.clear(); renderOrg();
    showTab('rooms');
    openRoom(ref.id);
  };
}

let roomMsgs = [];
// 대화 내용 검색 상태 (renderMsgs가 쓰므로 먼저 선언)
let msgQuery = '', msgHits = [], msgHitIdx = -1;
const ROOM_LIMIT = 300, ROOM_SEARCH_LIMIT = 3000;
function subscribeRoom(id, max) {
  S.roomLimit = max;
  S.roomUnsub?.();
  S.roomUnsub = onSnapshot(query(collection(db, 'messenger_rooms', id, 'messages'), orderBy('createdAt', 'desc'), limit(max)), (s) => {
    if (S.openRoomId !== id) return;
    roomMsgs = s.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
    renderMsgs();
    handleJump(id, s.metadata.fromCache);
    markRoomRead();
  });
}
function openRoom(id) {
  closeMsgSearch();
  S.openRoomId = id;
  $('roomView').classList.remove('hidden');
  renderRoomHead();
  subscribeRoom(id, ROOM_LIMIT);
  if (!window.kis.mobile) $('msgInput').focus(); // 휴대폰은 방을 열 때 키보드를 올리지 않는다
}
function curRoom() { return S.rooms.find((r) => r.id === S.openRoomId); }
function renderRoomHead() {
  const r = curRoom();
  if (!r) return;
  $('roomTitle').textContent = roomName(r);
  $('btnRoomDelete').classList.toggle('hidden', !canDeleteRoom(r));
  $('roomMembers').textContent = `${(r.memberEmails || []).length}명 · ` + (r.memberEmails || []).map(nameOf).join(', ');
  renderMsgs();
}
function renderMsgs() {
  const r = curRoom();
  if (!r) return;
  const others = (r.memberEmails || []);
  const box = $('msgList');
  const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 30;
  // 같은 사람이 5분 안에 연달아 보낸 메시지는 한 묶음으로 (이름·아바타는 첫 메시지에만)
  let prev = null, prevDay = '';
  // 검색: 찾은 메시지 목록을 새로 계산하고, 보고 있던 결과(메시지 id)는 그대로 유지
  const curId = msgHits[msgHitIdx] != null ? roomMsgs[msgHits[msgHitIdx]]?.id : null;
  msgHits = msgQuery ? roomMsgs.map((m, i) => (!m.system && msgTextOf(m).toLowerCase().includes(msgQuery) ? i : -1)).filter((i) => i >= 0) : [];
  if (msgQuery) {
    const keep = curId ? msgHits.findIndex((i) => roomMsgs[i].id === curId) : -1;
    msgHitIdx = keep >= 0 ? keep : msgHits.length - 1;
  }
  const hitSet = new Set(msgHits);
  const curMi = msgHits[msgHitIdx];
  box.innerHTML = roomMsgs.map((m, mi) => {
    const d = toDate(m.createdAt) || new Date();
    const t = d.getTime();
    const day = d.toDateString();
    const sep = day !== prevDay ? `<div class="day-sep">${d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' })}</div>` : '';
    prevDay = day;
    if (m.system) { prev = null; return sep + `<div class="msg system">${esc(m.text)}</div>`; }
    const mine = m.senderEmail === S.me.email;
    const cont = !sep && prev && prev.senderEmail === m.senderEmail && t - prev.t < 5 * 60 * 1000;
    prev = { senderEmail: m.senderEmail, t };
    const unread = others.filter((e) => e !== m.senderEmail && lastReadMs(r, e) < t).length;
    const hm = d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    const hit = (hitSet.has(mi) ? ` hit${mi === curMi ? ' cur' : ''}` : '') + (S.flashMsg?.id === m.id && Date.now() < S.flashMsg.until ? ' flash' : '');
    return sep + `<div class="msg ${mine ? 'mine' : ''} ${cont ? 'cont' : ''}${hit}" data-mi="${mi}">
      ${mine ? '' : cont ? '<span class="av-gap"></span>' : avatarHtml(m.senderName, m.senderEmail)}
      <div class="col">
        ${mine || cont ? '' : `<div class="who">${esc(m.senderName)}</div>`}
        <div class="line">${m.file ? (m.file.thumb ? chatImageHtml(m.file, roomMsgs.indexOf(m)) : chatFileHtml(m.file, roomMsgs.indexOf(m))) : `<div class="bubble">${hitSet.has(mi) ? markText(m.text) : esc(m.text)}</div>`}
          <div class="meta">${unread ? `<span class="unread">${unread}</span>` : ''}<span>${hm}</span></div></div>
      </div></div>`;
  }).join('');
  if (msgQuery) updateSearchCount();
  else if (atBottom) box.scrollTop = box.scrollHeight;
}

// ── 대화 내용 검색 ─────────────────────────────────────
const msgTextOf = (m) => (m.file ? m.file.name : m.text) || '';
// 검색어 부분만 <mark>로 감싼다 (원문을 잘라 각각 escape 하므로 HTML이 깨지지 않음)
function markText(text) {
  const s = String(text || ''), low = s.toLowerCase();
  let out = '', from = 0, at;
  while (msgQuery && (at = low.indexOf(msgQuery, from)) >= 0) {
    out += esc(s.slice(from, at)) + `<mark>${esc(s.slice(at, at + msgQuery.length))}</mark>`;
    from = at + msgQuery.length;
  }
  return out + esc(s.slice(from));
}
function updateSearchCount() {
  $('msgSearchCount').textContent = !msgQuery ? '' : msgHits.length ? `${msgHitIdx + 1}/${msgHits.length}` : '결과 없음';
  $('msgSearchCount').classList.toggle('none', !!msgQuery && !msgHits.length);
  $('msgSearchPrev').disabled = $('msgSearchNext').disabled = msgHits.length < 2;
}
function goToHit(scroll = true) {
  const box = $('msgList');
  box.querySelectorAll('.msg.cur').forEach((el) => el.classList.remove('cur'));
  const el = box.querySelector(`.msg[data-mi="${msgHits[msgHitIdx]}"]`);
  el?.classList.add('cur');
  if (scroll) el?.scrollIntoView({ block: 'center' });
  updateSearchCount();
}
function runMsgSearch() {
  msgQuery = $('msgSearch').value.trim().toLowerCase();
  msgHitIdx = -1;
  renderMsgs();
  if (msgHits.length) goToHit();
  else if (!msgQuery) $('msgList').scrollTop = $('msgList').scrollHeight;
}
function openMsgSearch() {
  if (!S.openRoomId) return;
  $('msgSearchBar').classList.remove('hidden');
  $('msgSearch').focus();
  $('msgSearch').select();
  // 지난 대화까지 찾을 수 있도록 검색하는 동안은 더 많이 불러온다
  if (S.roomLimit < ROOM_SEARCH_LIMIT) subscribeRoom(S.openRoomId, ROOM_SEARCH_LIMIT);
}
function closeMsgSearch() {
  const wasOpen = !$('msgSearchBar').classList.contains('hidden');
  $('msgSearchBar').classList.add('hidden');
  $('msgSearch').value = '';
  if (msgQuery) { msgQuery = ''; msgHits = []; msgHitIdx = -1; renderMsgs(); $('msgList').scrollTop = $('msgList').scrollHeight; }
  updateSearchCount();
  if (wasOpen) $('msgInput').focus();
}
const stepHit = (d) => { if (!msgHits.length) return; msgHitIdx = (msgHitIdx + d + msgHits.length) % msgHits.length; goToHit(); };
$('btnMsgSearch').onclick = () => ($('msgSearchBar').classList.contains('hidden') ? openMsgSearch() : closeMsgSearch());
let msgSearchTimer = 0;
$('msgSearch').addEventListener('input', () => { clearTimeout(msgSearchTimer); msgSearchTimer = setTimeout(runMsgSearch, 150); });
$('msgSearch').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  clearTimeout(msgSearchTimer);
  const q = $('msgSearch').value.trim().toLowerCase();
  if (q !== msgQuery) return runMsgSearch();
  stepHit(e.shiftKey ? 1 : -1); // Enter: 이전(오래된) 결과, Shift+Enter: 다음(최근) 결과
});
$('msgSearchPrev').onclick = () => stepHit(-1);
$('msgSearchNext').onclick = () => stepHit(1);
$('msgSearchClose').onclick = closeMsgSearch;
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && S.openRoomId && !$('roomView').classList.contains('hidden')) {
    e.preventDefault();
    openMsgSearch();
  }
});

function markRoomRead() {
  const r = curRoom();
  if (r && document.hasFocus() && isRoomUnread(r)) {
    updateDoc(doc(db, 'messenger_rooms', r.id), { [`lastRead.${enc(S.me.email)}`]: serverTimestamp() }).catch(() => {});
  }
}
window.addEventListener('focus', () => S.openRoomId && markRoomRead());
$('btnRoomBack').onclick = () => { closeMsgSearch(); S.openRoomId = null; S.roomUnsub?.(); $('roomView').classList.add('hidden'); };
// Esc: 열린 창(모달·사진 보기·메뉴)이 없으면 대화방에서 목록으로 돌아간다
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.isComposing || !S.openRoomId || $('roomView').classList.contains('hidden')) return;
  if (document.querySelector('.modal:not(.hidden), .img-viewer, .ctx-menu:not(.hidden)')) return;
  if (!$('msgSearchBar').classList.contains('hidden')) return closeMsgSearch(); // 검색 중이면 검색만 닫는다
  $('btnRoomBack').onclick();
});
// 대화방 초대: 그룹방은 참여자를 추가하고(초대된 사람도 이전 대화를 볼 수 있음),
// 1:1 대화는 기존 대화를 그대로 두고 두 사람 + 초대한 사람으로 새 대화방을 만든다
$('btnRoomInvite').onclick = () => {
  const r = curRoom();
  if (!r) return;
  const isDm = r.type === 'dm';
  const { people, groups } = pickerData(r.memberEmails || []);
  if (!people.length) return alert('초대할 수 있는 사람이 없습니다.');
  openGroupForm({
    modal, closeModal, esc, avatarHtml, people, groups,
    pick: {
      heading: '대화 상대 초대',
      desc: isDm ? '1:1 대화는 그대로 두고, 초대한 사람과 함께하는 새 대화방을 만듭니다.' : '초대한 사람은 이 대화방의 이전 대화도 볼 수 있습니다.',
      label: '초대할 사람', save: '초대',
    },
  }, null, [], async ({ emails }) => {
    const names = emails.map(nameOf).join(', ');
    try {
      if (isDm) {
        const members = [...new Set([...(r.memberEmails || []), ...emails])];
        const ref = await addDoc(collection(db, 'messenger_rooms'), {
          type: 'group', name: '', memberEmails: members, createdBy: S.me.email,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(), lastRead: {},
        });
        const text = `${S.me.name}님이 대화방을 만들었습니다. (${members.map(nameOf).join(', ')})`;
        await addDoc(collection(db, 'messenger_rooms', ref.id, 'messages'), { system: true, text, createdAt: serverTimestamp() });
        await updateDoc(doc(db, 'messenger_rooms', ref.id), { lastMessage: { text, system: true, senderEmail: S.me.email, senderName: S.me.name, at: Timestamp.now() } });
        openRoom(ref.id);
      } else {
        const text = `${S.me.name}님이 ${names}님을 초대했습니다.`;
        await updateDoc(doc(db, 'messenger_rooms', r.id), {
          memberEmails: arrayUnion(...emails),
          lastMessage: { text, system: true, senderEmail: S.me.email, senderName: S.me.name, at: Timestamp.now() },
          updatedAt: serverTimestamp(),
        });
        await addDoc(collection(db, 'messenger_rooms', r.id, 'messages'), { system: true, text, createdAt: serverTimestamp() });
      }
    } catch (err) {
      alert('초대하지 못했습니다: ' + (err?.message || err));
    }
  });
};
$('btnRoomLeave').onclick = async () => {
  const r = curRoom();
  if (!r || !confirm('대화방에서 나가시겠습니까?')) return;
  await addDoc(collection(db, 'messenger_rooms', r.id, 'messages'), { system: true, text: `${S.me.name}님이 나갔습니다.`, createdAt: serverTimestamp() });
  await updateDoc(doc(db, 'messenger_rooms', r.id), { memberEmails: arrayRemove(S.me.email) });
  $('btnRoomBack').onclick();
};
// 방 없애기: 1:1 대화는 두 사람 모두, 그룹방은 만든 사람만. 대화 내용까지 모두 지운다.
function canDeleteRoom(r) { return r.type === 'dm' || r.createdBy === S.me.email; }
$('btnRoomDelete').onclick = async () => {
  const r = curRoom();
  if (!r || !canDeleteRoom(r)) return;
  const who = r.type === 'dm' ? '상대방' : `참여자 ${(r.memberEmails || []).length}명 모두`;
  if (!confirm(`'${roomName(r)}' 대화방을 없앨까요?\n${who}의 목록에서 방과 대화 내용이 모두 삭제되며 되돌릴 수 없습니다.`)) return;
  const btn = $('btnRoomDelete');
  btn.disabled = true;
  try {
    S.roomUnsub?.(); S.roomUnsub = null;
    const msgsCol = collection(db, 'messenger_rooms', r.id, 'messages');
    for (;;) {
      const snap = await getDocs(query(msgsCol, limit(400)));
      if (snap.empty) break;
      const b = writeBatch(db);
      snap.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
    }
    await deleteDoc(doc(db, 'messenger_rooms', r.id));
    $('btnRoomBack').onclick();
  } catch (e) {
    alert('방 없애기 실패: ' + (e.message || e));
    openRoom(r.id);
  } finally {
    btn.disabled = false;
  }
};
$('msgInput').addEventListener('keydown', (e) => {
  // 휴대폰 자판의 줄바꿈 키는 줄바꿈 (보내기는 전송 버튼) — 카카오톡과 같음
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !window.kis.mobile) { e.preventDefault(); $('msgForm').requestSubmit(); }
});
// 입력창 자동 높이 (1줄 → 최대 120px)
const growInput = () => { const t = $('msgInput'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px'; };
$('msgInput').addEventListener('input', growInput);
// 대화방 파일: 쪽지 첨부와 같은 저장소(웹앱 API → Google Drive 'KIS 메신저 파일', 파일당 25MB, 30일 보관)
// 파일 1개 = 메시지 1개. text에도 '📎 파일명'을 넣어 구버전 메신저에서도 내용이 보이게 한다.
function chatFileHtml(f, i) {
  const expired = f.expiresAt && new Date(f.expiresAt) < new Date();
  const ext = (String(f.name).match(/\.([a-z0-9]{1,5})$/i)?.[1] || 'file').toUpperCase();
  return `<div class="bubble file-bubble${expired ? ' expired' : ''}">
    <span class="file-ic">${esc(ext)}</span>
    <span class="file-info"><span class="file-name" title="${esc(f.name)}">${esc(f.name)}</span>
      <span class="file-sub">${fmtSize(f.size || 0)} · ${expired ? '보관 기간 만료' : '30일 보관'}</span></span>
    ${expired ? '' : `<button type="button" class="small file-dl" data-chatdl="${i}">저장</button>`}</div>`;
}
// 사진: 보낼 때 만든 미리보기(JPEG, 긴 변 최대 720px)를 메시지에 함께 저장해 내려받지 않고 바로 보여 준다
const THUMB_MAX = 720;
const THUMB_LIMIT = 300 * 1024; // Firestore 문서 1MB 한도 안에서 넉넉히
async function makeThumb(file) {
  if (!/^image\/(png|jpe?g|gif|webp|bmp)$/i.test(file.type || '')) return null;
  try {
    const bmp = await createImageBitmap(file);
    for (const [max, q] of [[THUMB_MAX, 0.82], [480, 0.7], [320, 0.6]]) {
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; // 투명 PNG가 검게 보이지 않도록
      g.fillRect(0, 0, w, h);
      g.drawImage(bmp, 0, 0, w, h);
      const url = c.toDataURL('image/jpeg', q);
      if (url.length <= THUMB_LIMIT) return { thumb: url, w, h };
    }
  } catch { /* 읽을 수 없는 이미지(HEIC 등)는 일반 파일 카드로 */ }
  return null;
}
function chatImageHtml(f, i) {
  const ratio = f.w && f.h ? `aspect-ratio:${f.w}/${f.h};` : '';
  return `<div class="bubble img-bubble"><img src="${esc(f.thumb)}" alt="${esc(f.name)}" title="${esc(f.name)} · 클릭하면 크게 봅니다" data-imgview="${i}" style="${ratio}" draggable="false" /></div>`;
}
function openImageViewer(i) {
  const m = roomMsgs[i];
  const f = m?.file;
  if (!f?.thumb) return;
  const expired = f.expiresAt && new Date(f.expiresAt) < new Date();
  const ov = document.createElement('div');
  ov.className = 'img-viewer';
  ov.innerHTML = `<img src="${esc(f.thumb)}" alt="${esc(f.name)}" />
    <div class="iv-bar"><span class="iv-name">${esc(f.name)}</span><span class="iv-sub">${esc(m.senderName || '')} · ${fmtSize(f.size || 0)}${expired ? ' · 원본 보관 기간 만료' : ''}</span>
      ${expired ? '' : `<button type="button" class="small" data-chatdl="${i}">원본 저장</button>`}<button type="button" class="small" data-ivclose>닫기</button></div>`;
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  ov.addEventListener('click', (e) => {
    if (e.target === ov || e.target.closest('[data-ivclose]')) return close();
    const b = e.target.closest('[data-chatdl]');
    if (b) downloadChatFile(b);
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(ov);
}
async function downloadChatFile(b) {
  const f = roomMsgs[Number(b.dataset.chatdl)]?.file;
  if (!f || b.disabled) return;
  const label = b.textContent;
  b.disabled = true;
  b.textContent = '받는 중…';
  try {
    const idToken = await auth.currentUser.getIdToken();
    const r = await window.kis.downloadFile({ appUrl: appUrl(), idToken, id: f.id, name: f.name });
    if (!r?.success && !r?.canceled) alert(r?.error || '다운로드 실패');
  } finally {
    b.disabled = false;
    b.textContent = label;
  }
}
$('msgList').addEventListener('click', async (e) => {
  const iv = e.target.closest('[data-imgview]');
  if (iv) return openImageViewer(Number(iv.dataset.imgview));
  const b = e.target.closest('[data-chatdl]');
  if (b) downloadChatFile(b);
});
let chatUploading = false;
async function sendChatFiles(files) {
  const r = curRoom();
  files = [...files];
  if (!r || !files.length || chatUploading) return;
  const big = files.find((f) => f.size > MAX_FILE);
  if (big) return alert(`${big.name}: 파일당 25MB 이하만 보낼 수 있습니다.\n큰 파일은 구글 드라이브 공유 링크로 보내 주세요.`);
  chatUploading = true;
  const btn = $('btnAttach');
  btn.disabled = true;
  btn.classList.add('busy');
  const ph = $('msgInput').placeholder;
  try {
    for (let i = 0; i < files.length; i++) {
      $('msgInput').placeholder = `파일 올리는 중 (${i + 1}/${files.length}) · ${files[i].name}`;
      const [file, img] = await Promise.all([uploadAttachment(files[i]), makeThumb(files[i])]);
      if (img) Object.assign(file, img);
      const text = `${img ? '📷' : '📎'} ${file.name}`;
      await addDoc(collection(db, 'messenger_rooms', r.id, 'messages'), { senderEmail: S.me.email, senderName: S.me.name, text, file, createdAt: serverTimestamp() });
      await updateDoc(doc(db, 'messenger_rooms', r.id), {
        lastMessage: { text: text.slice(0, 100), senderEmail: S.me.email, senderName: S.me.name, at: Timestamp.now() },
        updatedAt: serverTimestamp(),
        [`lastRead.${enc(S.me.email)}`]: Timestamp.now(),
      });
    }
  } catch (err) {
    alert('파일을 보내지 못했습니다: ' + (err?.message || err));
  } finally {
    chatUploading = false;
    btn.disabled = false;
    btn.classList.remove('busy');
    $('msgInput').placeholder = ph;
  }
}
$('btnAttach').onclick = () => $('msgFile').click();
$('msgFile').onchange = (e) => { sendChatFiles(e.target.files); e.target.value = ''; };
// 끌어다 놓기·붙여넣기로도 보낼 수 있다
const roomView = $('roomView');
roomView.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); roomView.classList.add('drop'); } });
roomView.addEventListener('dragleave', (e) => { if (!roomView.contains(e.relatedTarget)) roomView.classList.remove('drop'); });
roomView.addEventListener('drop', (e) => {
  roomView.classList.remove('drop');
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault();
  sendChatFiles(e.dataTransfer.files);
});
// 붙여넣기(Ctrl+V): 대화방이 열려 있으면 입력칸 밖에 커서가 있어도 받는다.
// 캡처 도구·웹페이지·카카오톡에서 복사한 사진처럼 파일 없이 이미지 데이터만 있는 경우도 파일로 만들어 보낸다.
const pasteStamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
function clipboardFiles(cd) {
  let list = [...(cd?.files || [])];
  if (!list.length) list = [...(cd?.items || [])].filter((it) => it.kind === 'file').map((it) => it.getAsFile()).filter(Boolean);
  // 이름 없는 캡처 이미지(image.png)는 알아보기 쉬운 이름으로
  return list.map((f) => (/^image\.(png|jpe?g|gif|bmp|webp)$/i.test(f.name) || !f.name
    ? new File([f], `붙여넣은 이미지_${pasteStamp()}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type || 'image/png' })
    : f));
}
document.addEventListener('paste', async (e) => {
  if ($('roomView').classList.contains('hidden') || !curRoom()) return;
  const t = e.target;
  if (t !== $('msgInput') && t.closest?.('input, textarea, select, [contenteditable="true"], .modal:not(.hidden)')) return;
  let files = clipboardFiles(e.clipboardData);
  const hasText = !!e.clipboardData?.getData('text/plain');
  if (!files.length && !hasText && window.kis.readClipboardImage) {
    // 데스크톱: 브라우저가 이미지 데이터를 넘겨주지 않는 경우 시스템 클립보드에서 직접 읽는다
    e.preventDefault();
    const bytes = await window.kis.readClipboardImage().catch(() => null);
    if (bytes?.length) files = [new File([bytes], `붙여넣은 이미지_${pasteStamp()}.png`, { type: 'image/png' })];
  }
  if (!files.length) return;
  e.preventDefault();
  const names = files.map((f) => f.name).join('\n');
  if (!confirm(`${files.length === 1 ? '이 파일을' : `파일 ${files.length}개를`} 대화방에 보낼까요?\n\n${names}`)) return;
  sendChatFiles(files);
});

// 대화 복사: 읽지 않은 사람 수(숫자)·시간·이름은 빼고 말풍선 내용만 복사한다.
// 여러 메시지를 함께 고르면 '보낸 사람: 내용' 줄로 정리한다.
$('msgList').addEventListener('copy', (e) => {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const div = document.createElement('div');
  for (let i = 0; i < sel.rangeCount; i++) div.appendChild(sel.getRangeAt(i).cloneContents());
  div.querySelectorAll('.meta, .who, .avatar, .av-gap, .iv-bar, button').forEach((n) => n.remove());
  const rows = [...div.querySelectorAll('.msg, .day-sep')];
  let text;
  if (rows.length > 1) {
    text = rows.map((el) => {
      if (el.classList.contains('day-sep')) return `[${el.textContent.trim()}]`;
      if (el.classList.contains('system')) return el.textContent.trim();
      const m = roomMsgs[Number(el.dataset.mi)];
      const body = (el.querySelector('.bubble')?.textContent || '').trim() || (m?.file ? `[파일] ${m.file.name}` : '');
      return m ? `${m.senderEmail === S.me.email ? S.me.name : m.senderName}: ${body}` : body;
    }).filter(Boolean).join('\n');
  } else {
    text = div.textContent.trim();
  }
  if (!text) return;
  e.preventDefault();
  e.clipboardData.setData('text/plain', text);
});
// 말풍선 우클릭(휴대폰은 길게 누르기) → 복사 · 파일 저장
$('msgList').addEventListener('scroll', hideCtx);
// 혹시 바깥 영역(메인 화면·탭·대화방 틀)이 스크롤되어 밀려 올라가면 바로 제자리로
for (const el of [$('main'), $('tab-rooms'), $('roomView')]) el?.addEventListener('scroll', () => { if (el.scrollTop) el.scrollTop = 0; });
$('msgList').addEventListener('contextmenu', (e) => {
  const el = e.target.closest('.msg[data-mi]');
  if (!el || !e.target.closest('.bubble')) return;
  const m = roomMsgs[Number(el.dataset.mi)];
  if (!m) return;
  e.preventDefault();
  const i = roomMsgs.indexOf(m);
  const sel = window.getSelection();
  const part = sel && !sel.isCollapsed && el.contains(sel.anchorNode) && el.contains(sel.focusNode) ? String(sel).trim() : '';
  const items = [];
  if (m.file) {
    const expired = m.file.expiresAt && new Date(m.file.expiresAt) < new Date();
    if (m.file.thumb) items.push(['🔍 크게 보기', () => openImageViewer(i)]);
    if (!expired) items.push(['💾 파일 저장', () => { const b = document.createElement('button'); b.dataset.chatdl = String(i); downloadChatFile(b); }]);
    items.push(['📋 파일 이름 복사', () => copyText(m.file.name)]);
  } else {
    if (part && part !== (m.text || '').trim()) items.push(['📋 선택한 부분 복사', () => copyText(part)]);
    items.push(['📋 복사', () => copyText(m.text || '')]);
  }
  const who = m.senderEmail === S.me.email ? '나' : m.senderName;
  showCtxMenu(e, `${who} · ${(toDate(m.createdAt) || new Date()).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`, items);
});
$('msgForm').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('msgInput').value.trim();
  const r = curRoom();
  if (!text || !r) return;
  $('msgInput').value = '';
  growInput();
  await addDoc(collection(db, 'messenger_rooms', r.id, 'messages'), { senderEmail: S.me.email, senderName: S.me.name, text, createdAt: serverTimestamp() });
  await updateDoc(doc(db, 'messenger_rooms', r.id), {
    lastMessage: { text: text.slice(0, 100), senderEmail: S.me.email, senderName: S.me.name, at: Timestamp.now() },
    updatedAt: serverTimestamp(),
    [`lastRead.${enc(S.me.email)}`]: Timestamp.now(),
  });
};

// ── 설문 / 의견 수합 ───────────────────────────────────
function composeSurvey(targets) {
  if (!targets.length) return alert('조직도에서 대상자를 선택해 주세요.');
  const body = modal('설문 · 의견 수합 만들기', `
    <label>대상 (${targets.length}명)</label>${chips(targets)}
    <div class="row"><button class="seg active" data-k="survey">설문조사</button><button class="seg" data-k="collect">의견 수합</button></div>
    <div id="sKindHelp" class="muted small"></div>
    <label class="row" id="sAnonRow"><input type="checkbox" id="sAnon" style="width:auto" /> 익명으로 받기 <span class="muted small">(결과에 이름이 나오지 않고, 제출 후 수정할 수 없음)</span></label>
    <div id="sTaskRow" class="hidden"><label>제출 방식</label>
      <select id="sTaskType">
        <option value="text_response">의견 작성 (글로 제출 · 메신저 팝업에서 바로 제출 가능)</option>
        <option value="file_submission">파일 제출 (파일 1개 + 의견 · 메신저 팝업에서도 제출 가능)</option>
      </select></div>
    <label>제목</label><input id="sTitle" />
    <label>안내</label><textarea id="sDesc" rows="3"></textarea>
    <label>마감</label><input id="sDeadline" type="datetime-local" /><input id="sDeadlineDate" type="date" class="hidden" />
    <div id="sQs"></div>
    <button id="sAddQ" class="small">+ 문항 추가</button>
    <button id="sSend" class="primary">발송</button>`);
  let kind = 'survey';
  const KIND_HELP = {
    survey: '선택형 문항으로 의견을 모아 보기별 인원·비율로 봅니다. 익명으로 받을 수 있습니다.',
    collect: '웹앱 「나의 업무」에 업무 요청으로 등록됩니다. 받는 분은 메신저 팝업이나 웹앱에서 제출하고, 결과는 웹앱 「요청한 업무」에서 확인합니다.',
  };
  const syncKind = () => {
    const c = kind === 'collect';
    body.querySelector('#sKindHelp').textContent = KIND_HELP[kind];
    body.querySelector('#sAnonRow').classList.toggle('hidden', c);
    body.querySelector('#sTaskRow').classList.toggle('hidden', !c);
    body.querySelector('#sQs').classList.toggle('hidden', c);
    body.querySelector('#sAddQ').classList.toggle('hidden', c);
    body.querySelector('#sDeadline').classList.toggle('hidden', c);
    body.querySelector('#sDeadlineDate').classList.toggle('hidden', !c);
    $('sSend').textContent = c ? '업무 요청 보내기' : '발송';
  };
  syncKind();
  const qs = [{ type: 'single', text: '', options: ['', ''] }];
  const drawQs = () => {
    body.querySelector('#sQs').innerHTML = qs.map((q, i) => `
      <div class="q" data-i="${i}">
        <div class="row"><b>${i + 1}.</b>
          <select data-f="type" style="width:auto">
            <option value="single" ${q.type === 'single' ? 'selected' : ''}>단일 선택</option>
            <option value="multi" ${q.type === 'multi' ? 'selected' : ''}>복수 선택</option>
            <option value="text" ${q.type === 'text' ? 'selected' : ''}>서술형</option>
          </select>
          <button class="ghost small" data-del>삭제</button></div>
        <input data-f="text" placeholder="질문" value="${esc(q.text)}" />
        ${q.type === 'text' ? '' : q.options.map((o, j) => `<div class="opt">○ <input data-o="${j}" placeholder="보기 ${j + 1}" value="${esc(o)}" /></div>`).join('') + '<button class="ghost small" data-addopt>+ 보기</button>'}
      </div>`).join('');
  };
  drawQs();
  body.querySelectorAll('.seg').forEach((b) => (b.onclick = () => {
    kind = b.dataset.k;
    body.querySelectorAll('.seg').forEach((x) => x.classList.toggle('active', x === b));
    syncKind();
  }));
  body.querySelector('#sQs').addEventListener('input', (e) => {
    const qi = e.target.closest('.q')?.dataset.i;
    if (qi == null) return;
    if (e.target.dataset.f === 'text') qs[qi].text = e.target.value;
    if (e.target.dataset.o != null) qs[qi].options[e.target.dataset.o] = e.target.value;
  });
  body.querySelector('#sQs').addEventListener('change', (e) => {
    const qi = e.target.closest('.q')?.dataset.i;
    if (e.target.dataset.f === 'type') { qs[qi].type = e.target.value; if (qs[qi].type !== 'text' && qs[qi].options.length < 2) qs[qi].options = ['', '']; drawQs(); }
  });
  body.querySelector('#sQs').addEventListener('click', (e) => {
    const qi = e.target.closest('.q')?.dataset.i;
    if (e.target.hasAttribute('data-del')) { qs.splice(qi, 1); drawQs(); }
    if (e.target.hasAttribute('data-addopt')) { qs[qi].options.push(''); drawQs(); }
  });
  body.querySelector('#sAddQ').onclick = () => { qs.push({ type: 'single', text: '', options: ['', ''] }); drawQs(); };
  body.querySelector('#sSend').onclick = async () => {
    if (kind === 'collect') return sendCollectAsWebTask(targets);
    const title = $('sTitle').value.trim();
    const questions = qs.filter((q) => q.text.trim()).map((q, i) => ({ id: 'q' + (i + 1), type: q.type, text: q.text.trim(), options: q.type === 'text' ? [] : q.options.map((o) => o.trim()).filter(Boolean) }));
    if (!title || !questions.length) return alert('제목과 문항을 입력해 주세요.');
    $('sSend').disabled = true;
    const dl = $('sDeadline').value;
    const ref = await addDoc(collection(db, 'messenger_surveys'), {
      kind, title, desc: $('sDesc').value.trim(), questions, targetEmails: targets, deadline: dl ? Timestamp.fromDate(new Date(dl)) : null,
      createdBy: S.me.email, createdByName: S.me.name, createdAt: serverTimestamp(), closed: false,
      anonymous: $('sAnon').checked,
    });
    await deliver(targets, { type: kind, refId: ref.id, title, body: $('sDesc').value.trim() || `${kind === 'survey' ? '설문' : '의견 수합'}에 응답해 주세요.`, fromEmail: S.me.email, fromName: S.me.name });
    closeModal();
    S.selected.clear(); renderOrg();
    showTab('work'); setWork('mine');
  };
}

// 의견 수합 → 웹앱 부서 업무(department_tasks)로 등록 (웹앱 createDepartmentTask 와 같은 형식)
// 받는 분 메신저에는 웹앱 업무 요청과 같은 팝업을 보내고, 결과는 웹앱 「요청한 업무」에서 본다.
async function sendCollectAsWebTask(targets) {
  const title = $('sTitle').value.trim();
  const description = $('sDesc').value.trim();
  if (!title) return alert('제목을 입력해 주세요.');
  let deadline = $('sDeadlineDate').value;
  if (!deadline) {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    deadline = d.toISOString().split('T')[0];
  }
  const taskType = $('sTaskType').value;
  const btn = $('sSend');
  btn.disabled = true;
  try {
    const taskId = `dept_task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();
    const emails = [...new Set(targets.map(lc).filter(Boolean))];
    await setDoc(doc(db, 'department_tasks', taskId), {
      id: taskId, title, description,
      creatorEmail: S.me.email, creatorName: S.me.name, creatorDept: S.me.dept || '소속',
      targetType: 'custom', targetEmails: emails,
      targetNames: Object.fromEntries(emails.map((e) => [e, nameOf(e)])),
      taskType, deadline, status: 'active', category: 'general',
      submissions: {}, createdAt: nowIso, updatedAt: nowIso,
    });
    await deliver(emails.filter((e) => e !== S.me.email), {
      type: 'popup', title: `[업무 요청] ${title}`,
      body: [`요청자: ${S.me.name}${S.me.dept ? ` (${S.me.dept})` : ''}`, `마감: ${deadline}`, description].filter(Boolean).join('\n'),
      link: `/inbox?task=${encodeURIComponent(taskId)}`,
      fromEmail: S.me.email, fromName: S.me.name, source: 'department_task',
    });
    closeModal();
    S.selected.clear(); renderOrg();
    showTab('work'); setWork('mine');
  } catch (e) {
    alert('업무 요청 실패: ' + (e.message || e));
    btn.disabled = false;
  }
}

// 응답 저장 (메신저 창·팝업 공통)
// 익명 설문: 답은 anon_answers(이름·시각 없음)에, 응답 여부만 responses/{email} 에 남긴다 → 1회만 제출
async function saveSurveyResponse(id, sv, answers, attachments) {
  const respRef = doc(db, 'messenger_surveys', id, 'responses', S.me.email);
  if (sv.anonymous) {
    if ((await getDoc(respRef)).exists()) throw new Error('이미 익명으로 응답했습니다. 익명 설문은 수정할 수 없습니다.');
    const b = writeBatch(db);
    b.set(doc(collection(db, 'messenger_surveys', id, 'anon_answers')), { answers });
    b.set(respRef, { name: S.me.name, submittedAt: serverTimestamp(), anonymous: true });
    await b.commit();
    return;
  }
  const data = { answers, name: S.me.name, submittedAt: serverTimestamp() };
  if (attachments) data.attachments = attachments;
  await setDoc(respRef, data, { merge: true });
}

async function openSurveyRespond(id) {
  const s = await getDoc(doc(db, 'messenger_surveys', id));
  if (!s.exists()) return alert('삭제된 설문입니다.');
  const sv = s.data();
  const mine = await getDoc(doc(db, 'messenger_surveys', id, 'responses', S.me.email));
  const mineData = mine.exists() ? mine.data() : null;
  const prev = mineData?.answers || {};
  const closed = sv.closed || (sv.deadline && toDate(sv.deadline) < new Date());
  const anonDone = sv.anonymous && !!mineData;
  const canSubmit = !closed && !anonDone;
  let keepFiles = [...(mineData?.attachments || [])];
  const body = modal(sv.kind === 'collect' ? '의견 수합' : '설문조사', `
    <div><b>${esc(sv.title)}</b></div>
    <div class="muted small">${esc(sv.createdByName)} · ${sv.deadline ? '마감 ' + fmtTime(sv.deadline) : '마감 없음'}${closed ? ' · <b style="color:#dc2626">마감됨</b>' : ''}</div>
    ${sv.anonymous ? `<div class="muted small">🔒 익명 설문입니다. 결과에 이름이 표시되지 않으며, 제출 후에는 수정할 수 없습니다.</div>` : ''}
    ${anonDone ? '<div class="detail-body">익명으로 응답을 제출했습니다.</div>' : ''}
    ${sv.desc ? `<div class="detail-body">${esc(sv.desc)}</div>` : ''}
    ${anonDone ? '' : sv.questions.map((q, i) => `<div class="q" data-q="${q.id}"><b>${i + 1}. ${esc(q.text)}</b>
      ${q.type === 'text'
        ? `<textarea rows="4">${esc(prev[q.id] || '')}</textarea>`
        : q.options.map((o) => `<label class="opt"><input type="${q.type === 'single' ? 'radio' : 'checkbox'}" name="${q.id}" value="${esc(o)}" ${[].concat(prev[q.id] || []).includes(o) ? 'checked' : ''} style="width:auto" /> ${esc(o)}</label>`).join('')}
    </div>`).join('')}
    ${sv.allowFiles && !anonDone ? `<label>첨부파일 <span class="muted small">(파일당 25MB 이하 · 30일 보관)</span></label>
      <div id="rKeep"></div>
      ${canSubmit ? '<input id="rFiles" type="file" multiple /><div id="rFileList" class="muted small"></div>' : ''}` : ''}
    ${canSubmit ? `<button id="rSubmit" class="primary">${mineData && !sv.anonymous ? '응답 수정' : '제출'}</button>` : ''}`);
  const drawKeep = () => {
    const box = body.querySelector('#rKeep');
    if (!box) return;
    box.innerHTML = keepFiles.length ? attachmentList(keepFiles) : '';
    bindAttachments(box, keepFiles);
    if (canSubmit) {
      box.querySelectorAll('.attach-row').forEach((row, i) => {
        const x = document.createElement('button');
        x.className = 'small';
        x.textContent = '빼기';
        x.onclick = () => { keepFiles.splice(i, 1); drawKeep(); };
        row.appendChild(x);
      });
    }
  };
  drawKeep();
  body.querySelector('#rFiles')?.addEventListener('change', (e) => {
    $('rFileList').textContent = [...e.target.files].map((f) => `${f.name} (${fmtSize(f.size)})`).join(', ');
  });
  body.querySelector('#rSubmit')?.addEventListener('click', async () => {
    const answers = {};
    for (const q of sv.questions) {
      const el = body.querySelector(`.q[data-q="${q.id}"]`);
      if (q.type === 'text') answers[q.id] = el.querySelector('textarea').value.trim();
      else if (q.type === 'single') answers[q.id] = el.querySelector('input:checked')?.value || '';
      else answers[q.id] = [...el.querySelectorAll('input:checked')].map((x) => x.value);
    }
    if (sv.anonymous && !confirm('익명 설문은 제출 후 수정할 수 없습니다. 제출할까요?')) return;
    const btn = $('rSubmit');
    btn.disabled = true;
    try {
      let attachments;
      if (sv.allowFiles) {
        const files = [...(body.querySelector('#rFiles')?.files || [])];
        if (files.some((f) => f.size > MAX_FILE)) throw new Error('25MB를 넘는 파일은 첨부할 수 없습니다.');
        attachments = [...keepFiles];
        for (let i = 0; i < files.length; i++) {
          btn.textContent = `파일 올리는 중 (${i + 1}/${files.length})…`;
          attachments.push(await uploadAttachment(files[i]));
        }
      }
      await saveSurveyResponse(id, sv, answers, attachments);
      closeModal();
      renderWork();
    } catch (e) {
      alert('제출 실패: ' + (e.message || e));
      btn.disabled = false;
      btn.textContent = mineData && !sv.anonymous ? '응답 수정' : '제출';
    }
  });
}

const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);
const answerText = (v) => [].concat(v ?? '').filter((x) => x !== '').join(', ');
function downloadCsv(name, rows) {
  const csv = '﻿' + rows.map((row) => row.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `${name}.csv`;
  a.click();
}

async function openSurveyResults(id) {
  const s = await getDoc(doc(db, 'messenger_surveys', id));
  const sv = s.data();
  const rs = (await getDocs(collection(db, 'messenger_surveys', id, 'responses'))).docs.map((d) => ({ email: d.id, ...d.data() }));
  const answered = new Set(rs.map((r) => r.email));
  const missing = sv.targetEmails.filter((e) => !answered.has(e));
  // 익명 설문은 이름 없는 답 묶음(anon_answers)으로 집계
  const answerSets = sv.anonymous
    ? (await getDocs(collection(db, 'messenger_surveys', id, 'anon_answers'))).docs.map((d) => ({ answers: d.data().answers || {} }))
    : rs.map((r) => ({ name: r.name, email: r.email, submittedAt: r.submittedAt, answers: r.answers || {}, attachments: r.attachments || [] }));
  const isCollect = sv.kind === 'collect';

  let main;
  if (isCollect) {
    // 의견 수합: 사람별 카드
    main = answerSets.length ? answerSets
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'))
      .map((r, ri) => `<div class="q"><div class="row"><b>${esc(r.name)}</b><span class="muted small" style="margin-left:auto">${fmtTime(r.submittedAt)}</span></div>
        ${sv.questions.map((q) => `<div>${sv.questions.length > 1 ? `<div class="muted small">${esc(q.text)}</div>` : ''}<div class="detail-body">${esc(answerText(r.answers[q.id])) || '<span class="muted">(빈 응답)</span>'}</div></div>`).join('')}
        ${r.attachments.length ? `<div data-att="${ri}"></div>` : ''}</div>`).join('')
      : '<div class="empty">아직 응답이 없습니다.</div>';
  } else {
    // 설문: 보기별 인원·비율, 서술형은 답 목록(익명이면 이름 없이)
    const total = answerSets.length;
    main = sv.questions.map((q, i) => {
      if (q.type === 'text') {
        const list = answerSets.filter((r) => r.answers[q.id]);
        return `<div class="q"><b>${i + 1}. ${esc(q.text)}</b>${list.map((r) => `<div class="detail-body">${sv.anonymous ? '' : `<b>${esc(r.name)}</b>: `}${esc(r.answers[q.id])}</div>`).join('') || '<span class="muted">응답 없음</span>'}</div>`;
      }
      const cnt = Object.fromEntries(q.options.map((o) => [o, 0]));
      answerSets.forEach((r) => [].concat(r.answers[q.id] || []).forEach((a) => { if (a in cnt) cnt[a]++; }));
      const top = Math.max(0, ...Object.values(cnt));
      return `<div class="q"><b>${i + 1}. ${esc(q.text)}</b> <span class="muted small">${q.type === 'multi' ? '복수 선택 · 응답자 대비 비율' : '단일 선택'}</span>${q.options.map((o) => `
        <div class="row"><span style="width:38%${cnt[o] && cnt[o] === top ? ';font-weight:700' : ''}">${esc(o)}</span><div class="bar" style="flex:1"><i style="width:${pct(cnt[o], total)}%"></i></div><span style="width:72px;text-align:right">${cnt[o]}명 · ${pct(cnt[o], total)}%</span></div>`).join('')}</div>`;
    }).join('');
  }

  const body = modal('결과: ' + sv.title, `
    <div>응답 <b>${rs.length}</b> / ${sv.targetEmails.length}명 (${pct(rs.length, sv.targetEmails.length)}%)${sv.anonymous ? ' · 🔒 익명' : ''}${sv.closed ? ' · <b style="color:#dc2626">마감됨</b>' : ''}</div>
    ${main}
    <details><summary>미응답자 ${missing.length}명</summary>${chips(missing)}</details>
    <div class="row" style="flex-wrap:wrap">
      ${isCollect ? '<button id="xCopy" class="primary">의견 전체 복사</button>' : ''}
      <button id="xCsv">엑셀(CSV) 내려받기</button>
      ${missing.length ? '<button id="xRemind">미응답자 재알림</button>' : ''}
      <button id="xClose">${sv.closed ? '다시 열기' : '마감하기'}</button>
    </div>`);
  if (isCollect) {
    answerSets.forEach((r, ri) => {
      const box = body.querySelector(`[data-att="${ri}"]`);
      if (box) { box.innerHTML = attachmentList(r.attachments); bindAttachments(box, r.attachments); }
    });
  }
  body.querySelector('#xCopy')?.addEventListener('click', async () => {
    const text = answerSets.map((r) => {
      const parts = sv.questions.map((q) => (sv.questions.length > 1 ? `- ${q.text}: ` : '') + (answerText(r.answers[q.id]) || '(빈 응답)'));
      const files = r.attachments.length ? [`- 첨부: ${r.attachments.map((a) => a.name).join(', ')}`] : [];
      return [`[${r.name}]`, ...parts, ...files].join('\n');
    }).join('\n\n');
    await navigator.clipboard.writeText(`${sv.title} (응답 ${rs.length}/${sv.targetEmails.length}명)\n\n${text}`);
    body.querySelector('#xCopy').textContent = '복사했습니다 ✓';
  });
  body.querySelector('#xCsv').onclick = () => {
    const qHead = sv.questions.map((q) => q.text);
    if (sv.anonymous) {
      downloadCsv(sv.title, [['번호', ...qHead], ...answerSets.map((r, i) => [i + 1, ...sv.questions.map((q) => answerText(r.answers[q.id]))])]);
    } else {
      downloadCsv(sv.title, [
        ['이름', '이메일', '제출시각', ...qHead, ...(isCollect ? ['첨부파일'] : [])],
        ...answerSets.map((r) => [r.name, r.email, toDate(r.submittedAt)?.toLocaleString('ko-KR') || '', ...sv.questions.map((q) => answerText(r.answers[q.id])), ...(isCollect ? [r.attachments.map((a) => a.name).join(', ')] : [])]),
      ]);
    }
  };
  body.querySelector('#xRemind')?.addEventListener('click', async () => {
    await deliver(missing, { type: sv.kind, refId: id, title: '[재알림] ' + sv.title, body: '아직 응답하지 않으셨습니다. 응답 부탁드립니다.', fromEmail: S.me.email, fromName: S.me.name });
    alert(`${missing.length}명에게 재알림을 보냈습니다.`);
  });
  body.querySelector('#xClose').onclick = async () => { await updateDoc(doc(db, 'messenger_surveys', id), { closed: !sv.closed }); closeModal(); renderWork(); };
}

async function openNoteStatus(id, q = '') {
  const n = (await getDoc(doc(db, 'messenger_notes', id))).data();
  if (!n) return alert('쪽지를 찾을 수 없습니다.');
  const read = n.to.filter((e) => n.readBy?.[enc(e)]);
  const unread = n.to.filter((e) => !n.readBy?.[enc(e)]);
  const body = modal(n.type === 'notice' ? '공지 확인 현황' : '쪽지 확인 현황', `
    <div><b>${highlight(n.title, q, esc)}</b></div><div class="muted small">${fmtTime(n.createdAt)}</div>
    <div class="detail-body">${highlight(n.body, q, esc)}</div>
    ${attachmentList(n.attachments)}
    <label>읽음 ${read.length}명</label>${chips(read)}
    <label>안읽음 ${unread.length}명</label>${chips(unread)}`);
  bindAttachments(body, n.attachments);
}

// ── 업무 탭 ────────────────────────────────────────────
document.querySelectorAll('[data-work]').forEach((b) => (b.onclick = () => setWork(b.dataset.work)));
function setWork(m) {
  S.workMode = m;
  document.querySelectorAll('[data-work]').forEach((b) => b.classList.toggle('active', b.dataset.work === m));
  renderWork();
}
let workSeq = 0;
async function renderWork() {
  if (!S.me) return;
  const seq = ++workSeq;
  let html = '';
  if (S.workMode === 'todo') {
    const snap = await getDocs(query(collection(db, 'messenger_surveys'), where('targetEmails', 'array-contains', S.me.email)));
    const list = await Promise.all(snap.docs.map(async (d) => ({ id: d.id, ...d.data(), done: (await getDoc(doc(db, 'messenger_surveys', d.id, 'responses', S.me.email))).exists() })));
    // 웹앱 업무 요청 중 나에게 온 것 (메신저 의견 수합 포함)
    const tsnap = await getDocs(query(collection(db, 'department_tasks'), where('targetEmails', 'array-contains', S.me.email)));
    const tasks = tsnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((t) => t.status !== 'closed' && !isHiddenByMe(t)).map((t) => ({
      web: true, id: t.id, title: t.title, from: t.creatorName, deadline: t.deadline, closed: t.status === 'completed',
      done: !!t.submissions?.[S.me.email] || Object.values(t.submissions || {}).some((x) => lc(x?.submitterEmail) === S.me.email),
      at: new Date(t.createdAt || 0).getTime(),
    }));
    const all = [
      ...list.map((s) => ({ id: s.id, title: s.title, from: s.createdByName, kind: s.kind, done: s.done, closed: s.closed, deadlineText: s.deadline ? fmtTime(s.deadline) : '', at: toDate(s.createdAt)?.getTime() || 0 })),
      ...tasks.map((t) => ({ ...t, deadlineText: t.deadline || '' })),
    ].filter((x) => !(x.web && x.done && x.closed));
    all.sort((a, b) => a.done - b.done || b.at - a.at);
    $('bWork').textContent = all.filter((x) => !x.done && !x.closed).length || '';
    html = all.map((s) => `<div class="item ${s.done || s.closed ? '' : 'unread'}" ${s.web ? `data-t="${s.id}"` : `data-s="${s.id}"`}>
      <div class="body"><div class="title"><span class="kind ${s.web ? 'popup' : 'survey'}">${s.web ? '업무' : s.kind === 'collect' ? '수합' : '설문'}</span>${esc(s.title)}</div>
      <div class="sub">${esc(s.from || '')} · ${s.done ? '응답 완료' : s.closed ? '마감' : '미응답'}${s.deadlineText ? ' · 마감 ' + esc(s.deadlineText) : ''}</div></div></div>`).join('');
  } else if (S.workMode === 'mine') {
    const snap = await getDocs(query(collection(db, 'messenger_surveys'), where('createdBy', '==', S.me.email)));
    const tsnap = await getDocs(query(collection(db, 'department_tasks'), where('creatorEmail', '==', S.me.email)));
    const submittedCount = (t) => (t.targetEmails || []).filter((e) => t.submissions?.[lc(e)] || Object.values(t.submissions || {}).some((x) => lc(x?.submitterEmail) === lc(e))).length;
    const STATUS = { active: '진행 중', completed: '전원 제출', closed: '마감' };
    const all = [
      ...snap.docs.map((d) => ({ id: d.id, ...d.data() })).map((s) => ({ id: s.id, title: s.title, label: s.kind === 'collect' ? '수합' : '설문', sub: `대상 ${s.targetEmails.length}명 · ${s.closed ? '마감' : '진행 중'}`, at: toDate(s.createdAt)?.getTime() || 0, created: s.createdAt })),
      ...tsnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((t) => !isHiddenByMe(t)).map((t) => ({ web: true, id: t.id, title: t.title, label: '업무', sub: `제출 ${submittedCount(t)}/${(t.targetEmails || []).length}명 · ${STATUS[t.status] || t.status} · 마감 ${t.deadline || '-'}`, at: new Date(t.createdAt || 0).getTime(), created: t.createdAt })),
    ].sort((a, b) => b.at - a.at).slice(0, 100);
    html = all.map((s) => `<div class="item" ${s.web ? `data-t="${s.id}"` : `data-r="${s.id}"`}>
      <div class="body"><div class="title"><span class="kind ${s.web ? 'popup' : 'survey'}">${s.label}</span>${esc(s.title)}</div>
      <div class="sub">${esc(s.sub)}</div></div><div class="time">${fmtTime(s.created)}</div></div>`).join('');
  }
  if (seq === workSeq) $('workList').innerHTML = html || '<div class="empty">항목이 없습니다.</div>';
}
$('workList').onclick = (e) => {
  const el = e.target.closest('.item');
  if (!el) return;
  if (el.dataset.s) openSurveyRespond(el.dataset.s);
  if (el.dataset.r) openSurveyResults(el.dataset.r);
  // 웹앱 업무: 받는 분은 제출 창, 요청자는 제출 현황이 웹앱(자동 로그인)에서 바로 열린다
  if (el.dataset.t) openWebLink(`/inbox?task=${encodeURIComponent(el.dataset.t)}`);
};
