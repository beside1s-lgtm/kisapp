'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { caseKind, koreanDate, measureText, STAGES, stageDef, stageOf, studentLabel, type CaseStage } from '@/lib/student-guidance/logic';
import type { CasePatch, GuidanceCase, GuidanceMeeting, GuidanceStudent, NewCaseInput } from '@/lib/student-guidance/types';
import { cn } from '@/lib/utils';
import { CaseCreateDialog } from './CaseCreateDialog';
import { CaseDetailDialog } from './CaseDetailDialog';
import { Pill } from './fields';

/** 사안·징계 — 접수부터 종결까지 학생별 목록 */
export function CasesPanel({
  year,
  cases,
  meetings,
  students,
  onCreate,
  onSave,
  onPrint,
}: {
  year: number;
  cases: GuidanceCase[];
  meetings: GuidanceMeeting[];
  students: GuidanceStudent[];
  onCreate: (students: GuidanceStudent[], input: NewCaseInput) => Promise<boolean>;
  onSave: (id: string, patch: CasePatch) => Promise<boolean>;
  onPrint: (doc: { html: string }) => void;
}) {
  const [stage, setStage] = useState<CaseStage | 'all'>('all');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const out: Partial<Record<CaseStage, number>> = {};
    cases.forEach((c) => (out[stageOf(c)] = (out[stageOf(c)] || 0) + 1));
    return out;
  }, [cases]);
  const list = useMemo(() => {
    const t = q.replace(/\s+/g, '');
    return cases.filter((c) => (stage === 'all' ? !c.cancelledOn : stageOf(c) === stage) && (!t || c.studentName.replace(/\s+/g, '').includes(t) || `${c.grade}-${c.classNum}` === t));
  }, [cases, stage, q]);
  const open = cases.find((c) => c.id === openId);
  const filters: { key: CaseStage | 'all'; label: string; n: number }[] = [
    { key: 'all', label: '전체', n: cases.length - (counts.cancelled || 0) },
    ...STAGES.filter((s) => s.key !== 'cancelled' || counts.cancelled).map((s) => ({ key: s.key, label: s.label, n: counts[s.key] || 0 })),
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="h-11 bg-white" style={{ paddingLeft: 36 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름 또는 학년-반" aria-label="학생 검색" />
        </div>
        <Button className="ml-auto h-11 shrink-0" onClick={() => setCreating(true)}>
          <Plus /> 사안 접수
        </Button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar" role="group" aria-label="진행 단계">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={stage === f.key}
            onClick={() => setStage(f.key)}
            className={cn('h-11 shrink-0 rounded-lg border px-3 text-sm font-bold whitespace-nowrap', stage === f.key ? 'border-primary bg-primary text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}
          >
            {f.label} {f.n}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-700 break-keep">
          {cases.length ? '조건에 맞는 사안이 없습니다.' : `${year}학년도에 접수한 사안이 없습니다.`}
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {list.map((c) => {
            const s = stageDef(stageOf(c));
            const k = caseKind(c.kind);
            const m = meetings.find((x) => x.id === c.meetingId);
            return (
              <li key={c.id}>
                <button type="button" className="flex w-full flex-col gap-1.5 p-3 text-left hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-4" onClick={() => setOpenId(c.id)}>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900">{studentLabel(c)}</span>
                      <Pill className={k.className}>{k.label}</Pill>
                    </span>
                    <span className="block truncate text-xs text-slate-600">
                      {koreanDate(c.incidentDate)}{c.place ? ` · ${c.place}` : ''} · {c.details}
                    </span>
                    {(m || c.measure) && (
                      <span className="block text-xs font-semibold text-slate-800 break-keep">
                        {[m && `제${m.round}회 선도위원회`, measureText(c)].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </span>
                  <Pill className={cn('self-start sm:self-center', s.className)}>{s.label}</Pill>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating && <CaseCreateDialog students={students} onClose={() => setCreating(false)} onCreate={onCreate} />}
      {open && <CaseDetailDialog key={open.id} data={open} cases={cases} meetings={meetings} onClose={() => setOpenId(null)} onSave={onSave} onPrint={onPrint} />}
    </div>
  );
}
