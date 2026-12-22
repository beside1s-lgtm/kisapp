'use client';

import React from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { roundAction, type DraftErrors } from '@/lib/bus-guidance/logic';
import type { BusGuidanceDraft } from '@/lib/bus-guidance/types';
import { cn } from '@/lib/utils';

function Field({ id, label, error, hint, className, children }: { id: string; label: string; error?: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('space-y-1', className)}>
      <label htmlFor={id} className="text-xs font-bold text-slate-800">
        {label} <span className="text-destructive" aria-hidden="true">*</span>
        <span className="sr-only">필수</span>
      </label>
      {children}
      {hint && !error && <p className="text-xs text-slate-600 break-keep">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-xs font-semibold text-destructive" role="alert">{error}</p>}
    </div>
  );
}

/** 지도요청서 입력 칸 (학교 양식 순서) */
export function GuidanceForm({
  draft,
  errors,
  onChange,
}: {
  draft: BusGuidanceDraft;
  errors: DraftErrors;
  onChange: (patch: Partial<BusGuidanceDraft>) => void;
}) {
  const props = (key: keyof BusGuidanceDraft) => ({
    id: `guidance-${key}`,
    'aria-invalid': !!errors[key],
    'aria-describedby': errors[key] ? `guidance-${key}-error` : undefined,
    className: cn('h-11', errors[key] && 'border-destructive'),
  });
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
      <Field id="guidance-round" label="차수" error={errors.round} className="sm:col-span-4" hint={`${draft.round || 1}차 조치: ${roundAction(draft.round || 1)}`}>
        <Input {...props('round')} type="number" min={1} value={draft.round || ''} onChange={(e) => onChange({ round: Number(e.target.value) })} />
      </Field>
      <Field id="guidance-incidentStart" label="사건 시작일" error={errors.incidentStart} className="sm:col-span-2">
        <Input
          {...props('incidentStart')}
          type="date"
          value={draft.incidentStart}
          onChange={(e) => onChange({ incidentStart: e.target.value, ...(draft.incidentEnd < e.target.value ? { incidentEnd: e.target.value } : {}) })}
        />
      </Field>
      <Field id="guidance-incidentEnd" label="사건 종료일" error={errors.incidentEnd} className="sm:col-span-2">
        <Input {...props('incidentEnd')} type="date" min={draft.incidentStart} value={draft.incidentEnd} onChange={(e) => onChange({ incidentEnd: e.target.value })} />
      </Field>
      <Field id="guidance-place" label="장소" error={errors.place} className="sm:col-span-4">
        <Input {...props('place')} value={draft.place} onChange={(e) => onChange({ place: e.target.value })} />
      </Field>
      <Field id="guidance-details" label="사건 내용" error={errors.details} className="sm:col-span-4" hint="날짜별로 한 줄씩 적으면 양식에도 줄이 나뉘어 나옵니다. 다른 학생 이름은 적지 마세요.">
        <Textarea
          {...props('details')}
          className={cn('min-h-[110px]', errors.details && 'border-destructive')}
          placeholder={'3.4.(수): 등교 버스에서 …\n3.6.(금): 하교 버스에서 …'}
          value={draft.details}
          onChange={(e) => onChange({ details: e.target.value })}
        />
      </Field>
      <Field id="guidance-message" label="가정 안내문" error={errors.message} className="sm:col-span-4" hint="학교 양식의 문구입니다. 사안에 맞게 고칠 수 있습니다.">
        <Textarea
          {...props('message')}
          className={cn('min-h-[190px] text-sm', errors.message && 'border-destructive')}
          value={draft.message}
          onChange={(e) => onChange({ message: e.target.value })}
        />
      </Field>
      <Field id="guidance-issuedOn" label="발행일" error={errors.issuedOn} className="sm:col-span-2">
        <Input {...props('issuedOn')} type="date" value={draft.issuedOn} onChange={(e) => onChange({ issuedOn: e.target.value })} />
      </Field>
      <div className="space-y-1 sm:col-span-2">
        <label htmlFor="guidance-homeroomTeacher" className="text-xs font-bold text-slate-800">담임교사</label>
        <Input id="guidance-homeroomTeacher" className="h-11" value={draft.homeroomTeacher} onChange={(e) => onChange({ homeroomTeacher: e.target.value })} />
      </div>
    </div>
  );
}
