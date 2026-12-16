'use client';

import { useEffect, useMemo, useState } from 'react';
import { BarChart3, FolderCheck, PencilLine, ReceiptText } from 'lucide-react';
import {
  collectSpends,
  countStudentsByClass,
  emptyBudgetPlan,
  spentByCategory,
  spentByClass,
} from '@/lib/korean-school/budgetPlan';
import type { KsSender } from '@/lib/korean-school/notify';
import { sortClasses } from '@/lib/korean-school/rules';
import {
  confirmKoreanSchoolBudgetPlan,
  onKoreanSchoolBudgetExpensesUpdate,
  onKoreanSchoolBudgetPlanUpdate,
  onKoreanSchoolBudgetsUpdate,
  reopenKoreanSchoolBudgetPlan,
  saveKoreanSchoolBudgetPlanDraft,
} from '@/lib/services/koreanSchoolBudgetService';
import type {
  KoreanSchoolBudget,
  KoreanSchoolBudgetExpense,
  KoreanSchoolBudgetPlan,
  KoreanSchoolClass,
  KoreanSchoolStudent,
  KoreanSchoolTerm,
} from '@/lib/types/koreanSchool';
import { BudgetExecutionCard } from './BudgetExecutionCard';
import { BudgetExpenseLedger } from './BudgetExpenseLedger';
import { BudgetPlanCard } from './BudgetPlanCard';
import { ClassEvidenceCard } from './ClassEvidenceCard';

const SECTIONS = [
  { value: 'plan', label: '편성', icon: PencilLine },
  { value: 'execution', label: '집행 현황', short: '현황', icon: BarChart3 },
  { value: 'evidence', label: '학급 증빙', short: '증빙', icon: FolderCheck },
  { value: 'ledger', label: '집행 내역', short: '내역', icon: ReceiptText },
] as const;
type Section = (typeof SECTIONS)[number]['value'];

/** 담당자 예산 탭 (조율): 편성 → 확정·학급 배분 → 집행 현황 · 학급 증빙 · 집행 내역 */
export function BudgetTab({ term, classes, students, me }: {
  term: KoreanSchoolTerm;
  classes: KoreanSchoolClass[];
  students: KoreanSchoolStudent[];
  me: KsSender;
}) {
  const [plan, setPlan] = useState<KoreanSchoolBudgetPlan>(emptyBudgetPlan());
  const [budgets, setBudgets] = useState<KoreanSchoolBudget[]>([]);
  const [expenses, setExpenses] = useState<KoreanSchoolBudgetExpense[]>([]);
  const [section, setSection] = useState<Section>('plan');

  useEffect(() => onKoreanSchoolBudgetPlanUpdate(term.id, setPlan), [term.id]);
  useEffect(() => onKoreanSchoolBudgetsUpdate(term.id, setBudgets), [term.id]);
  useEffect(() => onKoreanSchoolBudgetExpensesUpdate(term.id, setExpenses), [term.id]);
  // 편성이 확정돼 있으면 집행 현황부터
  const [autoMoved, setAutoMoved] = useState(false);
  useEffect(() => {
    if (!autoMoved && plan.status === 'confirmed') {
      setSection('execution');
      setAutoMoved(true);
    }
  }, [plan.status, autoMoved]);

  const sorted = useMemo(() => sortClasses(classes, term.courses), [classes, term.courses]);
  const counts = useMemo(() => countStudentsByClass(sorted, students), [sorted, students]);
  const byClass = useMemo(() => new Map(budgets.map((b) => [b.classId, b])), [budgets]);
  const spends = useMemo(() => collectSpends(plan, budgets, expenses), [plan, budgets, expenses]);
  const spentCat = useMemo(() => spentByCategory(spends), [spends]);
  // 학급 잔액은 학급별 항목 사용액만으로 계산
  const spentCls = useMemo(() => {
    const perClass = new Set(plan.categories.filter((c) => c.kind === 'per_class').map((c) => c.id));
    return spentByClass(spends.filter((s) => perClass.has(s.categoryId)));
  }, [spends, plan.categories]);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="예산 메뉴">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          const on = section === s.value;
          return (
            <button
              key={s.value}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setSection(s.value)}
              className={`flex items-center justify-center gap-1 min-h-[44px] rounded-lg text-xs sm:text-sm font-bold transition-colors ${on ? 'bg-white text-primary shadow-sm' : 'text-slate-700 hover:bg-white/60'}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">{'short' in s ? s.short : s.label}</span>
              <span className="hidden sm:inline">{s.label}</span>
            </button>
          );
        })}
      </div>

      {section === 'plan' && (
        <BudgetPlanCard
          plan={plan}
          classes={sorted}
          counts={counts}
          onSaveDraft={(draft) => saveKoreanSchoolBudgetPlanDraft(term.id, draft)}
          onConfirm={(draft) => confirmKoreanSchoolBudgetPlan(term.id, draft, counts, budgets.map((b) => b.classId), me)}
          onReopen={() => reopenKoreanSchoolBudgetPlan(term.id)}
        />
      )}
      {section === 'execution' && (
        <BudgetExecutionCard plan={plan} classes={sorted} budgets={byClass} counts={counts} spentCat={spentCat} spentCls={spentCls} />
      )}
      {section === 'evidence' && <ClassEvidenceCard term={term} classes={sorted} budgets={byClass} spentCls={spentCls} me={me} />}
      {section === 'ledger' && <BudgetExpenseLedger term={term} plan={plan} classes={sorted} budgets={budgets} expenses={expenses} me={me} />}
    </div>
  );
}
