'use client';

import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PhotoPickButton, PhotoThumb } from '@/components/teacher/inspection/InspectionFieldBits';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { MAX_RECEIPT_PHOTOS } from '@/lib/inspection/inspectionRules';
import { uploadInspectionImage } from '@/lib/services/inspectionService';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import type { InspectionPhoto } from '@/lib/types/inspection';
import type { StaffDevCurrency } from '@/lib/types/staffDevelopment';
import { CURRENCY_OPTIONS, Field, MoneyInput, Segmented, errorText } from './FinanceBits';

export interface SpendValue {
  type: 'expense' | 'income';
  date: string;
  title: string;
  vendor: string;
  amount: number;
  currency: StaffDevCurrency;
  photos: InspectionPhoto[];
  memo: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** budget: 활동비 영수증(영수증 필수, 통화 고정), dues: 회비 장부(수입/사용, 영수증 선택) */
  mode: 'budget' | 'dues';
  currency: StaffDevCurrency;
  editing: Partial<SpendValue> | null;
  /** 이 건을 빼고 계산한 남은 활동비 (budget) */
  remaining?: number;
  onSubmit: (value: SpendValue) => Promise<void>;
}

const empty = (currency: StaffDevCurrency): SpendValue => ({
  type: 'expense',
  date: format(new Date(), 'yyyy-MM-dd'),
  title: '',
  vendor: '',
  amount: 0,
  currency,
  photos: [],
  memo: '',
});

export function SpendFormDialog({ open, onOpenChange, mode, currency, editing, remaining, onSubmit }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [v, setV] = useState<SpendValue>(() => empty(currency));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setV({ ...empty(currency), ...(editing || {}) });
    setErrors({});
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (p: Partial<SpendValue>) => {
    setV((prev) => ({ ...prev, ...p }));
    setErrors((prev) => {
      const next = { ...prev };
      Object.keys(p).forEach((k) => delete next[k]);
      return next;
    });
  };

  const upload = async (files: File[]) => {
    const room = MAX_RECEIPT_PHOTOS - v.photos.length;
    if (files.length > room) toast({ title: `영수증은 ${MAX_RECEIPT_PHOTOS}장까지 올릴 수 있습니다.` });
    setUploading(true);
    try {
      for (const f of files.slice(0, Math.max(0, room))) {
        const photo = await uploadInspectionImage(f, user?.uid || '', 'receipt');
        setV((prev) => ({ ...prev, photos: [...prev.photos, photo] }));
      }
      setErrors((prev) => ({ ...prev, photos: '' }));
    } catch (e) {
      toast({ variant: 'destructive', title: '사진을 올리지 못했습니다', description: errorText(e) });
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    const found: Record<string, string> = {};
    if (mode === 'budget' && v.photos.length === 0) found.photos = '영수증 사진을 올려 주세요.';
    if (!v.date) found.date = '날짜를 선택해 주세요.';
    if (!v.title.trim()) found.title = '내용을 입력해 주세요.';
    if (v.amount <= 0) found.amount = '금액을 입력해 주세요.';
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`sp-${first}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ ...v, title: v.title.trim(), vendor: v.vendor.trim(), memo: v.memo.trim() });
      onOpenChange(false);
    } catch (e) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: errorText(e) });
    } finally {
      setSaving(false);
    }
  };

  const income = v.type === 'income';
  const over = mode === 'budget' && remaining !== undefined && v.amount > remaining;

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && !uploading && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle>{mode === 'budget' ? (editing ? '영수증 수정' : '영수증 등록') : editing ? '회비 장부 수정' : '회비 장부 기록'}</DialogTitle>
          <DialogDescription className="break-keep">
            {mode === 'budget' ? `입력한 금액이 활동비에서 차감됩니다. 남은 활동비 ${formatMoney(remaining || 0, currency)}` : '회비로 쓴 돈이나 이월금·찬조금 같은 수입을 적습니다. 활동비와는 따로 계산합니다.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {mode === 'dues' && (
            <>
              <Segmented value={v.type} onChange={(type) => patch({ type })} options={[{ value: 'expense', label: '사용' }, { value: 'income', label: '회비 외 수입' }]} />
              <Segmented value={v.currency} onChange={(c) => patch({ currency: c })} options={CURRENCY_OPTIONS} />
            </>
          )}

          <Field id="sp-photos" label={income ? '증빙 사진' : '영수증 사진'} required={mode === 'budget'} error={errors.photos}>
            <div className="flex flex-wrap items-center gap-3">
              {v.photos.map((p) => (
                <PhotoThumb key={p.id} url={p.url} onRemove={() => patch({ photos: v.photos.filter((x) => x.id !== p.id) })} />
              ))}
              {v.photos.length < MAX_RECEIPT_PHOTOS && (
                <PhotoPickButton id="sp-photos" label="사진 올리기" busy={uploading} invalid={!!errors.photos} onFiles={upload} className="h-11" />
              )}
            </div>
          </Field>

          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
            <Field id="sp-date" label={income ? '받은 날짜' : '사용 날짜'} required error={errors.date}>
              <Input id="sp-date" type="date" className="h-11" value={v.date} onChange={(e) => patch({ date: e.target.value })} />
            </Field>
            <Field id="sp-amount" label={`금액 (${v.currency === 'KRW' ? '원' : '동'})`} required error={errors.amount}>
              <MoneyInput id="sp-amount" value={v.amount} invalid={!!errors.amount} onChange={(amount) => patch({ amount })} />
            </Field>
          </div>
          {over && (
            <p className="text-xs font-semibold text-destructive break-keep">
              남은 활동비보다 {formatMoney(v.amount - (remaining || 0), currency)} 많습니다. 저장하면 잔액이 마이너스로 표시됩니다.
            </p>
          )}
          <Field id="sp-title" label="내용" required error={errors.title}>
            <Input id="sp-title" className="h-11" aria-invalid={!!errors.title || undefined} value={v.title} onChange={(e) => patch({ title: e.target.value })} />
          </Field>
          {!income && (
            <Field id="sp-vendor" label="사용처">
              <Input id="sp-vendor" className="h-11" value={v.vendor} onChange={(e) => patch({ vendor: e.target.value })} />
            </Field>
          )}
          <Field id="sp-memo" label="비고">
            <Textarea id="sp-memo" rows={2} value={v.memo} onChange={(e) => patch({ memo: e.target.value })} />
          </Field>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-11" disabled={saving || uploading} onClick={() => onOpenChange(false)}>취소</Button>
          <Button className="h-11" disabled={saving || uploading} onClick={submit}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {saving ? '저장 중…' : '저장'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
