'use client';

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

/** 차년도 학년별 교과 담당 (교과전담은 [학급·담임] 탭) */
export function SubjectsSection({ org, faculty, nameOf, leaving, update }: Props) {
  return (
    <div className="space-y-3">
      <p className="rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-2 text-xs text-slate-800 break-keep">
        <b className="text-primary">교과전담은 [학급·담임] 탭에서 지정합니다.</b> 담임과 함께 보고 정해야 하고, 특별실 차년도 담당이 교과전담에 맞춰 자동 배정됩니다.
      </p>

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
