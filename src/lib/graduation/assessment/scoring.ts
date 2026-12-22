import type {
  AssessmentRules,
  BehaviorGrade,
  CategoryKey,
  StudentAssessmentInput,
  StudentAssessmentResult,
  SubjectResult,
} from './types';
import { deductionScopeOf, OFFICER_ROLES, TIEBREAK_ORDER } from './defaultRules';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

/** 봉사 시간 → 점수 ('N시간 초과' 경계, 15.5시간은 15시간 초과로 본다) */
export function volunteerPoints(hours: number, rules: AssessmentRules['volunteer']): number {
  const step = rules.overHours.filter((t) => hours > t).length;
  const p = rules.points[Math.min(step, rules.points.length - 1)] ?? 0;
  return Math.min(p, rules.max);
}

/** 재학 연수 → 점수 (중도 전입도 그해를 1년으로 본다 — 입력 단계에서 올림) */
export function enrollmentPoints(years: number, pointsByYears: number[]): number {
  if (years < 1 || pointsByYears.length === 0) return 0;
  return pointsByYears[Math.min(Math.ceil(years), pointsByYears.length) - 1] ?? 0;
}

/** 한 과목 수행평가 평균 (입력된 칸만) */
export function subjectAverage(
  s1: (number | null)[] | undefined,
  s2: (number | null)[] | undefined,
  averaging: AssessmentRules['evaluation']['averaging']
): number | null {
  const a = (s1 || []).filter(isNum);
  const b = (s2 || []).filter(isNum);
  if (averaging === 'allItems') return avg([...a, ...b]);
  const semesterAvgs = [avg(a), avg(b)].filter(isNum);
  return avg(semesterAvgs);
}

/** 그 학년 때 받은 것으로 직접 입력한 감점 (6학년은 deductions, 그 전은 earlierDeductions) */
export const typedDeductions = (input: StudentAssessmentInput, grade: number) =>
  (grade === 6 ? input.deductions : input.earlierDeductions?.[String(grade)]) || {};

/** 한 학년의 감점 횟수 = 직접 입력 + (통학버스 서면경고면) 그 학년에 발급된 지도요청서 수 */
export function deductionCount(input: StudentAssessmentInput, key: string, grade: number, busNotices: Record<string, number>): number {
  const typed = typedDeductions(input, grade)[key];
  return (isNum(typed) ? typed : 0) + (key === 'busWarning' ? busNotices[String(grade)] || 0 : 0);
}

/** 배점표의 반영 기간에 든 학년의 감점만 모은 계산용 입력 (저장값은 바꾸지 않는다) */
export function withScopedDeductions(input: StudentAssessmentInput, rules: AssessmentRules, busNotices: Record<string, number> = {}): StudentAssessmentInput {
  const { grades } = deductionScopeOf(rules.behavior.deductionScope);
  const deductions = Object.fromEntries(
    rules.behavior.deductions.map((d) => [d.key, grades.reduce((sum, g) => sum + deductionCount(input, d.key, g, busNotices), 0)])
  );
  return { ...input, deductions };
}

