'use client';

import React, { useMemo, useState } from 'react';
import { Loader2, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { StaffDevGroup, StaffDevKind, StaffDevStatus } from '@/lib/types/staffDevelopment';
import { GroupCard } from './GroupCard';
import { KIND_META, STATUS_META } from './constants';
import { GroupBulkImport } from './bulk-import/GroupBulkImport';

interface Props {
  kind: StaffDevKind;
  groups: StaffDevGroup[];
  loading: boolean;
  myEmail: string;
  joiningId: string | null;
  canCreate: boolean;
  onCreate: () => void;
  onOpen: (group: StaffDevGroup) => void;
  onJoin: (group: StaffDevGroup) => void;
  /** 엑셀 일괄 등록용 (없으면 양식·올리기 버튼을 숨김) */
  schoolYear?: number;
  me?: { email: string; name: string; dept?: string };
}

type StatusFilter = 'all' | 'mine' | StaffDevStatus;

export function GroupList({ kind, groups, loading, myEmail, joiningId, canCreate, onCreate, onOpen, onJoin, schoolYear, me }: Props) {
  const meta = KIND_META[kind];
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [keyword, setKeyword] = useState('');

  const filters: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: '전체' },
    { key: 'mine', label: '내 참여' },
    ...(Object.keys(STATUS_META) as StaffDevStatus[]).map((s) => ({ key: s as StatusFilter, label: STATUS_META[s].label })),
  ];

  const visible = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    return groups.filter((g) => {
      if (filter === 'mine' && !g.memberEmails.includes(myEmail)) return false;
      if (filter !== 'all' && filter !== 'mine' && g.status !== filter) return false;
      if (!k) return true;
      return [g.title, g.category, g.leaderName, g.description, g.instructor].some((v) => (v || '').toLowerCase().includes(k));
    });
  }, [groups, filter, keyword, myEmail]);

  return (
    <div className="space-y-3">
      <p className="break-keep text-sm text-slate-600">{meta.description}</p>

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input
            className="h-11 pl-9"
            placeholder="이름 · 분류 · 운영자 검색"
            aria-label={`${meta.label} 검색`}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        {canCreate && schoolYear && me && <GroupBulkImport kind={kind} schoolYear={schoolYear} groups={groups} me={me} />}
        {canCreate && (
          <Button className="h-11 shrink-0 px-3 sm:px-4" onClick={onCreate}>
            <Plus className="h-4 w-4 sm:mr-1.5" />
            <span className="hidden sm:inline">{meta.label} 만들기</span>
            <span className="sm:hidden">만들기</span>
          </Button>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar">
        {filters.map((f) => {
          const count =
            f.key === 'all'
              ? groups.length
              : f.key === 'mine'
                ? groups.filter((g) => g.memberEmails.includes(myEmail)).length
                : groups.filter((g) => g.status === f.key).length;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                'min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition-colors',
                filter === f.key ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background text-slate-700 hover:bg-accent'
              )}
            >
              {f.label} {count}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-slate-600">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> 불러오는 중…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed py-14 text-center">
          <p className="text-sm text-slate-600">
            {groups.length === 0 ? `아직 등록된 ${meta.label} 항목이 없습니다.` : '조건에 맞는 항목이 없습니다.'}
          </p>
          {groups.length === 0 && canCreate && (
            <Button variant="outline" className="mt-3 h-11" onClick={onCreate}>
              <Plus className="mr-1.5 h-4 w-4" /> 첫 {meta.label} 만들기
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((g) => (
            <GroupCard
              key={g.id}
              group={g}
              myEmail={myEmail}
              busy={joiningId === g.id}
              onOpen={() => onOpen(g)}
              onJoin={() => onJoin(g)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
