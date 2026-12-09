/**
 * 신학반 명부(학교 반편성 양식) 엑셀 ↔ 진급·반편성 초안 순수 로직 (UI·Firestore·xlsx 의존 없음)
 *
 * 양식: 반마다 시트 1장
 *   제목행: "2027학년도 신학반 명부 … ( 6 ) 학년 가 반"
 *   머리행: 순 | 학적사항(학년·반·번호) | 이름 | 영문이름 | 성별 | 종합평가 | 영어레벨 | 특기사항 | 이전학적(학년·반·번호) | 비고
 * 매칭: 이전학적(현재 학년·반) + 이름 3중 일치. 같은 반 동명이인은 이전 번호로 구분.
 *       이름만으로는 절대 매칭하지 않는다 (반 정보가 없을 때만 같은 학년에 동명이인이 없으면 허용).
 */
import { isStayingGrade, normalizeGenderShort } from './placement';
import type { PlacementRow, TransitionGrade } from './types';

export const CLASS_LETTERS = ['가', '나', '다', '라', '마', '바', '사', '아', '자', '차', '카', '타', '파', '하'];

export const ROSTER_HEADERS = ['순', '학적사항', '', '', '이름', '영문이름', '성별', '종합평가', '영어레벨', '특기사항', '이전학적', '', '', '비고'];
export const ROSTER_SUBHEADERS = ['', '학년', '반', '번호', '', '', '', '', '', '', '학년', '반', '번호', ''];
const COL = { seq: 0, newGrade: 1, newClass: 2, newNum: 3, name: 4, gender: 6, special: 9, prevGrade: 10, prevClass: 11, prevNum: 12, remark: 13 };

const text = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
const compact = (v: unknown) => String(v ?? '').replace(/\s+/g, '');
const numStr = (v: unknown): string => {
  const n = parseInt(compact(v).replace(/(학년|반|번)$/, ''), 10);
  return isNaN(n) || n <= 0 ? '' : String(n);
};

/** 반 표기 → 반 번호 기본값 ('가' → '1', '3반' → '3') */
export function classLabelToNum(label: string): string {
  const s = compact(label).replace(/반$/, '');
  if (!s) return '';
  const i = CLASS_LETTERS.indexOf(s);
  if (i >= 0) return String(i + 1);
  return numStr(s);
}

export function classNumToLabel(n: string | number): string {
  const i = Number(n) - 1;
  return CLASS_LETTERS[i] || String(n);
}

export type RosterEntry = {
  sheet: string;
  /** 엑셀 행 번호 (1부터) */
  rowNo: number;
  toGrade: string;
  classLabel: string;
  toNum: string;
  name: string;
  gender: '남' | '여' | '';
  fromGrade: string;
  fromClass: string;
  fromNum: string;
  /** 비고·특기사항에 '전출'이 적힌 학생 */
  leaving: boolean;
};

type Layout = { dataStart: number; c: typeof COL };

/** 머리행('이름' + '이전학적')을 찾아 열 위치를 정한다. 양식이 아니면 null */
function detectLayout(data: unknown[][]): Layout | null {
  for (let r = 0; r < Math.min(data.length, 15); r++) {
    const row = (data[r] || []).map(compact);
    const nameCol = row.indexOf('이름');
    const prevCol = row.findIndex((v) => v.startsWith('이전학적'));
    if (nameCol < 0 || prevCol < 0) continue;
    const newCol = row.findIndex((v) => v.startsWith('학적사항'));
    const find = (label: string, fallback: number) => {
      const i = row.indexOf(label);
      return i >= 0 ? i : fallback;
    };
    const c = {
      seq: find('순', COL.seq),
      newGrade: newCol >= 0 ? newCol : COL.newGrade,
      newClass: (newCol >= 0 ? newCol : COL.newGrade) + 1,
      newNum: (newCol >= 0 ? newCol : COL.newGrade) + 2,
      name: nameCol,
      gender: find('성별', COL.gender),
      special: find('특기사항', COL.special),
      prevGrade: prevCol,
      prevClass: prevCol + 1,
      prevNum: prevCol + 2,
      remark: find('비고', COL.remark),
    };
    // 바로 아래 행이 '학년·반·번호' 소제목이면 건너뛴다
    const sub = (data[r + 1] || []).map(compact);
    const dataStart = sub[c.prevGrade] === '학년' || sub[c.newGrade] === '학년' ? r + 2 : r + 1;
    return { dataStart, c };
  }
  return null;
}

export function isRosterSheet(data: unknown[][]): boolean {
  return detectLayout(data) !== null;
}

/** 시트 제목·이름에서 "( 6 ) 학년 가 반" 추출 */
function sheetGradeClass(sheetName: string, data: unknown[][]): { grade: string; label: string } {
  const sources = [sheetName, ...data.slice(0, 3).flatMap((r) => (r || []).map(text))];
  for (const s of sources) {
    const m = s.replace(/[()]/g, ' ').match(/(\d)\s*학년\s*([가-힣]|\d{1,2})\s*반/);
    if (m) return { grade: m[1], label: m[2] };
  }
  return { grade: '', label: '' };
}

