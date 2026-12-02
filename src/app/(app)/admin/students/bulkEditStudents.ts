/**
 * 통합 학생 계정 "선택 항목 일괄 수정" — 엑셀 템플릿 생성·업로드 해석·변경 미리보기 (순수 로직)
 *
 * 규칙
 * - 학생은 '계정 이메일' 열로만 찾는다. 학년·반·번호·이름 열은 참고용이며 바꿔도 반영되지 않는다.
 * - 수정 항목 칸이 비어 있으면 '변경 없음'. 값을 지우려면 하이픈 한 개(-)를 입력한다.
 * - 한 행에 잘못된 값이 하나라도 있으면 그 학생은 통째로 적용에서 제외한다 (일부 항목만 반영되는 일 방지).
 */
import type * as XLSXType from 'xlsx';
import type { MasterStudent } from '@/lib/types/masterStudent';
import type { BulkEditableStudentField } from '@/lib/services/masterStudentService';

export type BulkEditField = BulkEditableStudentField;

export interface BulkEditFieldConfig {
  key: BulkEditField;
  /** 화면 표시 이름 */
  label: string;
  /** 엑셀 열 제목 */
  header: string;
  /** 엑셀 작성 안내 */
  hint: string;
  /** '-' 입력으로 값을 지울 수 있는지 */
  clearable: boolean;
}

export const CLEAR_TOKEN = '-';

export const BULK_EDIT_FIELDS: BulkEditFieldConfig[] = [
  { key: 'gender', label: '성별', header: '성별 (남/여)', hint: '남 또는 여로 입력합니다. B(남)·G(여)도 인식합니다. 지울 수 없습니다.', clearable: false },
  { key: 'contact', label: '보호자 연락처', header: '보호자 연락처', hint: '숫자와 - + ( ) 공백만 사용합니다. 예: 0901234567', clearable: true },
  { key: 'address', label: '등하교 목적지(주소)', header: '등하교 목적지', hint: '스쿨버스에 등록된 목적지 이름을 정확히 입력합니다. (목록은 "작성 안내" 시트 참고)', clearable: true },
  { key: 'nameEn', label: '영문 이름', header: '영문 이름', hint: '예: GilDong Hong', clearable: true },
];

export const fieldConfig = (key: BulkEditField) => BULK_EDIT_FIELDS.find(f => f.key === key)!;

const IDENTITY_HEADERS = {
  email: '계정 이메일 (수정 금지)',
  grade: '학년',
  classNum: '반',
  studentNum: '번호',
  name: '이름',
} as const;

const normalizeHeader = (h: string) => String(h || '').replace(/\(.*?\)/g, '').replace(/\s+/g, '').toLowerCase();

export const genderToKo = (g: unknown): '남' | '여' | '' => {
  const s = String(g ?? '').trim().toLowerCase();
  if (['female', 'f', 'g', 'girl', '여', '여자', '여학생'].includes(s)) return '여';
  if (['male', 'm', 'b', 'boy', '남', '남자', '남학생'].includes(s)) return '남';
  return '';
};

const parseGender = (s: string): 'Male' | 'Female' | null => {
  const ko = genderToKo(s);
  return ko === '여' ? 'Female' : ko === '남' ? 'Male' : null;
};

const digits = (s: unknown) => String(s ?? '').replace(/\D/g, '');
/** 공백·대소문자 무시 비교 키 (목적지 이름) */
const looseKey = (s: unknown) => String(s ?? '').replace(/\s+/g, '').toLowerCase();

/** 학생의 현재 값 (엑셀·미리보기 표시용 문자열) */
export const currentFieldValue = (student: MasterStudent, field: BulkEditField): string => {
  switch (field) {
    case 'gender': return genderToKo(student.gender);
    case 'contact': return String(student.contact ?? '').trim();
    case 'address': return String(student.address ?? '').trim();
    case 'nameEn': return String(student.nameEn ?? '').trim();
  }
};

