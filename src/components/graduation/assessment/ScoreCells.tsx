'use client';

import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/** 엑셀처럼 칸에 바로 입력하고 칸을 벗어나면 저장하는 숫자 칸 (빈칸 = 미입력) */
export function NumberCell({
  value,
  onSave,
  disabled,
  min = 0,
  max,
  step = 1,
  className,
  ariaLabel,
}: {
  value: number | null | undefined;
  onSave: (v: number | null) => Promise<void> | void;
  disabled?: boolean;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  ariaLabel: string;
}) {
  const external = typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
  const [text, setText] = useState(external);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => setText(external), [external]);

  const commit = async () => {
    const trimmed = text.trim();
    if (trimmed === external) return setInvalid(false);
    if (trimmed === '') {
      setInvalid(false);
      return onSave(null);
    }
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n < min || (max !== undefined && n > max)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    await onSave(n);
  };

  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={ariaLabel}
      aria-invalid={invalid}
      title={invalid ? `${min}${max !== undefined ? `~${max}` : ' 이상'} 사이 숫자를 입력하세요` : undefined}
      value={text}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      className={cn(
        'h-9 w-14 rounded-md border border-slate-300 bg-white px-1.5 text-center text-sm tabular-nums',
        'focus:outline-none focus:ring-2 focus:ring-ring disabled:bg-slate-100 disabled:text-slate-500',
        '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none',
        invalid && 'border-destructive ring-1 ring-destructive',
        className
      )}
    />
  );
}

/** 짧은 선택지(상·중·하, 레벨)용 기본 select — 표 안에서 가볍게 쓰기 위해 네이티브 사용 */
export function ChoiceCell({
  value,
  options,
  onSave,
  disabled,
  ariaLabel,
  className,
}: {
  value: string | null | undefined;
  options: { value: string; label: string }[];
  onSave: (v: string | null) => Promise<void> | void;
  disabled?: boolean;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <select
      aria-label={ariaLabel}
      value={value || ''}
      disabled={disabled}
      onChange={(e) => onSave(e.target.value || null)}
      className={cn(
        'h-9 rounded-md border border-slate-300 bg-white px-1.5 text-sm',
        'focus:outline-none focus:ring-2 focus:ring-ring disabled:bg-slate-100 disabled:text-slate-500',
        className
      )}
    >
      <option value="">-</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** 시스템 자료 제안값 — 입력값과 같으면 초록, 다르면 주황으로 표시 (title 대신 화면에 바로 보이게) */
export function SuggestHint({ label, value, current }: { label: string; value: string | number | null | undefined; current?: string | number | null }) {
  if (value === undefined) return null;
  const shown = value === null || value === '' ? '없음' : String(value);
  const same = value !== null && value !== '' && String(value) === String(current ?? '');
  return (
    <span
      className={cn(
        'mt-0.5 block whitespace-nowrap text-[10px] font-semibold leading-tight',
        same ? 'text-emerald-700' : 'text-amber-700'
      )}
    >
      {same ? '✓ ' : ''}
      {label} {shown}
    </span>
  );
}

/** 계산된 점수 표시 칸 */
export function ScoreBadge({ value, max, muted }: { value: number; max?: number; muted?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center min-w-[2.75rem] rounded-md px-1.5 py-1 text-xs font-bold tabular-nums whitespace-nowrap',
        muted ? 'bg-slate-100 text-slate-500' : 'bg-blue-50 text-[#1d5f96]'
      )}
    >
      {Math.round(value * 100) / 100}
      {max !== undefined && <span className="ml-0.5 font-medium text-slate-500">/{max}</span>}
    </span>
  );
}
