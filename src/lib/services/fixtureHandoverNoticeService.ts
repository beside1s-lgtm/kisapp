import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import type { UserProfile } from '@/lib/types';
import type { FixtureHandoverDocument } from '@/lib/types/fixtureHandover';
import type { HandoverNotice } from '@/lib/types/handover';
import { CURRENT_SCHOOL_YEAR, getFacultyHandoverStatusList } from '@/lib/services/handoverService';
import { sendMessengerPopup } from '@/lib/services/messengerService';

/**
 * 학년 말 인수인계 알림 팝업 (업무 인수인계서 + 비품 인계서 통합)
 * - 작성 요청(통합): 교무부장이 업무·비품 어느 탭에서 [팝업 발송]을 눌러도 두 인계서를 함께 요청한다.
 *   settings/handover_notice(업무) 와 settings/fixture_handover_notice(비품) 를 함께 켜고,
 *   둘 중 하나라도 미제출인 교원에게 메신저 팝업 1건 (메신저 작성 창에서 탭으로 업무/비품 선택)
 * - 인수 확인 요청: 비품 인계서를 받고 아직 확인·서명하지 않은 차년도 인수자에게 메신저 팝업
 * 메신저 작성 요청 [바로가기]는 학년 말 인수인계 페이지(/teacher/handover)로 이동해 업무를 선택한 뒤 작성하고,
 * [인수 확인하기] 는 포털 없이 /handover-write 작성 전용 창으로 열린다.
 */

const FIXTURE_COL = 'handover_documents';
const FIXTURE_EDITABLE = ['DRAFT', 'REJECTED'];

export interface FixtureHandoverNotice {
  active: boolean;
  year: number;
  title: string;
  message: string;
  requestedByEmail: string;
  requestedByName: string;
  requestedAt: string;
  /** 발송 시점의 대상 교원 전체 (업무 인수인계 명렬표 기준) */
  eligibleEmails?: string[];
  /** 수신자 직접 선택 시 지정 계정 */
  recipientEmails?: string[];
  /** 제출 기한 (YYYY-MM-DD) */
  deadline?: string;
}

export interface FixtureNoticeCandidate {
  email: string;
  name: string;
  dept: string;
  role: string;
  /** 비품 인계서 제출 여부 */
  submitted: boolean;
  /** 업무 인수인계서 작성 대상 여부 (업무 담당 설정에 배정 업무가 없으면 false) */
  dutyRequired: boolean;
  /** 업무 인수인계서 제출 여부 (교무부장 명렬표 기준) */
  dutySubmitted: boolean;
  /** 제출한 업무 인수인계서 건수 */
  dutyCount: number;
  /** 제출한 비품 인계서 건수 */
  fixtureCount: number;
}

export interface PendingFixtureSuccessorConfirmation {
  email: string;
  name: string;
  count: number;
  rooms: string[];
}

const lc = (e?: string | null) => (e || '').trim().toLowerCase();

export function fixtureRoomLabel(d: Pick<FixtureHandoverDocument, 'type' | 'grade' | 'classNum' | 'roomName'>): string {
  if (d.type === 'CLASSROOM') return `${d.grade || '?'}학년 ${d.classNum || '?'}반`;
  return d.roomName || '특별실';
}

async function getYearFixtureDocs(year: number): Promise<FixtureHandoverDocument[]> {
  const snap = await getDocs(query(collection(getDb(), FIXTURE_COL), where('isFixture', '==', true)));
  return snap.docs
    .map(d => ({ ...(d.data() as FixtureHandoverDocument), id: d.id }))
    .filter(d => d.year === year);
}

