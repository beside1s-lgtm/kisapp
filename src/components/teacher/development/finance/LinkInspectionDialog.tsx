'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { computeInvoice } from '@/lib/inspection/inspectionRules';
import { subscribeMyInspectionDocs } from '@/lib/services/inspectionService';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import { addStaffDevExpense, linkStaffDevInspection } from '@/lib/services/staffDevFinanceService';
import type { ApprovalDoc } from '@/lib/types';
import type { StaffDevCurrency, StaffDevGroup } from '@/lib/types/staffDevelopment';
import type { StaffDevExpense } from '@/lib/types/staffDevFinance';
import { RateField } from './BudgetInspectionDialog';
import { errorText } from './FinanceBits';

/** [검사검수]에서 이미 상신한 내 검수조서를 골라 활동비 사용으로 연결한다 */
export function LinkInspectionDialog({ open, onOpenChange, group, expense, linkedDocIds, currency, me }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: StaffDevGroup;
  /** 있으면 새로 만들지 않고 이 사용 건에 연결 */
  expense: StaffDevExpense | null;
  linkedDocIds: string[];
  currency: StaffDevCurrency;
  me: { email: string; name: string };
}) {
  const { toast } = useToast();
  const [docs, setDocs] = useState<ApprovalDoc[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [rateText, setRateText] = useState('');
  const [busyId, setBusyId] = useState('');
  const needRate = currency === 'KRW';
  const rate = needRate ? Number(rateText) || 0 : 1;

  useEffect(() => {
    if (!open) return;
    setDocs(null);
    setFailed(false);
    return subscribeMyInspectionDocs(me.email, setDocs, () => setFailed(true));
  }, [open, me.email]);

  const rows = (docs || []).filter((d) => d.inspectionData && ['pending', 'approved'].includes(d.status) && !linkedDocIds.includes(d.id));

  const link = async (d: ApprovalDoc) => {
    const data = d.inspectionData!;
    const amountVnd = computeInvoice(data).grand;
    const amount = Math.round(amountVnd / rate);
    const inspection = { docId: d.id, docNo: d.docNo, amountVnd, ...(needRate ? { rate } : {}) };
    setBusyId(d.id);
    try {
      if (expense) await linkStaffDevInspection(group.id, expense.id, inspection, amount);
      else {
        await addStaffDevExpense(
          group.id,
          {
            origin: 'inspection',
            date: data.inspectionDate,
            title: data.projectName,
            vendor: data.vendors.map((v) => v.name).filter(Boolean).join(', '),
            amount,
            currency,
            photos: data.receiptPhotos || [],
            inspection,
          },
          me
        );
      }
      toast({ title: `활동비에서 ${formatMoney(amount, currency)}을 차감했습니다.` });
      onOpenChange(false);
    } catch (e) {
      toast({ variant: 'destructive', title: '연결하지 못했습니다', description: errorText(e) });
    } finally {
      setBusyId('');
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busyId && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle>작성한 검수조서 연결</DialogTitle>
          <DialogDescription className="break-keep">
            {expense ? `'${expense.title}' 영수증에 연결합니다. 차감액은 검수조서 금액으로 바뀝니다.` : '[검사검수]에서 이미 상신한 내 검수조서를 이 모임의 활동비 사용으로 넣습니다.'}
          </DialogDescription>
        </DialogHeader>
        {needRate && <RateField value={rateText} onChange={setRateText} />}
        {failed ? (
          <p className="text-sm text-destructive">검수조서를 불러오지 못했습니다.</p>
        ) : !docs ? (
          <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin text-slate-500" />
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-600">연결할 수 있는 검수조서가 없습니다.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {rows.map((d) => (
              <li key={d.id} className="flex items-center gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="break-keep text-sm font-semibold text-slate-900">{d.inspectionData!.projectName}</p>
                  <p className="text-xs text-slate-600 tabular-nums">
                    {d.inspectionData!.inspectionDate} · {formatMoney(computeInvoice(d.inspectionData!).grand, 'VND')} · {d.status === 'approved' ? '결재 완료' : '결재 중'}
                  </p>
                </div>
                <Button variant="outline" className="h-11 shrink-0" disabled={!!busyId || rate <= 0} onClick={() => link(d)}>
                  {busyId === d.id && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} 연결
                </Button>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button variant="outline" className="h-11" disabled={!!busyId} onClick={() => onOpenChange(false)}>닫기</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
