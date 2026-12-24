'use client';

import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { StaffDevPlanReport } from '@/lib/types/staffDevPlan';

const STATUS: Record<string, { label: string; className: string }> = {
  approved: { label: '계획 승인', className: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
  pending: { label: '결재 중', className: 'bg-primary/10 text-primary border-primary/30' },
  rejected: { label: '계획 반려', className: 'bg-destructive/10 text-destructive border-destructive/30' },
  recalled: { label: '기안 회수', className: 'bg-slate-100 text-slate-700 border-slate-300' },
  draft: { label: '임시 저장', className: 'bg-slate-100 text-slate-700 border-slate-300' },
};
const BOX = 'shrink-0 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-xs font-bold';

/** 운영 계획서 결재 상태 — 누르면 결재 문서로 이동 */
export function PlanReportBadge({ report, written }: { report?: StaffDevPlanReport; written: boolean }) {
  if (!report) {
    return <span className={cn(BOX, 'border-slate-300 bg-slate-100 text-slate-700')}>{written ? '계획 작성 중' : '계획 없음'}</span>;
  }
  const s = STATUS[report.status] || { label: '결재 문서', className: 'bg-slate-100 text-slate-700 border-slate-300' };
  return (
    <Link href={`/documents/${report.docId}`} className="-my-3 flex min-h-11 shrink-0 items-center" title={report.docNo || undefined}>
      <span className={cn(BOX, s.className)}>{s.label}</span>
    </Link>
  );
}
