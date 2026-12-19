import type { MasterStudent } from '@/lib/types/masterStudent';
import type { LevelGroup } from '@/lib/services/levelGroupService';

/**
 * 수준별 수업 그룹 일괄 배정 엑셀 템플릿
 * - [배정] 시트: 학생ID · 반 · 번호 · 이름 · 그룹 (현재 배정이 미리 채워짐). 그룹 칸만 고쳐서 올린다.
 * - [그룹 목록] 시트: 쓸 수 있는 그룹 이름과 담당 교사.
 * - 학생 매칭: 학생ID 우선, 없으면 반+번호+이름이 모두 같을 때만 (이름만으로는 매칭하지 않음).
 */

const SHEET = '배정';
const H = { id: '학생ID', cls: '반', num: '번호', name: '이름', group: '그룹' } as const;

const sid = (s: MasterStudent) => s.studentId || s.id || '';
const sname = (s: MasterStudent) => String(s.nameKo || s.name || '').trim();
const norm = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');
const numKey = (v: unknown) => String(parseInt(String(v ?? '').replace(/[^0-9]/g, ''), 10) || '');

export async function downloadLevelGroupTemplate(opts: {
  grade: string;
  subjectLabel: string;
  students: MasterStudent[];
  groups: LevelGroup[];
  teacherName: (email: string) => string;
}) {
  const XLSX = await import('xlsx');
  const { grade, subjectLabel, students, groups, teacherName } = opts;
  const groupOf = new Map<string, string>();
  groups.forEach((g) => g.studentIds.forEach((id) => groupOf.set(id, g.name)));

  const rows = students.map((s) => [sid(s), Number(numKey(s.classNum)) || s.classNum || '', Number(numKey(s.studentNum)) || s.studentNum || '', sname(s), groupOf.get(sid(s)) || '']);
  const ws = XLSX.utils.aoa_to_sheet([[H.id, H.cls, H.num, H.name, H.group], ...rows]);
  ws['!cols'] = [{ wch: 24, hidden: false }, { wch: 6 }, { wch: 6 }, { wch: 14 }, { wch: 18 }];

  const groupWs = XLSX.utils.aoa_to_sheet([
    ['그룹 이름 (배정 시트의 그룹 칸에 그대로 입력)', '담당 교사', '현재 인원'],
    ...groups.map((g) => [g.name, g.teacherEmails.map(teacherName).join(', '), g.studentIds.length]),
  ]);
  groupWs['!cols'] = [{ wch: 36 }, { wch: 28 }, { wch: 10 }];

  const guideWs = XLSX.utils.aoa_to_sheet([
    [`${grade}학년 ${subjectLabel} 수준별 그룹 일괄 배정 안내`],
    [''],
    ['1. [배정] 시트의 [그룹] 칸에 [그룹 목록] 시트의 그룹 이름을 그대로 입력하세요.'],
    ['2. 그룹 칸을 비우면 미배정으로 바뀝니다.'],
    ['3. 학생ID·반·번호·이름은 고치지 마세요. 학생ID로 학생을 찾습니다 (ID가 없으면 반+번호+이름이 모두 같아야 합니다).'],
    ['4. 새 그룹은 화면에서 먼저 만든 뒤 템플릿을 다시 내려받으세요. 목록에 없는 그룹 이름은 반영되지 않습니다.'],
  ]);
  guideWs['!cols'] = [{ wch: 100 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, SHEET);
  XLSX.utils.book_append_sheet(wb, groupWs, '그룹 목록');
  XLSX.utils.book_append_sheet(wb, guideWs, '작성 안내');
  XLSX.writeFile(wb, `${grade}학년_${subjectLabel}_수준별그룹_배정.xlsx`);
}

export interface LevelGroupImportResult {
  assignments: Map<string, string | null>; // 학생ID → 그룹ID (null = 미배정)
  changed: number;
  assigned: number;
  cleared: number;
  errors: string[];
}

export async function parseLevelGroupTemplate(file: File, students: MasterStudent[], groups: LevelGroup[]): Promise<LevelGroupImportResult> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[SHEET] || wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new Error('엑셀에서 시트를 찾지 못했습니다.');
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  const headerIdx = aoa.findIndex((r) => (r as unknown[]).some((c) => norm(c) === H.group));
  if (headerIdx < 0) throw new Error(`'${H.group}' 열이 있는 머리글 행을 찾지 못했습니다. 이 화면에서 내려받은 템플릿을 사용해 주세요.`);
  const header = (aoa[headerIdx] as unknown[]).map(norm);
  const col = (h: string) => header.indexOf(h);
  const [cId, cCls, cNum, cName, cGroup] = [col(H.id), col(H.cls), col(H.num), col(H.name), col(H.group)];

  const byId = new Map(students.map((s) => [sid(s), s]));
  const byKey = new Map<string, MasterStudent>();
  students.forEach((s) => byKey.set(`${numKey(s.classNum)}_${numKey(s.studentNum)}_${sname(s)}`, s));
  const groupByName = new Map(groups.map((g) => [norm(g.name), g]));
  const current = new Map<string, string>();
  groups.forEach((g) => g.studentIds.forEach((id) => current.set(id, g.id)));

  const result: LevelGroupImportResult = { assignments: new Map(), changed: 0, assigned: 0, cleared: 0, errors: [] };
  aoa.slice(headerIdx + 1).forEach((raw, i) => {
    const r = raw as unknown[];
    const line = headerIdx + i + 2;
    const id = cId >= 0 ? norm(r[cId]) : '';
    const name = cName >= 0 ? norm(r[cName]) : '';
    if (!id && !name) return; // 빈 행
    let s = id ? byId.get(id) : undefined;
    if (!s && cCls >= 0 && cNum >= 0 && name) s = byKey.get(`${numKey(r[cCls])}_${numKey(r[cNum])}_${name}`);
    if (!s) {
      result.errors.push(`${line}행 ${name || id}: 이 학년 학생을 찾지 못했습니다.`);
      return;
    }
    const gName = norm(r[cGroup]);
    let gid: string | null = null;
    if (gName) {
      const g = groupByName.get(gName);
      if (!g) {
        result.errors.push(`${line}행 ${sname(s)}: '${gName}' 그룹이 없습니다.`);
        return;
      }
      gid = g.id;
    }
    const key = sid(s);
    if (result.assignments.has(key)) {
      result.errors.push(`${line}행 ${sname(s)}: 같은 학생이 두 번 나옵니다 (뒤의 값 무시).`);
      return;
    }
    result.assignments.set(key, gid);
    if ((current.get(key) || null) !== gid) {
      result.changed++;
      if (gid) result.assigned++;
      else result.cleared++;
    }
  });
  return result;
}
