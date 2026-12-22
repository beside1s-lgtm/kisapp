'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import type { StaffDevDuesRoundInput } from '@/lib/services/staffDevFinanceService';
import type { StaffDevDuesRound } from '@/lib/types/staffDevFinance';
import { DuesQrField } from './DuesQrField';
import { CURRENCY_OPTIONS, Field, MoneyInput, Segmented, errorText } from './FinanceBits';

/** 회비 걷기 만들기·수정 */
export function DuesRoundFormDialog({ open, onOpenChange, editing, memberCount, lastRound, onSubmit }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: StaffDevDuesRound | null;
  memberCount: number;
  /** 직전 회비 — 통화·계좌·QR을 이어 쓴다 */
  lastRound?: StaffDevDuesRound;
  onSubmit: (input: StaffDevDuesRoundInput, notify: boolean) => Promise<void>;
}) {
  const { toast } = useToast();
  const [v, setV] = useState<StaffDevDuesRoundInput>({ title: '', amount: 0, currency: 'VND' });
  const [notify, setNotify] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const src = editing || lastRound;
    setV({
      title: editing?.title || '',
      amount: src?.amount || 0,
      currency: src?.currency || 'VND',
      dueDate: editing?.dueDate || '',
      account: src?.account || '',
      payQr: src?.payQr || null,
      note: editing?.note || '',
    });
    setNotify(true);
    setErrors({});
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (p: Partial<StaffDevDuesRoundInput>) => {
    setV((prev) => ({ ...prev, ...p }));
    setErrors({});
  };
  const amountLocked = !!editing?.payers.some((p) => p.status === 'paid');

  const submit = async () => {
    const found: Record<string, string> = {};
    if (!v.title.trim()) found.title = '회비 이름을 입력해 주세요.';
    if (v.amount <= 0) found.amount = '1인당 회비를 입력해 주세요.';
    if (v.currency === 'KRW' && v.payQr?.vietqr) found.qr = '베트남 계좌 QR은 동(VND) 회비에만 쓸 수 있습니다. 통화를 동으로 바꾸거나 QR을 지워 주세요.';
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`dr-${first}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ ...v, title: v.title.trim(), account: v.account?.trim(), note: v.note?.trim() }, !editing && notify);
      onOpenChange(false);
    } catch (e) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: errorText(e) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle>{editing ? '회비 수정' : '회비 걷기'}</DialogTitle>
          <DialogDescription className="break-keep">
            {editing ? '이름·기한·납부 방법을 고칩니다.' : `현재 회원 ${memberCount}명이 납부 대상이 됩니다.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field id="dr-title" label="회비 이름" required error={errors.title}>
            <Input id="dr-title" className="h-11" aria-invalid={!!errors.title || undefined} value={v.title} onChange={(e) => patch({ title: e.target.value })} />
          </Field>
          <Segmented value={v.currency} disabled={amountLocked} onChange={(currency) => patch({ currency })} options={CURRENCY_OPTIONS} />
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
            <Field id="dr-amount" label="1인당 회비" required error={errors.amount}>
              <MoneyInput id="dr-amount" value={v.amount} disabled={amountLocked} invalid={!!errors.amount} onChange={(amount) => patch({ amount })} />
            </Field>
            <Field id="dr-due" label="납부 기한">
              <Input id="dr-due" type="date" className="h-11" value={v.dueDate || ''} onChange={(e) => patch({ dueDate: e.target.value })} />
            </Field>
          </div>
          {amountLocked && <p className="text-xs text-slate-600 break-keep">이미 납부한 회원이 있어 금액과 통화는 바꿀 수 없습니다.</p>}
          <Field id="dr-account" label="입금 계좌·납부 방법">
            <Input id="dr-account" className="h-11" value={v.account || ''} onChange={(e) => patch({ account: e.target.value })} />
          </Field>
          <DuesQrField value={v.payQr || null} error={errors.qr} onChange={(payQr) => patch({ payQr })} onBusy={setReading} />
          <Field id="dr-note" label="안내할 말">
            <Textarea id="dr-note" rows={2} value={v.note || ''} onChange={(e) => patch({ note: e.target.value })} />
          </Field>
          {!editing && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
              <Checkbox checked={notify} onCheckedChange={(c) => setNotify(c === true)} />
              저장하면서 회원에게 메신저로 납부 알림 보내기
            </label>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-11" disabled={saving} onClick={() => onOpenChange(false)}>취소</Button>
          <Button className="h-11" disabled={saving || reading} onClick={submit}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {saving ? '저장 중…' : '저장'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
