'use client';

import { useState } from 'react';
import { Eraser, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SearchableUserSelect } from '@/components/settings-modal';
import type { Department, OrgStructure } from '@/lib/types';
import { EmailChips, type FacultyOption } from './EmailChips';

type Org = Partial<OrgStructure>;

type Props = {
  org: Org;
  faculty: FacultyOption[];
  nameOf: (email: string) => string;
  leaving: Set<string>;
  update: (fn: (prev: Org) => Org) => void;
};

const lc = (e?: string | null) => (e || '').trim().toLowerCase();

/** 차년도 부서 (부서명·부장·부원) */
export function DepartmentsSection({ org, faculty, nameOf, leaving, update }: Props) {
  const [newName, setNewName] = useState('');
  const depts = org.departments || [];

  const patchDept = (id: string, patch: Partial<Department>) =>
    update((prev) => ({
      ...prev,
      departments: (prev.departments || []).map((d) => (d.id === id ? { ...d, ...patch } : d)),
    }));

  const setMembers = (id: string, members: string[]) =>
    update((prev) => {
      // 빠진 부원의 부서 내 담당 업무 기록도 함께 정리
      const dmd = { ...(prev.deptMemberDuties || {}) };
      if (dmd[id]) {
        dmd[id] = Object.fromEntries(Object.entries(dmd[id]).filter(([em]) => members.includes(lc(em))));
      }
      return {
        ...prev,
        deptMemberDuties: dmd,
        departments: (prev.departments || []).map((d) => (d.id === id ? { ...d, memberEmails: members } : d)),
      };
    });

  const addDept = () => {
    const name = newName.trim();
    if (!name || depts.some((d) => d.name.trim() === name)) return;
    update((prev) => ({
      ...prev,
      departments: [
        ...(prev.departments || []),
        { id: `dept_${Date.now().toString(36)}`, name, headEmail: null, memberEmails: [] },
      ],
    }));
    setNewName('');
  };

  /** 부장·부원 비우기 (부서 이름은 남김). ids 생략 시 전체 부서 */
  const clearPeople = (ids?: string[]) =>
    update((prev) => {
      const target = new Set(ids || (prev.departments || []).map((d) => d.id));
      const dmd = { ...(prev.deptMemberDuties || {}) };
      target.forEach((id) => delete dmd[id]);
      return {
        ...prev,
        deptMemberDuties: dmd,
        departments: (prev.departments || []).map((d) =>
          target.has(d.id) ? { ...d, headEmail: null, headName: null, memberEmails: [] } : d,
        ),
      };
    });

  const peopleCount = depts.reduce((n, d) => n + (d.headEmail ? 1 : 0) + (d.memberEmails || []).length, 0);

  const clearAll = () => {
    if (!confirm(`부서 ${depts.length}개의 부장·부원을 모두 비웁니다. 부서 이름은 남습니다. ([저장]을 누르기 전까지는 초안에 반영되지 않습니다) 계속할까요?`)) return;
    clearPeople();
  };

  const removeDept = (d: Department) => {
    if (!confirm(`차년도 조직도 초안에서 '${d.name}' 부서를 삭제할까요? (올해 조직도에는 영향 없음)`)) return;
    update((prev) => {
      const dmd = { ...(prev.deptMemberDuties || {}) };
      delete dmd[d.id];
      return { ...prev, deptMemberDuties: dmd, departments: (prev.departments || []).filter((x) => x.id !== d.id) };
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addDept()}
          placeholder="새 부서명 (예: 교육과정부)"
          className="h-9 text-xs flex-1 min-w-0 max-w-xs bg-white"
        />
        <Button size="sm" variant="outline" className="h-9 gap-1 text-xs font-bold shrink-0" onClick={addDept} disabled={!newName.trim()}>
          <Plus className="w-3.5 h-3.5" /> 부서 추가
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-9 gap-1 text-xs font-bold shrink-0 ml-auto text-destructive border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
          onClick={clearAll}
          disabled={peopleCount === 0}
          title="모든 부서의 부장·부원을 비웁니다 (부서 이름은 유지)"
        >
          <Eraser className="w-3.5 h-3.5" /> 전체 비우기
        </Button>
      </div>
      {depts.length === 0 && <p className="text-xs text-slate-500 py-4 text-center">부서가 없습니다.</p>}
      {depts.map((d) => (
        <div key={d.id} className="rounded-lg border bg-white p-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={d.name}
              onChange={(e) => patchDept(d.id, { name: e.target.value })}
              className="h-9 w-40 text-sm font-extrabold"
              aria-label="부서명"
            />
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <span className="whitespace-nowrap">부장</span>
              <SearchableUserSelect
                users={faculty}
                value={d.headEmail || ''}
                onSelect={(em) => patchDept(d.id, { headEmail: em || null, headName: em ? nameOf(em) : null })}
                allowUnassign
                unassignLabel="미지정"
                placeholder="부장 선택"
                triggerClassName="h-9 w-36 text-xs bg-white"
              />
              {d.headEmail && leaving.has(lc(d.headEmail)) && (
                <span className="text-[11px] text-amber-800 whitespace-nowrap">떠나는 교원</span>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-9 gap-1 px-2 ml-auto text-xs font-bold text-slate-600 hover:text-destructive"
              onClick={() => clearPeople([d.id])}
              disabled={!d.headEmail && (d.memberEmails || []).length === 0}
              title={`${d.name}의 부장·부원 비우기`}
              aria-label={`${d.name} 부장·부원 비우기`}
            >
              <Eraser className="w-4 h-4" /> 비우기
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-9 w-9 p-0 text-slate-500 hover:text-destructive"
              onClick={() => removeDept(d)}
              aria-label={`${d.name} 부서 삭제`}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap pt-2">부원 {(d.memberEmails || []).length}</span>
            <EmailChips
              emails={d.memberEmails || []}
              faculty={faculty}
              nameOf={nameOf}
              warnEmails={leaving}
              onChange={(list) => setMembers(d.id, list)}
              addLabel="+ 부원"
            />
          </div>
        </div>
      ))}
    </div>
  );
}
