import { db } from '@/lib/firebase';
import { doc, runTransaction, getDoc } from 'firebase/firestore';
import type { FixtureHandoverDocument } from '@/lib/types/fixtureHandover';
import {
  FIXTURE_COLLECTION,
  getResolvedVicePrincipalInfo,
} from '@/lib/services/fixtureHandoverService';
import { notifyFixtureSuccessorAssigned } from '@/lib/services/handoverSuccessorNotify';
import { notifyMessenger, getOrgRecipients } from '@/lib/services/messengerService';

/**
 * 비품 인계서 인수자 연결 (인수자 미정 인계서 처리)
 *
 * - 후임자 직접 인수: 인수자가 비어 있는 인계서를 후임자가 골라 [내가 인수] → 인수 확인 대기로 전환
 *   (서명 전에는 본인이 [인수 취소]로 되돌릴 수 있음)
 * - 인수인계 관리자(교무부장·인수인계 담당자·교감·관리자) 지정/변경/해제
 *   권한이 사람이 아닌 직책(조직도)에 붙어 있어 교무부장이 바뀌어도 새 담당자가 이어서 처리한다.
 * - 인수 불필요(폐실·통합): 사유·비품 처리 방법을 남기고 인수자 없이 교감 결재로 넘긴다.
 * 모든 전환은 트랜잭션으로 최신 상태를 다시 확인해 동시에 두 사람이 인수하는 충돌을 막는다.
 */

const lc = (e?: string | null) => (e || '').trim().toLowerCase();
const FIXTURE_LINK = '/teacher/handover?mainTab=fixture';

interface Actor {
  email: string;
  name: string;
}

export function getFixtureRoomLabel(d: Pick<FixtureHandoverDocument, 'type' | 'grade' | 'classNum' | 'roomName'>): string {
  return d.type === 'CLASSROOM' ? `${d.grade || '?'}학년 ${d.classNum || '?'}반` : d.roomName || '특별실';
}

/** 인수자가 아직 없고 교감 결재 전인 인계서 (후임자 직접 인수·관리자 지정 대상) */
export function isFixtureUnassigned(d: FixtureHandoverDocument): boolean {
  if (d.noSuccessorRequired) return false;
  if (lc(d.successorEmail)) return false;
  return d.status === 'SUBMITTED_WAITING_ACADEMIC_HEAD' || d.status === 'SUBMITTED';
}

/** 인수자는 연결됐지만 아직 확인·서명 전 (관리자 변경·해제 대상) */
export function isFixtureAwaitingSuccessor(d: FixtureHandoverDocument): boolean {
  return d.status === 'SUBMITTED_WAITING_SUCCESSOR' && !d.successorChecked && Boolean(lc(d.successorEmail));
}

/** 본인이 직접 인수했고 아직 서명 전이면 [인수 취소] 가능 */
export function canCancelOwnClaim(d: FixtureHandoverDocument, email: string): boolean {
  return isFixtureAwaitingSuccessor(d) && d.successorAssignedBy === 'self' && lc(d.successorEmail) === lc(email);
}

function notifyManagersAndAuthor(d: FixtureHandoverDocument, title: string, body: string, actor: Actor) {
  const recipients = getOrgRecipients(['handover']).then((list) =>
    Array.from(new Set([...list, lc(d.authorEmail)].filter(Boolean)))
  );
  notifyMessenger(
    recipients,
    { title, body, link: FIXTURE_LINK, fromEmail: actor.email, fromName: actor.name, source: 'fixture_handover_claim' },
    actor.email
  );
}

