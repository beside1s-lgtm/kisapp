import type { OrgStructure } from '@/lib/types';

/**
 * 졸업사정위원회 권한 (규정 제3조 — 위원장 교감, 부위원장 교무기획부장, 간사 6학년 부장, 위원 6학년 교사)
 * 내부 협의 결과는 비공개(제2조 7항)이므로 졸업 업무 담당자라도 위원이 아니면 볼 수 없다.
 * - manage: 규정·마감·전 학급 입력 (위원장·부위원장·간사·관리자)
 * - 담임 위원: 자기 반 입력, 학년 순위 열람
 * - 학교장: 보고 대상 — 열람만
 */
export interface AssessmentAccess {
  canView: boolean;
  canManage: boolean;
  /** 입력할 수 있는 반 번호 ('all'이면 전체) */
  editableClasses: 'all' | string[];
  roleTitle: string;
}

export interface CommitteeMember {
  role: '위원장' | '부위원장' | '간사' | '위원';
  email: string;
  classNum?: string;
}

const lc = (v: unknown) => String(v || '').trim().toLowerCase();

/** 조직도에서 6학년 담임 반 목록 ('6-1' → '1') */
export function grade6Homerooms(org: Partial<OrgStructure> | null | undefined): { classNum: string; email: string }[] {
  return Object.entries(org?.homerooms || {})
    .filter(([k, v]) => k.startsWith('6-') && v)
    .map(([k, v]) => ({ classNum: k.slice(2), email: lc(v) }))
    .sort((a, b) => (parseInt(a.classNum, 10) || 0) - (parseInt(b.classNum, 10) || 0));
}

export function getCommitteeMembers(org: Partial<OrgStructure> | null | undefined): CommitteeMember[] {
  const list: CommitteeMember[] = [];
  if (org?.vicePrincipal) list.push({ role: '위원장', email: lc(org.vicePrincipal) });
  if (org?.academicHead) list.push({ role: '부위원장', email: lc(org.academicHead) });
  if (org?.gradeHeads?.['6']) list.push({ role: '간사', email: lc(org.gradeHeads['6']) });
  grade6Homerooms(org).forEach((h) => list.push({ role: '위원', email: h.email, classNum: h.classNum }));
  return list;
}

export function getAssessmentAccess(
  email: string | null | undefined,
  org: Partial<OrgStructure> | null | undefined,
  isAdmin = false
): AssessmentAccess {
  const me = lc(email);
  const none: AssessmentAccess = { canView: false, canManage: false, editableClasses: [], roleTitle: '' };
  if (!me) return none;

  const members = getCommitteeMembers(org);
  const head = members.find((m) => m.email === me && m.role !== '위원');
  if (head) return { canView: true, canManage: true, editableClasses: 'all', roleTitle: head.role };

  const myClasses = members.filter((m) => m.role === '위원' && m.email === me).map((m) => m.classNum || '');
  if (myClasses.length) return { canView: true, canManage: false, editableClasses: myClasses, roleTitle: '위원' };

  if (isAdmin) return { canView: true, canManage: true, editableClasses: 'all', roleTitle: '관리자' };
  if (org?.principal && lc(org.principal) === me) return { canView: true, canManage: false, editableClasses: [], roleTitle: '학교장' };
  return none;
}

export const canEditClass = (access: AssessmentAccess, classNum: string) =>
  access.editableClasses === 'all' || access.editableClasses.includes(String(classNum));
