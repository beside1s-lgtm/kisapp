'use client';

import React from 'react';
import { Crown, UserMinus, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { StaffDevGroup } from '@/lib/types/staffDevelopment';
import { attendedHours } from '@/lib/services/staffDevelopmentService';
import { KIND_META } from './constants';

interface Props {
  group: StaffDevGroup;
  canManage: boolean;
  onInvite: () => void;
  onRemove: (email: string, name: string) => void;
}

export function MembersPanel({ group, canManage, onInvite, onRemove }: Props) {
  const meta = KIND_META[group.kind];
  const showCompletion = group.kind === 'training' && group.requiredHours > 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">
          회원 {group.members.length}명{group.capacity > 0 ? ` / 정원 ${group.capacity}명` : ''}
        </p>
        {canManage && (
          <Button variant="outline" size="sm" className="h-11 shrink-0" onClick={onInvite}>
            <UserPlus className="mr-1.5 h-4 w-4" /> 회원 추가
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="bg-slate-100 text-xs text-slate-700">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">이름</th>
              <th className="px-3 py-2 text-left font-semibold">부서</th>
              <th className="px-3 py-2 text-right font-semibold">참석 시간</th>
              {showCompletion && <th className="px-3 py-2 text-center font-semibold">이수</th>}
              {canManage && <th className="w-14 px-2 py-2" aria-label="관리" />}
            </tr>
          </thead>
          <tbody className="divide-y">
            {group.members.map((m) => {
              const hours = attendedHours(group, m.email);
              const done = showCompletion && hours >= group.requiredHours;
              const isLeader = m.email === group.leaderEmail;
              return (
                <tr key={m.email}>
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">
                    <span className="inline-flex items-center gap-1">
                      {m.name}
                      {isLeader && (
                        <span className="inline-flex items-center gap-0.5 rounded border border-[#c49832]/40 bg-[#c49832]/10 px-1 text-[11px] font-bold text-[#7a5d16]">
                          <Crown className="h-3 w-3" />
                          {meta.leaderLabel}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">{m.dept || '-'}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{hours}시간</td>
                  {showCompletion && (
                    <td className="px-3 py-2 text-center">
                      <span
                        className={
                          done
                            ? 'whitespace-nowrap rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800'
                            : 'whitespace-nowrap rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700'
                        }
                      >
                        {done ? '이수' : '미이수'}
                      </span>
                    </td>
                  )}
                  {canManage && (
                    <td className="px-2 py-1 text-right">
                      {!isLeader && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-11 w-11 text-slate-600 hover:text-destructive"
                          aria-label={`${m.name} 제외`}
                          onClick={() => onRemove(m.email, m.name)}
                        >
                          <UserMinus className="h-4 w-4" />
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