/** 이름 칸에 들어간 수식·숫자·긴 문장(메모)은 학생 행이 아니다 */
const isNameLike = (s: string) => !!s && s.length <= 25 && !s.startsWith('=') && !/^\d+$/.test(s);

/** 시트 1장 → 학생 행 목록 (빈 행·합계표·수식 행은 건너뜀) */
export function parseRosterSheet(sheetName: string, data: unknown[][]): RosterEntry[] {
  const layout = detectLayout(data);
  if (!layout) return [];
  const { c } = layout;
  const fallback = sheetGradeClass(sheetName, data);
  const out: RosterEntry[] = [];
  for (let r = layout.dataStart; r < data.length; r++) {
    const row = data[r] || [];
    const name = text(row[c.name]);
    if (!isNameLike(name)) continue;
    const toGrade = numStr(row[c.newGrade]) || fallback.grade;
    const classLabel = compact(row[c.newClass]).replace(/반$/, '') || fallback.label;
    const remark = `${text(row[c.remark])} ${text(row[c.special])}`;
    out.push({
      sheet: sheetName,
      rowNo: r + 1,
      toGrade,
      classLabel,
      toNum: numStr(row[c.newNum]),
      name,
      gender: normalizeGenderShort(text(row[c.gender])),
      fromGrade: numStr(row[c.prevGrade]),
      fromClass: numStr(row[c.prevClass]),
      fromNum: numStr(row[c.prevNum]),
      leaving: remark.includes('전출'),
    });
  }
  return out;
}

export type RosterGroup = { key: string; toGrade: string; classLabel: string; defaultClass: string; sheets: string[]; count: number };

/** 차년도 학년 + 반 표기별 묶음 (반 번호 맞추기 화면용) */
export function groupRosterEntries(entries: RosterEntry[]): RosterGroup[] {
  const map = new Map<string, RosterGroup>();
  entries.forEach((e) => {
    if (!e.toGrade || !e.classLabel) return;
    const key = `${e.toGrade}|${e.classLabel}`;
    const g = map.get(key) || { key, toGrade: e.toGrade, classLabel: e.classLabel, defaultClass: classLabelToNum(e.classLabel), sheets: [], count: 0 };
    g.count++;
    if (!g.sheets.includes(e.sheet)) g.sheets.push(e.sheet);
    map.set(key, g);
  });
  return Array.from(map.values()).sort(
    (a, b) => Number(a.toGrade) - Number(b.toGrade) || (Number(a.defaultClass) || 99) - (Number(b.defaultClass) || 99),
  );
}

export type RosterUnmatched = { entry: RosterEntry; reason: string };
export type RosterMatchResult = {
  matches: { entry: RosterEntry; idx: number }[];
  unmatched: RosterUnmatched[];
  /** 학생은 찾았지만 차년도 반이 비어 있는 행 (반영하지 않음) */
  noClass: RosterEntry[];
  /** 파일이 다룬 현재 학년 중 명부에 이름이 없는 학생 */
  missing: PlacementRow[];
};

const normName = (s: string) => s.replace(/\s+/g, '').toLowerCase();
const VALID_GRADES = ['1', '2', '3', '4', '5', '6'];

export function matchRosterEntries(rows: PlacementRow[], entries: RosterEntry[]): RosterMatchResult {
  const byName = new Map<string, number[]>();
  rows.forEach((r, i) => {
    const k = normName(r.name);
    if (!k) return;
    if (!byName.has(k)) byName.set(k, []);
    byName.get(k)!.push(i);
  });

  const matches: RosterMatchResult['matches'] = [];
  const unmatched: RosterUnmatched[] = [];
  const noClass: RosterEntry[] = [];
  const used = new Map<number, RosterEntry>();
  const coveredGrades = new Set<string>();

  for (const e of entries) {
    if (e.toGrade && !VALID_GRADES.includes(e.toGrade)) {
      unmatched.push({ entry: e, reason: `차년도 학년 오류 (${e.toGrade})` });
      continue;
    }
    const fromGrade = e.fromGrade || (Number(e.toGrade) > 1 ? String(Number(e.toGrade) - 1) : '');
    const sameName = (byName.get(normName(e.name)) || []).filter((i) => rows[i].fromGrade === fromGrade);
    if (!fromGrade || sameName.length === 0) {
      unmatched.push({ entry: e, reason: e.fromGrade ? `현재 ${fromGrade}학년에 없는 이름` : '이전학적 없음 (신입·전입생?)' });
      continue;
    }
    coveredGrades.add(fromGrade);
    let cands: number[];
    if (e.fromClass) {
      cands = sameName.filter((i) => rows[i].fromClass === e.fromClass);
      if (cands.length > 1 && e.fromNum) cands = cands.filter((i) => rows[i].fromNum === e.fromNum);
    } else {
      // 반 정보가 없을 때만: 같은 학년에 동명이인이 없으면 허용
      cands = sameName.length === 1 ? sameName : [];
    }
    if (cands.length !== 1) {
      const where = sameName.map((i) => `${rows[i].fromGrade}-${rows[i].fromClass}`).join(', ');
      const sameNum = cands.length > 1 && new Set(cands.map((i) => rows[i].fromNum)).size === 1;
      unmatched.push({
        entry: e,
        reason:
          cands.length === 0
            ? `이전학적 불일치 (시스템: ${where})`
            : sameNum
              ? `시스템에 같은 반·번호 학생 ${cands.length}명 — 중복 계정 확인`
              : '같은 반 동명이인 — 이전 번호 확인',
      });
      continue;
    }
    const idx = cands[0];
    const prev = used.get(idx);
    if (prev) {
      unmatched.push({ entry: e, reason: `중복 — ${prev.sheet} ${prev.rowNo}행과 같은 학생` });
      continue;
    }
    used.set(idx, e);
    // 미배정 시트처럼 차년도 반이 비어 있으면 학생은 찾았지만 반영하지 않는다
    if ((!e.toGrade || !e.classLabel) && !e.leaving) {
      noClass.push(e);
      continue;
    }
    matches.push({ entry: e, idx });
  }

  const missing = rows.filter((r, i) => coveredGrades.has(r.fromGrade) && !used.has(i));
  return { matches, unmatched, noClass, missing };
}

