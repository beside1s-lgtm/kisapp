import type { KoreanSchoolClass, KoreanSchoolStudent } from '@/lib/types/koreanSchool';
import { sortClasses } from './rules';

export type KsStudentUpdate = { id: string; patch: Partial<KoreanSchoolStudent> };

/** 반 배정 대상: 확정(enrolled) 학생 */
export function placementTargets(students: KoreanSchoolStudent[]): KoreanSchoolStudent[] {
  return students.filter((s) => s.status === 'enrolled');
}

export interface KsClassBalance {
  total: number;
  male: number;
  female: number;
  caution: number;
  levels: Record<string, number>; // 상·중·하
}

export function emptyBalance(): KsClassBalance {
  return { total: 0, male: 0, female: 0, caution: 0, levels: {} };
}

/** 학급별 인원 구성 (인원·성별·요주의·수준) */
export function classBalances(students: KoreanSchoolStudent[], classes: KoreanSchoolClass[]): Map<string, KsClassBalance> {
  const map = new Map<string, KsClassBalance>();
  classes.forEach((c) => map.set(c.id, emptyBalance()));
  placementTargets(students).forEach((s) => {
    const b = s.classId ? map.get(s.classId) : undefined;
    if (b) bump(b, s);
  });
  return map;
}

/**
 * 미배정 확정 학생을 같은 강좌·학년 학급에 고르게 나눈다.
 * 요주의 학생을 먼저, 그다음 수준(상→중→하)별로 나누며
 * 인원이 적은 반 → 요주의가 적은 반 → 같은 수준이 적은 반 → 같은 성별이 적은 반 → 반 번호 순으로 고른다.
 */
export function autoAssignStudents(students: KoreanSchoolStudent[], classes: KoreanSchoolClass[]): { updates: KsStudentUpdate[]; noClass: KoreanSchoolStudent[] } {
  const classIds = new Set(classes.map((c) => c.id));
  const enrolled = placementTargets(students);
  const counts = classBalances(students, classes);

  const groups = new Map<string, KoreanSchoolClass[]>();
  sortClasses(classes).forEach((c) => {
    const key = `${c.course}|${c.grade}`;
    groups.set(key, [...(groups.get(key) || []), c]);
  });

  const levelOrder = (l?: string) => (l === '상' ? 0 : l === '중' ? 1 : l === '하' ? 2 : 3);
  const unassigned = enrolled
    .filter((s) => !s.classId || !classIds.has(s.classId))
    .sort((a, b) => Number(!!b.caution) - Number(!!a.caution)
      || levelOrder(a.level) - levelOrder(b.level)
      || String(a.gender || '').localeCompare(String(b.gender || ''))
      || a.name.localeCompare(b.name, 'ko'));

  const updates: KsStudentUpdate[] = [];
  const noClass: KoreanSchoolStudent[] = [];
  unassigned.forEach((s) => {
    const candidates = groups.get(`${s.course}|${s.grade}`);
    if (!candidates?.length) {
      noClass.push(s);
      return;
    }
    const n = (c: KoreanSchoolClass) => counts.get(c.id)!;
    const sameGender = (c: KoreanSchoolClass) => (s.gender === '남' ? n(c).male : s.gender === '여' ? n(c).female : 0);
    const sameLevel = (c: KoreanSchoolClass) => (s.level ? n(c).levels[s.level] || 0 : 0);
    const caution = (c: KoreanSchoolClass) => (s.caution ? n(c).caution : 0);
    const target = [...candidates].sort((a, b) =>
      n(a).total - n(b).total || caution(a) - caution(b) || sameLevel(a) - sameLevel(b) || sameGender(a) - sameGender(b))[0];
    bump(n(target), s);
    updates.push({ id: s.id, patch: { classId: target.id, number: null } });
  });
  return { updates, noClass };
}

/** 학급별 번호를 이름 가나다순으로 다시 매긴다 (바뀐 학생만 반환) */
export function renumberClasses(students: KoreanSchoolStudent[], classIds: string[], pending: KsStudentUpdate[] = []): KsStudentUpdate[] {
  const pendingById = new Map(pending.map((u) => [u.id, u.patch]));
  const merged = placementTargets(students).map((s) => ({ ...s, ...(pendingById.get(s.id) || {}) }));
  const updates: KsStudentUpdate[] = [];
  classIds.forEach((classId) => {
    merged
      .filter((s) => s.classId === classId)
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
      .forEach((s, i) => {
        const original = students.find((x) => x.id === s.id);
        if (original?.number !== i + 1 || original?.classId !== classId) updates.push({ id: s.id, patch: { classId, number: i + 1 } });
      });
  });
  return updates;
}

/** 배정 변경 + 번호 정리 결과를 학생별 1건으로 합친다 */
export function mergeUpdates(...lists: KsStudentUpdate[][]): KsStudentUpdate[] {
  const map = new Map<string, Partial<KoreanSchoolStudent>>();
  lists.flat().forEach((u) => map.set(u.id, { ...(map.get(u.id) || {}), ...u.patch }));
  return Array.from(map, ([id, patch]) => ({ id, patch }));
}

function bump(n: KsClassBalance, s: Pick<KoreanSchoolStudent, 'gender' | 'caution' | 'level'>) {
  n.total += 1;
  if (s.gender === '남') n.male += 1;
  if (s.gender === '여') n.female += 1;
  if (s.caution) n.caution += 1;
  if (s.level) n.levels[s.level] = (n.levels[s.level] || 0) + 1;
}
