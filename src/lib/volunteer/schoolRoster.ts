import type { AcademicCalendarConfig } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import type { VolunteerPart } from './records';

/**
 * 교내 고정 봉사 (버스 차장·또래 상담·방송부·예술제 …) — 학기별 명단과 인정 시간 (순수 로직)
 * 신청서·확인서 없이 학기마다 명단을 올리면 그 학기 시간이 학생에게 쌓인다.
 */
export type SchoolSemester = 1 | 2;

export interface SchoolProgram {
  id: string;
  name: string;
  hidden?: boolean;
}

export const BUS_PROGRAM_ID = 'bus';
/** 차장 봉사 인정 기준 (학기당) */
export const BUS_HOURS = 8;
/** 차장을 이보다 짧게 하고 해제되면 자동 시간을 주지 않는다 (잘못 등록·학기 초 교체) */
export const MIN_SERVICE_DAYS = 30;

export const DEFAULT_PROGRAMS: SchoolProgram[] = [
  { id: BUS_PROGRAM_ID, name: '스쿨버스 차장' },
  { id: 'peer', name: '또래 상담' },
  { id: 'broadcast', name: '방송부' },
  { id: 'arts', name: '예술제' },
];

export interface RosterEntry {
  studentId: string;
  name: string;
  /** 그 학년도의 학년·반 */
  grade: string;
  classNum: string;
  studentNum?: string | null;
  /** 담당자가 따로 정한 시간 (비우면 활동의 1인당 시간) */
  hours?: number | null;
  /** 버스 차장 자동 등록분 */
  busId?: string | null;
  busStudentId?: string | null;
  busName?: string | null;
  from?: string | null;
  releasedAt?: string | null;
}

/** school_volunteer/{학년도}_{학기}_{활동} */
export interface SchoolRoster {
  id: string;
  academicYear: number;
  semester: SchoolSemester;
  programId: string;
  programName: string;
  hours: number | null;
  startDate: string;
  endDate: string;
  students: Record<string, RosterEntry>;
  updatedAt?: string;
  updatedBy?: string;
}

export const rosterId = (year: number, semester: SchoolSemester, programId: string) => `${year}_${semester}_${programId}`;

const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const shiftDays = (ymd: string, n: number) => new Date(Date.parse(ymd) + n * 86_400_000).toISOString().slice(0, 10);

/** 차장을 짧게 하고 해제되어 자동 시간을 주지 않는 경우 */
export function isShortService(r: Pick<SchoolRoster, 'startDate'>, e: RosterEntry): boolean {
  if (!e.releasedAt) return false;
  const from = e.from && e.from > r.startDate ? e.from : r.startDate;
  return days(from, e.releasedAt) < MIN_SERVICE_DAYS;
}

export function entryHours(r: Pick<SchoolRoster, 'startDate' | 'hours'>, e: RosterEntry): number {
  if (typeof e.hours === 'number') return e.hours;
  return isShortService(r, e) ? 0 : r.hours || 0;
}

/** 명단 → 학생별 봉사 기록 (0시간은 제외) */
export function rosterParts(r: SchoolRoster): VolunteerPart[] {
  return Object.values(r.students || {})
    .map((e) => ({
      docId: r.id,
      kind: 'school' as const,
      studentId: e.studentId,
      name: e.name,
      grade: e.grade,
      classNum: e.classNum,
      startDate: r.startDate,
      endDate: r.endDate,
      hours: entryHours(r, e),
      title: `${r.programName}${e.busName ? ` (${e.busName})` : ''}`,
    }))
    .filter((p) => p.studentId && p.hours > 0);
}

type Calendar = Pick<AcademicCalendarConfig, 'year' | 'semesters'> | null | undefined;

/** 학기 시작·종료일 (지난 학년도는 현재 학사 일정의 월·일을 그대로 옮긴 기본값) */
export function termRange(cal: Calendar, year: number, semester: SchoolSemester): { startDate: string; endDate: string } {
  const sem = semester === 1 ? cal?.semesters?.sem1 : cal?.semesters?.sem2;
  const base = Number(cal?.year) || year;
  const move = (d: string | undefined, fallback: string) => (d ? `${Number(d.slice(0, 4)) - base + year}${d.slice(4)}` : fallback);
  return semester === 1
    ? { startDate: move(sem?.startDate, `${year}-03-02`), endDate: move(sem?.endDate, `${year}-07-15`) }
    : { startDate: move(sem?.startDate, `${year}-08-18`), endDate: move(sem?.endDate, `${year + 1}-01-07`) };
}

