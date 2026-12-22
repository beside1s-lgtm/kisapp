import * as XLSX from 'xlsx';
import { BUS_HOURS, BUS_PROGRAM_ID, candidateToEntry, findCandidate, rosterId, type RosterCandidate, type RosterEntry, type SchoolProgram, type SchoolRoster, type SchoolSemester } from './schoolRoster';

/** 교내 봉사 명단 엑셀 양식 만들기·읽기 (한 파일에 여러 활동을 함께 적는다) */

const SHEET = '명단';
const HEADERS = ['활동 *', '학년 *', '반 *', '번호', '이름 *', '인정 시간'];
const TEMPLATE_ROWS = 500;

export interface RosterTerm {
  year: number;
  semester: SchoolSemester;
}

export interface RosterRow {
  rowNo: number;
  activity: string;
  student: string;
  /** new 새로 등록 · hours 이미 있는 학생의 시간만 바꿈 · same 바꿀 것 없음 · error 등록 안 함 */
  state: 'new' | 'hours' | 'same' | 'error';
  hours: number | null;
  message?: string;
}

/** 활동 하나에 저장할 내용 */
export interface RosterImport {
  program: SchoolProgram;
  /** 활동의 1인당 시간 */
  baseHours: number | null;
  entries: RosterEntry[];
}

export interface RosterParseResult {
  /** 파일 전체를 받을 수 없는 이유 */
  fileError?: string;
  rows: RosterRow[];
  imports: RosterImport[];
}

const clean = (v: unknown) => String(v ?? '').trim();
const squash = (v: unknown) => clean(v).replace(/[\s*]/g, '').toLowerCase();
const digits = (v: unknown) => clean(v).match(/^\s*(\d+)\s*(학년|반|번)?\s*$/)?.[1].replace(/^0+(?=\d)/, '') || '';

/** 활동별 1인당 시간: 저장된 명단 → 화면에 적어 둔 시간 → 차장 기본값 */
export function baseHoursOf(program: SchoolProgram, roster: SchoolRoster | undefined, typed?: number | null): number | null {
  return roster?.hours ?? typed ?? (program.id === BUS_PROGRAM_ID ? BUS_HOURS : null);
}

export async function buildRosterTemplate(term: RosterTerm, programs: SchoolProgram[], baseHours: Map<string, number | null>): Promise<ArrayBuffer> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', ySplit: 2 }] });
  const guide = wb.addWorksheet('작성 안내');

  ws.columns = [{ width: 20 }, { width: 8 }, { width: 8 }, { width: 8 }, { width: 16 }, { width: 12 }];
  ws.addRow([`${term.year}학년도 ${term.semester}학기 교내 봉사 명단`]).font = { bold: true, size: 14 };
  ws.addRow(HEADERS).eachCell((c) => {
    c.font = { bold: true };
    c.alignment = { horizontal: 'center' };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F1FA' } };
    c.border = { bottom: { style: 'thin' } };
  });

  const lines: (string | number)[][] = [
    ['활동 이름', '1인당 시간'],
    ...programs.map((p) => [p.name, baseHours.get(p.id) ?? '정하지 않음']),
    [],
    ['작성 방법'],
    ['「명단」 시트에 한 줄에 한 명씩 적습니다. 한 파일에 여러 활동을 함께 적을 수 있습니다.'],
    ['활동은 목록에서 고릅니다. 목록에 없는 활동은 화면의 [활동 추가]로 먼저 만든 뒤 양식을 다시 받아 주세요.'],
    ['학년과 반은 학생의 지금 학년·반입니다. 지난 학년도 명단이면 그해 학년·반으로 적어도 됩니다.'],
    ['번호는 같은 반에 이름이 같은 학생이 있을 때 꼭 적어 주세요.'],
    ['인정 시간을 비우면 활동의 1인당 시간이 적용됩니다. 1인당 시간을 정하지 않은 활동은 꼭 적어 주세요.'],
    [],
    ['작성 예시'],
    HEADERS,
    [programs[programs.length - 1]?.name || '', 6, 1, 3, '홍길동', 4],
  ];
  lines.forEach((l) => guide.addRow(l));
  guide.getColumn(1).width = 24;
  guide.getColumn(2).width = 14;
  guide.getRow(1).font = { bold: true };
  guide.getRow(programs.length + 3).font = { bold: true };

  for (let r = 3; r < TEMPLATE_ROWS + 3; r++) {
    ws.getCell(r, 1).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`'작성 안내'!$A$2:$A$${programs.length + 1}`],
      showErrorMessage: true,
      errorTitle: '활동 이름',
      error: '목록에 있는 활동을 골라 주세요.',
    };
  }
  return (await wb.xlsx.writeBuffer()) as unknown as ArrayBuffer;
}

