'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SCHOOL_GRADES } from '@/lib/year-transition/types';
import type { OrgStructure } from '@/lib/types';
import { EmailChips, type FacultyOption } from './EmailChips';

type Org = Partial<OrgStructure>;

type Props = {
  org: Org;
  faculty: FacultyOption[];
  nameOf: (email: string) => string;
  leaving: Set<string>;
  update: (fn: (prev: Org) => Org) => void;
};

/** 차년도 교과전담 그룹 + 학년별 교과 담당 */
export function SubjectsSection({ org, faculty, nameOf, leaving, update }: Props) {
  const [newGroup, setNewGroup] = useState('');
  const groups = org.subjectTeacherGroups || [];

  const addGroup = () => {
    const name = newGroup.trim();
    if (!name || groups.some((g) => g.categoryName.trim() === name)) return;
    update((prev) => ({
      ...prev,
      subjectTeacherGroups: [...(prev.subjectTeacherGroups || []), { id: `subj_${Date.now().toString(36)}`, categoryName: name, teacherEmails: [] }],
    }));
    setNewGroup('');
  };

  return (
    <div className="space-y-3">
      <section className="rounded-lg border bg-white overflow-hidden">
        <h4 className="px-2.5 py-1.5 text-xs font-extrabold bg-slate-100 text-slate-800">교과전담 ({groups.length})</h4>
        {groups.map((g) => (
          <div key={g.id} className="flex flex-col sm:flex-row sm:items-start gap-1.5 px-2.5 py-2 border-b">
            <Input
              value={g.categoryName}
              onChange={(e) =>
                update((prev) => ({
                  ...prev,
                  subjectTeacherGroups: (prev.subjectTeacherGroups || []).map((x) => (x.id === g.id ? { ...x, categoryName: e.target.value } : x)),
                }))
              }
              className="h-9 sm:w-40 text-sm font-bold shrink-0"
              aria-label="전담 과목명"
            />
            <div className="flex-1 min-w-0">
              <EmailChips
                emails={g.teacherEmails || []}
                faculty={faculty}
                nameOf={nameOf}
                warnEmails={leaving}
                onChange={(list) =>
                  update((prev) => ({
                    ...prev,
                    subjectTeacherGroups: (prev.subjectTeacherGroups || []).map((x) => (x.id === g.id ? { ...x, teacherEmails: list } : x)),
                  }))
                }
              />
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-9 w-9 p-0 shrink-0 self-end sm:self-start text-slate-500 hover:text-destructive"
              onClick={() => update((prev) => ({ ...prev, subjectTeacherGroups: (prev.subjectTeacherGroups || []).filter((x) => x.id !== g.id) }))}
              aria-label={`${g.categoryName} 삭제`}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        ))}
        <div className="flex items-center gap-1.5 px-2.5 py-2 bg-slate-50">
          <Input
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addGroup()}
            placeholder="전담 과목 (예: 영어전담)"
            className="h-9 text-xs flex-1 min-w-0 max-w-xs bg-white"
          />
          <Button size="sm" variant="outline" className="h-9 gap-1 text-xs font-bold shrink-0" onClick={addGroup} disabled={!newGroup.trim()}>
            <Plus className="w-3.5 h-3.5" /> 추가
          </Button>
        </div>
      </section>

      <section className="rounded-lg border bg-white overflow-hidden">
        <h4 className="px-2.5 py-1.5 text-xs font-extrabold bg-slate-100 text-slate-800">학년별 교과 담당</h4>
        {SCHOOL_GRADES.map((g) => (
          <div key={g} className="flex items-start gap-2 px-2.5 py-2 border-b last:border-0">
            <span className="w-12 shrink-0 pt-1.5 text-sm font-bold text-slate-900">{g}학년</span>
            <EmailChips
              emails={org.gradeSubjects?.[g] || []}
              faculty={faculty}
              nameOf={nameOf}
              warnEmails={leaving}
              onChange={(list) => update((prev) => ({ ...prev, gradeSubjects: { ...(prev.gradeSubjects || {}), [g]: list } }))}
            />
          </div>
        ))}
      </section>
    </div>
  );
}