/** 후임자 직접 인수 */
export async function claimFixtureAsSuccessor(
  docId: string,
  actor: Actor,
  nextYearSpaceNote: string = ''
): Promise<FixtureHandoverDocument> {
  const me = lc(actor.email);
  if (!me) throw new Error('로그인 정보를 확인할 수 없습니다.');
  const ref = doc(db, FIXTURE_COLLECTION, docId);
  const nowIso = new Date().toISOString();

  const claimed = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('비품 인계서를 찾을 수 없습니다.');
    const d = { ...(snap.data() as FixtureHandoverDocument), id: snap.id };
    if (!isFixtureUnassigned(d)) {
      throw new Error('이미 다른 인수자가 연결되었거나 인수할 수 없는 단계의 인계서입니다. 목록을 새로 고쳐 주세요.');
    }
    if (lc(d.authorEmail) === me) throw new Error('본인이 작성한 인계서는 인수할 수 없습니다.');
    const patch = {
      successorEmail: me,
      successorName: actor.name || me,
      successorChecked: false,
      successorCheckedAt: '',
      successorSignature: '',
      successorAssignedBy: 'self' as const,
      successorAssignedAt: nowIso,
      successorAssignedByName: actor.name || me,
      nextYearSpaceNote: nextYearSpaceNote.trim(),
      status: 'SUBMITTED_WAITING_SUCCESSOR' as const,
      updatedAt: nowIso,
    };
    tx.update(ref, patch);
    return { ...d, ...patch };
  });

  const room = getFixtureRoomLabel(claimed);
  notifyManagersAndAuthor(
    claimed,
    `[비품 인수] ${room} 비품 인계서를 ${actor.name} 선생님이 인수했습니다`,
    `${claimed.authorName || '전임자'} 선생님의 ${room} 비품 인계서를 ${actor.name} 선생님이 직접 인수했습니다.` +
      (claimed.nextYearSpaceNote ? `\n차년도 사용 공간: ${claimed.nextYearSpaceNote}` : '') +
      `\n잘못 연결된 경우 학년 말 인수인계 > 비품 인수인계에서 인수자를 변경해 주세요.`,
    actor
  );
  return claimed;
}

/** 본인이 직접 인수한 인계서를 서명 전에 되돌리기 */
export async function cancelFixtureClaim(docId: string, actor: Actor): Promise<void> {
  const ref = doc(db, FIXTURE_COLLECTION, docId);
  const nowIso = new Date().toISOString();
  const prev = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('비품 인계서를 찾을 수 없습니다.');
    const d = { ...(snap.data() as FixtureHandoverDocument), id: snap.id };
    if (!canCancelOwnClaim(d, actor.email)) {
      throw new Error('직접 인수한 인계서만, 인수 확인·서명 전에 취소할 수 있습니다.');
    }
    tx.update(ref, {
      successorEmail: '',
      successorName: '',
      successorAssignedBy: '',
      successorAssignedAt: '',
      successorAssignedByName: '',
      nextYearSpaceNote: '',
      status: 'SUBMITTED_WAITING_ACADEMIC_HEAD',
      updatedAt: nowIso,
    });
    return d;
  });
  const room = getFixtureRoomLabel(prev);
  notifyManagersAndAuthor(
    prev,
    `[비품 인수 취소] ${room} 비품 인계서`,
    `${actor.name} 선생님이 ${room} 비품 인계서 인수를 취소했습니다. 다시 인수자 미정 상태가 되었습니다.`,
    actor
  );
}

/** 인수인계 관리자: 인수자 지정·변경 (인수자 미정 또는 서명 전 인계서) */
export async function assignFixtureSuccessorByManager(
  docId: string,
  successor: { email: string; name: string },
  actor: Actor,
  nextYearSpaceNote: string = ''
): Promise<void> {
  const to = lc(successor.email);
  if (!to) throw new Error('인수자를 선택해 주세요.');
  const ref = doc(db, FIXTURE_COLLECTION, docId);
  const nowIso = new Date().toISOString();
  const updated = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('비품 인계서를 찾을 수 없습니다.');
    const d = { ...(snap.data() as FixtureHandoverDocument), id: snap.id };
    if (!isFixtureUnassigned(d) && !isFixtureAwaitingSuccessor(d) && !d.noSuccessorRequired) {
      throw new Error('인수 확인·서명이 끝났거나 교감 결재로 넘어간 인계서는 인수자를 바꿀 수 없습니다.');
    }
    if (d.noSuccessorRequired && d.status !== 'READY_FOR_VP_APPROVAL') {
      throw new Error('현재 단계에서는 인수자를 지정할 수 없습니다.');
    }
    if (lc(d.authorEmail) === to) throw new Error('작성자 본인을 인수자로 지정할 수 없습니다.');
    const patch = {
      successorEmail: to,
      successorName: successor.name || to,
      successorChecked: false,
      successorCheckedAt: '',
      successorSignature: '',
      successorAssignedBy: 'manager' as const,
      successorAssignedAt: nowIso,
      successorAssignedByName: actor.name,
      nextYearSpaceNote: nextYearSpaceNote.trim(),
      // 인수 불필요로 넘겼던 인계서를 다시 인수자에게 연결하는 경우 처리 기록 해제
      noSuccessorRequired: false,
      noSuccessorReason: '',
      noSuccessorDisposition: '',
      noSuccessorMarkedByName: '',
      noSuccessorMarkedAt: '',
      academicHeadChecked: false,
      status: 'SUBMITTED_WAITING_SUCCESSOR' as const,
      updatedAt: nowIso,
    };
    tx.update(ref, patch);
    return { ...d, ...patch };
  });
  await notifyFixtureSuccessorAssigned(
    to,
    { authorName: updated.authorName, room: getFixtureRoomLabel(updated), year: updated.year },
    { email: actor.email, name: actor.name }
  );
}

