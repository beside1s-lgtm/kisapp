'use client';

import React, { useMemo, useState } from 'react';
import { Crown, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { COUNCIL_ROLES, type CouncilMember, type CouncilRole } from '@/lib/student-council/types';
import { candidateLabel, type CouncilCandidate } from './councilStudents';

const SCHOOL_ROLES = COUNCIL_ROLES.filter((r) => r.scope === 'school');

/** 전교 임원 — 직별 학생 칩 + 이름 검색으로 추가 */
export function SchoolOfficerSection({
  members,
  candidates,
  disabled,
  onAdd,
  onRemove,
}: {
  members: CouncilMember[];
  candidates: CouncilCandidate[];
  disabled: boolean;
  onAdd: (role: CouncilRole, c: CouncilCandidate) => void;
  onRemove: (role: CouncilRole, studentId: string) => void;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex items-center gap-2">
        <Crown className="w-5 h-5 text-primary shrink-0" />
        <h2 className="text-base font-bold text-slate-900">전교 임원</h2>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {SCHOOL_ROLES.map((r) => (
          <RoleBox
            key={r.key}
            role={r.key}
            label={r.label}
            max={r.max}
            members={members.filter((m) => m.role === r.key)}
            candidates={candidates}
            takenIds={new Set(members.map((m) => m.studentId))}
            disabled={disabled}
            onAdd={onAdd}
            onRemove={onRemove}
          />
        ))}
      </div>
    </section>
  );
}

function RoleBox({
  role,
  label,
  max,
  members,
  candidates,
  takenIds,
  disabled,
  onAdd,
  onRemove,
}: {
  role: CouncilRole;
  label: string;
  max: number;
  members: CouncilMember[];
  candidates: CouncilCandidate[];
  takenIds: Set<string>;
  disabled: boolean;
  onAdd: (role: CouncilRole, c: CouncilCandidate) => void;
  onRemove: (role: CouncilRole, studentId: string) => void;
}) {
  const [q, setQ] = useState('');
  const full = members.length >= max;
  const results = useMemo(() => {
    const t = q.trim().replace(/\s+/g, '');
    if (!t) return [];
    return candidates
      .filter((c) => !takenIds.has(c.id) && (c.name.replace(/\s+/g, '').includes(t) || `${c.grade}-${c.classNum}`.startsWith(t)))
      .slice(0, 8);
  }, [q, candidates, takenIds]);

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-slate-800">{label}</span>
        <span className="text-xs text-slate-500 whitespace-nowrap">
          {members.length} / 최대 {max}명
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5 min-h-[2.25rem]">
        {members.length === 0 && <span className="text-xs text-slate-500 self-center">아직 없음</span>}
        {members.map((m) => (
          <span key={m.studentId} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white pl-2 text-sm whitespace-nowrap">
            {candidateLabel({ grade: m.grade, classNum: m.classNum, studentNum: m.studentNum || '', name: m.name })}
            {!disabled && (
              <button
                type="button"
                className="h-9 w-9 inline-flex items-center justify-center text-slate-500 hover:text-destructive"
                aria-label={`${m.name} ${label}에서 빼기`}
                onClick={() => onRemove(role, m.studentId)}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </span>
        ))}
      </div>
      {!disabled && !full && (
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="이름 또는 학년-반(예: 6-1) 검색"
            aria-label={`${label} 학생 검색`}
            className="h-11 pl-8 bg-white"
          />
          {results.length > 0 && (
            <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-md">
              {results.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="w-full min-h-[44px] px-3 text-left text-sm hover:bg-blue-50"
                    onClick={() => {
                      onAdd(role, c);
                      setQ('');
                    }}
                  >
                    {candidateLabel(c)}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {q.trim() && results.length === 0 && <p className="mt-1 text-xs text-slate-500">찾는 학생이 없습니다. (이미 다른 임원이면 목록에 나오지 않습니다)</p>}
        </div>
      )}
    </div>
  );
}
