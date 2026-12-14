'use client';

import React from 'react';
import { format } from 'date-fns';
import { CalendarClock } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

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
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  return (
    <div className="space-y-1.5 p-3 bg-amber-50/70 rounded-xl border border-amber-200">
      <span className="font-bold text-slate-700 text-xs flex items-center gap-1">
        <CalendarClock className="w-3.5 h-3.5 text-amber-700" />
        문서 날짜 <span className="font-normal text-slate-500">(담임 전용)</span>
      </span>
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0">
          <label htmlFor="absence-edit-apply-date" className="text-[10px] text-slate-600 font-semibold block mb-0.5">
            문서 작성일 <span className="text-red-500" aria-hidden="true">*</span>
            <span className="sr-only">(필수)</span>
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
            확인일 <span className="text-red-500" aria-hidden="true">*</span>
            <span className="sr-only">(필수)</span>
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
        작성일은 결석계 하단 날짜, 확인일은 확인서 3번 항목과 하단 날짜에 기재됩니다. 오늘 이후 날짜는 지정할 수 없습니다.
      </p>
    </div>
  );
}
