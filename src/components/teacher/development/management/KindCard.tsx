'use client';

import React from 'react';
import { ClipboardList, Coins } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonRow } from '@/components/ui/button-row';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import type { KindSummary } from '@/lib/staff-dev/distribution';
import type { StaffDevKind } from '@/lib/types/staffDevelopment';
import type { StaffDevPlan, StaffDevPlanReport } from '@/lib/types/staffDevPlan';
import { KIND_META } from '../constants';
import { PlanReportBadge } from './PlanReportBadge';

/** 연수·동아리·연구회 한 구분의 운영 현황 카드 */
export function KindCard({ kind, summary: s, plan, report, disabled, onDistribute, onPlan }: {
  kind: StaffDevKind;
  summary: KindSummary;
  plan?: StaffDevPlan;
  report?: StaffDevPlanReport;
  disabled: boolean;
  onDistribute: () => void;
  onPlan: () => void;
}) {
  const total = s.budgetTotal || s.allocated;
  const left = total - s.allocated;
  const money = (n: number) => formatMoney(n, s.currency);
  const rows: [string, React.ReactNode, boolean?][] = [
    ['예산 총액', s.budgetTotal ? money(s.budgetTotal) : '미정'],
    ['배정', money(s.allocated)],
    ['미배정 잔액', s.budgetTotal ? money(left) : '-', left < 0],
    ['사용', s.spent === undefined ? '…' : s.spent === null ? '확인 불가' : money(s.spent)],
  ];
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-3 shadow-2xs" aria-label={`${KIND_META[kind].label} 운영 현황`}>
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">{KIND_META[kind].label}</h2>
          <PlanReportBadge report={report} written={!!plan?.purpose.trim()} />
        </div>
        <p className="mt-1 break-keep text-sm text-slate-700 tabular-nums">
          {s.groups}개 · 참여 {s.people}명 · 활동 {s.activities}회 {s.hours}시간
        </p>
        <p className="text-xs text-slate-600 tabular-nums">
          모집중 {s.recruiting} · 운영중 {s.active} · 종료 {s.closed}
        </p>
      </div>
      <dl className="space-y-1 border-t pt-2 text-sm">
        {rows.map(([label, value, bad]) => (
          <div key={label} className="flex items-baseline justify-between gap-2">
            <dt className="shrink-0 text-slate-600">{label}</dt>
            <dd className={cn('text-right font-semibold tabular-nums text-slate-900', bad && 'text-destructive')}>{value}</dd>
          </div>
        ))}
      </dl>
      {(s.unallocatedGroups > 0 || s.otherCurrency > 0) && (
        <p className="break-keep text-xs text-slate-600">
          {[s.unallocatedGroups > 0 && `활동비 미배정 ${s.unallocatedGroups}개`, s.otherCurrency > 0 && `다른 통화로 배정한 ${s.otherCurrency}개는 합계에서 제외`].filter(Boolean).join(' · ')}
        </p>
      )}
      <ButtonRow className="mt-auto [&>button]:flex-1">
        <Button variant="outline" disabled={disabled} onClick={onDistribute}>
          <Coins className="h-4 w-4" /> 예산 배분
        </Button>
        <Button variant="outline" disabled={disabled} onClick={onPlan}>
          <ClipboardList className="h-4 w-4" /> 운영 계획
        </Button>
      </ButtonRow>
    </section>
  );
}
