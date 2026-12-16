import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { deleteObject, ref as storageRef } from 'firebase/storage';
import { getDb, storage } from '@/lib/firebase';
import { KS_TERMS_COLLECTION } from '@/lib/korean-school/constants';
import { computeClassAllocations, emptyBudgetPlan, normalizeBudgetPlan } from '@/lib/korean-school/budgetPlan';
import { cleanForFirestore } from '@/lib/korean-school/rules';
import { uploadKoreanSchoolFile } from '@/lib/services/koreanSchoolClassService';
import type { KoreanSchoolBudget, KoreanSchoolBudgetExpense, KoreanSchoolBudgetPlan, KsBudgetFileKind, KsBudgetInspectionLink, KsUploadedFile } from '@/lib/types/koreanSchool';

/**
 * 한글학교 학급 예산 서비스
 * - Firestore: korean_school_terms/{학기ID}/budgets/{classId} · budget_plan/main · budget_expenses (기존 korean_school_terms 규칙으로 허용)
 * - 파일: Storage korean_school/{학기ID}/{classId}/budget/{receipt|inspection}/
 */

const nowIso = () => new Date().toISOString();
const budgetCol = (termId: string) => collection(getDb(), KS_TERMS_COLLECTION, termId, 'budgets');
const planCol = (termId: string) => collection(getDb(), KS_TERMS_COLLECTION, termId, 'budget_plan');
const expenseCol = (termId: string) => collection(getDb(), KS_TERMS_COLLECTION, termId, 'budget_expenses');
type Actor = { email: string; name?: string };

export function normalizeBudget(id: string, raw: Partial<KoreanSchoolBudget>): KoreanSchoolBudget {
  return {
    ...raw,
    id,
    classId: raw.classId || id,
    amount: Number(raw.amount) || 0,
    receipts: raw.receipts || [],
    inspections: raw.inspections || [],
    inspectionDocs: raw.inspectionDocs || [],
  };
}

export function onKoreanSchoolBudgetsUpdate(termId: string | null | undefined, cb: (rows: KoreanSchoolBudget[]) => void): () => void {
  if (!termId) {
    cb([]);
    return () => {};
  }
  return onSnapshot(
    budgetCol(termId),
    (snap) => cb(snap.docs.map((d) => normalizeBudget(d.id, d.data() as Partial<KoreanSchoolBudget>))),
    (err) => {
      console.warn('[koreanSchool] 예산 구독 실패:', err);
      cb([]);
    },
  );
}

/** 예산 편성 구독 (문서가 없으면 기본 항목으로 시작) */
export function onKoreanSchoolBudgetPlanUpdate(termId: string | null | undefined, cb: (plan: KoreanSchoolBudgetPlan) => void): () => void {
  if (!termId) {
    cb(emptyBudgetPlan());
    return () => {};
  }
  return onSnapshot(
    doc(planCol(termId), 'main'),
    (snap) => cb(normalizeBudgetPlan(snap.exists() ? (snap.data() as Partial<KoreanSchoolBudgetPlan>) : null)),
    (err) => {
      console.warn('[koreanSchool] 예산 편성 구독 실패:', err);
      cb(emptyBudgetPlan());
    },
  );
}

/** 편성 임시 저장 (확정 전) */
export async function saveKoreanSchoolBudgetPlanDraft(termId: string, plan: Pick<KoreanSchoolBudgetPlan, 'totalAmount' | 'categories'>): Promise<void> {
  await setDoc(doc(planCol(termId), 'main'), cleanForFirestore({
    totalAmount: Math.max(0, Math.round(plan.totalAmount)),
    categories: plan.categories,
    status: 'draft',
    updatedAt: nowIso(),
  }), { merge: true });
}

/**
 * 편성 확정: 편성 저장 + 학급별 항목을 학생 수대로 학급 예산 문서(budgets)에 배분
 * - 학급이 없어진 예산 문서는 배분액을 0으로 비운다
 */
