'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Network } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import { fetchStaffDevSpent } from '@/lib/services/staffDevFinanceService';
import { getUsersDirectory } from '@/lib/services/userService';
import type { StaffDevCurrency, StaffDevGroup, StaffDevKind } from '@/lib/types/staffDevelopment';
import { KIND_META, STATUS_META } from './constants';

interface Props {
  groups: StaffDevGroup[];
  schoolYear: number;
  /** 조직도 연수 업무(연수/수업나눔 등) 담당자 이메일 */
  managerEmails: string[];
  onAllocate: (group: StaffDevGroup) => void;
  onOpen: (group: StaffDevGroup) => void;
  /** 값이 바뀌면 사용액을 다시 불러온다 (관리·상세 창을 닫았을 때) */
  refreshKey: string;
}

type KindFilter = 'all' | StaffDevKind;
const KINDS: StaffDevKind[] = ['training', 'club', 'research'];

/** 통화별 합계 문자열 (예: 12,000,000동 · 300,000원) */
function sumByCurrency(groups: StaffDevGroup[]): string {
  const sums = new Map<StaffDevCurrency, number>();
  groups.forEach((g) => {
    if (g.budget) sums.set(g.budget.currency, (sums.get(g.budget.currency) || 0) + g.budget.totalAmount);
  });
  if (sums.size === 0) return '0';
  return Array.from(sums.entries())
    .map(([c, v]) => formatMoney(v, c))
    .join(' · ');
}

/** 담당자 전용 [활동비] 탭 — 학년도 전체 모임의 활동비 배정 현황 */
export function BudgetOverview({ groups, schoolYear, managerEmails, onAllocate, onOpen, refreshKey }: Props) {
  const [kind, setKind] = useState<KindFilter>('all');
  /** 모임별 활동비 사용액 (null: 불러오지 못함) */
  const [spent, setSpent] = useState<Record<string, number | null>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const visible = useMemo(() => (kind === 'all' ? groups : groups.filter((g) => g.kind === kind)), [groups, kind]);
  const unallocated = visible.filter((g) => !g.budget && g.status !== 'closed').length;

  useEffect(() => {
    let alive = true;
    groups
      .filter((g) => g.budget)
      .forEach((g) => {
        fetchStaffDevSpent(g.id)
          .catch(() => null)
          .then((v) => alive && setSpent((prev) => ({ ...prev, [g.id]: v })));
      });
    return () => {
      alive = false;
    };
  }, [groups, refreshKey]);

  useEffect(() => {
    if (managerEmails.length === 0) return;
    getUsersDirectory()
      .then((users) => {
        const map: Record<string, string> = {};
        users.forEach((u) => {
          if (u.email) map[u.email.toLowerCase()] = u.name || u.email;
        });
        setNames(map);
      })
      .catch(() => {});
  }, [managerEmails.length]);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-lg border bg-slate-50 px-3 py-2">
        <Network className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
        <p className="break-keep text-sm text-slate-700">
          <span className="font-semibold">업무 담당</span>{' '}
          {managerEmails.length > 0 ? managerEmails.map((e) => names[e] || e).join(', ') : '지정되지 않음'}
          <span className="block text-xs text-slate-600">
            [설정 &gt; 조직도 &gt; 업무 담당 설정]에서 &lsquo;연수&rsquo;가 들어간 업무(예: 연수/수업나눔)에 배정된 교원이 담당합니다.
          </span>
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {KINDS.map((k) => {
          const list = groups.filter((g) => g.kind === k);
          return (
            <div key={k} className="rounded-xl border bg-card p-3 shadow-2xs">
              <p className="text-xs font-semibold text-slate-600">{KIND_META[k].label}</p>
              <p className="mt-1 break-keep text-lg font-black tabular-nums text-slate-900">{sumByCurrency(list)}</p>
              <p className="text-xs text-slate-600">
                배정 {list.filter((g) => g.budget).length} / {list.length}개 모임
              </p>
            </div>
          );
        })}
      </div>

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