/** 매칭 결과를 초안 행에 반영 (저장은 하지 않음) */
export function applyRosterMatches(
  rows: PlacementRow[],
  matches: RosterMatchResult['matches'],
  classMap: { [groupKey: string]: string },
  leavingAsTransfer: boolean,
): { rows: PlacementRow[]; applied: number; transferred: number } {
  const next = [...rows];
  let applied = 0;
  let transferred = 0;
  for (const { entry: e, idx } of matches) {
    if (leavingAsTransfer && e.leaving) {
      next[idx] = { ...next[idx], toGrade: '전출', toClass: '', toNum: '' };
      transferred++;
      applied++;
      continue;
    }
    const toClass = classMap[`${e.toGrade}|${e.classLabel}`] || classLabelToNum(e.classLabel);
    const g = e.toGrade as TransitionGrade;
    if (!isStayingGrade(g) || !toClass) continue;
    next[idx] = { ...next[idx], toGrade: g, toClass, toNum: e.toNum };
    applied++;
  }
  return { rows: next, applied, transferred };
}

export type RosterTemplateSheet = { name: string; title: string; aoa: (string | number)[][] };

/**
 * 신학반 명부 템플릿: 차년도 학년·반마다 시트 1장 + 반 미배정 학생 시트.
 * 이미 초안에 반이 정해진 학생은 해당 반 시트에 미리 채운다.
 */
export function buildRosterTemplateSheets(
  rows: PlacementRow[],
  classCounts: { [grade: string]: number },
  targetYear: number,
): RosterTemplateSheet[] {
  const staying = rows.filter((r) => isStayingGrade(r.toGrade));
  const grades = Array.from(new Set(staying.map((r) => r.toGrade))).sort((a, b) => Number(a) - Number(b));
  const toLine = (r: PlacementRow, i: number, classLabel: string): (string | number)[] => [
    i + 1,
    Number(r.toGrade),
    classLabel,
    r.toNum ? Number(r.toNum) : '',
    r.name,
    '',
    r.gender || '',
    '',
    '',
    '',
    r.fromGrade ? Number(r.fromGrade) : '',
    r.fromClass ? Number(r.fromClass) : '',
    r.fromNum ? Number(r.fromNum) : '',
    '',
  ];
  const byNum = (a: PlacementRow, b: PlacementRow) =>
    (Number(a.toNum) || 999) - (Number(b.toNum) || 999) || a.name.localeCompare(b.name, 'ko');

  const sheets: RosterTemplateSheet[] = [];
  for (const g of grades) {
    const inGrade = staying.filter((r) => r.toGrade === g);
    const maxAssigned = inGrade.reduce((m, r) => Math.max(m, Number(r.toClass) || 0), 0);
    const nClass = Math.max(Number(classCounts[g] || 0), maxAssigned);
    for (let c = 1; c <= nClass; c++) {
      const label = classNumToLabel(c);
      const list = inGrade.filter((r) => r.toClass === String(c)).sort(byNum);
      sheets.push({
        name: `${g}학년 ${label}반`,
        title: `${targetYear}학년도 신학반 명부\n( ${g} ) 학년 ${label} 반`,
        aoa: list.map((r, i) => toLine(r, i, label)),
      });
    }
    const unassigned = inGrade.filter((r) => !r.toClass).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    if (unassigned.length) {
      sheets.push({
        name: `${g}학년 미배정`,
        title: `${targetYear}학년도 ${g}학년 반 미배정 학생 — 행을 반 시트로 옮기고 학적사항의 반·번호를 적으세요`,
        aoa: unassigned.map((r, i) => toLine(r, i, '')),
      });
    }
  }
  return sheets;
}
