'use client';

import React, { useMemo } from 'react';
import { Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { COUNCIL_GRADES, councilRoleLabel, type CouncilMember, type CouncilRole } from '@/lib/student-council/types';
import type { CouncilCandidate } from './councilStudents';

/** 학급 임원 — 학년 탭 · 반마다 학급회장 1 · 학급부회장 2 칸 */
const SLOTS: { role: CouncilRole; index: number; label: string }[] = [
  { role: 'classPresident', index: 0, label: '학급회장' },
  { role: 'classVice', index: 0, label: '학급부회장' },
  { role: 'classVice', index: 1, label: '학급부회장 2' },
];

export function ClassOfficerSection({
  grade,
  onGradeChange,
  members,
  candidates,
  disabled,
  onSetSlot,
}: {
  grade: string;
  onGradeChange: (g: string) => void;
  members: CouncilMember[];
  candidates: CouncilCandidate[];
  disabled: boolean;
  onSetSlot: (grade: string, classNum: string, role: CouncilRole, index: number, studentId: string | null) => void;
}) {
  const classes = useMemo(() => {
    const set = new Set(candidates.filter((c) => c.grade === grade).map((c) => c.classNum));
    return Array.from(set).sort((a, b) => +a - +b);
  }, [candidates, grade]);

  const filledByGrade = useMemo(() => {
    const m: Record<string, number> = {};
    members.filter((x) => x.role === 'classPresident' || x.role === 'classVice').forEach((x) => (m[x.grade] = (m[x.grade] || 0) + 1));
    return m;
  }, [members]);

  const roleOf = useMemo(() => new Map(members.map((m) => [m.studentId, m.role])), [members]);

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Users className="w-5 h-5 text-primary shrink-0" />
        <h2 className="text-base font-bold text-slate-900">학급 임원</h2>
        <div className="flex gap-1 overflow-x-auto overscroll-x-contain no-scrollbar ml-auto">
          {COUNCIL_GRADES.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => onGradeChange(g)}
              className={cn(
                'h-11 min-w-[3.5rem] shrink-0 rounded-lg border px-2 text-sm font-bold whitespace-nowrap',
                g === grade ? 'border-primary bg-primary text-primary-foreground' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              {g}학년
              {filledByGrade[g] ? <span className="ml-1 text-[11px] font-semibold opacity-80">{filledByGrade[g]}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {classes.length === 0 ? (
        <p className="text-sm text-slate-500">{grade}학년 학생이 없습니다.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-2 py-2 text-center text-xs font-bold text-slate-700 whitespace-nowrap w-16">반</th>
                {SLOTS.map((s) => (
                  <th key={`${s.role}-${s.index}`} className="px-2 py-2 text-left text-xs font-bold text-slate-700 whitespace-nowrap">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {classes.map((cls) => {
                const pool = candidates.filter((c) => c.grade === grade && c.classNum === cls);
                return (
                  <tr key={cls} className="border-t border-slate-100">
                    <td className="px-2 py-1 text-center font-bold text-slate-800 whitespace-nowrap">
                      {grade}-{cls}
                    </td>
                    {SLOTS.map((s) => {
                      const holders = members.filter((m) => m.role === s.role && m.grade === grade && m.classNum === cls);
                      const current = holders[s.index]?.studentId || '';
                      return (
                        <td key={`${s.role}-${s.index}`} className="px-2 py-1">
                          <select
                            aria-label={`${grade}-${cls} ${s.label}`}
                            value={current}
                            disabled={disabled}
                            onChange={(e) => onSetSlot(grade, cls, s.role, s.index, e.target.value || null)}
                            className="h-11 w-full min-w-[9rem] rounded-md border border-slate-300 bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:bg-slate-100"
                          >
                            <option value="">— 없음 —</option>
                            {pool.map((c) => {
                              const taken = roleOf.get(c.id);
                              const blocked = !!taken && c.id !== current;
                              return (
                                <option key={c.id} value={c.id} disabled={blocked}>
                                  {c.studentNum ? `${c.studentNum}번 ` : ''}
                                  {c.name}
                                  {blocked ? ` (${councilRoleLabel(taken!)})` : ''}
                                </option>
                              );
                            })}
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
