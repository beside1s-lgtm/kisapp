'use client';

import React from 'react';
import { EyeOff, Eye, Archive } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 완료 업무 목록 정리 도구 (나의 업무 > 완료한 업무 / 요청 업무 > 완료 공용)
 * - [완료 업무 모두 숨기기]: 보이는 완료 업무를 내 목록에서만 한 번에 숨김
 * - [숨긴 업무 N건 보기] ↔ [완료 목록으로]: 숨긴 업무를 다시 보고 [다시 표시]로 되돌림
 */
interface DoneTasksControlsProps {
  visibleCount: number;
  hiddenCount: number;
  showHidden: boolean;
  onToggleShowHidden: () => void;
  onHideAll: () => void;
  busy?: boolean;
}

export function DoneTasksControls({ visibleCount, hiddenCount, showHidden, onToggleShowHidden, onHideAll, busy }: DoneTasksControlsProps) {
  if (visibleCount === 0 && hiddenCount === 0) return null;
  return (
    <div className="flex items-center justify-between gap-2 shrink-0 text-[11px]">
      {!showHidden && visibleCount > 0 ? (
        <button
          type="button"
          onClick={onHideAll}
          disabled={busy}
          className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-300 bg-white text-slate-600 font-bold hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
          title="보이는 완료 업무를 모두 내 목록에서 숨깁니다 (데이터는 그대로)"
        >
          <Archive className="w-3 h-3" />
          완료 업무 모두 숨기기
        </button>
      ) : (
        <span className="text-slate-500 font-semibold whitespace-nowrap">
          {showHidden ? `숨긴 업무 ${hiddenCount}건 — [다시 표시]로 되돌릴 수 있습니다` : ''}
        </span>
      )}
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={onToggleShowHidden}
          className={cn(
            'flex items-center gap-1 px-2 py-0.5 rounded-md font-bold whitespace-nowrap',
            showHidden ? 'text-primary hover:bg-primary/10' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'
          )}
        >
          {showHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
          {showHidden ? '완료 목록으로' : `숨긴 업무 ${hiddenCount}건 보기`}
        </button>
      )}
    </div>
  );
}
