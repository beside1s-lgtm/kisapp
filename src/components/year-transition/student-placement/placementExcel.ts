import { applyExcelToRows, rowsToExcelData, type ExcelApplyResult } from '@/lib/year-transition/placement';
import {
  buildRosterTemplateSheets,
  isRosterSheet,
  parseRosterSheet,
  ROSTER_HEADERS,
  ROSTER_SUBHEADERS,
  type RosterEntry,
} from '@/lib/year-transition/rosterExcel';
import type { PlacementRow } from '@/lib/year-transition/types';

/** 진급·반편성 초안 엑셀 내려받기 (통합 학생 계정 진급 서식과 같은 8열) */
export async function downloadPlacementExcel(rows: PlacementRow[], targetYear: number, label: string) {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet(rowsToExcelData(rows));
  ws['!cols'] = [{ wch: 30 }, { wch: 10 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '진급반편성');
  XLSX.writeFile(wb, `${targetYear}학년도_진급반편성_${label}.xlsx`);
}

/** 신학반 명부 템플릿 내려받기 (학교 반편성 양식, 반마다 시트 1장). 만든 시트 수를 돌려준다 */
export async function downloadRosterTemplate(
  rows: PlacementRow[],
  classCounts: { [grade: string]: number },
  targetYear: number,
  label: string,
): Promise<number> {
  const sheets = buildRosterTemplateSheets(rows, classCounts, targetYear);
  if (sheets.length === 0) return 0;
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  sheets.forEach((s) => {
    const ws = XLSX.utils.aoa_to_sheet([[s.title], ROSTER_HEADERS, ROSTER_SUBHEADERS, ...s.aoa]);
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 13 } },
      { s: { r: 1, c: 0 }, e: { r: 2, c: 0 } },
      { s: { r: 1, c: 1 }, e: { r: 1, c: 3 } },
      ...[4, 5, 6, 7, 8, 9, 13].map((c) => ({ s: { r: 1, c }, e: { r: 2, c } })),
      { s: { r: 1, c: 10 }, e: { r: 1, c: 12 } },
    ];
    ws['!cols'] = [4, 5, 5, 5, 10, 16, 5, 8, 8, 12, 5, 5, 5, 16].map((wch) => ({ wch }));
    ws['!rows'] = [{ hpt: 36 }];
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  });
  XLSX.writeFile(wb, `${targetYear}학년도_신학반명부_${label}.xlsx`, { compression: true });
  return sheets.length;
}

export type UploadedPlacement =
  | { kind: 'roster'; entries: RosterEntry[]; sheetCount: number }
  | { kind: 'simple'; result: ExcelApplyResult };

/** 업로드 파일 판별: 신학반 명부 양식이면 명부 행을, 아니면 8열 양식을 초안 행에 반영한 결과를 돌려준다 (저장은 하지 않음) */
export async function readPlacementUpload(file: File, rows: PlacementRow[]): Promise<UploadedPlacement> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheets = wb.SheetNames.map((name) => ({
    name,
    data: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' }) as unknown[][],
  }));
  const rosterSheets = sheets.filter((s) => isRosterSheet(s.data));
  if (rosterSheets.length > 0) {
    return {
      kind: 'roster',
      entries: rosterSheets.flatMap((s) => parseRosterSheet(s.name, s.data)),
      sheetCount: rosterSheets.length,
    };
  }
  return { kind: 'simple', result: applyExcelToRows(rows, sheets[0]?.data || []) };
}
