/**
 * 학년도 전환 실행 계획 (순수 로직 — 무엇을 어떤 값으로 바꿀지만 계산하고 저장은 하지 않는다)
 */
import type { OrgStructure } from '@/lib/types';
import type { FacilityLite, OrgDraftDoc, StudentPlacement, YearTransitionDraft } from './types';
import { cleanForFirestore, seedOrgDraft } from './orgDraft';
import { SCHOOL_GRADES } from './types';
import { classKeysOf } from './checklist';
import { isStayingGrade } from './placement';
import { planFacilityTeachers } from './facilityPlan';
import type { SubjectTeacherGroup } from '@/lib/types';

const lc = (e?: string | null) => (e || '').trim().toLowerCase();

/**
 * 차년도 최종 조직도
 *  - 조직도 초안이 있으면: 올해 조직도 위에 초안 값을 덮어씀 (초안 작성 뒤 올해 조직도에 새로 생긴 항목은 유지)
 *  - 없으면: 올해 조직도 그대로 (부서 후임 설정 필드만 정리)
 *  - 담임·학년부장은 [학급·담임] 초안 (학급 수 범위 안의 학급만)
 *  - 유치원처럼 초안에서 다루지 않는 학년(1~6학년 밖)의 담임·부장은 올해 값을 유지 (떠나는 교원은 제외)
 *  - 교과전담은 [학급·담임] 초안에 저장된 값이 있으면 그 값
 *  - 올해 떠나는 교원 목록(returningTeacherEmails)과 부서 후임 설정은 새 학년도에 맞게 비움
 */
export function buildFinalOrg(
  current: Partial<OrgStructure>,
  orgDraft: OrgDraftDoc | null,
  homeroom: Pick<YearTransitionDraft, 'classCounts' | 'homerooms' | 'gradeHeads' | 'subjectGroups'>,
): Partial<OrgStructure> {
  const base: any = orgDraft ? { ...cleanForFirestore(current), ...cleanForFirestore(orgDraft.org) } : seedOrgDraft(current);
  base.departments = (base.departments || []).map((d: any) => {
    const { successorHeadEmail: _s, memberSuccessors: _m, ...rest } = d;
    return rest;
  });
  const keys = new Set(classKeysOf(homeroom));
  const homerooms: { [k: string]: string } = {};
  Object.entries(homeroom.homerooms || {}).forEach(([k, em]) => {
    if (keys.has(k) && lc(em)) homerooms[k] = lc(em);
  });
  const gradeHeads: { [g: string]: string } = {};
  Object.entries(homeroom.gradeHeads || {}).forEach(([g, em]) => {
    if (Number(homeroom.classCounts?.[g] || 0) > 0 && lc(em)) gradeHeads[g] = lc(em);
  });
  // 초안에 칸이 없는 학년(유치원 등)은 올해 배정을 이어받는다
  const leaving = new Set((current.returningTeacherEmails || []).map(lc).filter(Boolean));
  const isOutsideDraft = (grade: string) => !(SCHOOL_GRADES as readonly string[]).includes(grade.replace(/학년$/, '').trim());
  Object.entries(current.homerooms || {}).forEach(([k, em]) => {
    if (isOutsideDraft(k.split('-')[0]) && lc(em) && !leaving.has(lc(em))) homerooms[k] = lc(em);
  });
  Object.entries(current.gradeHeads || {}).forEach(([g, em]) => {
    if (isOutsideDraft(g) && lc(em) && !leaving.has(lc(em))) gradeHeads[g] = lc(em);
  });
  base.homerooms = homerooms;
  base.gradeHeads = gradeHeads;
  if (Array.isArray(homeroom.subjectGroups)) base.subjectTeacherGroups = homeroom.subjectGroups;
  base.returningTeacherEmails = [];
  return cleanForFirestore(base);
}

export type StudentAdvancement = { studentEmail: string; newGrade: string; newClassNum: string; newStudentNum: string };

