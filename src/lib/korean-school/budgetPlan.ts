import type {
  KoreanSchoolBudget,
  KoreanSchoolBudgetExpense,
  KoreanSchoolBudgetPlan,
  KoreanSchoolClass,
  KoreanSchoolStudent,
  KsBudgetCategory,
} from '@/lib/types/koreanSchool';

/**
 * 한글학교 예산 편성·집행 계산 (순수 로직)
 * - 공통 항목: 편성액 그대로
 * - 학급별 항목: 학생 1인당 단가 × 학급 학생 수 → 학급마다 배분
 * - 사용액: 담당자 집행 내역 + 담임이 상신한 전자 검수조서 금액
 */

export const DEFAULT_KS_BUDGET_CATEGORIES: KsBudgetCategory[] = [
  { id: 'instructor', name: '강사비', kind: 'common', amount: 0, perStudent: 0 },
  { id: 'class_ops', name: '학급운영비', kind: 'per_class', amount: 0, perStudent: 0 },
  { id: 'textbook', name: '교재비', kind: 'common', amount: 0, perStudent: 0 },
  { id: 'supplies', name: '학습준비물비', kind: 'per_class', amount: 0, perStudent: 0 },
  { id: 'council', name: '협의회비', kind: 'common', amount: 0, perStudent: 0 },
  { id: 'common_ops', name: '공통운영비', kind: 'common', amount: 0, perStudent: 0 },
];

export const KS_BUDGET_KIND_LABELS = { common: '공통', per_class: '학급별' } as const;

export function emptyBudgetPlan(): KoreanSchoolBudgetPlan {
  return { totalAmount: 0, categories: DEFAULT_KS_BUDGET_CATEGORIES.map((c) => ({ ...c })), status: 'draft' };
}

export function normalizeBudgetPlan(raw: Partial<KoreanSchoolBudgetPlan> | null | undefined): KoreanSchoolBudgetPlan {
  if (!raw) return emptyBudgetPlan();
  return {
    ...raw,
    totalAmount: Number(raw.totalAmount) || 0,
    categories: (raw.categories?.length ? raw.categories : DEFAULT_KS_BUDGET_CATEGORIES).map((c) => ({
      ...c,
      amount: Number(c.amount) || 0,
      perStudent: Number(c.perStudent) || 0,
    })),
    status: raw.status === 'confirmed' ? 'confirmed' : 'draft',
  };
}

/** 학급별 확정(수강 확정) 학생 수 */
export function countStudentsByClass(classes: KoreanSchoolClass[], students: KoreanSchoolStudent[]): Record<string, number> {
  const out: Record<string, number> = {};
  classes.forEach((c) => { out[c.id] = 0; });
  students.forEach((s) => {
    if (s.status === 'enrolled' && s.classId && s.classId in out) out[s.classId]++;
  });
  return out;
}

export const sumCounts = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);

/** 항목 편성액 (학급별 항목은 단가 × 전체 학생 수) */
export function categoryPlanned(cat: KsBudgetCategory, counts: Record<string, number>): number {
  return cat.kind === 'per_class' ? Math.round(cat.perStudent * sumCounts(counts)) : Math.round(cat.amount);
}

export function planTotal(plan: KoreanSchoolBudgetPlan, counts: Record<string, number>): number {
  return plan.categories.reduce((s, c) => s + categoryPlanned(c, counts), 0);
}

/** 학급별 배분액: classId → { categoryId → 금액 } */
export function computeClassAllocations(plan: KoreanSchoolBudgetPlan, counts: Record<string, number>): Record<string, Record<string, number>> {
  const perClass = plan.categories.filter((c) => c.kind === 'per_class');
  const out: Record<string, Record<string, number>> = {};
  Object.entries(counts).forEach(([classId, n]) => {
    out[classId] = {};
    perClass.forEach((c) => { out[classId][c.id] = Math.round(c.perStudent * n); });
  });
  return out;
}

/** 확정 후 학생 수가 바뀐 학급 */
export function changedCountClasses(plan: KoreanSchoolBudgetPlan, counts: Record<string, number>): string[] {
  if (plan.status !== 'confirmed' || !plan.studentCounts) return [];
  const ids = new Set([...Object.keys(counts), ...Object.keys(plan.studentCounts)]);
  return [...ids].filter((id) => (plan.studentCounts?.[id] || 0) !== (counts[id] || 0));
}

/** 전자 검수조서 항목 (예전 연결분은 첫 학급별 항목으로) */
export function inspectionCategoryId(plan: KoreanSchoolBudgetPlan, categoryId?: string): string {
  if (categoryId && plan.categories.some((c) => c.id === categoryId)) return categoryId;
  return plan.categories.find((c) => c.kind === 'per_class')?.id || plan.categories[0]?.id || 'class_ops';
}

export interface KsSpendRow {
  categoryId: string;
  classId: string | null;
  amount: number;
}

/** 사용액 원천 목록 (집행 내역 + 전자 검수조서) */
export function collectSpends(plan: KoreanSchoolBudgetPlan, budgets: KoreanSchoolBudget[], expenses: KoreanSchoolBudgetExpense[]): KsSpendRow[] {
  const rows: KsSpendRow[] = expenses.map((e) => ({ categoryId: e.categoryId, classId: e.classId || null, amount: Number(e.amount) || 0 }));
  budgets.forEach((b) => {
    b.inspectionDocs.forEach((d) => rows.push({
      categoryId: inspectionCategoryId(plan, d.categoryId),
      classId: b.classId,
      amount: Number(d.totalAmount) || 0,
    }));
  });
  return rows;
}

export function spentByCategory(spends: KsSpendRow[]): Record<string, number> {
  const out: Record<string, number> = {};
  spends.forEach((s) => { out[s.categoryId] = (out[s.categoryId] || 0) + s.amount; });
  return out;
}

/** 학급별 사용액: classId → { categoryId → 금액 } */
export function spentByClass(spends: KsSpendRow[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  spends.forEach((s) => {
    if (!s.classId) return;
    out[s.classId] = out[s.classId] || {};
    out[s.classId][s.categoryId] = (out[s.classId][s.categoryId] || 0) + s.amount;
  });
  return out;
}

export const sumValues = (r: Record<string, number> | undefined) => Object.values(r || {}).reduce((a, b) => a + b, 0);

export const executionRate = (spent: number, planned: number) => (planned > 0 ? Math.round((spent / planned) * 1000) / 10 : 0);

export function newCategoryId(): string {
  return `cat_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
