import type { UserProfile } from '@/lib/types';
import { gradeKey, newLevelGroupId, newLevelSubjectKey, type LevelGroup, type LevelSubjectDef } from '@/lib/services/levelGroupService';

/**
 * 수준별 수업 그룹 일괄 등록 엑셀 템플릿 (전 학년·전 과목)
 * - [그룹] 시트: 학년 · 과목 · 그룹 이름 · 담당 교사 (현재 그룹이 미리 채워짐). 한 행 = 그룹 하나.
 *   담당 교사는 이름 또는 이메일, 여러 명은 쉼표(,)로 구분.
 * - [교직원 목록] · [과목 목록] · [작성 안내] 시트 포함.
 * - 올리기: 학년+과목+그룹 이름이 같은 그룹은 담당 교사를 엑셀 값으로 바꾸고, 없으면 새로 만든다.
 *   엑셀에 없는 기존 그룹은 지우지 않는다 (학생 배정 보호). 처음 보는 과목 이름은 새 과목으로 추가한다.
 */

const SHEET = '그룹';
const H = { grade: '학년', subject: '과목', name: '그룹 이름', teachers: '담당 교사' } as const;

const norm = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');
const lc = (v: unknown) => norm(v).toLowerCase();

export async function downloadLevelGroupSetupTemplate(opts: { groups: LevelGroup[]; subjects: LevelSubjectDef[]; users: UserProfile[] }) {
  const XLSX = await import('xlsx');
  const { groups, subjects, users } = opts;
  const subjectLabel = (k: string) => subjects.find((s) => s.key === k)?.label || k;
  const subjectOrder = (k: string) => {
    const i = subjects.findIndex((s) => s.key === k);
    return i < 0 ? 99 : i;
  };
  const nameOf = (email: string) => users.find((u) => lc(u.email) === email)?.name || email;

  const sorted = [...groups].sort(
    (a, b) => Number(a.grade) - Number(b.grade) || subjectOrder(a.subject) - subjectOrder(b.subject) || a.order - b.order || a.name.localeCompare(b.name, 'ko')
  );
  const rows = sorted.map((g) => [Number(g.grade) || g.grade, subjectLabel(g.subject), g.name, g.teacherEmails.map(nameOf).join(', ')]);
  // 비어 있으면 작성 예시 한 줄
  if (rows.length === 0) rows.push([5, subjects[0]?.label || '영어', 'A반(상)', '']);

  const ws = XLSX.utils.aoa_to_sheet([[H.grade, H.subject, H.name, H.teachers], ...rows]);
  ws['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 18 }, { wch: 40 }];

  const staff = [...users]
    .filter((u) => !!u.email)
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ko'))
    .map((u) => [u.name || '', lc(u.email), (u as any).role || '', (u as any).department || '']);
  const staffWs = XLSX.utils.aoa_to_sheet([['이름', '이메일', '직책', '부서'], ...staff]);
  staffWs['!cols'] = [{ wch: 12 }, { wch: 30 }, { wch: 10 }, { wch: 14 }];

  const subjectWs = XLSX.utils.aoa_to_sheet([['과목 (그룹 시트의 과목 칸에 그대로 입력)'], ...subjects.map((s) => [s.label])]);
  subjectWs['!cols'] = [{ wch: 40 }];

  const guideWs = XLSX.utils.aoa_to_sheet([
    ['수준별 수업 그룹 일괄 등록 안내'],
    [''],
    ['1. [그룹] 시트 한 행이 그룹 하나입니다. 학년(숫자) · 과목 · 그룹 이름 · 담당 교사를 입력하세요.'],
    ['2. 담당 교사는 [교직원 목록]의 이름 또는 이메일로 입력하고, 여러 명이면 쉼표(,)로 구분하세요. 동명이인은 이메일로 입력해야 합니다.'],
    ['3. 학년·과목·그룹 이름이 같은 그룹이 이미 있으면 담당 교사만 엑셀 값으로 바뀝니다. 없으면 새 그룹이 만들어집니다.'],
    ['4. 엑셀에서 행을 지워도 기존 그룹은 지워지지 않습니다 (학생 배정 보호). 그룹 삭제는 화면에서 하세요.'],
    ['5. [과목 목록]에 없는 과목 이름을 쓰면 새 과목으로 추가됩니다.'],
    ['6. 학생 배정은 학년·과목을 고른 뒤 [학생 배정]의 템플릿으로 따로 올립니다.'],
  ]);
  guideWs['!cols'] = [{ wch: 110 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, SHEET);
  XLSX.utils.book_append_sheet(wb, staffWs, '교직원 목록');
  XLSX.utils.book_append_sheet(wb, subjectWs, '과목 목록');
  XLSX.utils.book_append_sheet(wb, guideWs, '작성 안내');
  XLSX.writeFile(wb, '수준별수업그룹_일괄등록.xlsx');
}

export interface LevelGroupSetupResult {
  groups: LevelGroup[]; // 반영 후 전체 그룹
  subjects: LevelSubjectDef[]; // 반영 후 과목 (새 과목 포함)
  created: { grade: string; subject: string; name: string; teachers: string[] }[];
  updated: { grade: string; subject: string; name: string; teachers: string[] }[];
  newSubjects: string[];
  noTeacher: number;
  errors: string[];
}

export async function parseLevelGroupSetupTemplate(
  file: File,
  current: { groups: LevelGroup[]; subjects: LevelSubjectDef[]; users: UserProfile[] }
): Promise<LevelGroupSetupResult> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[SHEET] || wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new Error('엑셀에서 시트를 찾지 못했습니다.');
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  const headerIdx = aoa.findIndex((r) => (r as unknown[]).some((c) => norm(c) === H.name));
  if (headerIdx < 0) throw new Error(`'${H.name}' 열이 있는 머리글 행을 찾지 못했습니다. 이 화면에서 내려받은 템플릿을 사용해 주세요.`);
  const header = (aoa[headerIdx] as unknown[]).map(norm);
  const [cGrade, cSubject, cName, cTeachers] = [H.grade, H.subject, H.name, H.teachers].map((h) => header.indexOf(h));
  if (cGrade < 0 || cSubject < 0) throw new Error(`'${H.grade}'·'${H.subject}' 열을 찾지 못했습니다.`);

  // 교사 찾기: 이메일 → 이름 (동명이인이면 오류)
  const byEmail = new Map<string, UserProfile>();
  const byName = new Map<string, UserProfile[]>();
  current.users.forEach((u) => {
    if (!u.email) return;
    byEmail.set(lc(u.email), u);
    const n = norm(u.name);
    if (n) byName.set(n, [...(byName.get(n) || []), u]);
  });

  const subjects = [...current.subjects];
  const groups = current.groups.map((g) => ({ ...g, teacherEmails: [...g.teacherEmails], studentIds: [...g.studentIds] }));
  const result: LevelGroupSetupResult = { groups, subjects, created: [], updated: [], newSubjects: [], noTeacher: 0, errors: [] };
  const seen = new Set<string>();

  aoa.slice(headerIdx + 1).forEach((raw, i) => {
    const r = raw as unknown[];
    const line = headerIdx + i + 2;
    const name = norm(r[cName]);
    const subjectText = norm(r[cSubject]);
    const gradeText = norm(r[cGrade]);
    if (!name && !subjectText && !gradeText) return; // 빈 행
    const grade = gradeKey(gradeText);
    if (!grade || Number(grade) < 1 || Number(grade) > 6) {
      result.errors.push(`${line}행: 학년 '${gradeText}'을(를) 알 수 없습니다 (1~6).`);
      return;
    }
    if (!subjectText) {
      result.errors.push(`${line}행: 과목이 비어 있습니다.`);
      return;
    }
    if (!name) {
      result.errors.push(`${line}행: 그룹 이름이 비어 있습니다.`);
      return;
    }

    let subject = subjects.find((s) => norm(s.label) === subjectText || s.key === subjectText);
    if (!subject) {
      subject = { key: newLevelSubjectKey() + subjects.length, label: subjectText };
      subjects.push(subject);
      result.newSubjects.push(subjectText);
    }

    const dupKey = `${grade}|${subject.key}|${name}`;
    if (seen.has(dupKey)) {
      result.errors.push(`${line}행: ${grade}학년 ${subject.label} '${name}'이(가) 두 번 나옵니다 (뒤의 행 무시).`);
      return;
    }
    seen.add(dupKey);

    const emails: string[] = [];
    const tokens = cTeachers >= 0 ? norm(r[cTeachers]).split(/[,，;/\n]+/).map(norm).filter(Boolean) : [];
    for (const t of tokens) {
      const u = byEmail.get(lc(t));
      if (u) {
        emails.push(lc(u.email));
        continue;
      }
      const list = byName.get(t) || [];
      if (list.length === 1) emails.push(lc(list[0].email));
      else if (list.length > 1) result.errors.push(`${line}행 ${name}: '${t}' 동명이인이 있어 이메일로 입력해야 합니다 (이 교사는 빠짐).`);
      else result.errors.push(`${line}행 ${name}: 교직원 '${t}'을(를) 찾지 못했습니다 (이 교사는 빠짐).`);
    }
    const teacherEmails = Array.from(new Set(emails));
    if (teacherEmails.length === 0) result.noTeacher++;

    const existing = groups.find((g) => g.grade === grade && g.subject === subject!.key && norm(g.name) === name);
    if (existing) {
      const same = existing.teacherEmails.length === teacherEmails.length && existing.teacherEmails.every((e) => teacherEmails.includes(e));
      if (!same) {
        existing.teacherEmails = teacherEmails;
        result.updated.push({ grade, subject: subject.label, name, teachers: teacherEmails });
      }
    } else {
      const order = groups.filter((g) => g.grade === grade && g.subject === subject!.key).length;
      groups.push({ id: newLevelGroupId(), subject: subject.key, grade, name, teacherEmails, studentIds: [], order });
      result.created.push({ grade, subject: subject.label, name, teachers: teacherEmails });
    }
  });
  return result;
}
