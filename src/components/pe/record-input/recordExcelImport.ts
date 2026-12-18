import * as XLSX from 'xlsx';
import type { Student, MeasurementItem } from '@/lib/pe/types';

/** 측정 & 분석 > 기록 입력: 엑셀 템플릿 업로드 파싱·학생 매칭 */

export type CellInput = { value?: string; height?: string; weight?: string };

export const HEIGHT_HEADER = '키(cm)';
export const WEIGHT_HEADER = '몸무게(kg)';

export interface RecordExcelImportResult {
  /** studentId -> 입력값 (단일 종목 모드) */
  single: Record<string, CellInput>;
  /** studentId -> itemName -> 입력값 (여러 종목 모드) */
  multi: Record<string, Record<string, CellInput>>;
  /** 값이 1개 이상 반영된 학생 수 */
  filledCount: number;
  /** 대상 학생과 일치하지 않은 행 수 */
  unmatchedRows: number;
  /** 엑셀에서 찾지 못한 종목 열 이름 */
  missingColumns: string[];
  totalRows: number;
}

const norm = (v: unknown) => String(v ?? '').trim();
/** 숫자형 식별자(학년/반/번호)는 앞자리 0·공백·소수점 표기를 제거해 비교 */
const normNum = (v: unknown) => {
  const s = norm(v).replace(/\s/g, '');
  const n = Number(s);
  return s !== '' && Number.isFinite(n) ? String(Math.trunc(n)) : s;
};
const normName = (v: unknown) => norm(v).replace(/\s/g, '');

const studentKey = (grade: unknown, classNum: unknown, num: unknown, name: unknown) =>
  `${normNum(grade)}|${normNum(classNum)}|${normNum(num)}|${normName(name)}`;

async function readRows(file: File): Promise<Record<string, unknown>[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  // 헤더 앞뒤 공백 제거
  return rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), v])));
}

/** 종목 값 열 찾기: "종목명(단위)" 또는 "종목명" */
function findValueColumn(headers: string[], item: Pick<MeasurementItem, 'name' | 'unit'>): string | undefined {
  const candidates = [item.unit ? `${item.name}(${item.unit})` : '', item.name].filter(Boolean);
  const compact = (s: string) => s.replace(/\s/g, '');
  return headers.find(h => candidates.some(c => compact(h) === compact(c)));
}

/**
 * 엑셀 파일을 읽어 현재 화면 대상 학생(students)에게 값을 매칭한다.
 * 매칭 기준: 학년 + 반 + 번호 + 이름 4개 모두 일치 (동명이인 오매칭 방지)
 */
export async function importRecordExcel(
  file: File,
  students: Student[],
  items: Pick<MeasurementItem, 'name' | 'unit' | 'isCompound'>[],
): Promise<RecordExcelImportResult> {
  const rows = await readRows(file);
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];

  const byKey = new Map<string, Student>();
  students.forEach(s => byKey.set(studentKey(s.grade, s.classNum, s.studentNum, s.name), s));

  const columns = items.map(item => ({
    item,
    col: item.isCompound ? undefined : findValueColumn(headers, item),
  }));
  const hasHeight = headers.includes(HEIGHT_HEADER);
  const hasWeight = headers.includes(WEIGHT_HEADER);
  const missingColumns = columns
    .filter(c => (c.item.isCompound ? !(hasHeight && hasWeight) : !c.col))
    .map(c => c.item.name);

  const single: Record<string, CellInput> = {};
  const multi: Record<string, Record<string, CellInput>> = {};
  const filled = new Set<string>();
  let unmatchedRows = 0;

  rows.forEach(row => {
    const s = byKey.get(studentKey(row['학년'], row['반'], row['번호'], row['이름']));
    if (!s) {
      // 학년·이름조차 없는 빈 행은 집계에서 제외
      if (normName(row['이름'])) unmatchedRows += 1;
      return;
    }
    columns.forEach(({ item, col }) => {
      let cell: CellInput | null = null;
      if (item.isCompound) {
        const height = hasHeight ? norm(row[HEIGHT_HEADER]) : '';
        const weight = hasWeight ? norm(row[WEIGHT_HEADER]) : '';
        if (height || weight) cell = { ...(height ? { height } : {}), ...(weight ? { weight } : {}) };
      } else if (col) {
        const value = norm(row[col]);
        if (value) cell = { value };
      }
      if (!cell) return;
      filled.add(s.id);
      single[s.id] = { ...(single[s.id] || {}), ...cell };
      multi[s.id] = { ...(multi[s.id] || {}), [item.name]: cell };
    });
  });

  return { single, multi, filledCount: filled.size, unmatchedRows, missingColumns, totalRows: rows.length };
}
