/**
 * 학생 진급·반편성 초안 순수 로직 (UI·Firestore 의존 없음)
 */
import type { MasterStudent } from '@/lib/types/masterStudent';
import type { PlacementRow, StudentPlacement, TransitionGrade } from './types';
import { TRANSITION_GRADES } from './types';

/** 성별 다형태 입력 정규화 → '남' | '여' | '' (미등록) */
export function normalizeGenderShort(g?: string | null): '남' | '여' | '' {
  const v = String(g || '').trim().toLowerCase();
  if (!v) return '';
  if (['male', 'm', '남', '남자', '남학생', '남성', 'boy'].includes(v)) return '남';
  if (['female', 'f', '여', '여자', '여학생', '여성', 'girl'].includes(v)) return '여';
  return '';
}

/** 현재 재학 중인 학생만 (1~6학년) */
export function isCurrentSchoolStudent(s: MasterStudent): boolean {
  const g = parseInt(String(s.grade || ''), 10);
  return g >= 1 && g <= 6;
}

export function studentKeyOf(s: MasterStudent): string {
  return String(s.studentId || s.id || s.studentEmail || '').trim();
}

/** 기본 진급안: 학년 +1 (6학년 → 졸업), 반·번호는 비워 둠 */
export function defaultPlacementFor(s: MasterStudent): StudentPlacement {
  const g = parseInt(String(s.grade || ''), 10);
  const toGrade: TransitionGrade = g >= 6 ? '졸업' : (String(Math.max(1, g + 1)) as TransitionGrade);
  return {
    studentId: studentKeyOf(s),
    studentEmail: s.studentEmail || '',
    name: s.name || s.nameKo || '',
    fromGrade: String(s.grade || ''),
    fromClass: String(s.classNum || ''),
    fromNum: String(s.studentNum || ''),
    toGrade,
    toClass: '',
    toNum: '',
  };
}

/** 현재 학생 명단 + 저장된 초안 → 화면 행 */
export function buildPlacementRows(
  students: MasterStudent[],
  saved: { [studentId: string]: StudentPlacement },
): PlacementRow[] {
  const rows: PlacementRow[] = [];
  const seen = new Set<string>();
  for (const s of students) {
    if (!isCurrentSchoolStudent(s)) continue;
    const key = studentKeyOf(s);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const base = defaultPlacementFor(s);
    const prev = saved[key];
    rows.push({
      ...base,
      ...(prev
        ? { toGrade: prev.toGrade, toClass: prev.toClass || '', toNum: prev.toNum || '' }
        : {}),
      gender: normalizeGenderShort(s.gender),
      isUnsaved: !prev,
    });
  }
  return sortRowsByCurrent(rows);
}

const num = (v: string) => {
  const n = parseInt(String(v || ''), 10);
  return isNaN(n) ? 9999 : n;
};

export function sortRowsByCurrent<T extends StudentPlacement>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      num(a.fromGrade) - num(b.fromGrade) ||
      num(a.fromClass) - num(b.fromClass) ||
      num(a.fromNum) - num(b.fromNum) ||
      a.name.localeCompare(b.name, 'ko'),
  );
}

/** 차년도 반에 배치되는 학생인지 (졸업·전출 제외) */
export function isStayingGrade(g: TransitionGrade): boolean {
  return g !== '졸업' && g !== '전출';
}

export type NumberingMode = 'name' | 'genderName';

/**
 * 차년도 학급별 번호 자동 매기기.
 *  - name       : 가나다순
 *  - genderName : 남학생 가나다순 → 여학생 가나다순
 * 반이 정해진 학생만 대상. 다른 학생 행은 그대로 둔다.
 */
