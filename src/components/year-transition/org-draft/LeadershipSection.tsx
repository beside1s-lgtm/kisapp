'use client';

import { Input } from '@/components/ui/input';
import { SearchableUserSelect } from '@/components/settings-modal';
import type { OrgStructure } from '@/lib/types';
import type { FacultyOption } from './EmailChips';

type Org = Partial<OrgStructure>;

const LEADERS = [
  { key: 'principal', nameKey: 'principalName', label: '교장' },
  { key: 'vicePrincipal', nameKey: 'vicePrincipalName', label: '교감' },
  { key: 'administrativeHead', nameKey: 'administrativeHeadName', label: '행정실장' },
  { key: 'academicHead', nameKey: 'academicHeadName', label: '교무부장' },
] as const;

type Props = {
  org: Org;
  faculty: FacultyOption[];
  update: (fn: (prev: Org) => Org) => void;
};

/** 차년도 학교 리더십 (계정이 없으면 성명만 입력 — 수기 결재자) */
export function LeadershipSection({ org, faculty, update }: Props) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {LEADERS.map((l) => (
        <div key={l.key} className="rounded-lg border bg-white p-2.5 space-y-1.5">
          <div className="text-sm font-extrabold text-slate-900">{l.label}</div>
          <SearchableUserSelect
            users={faculty}
            value={(org as any)[l.key] || ''}
            onSelect={(em) => update((prev) => ({ ...prev, [l.key]: em }))}
            allowUnassign
            unassignLabel="계정 없음"
            placeholder="교직원 계정 선택"
            triggerClassName="h-9 w-full text-xs bg-white"
          />
          <label className="flex items-center gap-1.5 text-xs text-slate-700">
            <span className="whitespace-nowrap shrink-0">성명(수기 결재용)</span>
            <Input
              value={(org as any)[l.nameKey] || ''}
              onChange={(e) => update((prev) => ({ ...prev, [l.nameKey]: e.target.value }))}
              placeholder="계정이 없을 때 입력"
              className="h-9 text-xs flex-1 min-w-0"
            />
          </label>
        </div>
      ))}
    </div>
  );
}
