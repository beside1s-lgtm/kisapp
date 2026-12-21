import type { AwardDef, SpecialtyAward } from './types';
import { SPECIALTY_CATEGORIES } from './defaultRules';

/**
 * 졸업사정 3단계 — 시상 배정 순수 로직
 *
 * KIS대상·대외상 (규정 제5조 1항)
 * - 목록 순서(KIS대상 → 총영사상 → …)대로 높은 등위 학생에게 차례로 수여한다.
 * - KIS대상과 대외상은 중복 수상할 수 없다(제4조 1항) → 한 학생은 한 상만.
 * - 위원회가 수상자를 지정한 상(외부기관 지정·특정 학생 대상)은 먼저 배정하고,
 *   지정된 학생은 순위 배정에서 빠져 차순위 학생이 상을 받는다(제5조 1항 나목 6·9호).
 * - 전출 예정 학생은 순위에서 빠져 있다(나목 7호) — 지정도 할 수 없다.
 */

export interface RankedStudent {
  id: string;
  gradeRank: number; // 0 = 순위 없음(전출 예정)
  transferring: boolean;
  /** 미입력 항목이 있어 순위가 바뀔 수 있음 */
  incomplete: boolean;
}

export interface AwardAssignment {
  awardId: string;
  awardName: string;
  kind: AwardDef['kind'];
  studentId: string;
  gradeRank: number;
  designated: boolean;
}

export interface AwardAllocation {
  assignments: AwardAssignment[];
  perAward: { award: AwardDef; studentIds: string[]; shortage: number }[];
  /** 같은 등위(총점·동점자 기준까지 모두 같음)인데 서로 다른 상 또는 수상/미수상으로 갈린 학생들 — 위원회 심의 필요 */
  tieGroups: { gradeRank: number; studentIds: string[] }[];
  /** 수상(순위 배정) 학생 중 미입력 항목이 있는 학생 */
  incompleteWinners: string[];
  /** 지정 오류: 전출 예정·없는 학생·두 상에 지정 */
  designationErrors: { awardId: string; studentId: string; reason: string }[];
}

export function allocateAwards(rows: RankedStudent[], awards: AwardDef[]): AwardAllocation {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const used = new Map<string, string>(); // studentId → awardId
  const designationErrors: AwardAllocation['designationErrors'] = [];
  const designatedOf = new Map<string, string[]>();

  // 1) 지정 수상자 먼저
  awards.forEach((a) => {
    const ok: string[] = [];
    (a.designatedIds || []).forEach((sid) => {
      const r = byId.get(sid);
      if (!r) return designationErrors.push({ awardId: a.id, studentId: sid, reason: '졸업 대상 명단에 없는 학생' });
      if (r.transferring) return designationErrors.push({ awardId: a.id, studentId: sid, reason: '전출 예정 학생' });
      if (used.has(sid)) return designationErrors.push({ awardId: a.id, studentId: sid, reason: '다른 상에 이미 지정됨(중복 수상 불가)' });
      if (ok.length >= Math.max(0, a.count)) return designationErrors.push({ awardId: a.id, studentId: sid, reason: '시상 인원보다 많이 지정됨' });
      used.set(sid, a.id);
      ok.push(sid);
    });
    designatedOf.set(a.id, ok);
  });

  // 2) 남은 자리는 순위대로 (전출·지정 학생 제외)
  const pool = rows
    .filter((r) => !r.transferring && r.gradeRank > 0 && !used.has(r.id))
    .sort((a, b) => a.gradeRank - b.gradeRank || a.id.localeCompare(b.id));
  let cursor = 0;
  const assignments: AwardAssignment[] = [];
  const perAward: AwardAllocation['perAward'] = [];
  awards.forEach((a) => {
    const ids: string[] = [];
    (designatedOf.get(a.id) || []).forEach((sid) => {
      ids.push(sid);
      assignments.push({ awardId: a.id, awardName: a.name, kind: a.kind, studentId: sid, gradeRank: byId.get(sid)!.gradeRank, designated: true });
    });
    while (ids.length < Math.max(0, a.count) && cursor < pool.length) {
      const r = pool[cursor++];
      ids.push(r.id);
      used.set(r.id, a.id);
      assignments.push({ awardId: a.id, awardName: a.name, kind: a.kind, studentId: r.id, gradeRank: r.gradeRank, designated: false });
    }
    perAward.push({ award: a, studentIds: ids, shortage: Math.max(0, a.count - ids.length) });
  });

  // 3) 같은 등위가 서로 다른 결과로 갈린 경우 (순위 배정 학생 + 바로 다음 미수상 학생)
  const ranked = assignments.filter((x) => !x.designated);
  const outcome = new Map(ranked.map((x) => [x.studentId, x.awardId]));
  const tieGroups: AwardAllocation['tieGroups'] = [];
  const consideredRanks = new Set(ranked.map((x) => x.gradeRank));
  consideredRanks.forEach((rank) => {
    const same = pool.filter((r) => r.gradeRank === rank);
    if (same.length < 2) return;
    const outcomes = new Set(same.map((r) => outcome.get(r.id) || '-'));
    if (outcomes.size > 1) tieGroups.push({ gradeRank: rank, studentIds: same.map((r) => r.id) });
  });

  const incompleteWinners = ranked.filter((x) => byId.get(x.studentId)?.incomplete).map((x) => x.studentId);
  return { assignments, perAward, tieGroups, incompleteWinners, designationErrors };
}

/** 특기상 점검 — 미입력 · 공로 부문 자격(전교 임원) · 목록에 없는 부문 */
export function specialtyIssues(
  rows: { id: string; transferring: boolean; schoolOfficer: boolean }[],
  specialties: Record<string, SpecialtyAward> | undefined
) {
  const labels = new Set(SPECIALTY_CATEGORIES.map((c) => c.label));
  const officerOnly = new Set(SPECIALTY_CATEGORIES.filter((c) => c.officerOnly).map((c) => c.label));
  const missing: string[] = [];
  const notOfficer: string[] = [];
  const unknown: string[] = [];
  const counts: Record<string, number> = {};
  rows.forEach((r) => {
    if (r.transferring) return;
    const cat = specialties?.[r.id]?.category;
    if (!cat) return missing.push(r.id);
    counts[cat] = (counts[cat] || 0) + 1;
    if (!labels.has(cat)) unknown.push(r.id);
    if (officerOnly.has(cat) && !r.schoolOfficer) notOfficer.push(r.id);
  });
  return { missing, notOfficer, unknown, counts };
}
