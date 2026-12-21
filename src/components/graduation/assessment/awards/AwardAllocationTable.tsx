'use client';

import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { fmtScore } from '@/lib/graduation/assessment/scoring';
import type { AwardAllocation } from '@/lib/graduation/assessment/awards';
import type { AssessmentRow } from '../rowTypes';

/** 배정 결과 — 상별 수상자와 위원회가 심의할 점 */
export function AwardAllocationTable({ allocation, rowById }: { allocation: AwardAllocation; rowById: Map<string, AssessmentRow> }) {
  const who = (id: string) => {
    const r = rowById.get(id);
    return r ? `6-${r.classNum} ${r.studentNum}번 ${r.student.name}` : '명단에 없는 학생';
  };
  // 점수가 비어 있으면 전원이 같은 등위라 이름을 다 늘어놓지 않는다
  const names = (ids: string[], max = 6) => ids.slice(0, max).map(who).join(', ') + (ids.length > max ? ` 외 ${ids.length - max}명` : '');
  const shortage = allocation.perAward.filter((p) => p.shortage > 0);
  const issues: string[] = [
    ...allocation.tieGroups.map(
      (t) => `학년 ${t.gradeRank}위 동점 ${t.studentIds.length}명(총점·동점자 기준까지 같음): ${names(t.studentIds)} — 서로 다른 결과로 나뉘었으니 위원회에서 정해 주세요.`
    ),
    ...allocation.designationErrors.map((e) => {
      const a = allocation.perAward.find((p) => p.award.id === e.awardId)?.award.name || '';
      return `${a} 지정 무시: ${who(e.studentId)} (${e.reason})`;
    }),
    ...shortage.map((p) => `${p.award.name}: 대상 학생이 모자라 ${p.shortage}명을 채우지 못했습니다.`),
    ...(allocation.incompleteWinners.length
      ? [`미입력 항목이 있는 수상자 ${names(allocation.incompleteWinners)} — 입력이 끝나면 순위가 바뀔 수 있습니다.`]
      : []),
  ];

  return (
    <div className="space-y-2">
      {issues.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          {issues.map((t, i) => (
            <li key={i} className="flex items-start gap-1.5 break-keep">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {t}
            </li>
          ))}
        </ul>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-100 text-xs font-bold text-slate-700">
            <tr>
              <th className="px-2 py-2 text-left whitespace-nowrap">상</th>
              <th className="px-2 py-2 text-center whitespace-nowrap">학년 순위</th>
              <th className="px-2 py-2 text-left whitespace-nowrap">학생</th>
              <th className="px-2 py-2 text-center whitespace-nowrap">총점</th>
              <th className="px-2 py-2 text-left whitespace-nowrap">선정</th>
            </tr>
          </thead>
          <tbody>
            {allocation.assignments.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                  배정할 학생이 없습니다. 점수가 입력되면 순위대로 자동 배정됩니다.
                </td>
              </tr>
            )}
            {allocation.assignments.map((a) => {
              const r = rowById.get(a.studentId);
              return (
                <tr key={`${a.awardId}-${a.studentId}`} className="border-t border-slate-100">
                  <td className="px-2 py-1.5 font-bold whitespace-nowrap">{a.awardName}</td>
                  <td className="px-2 py-1.5 text-center tabular-nums">{a.gradeRank || '-'}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap">{who(a.studentId)}</td>
                  <td className="px-2 py-1.5 text-center tabular-nums">{r ? fmtScore(r.result.total) : '-'}</td>
                  <td className="px-2 py-1.5 text-xs whitespace-nowrap">
                    {a.designated ? (
                      <span className="rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-bold text-amber-900">위원회 지정</span>
                    ) : (
                      <span className="text-slate-600">순위</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
