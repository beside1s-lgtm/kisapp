'use client';

import React, { useState } from 'react';
import type { HandoverExclusion } from '@/lib/services/handoverExclusionService';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronUp, UserMinus, UserPlus, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ExcludedFacultySectionProps {
  exclusions: HandoverExclusion[];
  isLocked?: boolean;
  onInclude: (email: string) => Promise<void>;
}

/** 교무부장 명렬표 하단: 업무 인수인계서 작성 대상에서 제외한 교원 목록과 [다시 포함] */
export function ExcludedFacultySection({ exclusions, isLocked = false, onInclude }: ExcludedFacultySectionProps) {
  const [open, setOpen] = useState(false);
  const [busyEmail, setBusyEmail] = useState('');

  if (exclusions.length === 0) return null;

  return (
    <div className="border-t border-slate-200 bg-slate-50/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full min-h-[44px] px-4 flex items-center justify-between gap-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
        aria-expanded={open}
      >
        <span className="flex items-center gap-1.5">
          <UserMinus className="w-4 h-4 text-slate-500" />
          작성 대상에서 제외된 교원 ({exclusions.length}명)
        </span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {open && (
        <ul className="px-4 pb-3 space-y-1.5">
          {exclusions.map((e) => (
            <li
              key={e.email}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 p-2.5 rounded-lg bg-white border border-slate-200"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900">
                  {e.name} <span className="text-[10px] font-normal text-slate-400">{e.email}</span>
                </div>
                <div className="text-[11px] text-slate-500 break-keep">
                  {e.reason}
                  {e.byName ? ` · ${e.byName} 제외` : ''}
                  {e.at ? ` (${e.at.slice(0, 10)})` : ''}
                </div>
              </div>
              {!isLocked && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyEmail === e.email}
                  onClick={async () => {
                    setBusyEmail(e.email);
                    try {
                      await onInclude(e.email);
                    } finally {
                      setBusyEmail('');
                    }
                  }}
                  className={cn('h-8 text-xs font-bold gap-1 shrink-0')}
                >
                  {busyEmail === e.email ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                  <span>다시 포함</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