/** 인수인계 관리자: 인수자 연결 해제 (서명 전) → 다시 인수자 미정 */
export async function unassignFixtureSuccessorByManager(docId: string): Promise<void> {
  const ref = doc(db, FIXTURE_COLLECTION, docId);
  const nowIso = new Date().toISOString();
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('비품 인계서를 찾을 수 없습니다.');
    const d = { ...(snap.data() as FixtureHandoverDocument), id: snap.id };
    if (!isFixtureAwaitingSuccessor(d)) {
      throw new Error('인수 확인·서명 전인 인계서만 연결을 해제할 수 있습니다.');
    }
    tx.update(ref, {
      successorEmail: '',
      successorName: '',
      successorAssignedBy: '',
      successorAssignedAt: '',
      successorAssignedByName: '',
      nextYearSpaceNote: '',
      status: 'SUBMITTED_WAITING_ACADEMIC_HEAD',
      updatedAt: nowIso,
    });
  });
}

/** 인수인계 관리자: 인수 불필요(폐실·통합) 처리 → 인수자 없이 교감 결재 대기로 */
export async function markFixtureNoSuccessorRequired(
  docId: string,
  input: { reason: string; disposition: string },
  actor: Actor
): Promise<void> {
  const reason = input.reason.trim();
  if (!reason) throw new Error('인수 불필요 사유를 입력해 주세요.');
  const ref = doc(db, FIXTURE_COLLECTION, docId);
  const nowIso = new Date().toISOString();
  const vp = await getResolvedVicePrincipalInfo();
  const prev = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('비품 인계서를 찾을 수 없습니다.');
    const d = { ...(snap.data() as FixtureHandoverDocument), id: snap.id };
    if (!isFixtureUnassigned(d) && !isFixtureAwaitingSuccessor(d)) {
      throw new Error('인수 확인·서명이 끝났거나 교감 결재로 넘어간 인계서는 인수 불필요로 처리할 수 없습니다.');
    }
    tx.update(ref, {
      noSuccessorRequired: true,
      noSuccessorReason: reason,
      noSuccessorDisposition: input.disposition.trim(),
      noSuccessorMarkedByName: actor.name,
      noSuccessorMarkedAt: nowIso,
      successorEmail: '',
      successorName: '',
      successorChecked: false,
      successorSignature: '',
      successorAssignedBy: '',
      successorAssignedAt: '',
      successorAssignedByName: '',
      nextYearSpaceNote: '',
      // 관리자가 확인한 것으로 보고 교감 결재 대기로 바로 넘긴다
      academicHeadChecked: true,
      academicHeadCheckedAt: nowIso,
      academicHeadName: actor.name,
      academicHeadEmail: lc(actor.email),
      vicePrincipalName: vp.name,
      vicePrincipalEmail: vp.email,
      status: 'READY_FOR_VP_APPROVAL',
      updatedAt: nowIso,
    });
    return d;
  });
  const room = getFixtureRoomLabel(prev);
  if (lc(prev.authorEmail) && lc(prev.authorEmail) !== lc(actor.email)) {
    notifyMessenger([lc(prev.authorEmail)], {
      title: `[비품 인계] ${room} 인수 불필요 처리`,
      body: `${room} 비품 인계서가 인수 불필요(${reason})로 처리되어 교감 결재로 넘어갔습니다.` +
        (input.disposition.trim() ? `\n비품 처리: ${input.disposition.trim()}` : ''),
      link: FIXTURE_LINK,
      fromEmail: actor.email,
      fromName: actor.name,
      source: 'fixture_handover_claim',
    });
  }
}

/** 단건 최신 조회 (다이얼로그 처리 후 화면 갱신용) */
export async function getFixtureDocFresh(docId: string): Promise<FixtureHandoverDocument | null> {
  const snap = await getDoc(doc(db, FIXTURE_COLLECTION, docId));
  return snap.exists() ? ({ ...(snap.data() as FixtureHandoverDocument), id: snap.id }) : null;
}
