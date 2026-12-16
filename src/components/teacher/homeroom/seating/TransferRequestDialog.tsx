'use client';

import React, { useEffect, useRef, useState } from 'react';
import { addDays, format } from 'date-fns';
import { AlertTriangle, ClipboardList, Loader2 } from 'lucide-react';
// 자리배치도 학생 팝업(ui/dialog = @radix-ui/react-dialog) 안에서 열리므로 같은 패키지를 써야 한다.
// AlertDialog는 다른 버전의 focus-scope를 따로 들고 있어 바깥 팝업이 포커스를 빼앗아 입력이 막힌다.
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  TRANSFER_TYPE_HINT,
  TRANSFER_TYPE_LABEL,
  type TransferType,
} from '@/lib/services/studentTransferService';
import { useTranslation } from '@/hooks/use-translation';

export interface TransferRequestFormValue {
  type: TransferType;
  plannedDate: string;
  destination: string;
  reason: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentName: string;
  /** 이미 신청된 경우 기존 값 (수정 모드) */
  initial?: Partial<TransferRequestFormValue> | null;
  submitting: boolean;
  onSubmit: (value: TransferRequestFormValue) => void;
  /** 전체화면 자리배치도에서도 보이도록 포털 위치 지정 */
  container?: HTMLElement;
}

const TYPES: TransferType[] = ['transfer', 'exemption', 'other'];

const defaultValue = (): TransferRequestFormValue => ({
  type: 'transfer',
  plannedDate: '',
  destination: '',
  reason: '',
});

/**
 * 담임 '전출' 신청 입력창 (전출 및 면제 안내 2026, 교무기획부 기준).
 * 유형·전출 예정일·가는 학교·학부모 서류 신청 부수를 받는다.
 * 학생은 예정일까지 학급 명단에 남아 출석을 계속 입력한다.
 */