/** 학생 진급 목록 (졸업·전출은 학년만 바꾸고 반·번호는 마지막 값 유지 — 기존 진급 처리와 같은 방식) */
export function buildAdvancements(rows: StudentPlacement[]): { list: StudentAdvancement[]; noEmail: StudentPlacement[] } {
  const list: StudentAdvancement[] = [];
  const noEmail: StudentPlacement[] = [];
  rows.forEach((r) => {
    if (!r.studentEmail) {
      noEmail.push(r);
      return;
    }
    const staying = isStayingGrade(r.toGrade);
    list.push({
      studentEmail: r.studentEmail,
      newGrade: r.toGrade,
      newClassNum: staying ? r.toClass : r.fromClass,
      newStudentNum: staying ? r.toNum : r.fromNum,
    });
  });
  return { list, noEmail };
}

/** 시설 1곳에 쓸 변경 내용 */
export type FacilityPatch = {
  id: string;
  label: string;
  patch: {
    name?: string;
    fullName?: string;
    grade?: number;
    classNum?: number;
    location?: string;
    assignedTeacherName?: string;
    assignedTeacherEmail?: string;
    teacherName?: string;
    teacherEmail?: string;
  };
};

/**
 * 시설·학급 전환: 차년도 매핑(이름·학년·반·위치)을 올해 값으로 옮기고, 담당 교사는 planFacilityTeachers 결과로.
 * (교실 = 담임 초안, 특별실 = 교과전담 초안, 직접 지정 우선). 담당이 '올해 유지'·'없음'이면 담당은 바꾸지 않는다.
 * nextYear* 필드는 실행 단계에서 비운다.
 */
export function buildFacilityPatches(
  facilities: FacilityLite[],
  homeroom: Pick<YearTransitionDraft, 'classCounts' | 'homerooms' | 'facilityTeachers'>,
  nameOf: (email: string) => string,
  subjects: { currentGroups: SubjectTeacherGroup[]; nextGroups: SubjectTeacherGroup[]; leaving: Set<string> } = {
    currentGroups: [],
    nextGroups: [],
    leaving: new Set(),
  },
): FacilityPatch[] {
  const plan = planFacilityTeachers({ facilities, homeroom, ...subjects });
  const out: FacilityPatch[] = [];
  facilities.forEach((f) => {
    const patch: FacilityPatch['patch'] = {};
    // 시설 설정 화면은 차년도 이름 칸에 현재 이름을 기본값으로 넣으므로, 실제로 바꾼 경우에만 이름을 바꾼다
    const nextName = (f.nextYearName || '').trim();
    if (nextName && nextName !== f.name && nextName !== f.fullName) {
      patch.fullName = nextName;
      // 학급 이름은 시설 목록의 짧은 이름 형식('1반')을 지킨다
      const isClassName = f.category === 'classroom' && nextName === `${f.nextYearGrade}학년 ${f.nextYearClassNum}반`;
      patch.name = isClassName ? `${f.nextYearClassNum}반` : nextName;
    }
    if (f.nextYearGrade) patch.grade = f.nextYearGrade;
    if (f.nextYearClassNum) patch.classNum = f.nextYearClassNum;
    if (f.nextYearLocation) patch.location = f.nextYearLocation;

    const p = plan.get(f.id);
    if (p && (p.source === 'manual' || p.source === 'homeroom' || p.source === 'settings' || p.source === 'subject')) {
      const teacherEmail = p.email || '';
      const teacherName = p.name || (teacherEmail ? nameOf(teacherEmail) : '');
      patch.assignedTeacherEmail = teacherEmail;
      patch.assignedTeacherName = teacherName;
      patch.teacherEmail = teacherEmail;
      patch.teacherName = teacherName;
    }
    const hasNextFields = !!(f.nextYearName || f.nextYearGrade || f.nextYearClassNum || f.nextYearTeacherEmail || f.nextYearTeacherName || f.nextYearLocation);
    if (Object.keys(patch).length || hasNextFields) out.push({ id: f.id, label: f.fullName, patch });
  });
  return out;
}
