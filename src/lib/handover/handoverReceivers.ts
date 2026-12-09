/**
 * 학년 말 업무 인수인계 — 인수자(받는 사람) 판정 공용 로직 (Firestore 접근 없음)
 *
 * 차년도 업무분장표(NextYearDutyRoster)의 각 자리는 담당자 1명과 '넘겨받을 올해 업무' 목록을 가진다.
 * 인계서의 대표·부가 업무 중 하나라도 어떤 자리의 올해 업무와 같으면 그 자리의 담당자가 인계서를 받는다.
 * 올해 업무 하나가 여러 자리에 들어 있으면(업무 분할) 담당자 전원이 같은 인계서를 받고, 각자 확인·서명한다.
 */
import type { HandoverDocument, HandoverSuccessorCheck, NextYearDutyRole } from '@/lib/types/handover';

const lc = (e?: string | null) => (e || '').trim().toLowerCase();

/**
 * 업무명 비교 키: 공백·괄호 차이만 무시한다.
 * 분장표의 '올해 업무'는 실제 업무명·제출된 인계서 업무명 목록에서 고르므로, 포함 관계 같은 느슨한 비교는 하지 않는다 (엉뚱한 사람에게 가는 것 방지).
 */
export function normalizeDutyName(name?: string | null): string {
  return (name || '').replace(/\s+/g, '').replace(/[()（）]/g, '').toLowerCase();
}

export interface HandoverReceiver {
  email: string;
  name: string;
  roleName: string;
}

/** 인계서 업무 목록 → 분장표에서 받을 사람 (같은 사람이 여러 자리를 맡으면 1번만) */
export function resolveReceiversFromRoster(
  duties: (string | null | undefined)[],
  roles: NextYearDutyRole[] | null | undefined
): HandoverReceiver[] {
  const keys = new Set(duties.map(normalizeDutyName).filter(Boolean));
  if (keys.size === 0 || !roles?.length) return [];
  const out = new Map<string, HandoverReceiver>();
  roles.forEach(role => {
    const email = lc(role.assigneeEmail);
    if (!email) return;
    const hit = (role.sourceDuties || []).some(sd => keys.has(normalizeDutyName(sd)));
    if (!hit) return;
    const cur = out.get(email);
    if (cur) {
      if (!cur.roleName.split(', ').includes(role.name)) cur.roleName = `${cur.roleName}, ${role.name}`;
    } else {
      out.set(email, { email, name: role.assigneeName || email, roleName: role.name });
    }
  });
  return Array.from(out.values());
}

/** 인계서의 인수자 이메일 전원 (예전 문서는 targetSuccessorEmail 1명) */
export function getHandoverReceiverEmails(
  d?: Pick<HandoverDocument, 'targetSuccessorEmail' | 'targetSuccessorEmails'> | null
): string[] {
  if (!d) return [];
  const list = (d.targetSuccessorEmails || []).map(lc).filter(Boolean);
  if (list.length > 0) return Array.from(new Set(list));
  const single = lc(d.targetSuccessorEmail);
  return single ? [single] : [];
}

/** 이 인수자가 이미 확인·서명했는지 */
export function hasReceiverChecked(
  d: Pick<HandoverDocument, 'targetSuccessorEmail' | 'targetSuccessorEmails' | 'successorChecks' | 'successorChecked'>,
  email: string
): boolean {
  const me = lc(email);
  if (!me) return false;
  if (d.successorChecks && d.successorChecks[me]) return true;
  // 예전 문서(인수자 1명, 확인 기록 맵 없음)
  if (!d.successorChecks && d.successorChecked && getHandoverReceiverEmails(d).includes(me)) return true;
  return false;
}

/** 인수자 전원이 확인했는지 */
export function areAllReceiversChecked(
  d: Pick<HandoverDocument, 'targetSuccessorEmail' | 'targetSuccessorEmails' | 'successorChecks' | 'successorChecked'>
): boolean {
  const receivers = getHandoverReceiverEmails(d);
  if (receivers.length === 0) return false;
  return receivers.every(e => hasReceiverChecked(d, e));
}

/**
 * 보는 사람(인수자) 기준으로 확인 상태를 맞춘 사본.
 * 인수자가 여럿인 인계서에서도 기존 화면이 successorChecked·successorSignature 로 '내 확인 여부'를 보여 주도록 한다.
 */
export function projectHandoverForReceiver<T extends HandoverDocument>(d: T, email: string): T {
  const receivers = getHandoverReceiverEmails(d);
  if (receivers.length <= 1) return d;
  const me = lc(email);
  const checks = d.successorChecks || {};
  const mine: HandoverSuccessorCheck | undefined = checks[me];
  // targetSuccessorName 은 targetSuccessorEmails 순서대로 ', ' 로 이어 붙인 이름
  const names = (d.targetSuccessorName || '').split(',').map(n => n.trim());
  const pendingOtherReceiverNames = receivers
    .map((e, i) => ({ e, name: names[i] || e }))
    .filter(r => r.e !== me && !checks[r.e])
    .map(r => r.name);
  // 인수자를 '나' 1명으로 좁혀서, isHandoverAwaitingSuccessorSignature 등 기존 판정이 내 확인 여부만 보게 한다
  return {
    ...d,
    targetSuccessorEmail: me,
    targetSuccessorEmails: [me],
    successorChecks: mine ? { [me]: mine } : {},
    successorChecked: Boolean(mine),
    successorCheckedAt: mine?.checkedAt || '',
    successorReviewedAt: mine?.checkedAt || '',
    successorSignature: mine?.signature || '',
    successorComment: mine?.comment || '',
    pendingOtherReceiverNames,
  };
}

/** 인수자 서명 직후 안내 문구 (다른 인수자가 남아 있으면 그 서명을 기다린다고 안내) */
export function describeReceiverCheckDone(d: HandoverDocument): string {
  const others = d.pendingOtherReceiverNames || [];
  return others.length > 0
    ? `인수자 서명이 완료되었습니다. 다른 인수자(${others.join(', ')})가 서명하면 교무부장 확인 대기로 전달됩니다.`
    : '인수자 서명이 완료되어 교무부장 확인 대기로 전달되었습니다.';
}

/** 표시용 인수자 이름 ('홍길동, 김OO') */
export function joinReceiverNames(receivers: { name: string; email: string }[]): string {
  return receivers.map(r => r.name || r.email).join(', ');
}
