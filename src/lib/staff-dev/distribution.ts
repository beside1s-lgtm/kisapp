import type { StaffDevCurrency, StaffDevGroup, StaffDevKind } from '@/lib/types/staffDevelopment';
import type { StaffDevPlan } from '@/lib/types/staffDevPlan';

/** 자동 배분 금액을 맞추는 단위 */
export const SPLIT_UNIT: Record<StaffDevCurrency, number> = { VND: 10000, KRW: 1000 };

/** 금액을 똑같이 또는 회원 수대로 나눈다. 단위 아래는 버리므로 남는 돈은 미배분으로 둔다 */
export function splitAmount(total: number, weights: number[], unit: number): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (total <= 0 || sum <= 0) return weights.map(() => 0);
  return weights.map((w) => Math.floor((total * w) / sum / unit) * unit);
}

export interface KindSummary {
  groups: number;
  recruiting: number;
  active: number;
  closed: number;
  /** 참여 인원 (여러 모임에 참여해도 한 번만 셈) */
  people: number;
  activities: number;
  hours: number;
  currency: StaffDevCurrency;
  budgetTotal: number;
  allocated: number;
  /** null: 사용액을 불러오지 못한 모임이 있음, undefined: 불러오는 중 */
  spent: number | null | undefined;
  unallocatedGroups: number;
  /** 예산 총액과 다른 통화로 배정해 합계에서 뺀 모임 수 */
  otherCurrency: number;
}

export type SpentMap = Record<string, number | null | undefined>;

/** 예산 총액이 없으면 이미 배정한 모임의 통화를 따른다 */
export function kindCurrency(groups: StaffDevGroup[], plan?: StaffDevPlan): StaffDevCurrency {
  if (plan && plan.budgetTotal > 0) return plan.currency;
  return groups.find((g) => g.budget)?.budget?.currency || plan?.currency || 'VND';
}

export function summarizeKind(all: StaffDevGroup[], kind: StaffDevKind, plan: StaffDevPlan | undefined, spentMap: SpentMap): KindSummary {
  const groups = all.filter((g) => g.kind === kind);
  const currency = kindCurrency(groups, plan);
  const budgeted = groups.filter((g) => g.budget?.currency === currency);
  const spents = budgeted.map((g) => spentMap[g.id]);
  return {
    groups: groups.length,
    recruiting: groups.filter((g) => g.status === 'recruiting').length,
    active: groups.filter((g) => g.status === 'active').length,
    closed: groups.filter((g) => g.status === 'closed').length,
    people: new Set(groups.flatMap((g) => g.memberEmails)).size,
    activities: groups.reduce((s, g) => s + g.activities.length, 0),
    hours: groups.reduce((s, g) => s + g.activities.reduce((h, a) => h + (Number(a.hours) || 0), 0), 0),
    currency,
    budgetTotal: plan?.budgetTotal || 0,
    allocated: budgeted.reduce((s, g) => s + (g.budget?.totalAmount || 0), 0),
    spent: spents.includes(null) ? null : spents.includes(undefined) ? undefined : spents.reduce<number>((s, v) => s + (v || 0), 0),
    unallocatedGroups: groups.filter((g) => !g.budget && g.status !== 'closed').length,
    otherCurrency: groups.filter((g) => g.budget && g.budget.currency !== currency).length,
  };
}
