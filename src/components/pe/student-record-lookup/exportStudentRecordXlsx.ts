import type { Student } from '@/lib/pe/types';
import type { StudentRecordSummary, BestRecordRow } from './studentRecordSummary';

export type StudentRecordExportMode = 'paps' | 'all';

const THIN = { style: 'thin' as const, color: { argb: 'FF000000' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const HEADER_FILL = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFE8EEF6' } };
const LABEL_FILL = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFF3F4F6' } };
const FONT = '맑은 고딕';

const downloadWorkbook = async (workbook: any, fileName: string) => {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.URL.revokeObjectURL(url);
};

/**
 * 전출 PAPS 양식 열. 체력요인 열(factor)은 학생이 실제 측정한 종목으로 채운다.
 * 한 요인에 여러 종목을 측정했으면 PAPS 점수(동점 시 등급)가 더 높은 종목을 넣고, 열 제목도 그 종목명으로 바꾼다.
 */
const TRANSFER_COLUMNS: { header: string; factor?: string; width: number }[] = [
  { header: '학년도', width: 5.90625 },
  { header: '학년', width: 5.1796875 },
  { header: '반명', width: 5.0 },
  { header: '번호', width: 4.1796875 },
  { header: '이름', width: 4.7265625 },
  { header: '왕복달리기', factor: '심폐지구력', width: 9.7265625 },
  { header: '유연성', factor: '유연성', width: 6.36328125 },
  { header: '악력', factor: '근력/근지구력', width: 4.26953125 },
  { header: '50m', factor: '순발력', width: 4.453125 },
  { header: '신장', width: 5.90625 },
  { header: '체중', width: 6.7265625 },
];

/** 종목명 → 전출 양식 열 제목 */
const TRANSFER_ITEM_LABELS: Record<string, string> = {
  '왕복오래달리기': '왕복달리기',
  '오래달리기': '오래달리기',
  '앉아윗몸앞으로굽히기': '유연성',
  '악력': '악력',
  '윗몸 말아올리기': '윗몸말아올리기',
  '팔굽혀펴기': '팔굽혀펴기',
  '무릎 대고 팔굽혀펴기': '무릎대고팔굽혀펴기',
  '50m 달리기': '50m',
  '제자리 멀리뛰기': '제자리멀리뛰기',
};

/** 체력요인 내 최고 종목: 점수 높은 순 → 등급 좋은 순 → 최근 측정 순 */
const pickFactorBestRow = (rows: BestRecordRow[], factor: string): BestRecordRow | null => {
  const candidates = rows.filter((r) => r.factor === factor);
  if (candidates.length === 0) return null;
  return [...candidates].sort(
    (a, b) =>
      (b.score ?? -1) - (a.score ?? -1) ||
      (a.grade ?? 99) - (b.grade ?? 99) ||
      b.date.localeCompare(a.date),
  )[0];
};

/**
 * 글자 수에 맞춘 열 너비 (엑셀 너비 단위 = 기본 글꼴 '0' 한 글자 폭).
 * 한글 등 전각 1자 ≈ 2, 숫자·영문 1자 ≈ 1.1. 12pt 글꼴이라 11pt 기준보다 1.1배 넓히고 좌우 여백 2를 더한다.
 */
const textWidth = (v: unknown) => {
  const text = v === null || v === undefined ? '' : String(v);
  let w = 0;
  for (const ch of text) w += /[\u1100-\u11FF\u3000-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(ch) ? 2 : 1.1;
  return w * 1.1 + 2;
};

const toNumberIfNumeric = (v: string | number | undefined | null) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return isNaN(n) ? v : n;
};

/**
 * 전출 학생 PAPS 기록 (학교 전출 양식과 동일한 2행 표)
 * 학년도 | 학년 | 반명 | 번호 | 이름 | 왕복달리기 | 유연성 | 악력 | 50m | 신장 | 체중
 */
async function exportPapsTransferXlsx(student: Student, summary: StudentRecordSummary, academicYear: number | null) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet('PAPS', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
  });
  const factorRows = new Map<string, BestRecordRow | null>();
  TRANSFER_COLUMNS.forEach((c) => {
    if (c.factor) factorRows.set(c.factor, pickFactorBestRow(summary.papsRows, c.factor));
  });
  const headers = TRANSFER_COLUMNS.map((c) => {
    const row = c.factor ? factorRows.get(c.factor) : null;
    return row ? TRANSFER_ITEM_LABELS[row.itemName] || row.itemName : c.header;
  });
  const values = TRANSFER_COLUMNS.map((c) => {
    switch (c.header) {
      case '학년도': return academicYear ?? summary.latestAcademicYear ?? new Date().getFullYear();
      case '학년': return toNumberIfNumeric(student.grade);
      case '반명': return toNumberIfNumeric(student.classNum);
      case '번호': return toNumberIfNumeric(student.studentNum);
      case '이름': return student.name;
      case '신장': return summary.body.height;
      case '체중': return summary.body.weight;
      default: return c.factor ? factorRows.get(c.factor)?.value ?? null : null;
    }
  });

  // 인쇄해도 글자가 잘리지 않게 열 제목·값 중 긴 쪽에 맞춰 너비를 잡는다
  ws.columns = TRANSFER_COLUMNS.map((c, i) => ({
    width: Math.ceil(Math.max(c.width, textWidth(headers[i]), textWidth(values[i])) * 10) / 10,
  }));

  ws.addRow(headers);
  ws.addRow(values);
  [1, 2].forEach((rowNo) =>
    ws.getRow(rowNo).eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: FONT, size: 12 };
    }),
  );

  await downloadWorkbook(workbook, `호치민_${student.name}_PAPS 전출.xlsx`);
}