export function parseRosterExcel(
  data: ArrayBuffer,
  term: RosterTerm,
  programs: SchoolProgram[],
  rosters: Map<string, SchoolRoster>,
  baseHours: Map<string, number | null>,
  candidates: RosterCandidate[]
): RosterParseResult {
  const fail = (fileError: string): RosterParseResult => ({ fileError, rows: [], imports: [] });
  const wb = XLSX.read(data);
  const ws = wb.Sheets[SHEET] || wb.Sheets[wb.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true, blankrows: true });
  const top = grid.slice(0, 10).findIndex((r) => ['활동', '학년', '반', '이름'].every((h) => r.some((c) => squash(c) === h)));
  if (top < 0) return fail('활동·학년·반·이름 제목 줄을 찾지 못했습니다. [양식 받기]로 받은 파일에 적어 주세요.');
  const title = grid.slice(0, top).flat().map(clean).join(' ').match(/(\d{4})\s*학년도\s*([12])\s*학기/);
  if (title && (Number(title[1]) !== term.year || Number(title[2]) !== term.semester)) {
    return fail(`${title[1]}학년도 ${title[2]}학기 양식입니다. 지금 화면은 ${term.year}학년도 ${term.semester}학기이니, 화면의 학년도와 학기를 맞춘 뒤 다시 올려 주세요.`);
  }
  const at = (name: string) => grid[top].findIndex((c) => squash(c) === name);
  const col = { activity: at('활동'), grade: at('학년'), classNum: at('반'), num: at('번호'), name: at('이름'), hours: at('인정시간') };
  const firstRow = XLSX.utils.decode_range(ws['!ref'] || 'A1').s.r + 1;

  const seen = new Set<string>();
  const found: { row: RosterRow; program?: SchoolProgram; student?: RosterCandidate }[] = [];
  grid.slice(top + 1).forEach((r, i) => {
    const cell = (c: number) => (c < 0 ? '' : clean(r[c]));
    const [activity, g, c, n, name, h] = [col.activity, col.grade, col.classNum, col.num, col.name, col.hours].map(cell);
    // 활동만 미리 채워 둔 줄은 빈 줄로 본다
    if (![g, c, n, name, h].some(Boolean)) return;
    const row: RosterRow = { rowNo: firstRow + top + 1 + i, activity, student: `${g}-${c}${n ? ` ${n}번` : ''} ${name}`, state: 'error', hours: null };
    const item: (typeof found)[number] = { row };
    found.push(item);
    const bad = (message: string) => void (row.message = message);

    const program = programs.find((p) => squash(p.name) === squash(activity));
    if (!activity) return bad('활동을 골라 주세요');
    if (!program) return bad(`「${activity}」 활동이 없습니다. [활동 추가]로 먼저 만들어 주세요`);
    if (!name) return bad('이름이 없습니다');
    if (!digits(g) || !digits(c)) return bad('학년과 반을 숫자로 적어 주세요');
    if (h) {
      const v = Number(h.replace(/시간|\s/g, ''));
      if (!Number.isFinite(v) || v < 0) return bad('인정 시간은 0 이상의 숫자로 적어 주세요');
      row.hours = v;
    }
    const hit = findCandidate(candidates, digits(g), digits(c), digits(n), name);
    if ('reason' in hit) return bad(hit.reason);
    const key = `${program.id}|${hit.student.id}`;
    if (seen.has(key)) return bad('같은 활동에 이 학생이 두 번 적혀 있습니다');
    seen.add(key);
    item.program = program;
    item.student = hit.student;
  });

  const imports: RosterImport[] = [];
  programs.forEach((program) => {
    const items = found.filter((f) => f.program === program);
    if (!items.length) return;
    let base = baseHours.get(program.id) ?? null;
    if (base === null) {
      // 1인당 시간을 정하지 않은 활동: 모두 같은 시간을 적었으면 그 시간을 1인당 시간으로 쓴다
      const all = new Set(items.map((f) => f.row.hours));
      if (all.size === 1 && items[0].row.hours) base = items[0].row.hours;
    }
    const saved = rosters.get(rosterId(term.year, term.semester, program.id))?.students || {};
    const entries: RosterEntry[] = [];
    items.forEach(({ row, student }) => {
      const old = saved[student!.id];
      const typed = row.hours;
      if (typed === null && base === null && typeof old?.hours !== 'number') {
        row.message = '1인당 시간을 정하지 않은 활동입니다. 인정 시간을 적어 주세요';
        return;
      }
      const own = typed === null ? old?.hours ?? null : typed === base && !old?.releasedAt ? null : typed;
      row.hours = own ?? base;
      row.state = !old ? 'new' : own !== (old.hours ?? null) ? 'hours' : 'same';
      if (row.state === 'new') entries.push({ ...candidateToEntry(student!), hours: own });
      if (row.state === 'hours') entries.push({ ...old, hours: own });
    });
    if (entries.length) imports.push({ program, baseHours: base, entries });
  });
  return { rows: found.map((f) => f.row), imports };
}