export async function confirmKoreanSchoolBudgetPlan(
  termId: string,
  plan: Pick<KoreanSchoolBudgetPlan, 'totalAmount' | 'categories'>,
  studentCounts: Record<string, number>,
  existingBudgetClassIds: string[],
  by: Actor,
): Promise<void> {
  const now = nowIso();
  const allocations = computeClassAllocations({ ...plan, status: 'confirmed' }, studentCounts);
  const batch = writeBatch(getDb());
  batch.set(doc(planCol(termId), 'main'), cleanForFirestore({
    totalAmount: Math.max(0, Math.round(plan.totalAmount)),
    categories: plan.categories,
    status: 'confirmed',
    studentCounts,
    confirmedAt: now,
    confirmedBy: by.email,
    confirmedByName: by.name || '',
    updatedAt: now,
  }));
  Object.entries(allocations).forEach(([classId, alloc]) => {
    batch.set(doc(budgetCol(termId), classId), cleanForFirestore({
      classId,
      allocations: alloc,
      amount: Object.values(alloc).reduce((a, b) => a + b, 0),
      studentCount: studentCounts[classId] || 0,
      allocatedAt: now,
      allocatedBy: by.email,
      allocatedByName: by.name || '',
      updatedAt: now,
    }), { merge: true });
  });
  existingBudgetClassIds.filter((id) => !(id in allocations)).forEach((classId) => {
    batch.set(doc(budgetCol(termId), classId), { allocations: {}, amount: 0, studentCount: 0, updatedAt: now }, { merge: true });
  });
  await batch.commit();
}

/** 확정 해제 (편성 수정) — 학급 배분액은 다시 확정할 때까지 그대로 둔다 */
export async function reopenKoreanSchoolBudgetPlan(termId: string): Promise<void> {
  await setDoc(doc(planCol(termId), 'main'), { status: 'draft', updatedAt: nowIso() }, { merge: true });
}

// ─── 집행 내역 ──────────────────────────────────────────

export function onKoreanSchoolBudgetExpensesUpdate(termId: string | null | undefined, cb: (rows: KoreanSchoolBudgetExpense[]) => void): () => void {
  if (!termId) {
    cb([]);
    return () => {};
  }
  return onSnapshot(
    expenseCol(termId),
    (snap) => cb(snap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as KoreanSchoolBudgetExpense)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''))),
    (err) => {
      console.warn('[koreanSchool] 집행 내역 구독 실패:', err);
      cb([]);
    },
  );
}

export async function addKoreanSchoolBudgetExpense(
  termId: string,
  input: Pick<KoreanSchoolBudgetExpense, 'categoryId' | 'classId' | 'date' | 'title' | 'amount' | 'memo'>,
  file: File | null,
  by: Actor,
): Promise<void> {
  let stored: KsUploadedFile | null = null;
  if (file) {
    const f = await uploadKoreanSchoolFile(termId, `budget_expenses/${input.categoryId}`, file, file.name);
    stored = { ...f, uploadedAt: nowIso(), uploadedBy: by.email, uploadedByName: by.name || '' };
  }
  await addDoc(expenseCol(termId), cleanForFirestore({
    ...input,
    classId: input.classId || null,
    amount: Math.max(0, Math.round(Number(input.amount) || 0)),
    file: stored,
    createdAt: nowIso(),
    createdBy: by.email,
    createdByName: by.name || '',
  }));
}

export async function deleteKoreanSchoolBudgetExpense(termId: string, expense: KoreanSchoolBudgetExpense): Promise<void> {
  await deleteDoc(doc(expenseCol(termId), expense.id));
  if (expense.file?.path) await deleteObject(storageRef(storage, expense.file.path)).catch(() => {});
}

