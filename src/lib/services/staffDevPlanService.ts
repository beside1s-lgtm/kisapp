/**
 * 연수/자기계발 운영 계획·예산 총액 서비스 (연수/수업나눔 담당자용)
 * - staff_development_plans/{학년도}_{구분} 에 구분별 계획서 내용과 예산 총액을 저장한다.
 * - 계획서 결재는 표준 기안기(/new)로 올리고, approvals.linkedSource 로 결재 상태를 되찾는다.
 */
import { collection, doc, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { stripUndefined } from '@/lib/services/staffDevelopmentService';
import { saveStaffDevBudget } from '@/lib/services/staffDevBudgetService';
import type { StaffDevCurrency, StaffDevGroup, StaffDevKind } from '@/lib/types/staffDevelopment';
import type { StaffDevPlan, StaffDevPlanMap, StaffDevPlanReport, StaffDevPlanScope, StaffDevPlanText } from '@/lib/types/staffDevPlan';

const COL = 'staff_development_plans';
export const PLAN_LINK_TYPE = 'staff_dev_plan';
export const planDocId = (schoolYear: number, scope: StaffDevPlanScope) => `${schoolYear}_${scope}`;

interface Actor {
  email: string;
  name: string;
}

function normalize(id: string, d: Record<string, any>): StaffDevPlan {
  return {
    id,
    schoolYear: Number(d.schoolYear) || 0,
    kind: d.kind,
    budgetTotal: Number(d.budgetTotal) || 0,
    currency: d.currency === 'KRW' ? 'KRW' : 'VND',
    purpose: d.purpose || '',
    policy: d.policy || '',
    operation: d.operation || '',
    expected: d.expected || '',
    schedule: Array.isArray(d.schedule) ? d.schedule : [],
    updatedBy: d.updatedBy || '',
    updatedByName: d.updatedByName || '',
    updatedAt: Number(d.updatedAt) || 0,
  };
}

export function subscribeStaffDevPlans(schoolYear: number, onData: (plans: StaffDevPlanMap) => void, onError: () => void): () => void {
  return onSnapshot(
    query(collection(getDb(), COL), where('schoolYear', '==', schoolYear)),
    (snap) => {
      const map: StaffDevPlanMap = {};
      snap.docs.forEach((d) => {
        const p = normalize(d.id, d.data());
        map[p.kind] = p;
      });
      onData(map);
    },
    (e) => {
      console.error('[staffDevPlan] subscribe failed', e);
      onError();
    }
  );
}

const save = (schoolYear: number, kind: StaffDevKind, patch: Partial<StaffDevPlan>, by: Actor) =>
  setDoc(
    doc(getDb(), COL, planDocId(schoolYear, kind)),
    stripUndefined({ ...patch, schoolYear, kind, updatedBy: by.email.toLowerCase(), updatedByName: by.name, updatedAt: Date.now() }),
    { merge: true }
  );

export const saveStaffDevPlanText = (schoolYear: number, kind: StaffDevKind, text: StaffDevPlanText, by: Actor): Promise<void> => save(schoolYear, kind, text, by);

export const saveStaffDevBudgetTotal = (schoolYear: number, kind: StaffDevKind, budgetTotal: number, currency: StaffDevCurrency, by: Actor): Promise<void> =>
  save(schoolYear, kind, { budgetTotal: Math.max(0, Math.round(budgetTotal) || 0), currency }, by);

/** 여러 모임에 총액으로 배정한다. 실패한 모임만 돌려준다 (운영자 알림은 saveStaffDevBudget 이 보낸다) */
export async function distributeStaffDevBudgets(
  rows: { group: StaffDevGroup; amount: number }[],
  currency: StaffDevCurrency,
  by: Actor,
  kindLabel: string
): Promise<StaffDevGroup[]> {
  const results = await Promise.allSettled(
    rows.map((r) => saveStaffDevBudget(r.group, { mode: 'lump_sum', currency, totalAmount: r.amount, note: r.group.budget?.note }, by, kindLabel))
  );
  return rows.filter((_, i) => results[i].status === 'rejected').map((r) => r.group);
}

/** 계획서로 올린 결재 문서 가운데 범위별 최신 문서 */
export function subscribeStaffDevPlanReports(schoolYear: number, onData: (reports: Partial<Record<StaffDevPlanScope, StaffDevPlanReport>>) => void): () => void {
  const scopes: StaffDevPlanScope[] = ['training', 'club', 'research', 'all'];
  const millis = (t: any): number => t?.toMillis?.() ?? (t ? new Date(t).getTime() || 0 : 0);
  return onSnapshot(
    query(collection(getDb(), 'approvals'), where('linkedSource.id', 'in', scopes.map((s) => planDocId(schoolYear, s)))),
    (snap) => {
      const out: Partial<Record<StaffDevPlanScope, StaffDevPlanReport>> = {};
      snap.docs.forEach((d) => {
        const x = d.data({ serverTimestamps: 'estimate' });
        if (x.linkedSource?.type !== PLAN_LINK_TYPE) return;
        const scope = scopes.find((s) => planDocId(schoolYear, s) === x.linkedSource.id)!;
        const r = { docId: d.id, docNo: x.docNo || '', status: x.status || '', createdAt: millis(x.createdAt) };
        if (!out[scope] || out[scope]!.createdAt < r.createdAt) out[scope] = r;
      });
      onData(out);
    },
    (e) => console.error('[staffDevPlan] reports failed', e)
  );
}
