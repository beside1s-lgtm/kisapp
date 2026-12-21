import * as XLSX from 'xlsx';
import type { StaffDevGroup, StaffDevGroupInput, StaffDevKind, StaffDevStatus } from '@/lib/types/staffDevelopment';
import { KIND_META, STATUS_META } from '../constants';

/** 연수/자기계발: 연수·동아리·연구회 엑셀 일괄 등록 양식 만들기·읽기 */

export interface StaffPerson {
  email: string;
  name: string;
  dept?: string;
}

export interface ParsedGroupRow {
  rowNo: number;
  input: StaffDevGroupInput;
  /** 비어 있으면 올린 사람이 운영자 */
  leader: StaffPerson | null;
  members: StaffPerson[];
  errors: string[];
  warnings: string[];
}

const COL = {
  title: '이름',
  category: '분류',
  status: '상태',
  description: '소개',
  instructor: '강사·연수기관',
  location: '장소',
  schedule: '정기 일정',
  startDate: '시작일',
  endDate: '종료일',
  capacity: '정원',
  requiredHours: '이수 기준 시간',
  members: '회원',
} as const;

const leaderCol = (kind: StaffDevKind) => KIND_META[kind].leaderLabel;

function headers(kind: StaffDevKind): string[] {
  const h: string[] = [`${COL.title} *`, COL.category, COL.status, leaderCol(kind), COL.description];
  if (kind === 'training') h.push(COL.instructor);
  h.push(COL.location, COL.schedule, COL.startDate, COL.endDate, COL.capacity);
  if (kind === 'training') h.push(COL.requiredHours);
  h.push(COL.members);
  return h;
}

const EXAMPLE: Record<StaffDevKind, Record<string, string | number>> = {
  training: {
    [COL.title]: '2026 에듀테크 활용 자율연수',
    [COL.category]: '자율연수',
    [COL.status]: '모집중',
    [COL.description]: 'AI 도구를 수업에 활용하는 방법을 실습합니다.',
    [COL.instructor]: '교육연구부',
    [COL.location]: '컴퓨터실',
    [COL.schedule]: '매주 수요일 15:30',
    [COL.startDate]: '2026-03-04',
    [COL.endDate]: '2026-06-24',
    [COL.capacity]: 20,
    [COL.requiredHours]: 15,
  },
  club: {
    [COL.title]: '교직원 배드민턴 동아리',
    [COL.category]: '운동·건강',
    [COL.status]: '운영중',
    [COL.description]: '방과 후 체육관에서 함께 운동합니다.',
    [COL.location]: '체육관',
    [COL.schedule]: '매주 목요일 16:00',
    [COL.startDate]: '2026-03-05',
    [COL.endDate]: '2027-02-26',
    [COL.capacity]: 0,
  },
  research: {
    [COL.title]: '수업나눔 전문적학습공동체',
    [COL.category]: '수업연구',
    [COL.status]: '운영중',
    [COL.description]: '학년별 수업 공개와 협의회를 운영합니다.',
    [COL.location]: '회의실',
    [COL.schedule]: '격주 화요일 15:30',
    [COL.startDate]: '2026-03-10',
    [COL.endDate]: '2026-12-15',
    [COL.capacity]: 0,
  },
};

