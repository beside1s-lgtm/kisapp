import type { StaffDevCurrency, StaffDevKind } from './staffDevelopment';

/**
 * 연수/자기계발 연간 운영 계획과 예산 총액 (연수/수업나눔 담당자가 작성)
 * Firestore: staff_development_plans/{schoolYear}_{kind}
 */
export interface StaffDevPlanEvent {
  id: string;
  /** 시기 (예: 3월, 4~6월) */
  period: string;
  content: string;
}

export interface StaffDevPlan {
  id: string;
  schoolYear: number;
  kind: StaffDevKind;
  /** 이 구분에 쓸 예산 총액 (0 = 미정) */
  budgetTotal: number;
  currency: StaffDevCurrency;
  purpose: string;
  policy: string;
  operation: string;
  expected: string;
  schedule: StaffDevPlanEvent[];
  updatedBy: string;
  updatedByName: string;
  updatedAt: number;
}

export type StaffDevPlanText = Pick<StaffDevPlan, 'purpose' | 'policy' | 'operation' | 'expected' | 'schedule'>;
export type StaffDevPlanMap = Partial<Record<StaffDevKind, StaffDevPlan>>;

/** 계획서 하나가 다루는 범위 (all = 세 구분을 합친 종합 계획) */
export type StaffDevPlanScope = StaffDevKind | 'all';

/** 계획서로 올린 결재 문서 */
export interface StaffDevPlanReport {
  docId: string;
  docNo: string;
  status: string;
  createdAt: number;
}
