'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { SubjectTeacherGroup } from '@/lib/types';
import { EmailChips, type FacultyOption } from '../org-draft/EmailChips';

type Props = {
  groups: SubjectTeacherGroup[];
  faculty: FacultyOption[];
  nameOf: (email: string) => string;
  leaving: Set<string>;
  /** 담임과 겹치는 교원 (경고 표시) */
  homeroomEmails: Set<string>;
  onChange: (groups: SubjectTeacherGroup[]) => void;
};

/** 차년도 교과전담 (과목별 전담 교사) */
export function SubjectGroupsSection({ groups, faculty, nameOf, leaving, homeroomEmails, onChange }: Props) {
  const [newName, setNewName] = useState('');

  const addGroup = () => {
    const name = newName.trim();
    if (!name || groups.some((g) => g.categoryName.trim() === name)) return;
    onChange([...groups, { id: `subj_${Date.now().toString(36)}`, categoryName: name, teacherEmails: [] }]);
    setNewName('');
  };
  const patch = (id: string, p: Partial<SubjectTeacherGroup>) => onChange(groups.map((g) => (g.id === id ? { ...g, ...p } : g)));

  const overlap = Array.from(new Set(groups.flatMap((g) => g.teacherEmails || []))).filter((em) => homeroomEmails.has(em));

  return (
    <section className="rounded-xl border bg-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 bg-slate-100">
        <h3 className="text-sm font-extrabold text-slate-900 whitespace-nowrap">교과전담 ({groups.length})</h3>
        <span className="text-xs text-slate-600 break-keep">특별실 차년도 담당은 과목별 전담 교사로 자동 배정됩니다.</span>
      </div>
      {groups.length === 0 && <p className="px-3 py-3 text-xs text-slate-500">아래에서 전담 과목을 추가하세요.</p>}
      {groups.map((g) => (
        <div key={g.id} className="flex flex-col sm:flex-row sm:items-start gap-1.5 px-3 py-2 border-b">
          <Input
            value={g.categoryName}
            onChange={(e) => patch(g.id, { categoryName: e.target.value })}
            className="h-9 sm:w-36 text-sm font-bold shrink-0"
            aria-label="전담 과목명"
          />
          <div className="flex-1 min-w-0">
            <EmailChips
              emails={g.teacherEmails || []}
              faculty={faculty}
              nameOf={nameOf}
              warnEmails={leaving}
              onChange={(list) => patch(g.id, { teacherEmails: list })}
            />
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-9 p-0 shrink-0 self-end sm:self-start text-slate-500 hover:text-destructive"
            onClick={() => onChange(groups.filter((x) => x.id !== g.id))}
            aria-label={`${g.categoryName} 삭제`}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-50">
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addGroup()}
          placeholder="전담 과목 (예: 영어전담)"
          className="h-9 text-xs flex-1 min-w-0 max-w-xs bg-white"
        />
        <Button size="sm" variant="outline" className="h-9 gap-1 text-xs font-bold shrink-0" onClick={addGroup} disabled={!newName.trim()}>
          <Plus className="w-3.5 h-3.5" /> 추가
        </Button>
      </div>
      {overlap.length > 0 && (
        <p className="px-3 py-1.5 text-[11px] text-amber-800 bg-amber-50 border-t break-keep">
          담임과 교과전담을 함께 맡은 교원: {overlap.map(nameOf).join(', ')}
        </p>
      )}
    </section>
  );
}
