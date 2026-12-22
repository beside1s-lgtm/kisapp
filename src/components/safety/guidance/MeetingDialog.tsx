'use client';

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { caseKind, stageOf, studentLabel, validateMeeting, type MeetingErrors } from '@/lib/student-guidance/logic';
import type { CommitteeMember, GuidanceCase, GuidanceMeeting, MeetingInput } from '@/lib/student-guidance/types';
import { cn } from '@/lib/utils';
import { Field, focusFirstError, inputProps, selectClass } from './fields';

function CheckRow({ checked, onToggle, children }: { checked: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 px-3 text-sm hover:bg-slate-50">
      <Checkbox checked={checked} onCheckedChange={onToggle} />
      <span className="min-w-0 break-keep">{children}</span>
    </label>
  );
}

/** 선도위원회 회의 계획과 회의 기록 */
export function MeetingDialog({
  meeting,
  nextRound,
  members,
  cases,
  onClose,
  onSave,
}: {
  meeting: GuidanceMeeting | null;
  nextRound: number;
  members: CommitteeMember[];
  cases: GuidanceCase[];
  onClose: () => void;
  onSave: (id: string | null, input: MeetingInput, caseIds: string[], linkedIds: string[]) => Promise<boolean>;
}) {
  const [linkedIds] = useState(() => (meeting ? cases.filter((c) => c.meetingId === meeting.id).map((c) => c.id) : []));
  const [caseIds, setCaseIds] = useState(linkedIds);
  const [input, setInput] = useState<MeetingInput>(() =>
    meeting
      ? { round: meeting.round, date: meeting.date, time: meeting.time, place: meeting.place, agenda: meeting.agenda, attendees: meeting.attendees || [], minutes: meeting.minutes, status: meeting.status }
      : { round: nextRound, date: '', time: '15:30', place: '', agenda: '', attendees: [], minutes: '', status: 'planned' }
  );
  const [errors, setErrors] = useState<MeetingErrors>({});
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<MeetingInput>) => setInput((d) => ({ ...d, ...patch }));
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  // 이미 연결된 사안 + 아직 회부하지 않은 진행 중 사안
  const choices = cases.filter((c) => linkedIds.includes(c.id) || stageOf(c) === 'received');
  const names = Array.from(new Set([...members.map((m) => m.name), ...input.attendees]));

  const save = async () => {
    const e = validateMeeting(input);
    setErrors(e);
    if (Object.keys(e).length) return focusFirstError('mt', e);
    setBusy(true);
    const ok = await onSave(meeting?.id || null, input, caseIds, linkedIds);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto overscroll-contain sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{meeting ? `제${meeting.round}회 선도위원회` : '회의 만들기'}</DialogTitle>
          <DialogDescription>안건으로 고른 사안은 &lsquo;위원회 회부&rsquo; 단계로 바뀝니다.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-6">
          <Field id="mt-round" label="회차" required error={errors.round} className="sm:col-span-2">
            <Input {...inputProps('mt-round', errors.round)} type="number" min={1} value={input.round || ''} onChange={(e) => set({ round: Number(e.target.value) })} />
          </Field>
          <Field id="mt-date" label="날짜" required error={errors.date} className="sm:col-span-2">
            <Input {...inputProps('mt-date', errors.date)} type="date" value={input.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field id="mt-time" label="시각" required error={errors.time} className="sm:col-span-2">
            <Input {...inputProps('mt-time', errors.time)} type="time" value={input.time} onChange={(e) => set({ time: e.target.value })} />
          </Field>
          <Field id="mt-place" label="장소" required error={errors.place} className="sm:col-span-4">
            <Input {...inputProps('mt-place', errors.place)} value={input.place} onChange={(e) => set({ place: e.target.value })} />
          </Field>
          <Field id="mt-status" label="상태" className="sm:col-span-2">
            <select id="mt-status" className={selectClass} value={input.status} onChange={(e) => set({ status: e.target.value as MeetingInput['status'] })}>
              <option value="planned">예정</option>
              <option value="held">개최 완료</option>
              <option value="cancelled">취소</option>
            </select>
          </Field>
          {input.status === 'cancelled' && (
            <p className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs font-semibold text-amber-900 break-keep sm:col-span-6">
              회의를 취소하면 안건으로 묶인 사안이 이 회의에서 풀립니다.
            </p>
          )}
          <div className="space-y-1 sm:col-span-6">
            <p className="text-xs font-bold text-slate-800">심의할 사안</p>
            <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white">
              {choices.map((c) => (
                <CheckRow key={c.id} checked={caseIds.includes(c.id)} onToggle={() => setCaseIds((l) => toggle(l, c.id))}>
                  <b>{studentLabel(c)}</b> · {caseKind(c.kind).label} · {c.incidentDate}
                </CheckRow>
              ))}
              {choices.length === 0 && <p className="p-3 text-sm text-slate-600">회부할 수 있는 사안이 없습니다.</p>}
            </div>
          </div>
          <Field id="mt-agenda" label="안건" className="sm:col-span-6">
            <Textarea id="mt-agenda" rows={2} value={input.agenda} onChange={(e) => set({ agenda: e.target.value })} />
          </Field>
          <div className="space-y-1 sm:col-span-6">
            <p className="text-xs font-bold text-slate-800">참석 위원</p>
            <div className="grid rounded-lg border border-slate-200 bg-white sm:grid-cols-3">
              {names.map((n) => (
                <CheckRow key={n} checked={input.attendees.includes(n)} onToggle={() => set({ attendees: toggle(input.attendees, n) })}>
                  {n}
                </CheckRow>
              ))}
              {names.length === 0 && <p className="p-3 text-sm text-slate-600 sm:col-span-3">[위원 구성]에서 위원을 먼저 넣어 주세요.</p>}
            </div>
          </div>
          <Field id="mt-minutes" label="회의 내용" required={input.status === 'held'} error={errors.minutes} className="sm:col-span-6" hint="회의록에 나옵니다. 학생별 조치는 [사안·징계]에서 입력합니다.">
            <Textarea
              id="mt-minutes"
              rows={6}
              aria-invalid={!!errors.minutes}
              className={cn(errors.minutes && 'border-destructive')}
              value={input.minutes}
              onChange={(e) => set({ minutes: e.target.value })}
            />
          </Field>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-11" disabled={busy} onClick={onClose}>닫기</Button>
          <Button className="h-11" disabled={busy} onClick={save}>
            {busy && <Loader2 className="animate-spin" />}
            저장
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