export function autoNumberRows(rows: PlacementRow[], mode: NumberingMode, onlyGrade?: string): PlacementRow[] {
  const groups = new Map<string, PlacementRow[]>();
  rows.forEach((r) => {
    if (!isStayingGrade(r.toGrade) || !r.toClass) return;
    if (onlyGrade && r.toGrade !== onlyGrade) return;
    const k = `${r.toGrade}-${r.toClass}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  });
  const numbered = new Map<string, string>();
  groups.forEach((list) => {
    const sorted = [...list].sort((a, b) => {
      if (mode === 'genderName') {
        const ga = a.gender === '남' ? 0 : a.gender === '여' ? 1 : 2;
        const gb = b.gender === '남' ? 0 : b.gender === '여' ? 1 : 2;
        if (ga !== gb) return ga - gb;
      }
      return a.name.localeCompare(b.name, 'ko');
    });
    sorted.forEach((r, i) => numbered.set(r.studentId, String(i + 1)));
  });
  return rows.map((r) => (numbered.has(r.studentId) ? { ...r, toNum: numbered.get(r.studentId)! } : r));
}

/** 행 → 저장용 초안 맵 */
export function rowsToPlacementMap(rows: PlacementRow[]): { [studentId: string]: StudentPlacement } {
  const out: { [studentId: string]: StudentPlacement } = {};
  rows.forEach((r) => {
    out[r.studentId] = {
      studentId: r.studentId,
      studentEmail: r.studentEmail || '',
      name: r.name || '',
      fromGrade: r.fromGrade || '',
      fromClass: r.fromClass || '',
      fromNum: r.fromNum || '',
      toGrade: r.toGrade,
      toClass: isStayingGrade(r.toGrade) ? r.toClass || '' : '',
      toNum: isStayingGrade(r.toGrade) ? r.toNum || '' : '',
    };
  });
  return out;
}

/** 엑셀 입력 학년 문자열 정규화 ('5학년' → '5', '졸업', '전출') */
export function parseTransitionGrade(v: unknown): TransitionGrade | null {
  const s = String(v ?? '').trim().replace(/학년$/, '');
  if (!s) return null;
  if (s.includes('졸업')) return '졸업';
  if (s.includes('전출') || s.includes('전학')) return '전출';
  return (TRANSITION_GRADES as string[]).includes(s) ? (s as TransitionGrade) : null;
}

export const cleanClassOrNum = (v: unknown): string => {
  const s = String(v ?? '').trim().replace(/(반|번)$/, '');
  const n = parseInt(s, 10);
  return isNaN(n) || n <= 0 ? '' : String(n);
};

/** 엑셀 양식 열 (통합 학생 계정 관리 진급 서식과 같은 8열) */
export const PLACEMENT_EXCEL_HEADERS = ['학생계정이메일', '학생이름', '기존학년', '기존반', '기존번호', '신규학년', '신규반', '신규번호'];

export function rowsToExcelData(rows: PlacementRow[]): (string | number)[][] {
  return [
    PLACEMENT_EXCEL_HEADERS,
    ...rows.map((r) => [r.studentEmail, r.name, r.fromGrade, r.fromClass, r.fromNum, r.toGrade, r.toClass, r.toNum]),
  ];
}

export type ExcelApplyResult = { rows: PlacementRow[]; applied: number; unmatched: string[]; invalid: string[] };

/**
 * 업로드한 엑셀(8열 양식)을 현재 행에 반영. 학생계정이메일로만 매칭한다 (동명이인 오매칭 방지).
 */
export function applyExcelToRows(rows: PlacementRow[], data: unknown[][]): ExcelApplyResult {
  const byEmail = new Map<string, number>();
  rows.forEach((r, i) => r.studentEmail && byEmail.set(r.studentEmail.trim().toLowerCase(), i));
  const next = [...rows];
  const unmatched: string[] = [];
  const invalid: string[] = [];
  let applied = 0;
  for (let i = 1; i < data.length; i++) {
    const row = data[i] as unknown[];
    if (!row || !row[0]) continue;
    const email = String(row[0]).trim().toLowerCase();
    if (!email || email === '학생계정이메일') continue;
    const idx = byEmail.get(email);
    if (idx === undefined) {
      unmatched.push(`${row[1] || ''}(${email})`);
      continue;
    }
    const g = parseTransitionGrade(row[5]);
    if (!g) {
      invalid.push(`${i + 1}행 ${row[1] || email}: 신규학년 '${row[5] ?? ''}'`);
      continue;
    }
    next[idx] = {
      ...next[idx],
      toGrade: g,
      toClass: isStayingGrade(g) ? cleanClassOrNum(row[6]) : '',
      toNum: isStayingGrade(g) ? cleanClassOrNum(row[7]) : '',
    };
    applied++;
  }
  return { rows: next, applied, unmatched, invalid };
}
