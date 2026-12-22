/**
 * 졸업사정 자동 연동 순수 로직 (2단계)
 * - 팝스: 6학년 측정 기록 중 규정 4종목 등급 → '2등급 이상 종목 수'
 * - 봉사: 승인 + 확인서 제출된 봉사 문서 시간 합계 — 배점표의 시작 학년(기본 3학년)부터 산정 마감일까지
 * - 베트남어 레벨: 수준별 수업 그룹 → 위원회가 정한 레벨 대응표
 *
 * 봉사 문서는 이름이 아니라 통합 학생 ID로만 연결한다 (동명이인·진급·반 변경에 영향받지 않음).
 */

import type { VolunteerPart } from '@/lib/volunteer/records';

export interface PapsEventGrade {
  event: string;
  grade: number | null; // 기록 없으면 null
}

export interface PapsSuggestion {
  highCount: number | null; // 측정 기록이 하나도 없으면 null
  measured: number;
  events: PapsEventGrade[];
}

/** 2등급 이상(=등급 숫자 1·2) 종목 수 */
export function papsSuggestionFromGrades(events: PapsEventGrade[]): PapsSuggestion {
  const measured = events.filter((e) => e.grade !== null).length;
  const highCount = measured === 0 ? null : events.filter((e) => e.grade !== null && e.grade <= 2).length;
  return { highCount, measured, events };
}

export interface StudentIdentity {
  id: string;
  names: string[]; // 이름·한글 이름
  /** 학년도 → 그해 학년·반 */
  byYear: Record<number, { grade: string; classNum: string }>;
}

export interface VolunteerSuggestion {
  hours: number;
  matched: VolunteerPart[];
  /** 활동 당시 학년을 알 수 없어 합산하지 않은 문서 수 */
  unverified: number;
}

const num = (v: unknown) => String(parseInt(String(v ?? '').replace(/[^0-9]/g, ''), 10) || '');

/** 3월 시작 학년도 (체육 기록과 같은 기준) */
export function academicYearOfDate(date: string): number | null {
  const [y, m] = String(date || '').split('-').map(Number);
  if (!y || !m) return null;
  return m >= 3 ? y : y - 1;
}

/** 한 학생의 봉사 기록 합계 — 통합 학생 ID로만 연결하고, 시작 학년(1=재학기간 전체)부터 산정 마감일까지 센다 */
export function volunteerSuggestionFor(
  student: StudentIdentity,
  parts: VolunteerPart[],
  opts: { deadline: string; minGrade: number }
): VolunteerSuggestion {
  const matched: VolunteerPart[] = [];
  let unverified = 0;
  parts.forEach((e) => {
    if (e.studentId !== student.id || !e.endDate || e.endDate > opts.deadline) return;
    const ay = academicYearOfDate(e.endDate);
    const grade = parseInt(num(e.grade) || num(ay !== null ? student.byYear[ay]?.grade : ''), 10);
    if (!grade) unverified += 1;
    else if (grade >= opts.minGrade) matched.push(e);
  });
  const hours = Math.round(matched.reduce((s, e) => s + e.hours, 0) * 100) / 100;
  return { hours, matched, unverified };
}

/** 학생 계정 → 학년도별 학년·반 (현재 학년도는 현재 학적) */
export function buildIdentity(
  s: { studentId?: string; id?: string; name: string; nameKo?: string | null; grade: string; classNum: string; academicHistory?: { academicYear: number; grade: string; classNum: string }[] },
  currentYear: number
): StudentIdentity {
  const byYear: StudentIdentity['byYear'] = {};
  (s.academicHistory || []).forEach((h) => {
    const y = Number(h.academicYear);
    if (y && h.grade && h.classNum) byYear[y] = { grade: String(h.grade), classNum: String(h.classNum) };
  });
  byYear[currentYear] = { grade: String(s.grade), classNum: String(s.classNum) };
  return { id: s.studentId || s.id || '', names: [s.name, s.nameKo || ''], byYear };
}

/** 수준별 그룹 → 베트남어 레벨 (여러 그룹에 있으면 첫 그룹) */
export function vietLevelFor(
  studentId: string,
  groups: { id: string; studentIds: string[] }[],
  groupLevels: Record<string, string>
): string | null {
  const g = groups.find((x) => x.studentIds.includes(studentId) && groupLevels[x.id]);
  return g ? groupLevels[g.id] : null;
}
