'use client';

import { useMemo } from 'react';
import { KS_PLACEMENT_LEVELS } from '@/lib/korean-school/constants';
import { classBalances } from '@/lib/korean-school/placement';
import { sortClasses } from '@/lib/korean-school/rules';
import type { KoreanSchoolClass, KoreanSchoolStudent } from '@/lib/types/koreanSchool';

/** 학급별 구성 한눈에 보기: 인원 · 남/여 · 요주의 · 수준별 인원 (고르게 나뉘었는지 확인용) */
export function ClassBalanceSummary({ classes, students, courses, course }: {
  classes: KoreanSchoolClass[];
  students: KoreanSchoolStudent[];
  courses: string[];
  course: string; // 'all' 또는 강좌명
}) {
  const shown = useMemo(() => sortClasses(classes.filter((c) => course === 'all' || c.course === course), courses), [classes, course, courses]);
  const balances = useMemo(() => classBalances(students, classes), [students, classes]);
  if (!shown.length) return null;

  const th = 'px-2 py-1.5 text-[11px] font-bold text-slate-700 whitespace-nowrap text-center';
  const td = 'px-2 py-1.5 text-xs whitespace-nowrap text-center';
  return (
    <div className="overflow-x-auto border border-slate-200 rounded-xl">
      <table className="min-w-[520px] w-full" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr className="bg-slate-100">
            <th className={`${th} text-left`}>학급</th>
            <th className={th}>인원</th>
            <th className={th}>남</th>
            <th className={th}>여</th>
            <th className={`${th} text-rose-800`}>요주의</th>
            {KS_PLACEMENT_LEVELS.map((l) => <th key={l} className={th}>수준 {l}</th>)}
          </tr>
        </thead>
        <tbody>
          {shown.map((c) => {
            const b = balances.get(c.id);
            return (
              <tr key={c.id} className="border-t border-slate-200">
                <td className={`${td} text-left font-bold text-slate-900`}>{c.name}</td>
                <td className={`${td} font-bold`}>{b?.total ?? 0}</td>
                <td className={td}>{b?.male ?? 0}</td>
                <td className={td}>{b?.female ?? 0}</td>
                <td className={`${td} ${b?.caution ? 'font-bold text-rose-800' : 'text-slate-500'}`}>{b?.caution ?? 0}</td>
                {KS_PLACEMENT_LEVELS.map((l) => <td key={l} className={td}>{b?.levels[l] ?? 0}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
