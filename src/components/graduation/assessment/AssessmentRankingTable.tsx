'use client';

import React, { useMemo, useState } from 'react';
import { FileDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { CATEGORY_LABELS, TIEBREAK_ORDER } from '@/lib/graduation/assessment/defaultRules';
import { exportAssessmentExcel } from '@/lib/graduation/assessment/exportExcel';
import { fmtScore } from '@/lib/graduation/assessment/scoring';
import type { AssessmentRules } from '@/lib/graduation/assessment/types';
import type { AssessmentRow } from './rowTypes';
import { ScoreBadge } from './ScoreCells';

const MAX: Record<string, number> = { officer: 20, volunteer: 15, award: 15, enrollment: 5, evaluation: 35, behavior: 10 };

/** [순위] — 학년 전체(KIS대상·대외상 선정 기초 자료) 또는 반별 순위, 엑셀 내려받기 */
export function AssessmentRankingTable({
  rows,
  classNums,
  rules,
  academicYear,
}: {
  rows: AssessmentRow[];
  classNums: string[];
  rules: AssessmentRules;
  academicYear: number;
}) {
  const [filter, setFilter] = useState<string>('all');
  const visible = useMemo(() => {
    const list = filter === 'all' ? rows : rows.filter((r) => r.classNum === filter);
    // 전출 예정 학생(순위 0)은 맨 아래
    const key = (r: AssessmentRow) => (r.transferring ? Number.MAX_SAFE_INTEGER : filter === 'all' ? r.gradeRank : r.classRank);
    return [...list].sort((a, b) => key(a) - key(b));
  }, [rows, filter]);
  const incomplete = visible.filter((r) => !r.transferring && r.result.missing.length > 0).length;
  const transferring = visible.filter((r) => r.transferring).length;
  const th = 'text-center text-xs font-bold text-slate-700 whitespace-nowrap px-1.5';

  const download = () => {
    const label = filter === 'all' ? '6학년전체' : `6-${filter}`;
    exportAssessmentExcel(
      visible.map((r) => ({ ...r, name: r.student.name })),
      rules,
      `${academicYear}학년도_졸업사정_순위명부_${label}.xlsx`
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto overscroll-x-contain no-scrollbar">
          {['all', ...classNums].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setFilter(c)}
              className={cn(
                'h-11 shrink-0 rounded-lg border px-3 text-sm font-bold whitespace-nowrap',
                c === filter ? 'border-primary bg-primary text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              {c === 'all' ? '학년 전체' : `6-${c}`}
            </button>
          ))}
        </div>
        <Button variant="outline" className="h-11 shrink-0" onClick={download} disabled={visible.length === 0}>
          <FileDown className="w-4 h-4 mr-1.5" /> 순위명부 엑셀
        </Button>
      </div>

      <p className="text-xs text-slate-600 break-keep">
        동점이면 {TIEBREAK_ORDER.map((k) => CATEGORY_LABELS[k]).join(' → ')} 점수가 높은 학생이 앞섭니다. 모두 같을 때만 같은 등수입니다.
        {incomplete > 0 && <span className="ml-1 font-bold text-destructive">미입력 항목이 있는 학생 {incomplete}명 — 순위가 바뀔 수 있습니다.</span>}
        {transferring > 0 && (
          <span className="ml-1 font-semibold text-slate-700">
            전출 신청 학생 {transferring}명은 졸업일 전 전학으로 순위에서 빠지고 차순위 학생이 승계합니다(규정 제5조).
          </span>
        )}
      </p>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <Table className="min-w-[1050px] [&_td]:py-1">
          <TableHeader className="bg-slate-100">
            <TableRow>
              <TableHead className={th}>{filter === 'all' ? '학년 순위' : '반 순위'}</TableHead>
              <TableHead className={th}>{filter === 'all' ? '반 순위' : '학년 순위'}</TableHead>
              <TableHead className={th}>반·번호</TableHead>
              <TableHead className={`${th} text-left`}>이름</TableHead>
              {TIEBREAK_ORDER.map((k) => (
                <TableHead key={k} className={th}>
                  {CATEGORY_LABELS[k]} ({MAX[k]})
                </TableHead>
              ))}
              <TableHead className={th}>합계 (100)</TableHead>
              <TableHead className={`${th} text-left`}>미입력</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((r) => {
              const primary = filter === 'all' ? r.gradeRank : r.classRank;
              const secondary = filter === 'all' ? r.classRank : r.gradeRank;
              return (
                <TableRow key={r.id} className={cn('hover:bg-slate-50', r.transferring && 'bg-slate-50 text-slate-500')}>
                  <TableCell className="text-center text-sm font-black tabular-nums px-1.5" colSpan={r.transferring ? 2 : 1}>
                    {r.transferring ? (
                      <span className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-600">
                        전출 예정 · 순위 제외
                      </span>
                    ) : (
                      primary
                    )}
                  </TableCell>
                  {!r.transferring && <TableCell className="text-center text-xs text-slate-600 tabular-nums px-1.5">{secondary}</TableCell>}
                  <TableCell className="text-center text-xs text-slate-600 whitespace-nowrap px-1.5">
                    6-{r.classNum} {r.studentNum}번
                  </TableCell>
                  <TableCell className="text-sm font-semibold whitespace-nowrap px-1.5">{r.student.name}</TableCell>
                  {TIEBREAK_ORDER.map((k) => (
                    <TableCell key={k} className="text-center px-1">
                      <ScoreBadge value={r.result.categories[k]} />
                    </TableCell>
                  ))}
                  <TableCell className="text-center text-sm font-black tabular-nums text-slate-900 px-1.5">
                    {fmtScore(r.result.total)}
                  </TableCell>
                  <TableCell className="px-1.5">
                    {r.result.missing.length === 0 ? (
                      <span className="text-xs text-slate-400">-</span>
                    ) : (
                      <span className="block max-w-[240px] truncate text-xs font-semibold text-[#b01e23]" title={r.result.missing.join(', ')}>
                        {r.result.missing.length > 2
                          ? `${r.result.missing.slice(0, 2).join(', ')} 외 ${r.result.missing.length - 2}개`
                          : r.result.missing.join(', ')}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