/** 비품 인계서 작성 요청 대상 교원과 제출 여부 (대상 기준은 업무 인수인계 명렬표와 동일) */
export async function getFixtureNoticeCandidates(year: number = CURRENT_SCHOOL_YEAR): Promise<FixtureNoticeCandidate[]> {
  const [rows, docs] = await Promise.all([getFacultyHandoverStatusList(year), getYearFixtureDocs(year)]);
  const fixtureCounts = new Map<string, number>();
  docs
    .filter(d => d.status && !FIXTURE_EDITABLE.includes(d.status))
    .forEach(d => fixtureCounts.set(lc(d.authorEmail), (fixtureCounts.get(lc(d.authorEmail)) || 0) + 1));
  return rows.map(r => ({
    email: r.email,
    name: r.name,
    dept: r.dept,
    role: r.role,
    submitted: (fixtureCounts.get(lc(r.email)) || 0) > 0,
    dutyRequired: Boolean(r.dutyHandoverRequired),
    dutySubmitted: r.status === 'SUBMITTED',
    dutyCount: r.status === 'SUBMITTED' ? r.submittedDocCount || 1 : 0,
    fixtureCount: fixtureCounts.get(lc(r.email)) || 0,
  }));
}

/**
 * 교무부장: 학년 말 인수인계서(업무 + 비품) 통합 작성 요청 팝업 발송.
 * 두 인계서를 모두 제출한 교원에게는 보내지 않고, 미제출 인계서 종류를 본문에 안내한다.
 */
export async function triggerCombinedHandoverNotice(
  noticeData: { title?: string; message?: string; year?: number; recipientEmails?: string[]; deadline?: string },
  senderProfile: UserProfile
): Promise<{ messengerSent: number; skippedSubmitted: number; eligible: number }> {
  const db = getDb();
  const deadline = /^\d{4}-\d{2}-\d{2}$/.test(noticeData.deadline || '') ? noticeData.deadline : '';
  const year = noticeData.year || CURRENT_SCHOOL_YEAR;
  const candidates = await getFixtureNoticeCandidates(year);
  // 비품 인계서는 교원 전체가 대상, 업무 인수인계서는 배정 업무가 있는 교원만 대상
  const eligibleEmails = candidates.map(c => c.email).filter(Boolean);
  const dutyEligibleEmails = candidates.filter(c => c.dutyRequired).map(c => c.email).filter(Boolean);
  const byEmail = new Map(candidates.map(c => [c.email, c]));
  const recipientEmails = Array.from(new Set((noticeData.recipientEmails || []).map(lc).filter(Boolean)));
  const title = noticeData.title || `[학년 말 인수인계] ${year}학년도 업무·비품 인수인계서 작성 요청`;
  const message =
    noticeData.message ||
    `${year}학년도 학년 말 인수인계를 진행합니다. 업무 인수인계서와 학급·특별실 비품 인계서를 함께 작성해 기한 내 제출해 주시기 바랍니다.`;
  const common = {
    active: true,
    year,
    title,
    message,
    requestedByEmail: senderProfile.email,
    requestedByName: senderProfile.name,
    requestedAt: new Date().toISOString(),
    eligibleEmails,
    // 수신자를 직접 골라 보내도 공지 대상(웹 팝업·메신저 재알림)은 전체 대상 그대로 둔다.
    // 고른 수신자는 이번 메신저 팝업 발송 대상(baseTargets)에만 쓴다 (한 명에게 재발송해도 나머지 대상이 빠지지 않게)
    ...(deadline ? { deadline } : {}),
  };
  // 웹앱 로그인 팝업(업무)·메신저 재알림(업무·비품)이 같은 공지를 바라보도록 두 문서를 함께 켠다
  await Promise.all([
    setDoc(doc(db, 'settings', 'handover_notice'), { ...common, eligibleEmails: dutyEligibleEmails } as HandoverNotice),
    setDoc(doc(db, 'settings', 'fixture_handover_notice'), common as FixtureHandoverNotice),
  ]);

  const baseTargets = recipientEmails.length > 0 ? recipientEmails : eligibleEmails;
  const groups: Record<'both' | 'duty' | 'fixture', string[]> = { both: [], duty: [], fixture: [] };
  baseTargets.forEach(e => {
    const c = byEmail.get(e);
    if (!c) return;
    const needDuty = c.dutyRequired && !c.dutySubmitted;
    const needFixture = !c.submitted;
    if (needDuty && needFixture) groups.both.push(e);
    else if (needDuty) groups.duty.push(e);
    else if (needFixture) groups.fixture.push(e);
  });
  const LABEL = { both: '업무 인수인계서 · 비품 인계서', duty: '업무 인수인계서', fixture: '비품 인계서' } as const;
  for (const key of ['both', 'duty', 'fixture'] as const) {
    if (groups[key].length === 0) continue;
    try {
      await sendMessengerPopup(groups[key], {
        title,
        body: `${message}\n\n작성할 인계서: ${LABEL[key]}${deadline ? `\n제출 기한: ${deadline}` : ''}\n학년 말 인수인계 페이지에서 작성할 업무를 선택한 뒤 작성·제출해 주세요.`,
        // 작성 창을 바로 열지 않고 학년 말 인수인계 페이지(업무 선택 화면)로 이동
        link: key === 'fixture' ? '/teacher/handover?mainTab=fixture' : '/teacher/handover?mainTab=duty&tab=my',
        fromEmail: senderProfile.email,
        fromName: senderProfile.name,
        source: 'handover',
      });
    } catch (e) {
      console.error('[handover] 통합 작성 요청 메신저 팝업 발송 실패:', key, e);
    }
  }
  const sent = groups.both.length + groups.duty.length + groups.fixture.length;
  return { messengerSent: sent, skippedSubmitted: baseTargets.length - sent, eligible: eligibleEmails.length };
}

