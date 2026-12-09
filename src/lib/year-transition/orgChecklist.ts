/**
 * 학년도 전환 점검표 — 조직도·업무분장·시설 (순수 로직)
 */
import type { OrgStructure } from '@/lib/types';
import type { ChecklistItem, FacilityLite, OrgDraftDoc, RosterRoleLite, YearTransitionDraft } from './types';
import { BUILTIN_DUTY_FIELDS } from './types';
import { listDraftAssignments, normalizeRoleName } from './orgDraft';

const MAX = 8;
const lc = (e?: string | null) => (e || '').trim().toLowerCase();
const GROUP_ORG = '조직도·업무';
const GROUP_LINK = '업무분장표·시설';

export type OrgChecklistInput = {
  orgDraft: OrgDraftDoc | null;
  currentOrg: Partial<OrgStructure> | null;
  homeroom: YearTransitionDraft;
  roster: { exists: boolean; roles: RosterRoleLite[] } | null;
  facilities: FacilityLite[] | null;
  facultyEmails: Set<string>;
  nameOf: (email: string) => string;
};

export function buildOrgChecklist(input: OrgChecklistInput): ChecklistItem[] {
  const { orgDraft, currentOrg, homeroom, roster, facilities, facultyEmails, nameOf } = input;
  const items: ChecklistItem[] = [];
  const org = orgDraft?.org || null;

  // ── 조직도 초안 ───────────────────────────
  if (!org) {
    items.push({
      id: 'orgDraft',
      group: GROUP_ORG,
      label: '차년도 조직도 초안',
      level: 'warn',
      detail: '아직 없습니다. 만들지 않으면 전환 시 올해 조직도(담임 제외)를 그대로 씁니다.',
      tab: 'org',
    });
  } else {
    items.push({
      id: 'orgDraft',
      group: GROUP_ORG,
      label: '차년도 조직도 초안',
      level: 'ok',
      detail: `부서 ${(org.departments || []).length}개 · 업무 직책 ${(org.customDutyRoles || []).length + BUILTIN_DUTY_FIELDS.length + 1}개`,
      tab: 'org',
    });

    const leaderMissing = [
      !(org.principal || org.principalName) && '교장',
      !(org.vicePrincipal || org.vicePrincipalName) && '교감',
      !(org.academicHead || org.academicHeadName) && '교무부장',
    ].filter(Boolean) as string[];
    items.push({
      id: 'orgLeaders',
      group: GROUP_ORG,
      label: '학교 리더십',
      level: leaderMissing.length ? 'error' : 'ok',
      detail: leaderMissing.length ? `${leaderMissing.join(', ')} 미지정` : '교장·교감·교무부장 지정',
      tab: 'org',
    });

    const noHeadDepts = (org.departments || []).filter((d) => !lc(d.headEmail));
    if (noHeadDepts.length) {
      items.push({
        id: 'orgDeptHead',
        group: GROUP_ORG,
        label: '부장 미지정 부서',
        level: 'warn',
        detail: `${noHeadDepts.length}개 부서`,
        samples: noHeadDepts.slice(0, MAX).map((d) => d.name),
        tab: 'org',
      });
    }

    const emptyDuties = [
      ...BUILTIN_DUTY_FIELDS.filter((b) => !(((org as any)[b.key] as string[] | undefined) || []).length).map((b) => b.label),
      ...(!lc(org.volunteerManager) ? ['봉사활동'] : []),
      ...(org.customDutyRoles || []).filter((c) => !(c.teacherEmails || []).length).map((c) => c.roleName),
    ];
    if (emptyDuties.length) {
      items.push({
        id: 'orgEmptyDuty',
        group: GROUP_ORG,
        label: '담당자 없는 업무',
        level: 'warn',
        detail: `${emptyDuties.length}개`,
        samples: emptyDuties.slice(0, MAX),
        tab: 'org',
      });
    }
  }

  // ── 배정 교원 점검 (조직도 초안 + 담임 초안) ─────
  const assignments = listDraftAssignments(org, homeroom);
  const leaving = new Set((currentOrg?.returningTeacherEmails || []).map(lc).filter(Boolean));
  const leavingAssigned = assignments.filter((a) => leaving.has(a.email));
  if (leavingAssigned.length) {
    items.push({
      id: 'leavingAssigned',
      group: GROUP_ORG,
      label: '올해 떠나는 교원이 차년도에 배정됨',
      level: 'warn',
      detail: `${new Set(leavingAssigned.map((a) => a.email)).size}명 (설정 > 조직도 > 부서 관리 > 귀임 교원 지정)`,
      samples: leavingAssigned.slice(0, MAX).map((a) => `${nameOf(a.email)} · ${a.place}`),
      tab: 'org',
    });
  }

  if (facultyEmails.size > 0) {
    const unknown = assignments.filter((a) => !facultyEmails.has(a.email));
    if (unknown.length) {
      items.push({
        id: 'unknownAssigned',
        group: GROUP_ORG,
        label: '교직원 명단에 없는 계정이 배정됨',
        level: 'warn',
        detail: `${new Set(unknown.map((a) => a.email)).size}개 계정 (삭제·변경된 계정일 수 있음)`,
        samples: unknown.slice(0, MAX).map((a) => `${a.email} · ${a.place}`),
        tab: 'org',
      });
    }
    const assignedSet = new Set(assignments.map((a) => a.email));
    const idle = Array.from(facultyEmails).filter((em) => !assignedSet.has(em) && !leaving.has(em));
    if ((org || Object.keys(homeroom.homerooms || {}).length) && idle.length) {
      items.push({
        id: 'idleFaculty',
        group: GROUP_ORG,
        label: '차년도 어디에도 배정되지 않은 교직원',
        level: 'warn',
        detail: `${idle.length}명 (행정직원 등은 정상일 수 있음)`,
        samples: idle.slice(0, MAX).map((em) => nameOf(em)),
        tab: 'org',
      });
    }
  }

  // ── 업무분장표 ─────────────────────────────
  if (!roster) {
    items.push({ id: 'roster', group: GROUP_LINK, label: '차년도 업무분장표', level: 'pending', detail: '불러오는 중', tab: 'links' });
  } else if (!roster.exists || roster.roles.length === 0) {
    items.push({
      id: 'roster',
      group: GROUP_LINK,
      label: '차년도 업무분장표',
      level: 'warn',
      detail: '작성된 분장표가 없습니다. (인수인계 > 관리자 보기 > 차년도 업무분장표)',
      tab: 'links',
    });
  } else {
    const noAssignee = roster.roles.filter((r) => !r.assigneeEmail);
    items.push({
      id: 'roster',
      group: GROUP_LINK,
      label: '차년도 업무분장표',
      level: noAssignee.length ? 'warn' : 'ok',
      detail: noAssignee.length ? `${roster.roles.length}개 업무 중 담당자 미지정 ${noAssignee.length}개` : `${roster.roles.length}개 업무 모두 담당자 지정`,
      samples: noAssignee.slice(0, MAX).map((r) => r.name),
      tab: 'links',
    });

    if (org) {
      const mismatch: string[] = [];
      const builtinByKey = new Map<string, string[]>(
        BUILTIN_DUTY_FIELDS.map((b) => [normalizeRoleName(b.label), (((org as any)[b.key] as string[] | undefined) || []).map(lc)]),
      );
      builtinByKey.set(normalizeRoleName('봉사활동'), lc(org.volunteerManager) ? [lc(org.volunteerManager)] : []);
      const customByKey = new Map<string, string[]>(
        (org.customDutyRoles || []).map((c) => [normalizeRoleName(c.roleName), (c.teacherEmails || []).map(lc)]),
      );
      roster.roles.forEach((r) => {
        if (!r.assigneeEmail) return;
        const key = normalizeRoleName(r.name);
        const inOrg = builtinByKey.get(key) || customByKey.get(key);
        if (!inOrg) mismatch.push(`${r.name}: 조직도 초안에 없는 업무`);
        else if (!inOrg.includes(r.assigneeEmail)) mismatch.push(`${r.name}: 분장표 ${nameOf(r.assigneeEmail)}`);
      });
      if (mismatch.length) {
        items.push({
          id: 'rosterMismatch',
          group: GROUP_LINK,
          label: '업무분장표와 조직도 초안이 다른 업무',
          level: 'warn',
          detail: `${mismatch.length}건 — [조직도] 탭의 [업무분장표 반영]으로 맞출 수 있습니다.`,
          samples: mismatch.slice(0, MAX),
          tab: 'org',
        });
      }
    }
  }

  // ── 시설·학급 차년도 매핑 ───────────────────
  if (!facilities) {
    items.push({ id: 'facility', group: GROUP_LINK, label: '시설·학급 차년도 담당', level: 'pending', detail: '불러오는 중', tab: 'links' });
  } else {
    const active = facilities.filter((f) => f.isActive);
    const noNext = active.filter((f) => !f.nextYearTeacherEmail && !f.nextYearTeacherName);
    items.push({
      id: 'facility',
      group: GROUP_LINK,
      label: '시설·학급 차년도 담당',
      level: active.length === 0 ? 'pending' : noNext.length ? 'warn' : 'ok',
      detail:
        active.length === 0
          ? '등록된 시설이 없습니다.'
          : noNext.length
            ? `${active.length}곳 중 차년도 담당 미지정 ${noNext.length}곳 (설정 > 조직도 > 시설 및 학급)`
            : `${active.length}곳 모두 차년도 담당 지정`,
      samples: noNext.slice(0, MAX).map((f) => f.fullName),
      tab: 'links',
    });

    // 차년도 학급(교실) 담당이 담임 초안과 다른 경우
    const diff: string[] = [];
    active
      .filter((f) => f.category === 'classroom' && f.nextYearTeacherEmail)
      .forEach((f) => {
        // 차년도 학년·반이 비어 있으면 올해와 같은 학급으로 본다
        const g = f.nextYearGrade || f.grade;
        const c = f.nextYearClassNum || f.classNum;
        if (!g || !c) return;
        const hr = lc(homeroom.homerooms?.[`${g}-${c}`]);
        if (hr && hr !== f.nextYearTeacherEmail) {
          diff.push(`${g}학년 ${c}반: 시설 ${nameOf(f.nextYearTeacherEmail!)} / 담임 ${nameOf(hr)}`);
        }
      });
    if (diff.length) {
      items.push({
        id: 'facilityHomeroomDiff',
        group: GROUP_LINK,
        label: '시설(교실) 차년도 담당과 담임 초안이 다름',
        level: 'warn',
        detail: `${diff.length}개 학급 — 전환 시 담임 초안 기준으로 맞춥니다.`,
        samples: diff.slice(0, MAX),
        tab: 'links',
      });
    }
  }

  return items;
}