export function computeStudentAssessment(
  input: StudentAssessmentInput | undefined,
  rules: AssessmentRules
): StudentAssessmentResult {
  const s = input || {};
  const missing: string[] = [];

  // 1. 공로 — 임원 이력이 없으면 0점이 정상이므로 미입력으로 보지 않는다
  const officerRaw = OFFICER_ROLES.reduce((sum, r) => {
    const c = s.officerCounts?.[r.key];
    return sum + (isNum(c) ? c * (rules.officer.points[r.key] || 0) : 0);
  }, 0);
  const officer = Math.min(officerRaw, rules.officer.max);

  // 2. 봉사
  // 교내(시스템) 시간 + 전입 전 학교 등 추가 시간
  let volunteer = 0;
  if (isNum(s.volunteerHours) || isNum(s.volunteerExtraHours)) {
    const hours = (isNum(s.volunteerHours) ? s.volunteerHours : 0) + (isNum(s.volunteerExtraHours) ? s.volunteerExtraHours : 0);
    volunteer = volunteerPoints(hours, rules.volunteer);
  } else missing.push('봉사 시간');

  // 3. 수상 — 0개도 입력값이므로 빈칸이면 0점
  const award = Math.min((isNum(s.awardCount) ? s.awardCount : 0) * rules.award.perAward, rules.award.max);

  // 4. 평가
  const ev = rules.evaluation;
  const subjects: SubjectResult[] = ev.subjects.map((sub) => {
    const scores = s.subjects?.[sub.key];
    const average = subjectAverage(scores?.s1, scores?.s2, ev.averaging);
    if (average === null) missing.push(`${sub.label} 평가`);
    const score = average === null || ev.scaleMax <= 0 ? 0 : clamp((average / ev.scaleMax) * sub.weight, 0, sub.weight);
    return { key: sub.key, label: sub.label, average, score };
  });

  let vietLevelPoints = 0;
  if (ev.subjects.some((x) => x.key === 'vietnamese')) {
    const lv = ev.vietLevels.find((l) => l.label === s.vietLevel);
    if (lv) vietLevelPoints = lv.points;
    else missing.push('베트남어 레벨');
  }

  let papsPoints = 0;
  if (isNum(s.papsHighCount)) papsPoints = s.papsHighCount >= ev.paps.minHighEvents ? ev.paps.high : ev.paps.low;
  else missing.push('팝스');

  const evaluation = subjects.reduce((a, x) => a + x.score, 0) + vietLevelPoints + papsPoints;

  // 5. 재학 연수
  let enrollment = 0;
  if (isNum(s.enrollmentYears)) enrollment = enrollmentPoints(s.enrollmentYears, rules.enrollment.pointsByYears);
  else missing.push('재학 연수');

  // 6. 행동발달 — 감점 후 최저 점수
  const bh = rules.behavior;
  const behaviorBase = s.behaviorGrade ? bh.points[s.behaviorGrade as BehaviorGrade] ?? 0 : 0;
  if (!s.behaviorGrade) missing.push('행동발달');
  const deductionTotal = bh.deductions.reduce((sum, d) => {
    const c = s.deductions?.[d.key];
    if (!isNum(c) || c <= 0) return sum;
    return sum + d.points * (d.repeatable ? c : 1);
  }, 0);
  const behavior = s.behaviorGrade ? Math.max(bh.min, behaviorBase - deductionTotal) : 0;

  const categories: Record<CategoryKey, number> = { officer, volunteer, award, enrollment, evaluation, behavior };
  const nonEvaluationTotal = officer + volunteer + award + enrollment + behavior;
  return {
    categories,
    subjects,
    vietLevelPoints,
    papsPoints,
    behaviorBase,
    deductionTotal,
    evaluationTotal: evaluation,
    nonEvaluationTotal,
    total: evaluation + nonEvaluationTotal,
    missing,
  };
}

/** 배점표에서 받을 수 있는 영역별 최대 점수와 총점(만점) */
export function maxScores(rules: AssessmentRules) {
  const top = (list: number[]) => (list.length ? Math.max(0, ...list) : 0);
  const ev = rules.evaluation;
  const vietLevel = ev.subjects.some((x) => x.key === 'vietnamese') ? top(ev.vietLevels.map((l) => l.points)) : 0;
  const paps = top([ev.paps.high, ev.paps.low]);
  const categories: Record<CategoryKey, number> = {
    officer: rules.officer.max,
    volunteer: Math.min(top(rules.volunteer.points), rules.volunteer.max),
    award: rules.award.max,
    enrollment: top(rules.enrollment.pointsByYears),
    evaluation: ev.subjects.reduce((a, s) => a + s.weight, 0) + vietLevel + paps,
    behavior: top(Object.values(rules.behavior.points)),
  };
  const total = Object.values(categories).reduce((a, b) => a + b, 0);
  return { categories, vietLevel, paps, nonEvaluation: total - categories.evaluation, total };
}

const EPS = 1e-6;

/** a가 b보다 앞서면 음수 — 총점 → 동점자 처리 순서 */
export function compareResults(a: StudentAssessmentResult, b: StudentAssessmentResult): number {
  if (Math.abs(a.total - b.total) > EPS) return b.total - a.total;
  for (const key of TIEBREAK_ORDER) {
    const d = b.categories[key] - a.categories[key];
    if (Math.abs(d) > EPS) return d;
  }
  return 0;
}

/**
 * 순위 매기기 — 총점과 동점자 처리 항목까지 모두 같을 때만 같은 등수 (1, 2, 2, 4 …)
 * 반환: id → 등수
 */
export function rankResults<T extends { id: string; result: StudentAssessmentResult }>(items: T[]): Record<string, number> {
  const sorted = [...items].sort((x, y) => compareResults(x.result, y.result));
  const ranks: Record<string, number> = {};
  sorted.forEach((item, i) => {
    const prev = sorted[i - 1];
    ranks[item.id] = prev && compareResults(prev.result, item.result) === 0 ? ranks[prev.id] : i + 1;
  });
  return ranks;
}

/** 학급 내 행동발달 상·중·하 목표 인원 (규정 비율, 반올림) */
export function behaviorTargetCounts(classSize: number, ratio: Record<BehaviorGrade, number>): Record<BehaviorGrade, number> {
  const hi = Math.round((classSize * ratio['상']) / 100);
  const lo = Math.round((classSize * ratio['하']) / 100);
  return { 상: hi, 하: lo, 중: Math.max(0, classSize - hi - lo) };
}

/** 소수 둘째 자리까지 표시 (불필요한 0 제거) */
export const fmtScore = (v: number) => String(Math.round(v * 100) / 100);
