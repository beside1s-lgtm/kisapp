'use client';

import React from 'react';
import { gradeRangeLabel } from '@/lib/graduation/assessment/defaultRules';

/** 배점표 — 몇 학년 기록부터 셀지 (항상 6학년까지) */
export function GradeFromSelect({
  label,
  value,
  disabled,
  onChange,
  children,
}: {
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (grade: number) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 p-2.5">
      <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
        <span className="whitespace-nowrap">{label}</span>
        <select
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-11 rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-ring disabled:bg-slate-100"
        >
          {[1, 2, 3, 4, 5, 6].map((g) => (
            <option key={g} value={g}>
              {gradeRangeLabel(g)}
              {g === 1 ? ' (전체)' : ''}
            </option>
          ))}
        </select>
      </label>
      <p className="min-w-0 flex-1 basis-64 text-xs text-slate-600 break-keep">{children}</p>
    </div>
  );
}
