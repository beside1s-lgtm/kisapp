'use client';

import React from 'react';
import { ImagePlus, Plus, Square, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { samePayee, type InspectionPayee } from '@/lib/services/inspectionService';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { InspectionData, InspectionPayment, InspectionReceiptMode } from '@/lib/types/inspection';
import {
  emptyPayment,
  formatVnd,
  MAX_RECEIPT_PHOTOS,
  parseAmount,
  PHOTO_LIMIT_HINT,
  PAYMENT_METHODS,
  type InspectionErrors,
} from '@/lib/inspection/inspectionRules';
import { cn } from '@/lib/utils';
import { errorClass, FieldError, PhotoPickButton, PhotoThumb } from './InspectionFieldBits';
import { useTranslation } from '@/hooks/use-translation';

const MODES: { value: InspectionReceiptMode; label: string; icon: React.ReactNode }[] = [
  { value: 'photo', label: '사진 올리기', icon: <ImagePlus className="h-4 w-4" /> },
  { value: 'blank', label: '빈칸 (직접 붙이기)', icon: <Square className="h-4 w-4" /> },
];

/** 3. 영수증 (사진 / 빈칸) + 카드종류·명의자·사용액 */
export function InspectionReceiptSection({
  data,
  errors,
  uploading,
  defaultHolder,
  onChange,
  onAddReceipts,
  payees,
  onTogglePayee,
}: {
  data: InspectionData;
  errors: InspectionErrors;
  uploading: boolean;
  defaultHolder: string;
  onChange: (patch: Partial<InspectionData>) => void;
  onAddReceipts: (files: File[]) => void;
  /** 자주 쓰는 입금자 목록 */
  payees: InspectionPayee[];
  /** 체크: 목록에 저장 / 해제: 목록에서 빼기 */
  onTogglePayee: (payee: InspectionPayee, save: boolean) => void;
}) {
  const { t } = useTranslation();
  const updatePayment = (id: string, patch: Partial<InspectionPayment>) =>
    onChange({ payments: data.payments.map((p) => (p.id === id ? { ...p, ...patch } : p)) });

  return (
    <section className="space-y-4">
      <div role="radiogroup" aria-label={t('c.teacher.inspection.InspectionReceiptSection.3')} className="grid grid-cols-2 gap-2 sm:max-w-md">
        {MODES.map((m) => {
          const active = data.receiptMode === m.value;
          return (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange({ receiptMode: m.value })}
              className={cn(
                'flex h-11 items-center justify-center gap-1.5 rounded-lg border text-sm font-bold transition-colors',
                active ? 'border-primary bg-primary text-primary-foreground' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              {m.icon}
              <span className="truncate">{m.label}</span>
            </button>
          );
        })}
      </div>

      {data.receiptMode === 'photo' ? (
        <div>
          <div className="flex flex-wrap items-start gap-3">
            {data.receiptPhotos.map((p) => (
              <PhotoThumb
                key={p.id}
                url={p.url}
                onRemove={() => onChange({ receiptPhotos: data.receiptPhotos.filter((x) => x.id !== p.id) })}
              />
            ))}
            {data.receiptPhotos.length < MAX_RECEIPT_PHOTOS && (
              <PhotoPickButton
                id="insp-receiptPhotos"
                label={t('c.teacher.inspection.InspectionReceiptSection.4')}
                busy={uploading}
                invalid={!!errors.receiptPhotos}
                onFiles={onAddReceipts}
                className="h-24"
              />
            )}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">{PHOTO_LIMIT_HINT}</p>
          <FieldError message={errors.receiptPhotos} />
        </div>
      ) : (
        <p className="text-sm text-slate-600">{t('c.teacher.inspection.InspectionReceiptSection.5')}</p>
      )}

      <div className="space-y-2">
        {data.payments.map((p, idx) => {
          const holderErr = errors[`payment-${p.id}-holder`];
          const amountErr = errors[`payment-${p.id}-amount`];
          return (
            <div key={p.id}>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-[11rem_minmax(0,1fr)_9rem_2.5rem]">
                <div className="col-span-3 sm:col-span-1 sm:order-1">
                  <Label className="text-xs font-bold text-slate-600">{t('c.teacher.inspection.InspectionReceiptSection.6')}</Label>
                  <Select value={p.method} onValueChange={(v) => updatePayment(p.id, { method: v })}>
                    <SelectTrigger aria-label={t('c.teacher.inspection.InspectionReceiptSection.6')} className="mt-1 h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_METHODS.map((m) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-3 sm:col-span-1 sm:order-3">
                  <Label htmlFor={`insp-payment-${p.id}-amount`} className="text-xs font-bold text-slate-600">
                    {t('c.teacher.inspection.InspectionReceiptSection.7', { v: ' ' })}
                    {idx === data.payments.length - 1 && <span className="font-normal text-slate-500">{t('c.teacher.inspection.InspectionReceiptSection.8')}</span>}
                  </Label>
                  {idx === data.payments.length - 1 ? (
                    <div
                      id={`insp-payment-${p.id}-amount`}
                      tabIndex={-1}
                      aria-label={t('c.teacher.inspection.InspectionReceiptSection.9')}
                      className={`mt-1 flex h-10 items-center justify-end rounded-md border bg-slate-50 px-3 text-sm font-bold tabular-nums text-slate-900 ${
                        amountErr ? 'border-destructive' : 'border-slate-200'
                      }`}
                    >
                      {formatVnd(p.amount)}
                    </div>
                  ) : (
                    <Input
                      id={`insp-payment-${p.id}-amount`}
                      inputMode="numeric"
                      value={p.amount ? formatVnd(p.amount) : ''}
                      onChange={(e) => updatePayment(p.id, { amount: parseAmount(e.target.value) })}
                      aria-invalid={!!amountErr || undefined}
                      className={`mt-1 h-10 text-right tabular-nums ${errorClass(!!amountErr)}`}
                    />
                  )}
                </div>
                <div className="col-span-5 sm:col-span-1 sm:order-2">
                  <Label htmlFor={`insp-payment-${p.id}-holder`} className="text-xs font-bold text-slate-600">
                    {t('c.teacher.inspection.InspectionReceiptSection.10')}{' '} <span className="font-normal text-slate-500">{t('c.teacher.inspection.InspectionReceiptSection.11')}</span>
                  </Label>
                  <Textarea
                    id={`insp-payment-${p.id}-holder`}
                    rows={2}
                    value={p.holder}
                    onChange={(e) => updatePayment(p.id, { holder: e.target.value })}
                    aria-invalid={!!holderErr || undefined}
                    className={`mt-1 min-h-[2.5rem] resize-none ${errorClass(!!holderErr)}`}
                  />
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {payees.length > 0 && (
                      <Select
                        value=""
                        onValueChange={(v) => {
                          const picked = payees[Number(v)];
                          if (picked) updatePayment(p.id, { holder: picked.holder, ...(picked.method ? { method: picked.method } : {}) });
                        }}
                      >
                        <SelectTrigger aria-label={t('c.teacher.inspection.InspectionReceiptSection.12')} className="h-10 w-auto min-w-0 max-w-full gap-1 text-xs font-semibold text-primary">
                          <SelectValue placeholder={t('c.teacher.inspection.InspectionReceiptSection.13', { length: payees.length })} />
                        </SelectTrigger>
                        <SelectContent className="max-w-[min(90vw,32rem)]">
                          {payees.map((pe, i) => (
                            <SelectItem key={`${i}-${pe.holder}`} value={String(i)} className="whitespace-normal break-all">
                              <span className="mr-1 text-xs text-slate-500">[{pe.method || t('c.teacher.inspection.InspectionReceiptSection.14')}]</span>
                              {pe.holder.replace(/\n/g, ' ')}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    {p.holder.trim() && (
                      <label className="flex h-10 cursor-pointer items-center gap-2 px-1 text-xs font-semibold text-slate-700">
                        <Checkbox
                          checked={payees.some((pe) => samePayee(pe, p))}
                          onCheckedChange={(v) => onTogglePayee({ method: p.method, holder: p.holder }, v === true)}
                        />
                        {t('c.teacher.inspection.InspectionReceiptSection.15')}
                      </label>
                    )}
                  </div>
                </div>
                <div className="col-span-1 flex items-end justify-end sm:order-4">
                  {data.payments.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('c.teacher.inspection.InspectionReceiptSection.16', { v: idx + 1 })}
                      className="h-10 w-10 text-slate-500"
                      onClick={() => onChange({ payments: data.payments.filter((x) => x.id !== p.id) })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
              <FieldError message={holderErr || amountErr} />
            </div>
          );
        })}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-9 gap-1 text-primary font-semibold"
          onClick={() => {
            // 새 결제를 끝에 붙이면 그 결제가 나머지 금액을 자동으로 받는다 — 앞 결제는 직접 입력
            onChange({ payments: [...data.payments, emptyPayment(defaultHolder, 0)] });
          }}
        >
          <Plus className="h-4 w-4" /> {' '}{t('c.teacher.inspection.InspectionReceiptSection.17')}
        </Button>
        <p className="text-xs text-slate-500 break-keep">
          {t('c.teacher.inspection.InspectionReceiptSection.18')}
        </p>
      </div>
    </section>
  );
}
