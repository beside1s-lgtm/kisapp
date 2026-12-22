'use client';

import React, { useState } from 'react';
import { FileCheck2, Link2, Pencil, Receipt, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import { addStaffDevExpense, deleteStaffDevExpense, isDeducted, isVoidInspection, updateStaffDevExpense } from '@/lib/services/staffDevFinanceService';
import type { StaffDevGroup } from '@/lib/types/staffDevelopment';
import type { StaffDevExpense } from '@/lib/types/staffDevFinance';
import { canManageGroup } from '../constants';
import { BudgetInspectionDialog } from './BudgetInspectionDialog';
import { ConfirmDialog, MoneyStats, PanelState, PhotoLinks, errorText, type FinanceConfirm } from './FinanceBits';
import { LinkInspectionDialog } from './LinkInspectionDialog';
import { SpendFormDialog } from './SpendFormDialog';
import { useBudgetExpenses } from './useFinance';

const INSPECTION_STATUS: Record<string, { label: string; className: string }> = {
  pending: { label: '검수조서 결재 중', className: 'border-primary/30 bg-primary/10 text-primary' },
  approved: { label: '검수조서 결재 완료', className: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  rejected: { label: '검수조서 반려', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
  recalled: { label: '검수조서 회수', className: 'border-slate-300 bg-slate-100 text-slate-700' },
  deleted: { label: '검수조서 삭제됨', className: 'border-slate-300 bg-slate-100 text-slate-700' },
};

/** 활동비 사용 내역 — 배정액에서 영수증·검수조서 금액을 차감 */
export function BudgetUsePanel({ group, me }: { group: StaffDevGroup; me: { email: string; name: string; isAdmin?: boolean } }) {
  const { toast } = useToast();
  const { rows, statuses, spent, loading, error } = useBudgetExpenses(group.id);
  const [form, setForm] = useState<{ editing: StaffDevExpense | null } | null>(null);
  const [inspecting, setInspecting] = useState<{ expense: StaffDevExpense | null } | null>(null);
  const [linking, setLinking] = useState<{ expense: StaffDevExpense | null } | null>(null);
  const [confirm, setConfirm] = useState<FinanceConfirm>(null);
  const [busy, setBusy] = useState(false);

  const budget = group.budget;
  // 보안 규칙(canSpendStaffDevBudget)과 같은 기준
  const canSpend = canManageGroup(group, me.email, me.isAdmin) || budget?.allocatedBy === me.email;
  const currency = budget?.currency || rows[0]?.currency || 'VND';
  const total = budget?.totalAmount || 0;
  const remaining = total - spent;
  const without = (e: StaffDevExpense | null | undefined) => remaining + (e && isDeducted(e, statuses) ? e.amount : 0);

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await confirm.run();
      setConfirm(null);
    } catch (e) {
      toast({ variant: 'destructive', title: '처리하지 못했습니다', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  if (loading || error) return <PanelState loading={loading} error={error} />;

  return (
    <div className="space-y-3">
      <MoneyStats
        items={[
          { label: '배정액', value: formatMoney(total, currency) },
          { label: '사용액', value: formatMoney(spent, currency) },
          { label: '남은 활동비', value: formatMoney(remaining, currency), danger: remaining < 0 },
        ]}
      />

      {canSpend && budget && (
        <div className="flex flex-wrap gap-2">
          <Button className="h-11" onClick={() => setForm({ editing: null })}>
            <Receipt className="mr-1.5 h-4 w-4" /> 영수증 등록
          </Button>
          <Button variant="outline" className="h-11" onClick={() => setInspecting({ expense: null })}>
            <FileCheck2 className="mr-1.5 h-4 w-4" /> 검수조서 작성
          </Button>
          <Button variant="ghost" className="h-11" onClick={() => setLinking({ expense: null })}>
            <Link2 className="mr-1.5 h-4 w-4" /> 작성한 검수조서 연결
          </Button>
        </div>
      )}
      {!budget && <p className="text-sm text-slate-600 break-keep">활동비가 배정되면 영수증과 검수조서를 등록할 수 있습니다.</p>}

      {rows.length === 0 ? (
        budget && <p className="rounded-lg border border-dashed py-8 text-center text-sm text-slate-600">아직 사용한 내역이 없습니다.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map((e) => {
            const deducted = isDeducted(e, statuses);
            const isVoid = isVoidInspection(e, statuses);
            const st = e.inspection ? INSPECTION_STATUS[statuses[e.inspection.docId] || 'pending'] || INSPECTION_STATUS.pending : null;
            return (
              <li key={e.id} className="p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-keep text-sm font-semibold text-slate-900">{e.title}</p>
                    <p className="text-xs text-slate-600">{[e.date, e.vendor, e.createdByName].filter(Boolean).join(' · ')}</p>
                    {e.memo && <p className="mt-0.5 whitespace-pre-wrap break-keep text-xs text-slate-700">{e.memo}</p>}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {e.inspection && st ? (
                        <a
                          href={`/documents/${e.inspection.docId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cn('whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-bold underline-offset-2 hover:underline', st.className)}
                        >
                          {st.label}
                        </a>
                      ) : (
                        <span className="whitespace-nowrap rounded-md border border-[#c49832]/40 bg-[#c49832]/10 px-1.5 py-0.5 text-[11px] font-bold text-[#7a5d16]">검수조서 없음</span>
                      )}
                    </div>
                    <PhotoLinks photos={e.photos} />
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={cn('whitespace-nowrap text-sm font-black tabular-nums', deducted ? 'text-slate-900' : 'text-slate-500 line-through')}>
                      -{formatMoney(e.amount, e.currency)}
                    </p>
                    {!deducted && <p className="text-xs text-slate-600">차감 안 함</p>}
                  </div>
                </div>
                {canSpend && (
                  <div className="mt-1 flex flex-wrap justify-end gap-1">
                    {(!e.inspection || isVoid) && budget && (
                      <>
                        <Button variant="outline" size="sm" className="h-11" onClick={() => setInspecting({ expense: e })}>
                          {isVoid ? '검수조서 다시 작성' : '검수조서 작성'}
                        </Button>
                        <Button variant="ghost" size="sm" className="h-11" onClick={() => setLinking({ expense: e })}>검수조서 연결</Button>
                      </>
                    )}
                    {!e.inspection && (
                      <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`${e.title} 수정`} onClick={() => setForm({ editing: e })}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 text-slate-600 hover:text-destructive"
                      aria-label={`${e.title} 삭제`}
                      onClick={() =>
                        setConfirm({
                          title: '사용 내역을 삭제할까요?',
                          description: `'${e.title}' 내역이 삭제되고 차감한 금액이 남은 활동비로 돌아갑니다.${e.inspection ? '\n결재에 올린 검수조서는 그대로 남습니다.' : ''}`,
                          actionLabel: '삭제',
                          danger: true,
                          run: () => deleteStaffDevExpense(group.id, e.id),
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <SpendFormDialog
        open={!!form}
        onOpenChange={(o) => !o && setForm(null)}
        mode="budget"
        currency={form?.editing?.currency || currency}
        editing={form?.editing ? { ...form.editing, type: 'expense' } : null}
        remaining={without(form?.editing)}
        onSubmit={async (v) => {
          const input = { date: v.date, title: v.title, vendor: v.vendor, amount: v.amount, photos: v.photos, memo: v.memo };
          if (form?.editing) await updateStaffDevExpense(group.id, form.editing.id, input);
          else await addStaffDevExpense(group.id, { ...input, origin: 'receipt', currency }, me);
          toast({ title: `활동비에서 ${formatMoney(v.amount, currency)}을 차감했습니다.` });
        }}
      />
      <BudgetInspectionDialog
        open={!!inspecting}
        onOpenChange={(o) => !o && setInspecting(null)}
        group={group}
        expense={inspecting?.expense || null}
        remaining={without(inspecting?.expense)}
        me={me}
      />
      <LinkInspectionDialog
        open={!!linking}
        onOpenChange={(o) => !o && setLinking(null)}
        group={group}
        expense={linking?.expense || null}
        linkedDocIds={rows.map((r) => r.inspection?.docId || '').filter(Boolean)}
        currency={currency}
        me={me}
      />
      <ConfirmDialog confirm={confirm} busy={busy} onClose={() => setConfirm(null)} onRun={runConfirm} />
    </div>
  );
}
