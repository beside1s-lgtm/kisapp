import { COUNCIL_ROLES, councilRoleLabel, type CouncilHistoryRecord, type CouncilMember, type CouncilRole, type CouncilTerm } from './types';

const gradeNum = (g: unknown) => String(g ?? '').replace(/[^0-9]/g, '');

/** 학기 구성 점검 — 직별 인원 초과, 한 학생 여러 직 */
export function validateCouncilMembers(members: CouncilMember[]): string[] {
  const errors: string[] = [];
  COUNCIL_ROLES.forEach((r) => {
    if (r.scope === 'school') {
      const n = members.filter((m) => m.role === r.key).length;
      if (n > r.max) errors.push(`${r.label}은(는) ${r.max}명까지입니다. (현재 ${n}명)`);
    } else {
      const byClass = new Map<string, number>();
      members.filter((m) => m.role === r.key).forEach((m) => {
        const k = `${gradeNum(m.grade)}-${m.classNum}`;
        byClass.set(k, (byClass.get(k) || 0) + 1);
      });
      byClass.forEach((n, k) => {
        if (n > r.max) errors.push(`${k}반 ${r.label}은(는) ${r.max}명까지입니다. (현재 ${n}명)`);
      });
    }
  });
  const seen = new Map<string, CouncilRole>();
  members.forEach((m) => {
    const prev = seen.get(m.studentId);
    if (prev && prev !== m.role) errors.push(`${m.name}(${gradeNum(m.grade)}-${m.classNum}) 학생이 ${councilRoleLabel(prev)}과 ${councilRoleLabel(m.role)}에 함께 들어 있습니다. 한 학기에 한 직만 맡을 수 있습니다.`);
    else if (prev) errors.push(`${m.name} 학생이 ${councilRoleLabel(m.role)}에 두 번 들어 있습니다.`);
    seen.set(m.studentId, m.role);
  });
  return errors;
}

/** 학생 1명의 이 학기 이력 */
export function historyRecordsOf(term: Pick<CouncilTerm, 'academicYear' | 'semester' | 'members'>, studentId: string): CouncilHistoryRecord[] {
  return term.members
    .filter((m) => m.studentId === studentId)
    .map((m) => ({ academicYear: term.academicYear, semester: term.semester, role: m.role, grade: gradeNum(m.grade), classNum: String(m.classNum) }));
}

/** 이 학기를 뺀 기존 이력 + 새 이력 (학년도·학기 순 정렬) */
export function mergeHistory(existing: CouncilHistoryRecord[] | undefined, term: Pick<CouncilTerm, 'academicYear' | 'semester'>, next: CouncilHistoryRecord[]) {
  const kept = (existing || []).filter((h) => !(h.academicYear === term.academicYear && h.semester === term.semester));
  return [...kept, ...next].sort((a, b) => a.academicYear - b.academicYear || a.semester - b.semester);
}

/** 모든 학기 기록에서 학생별 직별 횟수 (1학기 = 1회) — 졸업사정 공로 제안값 */
export function officerCountsByStudent(terms: CouncilTerm[]) {
  const out: Record<string, { counts: Partial<Record<CouncilRole, number>>; terms: string[] }> = {};
  terms.forEach((t) => {
    (t.members || []).forEach((m) => {
      if (!m.studentId) return;
      const cur = (out[m.studentId] ||= { counts: {}, terms: [] });
      cur.counts[m.role] = (cur.counts[m.role] || 0) + 1;
      cur.terms.push(`${t.academicYear}-${t.semester}학기 ${councilRoleLabel(m.role)}`);
    });
  });
  return out;
}