const sortStudents = (list: MasterStudent[]) =>
  [...list].sort((a, b) => {
    const n = (v: unknown) => parseInt(String(v ?? '0'), 10) || 0;
    return n(a.grade) - n(b.grade) || n(a.classNum) - n(b.classNum) || n(a.studentNum) - n(b.studentNum)
      || (a.name || '').localeCompare(b.name || '', 'ko');
  });

/** 수정용 엑셀 템플릿 작성 (식별 열 + 선택 항목 열, 현재 값으로 채움) */
export function buildBulkEditWorkbook(
  XLSX: typeof XLSXType,
  students: MasterStudent[],
  fields: BulkEditField[],
  destinationNames: string[],
  filterLabel: string
): XLSXType.WorkBook {
  const configs = BULK_EDIT_FIELDS.filter(f => fields.includes(f.key));
  const headers = [
    IDENTITY_HEADERS.email, IDENTITY_HEADERS.grade, IDENTITY_HEADERS.classNum, IDENTITY_HEADERS.studentNum, IDENTITY_HEADERS.name,
    ...configs.map(c => c.header),
  ];
  const rows = sortStudents(students).map(s => [
    s.studentEmail, String(s.grade ?? ''), String(s.classNum ?? ''), String(s.studentNum ?? ''), s.name,
    ...configs.map(c => currentFieldValue(s, c.key)),
  ]);
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

  // 모든 칸을 텍스트 서식으로 (연락처 앞자리 0, 번호 등 보존)
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  const lastRow = Math.max(range.e.r, rows.length);
  for (let r = 1; r <= lastRow; r++) {
    for (let c = 0; c < headers.length; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr] || (ws[addr] = { t: 's', v: '' });
      cell.t = 's';
      cell.v = String(cell.v ?? '');
      cell.z = '@';
    }
  }
  ws['!cols'] = [{ wch: 32 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 10 }, ...configs.map(c => ({ wch: c.key === 'address' ? 28 : 18 }))];

  const guide: string[][] = [
    ['통합 학생 계정 — 선택 항목 일괄 수정 템플릿'],
    [`대상: ${filterLabel} (${rows.length}명) / 작성일: ${new Date().toLocaleString('ko-KR')}`],
    [],
    ['작성 규칙'],
    ['1. 학생은 "계정 이메일" 열로만 찾습니다. 이메일·학년·반·번호·이름 열은 고치지 마세요 (고쳐도 반영되지 않습니다).'],
    ['2. 수정할 항목 칸의 값만 고치세요. 고치지 않은 칸은 현재 값 그대로라 변경되지 않습니다.'],
    [`3. 빈 칸은 "변경 없음"으로 처리합니다. 값을 지우려면 하이픈 한 개(${CLEAR_TOKEN})를 입력하세요.`],
    ['4. 행을 지워도 됩니다. 지운 행의 학생은 변경되지 않습니다. 열 제목은 바꾸지 마세요.'],
    ['5. 업로드하면 저장 전에 변경 미리보기(이전 값 → 새 값, 오류 목록)를 먼저 보여줍니다.'],
    [],
    ['항목별 입력 방법'],
    ...configs.map(c => [`- ${c.header}: ${c.hint}`]),
  ];
  if (fields.includes('address')) {
    guide.push([], ['등록된 스쿨버스 목적지 목록'], ...destinationNames.map(n => [n]));
  }
  const guideWs = XLSX.utils.aoa_to_sheet(guide);
  guideWs['!cols'] = [{ wch: 110 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '일괄수정');
  XLSX.utils.book_append_sheet(wb, guideWs, '작성 안내');
  return wb;
}

export interface BulkEditChange {
  field: BulkEditField;
  label: string;
  before: string;
  after: string;
  /** 값 지우기 */
  clear: boolean;
}

export interface BulkEditStudentChange {
  rowNumber: number;
  student: MasterStudent;
  changes: BulkEditChange[];
  patch: Partial<Pick<MasterStudent, BulkEditField>>;
}

