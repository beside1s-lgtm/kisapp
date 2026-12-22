'use client';

import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { createEmptyInspection, InspectionForm } from '@/components/teacher/inspection/InspectionForm';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getDb } from '@/lib/firebase';
import { computeInvoice, formatVnd } from '@/lib/inspection/inspectionRules';
import { getInspectionWitness } from '@/lib/services/inspectionService';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import { addStaffDevExpense, linkStaffDevInspection } from '@/lib/services/staffDevFinanceService';
import type { InspectionData } from '@/lib/types/inspection';
import type { StaffDevGroup } from '@/lib/types/staffDevelopment';
import type { StaffDevExpense } from '@/lib/types/staffDevFinance';
import { KIND_META } from '../constants';
import { Field, errorText } from './FinanceBits';

/** 원화 활동비에서 쓸 환율 입력칸 (1원 = n동). 동화 활동비면 1 */
export function RateField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field id="bi-rate" label="환율 (1원 = 몇 동)" required>
      <Input id="bi-rate" inputMode="decimal" className="h-11 w-40 text-right tabular-nums" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} />
      <p className="text-xs text-slate-600 break-keep">검수조서는 동으로 작성합니다. 원화 활동비에서는 이 환율로 바꾼 금액을 차감합니다.</p>
    </Field>
  );
}

/**
 * [검사검수]의 물품 검수조서를 그대로 띄워 상신하고 활동비 사용 건에 연결한다.
 * - expense가 있으면 그 영수증 건에 연결(금액은 검수조서 금액으로), 없으면 새 사용 건을 만든다.
 * - 반려·회수된 검수조서가 연결돼 있으면 그 내용을 불러와 다시 쓴다.
 */
export function BudgetInspectionDialog({ open, onOpenChange, group, expense, remaining, me }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: StaffDevGroup;
  expense: StaffDevExpense | null;
  remaining: number;
  me: { email: string; name: string };
}) {
  const { profile } = useAuth();
  const { toast } = useToast();
  const currency = expense?.currency || group.budget?.currency || 'VND';
  const needRate = currency === 'KRW';
  const [rateText, setRateText] = useState('');
  const [started, setStarted] = useState(false);
  const [witness, setWitness] = useState<{ email: string; name: string } | null>(null);
  const [initialData, setInitialData] = useState<InspectionData | null>(null);
  const rate = needRate ? Number(rateText) || 0 : 1;

  useEffect(() => {
    if (!open) return;
    setInitialData(null);
    setRateText(expense?.inspection?.rate ? String(expense.inspection.rate) : '');
    setStarted(!needRate);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open || !started) return;
    let alive = true;
    (async () => {
      const w = await getInspectionWitness().catch(() => null);
      let data: InspectionData = { ...createEmptyInspection(profile?.name || '', w), projectName: `${KIND_META[group.kind].label} ${group.title} 활동비` };
      const previous = expense?.inspection
        ? await getDoc(doc(getDb(), 'approvals', expense.inspection.docId)).catch(() => null)
        : null;
      const prevData = previous?.exists() ? (previous.data().inspectionData as InspectionData | undefined) : undefined;
      if (prevData) {
        data = { ...data, ...prevData, witnessName: data.witnessName, witnessEmail: data.witnessEmail };
      } else if (expense) {
        const vnd = Math.round(expense.amount * rate);
        data = {
          ...data,
          vendors: [{ ...data.vendors[0], name: expense.vendor || '', deliveryDate: expense.date }],
          items: [{ ...data.items[0], name: expense.title, unitPrice: vnd, amount: vnd }],
          receiptPhotos: expense.photos || [],
        };
      }
      if (!alive) return;
      setWitness(w);
      setInitialData(data);
    })();
    return () => {
      alive = false;
    };
  }, [open, started]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmitted = async (res: { docId: string; docNo?: string; data: InspectionData }) => {
    const amountVnd = computeInvoice(res.data).grand;
    const amount = Math.round(amountVnd / rate);
    const link = { docId: res.docId, docNo: res.docNo, amountVnd, ...(needRate ? { rate } : {}) };
    try {
      if (!res.docId) throw new Error('결재 문서 번호를 받지 못했습니다.');
      if (expense) {
        await linkStaffDevInspection(group.id, expense.id, link, amount);
      } else {
        await addStaffDevExpense(
          group.id,
          {
            origin: 'inspection',
            date: res.data.inspectionDate,
            title: res.data.projectName.trim(),
            vendor: res.data.vendors.map((v) => v.name.trim()).filter(Boolean).join(', '),
            amount,
            currency,
            photos: res.data.receiptPhotos,
            inspection: link,
          },
          me
        );
      }
      toast({ title: `활동비에서 ${formatMoney(amount, currency)}을 차감했습니다.`, description: '검수조서는 교감 결재로 올라갔습니다.' });
    } catch (e) {
      toast({
        variant: 'destructive',
        title: '검수조서는 상신됐지만 활동비에 연결하지 못했습니다',
        description: `[작성한 검수조서 연결]로 다시 연결해 주세요. ${errorText(e)}`,
      });
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-1rem)] max-w-5xl overflow-y-auto overscroll-contain p-3 sm:p-5">
        <DialogHeader>
          <DialogTitle>검수조서 작성 · {group.title}</DialogTitle>
          <DialogDescription className="break-keep">
            교원 서비스 [검사검수]와 같은 양식입니다. 상신하면 교감 결재로 올라가고 최종 금액이 활동비에서 차감됩니다. 남은 활동비{' '}
            {formatMoney(remaining, currency)}
          </DialogDescription>
        </DialogHeader>
        {!started ? (
          <div className="space-y-3">
            <RateField value={rateText} onChange={setRateText} />
            <Button className="h-11" disabled={rate <= 0} onClick={() => setStarted(true)}>작성 시작</Button>
          </div>
        ) : !profile || !initialData ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin" /> 불러오는 중…
          </div>
        ) : (
          <>
            {needRate && <p className="text-xs font-semibold text-slate-700">적용 환율: 1원 = {rateText}동 (남은 활동비 약 {formatVnd(remaining * rate)}동)</p>}
            <InspectionForm profile={profile} witness={witness} initialData={initialData} defaultHolder={profile.name || ''} onSubmitted={onSubmitted} onDraftsChanged={() => {}} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
