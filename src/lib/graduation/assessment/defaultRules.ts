import type { AssessmentRules, CategoryKey, OfficerRoleKey } from './types';

/** 규정 제5조 1항 다목 4)사 — 6학년 팝스 4종목 (체육 기록 종목 이름) */
export const PAPS_RULE_EVENTS = ['왕복오래달리기', '앉아윗몸앞으로굽히기', '악력', '제자리 멀리뛰기'] as const;

/** 2026학년도 초등 졸업사정위원회 시상 규정(2026. 3. 18.) 기준 기본값 */
export const DEFAULT_ASSESSMENT_RULES: AssessmentRules = {
  officer: {
    points: { classVice: 1, classPresident: 4, schoolVice: 7, schoolPresident: 10 },
    max: 20,
  },
  volunteer: {
    overHours: [15, 30, 45, 60],
    points: [3, 6, 9, 12, 15],
    max: 15,
    minGrade: 3,
  },
  award: { perAward: 1, max: 15 },
  evaluation: {
    subjects: [
      { key: 'korean', label: '국어', weight: 10, itemCounts: [3, 3] },
      { key: 'math', label: '수학', weight: 10, itemCounts: [3, 3] },
      { key: 'english', label: '영어(RH)', weight: 5, itemCounts: [4, 3] },
      { key: 'vietnamese', label: '베트남어', weight: 2.5, itemCounts: [4, 4] },
    ],
    scaleMax: 3,
    averaging: 'perSemester',
    vietLevels: [
      { label: 'A', points: 0.5 },
      { label: 'B', points: 1 },
      { label: 'C', points: 1.5 },
      { label: 'D', points: 2 },
      { label: 'E', points: 2.5 },
    ],
    vietGroupLevels: {},
    paps: { events: [...PAPS_RULE_EVENTS], minHighEvents: 2, high: 5, low: 4 },
  },
  enrollment: { pointsByYears: [0, 1, 2, 3, 4, 5] },
  behavior: {
    points: { 상: 10, 중: 8, 하: 6 },
    ratio: { 상: 30, 중: 50, 하: 20 },
    deductions: [
      { key: 'schoolViolence', label: '학교폭력 서면 사과 이상 처분', points: 6, repeatable: false },
      { key: 'discipline', label: '교권보호·선도위원회 교내 봉사 이상 처분', points: 6, repeatable: false },
      { key: 'busWarning', label: '통학버스 등 서면경고 (회별)', points: 3, repeatable: true },
      { key: 'guidance', label: '생활지도 심각한 문제 (담임 종합 판단)', points: 3, repeatable: false },
    ],
    min: 0,
  },
};

export const OFFICER_ROLES: { key: OfficerRoleKey; label: string }[] = [
  { key: 'classVice', label: '학급부회장' },
  { key: 'classPresident', label: '학급회장' },
  { key: 'schoolVice', label: '전교부회장' },
  { key: 'schoolPresident', label: '전교회장' },
];

export const CATEGORY_LABELS: Record<CategoryKey, string> = {
  officer: '공로',
  volunteer: '봉사',
  award: '수상',
  enrollment: '재학 연수',
  evaluation: '평가',
  behavior: '행동발달',
};

/** 동점자 처리 순서 (규정 제5조 1항 다목 7호) */
export const TIEBREAK_ORDER: CategoryKey[] = ['officer', 'volunteer', 'award', 'enrollment', 'evaluation', 'behavior'];

/** 저장된 규정에 빠진 키가 있으면 기본값으로 채운다 (옛 문서·부분 저장 대비) */
export function normalizeRules(saved?: Partial<AssessmentRules> | null): AssessmentRules {
  const d = DEFAULT_ASSESSMENT_RULES;
  if (!saved) return JSON.parse(JSON.stringify(d)) as AssessmentRules;
  return {
    officer: { ...d.officer, ...saved.officer, points: { ...d.officer.points, ...saved.officer?.points } },
    volunteer: { ...d.volunteer, ...saved.volunteer },
    award: { ...d.award, ...saved.award },
    evaluation: {
      ...d.evaluation,
      ...saved.evaluation,
      subjects: saved.evaluation?.subjects?.length ? saved.evaluation.subjects : d.evaluation.subjects,
      vietLevels: saved.evaluation?.vietLevels?.length ? saved.evaluation.vietLevels : d.evaluation.vietLevels,
      vietGroupLevels: { ...saved.evaluation?.vietGroupLevels },
      paps: {
        ...d.evaluation.paps,
        ...saved.evaluation?.paps,
        events: saved.evaluation?.paps?.events?.length ? saved.evaluation.paps.events : d.evaluation.paps.events,
      },
    },
    enrollment: {
      pointsByYears: saved.enrollment?.pointsByYears?.length ? saved.enrollment.pointsByYears : d.enrollment.pointsByYears,
    },
    behavior: {
      ...d.behavior,
      ...saved.behavior,
      points: { ...d.behavior.points, ...saved.behavior?.points },
      ratio: { ...d.behavior.ratio, ...saved.behavior?.ratio },
      deductions: saved.behavior?.deductions?.length ? saved.behavior.deductions : d.behavior.deductions,
    },
  };
}

/** 기본 산정 마감일: 해당 학년도 11월 30일 */
export const defaultDeadline = (academicYear: number) => `${academicYear}-11-30`;
