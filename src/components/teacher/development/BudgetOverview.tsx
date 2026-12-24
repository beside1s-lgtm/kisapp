'use client';

import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import type { SpentMap } from '@/lib/staff-dev/distribution';
import type { StaffDevGroup, StaffDevKind } from '@/lib/types/staffDevelopment';
import { KIND_META, STATUS_META } from './constants';

interface Props {
  groups: StaffDevGroup[];
  schoolYear: number;
  /** 모임별 활동비 사용액 (null: 불러오지 못함) */
  spent: SpentMap;
  onAllocate: (group: StaffDevGroup) => void;
  onOpen: (group: StaffDevGroup) => void;
}

type KindFilter = 'all' | StaffDevKind;
const KINDS: StaffDevKind[] = ['training', 'club', 'research'];

/** [운영 관리] 탭의 모임별 활동비 배정 표 */
export function BudgetOverview({ groups, schoolYear, spent, onAllocate, onOpen }: Props) {
  const [kind, setKind] = useState<KindFilter>('all');
  const visible = useMemo(() => (kind === 'all' ? groups : groups.filter((g) => g.kind === kind)), [groups, kind]);
  const unallocated = visible.filter((g) => !g.budget && g.status !== 'closed').length;

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar">
        {(['all', ...KINDS] as KindFilter[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={cn(
              'min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition-colors',
              kind === k ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background text-slate-700 hover:bg-accent'
            )}
          >
            {k === 'all' ? '전체' : KIND_META[k].label}
          </button>
        ))}
        {unallocated > 0 && (
          <span className="flex shrink-0 items-center whitespace-nowrap px-2 text-sm font-semibold text-destructive">
            미배정 {unallocated}개
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="bg-slate-100 text-xs text-slate-700">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">구분</th>
              <th className="px-3 py-2 text-left font-semibold">이름</th>
              <th className="px-3 py-2 text-left font-semibold">운영자</th>
              <th className="px-3 py-2 text-left font-semibold">상태</th>
              <th className="px-3 py-2 text-right font-semibold">회원</th>
              <th className="px-3 py-2 text-left font-semibold">산정</th>
              <th className="px-3 py-2 text-right font-semibold">배정액</th>
              <th className="px-3 py-2 text-right font-semibold">사용액</th>
              <th className="px-3 py-2 text-right font-semibold">잔액</th>
              <th className="w-28 px-2 py-2" aria-label="배정" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {visible.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-slate-600">
                  {schoolYear}학년도에 등록된 모임이 없습니다.
                </td>
              </tr>
            ) : (
              visible.map((g) => {
                const b = g.budget;
                const used = spent[g.id];
                const money = (n: number) => (!b ? '-' : used === undefined ? '…' : used === null ? '확인 불가' : formatMoney(n, b.currency));
                return (
                  <tr key={g.id}>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">{KIND_META[g.kind].label}</td>
                    <td className="px-3 py-2">
                      <button type="button" onClick={() => onOpen(g)} className="min-h-11 text-left font-medium text-slate-900 underline-offset-2 hover:underline break-keep">
                        {g.title}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">{g.leaderName}</td>
                    <td className="px-3 py-2">
                      <span className={cn('whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-bold', STATUS_META[g.status].className)}>
                        {STATUS_META[g.status].label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{g.members.length}명</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-700 tabular-nums">
                      {!b ? '-' : b.mode === 'per_member' ? `${formatMoney(b.perMemberAmount || 0, b.currency)} × ${b.headcount}명` : '총액'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">
                      {b ? formatMoney(b.totalAmount, b.currency) : <span className="font-normal text-slate-500">미배정</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{money(used || 0)}</td>
                    <td className={cn('whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums', b && (used || 0) > b.totalAmount && 'text-destructive')}>
                      {money((b?.totalAmount || 0) - (used || 0))}
                    </td>
                    <td className="px-2 py-1 text-right">
                      <Button variant={b ? 'outline' : 'gold'} size="sm" className="h-11" onClick={() => onAllocate(g)}>
                        {b ? '관리' : '배정'}
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