export function downloadGroupTemplate(kind: StaffDevKind, schoolYear: number): void {
  const meta = KIND_META[kind];
  const h = headers(kind);
  const ws = XLSX.utils.aoa_to_sheet([h]);
  ws['!cols'] = h.map((c) => ({ wch: c === COL.description || c === COL.members ? 40 : c.startsWith(COL.title) ? 30 : 14 }));

  const ex = EXAMPLE[kind];
  const exampleRow = h.map((c) => {
    const key = c.replace(' *', '');
    if (key === leaderCol(kind)) return '홍길동 또는 hong@kshcm.net';
    if (key === COL.members) return '김교사, lee@kshcm.net';
    return ex[key] ?? '';
  });
  const statusLabels = Object.values(STATUS_META).map((s) => s.label).join(' / ');
  const guide = XLSX.utils.aoa_to_sheet([
    [`${meta.label} 일괄 등록 안내 (${schoolYear}학년도)`],
    [],
    ['항목', '작성 방법'],
    [`${COL.title} *`, '꼭 입력합니다. 같은 학년도에 같은 이름이 이미 있으면 등록하지 않습니다.'],
    [COL.category, `${meta.categories.join(' / ')} (비우면 '기타')`],
    [COL.status, `${statusLabels} (비우면 '모집중')`],
    [leaderCol(kind), '교직원 이름 또는 이메일. 비우면 올린 사람이 맡습니다.'],
    ...(kind === 'training' ? [[COL.instructor, '강사 이름이나 연수기관 (선택)']] : []),
    [COL.startDate + ' / ' + COL.endDate, '2026-03-04 형식 또는 엑셀 날짜. 종료일은 시작일과 같거나 그 이후여야 합니다.'],
    [COL.capacity, '숫자. 0 또는 비우면 제한 없음'],
    ...(kind === 'training' ? [[COL.requiredHours, '숫자. 0 또는 비우면 미지정']] : []),
    [COL.members, '교직원 이름 또는 이메일을 쉼표(,)로 구분. 등록된 회원에게 메신저로 알림이 갑니다.'],
    [],
    ['작성 예시 (첫 시트에는 아래처럼 한 줄에 하나씩 적습니다)'],
    h,
    exampleRow,
  ]);
  guide['!cols'] = [{ wch: 22 }, { wch: 80 }, ...h.slice(2).map(() => ({ wch: 16 }))];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `${meta.label} 등록`);
  XLSX.utils.book_append_sheet(wb, guide, '작성 안내');
  XLSX.writeFile(wb, `${schoolYear}학년도_${meta.label}_일괄등록양식.xlsx`);
}

const pad = (n: number) => String(n).padStart(2, '0');

function toYmd(v: unknown): { value?: string; error?: boolean } {
  if (v === '' || v === null || v === undefined) return {};
  if (v instanceof Date && !isNaN(v.getTime())) return { value: `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}` };
  if (typeof v === 'number') {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return { value: `${d.y}-${pad(d.m)}-${pad(d.d)}` };
  }
  const m = String(v).trim().match(/^(\d{4})[-./\s]+(\d{1,2})[-./\s]+(\d{1,2})\.?$/);
  if (m) return { value: `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}` };
  return { error: true };
}

function toNumber(v: unknown): { value: number; error?: boolean } {
  if (v === '' || v === null || v === undefined) return { value: 0 };
  const n = Number(String(v).replace(/[,명시간\s]/g, ''));
  return Number.isFinite(n) && n >= 0 ? { value: n } : { value: 0, error: true };
}

const clean = (v: unknown) => String(v ?? '').trim();
const normName = (v: string) => v.replace(/\s+/g, '').replace(/(선생님|교사|님)$/, '');

/** 이름 또는 이메일로 교직원 찾기 (동명이인이면 이메일로 적도록 안내) */
function findPerson(token: string, staff: StaffPerson[]): { person?: StaffPerson; error?: string } {
  const t = token.trim();
  if (!t) return {};
  if (t.includes('@')) {
    const e = t.toLowerCase();
    const p = staff.find((s) => s.email === e);
    return p ? { person: p } : { error: `'${t}'은(는) 교직원 계정에 없는 이메일입니다.` };
  }
  const n = normName(t);
  const hits = staff.filter((s) => normName(s.name) === n);
  if (hits.length === 1) return { person: hits[0] };
  if (hits.length > 1) return { error: `'${t}' 이름의 교직원이 ${hits.length}명입니다. 이메일로 적어 주세요.` };
  return { error: `'${t}' 교직원을 찾지 못했습니다.` };
}

