'use client';

import React, { useEffect, useState } from 'react';
import { CopyPlus, Loader2, Save } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { removeEntry, saveRoster, setEntryHours } from '@/lib/services/schoolVolunteerService';
import {
  BUS_HOURS,
  BUS_PROGRAM_ID,
  candidateToEntry,
  entryHours,
  isShortService,
  type RosterCandidate,
  type RosterEntry,
  type SchoolProgram,
  type SchoolRoster,
  type SchoolSemester,
} from '@/lib/volunteer/schoolRoster';
import { RosterAdd } from './RosterAdd';
import { RosterExcel, type RosterExcelScope } from './RosterExcel';

const inputCls = 'h-11 rounded-md border border-slate-300 bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

/** 한 학기·한 활동의 명단 */
export function RosterPanel({
  year,
  semester,
  program,
  roster,
  previous,
  range,
  candidates,
  isPast,
  excelScope,
}: {
  year: number;
  semester: SchoolSemester;
  program: SchoolProgram;
  roster?: SchoolRoster;
  /** 바로 앞 학기의 같은 활동 */
  previous?: SchoolRoster;
  range: { startDate: string; endDate: string };
  candidates: RosterCandidate[];
  isPast: boolean;
  excelScope: RosterExcelScope;
}) {
  const { toast } = useToast();
  const isBus = program.id === BUS_PROGRAM_ID;
  const initial = {
    hours: String(roster?.hours ?? (isBus ? BUS_HOURS : '')),
    startDate: roster?.startDate || range.startDate,
    endDate: roster?.endDate || range.endDate,
  };
  const [form, setForm] = useState(initial);
  const [hoursError, setHoursError] = useState(false);
  const [busy, setBusy] = useState(false);
  // 엑셀로 1인당 시간이 정해지면 비어 있던 칸을 채운다
  useEffect(() => {
    if (roster?.hours) setForm((f) => (f.hours ? f : { ...f, hours: String(roster.hours) }));
  }, [roster?.hours]);

  const entries = Object.values(roster?.students || {}).sort(
    (a, b) => +a.grade - +b.grade || +a.classNum - +b.classNum || (Number(a.studentNum) || 999) - (Number(b.studentNum) || 999) || a.name.localeCompare(b.name, 'ko')
  );
  const inRoster = new Set(entries.map((e) => e.studentId));
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const total = roster ? entries.reduce((n, e) => n + entryHours(roster, e), 0) : 0;

  const run = async (work: () => Promise<void>, done?: string) => {
    setBusy(true);
    try {
      await work();
      if (done) toast({ title: done });
      return true;
    } catch (err) {
      console.error('[RosterPanel] save failed:', err);
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: '봉사활동 담당자나 관리자 계정인지, 네트워크가 연결되어 있는지 확인해 주세요.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (add: RosterEntry[], done: string) => {
    const hours = Number(form.hours);
    if (!form.hours.trim() || !Number.isFinite(hours) || hours <= 0) {
      setHoursError(true);
      document.getElementById('roster-hours')?.focus();
      return false;
    }
    if (!form.startDate || !form.endDate || form.endDate < form.startDate) {
      toast({ variant: 'destructive', title: '활동 기간을 확인해 주세요', description: '끝나는 날이 시작하는 날보다 빠를 수 없습니다.' });
      return false;
    }
    return run(
      () => saveRoster({ academicYear: year, semester, programId: program.id, programName: program.name, hours, startDate: form.startDate, endDate: form.endDate }, add),
      done
    );
  };

  const addStudents = (list: RosterCandidate[]) => {
    const fresh = list.filter((c) => !inRoster.has(c.id));
    if (!fresh.length) {
      toast({ title: '이미 모두 등록된 학생입니다' });
      return Promise.resolve(true);
    }
    return save(fresh.map(candidateToEntry), `${fresh.length}명을 등록했습니다`);
  };

  const byId = new Map(candidates.map((c) => [c.id, c]));
  const carry = previous && !isBus ? Object.keys(previous.students).flatMap((id) => (byId.has(id) && !inRoster.has(id) ? [byId.get(id)!] : [])) : [];

  return (
    <section className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
      <h3 className="text-base font-bold text-slate-900">
        {year}학년도 {semester}학기 {program.name}
        <span className="ml-2 text-sm font-semibold text-slate-600">
          {entries.length}명 · 모두 {total}시간
        </span>
      </h3>

      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1">
          <span className="block text-xs font-bold text-slate-700">
            1인당 시간 <span className="text-destructive" aria-hidden>*</span>
          </span>
          <input
            id="roster-hours"
            type="number"
            min={0.5}
            step={0.5}
            required
            aria-invalid={hoursError}
            aria-describedby={hoursError ? 'roster-hours-error' : undefined}
            value={form.hours}
            onChange={(e) => {
              setHoursError(false);
              setForm({ ...form, hours: e.target.value });
            }}
            className={`${inputCls} w-24 ${hoursError ? 'border-destructive' : ''}`}
          />
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-bold text-slate-700">시작일</span>
          <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={inputCls} />
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-bold text-slate-700">종료일</span>
          <input type="date" value={form.endDate} min={form.startDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={inputCls} />
        </label>
        {roster && (
          <Button className="h-11" disabled={!dirty || busy} onClick={() => save([], '시간과 기간을 저장했습니다')}>
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
            시간·기간 저장
          </Button>
        )}
        {carry.length > 0 && (
          <Button variant="outline" className="h-11" disabled={busy} onClick={() => addStudents(carry)}>
            <CopyPlus className="mr-1.5 h-4 w-4" />
            지난 학기 명단 가져오기 ({carry.length}명)
          </Button>
        )}
      </div>
      {hoursError && (
        <p id="roster-hours-error" className="text-xs font-semibold text-destructive" role="alert">
          학생 한 명이 이번 학기에 받을 시간을 먼저 적어 주세요.
        </p>
      )}

      <RosterAdd candidates={candidates} exclude={inRoster} busy={busy} isPast={isPast} onAdd={addStudents} excel={
        <RosterExcel
          scope={excelScope}
          current={{ programId: program.id, hours: Number(form.hours) > 0 ? Number(form.hours) : null, startDate: form.startDate, endDate: form.endDate }}
        />
      } />

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="bg-slate-100 text-xs font-bold text-slate-700">
            <tr>
              <th className="p-2 text-center">학년-반</th>
              <th className="p-2 text-center">번호</th>
              <th className="p-2 text-left">이름</th>
              <th className="p-2 text-center">인정 시간</th>
              <th className="p-2 text-left">비고</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {entries.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-sm text-slate-600">
                  {isBus ? '아직 등록된 차장이 없습니다.' : '아직 등록된 학생이 없습니다. 위에서 학생을 찾거나 명단을 붙여넣거나 엑셀로 올려 주세요.'}
                </td>
              </tr>
            )}
            {roster &&
              entries.map((e) => (
                <tr key={e.studentId}>
                  <td className="p-2 text-center whitespace-nowrap">{e.grade}-{e.classNum || '?'}</td>
                  <td className="p-2 text-center tabular-nums">{e.studentNum || '-'}</td>
                  <td className="p-2 font-bold whitespace-nowrap">{e.name}</td>
                  <td className="p-1 text-center">
                    <input
                      key={`${e.hours ?? ''}`}
                      type="number"
                      min={0}
                      step={0.5}
                      aria-label={`${e.name} 인정 시간`}
                      defaultValue={e.hours ?? ''}
                      placeholder={String(entryHours(roster, { ...e, hours: null }))}
                      disabled={busy}
                      onBlur={(ev) => {
                        const next = ev.target.value === '' ? null : Math.max(0, Number(ev.target.value));
                        if (next !== (e.hours ?? null)) run(() => setEntryHours(roster.id, e.studentId, next), `${e.name} 학생의 시간을 바꿨습니다`);
                      }}
                      className={`${inputCls} w-20 text-center tabular-nums`}
                    />
                  </td>
                  <td className="p-2">
                    <span className="flex flex-wrap gap-1">
                      {e.busName && <Badge variant="outline" className="whitespace-nowrap">{e.busName}</Badge>}
                      {e.releasedAt && (
                        <Badge variant="outline" className="border-amber-300 bg-amber-50 whitespace-nowrap text-amber-900">
                          {e.releasedAt} 해제{isShortService(roster, e) ? ' · 기간 부족' : ''}
                        </Badge>
                      )}
                      {typeof e.hours === 'number' && <Badge variant="outline" className="whitespace-nowrap">직접 정함</Badge>}
                    </span>
                  </td>
                  <td className="p-1 text-right">
                    {!e.busId && (
                      <Button
                        variant="ghost"
                        className="h-11 px-3 text-destructive"
                        disabled={busy}
                        onClick={() => confirm(`${e.name} 학생을 이 명단에서 뺄까요? 인정 시간도 함께 빠집니다.`) && run(() => removeEntry(roster.id, e.studentId), `${e.name} 학생을 뺐습니다`)}
                      >
                        빼기
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-600 break-keep">인정 시간 칸을 비워 두면 흐린 글씨의 시간이 적용됩니다. 학생마다 다르면 칸에 직접 적어 주세요. 적으면 바로 저장됩니다.</p>
    </section>
  );
}
