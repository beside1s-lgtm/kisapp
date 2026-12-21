'use client';

import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { SPECIALTY_CATEGORIES } from '@/lib/graduation/assessment/defaultRules';
import type { SpecialtyAward } from '@/lib/graduation/assessment/types';
import type { AssessmentRow } from '../rowTypes';

const isSchoolOfficer = (r: AssessmentRow) => (r.input.officerCounts?.schoolVice || 0) + (r.input.officerCounts?.schoolPresident || 0) > 0;

/** 특기 사항 — 칸을 벗어나면 저장 */
function NoteCell({ value, disabled, onSave, label }: { value: string; disabled: boolean; onSave: (v: string) => Promise<void>; label: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      aria-label={label}
      value={text}
      disabled={disabled}
      maxLength={120}
      placeholder="상장에 쓸 특기 사항 (선택)"
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== value && onSave(text.trim())}
      className="h-9 w-full min-w-[14rem] rounded-md border border-slate-300 bg-white px-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
    />
  );
}

/** 학교장상(특기상 1인 1수상) · 6년 개근상 — 담임이 자기 반 입력 */
export function SpecialtyTable({
  rows,
  specialties,
  perfectAttendance,
  editable,
  onSaveSpecialty,
  onSaveAttendance,
}: {
  rows: AssessmentRow[];
  specialties: Record<string, SpecialtyAward>;
  perfectAttendance: Record<string, boolean>;
  editable: boolean;
  onSaveSpecialty: (studentId: string, value: SpecialtyAward | null) => Promise<void>;
  onSaveAttendance: (studentId: string, on: boolean) => Promise<void>;
}) {
  const th = 'px-2 py-2 text-xs font-bold text-slate-700 whitespace-nowrap';
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[820px] text-sm">
        <thead className="bg-slate-100">
          <tr>
            <th className={`${th} text-center`}>번호</th>
            <th className={`${th} text-left`}>이름</th>
            <th className={`${th} text-left`}>특기상 부문</th>
            <th className={`${th} text-left`}>특기 사항</th>
            <th className={`${th} text-center`}>6년 개근</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const cur = specialties[r.id];
            const officer = isSchoolOfficer(r);
            const officerOnly = SPECIALTY_CATEGORIES.find((c) => c.label === cur?.category)?.officerOnly;
            const invalid = !!officerOnly && !officer;
            const disabled = !editable || r.transferring;
            return (
              <tr key={r.id} className={cn('border-t border-slate-100', r.transferring && 'bg-slate-50 text-slate-500')}>
                <td className="px-2 py-1 text-center tabular-nums">{r.studentNum}</td>
                <td className="px-2 py-1 whitespace-nowrap font-semibold">
                  {r.student.name}
                  {officer && <span className="ml-1 rounded bg-blue-50 px-1 text-[10px] font-bold text-primary">전교 임원</span>}
                  {r.transferring && <span className="ml-1 text-[10px] font-bold">전출 예정</span>}
                </td>
                <td className="px-2 py-1">
                  <select
                    aria-label={`${r.student.name} 특기상 부문`}
                    aria-invalid={invalid}
                    value={cur?.category || ''}
                    disabled={disabled}
                    onChange={(e) => onSaveSpecialty(r.id, e.target.value ? { category: e.target.value, note: cur?.note || '' } : null)}
                    className={cn(
                      'h-9 min-w-[8rem] rounded-md border bg-white px-1.5 text-sm disabled:bg-slate-100',
                      invalid ? 'border-destructive' : !cur?.category && !r.transferring ? 'border-amber-400' : 'border-slate-300'
                    )}
                  >
                    <option value="">미정</option>
                    {SPECIALTY_CATEGORIES.map((c) => (
                      <option key={c.label} value={c.label} disabled={c.officerOnly && !officer}>
                        {c.label}
                        {c.officerOnly ? ' (전교 임원)' : ''}
                      </option>
                    ))}
                  </select>
                  {invalid && <p className="mt-0.5 text-[11px] font-semibold text-destructive">공로 부문은 전교 임원만 받을 수 있습니다.</p>}
                </td>
                <td className="px-2 py-1">
                  <NoteCell
                    label={`${r.student.name} 특기 사항`}
                    value={cur?.note || ''}
                    disabled={disabled || !cur?.category}
                    onSave={(note) => onSaveSpecialty(r.id, { category: cur!.category, note })}
                  />
                </td>
                <td className="px-2 py-1 text-center">
                  <label className="inline-flex h-11 w-11 cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-[#2471b2]"
                      checked={!!perfectAttendance[r.id]}
                      disabled={disabled}
                      onChange={(e) => onSaveAttendance(r.id, e.target.checked)}
                      aria-label={`${r.student.name} 6년 개근`}
                    />
                  </label>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
