'use client';

import { AlertTriangle, CheckCircle2, History, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RUN_STEPS } from '@/lib/year-transition/types';
import type { TransitionRunDoc } from '@/lib/year-transition/types';

type Props = {
  /** 지금 준비 중인 차년도 전환 기록 */
  nextRun: TransitionRunDoc | null;
  /** 현재 학년도로 넘어온 지난 전환 기록 */
  lastRun: TransitionRunDoc | null;
  lastHasSnapshot: boolean;
  isAdmin: boolean;
  nameOf: (email: string) => string;
  onOpenRun: () => void;
  /** 'last' = 완료된 지난 전환 되돌리기, 'next' = 중간에 멈춘 전환 되돌리기 */
  onOpenRestore: (which: 'last' | 'next') => void;
};

const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '');

/** 전환 실행·복원 상태 안내 띠 */
export function TransitionStatusBanner({ nextRun, lastRun, lastHasSnapshot, isAdmin, nameOf, onOpenRun, onOpenRestore }: Props) {
  const items: React.ReactNode[] = [];

  if (nextRun && (nextRun.status === 'failed' || nextRun.status === 'running')) {
    const failed = RUN_STEPS.find((s) => nextRun.steps?.[s.id]?.status === 'failed');
    items.push(
      <div key="next" className="rounded-xl border border-rose-300 bg-rose-50 p-3 flex flex-col sm:flex-row sm:items-center gap-2">
        <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0" />
        <div className="flex-1 min-w-0 text-sm text-rose-900 break-keep">
          <b>{nextRun.targetYear}학년도 전환이 {nextRun.status === 'running' ? '진행 중이거나 중간에 멈췄습니다' : '중간에 멈췄습니다'}.</b>{' '}
          {failed ? `'${failed.label}' 단계 실패: ${nextRun.steps[failed.id]?.error || ''}` : `${nameOf(nextRun.startedBy)} · ${fmt(nextRun.heartbeatAt)}`}
          <span className="block text-xs text-rose-800">시스템 학년도는 마지막 단계에서 바뀌므로 아직 {nextRun.sourceYear}학년도입니다. 원인을 고친 뒤 이어서 실행하세요.</span>
        </div>
        {isAdmin && (
          <div className="flex gap-2 shrink-0">
            {nextRun.steps?.snapshot?.status === 'done' && (
              <Button size="sm" variant="outline" className="h-10 gap-1 font-bold border-rose-300" onClick={() => onOpenRestore('next')}>
                <Undo2 className="w-4 h-4" /> 되돌리기
              </Button>
            )}
            <Button size="sm" className="h-10 font-bold" onClick={onOpenRun}>
              이어서 실행
            </Button>
          </div>
        )}
      </div>,
    );
  }

  if (lastRun && lastRun.status === 'completed') {
    items.push(
      <div key="last" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 flex flex-col sm:flex-row sm:items-center gap-2">
        <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
        <div className="flex-1 min-w-0 text-sm text-emerald-950 break-keep">
          <b>{lastRun.targetYear}학년도 전환 완료</b> · {fmt(lastRun.completedAt)} · {nameOf(lastRun.startedBy)}
          <span className="block text-xs text-emerald-900">문제가 있으면 전환 직전 상태로 되돌릴 수 있습니다.</span>
        </div>
        {isAdmin && lastHasSnapshot && (
          <Button variant="outline" size="sm" className="h-10 gap-1 font-bold shrink-0 border-emerald-400" onClick={() => onOpenRestore('last')}>
            <Undo2 className="w-4 h-4" /> 전환 되돌리기
          </Button>
        )}
      </div>,
    );
  }

  const unfinishedRestore = [lastRun, nextRun].find((x) => x && (x.status === 'restore_failed' || x.status === 'restoring'));
  if (unfinishedRestore) {
    const which = unfinishedRestore === lastRun ? 'last' : 'next';
    items.push(
      <div key="restore" className="rounded-xl border border-rose-300 bg-rose-50 p-3 flex flex-col sm:flex-row sm:items-center gap-2">
        <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0" />
        <div className="flex-1 min-w-0 text-sm text-rose-900 break-keep">
          <b>{unfinishedRestore.targetYear}학년도 전환 되돌리기가 끝나지 않았습니다.</b> {unfinishedRestore.lastError || ''}
        </div>
        {isAdmin && (
          <Button size="sm" variant="destructive" className="h-10 font-bold shrink-0" onClick={() => onOpenRestore(which)}>
            다시 되돌리기
          </Button>
        )}
      </div>,
    );
  }

  if (nextRun?.status === 'restored') {
    items.push(
      <div key="restored" className="rounded-xl border bg-slate-50 p-3 flex items-center gap-2 text-sm text-slate-800">
        <History className="w-5 h-5 text-slate-600 shrink-0" />
        <span className="break-keep">
          {nextRun.targetYear}학년도 전환을 {fmt(nextRun.restoredAt)}에 되돌렸습니다. 초안을 고친 뒤 다시 전환할 수 있습니다.
        </span>
      </div>,
    );
  }

  if (items.length === 0) return null;
  return <div className="space-y-2">{items}</div>;
}
