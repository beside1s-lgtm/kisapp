'use client';

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { AUDIENCES, validateItem, type ItemErrors } from '@/lib/student-guidance/logic';
import type { PreventionAudience, PreventionItem, Semester } from '@/lib/student-guidance/types';
import { Field, focusFirstError, inputProps, selectClass } from './fields';

/** 예방교육 1건의 계획과 실시 결과 입력 */
export function PreventionItemDialog({
  item,
  isNew,
  onClose,
  onSave,
  onDelete,
}: {
  item: PreventionItem;
  isNew: boolean;
  onClose: () => void;
  onSave: (item: PreventionItem) => Promise<boolean>;
  onDelete: (item: PreventionItem) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(item);
  const [errors, setErrors] = useState<ItemErrors>({});
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (patch: Partial<PreventionItem>) => setDraft((d) => ({ ...d, ...patch }));

  const run = async (job: () => Promise<boolean>) => {
    setBusy(true);
    const ok = await job();
    setBusy(false);
    if (ok) onClose();
  };
  const save = () => {
    const e = validateItem(draft);
    setErrors(e);
    if (Object.keys(e).length) return focusFirstError('pv', e);
    run(() => onSave(draft));
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isNew ? '예방교육 추가' : '예방교육 수정'}</DialogTitle>
          <DialogDescription>실시한 뒤에는 실시일과 결과를 적으면 결과 보고 기안에 들어갑니다.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-6">
          <Field id="pv-title" label="교육 이름" required error={errors.title} className="sm:col-span-6">
            <Input {...inputProps('pv-title', errors.title)} value={draft.title} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <Field id="pv-semester" label="학기" className="sm:col-span-2">
            <select id="pv-semester" className={selectClass} value={draft.semester} onChange={(e) => set({ semester: Number(e.target.value) as Semester })}>
              <option value={1}>1학기</option>
              <option value={2}>2학기</option>
            </select>
          </Field>
          <Field id="pv-audience" label="구분" className="sm:col-span-2">
            <select id="pv-audience" className={selectClass} value={draft.audience} onChange={(e) => set({ audience: e.target.value as PreventionAudience })}>
              {AUDIENCES.map((a) => (
                <option key={a.key} value={a.key}>{a.label}</option>
              ))}
            </select>
          </Field>
          <Field id="pv-target" label="대상" required error={errors.target} className="sm:col-span-2">
            <Input {...inputProps('pv-target', errors.target)} value={draft.target} placeholder="예: 1~6학년" onChange={(e) => set({ target: e.target.value })} />
          </Field>
          <Field id="pv-period" label="시기" required error={errors.period} className="sm:col-span-2">
            <Input {...inputProps('pv-period', errors.period)} value={draft.period} placeholder="예: 3월" onChange={(e) => set({ period: e.target.value })} />
          </Field>
          <Field id="pv-hours" label="시간" required error={errors.hours} className="sm:col-span-2">
            <Input {...inputProps('pv-hours', errors.hours)} type="number" min={0} step={0.5} value={Number.isFinite(draft.hours) ? draft.hours : ''} onChange={(e) => set({ hours: e.target.value === '' ? NaN : Number(e.target.value) })} />
          </Field>
          <Field id="pv-leader" label="담당" className="sm:col-span-2">
            <Input {...inputProps('pv-leader')} value={draft.leader} onChange={(e) => set({ leader: e.target.value })} />
          </Field>
          <Field id="pv-method" label="방법 및 내용" className="sm:col-span-6">
            <Textarea id="pv-method" rows={2} value={draft.method} onChange={(e) => set({ method: e.target.value })} />
          </Field>
          <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:col-span-6 sm:grid-cols-2">
            <Field id="pv-doneOn" label="실시일" hint="비워 두면 아직 실시하지 않은 교육입니다.">
              <Input {...inputProps('pv-doneOn')} type="date" value={draft.doneOn || ''} onChange={(e) => set({ doneOn: e.target.value })} />
            </Field>
            <Field id="pv-participants" label="참여 인원">
              <Input {...inputProps('pv-participants')} type="number" min={0} value={draft.participants ?? ''} onChange={(e) => set({ participants: e.target.value === '' ? null : Number(e.target.value) })} />
            </Field>
            <Field id="pv-resultNote" label="실시 결과" className="sm:col-span-2">
              <Textarea id="pv-resultNote" rows={2} className="bg-white" value={draft.resultNote || ''} onChange={(e) => set({ resultNote: e.target.value })} />
            </Field>
          </div>
        </div>
        <DialogFooter className="gap-2">
          {!isNew && (
            <Button
              variant={confirmDelete ? 'destructive' : 'ghost'}
              className="h-11 sm:mr-auto"
              disabled={busy}
              onClick={() => (confirmDelete ? run(() => onDelete(item)) : setConfirmDelete(true))}
            >
              {confirmDelete ? '정말 삭제' : '삭제'}
            </Button>
          )}
          <Button variant="outline" className="h-11" disabled={busy} onClick={onClose}>취소</Button>
          <Button className="h-11" disabled={busy} onClick={save}>
            {busy && <Loader2 className="animate-spin" />}
            저장
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