/** 영수증·검수조서 제출 요청 기록 (메신저 발송은 호출부에서 따로) */
export async function markKoreanSchoolBudgetRequested(
  termId: string,
  classIds: string[],
  input: { note: string; dueDate: string | null },
  by: Actor,
): Promise<void> {
  const now = nowIso();
  for (let i = 0; i < classIds.length; i += 400) {
    const batch = writeBatch(getDb());
    classIds.slice(i, i + 400).forEach((classId) => {
      batch.set(doc(budgetCol(termId), classId), cleanForFirestore({
        classId,
        requestedAt: now,
        requestedBy: by.email,
        requestNote: input.note,
        dueDate: input.dueDate,
        updatedAt: now,
      }), { merge: true });
    });
    await batch.commit();
  }
}

const FILE_FIELD: Record<KsBudgetFileKind, 'receipts' | 'inspections'> = { receipt: 'receipts', inspection: 'inspections' };

/** 담임 제출 파일 올리기 — 새로 제출하면 담당자 확인은 다시 받도록 풀린다 */
export async function uploadKoreanSchoolBudgetFiles(
  termId: string,
  classId: string,
  kind: KsBudgetFileKind,
  files: File[],
  by: Actor,
): Promise<KsUploadedFile[]> {
  const uploaded: KsUploadedFile[] = [];
  for (const f of files) {
    const stored = await uploadKoreanSchoolFile(termId, `${classId}/budget/${kind}`, f, f.name);
    uploaded.push(cleanForFirestore({ ...stored, uploadedAt: nowIso(), uploadedBy: by.email, uploadedByName: by.name || '' }));
  }
  if (!uploaded.length) return [];
  await setDoc(doc(budgetCol(termId), classId), {
    classId,
    [FILE_FIELD[kind]]: arrayUnion(...uploaded),
    submittedAt: nowIso(),
    confirmedAt: null,
    confirmedBy: null,
    confirmedByName: null,
    updatedAt: nowIso(),
  }, { merge: true });
  return uploaded;
}

export async function removeKoreanSchoolBudgetFile(termId: string, classId: string, kind: KsBudgetFileKind, file: KsUploadedFile): Promise<void> {
  await setDoc(doc(budgetCol(termId), classId), { [FILE_FIELD[kind]]: arrayRemove(file), updatedAt: nowIso() }, { merge: true });
  if (file.path) await deleteObject(storageRef(storage, file.path)).catch(() => {});
}

/** 검사검수 기능으로 상신한 전자 검수조서를 학급 예산에 연결 */
export async function linkKoreanSchoolBudgetInspection(termId: string, classId: string, link: KsBudgetInspectionLink): Promise<void> {
  await setDoc(doc(budgetCol(termId), classId), {
    classId,
    inspectionDocs: arrayUnion(cleanForFirestore(link)),
    submittedAt: nowIso(),
    confirmedAt: null,
    confirmedBy: null,
    confirmedByName: null,
    updatedAt: nowIso(),
  }, { merge: true });
}

export async function unlinkKoreanSchoolBudgetInspection(termId: string, classId: string, link: KsBudgetInspectionLink): Promise<void> {
  await setDoc(doc(budgetCol(termId), classId), { inspectionDocs: arrayRemove(link), updatedAt: nowIso() }, { merge: true });
}

/** 담당자 일괄 확인 / 확인 취소 */
export async function setKoreanSchoolBudgetsConfirmed(termId: string, classIds: string[], confirmed: boolean, by: Actor): Promise<void> {
  const now = nowIso();
  for (let i = 0; i < classIds.length; i += 400) {
    const batch = writeBatch(getDb());
    classIds.slice(i, i + 400).forEach((classId) => {
      batch.set(doc(budgetCol(termId), classId), {
        classId,
        confirmedAt: confirmed ? now : null,
        confirmedBy: confirmed ? by.email : null,
        confirmedByName: confirmed ? by.name || '' : null,
        updatedAt: now,
      }, { merge: true });
    });
    await batch.commit();
  }
}
