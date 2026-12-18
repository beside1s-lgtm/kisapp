/**
 * 웹 로그인 팝업용: 내 학년 말 인계서(업무·비품) 미제출 상태 판정.
 * 제출 판정은 교무부장 명렬표·KIS 메신저와 같다 — 제출 완료(작성자 수정 불가 상태) 문서가 1건이라도 있으면 그 종류는 '제출함'.
 * 이미 제출한 종류는 null 을 돌려주어 팝업·바로가기 대상에서 완전히 빠진다.
 */
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { getHandoverLockStatus } from '@/lib/services/handoverLockService';

/** draft: 임시저장만 됨, rejected: 반려(다시 제출 필요), none: 작성 안 함 */
export type HandoverPendingState = 'draft' | 'rejected' | 'none';

const FIXTURE_EDITABLE = ['DRAFT', 'REJECTED'];
const lc = (e?: string | null) => (e || '').trim().toLowerCase();

/** 비품 인계서 작성 요청이 켜져 있고 내가 대상인데 아직 제출하지 않았으면 그 상태, 아니면 null */
export async function getMyFixtureWriteState(email: string): Promise<{ state: HandoverPendingState; deadline?: string } | null> {
  const me = lc(email);
  if (!me) return null;
  const db = getDb();
  const ns = await getDoc(doc(db, 'settings', 'fixture_handover_notice'));
  if (!ns.exists()) return null;
  const n = ns.data() as { active?: boolean; year?: number; eligibleEmails?: string[]; recipientEmails?: string[]; deadline?: string };
  if (!n.active || !n.year) return null;
  if (n.recipientEmails?.length && !n.recipientEmails.map(lc).includes(me)) return null;
  if (!n.eligibleEmails?.map(lc).includes(me)) return null;
  const lock = await getHandoverLockStatus(n.year).catch(() => null);
  if (lock?.isLocked) return null;

  const snap = await getDocs(query(collection(db, 'handover_documents'), where('authorEmail', '==', me)));
  const mine = snap.docs.map((d) => d.data() as { isFixture?: boolean; year?: number; status?: string }).filter((d) => d.isFixture && d.year === n.year);
  if (mine.some((d) => d.status && !FIXTURE_EDITABLE.includes(d.status))) return null; // 이미 제출 → 절대 다시 알리지 않음
  const state: HandoverPendingState = mine.some((d) => d.status === 'DRAFT')
    ? 'draft'
    : mine.some((d) => d.status === 'REJECTED')
      ? 'rejected'
      : 'none';
  return { state, deadline: n.deadline };
}
