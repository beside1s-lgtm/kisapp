'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export const selectClass = 'h-11 w-full rounded-md border border-input bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';

/** 이름표 + 입력 칸 + 인라인 오류 */
export function Field({
  id,
  label,
  required,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('min-w-0 space-y-1', className)}>
      <label htmlFor={id} className="text-xs font-bold text-slate-800">
        {label}
        {required && (
          <>
            {' '}
            <span className="text-destructive" aria-hidden="true">*</span>
            <span className="sr-only">필수</span>
          </>
        )}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-slate-600 break-keep">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="text-xs font-semibold text-destructive break-keep" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** 입력 칸 공통 속성 (오류 테두리·접근성) */
export const inputProps = (id: string, error?: string) => ({
  id,
  'aria-invalid': !!error,
  'aria-describedby': error ? `${id}-error` : undefined,
  className: cn('h-11 bg-white', error && 'border-destructive'),
});

/** 첫 오류 칸으로 포커스 이동 */
export const focusFirstError = (prefix: string, errors: object) => {
  const ids = Object.keys(errors).map((k) => document.getElementById(`${prefix}-${k}`)).filter((e): e is HTMLElement => !!e);
  ids.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  ids[0]?.focus();
};

export function Pill({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-bold whitespace-nowrap', className)}>{children}</span>;
}