export interface BulkEditIssue {
  rowNumber: number;
  studentEmail: string;
  name: string;
  level: 'error' | 'warning';
  message: string;
}

export interface BulkEditPreview {
  fileName: string;
  fields: BulkEditField[];
  totalRows: number;
  matchedRows: number;
  unchangedRows: number;
  changed: BulkEditStudentChange[];
  changeCount: number;
  issues: BulkEditIssue[];
}

/** 업로드한 엑셀을 해석해 학생별 변경 미리보기를 만든다. 형식이 맞지 않으면 Error를 던진다. */
export function parseBulkEditWorkbook(
  XLSX: typeof XLSXType,
  wb: XLSXType.WorkBook,
  allStudents: MasterStudent[],
  destinationNames: string[],
  fileName: string
): BulkEditPreview {
  const sheetName = wb.SheetNames.includes('일괄수정') ? '일괄수정' : wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws || !ws['!ref']) throw new Error('엑셀 시트가 비어 있습니다.');
  const range = XLSX.utils.decode_range(ws['!ref']);

  const cellAt = (r: number, c: number) => ws[XLSX.utils.encode_cell({ r, c })] as XLSXType.CellObject | undefined;
  const textAt = (r: number, c: number) => {
    const cell = cellAt(r, c);
    if (!cell || cell.v === undefined || cell.v === null) return '';
    return String(cell.t === 's' ? cell.v : (cell.w ?? cell.v)).trim();
  };

  // 열 제목 해석 (1행)
  let emailCol = -1;
  let nameCol = -1;
  const fieldCols: { key: BulkEditField; col: number }[] = [];
  for (let c = range.s.c; c <= range.e.c; c++) {
    const h = normalizeHeader(textAt(range.s.r, c));
    if (!h) continue;
    if (emailCol < 0 && (h === normalizeHeader(IDENTITY_HEADERS.email) || h === '이메일' || h === '계정' || h === '학생계정이메일')) { emailCol = c; continue; }
    if (nameCol < 0 && (h === '이름' || h === '학생이름')) { nameCol = c; continue; }
    const f = BULK_EDIT_FIELDS.find(fc => normalizeHeader(fc.header) === h || normalizeHeader(fc.label) === h);
    if (f && !fieldCols.some(fc => fc.key === f.key)) fieldCols.push({ key: f.key, col: c });
  }
  if (emailCol < 0) throw new Error('"계정 이메일" 열을 찾지 못했습니다. 화면에서 내려받은 템플릿을 사용해 주세요.');
  if (fieldCols.length === 0) throw new Error('수정 항목 열(성별·보호자 연락처 등)을 찾지 못했습니다. 열 제목을 바꾸지 말아 주세요.');

  const byEmail = new Map<string, MasterStudent>();
  allStudents.forEach(s => { if (s.studentEmail) byEmail.set(s.studentEmail.trim().toLowerCase(), s); });
  const destByKey = new Map<string, string>();
  destinationNames.forEach(n => destByKey.set(looseKey(n), n));

  const seen = new Map<string, number>();
  const issues: BulkEditIssue[] = [];
  const changed: BulkEditStudentChange[] = [];
  let totalRows = 0;
  let matchedRows = 0;
  let unchangedRows = 0;

  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const rowNumber = r + 1;
    const email = textAt(r, emailCol);
    const name = nameCol >= 0 ? textAt(r, nameCol) : '';
    const anyValue = fieldCols.some(fc => textAt(r, fc.col) !== '');
    if (!email && !anyValue) continue; // 빈 행
    totalRows++;

    const issue = (level: BulkEditIssue['level'], message: string) =>
      issues.push({ rowNumber, studentEmail: email, name, level, message });

    if (!email) { issue('error', '계정 이메일이 비어 있어 학생을 찾을 수 없습니다.'); continue; }
    const key = email.toLowerCase();
    if (seen.has(key)) { issue('error', `같은 계정 이메일이 ${seen.get(key)}행에도 있어 이 행은 제외합니다.`); continue; }
    seen.set(key, rowNumber);

    const student = byEmail.get(key);
    if (!student) { issue('error', '현재 화면에 불러온 학생 중에 이 계정 이메일이 없습니다. (학년 선택을 확인하세요)'); continue; }
    matchedRows++;
    if (name && student.name && name.replace(/\s+/g, '') !== student.name.replace(/\s+/g, '')) {
      issue('warning', `엑셀의 이름(${name})이 등록된 이름(${student.name})과 다릅니다. 이메일 기준으로 ${student.name} 학생에게 적용합니다.`);
    }

    const rowErrors: string[] = [];
    const changes: BulkEditChange[] = [];
    const patch: BulkEditStudentChange['patch'] = {};

    for (const { key: field, col } of fieldCols) {
      const cfg = fieldConfig(field);
      const raw = textAt(r, col);
      if (raw === '') continue; // 빈 칸 = 변경 없음
      const before = currentFieldValue(student, field);
      // 현재 값 그대로인 칸은 검증·정규화 없이 '변경 없음' (예전 형식으로 저장된 값을 건드리지 않음)
      if (raw === before) continue;
      if (field === 'address' && looseKey(raw) === looseKey(before)) continue;

      if (raw === CLEAR_TOKEN) {
        if (!cfg.clearable) { rowErrors.push(`${cfg.label}은(는) 지울 수 없습니다.`); continue; }
        if (before !== '') {
          changes.push({ field, label: cfg.label, before, after: '', clear: true });
          patch[field] = '' as any;
        }
        continue;
      }

      switch (field) {
        case 'gender': {
          const g = parseGender(raw);
          if (!g) { rowErrors.push(`성별 값 "${raw}"은(는) 허용되지 않습니다. 남/여 또는 B/G로 입력하세요.`); break; }
          const after = genderToKo(g);
          if (after !== before) { changes.push({ field, label: cfg.label, before, after, clear: false }); patch.gender = g; }
          break;
        }
        case 'contact': {
          if (cellAt(r, col)?.t === 'n') {
            rowErrors.push(`보호자 연락처 "${raw}"이(가) 숫자 서식으로 저장되어 앞자리 0이 빠졌을 수 있습니다. 칸 서식을 텍스트로 바꿔 다시 입력하세요.`);
            break;
          }
          const d = digits(raw);
          if (!/^[0-9+\-\s().]+$/.test(raw) || d.length < 7 || d.length > 15) {
            rowErrors.push(`보호자 연락처 "${raw}" 형식이 올바르지 않습니다. (숫자 7~15자리, - + ( ) 공백만 허용)`);
            break;
          }
          if (d !== digits(before)) { changes.push({ field, label: cfg.label, before, after: raw, clear: false }); patch.contact = raw; }
          break;
        }
        case 'address': {
          const canonical = destByKey.get(looseKey(raw));
          if (!canonical) { rowErrors.push(`등하교 목적지 "${raw}"은(는) 등록된 스쿨버스 목적지가 아닙니다.`); break; }
          if (canonical !== before) { changes.push({ field, label: cfg.label, before, after: canonical, clear: false }); patch.address = canonical; }
          break;
        }
        case 'nameEn': {
          if (raw.length > 100) { rowErrors.push('영문 이름이 너무 깁니다. (100자 이하)'); break; }
          if (raw !== before) { changes.push({ field, label: cfg.label, before, after: raw, clear: false }); patch.nameEn = raw; }
          break;
        }
      }
    }

    if (rowErrors.length) {
      rowErrors.forEach(m => issue('error', `${m} → 이 학생은 적용에서 제외합니다.`));
      continue;
    }
    if (changes.length === 0) { unchangedRows++; continue; }
    changed.push({ rowNumber, student, changes, patch });
  }

  return {
    fileName,
    fields: fieldCols.map(fc => fc.key),
    totalRows,
    matchedRows,
    unchangedRows,
    changed,
    changeCount: changed.reduce((n, c) => n + c.changes.length, 0),
    issues,
  };
}
