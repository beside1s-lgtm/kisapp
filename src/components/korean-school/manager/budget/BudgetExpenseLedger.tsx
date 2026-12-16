'use client';

import { useMemo, useState } from 'react';
import { ClipboardCheck, FileText, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { formatVnd } from '@/lib/inspection/inspectionRules';
import { inspectionCategoryId } from '@/lib/korean-school/budgetPlan';
import type { KsSender } from '@/lib/korean-school/notify';
import { addKoreanSchoolBudgetExpense, deleteKoreanSchoolBudgetExpense } from '@/lib/services/koreanSchoolBudgetService';
import type { KoreanSchoolBudget, KoreanSchoolBudgetExpense, KoreanSchoolBudgetPlan, KoreanSchoolClass, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { openFileInNewTab } from '@/lib/utils';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import { EmptyNote, SectionCard } from '../../shared/SectionCard';
import { BudgetExpenseDialog } from './BudgetExpenseDialog';

interface LedgerRow {
  key: string;
  date: string;
  categoryId: string;
  classId: string | null;
  title: string;
  amount: number;
  by: string;
  expense?: KoreanSchoolBudgetExpense;
  docId?: string;
}

/** 집행 내역: 담당자 기록 + 담임 전자 검수조서 (항목 필터) */
export function BudgetExpenseLedger({ term, plan, classes, budgets, expenses, me }: {
  term: KoreanSchoolTerm;
  plan: KoreanSchoolBudgetPlan;
  classes: KoreanSchoolClass[];
  budgets: KoreanSchoolBudget[];
  expenses: KoreanSchoolBudgetExpense[];
  me: KsSender;
}) {
  const { toast } = useToast();
  const [filter, setFilter] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [removing, setRemoving] = useState<KoreanSchoolBudgetExpense | null>(null);
  const catName = new Map(plan.categories.map((c) => [c.id, c.name]));
  const className = new Map(classes.map((c) => [c.id, c.name]));

  const rows = useMemo<LedgerRow[]>(() => {
    const list: LedgerRow[] = expenses.map((e) => ({
      key: e.id, date: e.date, categoryId: e.categoryId, classId: e.classId || null, title: e.title, amount: e.amount, by: e.createdByName || e.createdBy, expense: e,
    }));
    budgets.forEach((b) => b.inspectionDocs.forEach((d) => list.push({
      key: `insp_${d.docId}`, date: d.submittedAt.slice(0, 10), categoryId: inspectionCategoryId(plan, d.categoryId), classId: b.classId,
      title: d.title.replace(/^물품 검수조서 - /, ''), amount: d.totalAmount, by: d.submittedByName || d.submittedBy, docId: d.docId,
    })));
    return list
      .filter((r) => filter === 'all' || r.categoryId === filter)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, budgets, plan, filter]);
  const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  const save = async (input: Parameters<typeof addKoreanSchoolBudgetExpense>[1], file: File | null) => {
    try {
      await addKoreanSchoolBudgetExpense(term.id, input, file, me);
      toast({ title: '집행 내역을 기록했습니다' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '기록하지 못했습니다', description: err?.message || String(err) });
      throw err;
    }
  };

  return (
    <SectionCard
      title="집행 내역"
      icon={<ReceiptText className="w-4 h-4" />}
      description="담당자가 기록한 집행과 담임이 검사검수로 상신한 검수조서가 함께 보입니다. 모두 사용액에 들어갑니다."
      actions={
        <>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="h-9 w-[130px] text-xs" aria-label="항목 필터"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">전체 항목</SelectItem>
              {plan.categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="sm" className="h-9" onClick={() => setAddOpen(true)} disabled={!plan.categories.length}><Plus className="w-4 h-4 mr-1" />집행 기록</Button>
        </>
      }
    >
      {rows.length ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <Table className="min-w-[760px]">
            <TableHeader>
              <TableRow className="bg-slate-100">
                <TableHead className="text-xs whitespace-nowrap">집행일</TableHead>
                <TableHead className="text-xs whitespace-nowrap">항목</TableHead>
                <TableHead className="text-xs whitespace-nowrap">학급</TableHead>
                <TableHead className="text-xs whitespace-nowrap">내용</TableHead>
                <TableHead className="text-xs whitespace-nowrap text-right">금액(동)</TableHead>
                <TableHead className="text-xs whitespace-nowrap">기록</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.key}>
                  <TableCell className="text-xs whitespace-nowrap tabular-nums">{r.date}</TableCell>
                  <TableCell className="text-xs font-bold whitespace-nowrap">{catName.get(r.categoryId) || '(삭제된 항목)'}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{r.classId ? className.get(r.classId) || '-' : '공통'}</TableCell>
                  <TableCell className="text-xs break-keep">
                    {r.docId ? (
                      <a href={`/documents/${r.docId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-emerald-800 underline">
                        <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />{r.title}
                      </a>
                    ) : (
                      <span>{r.title}{r.expense?.memo ? <span className="text-slate-600"> · {r.expense.memo}</span> : null}</span>
                    )}
                    {r.expense?.file && (
                      <button type="button" onClick={() => openFileInNewTab(r.expense!.file!.url, r.expense!.file!.name)} className="ml-1 inline-flex items-center gap-0.5 text-primary font-bold underline">
                        <FileText className="w-3 h-3" />증빙
                      </button>
                    )}
                  </TableCell>
                  <TableCell className="text-sm font-bold text-right tabular-nums whitespace-nowrap">{formatVnd(r.amount)}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{r.docId ? `검수조서 · ${r.by}` : r.by}</TableCell>
                  <TableCell>
                    {r.expense && (
                      <Button size="sm" variant="ghost" className="h-9 w-9 p-0 text-destructive" onClick={() => setRemoving(r.expense!)} aria-label="집행 내역 삭제">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-slate-50">
                <TableCell colSpan={4} className="text-xs font-black">합계 {rows.length}건</TableCell>
                <TableCell className="text-sm font-black text-right tabular-nums whitespace-nowrap">{formatVnd(total)}</TableCell>
                <TableCell colSpan={2} />
              </TableRow>
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyNote>집행 내역이 없습니다.</EmptyNote>
      )}
      <BudgetExpenseDialog open={addOpen} onOpenChange={setAddOpen} plan={plan} classes={classes} onSave={save} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(v) => !v && setRemoving(null)}
        title="집행 내역을 삭제할까요?"
        description={removing ? `${removing.date} ${removing.title} ${formatVnd(removing.amount)}동 — 사용액에서 빠지며 되돌릴 수 없습니다.` : ''}
        confirmLabel="삭제"
        destructive
        onConfirm={async () => {
          if (!removing) return;
          try {
            await deleteKoreanSchoolBudgetExpense(term.id, removing);
            toast({ title: '삭제했습니다' });
          } catch (err: any) {
            toast({ variant: 'destructive', title: '삭제하지 못했습니다', description: err?.message || String(err) });
          }
          setRemoving(null);
        }}
      />
    </SectionCard>
  );
}
