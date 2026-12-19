'use client';

import React from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { StaffDevActivity, StaffDevGroup } from '@/lib/types/staffDevelopment';
import { KIND_META, totalHours } from './constants';

interface Props {
  group: StaffDevGroup;
  canManage: boolean;
  myEmail: string;
  onAdd: () => void;
  onEdit: (activity: StaffDevActivity) => void;
  onDelete: (activity: StaffDevActivity) => void;
}

export function ActivitiesPanel({ group, canManage, myEmail, onAdd, onEdit, onDelete }: Props) {
  const label = KIND_META[group.kind].activityLabel;
  const list = [...group.activities].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">
          {label} {group.activities.length}회 · 누적 {totalHours(group)}시간
        </p>
        {canManage && (
          <Button size="sm" className="h-11 shrink-0" onClick={onAdd} disabled={group.members.length === 0}>
            <Plus className="mr-1.5 h-4 w-4" /> {label} 기록
          </Button>
        )}
      </div>

      {list.length === 0 ? (
        <p className="rounded-lg border border-dashed py-8 text-center text-sm text-slate-600">
          아직 {label} 기록이 없습니다.
          {canManage && ' [기록] 버튼으로 날짜·내용·참석자를 남겨 주세요.'}
        </p>
      ) : (
        <ul className="space-y-2">
          {list.map((a) => {
            const attended = a.attendees.includes(myEmail);
            return (
              <li key={a.id} className="rounded-lg border bg-card p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                      <span className="whitespace-nowrap font-semibold tabular-nums">{a.date}</span>
                      <span className="whitespace-nowrap">{a.hours}시간</span>
                      <span className="whitespace-nowrap">참석 {a.attendees.length}명</span>
                      {group.memberEmails.includes(myEmail) && (
                        <span className={attended ? 'whitespace-nowrap font-bold text-emerald-700' : 'whitespace-nowrap font-bold text-destructive'}>
                          {attended ? '나: 참석' : '나: 불참'}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 break-keep font-semibold text-slate-900">{a.title}</p>
                    {a.content && <p className="mt-1 whitespace-pre-wrap break-keep text-sm text-slate-700">{a.content}</p>}
                  </div>
                  {canManage && (
                    <div className="flex shrink-0">
                      <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="기록 수정" onClick={() => onEdit(a)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 text-slate-600 hover:text-destructive"
                        aria-label="기록 삭제"
                        onClick={() => onDelete(a)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
