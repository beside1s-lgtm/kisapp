'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** 한글학교 화면 공용 카드 (제목·설명·우측 동작 버튼) */
export function SectionCard({ title, icon, description, actions, children, className }: {
  title: ReactNode;
  icon?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('bg-white border border-slate-200 rounded-2xl shadow-2xs p-3 sm:p-4 space-y-3 min-w-0', className)}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-1.5 break-keep">
            {icon && <span className="text-primary shrink-0">{icon}</span>}
            {title}
          </h3>
          {description && <p className="text-xs text-slate-600 leading-relaxed break-keep">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-1.5 flex-wrap shrink-0">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** 비어 있는 목록 안내 */
export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <div className="border border-dashed border-slate-300 rounded-xl py-8 px-4 text-center text-sm text-slate-600 break-keep">
      {children}
    </div>
  );
}
