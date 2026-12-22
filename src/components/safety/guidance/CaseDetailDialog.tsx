'use client';

import React, { useState } from 'react';
import { Loader2, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  CASE_KINDS,
  HEARINGS,
  isExpulsion,
  isSuspension,
  koreanDate,
  measuresFor,
  otherSuspensionDays,
  schoolYearOf,
  stageDef,
  stageOf,
  studentLabel,
  todayStr,
  validateCase,
  type CaseErrors,
} from '@/lib/student-guidance/logic';
import { attendanceNotice, decisionNotice } from '@/lib/student-guidance/printHtml';
import type { CaseKind, CasePatch, GuidanceCase, GuidanceMeeting, HearingStatus } from '@/lib/student-guidance/types';
import { cn } from '@/lib/utils';
import { Field, focusFirstError, inputProps, Pill, selectClass } from './fields';

const EDITABLE = [
  'kind', 'incidentDate', 'place', 'details', 'investigation', 'guardianNotifiedOn', 'meetingId', 'hearing', 'hearingNote', 'measure', 'measureDetail',
  'decidedOn', 'suspensionDays', 'startOn', 'endOn', 'noticeOn', 'closedOn', 'closingNote',
] as const satisfies readonly (keyof CasePatch)[];

function Step({ no, title, children }: { no: number; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0 rounded-lg border border-slate-200 p-3">
      <legend className="px-1 text-sm font-bold text-slate-900">{no}. {title}</legend>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/** 사안 1건 — 접수 내용, 사실 확인, 위원회 회부, 조치, 통지·종결을 순서대로 기록 */
export function CaseDetailDialog({
  data,
  cases,
  meetings,
  onClose,
  onSave,
  onPrint,
}: {
  data: GuidanceCase;
  cases: GuidanceCase[];
  meetings: GuidanceMeeting[];
  onClose: () => void;
  onSave: (id: string, patch: CasePatch) => Promise<boolean>;
  onPrint: (doc: { html: string }) => void;
}) {
  // 처음 연 값과 비교해 바꾼 칸만 저장한다 (그 사이 다른 사람이 고친 칸을 덮어쓰지 않게)
  const [initial] = useState(data);
  const [draft, setDraft] = useState(data);
  const [errors, setErrors] = useState<CaseErrors>({});
  const [busy, setBusy] = useState(false);
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const set = (patch: Partial<GuidanceCase>) => setDraft((d) => ({ ...d, ...patch }));
  const cancelled = !!data.cancelledOn;
  const changed = EDITABLE.filter((k) => (draft[k] ?? '') !== (initial[k] ?? ''));
  const dirty = changed.length > 0;
  const stage = stageDef(stageOf(draft));
  const meeting = meetings.find((m) => m.id === draft.meetingId);
  const selectable = meetings.filter((m) => m.status !== 'cancelled' || m.id === draft.meetingId);
  const lowerGrade = Number(data.grade) <= 9;

  const run = async (patch: CasePatch) => {
    setBusy(true);
    const ok = await onSave(data.id, patch);
    setBusy(false);
    if (ok) onClose();
  };
  const save = () => {
    const e = validateCase(draft, otherSuspensionDays(cases, draft));
    setErrors(e);
    if (Object.keys(e).length) return focusFirstError('cd', e);
    const patch: Record<string, unknown> = { academicYear: schoolYearOf(draft.incidentDate) };
    changed.forEach((k) => (patch[k] = draft[k]));
    if (!isSuspension(draft.measure)) patch.suspensionDays = null;
    run(patch as CasePatch);
  };

  const date = (key: 'incidentDate' | 'guardianNotifiedOn' | 'decidedOn' | 'startOn' | 'endOn' | 'noticeOn' | 'closedOn', label: string, required = false, max?: string) => (
    <Field id={`cd-${key}`} label={label} required={required} error={errors[key]}>
      <Input {...inputProps(`cd-${key}`, errors[key])} type="date" max={max} value={draft[key] || ''} onChange={(e) => set({ [key]: e.target.value })} />
    </Field>
  );
  const area = (key: 'details' | 'investigation' | 'hearingNote' | 'measureDetail' | 'closingNote', label: string, opts: { required?: boolean; hint?: string; rows?: number } = {}) => (
    <Field id={`cd-${key}`} label={label} required={opts.required} error={errors[key]} hint={opts.hint} className="sm:col-span-2">
      <Textarea
        id={`cd-${key}`}
        rows={opts.rows || 3}
        aria-invalid={!!errors[key]}
        className={cn(errors[key] && 'border-destructive')}
        value={draft[key] || ''}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </Field>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto overscroll-contain sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {studentLabel(data)} <Pill className={stage.className}>{stage.label}</Pill>
          </DialogTitle>
          <DialogDescription>
            {koreanDate(data.createdAt.slice(0, 10))} {data.createdByName} 등록
            {cancelled && ` · 등록 취소: ${data.cancelReason}`}
          </DialogDescription>
        </DialogHeader>

        <fieldset disabled={busy || cancelled} className="min-w-0 space-y-4">
          <Step no={1} title="사안 내용">
            <Field id="cd-kind" label="구분" hint={draft.measure ? '조치를 정한 뒤에는 바꿀 수 없습니다.' : undefined}>
              <select id="cd-kind" className={selectClass} disabled={!!draft.measure} value={draft.kind} onChange={(e) => set({ kind: e.target.value as CaseKind })}>
                {CASE_KINDS.map((k) => (
                  <option key={k.key} value={k.key}>{k.label}</option>
                ))}
              </select>
            </Field>
            {date('incidentDate', '발생일', true, todayStr())}
            <Field id="cd-place" label="장소" className="sm:col-span-2">
              <Input {...inputProps('cd-place')} value={draft.place} onChange={(e) => set({ place: e.target.value })} />
            </Field>
            {area('details', '사안 내용', { required: true, hint: '학생·보호자 통지서에 그대로 나옵니다. 다른 학생 이름은 적지 마세요.' })}
          </Step>

          <Step no={2} title="사실 확인">
            {area('investigation', '면담·조사 기록', { hint: '통지서에는 나오지 않습니다.' })}
            {date('guardianNotifiedOn', '보호자에게 알린 날')}
          </Step>

          <Step no={3} title="선도위원회">
            <Field id="cd-meetingId" label="회부할 회의" hint={selectable.length ? undefined : '[선도위원회]에서 회의를 먼저 만들어 주세요.'} className="sm:col-span-2">
              <select id="cd-meetingId" className={selectClass} value={draft.meetingId || ''} onChange={(e) => set({ meetingId: e.target.value })}>
                <option value="">회부하지 않음</option>
                {selectable.map((m) => (
                  <option key={m.id} value={m.id}>제{m.round}회 ({koreanDate(m.date)} {m.time})</option>
                ))}
              </select>
            </Field>
            <Field id="cd-hearing" label="학생·보호자 의견 진술" error={errors.hearing} className="sm:col-span-2">
              <select id="cd-hearing" className={cn(selectClass, errors.hearing && 'border-destructive')} value={draft.hearing || ''} onChange={(e) => set({ hearing: e.target.value as HearingStatus })}>
                {HEARINGS.map((h) => (
                  <option key={h.key} value={h.key}>{h.label}</option>
                ))}
              </select>
            </Field>
            {area('hearingNote', '진술 내용', { rows: 2 })}
          </Step>

          <Step no={4} title="조치">
            <Field id="cd-measure" label="조치 사항" error={errors.measure}>
              <select id="cd-measure" className={selectClass} value={draft.measure || ''} onChange={(e) => set({ measure: e.target.value })}>
                <option value="">아직 정하지 않음</option>
                {measuresFor(draft.kind).map((m) => (
                  <option key={m.key} value={m.key}>{m.label}</option>
                ))}
              </select>
            </Field>
            {date('decidedOn', '결정일', !!draft.measure)}
            {isExpulsion(draft.measure) && lowerGrade && (
              <p className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs font-semibold text-amber-900 break-keep sm:col-span-2" role="alert">
                국내 법령은 의무교육과정(초·중학교) 학생의 퇴학을 허용하지 않습니다. 결정 전에 학교 규정을 확인해 주세요.
              </p>
            )}
            {isSuspension(draft.measure) && (
              <Field id="cd-suspensionDays" label="출석정지 일수" required error={errors.suspensionDays} hint={draft.kind === 'violence' ? undefined : '1회 10일, 한 해 30일까지'}>
                <Input
                  {...inputProps('cd-suspensionDays', errors.suspensionDays)}
                  type="number"
                  min={1}
                  value={draft.suspensionDays ?? ''}
                  onChange={(e) => set({ suspensionDays: e.target.value === '' ? null : Number(e.target.value) })}
                />
              </Field>
            )}
            {draft.measure && draft.measure !== 'none' && (
              <>
                {area('measureDetail', draft.measure === 'other' ? '조치 내용' : '세부 내용', { required: draft.measure === 'other', rows: 2, hint: '예: 봉사 시간, 장소, 지도 교사' })}
                {date('startOn', '이행 시작일')}
                {date('endOn', '이행 종료일')}
              </>
            )}
          </Step>

          <Step no={5} title="통지와 종결">
            {date('noticeOn', '결정 통지일')}
            {date('closedOn', '종결일')}
            {area('closingNote', '이행 결과', { rows: 2, required: !!draft.closedOn && !draft.measure })}
          </Step>
        </fieldset>

        {!cancelled && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3">
            <Button variant="outline" className="h-11" disabled={dirty || !meeting} onClick={() => meeting && onPrint(attendanceNotice(data, meeting))}>
              <Printer /> 출석 통지서
            </Button>
            <Button variant="outline" className="h-11" disabled={dirty || !data.measure || !data.decidedOn} onClick={() => onPrint(decisionNotice(data, meeting))}>
              <Printer /> 조치 결정 통지서
            </Button>
            <p className="text-xs text-slate-600 break-keep">
              {dirty ? '바꾼 내용을 저장한 뒤 출력할 수 있습니다.' : '출석 통지서는 회의를, 결정 통지서는 조치를 정하면 출력할 수 있습니다.'}
            </p>
          </div>
        )}

        {cancelReason !== null && (
          <div className="space-y-2 rounded-lg border border-destructive p-3">
            <Field id="cd-cancelReason" label="등록을 취소하는 까닭" required hint="기록은 지워지지 않고 '등록 취소'로 남습니다.">
              <Input {...inputProps('cd-cancelReason')} autoFocus value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="h-11" disabled={busy} onClick={() => setCancelReason(null)}>돌아가기</Button>
              <Button
                variant="destructive"
                className="h-11"
                disabled={busy || !cancelReason.trim()}
                onClick={() => run({ cancelledOn: todayStr(), cancelReason: cancelReason.trim(), meetingId: '' })}
              >
                {busy && <Loader2 className="animate-spin" />} 등록 취소 확정
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          {!cancelled && cancelReason === null && (
            <Button variant="ghost" className="h-11 text-destructive sm:mr-auto" disabled={busy} onClick={() => setCancelReason('')}>등록 취소</Button>
          )}
          <Button variant="outline" className="h-11" disabled={busy} onClick={onClose}>닫기</Button>
          {!cancelled && (
            <Button className="h-11" disabled={busy || !dirty} onClick={save}>
              {busy && <Loader2 className="animate-spin" />}
              저장
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