/** 오늘 차장으로 등록하면 시간을 줄 학기. 여름방학은 2학기 준비로 보고, 2학기가 끝난 뒤(겨울방학)에는 없음 */
export function conductorTerm(cal: Calendar, today: string): { year: number; semester: SchoolSemester; startDate: string; endDate: string; since: string } | null {
  const year = Number(cal?.year);
  if (!year) return null;
  const s1 = termRange(cal, year, 1);
  const s2 = termRange(cal, year, 2);
  if (today > s2.endDate) return null;
  const semester: SchoolSemester = today <= s1.endDate ? 1 : 2;
  // 지난 학년도에 등록해 두고 해제하지 않은 차장은 새 학년도로 넘기지 않는다
  return { year, semester, ...(semester === 1 ? s1 : s2), since: shiftDays(s1.startDate, -45) };
}

export interface RosterCandidate {
  id: string;
  name: string;
  /** 지금 학년·반 (찾을 때 쓰는 값) */
  grade: string;
  classNum: string;
  studentNum: string;
  /** 그 학년도의 학년·반 (이력이 없으면 학년만 거꾸로 계산) */
  gradeThen: string;
  classThen: string;
}

const digits = (v: unknown) => String(parseInt(String(v ?? '').replace(/[^0-9]/g, ''), 10) || '');
const squash = (v: string) => v.replace(/\s+/g, '').toLowerCase();

export function rosterCandidates(students: MasterStudent[], year: number, currentYear: number): RosterCandidate[] {
  const out: RosterCandidate[] = [];
  students.forEach((s) => {
    const id = s.studentId || s.id || '';
    if (!id || !s.name || ['deleted', 'withdrawn', 'graduated', 'transferred'].includes(String(s.status || '').toLowerCase())) return;
    const grade = digits(s.grade);
    const classNum = digits(s.classNum);
    if (!grade) return;
    const past = year === currentYear ? null : (s.academicHistory || []).find((h) => Number(h.academicYear) === year);
    const gradeThen = year === currentYear ? grade : digits(past?.grade) || String(Number(grade) - (currentYear - year));
    if (Number(gradeThen) < 1) return;
    out.push({ id, name: s.name, grade, classNum, studentNum: digits(s.studentNum), gradeThen, classThen: year === currentYear ? classNum : digits(past?.classNum) });
  });
  return out.sort((a, b) => +a.grade - +b.grade || +a.classNum - +b.classNum || (+a.studentNum || 999) - (+b.studentNum || 999) || a.name.localeCompare(b.name, 'ko'));
}

export const candidateToEntry = (c: RosterCandidate): RosterEntry => ({
  studentId: c.id,
  name: c.name,
  grade: c.gradeThen,
  classNum: c.classThen,
  studentNum: c.studentNum || null,
});

/** 학년·반·이름(동명이인이면 번호까지)으로 학생 한 명 찾기 */
export function findCandidate(candidates: RosterCandidate[], grade: string, classNum: string, num: string | undefined, name: string): { student: RosterCandidate } | { reason: string } {
  let hits = candidates.filter((x) => squash(x.name) === squash(name) && ((x.grade === grade && x.classNum === classNum) || (x.gradeThen === grade && x.classThen === classNum)));
  if (hits.length > 1 && num) hits = hits.filter((x) => x.studentNum === num);
  if (hits.length === 1) return { student: hits[0] };
  return { reason: hits.length ? '같은 반에 이름이 같은 학생이 있습니다. 번호까지 적어 주세요' : '학생 계정에서 찾지 못했습니다' };
}

/**
 * 붙여넣은 명단(한 줄에 한 명: 학년 반 [번호] 이름) → 학생.
 * 동명이인 때문에 이름만 적힌 줄은 받지 않는다.
 */
export function matchPastedNames(text: string, candidates: RosterCandidate[]): { matched: RosterCandidate[]; failed: { line: string; reason: string }[] } {
  const matched = new Map<string, RosterCandidate>();
  const failed: { line: string; reason: string }[] = [];
  text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((line) => {
    const nums = line.match(/\d+/g) || [];
    const name = squash(line.replace(/\d+|학년|[,\t\-–./()]/g, ' ').split(/\s+/).filter((w) => w && w !== '반' && w !== '번').join(' '));
    if (!name) return failed.push({ line, reason: '이름이 없습니다' });
    if (nums.length < 2) return failed.push({ line, reason: '학년과 반을 함께 적어 주세요' });
    const [g, c, n] = nums.map(digits);
    const hit = findCandidate(candidates, g, c, n, name);
    if ('student' in hit) matched.set(hit.student.id, hit.student);
    else failed.push({ line, reason: hit.reason });
  });
  return { matched: [...matched.values()], failed };
}