export async function parseGroupExcel(
  file: File,
  kind: StaffDevKind,
  schoolYear: number,
  staff: StaffPerson[],
  existing: StaffDevGroup[]
): Promise<{ rows: ParsedGroupRow[]; missingTitleColumn: boolean }> {
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: true });
  // 머리글의 '*'·공백 차이 무시
  const records = raw.map((r) => {
    const o: Record<string, unknown> = {};
    Object.entries(r).forEach(([k, v]) => (o[k.replace(/\*/g, '').trim()] = v));
    return o;
  });
  const firstKeys = records[0] ? Object.keys(records[0]) : [];
  if (records.length > 0 && !firstKeys.includes(COL.title)) return { rows: [], missingTitleColumn: true };

  const meta = KIND_META[kind];
  const statusByLabel = new Map<string, StaffDevStatus>(
    (Object.keys(STATUS_META) as StaffDevStatus[]).map((s) => [STATUS_META[s].label, s])
  );
  const existingTitles = new Set(existing.filter((g) => g.kind === kind && g.schoolYear === schoolYear).map((g) => g.title.trim()));
  const seen = new Set<string>();
  const rows: ParsedGroupRow[] = [];

  records.forEach((r, i) => {
    if (Object.values(r).every((v) => clean(v) === '')) return;
    const rowNo = i + 2;
    const errors: string[] = [];
    const warnings: string[] = [];

    const title = clean(r[COL.title]);
    if (!title) errors.push('이름이 비어 있습니다.');
    else if (existingTitles.has(title)) errors.push('같은 이름이 이미 등록되어 있습니다.');
    else if (seen.has(title)) errors.push('파일 안에 같은 이름이 두 번 있습니다.');
    if (title) seen.add(title);

    const category = clean(r[COL.category]) || '기타';
    if (!meta.categories.includes(category)) {
      warnings.push(`분류 '${category}'는 목록에 없어 그대로 저장합니다.`);
    }

    const statusText = clean(r[COL.status]);
    const status = statusText ? statusByLabel.get(statusText) : 'recruiting';
    if (!status) errors.push(`상태는 ${[...statusByLabel.keys()].join('/')} 중 하나여야 합니다.`);

    const start = toYmd(r[COL.startDate]);
    const end = toYmd(r[COL.endDate]);
    if (start.error) errors.push('시작일 형식이 맞지 않습니다. 예: 2026-03-04');
    if (end.error) errors.push('종료일 형식이 맞지 않습니다. 예: 2026-06-24');
    if (start.value && end.value && end.value < start.value) errors.push('종료일이 시작일보다 앞섭니다.');

    const capacity = toNumber(r[COL.capacity]);
    if (capacity.error) errors.push('정원은 0 이상의 숫자여야 합니다.');
    const required = toNumber(r[COL.requiredHours]);
    if (kind === 'training' && required.error) errors.push('이수 기준 시간은 0 이상의 숫자여야 합니다.');

    const leaderFound = findPerson(clean(r[leaderCol(kind)]), staff);
    if (leaderFound.error) errors.push(`${leaderCol(kind)}: ${leaderFound.error}`);

    const members: StaffPerson[] = [];
    clean(r[COL.members])
      .split(/[,;\n/]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((t) => {
        const f = findPerson(t, staff);
        if (f.error) warnings.push(`회원 제외 — ${f.error}`);
        else if (f.person && !members.some((m) => m.email === f.person!.email)) members.push(f.person);
      });

    const cap = Math.floor(capacity.value);
    if (cap > 0 && members.length + 1 > cap) errors.push(`회원 ${members.length}명과 ${leaderCol(kind)}를 합치면 정원(${cap}명)을 넘습니다.`);

    rows.push({
      rowNo,
      input: {
        kind,
        schoolYear,
        title,
        category,
        description: clean(r[COL.description]),
        status: status || 'recruiting',
        instructor: kind === 'training' ? clean(r[COL.instructor]) || undefined : undefined,
        location: clean(r[COL.location]) || undefined,
        schedule: clean(r[COL.schedule]) || undefined,
        startDate: start.value || '',
        endDate: end.value || '',
        capacity: cap,
        requiredHours: kind === 'training' ? required.value : 0,
      },
      leader: leaderFound.person || null,
      members,
      errors,
      warnings,
    });
  });

  return { rows, missingTitleColumn: false };
}
