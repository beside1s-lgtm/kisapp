'use client';

import { useState } from 'react';
import { Plus, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SearchableUserSelect } from '@/components/settings-modal';
import type { UserProfile } from '@/lib/types';
import type { LevelGroup } from '@/lib/services/levelGroupService';

interface Props {
  groups: LevelGroup[]; // 선택한 학년·과목의 그룹 (정렬됨)
  users: UserProfile[];
  canEdit: boolean;
  onAdd: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onAddTeacher: (id: string, email: string) => void;
  onRemoveTeacher: (id: string, email: string) => void;
  onDelete: (id: string) => void;
}

/** 학년·과목별 수준별 그룹 카드 (그룹 이름·담당 교사·인원) */
export function LevelGroupManager({ groups, users, canEdit, onAdd, onRename, onAddTeacher, onRemoveTeacher, onDelete }: Props) {
  const [newName, setNewName] = useState('');
  const nameOf = (email: string) => users.find((u) => (u.email || '').toLowerCase() === email)?.name || email;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-black text-slate-900">그룹과 담당 교사</h2>
        {canEdit && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              onAdd(newName.trim());
              setNewName('');
            }}
          >
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="그룹 이름 (예: A반·상)"
              aria-label="새 그룹 이름"
              className="h-11 sm:h-9 flex-1 min-w-0 sm:w-48 text-sm"
            />
            <Button type="submit" className="h-11 sm:h-9 shrink-0 gap-1 font-bold" disabled={!newName.trim()}>
              <Plus className="h-4 w-4" /> 그룹 추가
            </Button>
          </form>
        )}
      </div>

      {groups.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-slate-300 py-6 text-center text-xs text-slate-500">
          아직 그룹이 없습니다.{canEdit ? ' 위에서 그룹을 추가하세요.' : ''}
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <li key={g.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
              <div className="flex items-center gap-2">
                {canEdit ? (
                  <Input
                    defaultValue={g.name}
                    aria-label="그룹 이름"
                    onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== g.name && onRename(g.id, e.target.value.trim())}
                    className="h-9 flex-1 min-w-0 bg-white text-sm font-bold"
                  />
                ) : (
                  <span className="flex-1 text-sm font-bold text-slate-900">{g.name}</span>
                )}
                <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-xs font-semibold text-slate-600">
                  <Users className="h-3.5 w-3.5" /> {g.studentIds.length}명
                </span>
                {canEdit && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 shrink-0 text-slate-400 hover:text-[#B01E23]"
                    aria-label={`${g.name} 그룹 삭제`}
                    onClick={() => onDelete(g.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <span className="text-[11px] font-semibold text-slate-500">담당</span>
                {g.teacherEmails.length === 0 && <span className="text-[11px] text-[#B01E23]">미지정</span>}
                {g.teacherEmails.map((e) => (
                  <span key={e} className="inline-flex items-center gap-0.5 rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-semibold text-sky-800 whitespace-nowrap">
                    {nameOf(e)}
                    {canEdit && (
                      <button type="button" aria-label={`${nameOf(e)} 빼기`} className="ml-0.5 font-bold text-sky-600 hover:text-sky-900" onClick={() => onRemoveTeacher(g.id, e)}>
                        ×
                      </button>
                    )}
                  </span>
                ))}
                {canEdit && (
                  <div className="w-28">
                    <SearchableUserSelect
                      users={users}
                      placeholder="+ 교사 지정"
                      clearOnSelect
                      triggerClassName="h-7 w-28 text-[11px] bg-white"
                      onSelect={(email) => email && onAddTeacher(g.id, email)}
                    />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
