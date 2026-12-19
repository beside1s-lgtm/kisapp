/**
 * 연수/자기계발 활동비 배정 서비스
 * - 학교 조직도(settings/orgStructure) [업무 담당 설정]의 연수 업무(직책명에 '연수' 포함, 예: 연수/수업나눔) 담당자 또는 관리자만 모임별 활동비를 배정한다.
 * - 배정 정보는 staff_development/{id}.budget 한 필드에만 저장한다 (규칙에서 담당자 쓰기를 이 필드로 제한).
 * - 배정·변경 시 모임 운영자에게 KIS 메신저 팝업을 보낸다.
 */
import { deleteField, doc, updateDoc } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { sendMessengerPopup } from '@/lib/services/messengerService';
import type { OrgStructure } from '@/lib/types';
import type { StaffDevBudget, StaffDevCurrency, StaffDevGroup } from '@/lib/types/staffDevelopment';

/** 조직도 업무 중 연수 업무로 보는 직책명 (예: '연수/수업나눔') */
export const STAFF_DEV_DUTY_KEYWORD = '연수';

/** 조직도 [업무 담당 설정]의 연수 업무(직책명에 '연수' 포함)에 배정된 교원 */
export function getStaffDevDuties(org: Partial<OrgStructure> | null | undefined) {
  return (org?.customDutyRoles || []).filter((r) => (r.roleName || '').includes(STAFF_DEV_DUTY_KEYWORD));
}

/** 조직도의 연수 업무 담당자 이메일 (소문자) */
export function getStaffDevManagerEmails(org: Partial<OrgStructure> | null | undefined): string[] {
  const emails = getStaffDevDuties(org).flatMap((r) => r.teacherEmails || []);
  return Array.from(new Set(emails.map((e) => String(e || '').trim().toLowerCase()).filter(Boolean)));
}

export function formatMoney(amount: number, currency: StaffDevCurrency): string {
  const v = Math.round(Number(amount) || 0).toLocaleString('en-US');
  return currency === 'KRW' ? `${v}원` : `${v}동`;
}

/** 1인당 금액 × 인원 / 총액 계산 */
export function computeBudgetTotal(b: Pick<StaffDevBudget, 'mode' | 'perMemberAmount' | 'headcount' | 'totalAmount'>): number {
  if (b.mode === 'per_member') return Math.max(0, Math.round((Number(b.perMemberAmount) || 0) * (Number(b.headcount) || 0)));
  return Math.max(0, Math.round(Number(b.totalAmount) || 0));
}

export async function saveStaffDevBudget(
  group: StaffDevGroup,
  budget: Omit<StaffDevBudget, 'allocatedBy' | 'allocatedByName' | 'allocatedAt'>,
  by: { email: string; name: string },
  kindLabel: string
): Promise<void> {
  const full: StaffDevBudget = {
    mode: budget.mode,
    currency: budget.currency,
    totalAmount: computeBudgetTotal(budget),
    allocatedBy: by.email.toLowerCase(),
    allocatedByName: by.name,
    allocatedAt: Date.now(),
    ...(budget.mode === 'per_member'
      ? {
          perMemberAmount: Math.max(0, Math.round(Number(budget.perMemberAmount) || 0)),
          headcountBasis: budget.headcountBasis || 'members',
          headcount: Math.max(0, Math.floor(Number(budget.headcount) || 0)),
        }
      : {}),
    ...(budget.note?.trim() ? { note: budget.note.trim() } : {}),
  };
  await updateDoc(doc(getDb(), 'staff_development', group.id), { budget: full, updatedAt: Date.now() });

  if (group.leaderEmail && group.leaderEmail !== full.allocatedBy) {
    const detail =
      full.mode === 'per_member'
        ? `1인당 ${formatMoney(full.perMemberAmount || 0, full.currency)} × ${full.headcount}명`
        : '총 운영비';
    sendMessengerPopup([group.leaderEmail], {
      title: `[${kindLabel}] ${group.title} 활동비 배정`,
      body: `'${group.title}' 활동비가 ${formatMoney(full.totalAmount, full.currency)}(${detail})으로 배정되었습니다.${full.note ? `\n비고: ${full.note}` : ''}`,
      link: `/teacher/development?id=${group.id}`,
      fromEmail: by.email,
      fromName: by.name,
      source: 'staff_development_budget',
    }).catch((e) => console.warn('[staffDevBudget] messenger popup failed', e));
  }
}

export async function clearStaffDevBudget(groupId: string): Promise<void> {
  await updateDoc(doc(getDb(), 'staff_development', groupId), { budget: deleteField(), updatedAt: Date.now() });
}
