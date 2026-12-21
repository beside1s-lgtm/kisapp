/**
 * 졸업사정 자동 연동 순수 로직 (2단계)
 * - 팝스: 6학년 측정 기록 중 규정 4종목 등급 → '2등급 이상 종목 수'
 * - 봉사: 결재 완료(계획서 승인 + 확인서 제출)된 봉사활동 문서 시간 합계 — 3학년부터, 산정 마감일까지
 * - 베트남어 레벨: 수준별 수업 그룹 → 위원회가 정한 레벨 대응표
 *
 * 학생 매칭은 동명이인 간섭을 막기 위해 '그해 이름 + 학년 + 반' 3중 일치(또는 문서에 남은 학생 ID 일치)만 쓴다.
 * 학적 이력(academicHistory)이 없는 학년도는 반을 알 수 없으므로 자동 매칭하지 않고 '확인 필요'로 센다.
 */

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

/** 봉사 문서 한 명분 (개인 문서 1건 = 1개, 단체 문서 = 학생 수만큼) */
export interface VolunteerEntry {
  docId: string;
  name: string;
  grade: string;
  classNum: string;
  /** 단체 명단에 남은 통합 학생 ID (있을 때만) */
  studentId?: string;
  endDate: string; // yyyy-MM-dd
  hours: number;
  title: string;
}

export interface StudentIdentity {
  id: string;
  names: string[]; // 이름·한글 이름
  /** 학년도 → 그해 학년·반 */
  byYear: Record<number, { grade: string; classNum: string }>;
}

export interface VolunteerSuggestion {
  hours: number;
  matched: VolunteerEntry[];
  /** 이름은 같은데 그해 학적 이력이 없어 자동 매칭하지 않은 문서 수 */
  unverified: number;
}

const norm = (v: unknown) => String(v ?? '').replace(/\s+/g, '').toLowerCase();
const num = (v: unknown) => String(parseInt(String(v ?? '').replace(/[^0-9]/g, ''), 10) || '');

/** 3월 시작 학년도 (체육 기록과 같은 기준) */
export function academicYearOfDate(date: string): number | null {
  const [y, m] = String(date || '').split('-').map(Number);
  if (!y || !m) return null;
  return m >= 3 ? y : y - 1;
}

export function volunteerSuggestionFor(
  student: StudentIdentity,
  entries: VolunteerEntry[],
  opts: { deadline: string; minGrade: number }
): VolunteerSuggestion {
  const names = new Set(student.names.map(norm).filter(Boolean));
  const matched: VolunteerEntry[] = [];
  let unverified = 0;
  const seen = new Set<string>();

  entries.forEach((e) => {
    if (!e.endDate || e.endDate > opts.deadline) return;
    const byId = !!e.studentId && e.studentId === student.id;
    const nameOk = names.has(norm(e.name));
    if (!byId && !nameOk) return;

    let ok = byId;
    if (!ok) {
      const ay = academicYearOfDate(e.endDate);
      const who = ay !== null ? student.byYear[ay] : undefined;
      if (!who) {
        unverified += 1;
        return;
      }
      ok = num(who.grade) === num(e.grade) && num(who.classNum) === num(e.classNum);
    }
    if (!ok) return;
    if ((parseInt(num(e.grade), 10) || 0) < opts.minGrade) return;
    const key = `${e.docId}`;
    if (seen.has(key)) return; // 같은 문서에 이름이 두 번 들어간 경우
    seen.add(key);
    matched.push(e);
  });

  const hours = Math.round(matched.reduce((s, e) => s + (Number.isFinite(e.hours) ? e.hours : 0), 0) * 100) / 100;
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
