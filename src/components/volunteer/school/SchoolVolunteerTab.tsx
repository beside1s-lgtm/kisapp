'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bus, EyeOff, Loader2, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { loadPrograms, savePrograms, type ConductorSyncResult } from '@/lib/services/schoolVolunteerService';
import {
  BUS_HOURS,
  BUS_PROGRAM_ID,
  DEFAULT_PROGRAMS,
  MIN_SERVICE_DAYS,
  rosterCandidates,
  rosterId,
  termRange,
  type SchoolProgram,
  type SchoolRoster,
  type SchoolSemester,
} from '@/lib/volunteer/schoolRoster';
import type { AcademicCalendarConfig } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { cn } from '@/lib/utils';
import { RosterPanel } from './RosterPanel';

/** 교내 봉사 등록 — 학기·활동별 고정 명단과 인정 시간 (봉사활동 담당자·관리자) */
export function SchoolVolunteerTab({
  students,
  rosters,
  calendar,
  currentYear,
  sync,
}: {
  students: MasterStudent[];
  /** null = 불러오는 중 */
  rosters: SchoolRoster[] | null;
  calendar?: AcademicCalendarConfig;
  currentYear: number;
  sync: { result: ConductorSyncResult | null; error: boolean };
}) {
  const { toast } = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const [year, setYear] = useState(currentYear);
  const [semester, setSemester] = useState<SchoolSemester>(today > termRange(calendar, currentYear, 1).endDate ? 2 : 1);
  const [programs, setPrograms] = useState<SchoolProgram[]>(DEFAULT_PROGRAMS);
  const [programId, setProgramId] = useState(BUS_PROGRAM_ID);
  const [newName, setNewName] = useState<string | null>(null);

  useEffect(() => {
    loadPrograms().then(setPrograms).catch((err) => console.error('[SchoolVolunteerTab] programs:', err));
  }, []);

  const byId = useMemo(() => new Map((rosters || []).map((r) => [r.id, r])), [rosters]);
  const candidates = useMemo(() => rosterCandidates(students, year, currentYear), [students, year, currentYear]);
  // 목록에서 뺀 활동도 그 학기 명단이 있으면 보여 준다
  const visible = programs.filter((p) => !p.hidden || byId.has(rosterId(year, semester, p.id)));
  const program = visible.find((p) => p.id === programId) || visible[0];
  const previous = semester === 2 ? { y: year, s: 1 as SchoolSemester } : { y: year - 1, s: 2 as SchoolSemester };

  const updatePrograms = async (next: SchoolProgram[], done: string) => {
    try {
      await savePrograms(next);
      setPrograms(next);
      toast({ title: done });
      return true;
    } catch (err) {
      console.error('[SchoolVolunteerTab] savePrograms:', err);
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: '봉사활동 담당자나 관리자 계정인지 확인해 주세요.' });
      return false;
    }
  };

  const addProgram = async () => {
    const name = (newName || '').trim();
    if (!name) return;
    const same = programs.find((p) => p.name.replace(/\s/g, '') === name.replace(/\s/g, ''));
    if (same && !same.hidden) return toast({ variant: 'destructive', title: '이미 있는 활동입니다', description: same.name });
    const id = same?.id || `p${Date.now()}`;
    const next = same ? programs.map((p) => (p.id === id ? { ...p, hidden: false } : p)) : [...programs, { id, name }];
    if (await updatePrograms(next, `「${name}」 활동을 추가했습니다`)) {
      setProgramId(id);
      setNewName(null);
    }
  };

  const hideProgram = () => {
    if (!program || !confirm(`「${program.name}」을 활동 목록에서 뺄까요?\n이미 등록한 학기 명단과 시간은 그대로 남습니다.`)) return;
    updatePrograms(programs.map((p) => (p.id === program.id ? { ...p, hidden: true } : p)), `「${program.name}」을 목록에서 뺐습니다`);
  };

  return (
    <div className="space-y-3">
      <section className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
        <p className="text-xs text-slate-600 break-keep">
          학기마다 정해진 학생이 하는 교내 봉사입니다. 신청서와 확인서 없이 명단만 등록하면 시간이 학생에게 쌓이고 졸업사정에도 반영됩니다.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1">
            <span className="block text-xs font-bold text-slate-700">학년도</span>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="h-11 rounded-md border border-slate-300 bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={currentYear - n}>
                  {currentYear - n}학년도
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-1" role="group" aria-label="학기">
            {([1, 2] as SchoolSemester[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === semester}
                onClick={() => setSemester(s)}
                className={cn(
                  'h-11 rounded-md border px-4 text-sm font-bold whitespace-nowrap',
                  s === semester ? 'border-primary bg-primary text-primary-foreground' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                )}
              >
                {s}학기
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="교내 봉사 활동">
          {visible.map((p) => {
            const n = Object.keys(byId.get(rosterId(year, semester, p.id))?.students || {}).length;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === program?.id}
                onClick={() => setProgramId(p.id)}
                className={cn(
                  'inline-flex h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-bold whitespace-nowrap',
                  p.id === program?.id ? 'border-primary bg-blue-50 text-primary' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                )}
              >
                {p.id === BUS_PROGRAM_ID && <Bus className="h-4 w-4" />}
                {p.name}
                <Badge variant="outline" className="bg-white text-xs">{n}명</Badge>
              </button>
            );
          })}
          {newName === null ? (
            <Button variant="outline" className="h-11" onClick={() => setNewName('')}>
              <Plus className="mr-1 h-4 w-4" />
              활동 추가
            </Button>
          ) : (
            <form
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                addProgram();
              }}
            >
              <input
                autoFocus
                aria-label="새 활동 이름"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="예: 도서관 도우미"
                className="h-11 w-44 rounded-md border border-slate-300 px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <Button type="submit" className="h-11" disabled={!newName.trim()}>추가</Button>
              <Button type="button" variant="outline" className="h-11" onClick={() => setNewName(null)}>취소</Button>
            </form>
          )}
        </div>
      </section>

      {program?.id === BUS_PROGRAM_ID && (
        <div className="space-y-1 rounded-xl border border-blue-200 bg-blue-50/60 p-3 text-xs text-slate-700 break-keep">
          <p>
            버스 시스템에서 차장으로 등록하면 그 학기 명단에 자동으로 들어오고 {BUS_HOURS}시간을 받습니다. 차장에서 해제해도 여기 기록은 남습니다.
            다만 {MIN_SERVICE_DAYS}일을 채우지 못하고 해제되면 0시간으로 두니, 필요하면 시간을 직접 적어 주세요.
          </p>
          {sync.error && (
            <p className="flex items-start gap-1.5 font-semibold text-destructive" role="alert">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              버스 시스템의 차장 명단을 맞추지 못했습니다. 새로고침한 뒤에도 같으면 관리자에게 알려 주세요.
            </p>
          )}
          {!!sync.result?.unresolved.length && (
            <p className="flex items-start gap-1.5 font-semibold text-destructive" role="alert">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              학생 계정과 연결되지 않은 차장 {sync.result.unresolved.length}명: {sync.result.unresolved.join(', ')}. 아래에서 직접 추가해 주세요.
            </p>
          )}
        </div>
      )}

      {rosters === null ? (
        <div className="flex justify-center rounded-xl border bg-card p-10">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : (
        program && (
          <RosterPanel
            key={rosterId(year, semester, program.id)}
            year={year}
            semester={semester}
            program={program}
            roster={byId.get(rosterId(year, semester, program.id))}
            previous={byId.get(rosterId(previous.y, previous.s, program.id))}
            range={termRange(calendar, year, semester)}
            candidates={candidates}
            isPast={year !== currentYear}
            excelScope={{ year, semester, programs: visible, rosters: byId, range: termRange(calendar, year, semester), candidates }}
          />
        )
      )}

      {program && program.id !== BUS_PROGRAM_ID && !program.hidden && (
        <Button variant="ghost" className="h-11 text-slate-600" onClick={hideProgram}>
          <EyeOff className="mr-1.5 h-4 w-4" />
          「{program.name}」을 활동 목록에서 빼기
        </Button>
      )}
    </div>
  );
}
