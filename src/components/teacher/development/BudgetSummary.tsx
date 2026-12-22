'use client';

import React from 'react';
import { Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import type { StaffDevGroup } from '@/lib/types/staffDevelopment';

/** 상세 모달의 활동비 블록 — 배정 내역 표시, 담당자에게는 [배정/변경] 버튼 */
export function BudgetSummary({ group, canAllocate, onAllocate }: { group: StaffDevGroup; canAllocate: boolean; onAllocate: () => void }) {
  const b = group.budget;
  const headcountChanged = b?.mode === 'per_member' && b.headcountBasis === 'members' && b.headcount !== group.members.length;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#c49832]/40 bg-[#c49832]/5 p-3">
      <div className="flex min-w-0 items-start gap-2">
        <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-[#7a5d16]" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-700">활동비</p>
          {b ? (
            <>
              <p className="text-base font-black tabular-nums text-slate-900">{formatMoney(b.totalAmount, b.currency)}</p>
              <p className="break-keep text-xs text-slate-600">
                {b.mode === 'per_member'
                  ? `1인당 ${formatMoney(b.perMemberAmount || 0, b.currency)} × ${b.headcount}명${b.headcountBasis === 'manual' ? ' (직접 입력 인원)' : ''}`
                  : '총 운영비 배정'}
                {` · ${b.allocatedByName} ${new Date(b.allocatedAt).toLocaleDateString('ko-KR')}`}
              </p>
              {b.note && <p className="mt-0.5 whitespace-pre-wrap break-keep text-xs text-slate-700">{b.note}</p>}
              {headcountChanged && canAllocate && (
                <p className="mt-0.5 text-xs font-semibold text-destructive">
                  배정 후 회원 수가 {b.headcount}명 → {group.members.length}명으로 바뀌었습니다. 필요하면 다시 배정해 주세요.
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-600">아직 배정되지 않았습니다.</p>
          )}
        </div>
      </div>
      {canAllocate && (
        <Button variant="gold" className="h-11 shrink-0" onClick={onAllocate}>
          {b ? '활동비·회비 관리' : '활동비 배정'}
        </Button>
      )}
    </div>
  );
}
