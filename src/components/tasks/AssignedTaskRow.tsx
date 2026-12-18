'use client';

import React from 'react';
import type { DepartmentTask } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CalendarCheck, FileUp, Repeat, CheckCircle2, EyeOff, Eye } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isDepartmentTaskUnreadFor } from '@/lib/services/departmentTaskService';
import { buildAssignedTaskGoogleCalendarUrl } from '@/lib/services/calendarExportService';

/**
 * '나의 업무' 대시보드의 할당 업무 한 줄 (나에게 할당된 업무 / 완료한 업무 탭 공용).
 * - variant 'assigned': 마감일·미제출 강조, +캘린더, [제출]/[수정]
 * - variant 'completed': 제출 일시 표시, [수정](제출 내용 열람·재제출)
 */
interface AssignedTaskRowProps {
  task: DepartmentTask;
  myEmail: string;
  variant?: 'assigned' | 'completed';
  onOpen: (task: DepartmentTask) => void;
  /** 완료 목록 전용: 내 목록에서 숨기기 / 다시 표시 */
  onToggleHidden?: (task: DepartmentTask) => void;
}

/** 이 업무를 내 목록에서 숨겼는지 */
export function isTaskHiddenFor(task: DepartmentTask, myEmail: string): boolean {
  return (task.hiddenBy || []).some(e => (e || '').toLowerCase() === myEmail);
}

/** 내가 이 업무를 제출(확인 완료 포함)했는지 */
export function isTaskSubmittedBy(task: DepartmentTask, myEmail: string): boolean {
  return !!task.submissions?.[myEmail];
}

/**
 * '완료한 업무' 탭으로 옮길지 여부.
 * 반복(루틴) 업무는 주기마다 다시 제출해야 하므로 항상 '나에게 할당된 업무'에 남긴다.
 */
export function isTaskDoneForMe(task: DepartmentTask, myEmail: string): boolean {
  // 전출 건강기록부 요청은 보건교사 중 한 명이 처리(출력 완료)하면 모두에게 끝난 업무
  if (task.transferHealthRecord && task.status === 'completed') return true;
  return task.category !== 'routine' && isTaskSubmittedBy(task, myEmail);
}

/**
 * 요청자 쪽 '요청 업무 > 완료' 목록으로 옮길지 여부.
 * 요청자가 제출 현황을 확인하고 [업무 완료]를 눌렀거나(requesterConfirmedAt), [업무 마감]한 업무.
 * (전원 제출로 자동 '업무 완료'가 된 업무는 요청자가 확인하기 전까지 진행 중에 남긴다)
 */
export function isRequesterDone(task: DepartmentTask): boolean {
  return !!task.requesterConfirmedAt || task.status === 'closed';
}

function formatSubmittedAt(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function AssignedTaskRow({ task, myEmail, variant = 'assigned', onOpen, onToggleHidden }: AssignedTaskRowProps) {
  const hidden = isTaskHiddenFor(task, myEmail);
  const sub = task.submissions?.[myEmail];
  const isSubmitted = !!sub;
  const isUnread = variant === 'assigned' && isDepartmentTaskUnreadFor(task, myEmail);
  const isCompletedView = variant === 'completed';

  return (
    <div
      className={cn(
        'p-2 rounded-xl border shadow-xs hover:border-indigo-300 transition-all flex items-center justify-between gap-2',
        isCompletedView ? 'bg-slate-50/70' : 'bg-white',
        isUnread ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
      )}
    >
      <div className="space-y-0.5 min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          {isUnread && (
            <Badge className="bg-rose-500 text-white text-[9px] px-1 py-0 font-black">NEW</Badge>
          )}
          {task.taskType === 'html_draft' && (
            <Badge className="bg-indigo-100 text-indigo-700 border-0 text-[9px] px-1 py-0 font-bold" title="입력 내용이 기안문 [붙임] 표로 취합됩니다">
              기안 연동
            </Badge>
          )}
          {task.category === 'routine' && (
            <Badge className="bg-purple-600 text-white text-[9px] px-1 py-0 font-bold flex items-center gap-0.5">
              <Repeat className="w-2.5 h-2.5" />
              <span>{task.routineConfig?.cycle === 'weekly' ? '루틴 (주간)' : '루틴 (월간)'}</span>
            </Badge>
          )}
          <Badge className="bg-indigo-600 text-white text-[9px] px-1 py-0 font-bold">
            {task.creatorDept || '부서'}
          </Badge>
          <span className="text-[10px] text-slate-500">{task.creatorName}</span>
          {isCompletedView ? (
            <span className="text-[10px] text-slate-500 whitespace-nowrap">
              제출: {formatSubmittedAt(sub?.submittedAt) || '-'}
            </span>
          ) : (
            <span className="text-[10px] text-rose-600 font-semibold whitespace-nowrap">마감: {task.deadline}</span>
          )}
          {isSubmitted ? (
            <Badge className="bg-emerald-500 text-white text-[8px] px-1 py-0 font-bold flex items-center gap-0.5">
              {isCompletedView && <CheckCircle2 className="w-2.5 h-2.5" />}
              완료
            </Badge>
          ) : (
            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 text-[8px] px-1 py-0 font-semibold">
              미제출
            </Badge>
          )}
        </div>
        <h4 className={cn('font-bold text-xs truncate', isCompletedView ? 'text-slate-600' : 'text-slate-900')}>{task.title}</h4>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isCompletedView && onToggleHidden && (
          <TaskHideButton hidden={hidden} onClick={() => onToggleHidden(task)} />
        )}
        {!isCompletedView && task.deadline && (
          <a
            href={buildAssignedTaskGoogleCalendarUrl(task)}
            target="_blank"
            rel="noopener noreferrer"
            className="h-6 px-1.5 text-[10px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg flex items-center gap-1 shrink-0 transition-colors whitespace-nowrap shadow-2xs"
            title="이 업무 구글 캘린더에 바로 등록"
          >
            <CalendarCheck className="w-2.5 h-2.5 text-indigo-600" />
            <span>+캘린더</span>
          </a>
        )}

        <Button
          size="sm"
          onClick={() => onOpen(task)}
          className={cn(
            'h-6 px-2 text-[10px] font-extrabold rounded-lg shadow-xs flex items-center gap-1 shrink-0',
            isSubmitted
              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
          )}
        >
          <FileUp className="w-2.5 h-2.5 text-amber-300" />
          <span>{isSubmitted ? '수정' : '제출'}</span>
        </Button>
      </div>
    </div>
  );
}

/** 완료 업무 숨기기/다시 표시 버튼 (나의 업무 할당·요청 완료 목록 공용) */
export function TaskHideButton({ hidden, onClick }: { hidden: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className="h-6 px-1.5 text-[10px] font-bold text-slate-600 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg flex items-center gap-1 shrink-0 whitespace-nowrap"
      title={hidden ? '내 목록에 다시 표시합니다' : '내 목록에서만 숨깁니다 (데이터와 다른 사람 화면은 그대로)'}
    >
      {hidden ? <Eye className="w-2.5 h-2.5" /> : <EyeOff className="w-2.5 h-2.5" />}
      <span>{hidden ? '다시 표시' : '숨기기'}</span>
    </button>
  );
}