/**
 * 학생 1명의 체육 측정 기록(종목별 최고 기록)을 A4 세로 1장에 맞춘 xlsx 로 내려받는다.
 * - mode 'paps': PAPS 5대 체력요인 + 종합
 * - mode 'all' : PAPS + 기타 측정 종목
 */
export async function exportStudentRecordXlsx(params: {
  student: Student;
  summary: StudentRecordSummary;
  mode: StudentRecordExportMode;
  schoolName: string;
  periodLabel: string;
  /** 특정 학년도 선택 시 그 학년도 (전체 기간이면 null) */
  academicYear?: number | null;
}) {
  const { student, summary, mode, schoolName, periodLabel } = params;
  if (mode === 'paps') {
    await exportPapsTransferXlsx(student, summary, params.academicYear ?? null);
    return;
  }
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const sheetName = '체육 측정 기록';
  const ws = workbook.addWorksheet(sheetName, {
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      horizontalCentered: true,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
    views: [{ showGridLines: false }],
  });

  ws.columns = [
    { width: 15 }, // A 체력요인/분류
    { width: 22 }, // B 종목
    { width: 12 }, // C 최고기록
    { width: 8 }, // D 단위
    { width: 10 }, // E 등급/평가
    { width: 10 }, // F 점수
    { width: 13 }, // G 측정일
    { width: 9 }, // H 측정 횟수
  ];

  const styleCell = (
    cell: any,
    opts: { bold?: boolean; size?: number; fill?: any; align?: 'left' | 'center' | 'right'; border?: boolean; color?: string } = {},
  ) => {
    cell.font = { name: FONT, size: opts.size ?? 10, bold: !!opts.bold, color: opts.color ? { argb: opts.color } : undefined };
    cell.alignment = { vertical: 'middle', horizontal: opts.align ?? 'center', wrapText: true };
    if (opts.fill) cell.fill = opts.fill;
    if (opts.border !== false) cell.border = BORDER;
  };

  let r = 1;
  // 제목
  ws.mergeCells(`A${r}:H${r}`);
  const title = ws.getCell(`A${r}`);
  title.value = '체육 측정 개인 기록표';
  styleCell(title, { bold: true, size: 16, border: false });
  ws.getRow(r).height = 32;
  r++;

  ws.mergeCells(`A${r}:H${r}`);
  const sub = ws.getCell(`A${r}`);
  sub.value = `대상 기간: ${periodLabel}  ·  여러 회차 측정 종목은 최고 기록 1건만 기재`;
  styleCell(sub, { size: 9, border: false, color: 'FF555555' });
  r += 2;

  // 인적 사항
  const infoRow = ws.getRow(r);
  const info: [string, string][] = [
    ['학교', schoolName],
    ['학년/반/번호', `${student.grade}학년 ${student.classNum}반 ${student.studentNum}번`],
    ['성명', student.name],
    ['성별', student.gender || '-'],
  ];
  info.forEach(([label, value], i) => {
    const lc = infoRow.getCell(i * 2 + 1);
    lc.value = label;
    styleCell(lc, { bold: true, fill: LABEL_FILL });
    const vc = infoRow.getCell(i * 2 + 2);
    vc.value = value;
    styleCell(vc, { bold: label === '성명' });
  });
  infoRow.height = 24;
  r += 2;

  const writeSectionTitle = (text: string) => {
    ws.mergeCells(`A${r}:H${r}`);
    const c = ws.getCell(`A${r}`);
    c.value = text;
    styleCell(c, { bold: true, size: 11, align: 'left', border: false, color: 'FF2471B2' });
    ws.getRow(r).height = 22;
    r++;
  };

  const writeHeader = (labels: string[]) => {
    const row = ws.getRow(r);
    labels.forEach((l, i) => {
      const c = row.getCell(i + 1);
      c.value = l;
      styleCell(c, { bold: true, fill: HEADER_FILL });
    });
    row.height = 22;
    r++;
  };

  const writeEmpty = (text: string) => {
    ws.mergeCells(`A${r}:H${r}`);
    const c = ws.getCell(`A${r}`);
    c.value = text;
    styleCell(c, { color: 'FF777777' });
    ws.getRow(r).height = 22;
    r++;
  };

  const writeRows = (rows: BestRecordRow[], withScore: boolean) => {
    rows.forEach((row) => {
      const values = [
        row.factor,
        row.itemName,
        row.displayValue,
        row.unit || '-',
        row.gradeLabel,
        withScore ? (row.score ?? '-') : (row.note || '-'),
        row.date,
        `${row.count}회`,
      ];
      const xr = ws.getRow(r);
      values.forEach((v, i) => {
        const c = xr.getCell(i + 1);
        c.value = v as any;
        styleCell(c, { bold: i === 2 });
      });
      xr.height = 22;
      r++;
      if (withScore && row.note) {
        ws.mergeCells(`B${r}:H${r}`);
        const a = ws.getCell(`A${r}`);
        a.value = '';
        styleCell(a);
        const n = ws.getCell(`B${r}`);
        n.value = `└ ${row.note}`;
        styleCell(n, { size: 9, align: 'left', color: 'FF555555' });
        ws.getRow(r).height = 18;
        r++;
      }
    });
  };

  // Ⅰ. PAPS
  writeSectionTitle('Ⅰ. 학생건강체력평가(PAPS) 기록');
  writeHeader(['체력요인', '측정 종목', '최고 기록', '단위', '등급', '점수(20)', '측정일', '측정 횟수']);
  if (summary.papsRows.length === 0) {
    writeEmpty('측정된 PAPS 기록이 없습니다.');
  } else {
    writeRows(summary.papsRows, true);
  }
  // 종합
  const totalRow = ws.getRow(r);
  ws.mergeCells(`B${r}:D${r}`);
  ws.mergeCells(`F${r}:H${r}`);
  const t1 = totalRow.getCell(1);
  t1.value = '종합';
  styleCell(t1, { bold: true, fill: LABEL_FILL });
  const t2 = totalRow.getCell(2);
  t2.value = summary.totalScore !== null ? `종합 점수 ${summary.totalScore}점 / 100점` : '종합 점수 산출 불가';
  styleCell(t2, { bold: true });
  ['C', 'D'].forEach((col) => styleCell(ws.getCell(`${col}${r}`)));
  const t5 = totalRow.getCell(5);
  t5.value = summary.totalGrade;
  styleCell(t5, { bold: true, color: 'FF2471B2' });
  const t6 = totalRow.getCell(6);
  t6.value = `BMI 제외 ${summary.scoredFactorCount}개 체력요인 환산`;
  styleCell(t6, { size: 9, color: 'FF555555' });
  ['G', 'H'].forEach((col) => styleCell(ws.getCell(`${col}${r}`)));
  totalRow.height = 24;
  r += 2;

  // Ⅱ. 기타 종목
  if (mode === 'all') {
    writeSectionTitle('Ⅱ. 기타 측정 종목 기록');
    writeHeader(['분류', '측정 종목', '최고 기록', '단위', '평가', '비고', '측정일', '측정 횟수']);
    if (summary.otherRows.length === 0) {
      writeEmpty('측정된 기타 종목 기록이 없습니다.');
    } else {
      writeRows(summary.otherRows, false);
    }
    r++;
  }

  // 확인란
  ws.mergeCells(`A${r}:H${r}`);
  const conf = ws.getCell(`A${r}`);
  conf.value = '위 기록은 학교 체육 성장 기록 시스템의 측정 결과를 추출한 것임을 확인합니다.';
  styleCell(conf, { size: 10, border: false });
  ws.getRow(r).height = 24;
  r++;
  ws.mergeCells(`A${r}:H${r}`);
  const today = new Date();
  const dateCell = ws.getCell(`A${r}`);
  dateCell.value = `${today.getFullYear()}년 ${today.getMonth() + 1}월 ${today.getDate()}일`;
  styleCell(dateCell, { size: 10, border: false });
  ws.getRow(r).height = 22;
  r++;
  ws.mergeCells(`E${r}:H${r}`);
  const signCell = ws.getCell(`E${r}`);
  signCell.value = `${schoolName}  체육 담당교사  ____________ (인)`;
  styleCell(signCell, { size: 10, align: 'right', border: false });
  ws.getRow(r).height = 26;

  ws.pageSetup.printArea = `A1:H${r}`;

  await downloadWorkbook(workbook, `${student.grade}학년_${student.classNum}반_${student.name}_체육측정전체기록.xlsx`);
}
