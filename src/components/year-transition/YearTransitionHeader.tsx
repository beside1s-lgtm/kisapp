'use client';

import { ArrowRight, ArrowRightLeft, CalendarRange, Lock, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type Props = {
  sourceYear: number;
  targetYear: number;
  summary: { error: number; warn: number; ok: number; pending: number };
  /** 실행 권한 (관리자·시스템 설정 담당자) */
  canRun: boolean;
  /** 버튼 아래 안내 (실행을 막는 사유 요약 등) */
  runHint: string;
  onOpenRun: () => void;
};

/** 학년도 전환 준비 상단 요약 + [학년도 전환] 버튼 */
export function YearTransitionHeader({ sourceYear, targetYear, summary, canRun, runHint, onOpenRun }: Props) {
  return (
    <div className="rounded-xl border bg-card p-3 sm:p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          <CalendarRange className="w-5 h-5 text-primary shrink-0" />
          <h1 className="text-base sm:text-lg font-extrabold text-foreground break-keep">학년도 전환 준비</h1>
          <span className="inline-flex items-center gap-1 text-sm font-bold whitespace-nowrap">
            <span className="text-slate-600">{sourceYear}학년도</span>
            <ArrowRight className="w-4 h-4 text-slate-500" />
            <span className="text-primary">{targetYear}학년도</span>
          </span>
        </div>
        <p className="text-xs text-slate-600 break-keep flex items-start gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
          여기서 작업한 내용은 차년도 초안에만 저장되며 {sourceYear}학년도 조직도·학생 학적·출석부는 바뀌지 않습니다.
        </p>
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          <Badge variant="outline" className="whitespace-nowrap border-rose-300 bg-rose-50 text-rose-800">오류 {summary.error}</Badge>
          <Badge variant="outline" className="whitespace-nowrap border-amber-300 bg-amber-50 text-amber-900">확인 {summary.warn}</Badge>
          <Badge variant="outline" className="whitespace-nowrap border-emerald-300 bg-emerald-50 text-emerald-800">완료 {summary.ok}</Badge>
          <Badge variant="outline" className="whitespace-nowrap border-slate-300 bg-slate-50 text-slate-700">준비 중 {summary.pending}</Badge>
        </div>
      </div>
      <div className="flex flex-col items-stretch sm:items-end gap-1 shrink-0">
        <Button disabled={!canRun} onClick={onOpenRun} className="h-11 px-5 font-bold gap-1.5">
          {canRun ? <ArrowRightLeft className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          {targetYear}학년도로 전환
        </Button>
        <span className="text-[11px] text-slate-600 break-keep sm:text-right max-w-[260px]">
          {canRun ? runHint : '전환 실행은 관리자·시스템 설정 담당자만 할 수 있습니다.'}
        </span>
      </div>
    </div>
  );
}
