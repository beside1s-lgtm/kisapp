'use client';

import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { studentLabel } from '@/lib/student-guidance/logic';
import type { GuidanceStudent } from '@/lib/student-guidance/types';
import { inputProps } from './fields';

/** 관련 학생 여러 명 고르기 — 동명이인을 구분할 수 있게 학년·반·번호를 함께 보여 준다 */
export function StudentPicker({
  id,
  students,
  selected,
  error,
  onChange,
}: {
  id: string;
  students: GuidanceStudent[];
  selected: GuidanceStudent[];
  error?: string;
  onChange: (next: GuidanceStudent[]) => void;
}) {
  const [q, setQ] = useState('');
  const results = useMemo(() => {
    const t = q.replace(/\s+/g, '');
    if (!t) return [];
    const taken = new Set(selected.map((s) => s.id));
    return students.filter((s) => !taken.has(s.id) && (s.name.replace(/\s+/g, '').includes(t) || `${s.grade}-${s.classNum}` === t)).slice(0, 40);
  }, [q, students, selected]);

  return (
    <div className="space-y-2">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((s) => (
            <span key={s.id} className="inline-flex items-center rounded-lg border border-blue-200 bg-white pl-2.5 text-sm whitespace-nowrap">
              {studentLabel(s)}
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center text-slate-500 hover:text-destructive"
                aria-label={`${s.name} 빼기`}
                onClick={() => onChange(selected.filter((x) => x.id !== s.id))}
              >
                <X className="h-4 w-4" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input {...inputProps(id, error)} style={{ paddingLeft: 36 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름 또는 학년-반 (예: 5-2)" autoComplete="off" />
      </div>
      {results.length > 0 && (
        <ul className="max-h-48 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white">
          {results.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="min-h-[44px] w-full px-3 text-left text-sm hover:bg-blue-50"
                onClick={() => {
                  onChange([...selected, s]);
                  setQ('');
                }}
              >
                {studentLabel(s)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {q.trim() && results.length === 0 && <p className="text-xs text-slate-600">찾는 학생이 없습니다.</p>}
    </div>
  );
}
