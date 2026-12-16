'use client';

import { forwardRef } from 'react';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ksGradeLabel } from '@/lib/korean-school/constants';
import { preferenceNeedsSubject } from '@/lib/korean-school/instructorApplication';
import type { KsGradePreference } from '@/lib/types/koreanSchool';

/** 담당 희망 학년 및 과목 (1~3지망, 4~8학년만 과목 선택) */
export const PreferenceFields = forwardRef<HTMLButtonElement, {
  value: KsGradePreference[];
  onChange: (v: KsGradePreference[]) => void;
  grades: string[];
  courses: string[];
  error?: string;
}>(function PreferenceFields({ value, onChange, grades, courses, error }, ref) {
  const update = (i: number, patch: Partial<KsGradePreference>) => onChange(value.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-bold">담당 희망 학년 및 과목<span className="text-destructive ml-0.5" aria-label="필수">*</span></legend>
      <p className="text-xs text-slate-600 break-keep">1지망은 꼭 골라 주세요. 4~8학년은 과목도 고릅니다. 학교 사정에 따라 희망 학년과 과목에 배정되지 않을 수 있습니다.</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {value.map((p, i) => {
          const needSubject = preferenceNeedsSubject(p.grade);
          const invalid = !!error && (i === 0 ? !p.grade || (needSubject && !p.subject) : needSubject && !p.subject);
          return (
            <div key={i} className="rounded-xl border border-slate-200 p-2.5 space-y-1.5">
              <Label className="text-xs font-black text-slate-700">{i + 1}지망</Label>
              <Select value={p.grade || 'none'} onValueChange={(v) => update(i, { grade: v === 'none' ? '' : v, subject: preferenceNeedsSubject(v) ? p.subject : '' })}>
                <SelectTrigger ref={i === 0 ? ref : undefined} className={`h-11 ${invalid ? 'border-destructive' : ''}`} aria-label={`${i + 1}지망 학년`} aria-invalid={invalid}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{i === 0 ? '학년 선택' : '없음'}</SelectItem>
                  {grades.map((g) => <SelectItem key={g} value={g}>{ksGradeLabel(g)}</SelectItem>)}
                </SelectContent>
              </Select>
              {needSubject && (
                <div className="flex gap-1.5" role="radiogroup" aria-label={`${i + 1}지망 과목`}>
                  {courses.map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={p.subject === c}
                      onClick={() => update(i, { subject: c })}
                      className={`flex-1 h-10 rounded-lg border text-sm font-bold whitespace-nowrap ${p.subject === c ? 'bg-primary text-white border-primary' : 'bg-white text-slate-800 border-slate-300'}`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {error && <p className="text-xs font-bold text-destructive" role="alert">{error}</p>}
    </fieldset>
  );
});
