'use client';

import React from 'react';
import { format } from 'date-fns';
import { CalendarClock } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';

interface AbsenceDocDateFieldsProps {
  applyDate: string;
  onApplyDateChange: (value: string) => void;
  confirmDate: string;
  onConfirmDateChange: (value: string) => void;
}

/**
 * 결석계 수정 창 — 담임 전용 문서 날짜(작성일·확인일) 입력
 * 전화로 먼저 확인한 뒤 결재가 늦어진 경우, 이미 결재된 결석계의 서식 날짜를 실제 신청·확인일로 바로잡는다.
 */
export function AbsenceDocDateFields({
  applyDate,
  onApplyDateChange,
  confirmDate,
  onConfirmDateChange,
}: AbsenceDocDateFieldsProps) {
  const { t } = useTranslation();
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  return (
    <div className="space-y-1.5 p-3 bg-amber-50/70 rounded-xl border border-amber-200">
      <span className="font-bold text-slate-700 text-xs flex items-center gap-1">
        <CalendarClock className="w-3.5 h-3.5 text-amber-700" />
        {t('c.parents_apply.AbsenceDocDateFields.1')}{' '} <span className="font-normal text-slate-500">{t('c.parents_apply.AbsenceDocDateFields.2')}</span>
      </span>
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0">
          <label htmlFor="absence-edit-apply-date" className="text-[10px] text-slate-600 font-semibold block mb-0.5">
            {t('c.document_view.83')}{' '} <span className="text-red-500" aria-hidden="true">*</span>
            <span className="sr-only">{t('c.document_view.84')}</span>
          </label>
          <Input
            id="absence-edit-apply-date"
            type="date"
            value={applyDate}
            max={todayStr}
            aria-required="true"
            onChange={(e) => onApplyDateChange(e.target.value)}
            className={cn('h-8 text-xs font-mono bg-white', !applyDate && 'border-destructive')}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="absence-edit-confirm-date" className="text-[10px] text-slate-600 font-semibold block mb-0.5">
            {t('c.document_view.86')}{' '} <span className="text-red-500" aria-hidden="true">*</span>
            <span className="sr-only">{t('c.document_view.84')}</span>
          </label>
          <Input
            id="absence-edit-confirm-date"
            type="date"
            value={confirmDate}
            max={todayStr}
            aria-required="true"
            onChange={(e) => onConfirmDateChange(e.target.value)}
            className={cn('h-8 text-xs font-mono bg-white', !confirmDate && 'border-destructive')}
          />
        </div>
      </div>
      <p className="text-[10px] text-slate-500 leading-relaxed break-keep">
        {t('c.parents_apply.AbsenceDocDateFields.3')}
      </p>
    </div>
  );
}
