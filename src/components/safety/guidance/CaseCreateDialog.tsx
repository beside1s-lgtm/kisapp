'use client';

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { CASE_KINDS, todayStr } from '@/lib/student-guidance/logic';
import type { CaseKind, GuidanceStudent, NewCaseInput } from '@/lib/student-guidance/types';
import { cn } from '@/lib/utils';
import { Field, focusFirstError, inputProps, selectClass } from './fields';
import { StudentPicker } from './StudentPicker';

/** 사안 접수 — 학생을 여러 명 고르면 학생마다 1건씩 만든다 */
export function CaseCreateDialog({
  students,
  onClose,
  onCreate,
}: {
  students: GuidanceStudent[];
  onClose: () => void;
  onCreate: (students: GuidanceStudent[], input: NewCaseInput) => Promise<boolean>;
}) {
  const today = todayStr();
  const [picked, setPicked] = useState<GuidanceStudent[]>([]);
  const [input, setInput] = useState<NewCaseInput>({ kind: 'discipline', incidentDate: today, place: '', details: '' });
  const [errors, setErrors] = useState<{ students?: string; incidentDate?: string; details?: string }>({});
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<NewCaseInput>) => setInput((d) => ({ ...d, ...patch }));

  const save = async () => {
    const e: typeof errors = {};
    if (!picked.length) e.students = '관련 학생을 한 명 이상 선택해 주세요.';
    if (!input.incidentDate || input.incidentDate > today) e.incidentDate = '오늘까지의 날짜로 발생일을 선택해 주세요.';
    if (!input.details.trim()) e.details = '언제, 어떤 일이 있었는지 입력해 주세요.';
    setErrors(e);
    if (Object.keys(e).length) return focusFirstError('cc', e);
    setBusy(true);
    const ok = await onCreate(picked, input);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>사안 접수</DialogTitle>
          <DialogDescription>학생을 여러 명 고르면 학생마다 따로 기록합니다.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="cc-students" label="지도 대상 학생" required error={errors.students} className="sm:col-span-2">
            <StudentPicker id="cc-students" students={students} selected={picked} error={errors.students} onChange={setPicked} />
          </Field>
          <Field id="cc-kind" label="구분">
            <select id="cc-kind" className={selectClass} value={input.kind} onChange={(e) => set({ kind: e.target.value as CaseKind })}>
              {CASE_KINDS.map((k) => (
                <option key={k.key} value={k.key}>{k.label}</option>
              ))}
            </select>
          </Field>
          <Field id="cc-incidentDate" label="발생일" required error={errors.incidentDate}>
            <Input {...inputProps('cc-incidentDate', errors.incidentDate)} type="date" max={today} value={input.incidentDate} onChange={(e) => set({ incidentDate: e.target.value })} />
          </Field>
          <Field id="cc-place" label="장소" className="sm:col-span-2">
            <Input {...inputProps('cc-place')} value={input.place} onChange={(e) => set({ place: e.target.value })} />
          </Field>
          <Field id="cc-details" label="사안 내용" required error={errors.details} hint="학생·보호자 통지서에 그대로 나옵니다. 다른 학생 이름은 적지 마세요." className="sm:col-span-2">
            <Textarea
              id="cc-details"
              rows={5}
              aria-invalid={!!errors.details}
              className={cn(errors.details && 'border-destructive')}
              value={input.details}
              onChange={(e) => set({ details: e.target.value })}
            />
          </Field>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-11" disabled={busy} onClick={onClose}>취소</Button>
          <Button className="h-11" disabled={busy} onClick={save}>
            {busy && <Loader2 className="animate-spin" />}
            접수
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
