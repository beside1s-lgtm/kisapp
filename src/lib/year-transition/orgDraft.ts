/**
 * 차년도 조직도 초안 순수 로직 (UI·Firestore 의존 없음)
 */
import type { CustomDutyRole, OrgStructure } from '@/lib/types';
import { BUILTIN_DUTY_FIELDS, type BuiltinDutyKey, type RosterRoleLite, type YearTransitionDraft } from './types';

type Org = Partial<OrgStructure>;

const lc = (e?: string | null) => (e || '').trim().toLowerCase();
const uniq = (list: (string | null | undefined)[]) => Array.from(new Set(list.map(lc).filter(Boolean)));

/** 담임·학년부장은 [학급·담임] 초안에서 관리 → 조직도 초안에서는 제외 */
const EXCLUDED_KEYS: (keyof OrgStructure)[] = ['homerooms', 'gradeHeads', 'returningTeacherEmails'];

/** undefined·NaN 제거 (Firestore 저장 안전) */
export function cleanForFirestore<T>(v: T): T {
  return JSON.parse(JSON.stringify(v, (_k, val) => (typeof val === 'number' && isNaN(val) ? null : val)));
}

/**
 * 올해 조직도를 복사해 차년도 초안 시작값 만들기.
 * 차년도 업무 담당은 초안의 업무 배정·[업무분장표 반영]으로 새로 지정한다.
 * 예전 '부서 후임 설정' 필드(successorHeadEmail·memberSuccessors)가 남아 있으면 초안에서 지운다.
 */
export function seedOrgDraft(org: Org | null | undefined): Org {
  const copy: any = cleanForFirestore({ ...(org || {}) });
  EXCLUDED_KEYS.forEach((k) => delete copy[k]);
  copy.departments = (copy.departments || []).map((d: any) => {
    const headEmail = d.headEmail || null;
    const headName = d.headName || null;
    const memberEmails: string[] = Array.isArray(d.memberEmails) ? d.memberEmails : [];
    const { successorHeadEmail: _s, memberSuccessors: _m, ...rest } = d;
    return { ...rest, headEmail, headName, memberEmails: uniq(memberEmails) };
  });
  return copy;
}

/** 업무명 비교용 정규화 (공백·'담당/업무/총괄/관리' 제거) */
export function normalizeRoleName(name?: string | null): string {
  return String(name || '')
    .replace(/\s+/g, '')
    .replace(/(담당자|담당|업무|총괄|관리|운영)/g, '')
    .toLowerCase();
}

export type RosterApplyResult = {
  org: Org;
  builtinMatched: string[];
  customMatched: string[];
  created: string[];
  skipped: string[];
};

/**
 * 차년도 업무분장표 담당자를 조직도 초안의 업무 담당에 반영.
 *  - 기본 업무(방과후학교 등)·기존 업무 직책과 이름이 같으면 → 담당자를 분장표 담당자로 교체
 *  - 이름이 같은 업무가 없으면 → 새 업무 직책으로 추가 (부서는 분장표의 부서)
 *  - 담당자가 비어 있는 분장표 행은 건너뜀
 */
export function applyRosterToOrg(org: Org, roles: RosterRoleLite[]): RosterApplyResult {
  const next: any = cleanForFirestore({ ...org });
  const builtinMatched: string[] = [];
  const customMatched: string[] = [];
  const created: string[] = [];
  const skipped: string[] = [];

  // 같은 업무명끼리 담당자 묶기
  const groups = new Map<string, { name: string; dept?: string; emails: string[] }>();
  roles.forEach((r) => {
    const key = normalizeRoleName(r.name);
    if (!key) return;
    if (!lc(r.assigneeEmail)) {
      skipped.push(r.name);
      return;
    }
    const g = groups.get(key) || { name: r.name.trim(), dept: r.dept, emails: [] };
    g.emails.push(lc(r.assigneeEmail));
    if (!g.dept && r.dept) g.dept = r.dept;
    groups.set(key, g);
  });

  const customs: CustomDutyRole[] = Array.isArray(next.customDutyRoles) ? next.customDutyRoles : [];
  groups.forEach((g, key) => {
    const builtin = BUILTIN_DUTY_FIELDS.find((b) => normalizeRoleName(b.label) === key);
    if (builtin) {
      next[builtin.key] = uniq(g.emails);
      builtinMatched.push(g.name);
      return;
    }
    if (key === normalizeRoleName('봉사활동')) {
      next.volunteerManager = g.emails[0];
      builtinMatched.push(g.name);
      return;
    }
    const idx = customs.findIndex((c) => normalizeRoleName(c.roleName) === key);
    if (idx >= 0) {
      customs[idx] = { ...customs[idx], teacherEmails: uniq(g.emails) };
      customMatched.push(g.name);
    } else {
      customs.push({
        id: `duty_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        roleName: g.name,
        ...(g.dept ? { deptName: g.dept } : {}),
        teacherEmails: uniq(g.emails),
      });
      created.push(g.name);
    }
  });
  next.customDutyRoles = customs;
  return { org: next, builtinMatched, customMatched, created, skipped };
}

export type AssignmentPlace = { email: string; place: string };

/** 초안 조직도 + 담임 초안에서 교원이 배정된 자리 목록 */
export function listDraftAssignments(
  org: Org | null,
  homeroom: Pick<YearTransitionDraft, 'classCounts' | 'homerooms' | 'gradeHeads' | 'subjectGroups'> | null,
): AssignmentPlace[] {
  // 교과전담은 [학급·담임] 초안에 있으면 그 값을 쓴다
  const subjectGroups = Array.isArray(homeroom?.subjectGroups) ? homeroom!.subjectGroups! : org?.subjectTeacherGroups || [];
  const out: AssignmentPlace[] = [];
  const add = (email: string | null | undefined, place: string) => {
    if (lc(email)) out.push({ email: lc(email), place });
  };
  if (org) {
    add(org.principal, '교장');
    add(org.vicePrincipal, '교감');
    add(org.administrativeHead, '행정실장');
    add(org.academicHead, '교무부장');
    (org.departments || []).forEach((d) => {
      add(d.headEmail, `${d.name} 부장`);
      (d.memberEmails || []).forEach((m) => add(m, `${d.name} 부원`));
    });
    BUILTIN_DUTY_FIELDS.forEach((b) => ((org as any)[b.key] as string[] | undefined || []).forEach((m) => add(m, b.label)));
    add(org.volunteerManager, '봉사활동');
    (org.customDutyRoles || []).forEach((c) => (c.teacherEmails || []).forEach((m) => add(m, c.roleName)));
    Object.entries(org.gradeSubjects || {}).forEach(([g, list]) => (list || []).forEach((m) => add(m, `${g}학년 교과`)));
  }
  subjectGroups.forEach((g) => (g.teacherEmails || []).forEach((m) => add(m, g.categoryName)));
  if (homeroom) {
    Object.entries(homeroom.homerooms || {}).forEach(([k, em]) => {
      const [g, c] = k.split('-');
      if (Number(c) <= Number(homeroom.classCounts?.[g] || 0)) add(em, `${g}학년 ${c}반 담임`);
    });
    Object.entries(homeroom.gradeHeads || {}).forEach(([g, em]) => add(em, `${g}학년 부장`));
  }
  return out;
}

export function builtinDutyList(org: Org, key: BuiltinDutyKey): string[] {
  return uniq(((org as any)[key] as string[] | undefined) || []);
}
