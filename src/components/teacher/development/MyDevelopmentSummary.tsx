'use client';

import React, { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { attendedHours } from '@/lib/services/staffDevelopmentService';
import type { StaffDevGroup, StaffDevKind } from '@/lib/types/staffDevelopment';
import { KIND_META, STATUS_META } from './constants';

interface Props {
  groups: StaffDevGroup[];
  myEmail: string;
  schoolYear: number;
  onOpen: (group: StaffDevGroup) => void;
}

const KINDS: StaffDevKind[] = ['training', 'club', 'research'];

export function MyDevelopmentSummary({ groups, myEmail, schoolYear, onOpen }: Props) {
  const mine = useMemo(() => groups.filter((g) => g.memberEmails.includes(myEmail)), [groups, myEmail]);

  const stats = KINDS.map((k) => {
    const list = mine.filter((g) => g.kind === k);
    return { kind: k, count: list.length, hours: list.reduce((s, g) => s + attendedHours(g, myEmail), 0) };
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.kind} className="rounded-xl border bg-card p-3 text-center shadow-2xs">
            <p className="truncate text-xs font-semibold text-slate-600">{KIND_META[s.kind].label}</p>
            <p className="mt-1 text-xl font-black text-slate-900 tabular-nums">{s.count}</p>
            <p className="text-xs text-primary tabular-nums">{s.hours}시간</p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-100 text-xs text-slate-700">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">구분</th>
              <th className="px-3 py-2 text-left font-semibold">이름</th>
              <th className="px-3 py-2 text-left font-semibold">역할</th>
              <th className="px-3 py-2 text-left font-semibold">상태</th>
              <th className="px-3 py-2 text-right font-semibold">참석</th>
              <th className="px-3 py-2 text-right font-semibold">인정 시간</th>
              <th className="px-3 py-2 text-center font-semibold">이수</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {mine.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-600">
                  {schoolYear}학년도에 참여한 연수·동아리·연구회가 없습니다.
                </td>
              </tr>
            ) : (
              mine.map((g) => {
                const hours = attendedHours(g, myEmail);
                const attended = g.activities.filter((a) => a.attendees.includes(myEmail)).length;
                const needs = g.kind === 'training' && g.requiredHours > 0;
                const done = needs && hours >= g.requiredHours;
                return (
                  <tr key={g.id} className="cursor-pointer hover:bg-accent" onClick={() => onOpen(g)}>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">{KIND_META[g.kind].label}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      <button type="button" className="min-h-11 text-left underline-offset-2 hover:underline break-keep">
                        {g.title}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                      {g.leaderEmail === myEmail ? KIND_META[g.kind].leaderLabel : '회원'}
                    </td>
                    <td className="px-3 py-2">
                      <span className={cn('whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-bold', STATUS_META[g.status].className)}>
                        {STATUS_META[g.status].label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                      {attended}/{g.activities.length}회
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                      {hours}
                      {needs ? ` / ${g.requiredHours}` : ''}시간
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-center">
                      {needs ? (
                        <span className={done ? 'font-bold text-emerald-700' : 'font-semibold text-slate-600'}>{done ? '이수' : '미이수'}</span>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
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
