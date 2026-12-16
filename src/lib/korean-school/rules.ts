import type {
  KoreanSchoolAttendance,
  KoreanSchoolClass,
  KoreanSchoolStudent,
  KoreanSchoolTerm,
  KsAttendanceStatus,
} from '@/lib/types/koreanSchool';
import { DEFAULT_KS_COURSES, DEFAULT_KS_EVAL_AREAS, DEFAULT_KS_GRADES } from './constants';

/** 한글학교 순수 규칙 (화면·서버 공용, Firestore 의존 없음) */

export type KsWindowState = 'unset' | 'before' | 'open' | 'closed';

/** 신청 기간 판정: 시작·마감 시각(ISO)과 현재 시각(ms) 비교 */
export function getWindowState(openAt: string | null | undefined, closeAt: string | null | undefined, nowMs: number): KsWindowState {
  const o = openAt ? Date.parse(openAt) : NaN;
  const c = closeAt ? Date.parse(closeAt) : NaN;
  if (Number.isNaN(o) && Number.isNaN(c)) return 'unset';
  if (!Number.isNaN(o) && nowMs < o) return 'before';
  if (!Number.isNaN(c) && nowMs > c) return 'closed';
  return 'open';
}

export function termIdOf(year: number, semester: number): string {
  return `${year}-${semester}`;
}

export function termLabelOf(year: number, semester: number): string {
  return `${year}학년도 ${semester}학기`;
}

export function buildDefaultTerm(year: number, semester: number): Omit<KoreanSchoolTerm, 'id'> {
  return {
    year,
    semester,
    label: termLabelOf(year, semester),
    active: false,
    courses: [...DEFAULT_KS_COURSES],
    grades: [...DEFAULT_KS_GRADES],
    applyOpenAt: null,
    applyCloseAt: null,
    applyNotice: '',
    instructorOpenAt: null,
    instructorCloseAt: null,
    instructorNotice: '',
    operationStart: null,
    operationEnd: null,
    classWeekday: 6,
    classTime: '09:00~12:00',
    holidays: [],
    events: [],
    evaluationAreas: { ...DEFAULT_KS_EVAL_AREAS },
  };
}

/** 저장된 학기 문서에 빠진 필드를 기본값으로 채운다 */
export function withTermDefaults(id: string, raw: Partial<KoreanSchoolTerm>): KoreanSchoolTerm {
  const [y, s] = id.split('-').map((v) => parseInt(v, 10));
  const base = buildDefaultTerm(raw.year || y || new Date().getFullYear(), raw.semester || s || 1);
  return {
    ...base,
    ...raw,
    id,
    courses: raw.courses?.length ? raw.courses : base.courses,
    grades: raw.grades?.length ? raw.grades : base.grades,
    holidays: raw.holidays || [],
    events: raw.events || [],
    evaluationAreas: raw.evaluationAreas || base.evaluationAreas,
    classWeekday: typeof raw.classWeekday === 'number' ? raw.classWeekday : base.classWeekday,
  };
}

// ─── 날짜 ───────────────────────────────────────────────

export function ymd(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function parseYmd(s: string | null | undefined): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map((v) => parseInt(v, 10));
  return new Date(y, m - 1, d);
}

/** 학기 기본 수업일: 운영 기간 안의 수업 요일에서 휴업일을 뺀 날짜 */
export function generateTermClassDates(term: Pick<KoreanSchoolTerm, 'operationStart' | 'operationEnd' | 'classWeekday' | 'holidays'>): string[] {
  const start = parseYmd(term.operationStart);
  const end = parseYmd(term.operationEnd);
  if (!start || !end || start > end) return [];
  const holidaySet = new Set((term.holidays || []).map((h) => h.date));
  const cursor = new Date(start);
  while (cursor.getDay() !== term.classWeekday) cursor.setDate(cursor.getDate() + 1);
  const out: string[] = [];
  while (cursor <= end && out.length < 200) {
    const key = ymd(cursor);
    if (!holidaySet.has(key)) out.push(key);
    cursor.setDate(cursor.getDate() + 7);
  }
  return out;
}

