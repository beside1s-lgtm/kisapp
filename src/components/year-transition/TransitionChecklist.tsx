'use client';

import { AlertTriangle, CheckCircle2, ChevronRight, CircleDashed, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChecklistItem, ChecklistLevel } from '@/lib/year-transition/types';

const LEVEL_STYLE: Record<ChecklistLevel, { icon: typeof CheckCircle2; cls: string; label: string }> = {
  error: { icon: XCircle, cls: 'text-rose-700', label: '오류' },
  warn: { icon: AlertTriangle, cls: 'text-amber-700', label: '확인' },
  ok: { icon: CheckCircle2, cls: 'text-emerald-700', label: '완료' },
  pending: { icon: CircleDashed, cls: 'text-slate-500', label: '준비 중' },
};

type Props = {
  items: ChecklistItem[];
  onGoTab: (tab: string) => void;
};

/** 전환 전 점검표 — 오류가 모두 해결되어야 전환 가능 */
export function TransitionChecklist({ items, onGoTab }: Props) {
  const groups = Array.from(new Set(items.map((i) => i.group)));
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <section key={g} className="rounded-xl border bg-card overflow-hidden">
          <h2 className="px-3 py-2 text-sm font-extrabold bg-slate-100 text-slate-800">{g}</h2>
          <ul className="divide-y">
            {items
              .filter((i) => i.group === g)
              .map((item) => {
                const st = LEVEL_STYLE[item.level];
                const Icon = st.icon;
                const clickable = !!item.tab;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={!clickable}
                      onClick={() => item.tab && onGoTab(item.tab)}
                      className={cn(
                        'w-full text-left px-3 py-2.5 min-h-[44px] flex items-start gap-2.5',
                        clickable ? 'hover:bg-slate-50 cursor-pointer' : 'cursor-default',
                      )}
                    >
                      <Icon className={cn('w-4 h-4 mt-0.5 shrink-0', st.cls)} aria-label={st.label} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-sm font-bold text-foreground break-keep">{item.label}</span>
                          {item.detail && <span className={cn('text-xs break-keep', st.cls)}>{item.detail}</span>}
                        </div>
                        {item.samples && item.samples.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {item.samples.map((s) => (
                              <span key={s} className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 whitespace-nowrap">
                                {s}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      {clickable && <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />}
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
