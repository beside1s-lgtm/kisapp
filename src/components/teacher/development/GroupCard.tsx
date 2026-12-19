'use client';

import React from 'react';
import { CalendarDays, Clock, Crown, Loader2, MapPin, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { StaffDevGroup } from '@/lib/types/staffDevelopment';
import { attendedHours } from '@/lib/services/staffDevelopmentService';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import { KIND_META, STATUS_META, formatPeriod } from './constants';

interface Props {
  group: StaffDevGroup;
  myEmail: string;
  busy?: boolean;
  onOpen: () => void;
  onJoin: () => void;
}

export function GroupCard({ group, myEmail, busy, onOpen, onJoin }: Props) {
  const meta = KIND_META[group.kind];
  const status = STATUS_META[group.status];
  const isMember = group.memberEmails.includes(myEmail);
  const isLeader = group.leaderEmail === myEmail;
  const full = group.capacity > 0 && group.members.length >= group.capacity;
  const myHours = isMember ? attendedHours(group, myEmail) : 0;
  const period = formatPeriod(group);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group flex min-w-0 cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 shadow-2xs transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <span className={cn('whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-bold', status.className)}>
              {status.label}
            </span>
            {group.category && (
              <span className="whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                {group.category}
              </span>
            )}
            {isLeader ? (
              <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-md border border-[#c49832]/40 bg-[#c49832]/10 px-1.5 py-0.5 text-[11px] font-bold text-[#7a5d16]">
                <Crown className="h-3 w-3" />
                {meta.leaderLabel}
              </span>
            ) : (
              isMember && (
                <span className="whitespace-nowrap rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  참여중
                </span>
              )
            )}
          </div>
          <h3 className="break-keep text-base font-bold leading-snug text-slate-900">{group.title}</h3>
          <p className="mt-0.5 text-xs text-slate-600">
            {meta.leaderLabel} {group.leaderName}
            {group.instructor ? ` · 강사 ${group.instructor}` : ''}
          </p>
        </div>
      </div>

      {group.description && <p className="line-clamp-2 break-keep text-sm text-slate-700">{group.description}</p>}

      <div className="grid gap-1 text-xs text-slate-700">
        {group.schedule && (
          <span className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span className="truncate">{group.schedule}</span>
          </span>
        )}
        {period && (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            {period}
          </span>
        )}
        {group.location && (
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span className="truncate">{group.location}</span>
          </span>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-700">
          <span className="flex items-center gap-1 whitespace-nowrap">
            <Users className="h-3.5 w-3.5" />
            {group.members.length}
            {group.capacity > 0 ? ` / ${group.capacity}명` : '명'}
          </span>
          <span className="whitespace-nowrap">
            {meta.activityLabel} {group.activities.length}회
          </span>
          {group.budget && (
            <span className="whitespace-nowrap text-[#7a5d16]">
              활동비 {formatMoney(group.budget.totalAmount, group.budget.currency)}
            </span>
          )}
          {isMember && (
            <span className="whitespace-nowrap text-primary">
              내 참석 {myHours}시간
              {group.kind === 'training' && group.requiredHours > 0 ? ` / ${group.requiredHours}` : ''}
            </span>
          )}
        </div>
        {!isMember && group.status === 'recruiting' && (
          <Button
            size="sm"
            className="h-11 shrink-0 px-4"
            disabled={busy || full}
            onClick={(e) => {
              e.stopPropagation();
              onJoin();
            }}
          >
            {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
            {full ? '정원 마감' : '참여 신청'}
          </Button>
        )}
      </div>
    </div>
  );
}