/** 학급 수업일: 학급별로 정한 날짜가 있으면 그것, 없으면 학기 기본 수업일 */
export function getClassDates(term: KoreanSchoolTerm | null, cls: Pick<KoreanSchoolClass, 'classDates'> | null | undefined): string[] {
  if (cls?.classDates && cls.classDates.length > 0) return [...cls.classDates].sort();
  return term ? generateTermClassDates(term) : [];
}

/** 출석부 기본 날짜: 오늘 이전 가장 가까운 수업일 → 없으면 첫 수업일 → 없으면 오늘 */
export function pickDefaultAttendanceDate(dates: string[], today: string): string {
  const past = dates.filter((d) => d <= today);
  if (past.length) return past[past.length - 1];
  return dates[0] || today;
}

// ─── 출결 집계 ──────────────────────────────────────────

export interface KsAttendanceSummary {
  present: number;
  absent: number;
  late: number;
  early: number;
  recordedDays: number;
}

export function emptySummary(): KsAttendanceSummary {
  return { present: 0, absent: 0, late: 0, early: 0, recordedDays: 0 };
}

/**
 * 학생별 출결 집계: 출석부를 저장한 날만 센다.
 * 저장된 날에 학생 기록이 없으면(이후 전입 등) 출석으로 본다.
 */
export function buildAttendanceSummaries(
  studentIds: string[],
  docs: KoreanSchoolAttendance[],
  dates?: string[],
): Record<string, KsAttendanceSummary> {
  const dateSet = dates ? new Set(dates) : null;
  const result: Record<string, KsAttendanceSummary> = {};
  studentIds.forEach((id) => { result[id] = emptySummary(); });
  docs.forEach((d) => {
    if (dateSet && !dateSet.has(d.date)) return;
    studentIds.forEach((id) => {
      const status: KsAttendanceStatus = d.records?.[id]?.status || 'present';
      const s = result[id];
      s.recordedDays += 1;
      s[status] += 1;
    });
  });
  return result;
}

/** 개근: 출석부를 저장한 날이 있고 결석·지각·조퇴가 한 번도 없음 */
export function isPerfectAttendance(s: KsAttendanceSummary | undefined): boolean {
  return !!s && s.recordedDays > 0 && s.absent === 0 && s.late === 0 && s.early === 0;
}

// ─── 정렬·정규화 ────────────────────────────────────────

export function gradeSortKey(grade: string): number {
  const g = String(grade || '').trim().toUpperCase();
  if (g === 'K') return -1;
  const n = parseInt(g, 10);
  return Number.isNaN(n) ? 100 : n;
}

export function sortClasses<T extends Pick<KoreanSchoolClass, 'course' | 'grade' | 'classNum'>>(classes: T[], courseOrder: string[] = []): T[] {
  const courseIdx = (c: string) => {
    const i = courseOrder.indexOf(c);
    return i === -1 ? 99 : i;
  };
  return [...classes].sort((a, b) =>
    courseIdx(a.course) - courseIdx(b.course)
    || a.course.localeCompare(b.course, 'ko')
    || gradeSortKey(a.grade) - gradeSortKey(b.grade)
    || (parseInt(a.classNum, 10) || 0) - (parseInt(b.classNum, 10) || 0));
}

export function sortStudents<T extends Pick<KoreanSchoolStudent, 'name' | 'number'>>(students: T[]): T[] {
  return [...students].sort((a, b) => {
    const an = a.number ?? 9999;
    const bn = b.number ?? 9999;
    return an - bn || a.name.localeCompare(b.name, 'ko');
  });
}

export function normalizePhone(p: string | null | undefined): string {
  return String(p || '').replace(/[^\d+]/g, '');
}

export function normalizeName(n: string | null | undefined): string {
  return String(n || '').replace(/\s+/g, '').toLowerCase();
}

/** Firestore 저장 전 undefined·NaN 제거 (null은 유지) */
export function cleanForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.filter((v) => v !== undefined).map((v) => cleanForFirestore(v)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v === undefined) return;
      if (typeof v === 'number' && Number.isNaN(v)) return;
      out[k] = cleanForFirestore(v);
    });
    return out as T;
  }
  return value;
}