export function TransferRequestDialog({ open, onOpenChange, studentName, initial, submitting, onSubmit, container }: Props) {
  const { t } = useTranslation();
  const [form, setForm] = useState<TransferRequestFormValue>(defaultValue);
  const [dateError, setDateError] = useState('');
  const dateRef = useRef<HTMLInputElement>(null);
  const isEdit = !!initial?.plannedDate;

  useEffect(() => {
    if (!open) return;
    const base = defaultValue();
    setForm({
      ...base,
      ...(initial || {}),
      destination: initial?.destination || '',
      reason: initial?.reason || '',
    } as TransferRequestFormValue);
    setDateError('');
  }, [open, initial]);

  const today = format(new Date(), 'yyyy-MM-dd');
  const sevenDays = format(addDays(new Date(), 7), 'yyyy-MM-dd');
  const isShortNotice = !!form.plannedDate && form.plannedDate >= today && form.plannedDate < sevenDays;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!form.plannedDate) {
      setDateError(t('c.teacher.homeroom.seating.TransferRequestDialog.1'));
      dateRef.current?.focus();
      return;
    }
    if (form.plannedDate < today && !isEdit) {
      setDateError(t('c.teacher.homeroom.seating.TransferRequestDialog.2'));
      dateRef.current?.focus();
      return;
    }
    onSubmit(form);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !submitting && onOpenChange(o)}>
      <DialogPrimitive.Portal container={container}>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[100000] bg-black/60" />
        <DialogPrimitive.Content
          // 입력 중 바깥을 눌러 닫히지 않게 (기존 확인창과 같은 동작)
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed left-1/2 top-1/2 z-[100000] w-[calc(100%-2rem)] max-w-md max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-5 sm:p-6 shadow-lg">
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div className="flex flex-col space-y-2 text-center sm:text-left">
              <DialogPrimitive.Title className="text-base font-semibold">
                {t('p.parents.consultation.17', { studentName })}{' '} {isEdit ? t('c.teacher.homeroom.HomeroomAttendanceTab.13') : t('c.teacher.homeroom.HomeroomAttendanceTab.14')}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-xs text-slate-600 break-keep">
                {t('c.teacher.homeroom.seating.TransferRequestDialog.3')}{' '} <b className="text-slate-800">{t('c.teacher.homeroom.seating.TransferRequestDialog.5')}</b> {' '}{t('c.teacher.homeroom.seating.TransferRequestDialog.4')}
              </DialogPrimitive.Description>
            </div>

            {/* 유형 */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">
                {t('c.teacher.homeroom.seating.TransferRequestDialog.6')}{' '} <span className="text-destructive" aria-hidden>*</span>
                <span className="sr-only">{t('c.document_view.84')}</span>
              </Label>
              <div role="radiogroup" aria-label={t('c.teacher.homeroom.seating.TransferRequestDialog.7')} className="grid grid-cols-3 gap-1.5">
                {TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={form.type === t}
                    onClick={() => setForm((f) => ({ ...f, type: t }))}
                    className={cn(
                      'min-h-11 rounded-lg border px-2 py-1.5 text-sm font-bold transition-colors',
                      form.type === t
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    {TRANSFER_TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 break-keep">{TRANSFER_TYPE_HINT[form.type]}</p>
            </div>

            {/* 예정일 */}
            <div className="space-y-1.5">
              <Label htmlFor="transfer-planned-date" className="text-xs font-bold text-slate-700">
                {t('c.teacher.homeroom.seating.TransferRequestDialog.8')}{' '} <span className="text-destructive" aria-hidden>*</span>
                <span className="sr-only">{t('c.document_view.84')}</span>
              </Label>
              <Input
                id="transfer-planned-date"
                ref={dateRef}
                type="date"
                min={isEdit ? undefined : today}
                value={form.plannedDate}
                onChange={(e) => {
                  setForm((f) => ({ ...f, plannedDate: e.target.value }));
                  setDateError('');
                }}
                aria-invalid={!!dateError}
                aria-describedby={dateError ? 'transfer-date-error' : undefined}
                className={cn('h-11', dateError && 'border-destructive focus-visible:ring-destructive')}
              />
              {dateError && (
                <p id="transfer-date-error" className="text-xs font-medium text-destructive break-keep">{dateError}</p>
              )}
              {isShortNotice && (
                <p className="flex items-start gap-1 text-[11px] text-[#B01E23] break-keep">
                  <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />
                  {t('c.teacher.homeroom.seating.TransferRequestDialog.9')}
                </p>
              )}
            </div>

            {/* 가는 학교 */}
            <div className="space-y-1.5">
              <Label htmlFor="transfer-destination" className="text-xs font-bold text-slate-700">{t('c.teacher.homeroom.seating.TransferRequestDialog.10')}</Label>
              <Input
                id="transfer-destination"
                value={form.destination}
                onChange={(e) => setForm((f) => ({ ...f, destination: e.target.value }))}
                maxLength={100}
                className="h-11"
              />
              <p className="text-[11px] text-slate-500">{t('c.teacher.homeroom.seating.TransferRequestDialog.11')}</p>
            </div>

            {/* 사유 */}
            <div className="space-y-1.5">
              <Label htmlFor="transfer-reason" className="text-xs font-bold text-slate-700">{t('c.teacher.homeroom.seating.TransferRequestDialog.12')}</Label>
              <Input
                id="transfer-reason"
                value={form.reason}
                onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                maxLength={200}
                className="h-11"
              />
            </div>

            {/* 신청 후 할 일 안내 */}
            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#2471B2]">
                <ClipboardList className="w-4 h-4 shrink-0" />
                {t('c.teacher.homeroom.seating.TransferRequestDialog.13')}
              </p>
              <ol className="list-decimal pl-5 space-y-0.5 text-[11px] text-slate-700 break-keep">
                <li>{t('c.teacher.homeroom.seating.TransferRequestDialog.14')}</li>
                <li>{t('c.teacher.homeroom.seating.TransferRequestDialog.15')}</li>
                <li>{t('c.teacher.homeroom.seating.TransferRequestDialog.16')}</li>
              </ol>
              <p className="text-[11px] text-slate-500 break-keep">
                {t('c.teacher.homeroom.seating.TransferRequestDialog.17')}{' '} <b className="text-slate-700">{t('c.teacher.homeroom.seating.TransferRequestDialog.19')}</b> {' '}{t('c.teacher.homeroom.seating.TransferRequestDialog.18')}
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)} className="min-h-11 sm:min-h-10">
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={submitting} className="min-h-11 sm:min-h-10">
                {submitting && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
                {submitting ? t('c.teacher.homeroom.seating.TransferRequestDialog.20') : isEdit ? t('c.teacher.homeroom.seating.TransferRequestDialog.21') : t('c.teacher.homeroom.HomeroomAttendanceTab.14')}
              </Button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
