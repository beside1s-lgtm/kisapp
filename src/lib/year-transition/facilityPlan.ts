/**
 * 시설·학급 차년도 담당 계산 (순수 로직)
 *
 * 우선순위
 *  1. [학급·담임] 탭에서 시설별로 직접 지정한 값 (facilityTeachers)
 *  2. 교실: 차년도 담임 초안 (학년·반 기준)
 *  3. 설정 > 조직도 > 시설 및 학급에 적어 둔 차년도 담당 (nextYearTeacherEmail)
 *  4. 특별실: 올해 담당 교사의 교과전담 과목 → 차년도 같은 과목 전담 교사
 *     (계속 맡는 교사는 그 교실을 유지, 빈 교실은 새로 온 전담 교사가 순서대로 맡음)
 *  5. 그 밖: 올해 담당 유지 (올해 떠나는 교원이면 미지정)
 */
import type { OrgStructure, SubjectTeacherGroup } from '@/lib/types';
import type { FacilityLite, OrgDraftDoc, YearTransitionDraft } from './types';
import { classKeysOf } from './checklist';

const lc = (e?: string | null) => (e || '').trim().toLowerCase();
const norm = (s?: string | null) => (s || '').replace(/\s+/g, '').toLowerCase();

export type FacilityTeacherSource = 'manual' | 'homeroom' | 'settings' | 'subject' | 'keep' | 'none';

export type NextFacilityTeacher = {
  /** 차년도 담당 이메일 ('' = 담당 없음) */
  email: string;
  /** 이메일 없이 이름만 적힌 경우 (설정 화면 수기 입력) */
  name?: string;
  source: FacilityTeacherSource;
  /** 화면 안내 (예: '영어전담', '차년도 학급 없음') */
  note?: string;
};

export const FACILITY_SOURCE_LABEL: Record<FacilityTeacherSource, string> = {
  manual: '직접 지정',
  homeroom: '담임',
  settings: '시설 설정',
  subject: '교과전담',
  keep: '올해 유지',
  none: '',
};

/** 차년도 교과전담: [학급·담임] 초안 → 조직도 초안 → 올해 조직도 순 */
export function effectiveSubjectGroups(
  homeroom: Pick<YearTransitionDraft, 'subjectGroups'> | null | undefined,
  orgDraft: OrgDraftDoc | null | undefined,
  currentOrg: Partial<OrgStructure> | null | undefined,
): SubjectTeacherGroup[] {
  if (Array.isArray(homeroom?.subjectGroups)) return homeroom!.subjectGroups!;
  if (Array.isArray(orgDraft?.org?.subjectTeacherGroups)) return orgDraft!.org.subjectTeacherGroups!;
  return currentOrg?.subjectTeacherGroups || [];
}

/** 같은 과목인지: id 가 같거나 과목명이 같으면 */
function findNextGroup(cur: SubjectTeacherGroup, next: SubjectTeacherGroup[]): SubjectTeacherGroup | undefined {
  return next.find((g) => g.id === cur.id) || next.find((g) => norm(g.categoryName) === norm(cur.categoryName));
}

export type FacilityPlanInput = {
  facilities: FacilityLite[];
  homeroom: Pick<YearTransitionDraft, 'classCounts' | 'homerooms' | 'facilityTeachers'>;
  /** 올해 교과전담 (특별실의 올해 담당이 어느 과목 전담인지 알아내는 데 씀) */
  currentGroups: SubjectTeacherGroup[];
  /** 차년도 교과전담 */
  nextGroups: SubjectTeacherGroup[];
  /** 올해 떠나는 교원 */
  leaving: Set<string>;
};

/** 활성 시설마다 차년도 담당 계산 */
export function planFacilityTeachers(input: FacilityPlanInput): Map<string, NextFacilityTeacher> {
  const { facilities, homeroom, currentGroups, nextGroups, leaving } = input;
  const keys = new Set(classKeysOf(homeroom));
  const manual = homeroom.facilityTeachers || {};
  const out = new Map<string, NextFacilityTeacher>();

  // 교과전담 배정을 기다리는 특별실 (과목 그룹별, 시설 순서대로)
  const pendingBySubject = new Map<SubjectTeacherGroup, FacilityLite[]>();

  facilities
    .filter((f) => f.isActive)
    .forEach((f) => {
      if (Object.prototype.hasOwnProperty.call(manual, f.id)) {
        const em = lc(manual[f.id]);
        // 빈 값으로 직접 지정 = 차년도 담당 없음 (전환 시 담당을 비움)
        out.set(f.id, { email: em, source: 'manual', note: em ? undefined : '담당 없음' });
        return;
      }
      if (f.category === 'classroom') {
        const g = f.nextYearGrade || f.grade;
        const c = f.nextYearClassNum || f.classNum;
        const key = g && c ? `${g}-${c}` : '';
        if (key && keys.has(key)) {
          const hr = lc(homeroom.homerooms?.[key]);
          out.set(f.id, hr ? { email: hr, source: 'homeroom' } : { email: '', source: 'none', note: '담임 미배정' });
          return;
        }
        if (f.nextYearTeacherEmail || f.nextYearTeacherName) {
          out.set(f.id, { email: f.nextYearTeacherEmail || '', name: f.nextYearTeacherName, source: 'settings' });
          return;
        }
        out.set(f.id, { email: '', source: 'none', note: key ? '차년도 학급 없음' : '학년·반 정보 없음' });
        return;
      }
      if (f.nextYearTeacherEmail || f.nextYearTeacherName) {
        out.set(f.id, { email: f.nextYearTeacherEmail || '', name: f.nextYearTeacherName, source: 'settings' });
        return;
      }
      const curTeacher = lc(f.teacherEmail);
      const curGroup = curTeacher ? currentGroups.find((g) => (g.teacherEmails || []).map(lc).includes(curTeacher)) : undefined;
      const nextGroup = curGroup ? findNextGroup(curGroup, nextGroups) : undefined;
      if (nextGroup) {
        pendingBySubject.set(nextGroup, [...(pendingBySubject.get(nextGroup) || []), f]);
        return;
      }
      if (!curTeacher && !f.teacherName) {
        out.set(f.id, { email: '', source: 'none' });
        return;
      }
      if (curTeacher && leaving.has(curTeacher)) {
        out.set(f.id, { email: '', source: 'none', note: '올해 담당 교원 떠남' });
        return;
      }
      out.set(f.id, { email: curTeacher, name: f.teacherName, source: 'keep' });
    });

  // 과목별: 계속 맡는 전담 교사는 자기 교실 유지 → 빈 교실은 나머지 전담 교사가 순서대로
  pendingBySubject.forEach((rooms, group) => {
    const teachers = (group.teacherEmails || []).map(lc).filter(Boolean);
    // 직접 지정으로 이미 다른 교실을 맡은 교사는 빼고
    const taken = new Set(Array.from(out.values()).filter((v) => v.source === 'manual' && v.email).map((v) => v.email));
    const staying = new Set<string>();
    rooms.forEach((f) => {
      const cur = lc(f.teacherEmail);
      if (teachers.includes(cur) && !taken.has(cur) && !staying.has(cur)) {
        staying.add(cur);
        out.set(f.id, { email: cur, source: 'subject', note: group.categoryName });
      }
    });
    const free = teachers.filter((t) => !staying.has(t) && !taken.has(t));
    rooms.forEach((f) => {
      if (out.has(f.id)) return;
      const t = free.shift();
      out.set(
        f.id,
        t ? { email: t, source: 'subject', note: group.categoryName } : { email: '', source: 'none', note: `${group.categoryName} 교사 부족` },
      );
    });
  });

  return out;
}