/** 비품 인계서를 받고 아직 확인·서명하지 않은 차년도 인수자 목록 */
export async function getPendingFixtureSuccessorConfirmations(
  year: number = CURRENT_SCHOOL_YEAR
): Promise<PendingFixtureSuccessorConfirmation[]> {
  const docs = await getYearFixtureDocs(year);
  const map = new Map<string, PendingFixtureSuccessorConfirmation>();
  docs
    .filter(d => d.status === 'SUBMITTED_WAITING_SUCCESSOR' && !d.successorChecked && lc(d.successorEmail))
    .forEach(d => {
      const email = lc(d.successorEmail);
      const cur = map.get(email) || { email, name: d.successorName || email, count: 0, rooms: [] };
      cur.count += 1;
      const room = fixtureRoomLabel(d);
      if (!cur.rooms.includes(room)) cur.rooms.push(room);
      map.set(email, cur);
    });
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

/** 교무부장: 선택한 인수자에게 비품 인계서 인수 확인 요청 메신저 팝업 (지금도 확인할 인계서가 남은 인수자만) */
export async function sendFixtureSuccessorConfirmReminder(
  successorEmails: string[],
  senderProfile: UserProfile,
  year: number = CURRENT_SCHOOL_YEAR
): Promise<{ sent: number; skipped: number }> {
  const pending = await getPendingFixtureSuccessorConfirmations(year);
  const byEmail = new Map(pending.map(p => [p.email, p]));
  const wanted = Array.from(new Set(successorEmails.map(lc).filter(Boolean)));
  const targets = wanted.filter(e => byEmail.has(e));
  for (const email of targets) {
    const p = byEmail.get(email)!;
    try {
      await sendMessengerPopup([email], {
        title: `[비품 인수 확인 요청] ${year}학년도 비품 인계서 ${p.count}건`,
        body: `${p.name} 선생님께 인계된 비품 인계서를 확인하고 서명해 주세요.\n인수 학급·특별실: ${p.rooms.join(', ') || '-'}`,
        link: '/handover-write?type=fixture-receive',
        fromEmail: senderProfile.email,
        fromName: senderProfile.name,
        source: 'fixture_handover_successor',
      });
    } catch (e) {
      console.error('[fixture-handover] 인수 확인 메신저 팝업 발송 실패:', email, e);
    }
  }
  return { sent: targets.length, skipped: wanted.length - targets.length };
}
