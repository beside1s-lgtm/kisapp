'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BUILTIN_DUTY_FIELDS } from '@/lib/year-transition/types';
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

/** 차년도 업무 담당 (기본 업무 + 업무 직책). 권한 설정은 올해 값을 그대로 이어받는다. */
export function DutiesSection({ org, faculty, nameOf, leaving, update }: Props) {
  const [newRole, setNewRole] = useState('');
  const [newDept, setNewDept] = useState('');
  const customs = org.customDutyRoles || [];
  const deptNames = (org.departments || []).map((d) => d.name).filter(Boolean);

  const addRole = () => {
    const name = newRole.trim();
    if (!name || customs.some((c) => c.roleName.trim() === name)) return;
    update((prev) => ({
      ...prev,
      customDutyRoles: [
        ...(prev.customDutyRoles || []),
        { id: `duty_${Date.now().toString(36)}`, roleName: name, ...(newDept ? { deptName: newDept } : {}), teacherEmails: [] },
      ],
    }));
    setNewRole('');
  };

  const row = (key: string, label: string, sub: string | undefined, emails: string[], onChange: (l: string[]) => void, extra?: React.ReactNode, single?: boolean) => (
    <div key={key} className="flex flex-col sm:flex-row sm:items-start gap-1.5 px-2.5 py-2 border-b last:border-0">
      <div className="sm:w-44 shrink-0 pt-1.5">
        <span className="text-sm font-bold text-slate-900 break-keep">{label}</span>
        {sub && <span className="ml-1 text-[11px] text-slate-600 whitespace-nowrap">{sub}</span>}
      </div>
      <div className="flex-1 min-w-0">
        <EmailChips emails={emails} faculty={faculty} nameOf={nameOf} warnEmails={leaving} onChange={onChange} single={single} />
      </div>
      {extra}
    </div>
  );

  return (
    <div className="space-y-3">
      <section className="rounded-lg border bg-white overflow-hidden">
        <h4 className="px-2.5 py-1.5 text-xs font-extrabold bg-slate-100 text-slate-800">기본 업무</h4>
        {BUILTIN_DUTY_FIELDS.map((b) =>
          row(b.key, b.label, undefined, ((org as any)[b.key] as string[]) || [], (list) => update((prev) => ({ ...prev, [b.key]: list }))),
        )}
        {row('volunteerManager', '봉사활동', '1명', org.volunteerManager ? [org.volunteerManager] : [], (list) => update((prev) => ({ ...prev, volunteerManager: list[0] || '' })), undefined, true)}
      </section>

      <section className="rounded-lg border bg-white overflow-hidden">
        <h4 className="px-2.5 py-1.5 text-xs font-extrabold bg-slate-100 text-slate-800">업무 직책 ({customs.length})</h4>
        {customs.length === 0 && <p className="px-2.5 py-3 text-xs text-slate-500">등록된 업무 직책이 없습니다.</p>}
        {customs.map((c) =>
          row(
            c.id || c.roleName,
            c.roleName,
            c.deptName,
            c.teacherEmails || [],
            (list) =>
              update((prev) => ({
                ...prev,
                customDutyRoles: (prev.customDutyRoles || []).map((x) => (x.id === c.id ? { ...x, teacherEmails: list } : x)),
              })),
            <Button
              variant="ghost"
              size="sm"
              className="h-9 w-9 p-0 shrink-0 self-end sm:self-start text-slate-500 hover:text-destructive"
              onClick={() => {
                if (!confirm(`차년도 초안에서 '${c.roleName}' 업무 직책을 삭제할까요?`)) return;
                update((prev) => ({ ...prev, customDutyRoles: (prev.customDutyRoles || []).filter((x) => x.id !== c.id) }));
              }}
              aria-label={`${c.roleName} 삭제`}
            >
              <Trash2 className="w-4 h-4" />
            </Button>,
          ),
        )}
        <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 bg-slate-50">
          <Input
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addRole()}
            placeholder="새 업무 직책명"
            className="h-9 text-xs flex-1 min-w-[140px] max-w-xs bg-white"
          />
          <select
            value={newDept}
            onChange={(e) => setNewDept(e.target.value)}
            className="h-9 rounded-md border border-slate-300 bg-white px-1.5 text-xs shrink-0"
            aria-label="소속 부서"
          >
            <option value="">소속 부서 없음</option>
            {deptNames.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <Button size="sm" variant="outline" className="h-9 gap-1 text-xs font-bold shrink-0" onClick={addRole} disabled={!newRole.trim()}>
            <Plus className="w-3.5 h-3.5" /> 추가
          </Button>
        </div>
      </section>
    </div>
  );
}
