import type { AssessmentRules, AwardDef, CategoryKey, OfficerRoleKey, DeductionScope } from './types';

/** 규정 제5조 1항 다목 4)사 — 6학년 팝스 4종목 (체육 기록 종목 이름) */
export const PAPS_RULE_EVENTS = ['왕복오래달리기', '앉아윗몸앞으로굽히기', '악력', '제자리 멀리뛰기'] as const;

/** 제5조 1항 가목 — 시상 순서 (인원은 위원회가 정함) */
export const DEFAULT_AWARDS: AwardDef[] = [
  { id: 'kis', name: 'KIS대상', kind: 'kis', count: 1 },
  { id: 'consul', name: '총영사상', kind: 'external', count: 1 },
  { id: 'chairman', name: '학교이사장상', kind: 'external', count: 1 },
  { id: 'council', name: '학교운영위원장상', kind: 'external', count: 1 },
  { id: 'parents', name: '학부모회장상', kind: 'external', count: 1 },
];

/** 제5조 2항 가목 3) — 특기상 부문 (공로는 전교 임원만) */
export const SPECIALTY_CATEGORIES: { label: string; desc: string; officerOnly?: boolean }[] = [
  { label: '정직', desc: '거짓 없이 진실만을 말하며 양심에 따라 행동하여 타인에게 깊은 신뢰를 주는 어린이' },
  { label: '봉사', desc: '착한 성품으로 나보다 남을 생각하며 행실을 바르게 하여 타의 모범이 되는 어린이' },
  { label: '개척', desc: '새로운 일에 도전하는 것을 두려워하지 않고 스스로 해결 방안을 찾아 앞장서는 어린이' },
  { label: '성실', desc: '평소 부지런한 태도로 자기 일에 충실하며 일인 일역 활동 등을 능동적으로 한 어린이' },
  { label: '창의', desc: '풍부한 상상력과 유연한 사고로 창의적인 아이디어를 바탕으로 문제를 해결하는 어린이' },
  { label: '예절', desc: '인사성이 바르고 공손한 말과 태도, 단정한 옷차림으로 기본생활 습관이 바른 어린이' },
  { label: '우정', desc: '단체 생활을 잘하며 교우 관계가 원만하여 급우들의 신임이 두터운 어린이' },
  { label: '문학', desc: '책읽기를 좋아하고 올바른 독서 습관이 형성되어 있으며 글쓰기 능력이 뛰어난 어린이' },
  { label: '탐구', desc: '수학 및 사회과 영역에 관심이 많고 사회 현상 및 과학 탐구 능력이 우수한 어린이' },
  { label: '문화 예술', desc: '체육, 미술, 음악 등 기능이 우수하고 예능 행사·예술 활동 실적이 우수한 어린이' },
  { label: '글로벌', desc: '영어와 베트남어 등 외국어에 흥미와 관심이 많으며 의사소통능력이 뛰어난 어린이' },
  { label: '존중', desc: '규칙과 질서를 잘 지키며 상대방을 배려하고 존중하는 태도가 바른 어린이' },
  { label: '공로', desc: '학교 발전을 위하여 대내외에 기여한 공로가 있다고 인정되는 어린이 (전교 임원)', officerOnly: true },
];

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
  award: { perAward: 1, max: 15, fromGrade: 3 },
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
    deductionScope: 'grade6',
    min: 0,
  },
};

/** 시작 학년 → '3~6학년' */
export const gradeRangeLabel = (from: number) => (from >= 6 ? '6학년' : `${from}~6학년`);

/** 감점 사유 반영 기간 선택지 */
export const DEDUCTION_SCOPES: { key: DeductionScope; label: string; grades: number[] }[] = [
  { key: 'grade6', label: '6학년만', grades: [6] },
  { key: 'grade56', label: '5·6학년', grades: [5, 6] },
  { key: 'all', label: '전체 재학기간 (1~6학년)', grades: [1, 2, 3, 4, 5, 6] },
];

export const deductionScopeOf = (scope?: DeductionScope) => DEDUCTION_SCOPES.find((s) => s.key === scope) || DEDUCTION_SCOPES[0];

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
