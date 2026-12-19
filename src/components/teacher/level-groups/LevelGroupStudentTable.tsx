'use client';

import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { MasterStudent } from '@/lib/types/masterStudent';
import type { LevelGroup } from '@/lib/services/levelGroupService';

interface Props {
  students: MasterStudent[];
  groups: LevelGroup[];
  canEdit: boolean;
  onAssign: (studentId: string, groupId: string | null) => void;
  /** 머리글 오른쪽 추가 버튼 (템플릿 내려받기/올리기) */
  actions?: React.ReactNode;
  loading?: boolean;
}

const NONE = '__none__';

/** 학년 학생별 수준별 그룹 배정 표 (학년-반 → 수준별 그룹) */
export function LevelGroupStudentTable({ students, groups, canEdit, onAssign, actions, loading }: Props) {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');

  const groupOf = useMemo(() => {
    const m = new Map<string, LevelGroup>();
    groups.forEach((g) => g.studentIds.forEach((id) => m.set(id, g)));
    return m;
  }, [groups]);

  const classes = useMemo(
    () => Array.from(new Set(students.map((s) => String(s.classNum || '')).filter(Boolean))).sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0)),
    [students]
  );
  const unassigned = students.filter((s) => !groupOf.has(s.studentId || s.id || '')).length;

  const shown = students.filter((s) => {
    if (classFilter !== 'all' && String(s.classNum) !== classFilter) return false;
    const q = search.trim();
    return !q || String(s.nameKo || s.name || '').includes(q) || String(s.studentNum || '') === q;
  });

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-black text-slate-900">
          학생 배정 <span className="ml-1 text-xs font-semibold text-slate-500">{students.length}명 · 미배정 <b className={unassigned ? 'text-[#B01E23]' : ''}>{unassigned}</b>명</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          {actions}
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger className="h-11 sm:h-9 w-24 shrink-0 text-sm" aria-label="반 선택">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">전체 반</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}반
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative flex-1 min-w-0 sm:w-48">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="이름·번호" aria-label="학생 검색" className="h-11 sm:h-9 pl-8 text-sm" />
          </div>
        </div>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="bg-slate-100 text-xs text-slate-600">
            <tr>
              <th className="px-2 py-2 text-left font-bold whitespace-nowrap">반</th>
              <th className="px-2 py-2 text-left font-bold whitespace-nowrap">번호</th>
              <th className="px-2 py-2 text-left font-bold whitespace-nowrap">이름</th>
              <th className="px-2 py-2 text-left font-bold whitespace-nowrap">수준별 그룹</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((s) => {
              const id = s.studentId || s.id || '';
              const g = groupOf.get(id);
              return (
                <tr key={id} className={g ? '' : 'bg-red-50/40'}>
                  <td className="px-2 py-1.5 whitespace-nowrap">{s.classNum}반</td>
                  <td className="px-2 py-1.5 whitespace-nowrap tabular-nums">{s.studentNum || '-'}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap font-semibold">
                    {s.nameKo || s.name}
                    {s.transferPending ? <span className="ml-1 text-[10px] font-bold text-[#B01E23]">전출 예정</span> : null}
                  </td>
                  <td className="px-2 py-1">
                    {canEdit ? (
                      <Select value={g?.id || NONE} onValueChange={(v) => onAssign(id, v === NONE ? null : v)} disabled={groups.length === 0}>
                        <SelectTrigger className="h-9 w-40 text-sm" aria-label={`${s.nameKo || s.name} 그룹`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>미배정</SelectItem>
                          {groups.map((x) => (
                            <SelectItem key={x.id} value={x.id}>
                              {x.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className={g ? 'text-slate-800' : 'text-slate-400'}>{g?.name || '미배정'}</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                  {loading ? '학생 명단을 불러오는 중…' : '학생이 없습니다.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
