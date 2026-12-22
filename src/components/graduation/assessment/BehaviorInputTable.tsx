'use client';

import React, { useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { behaviorTargetCounts, fmtScore, maxScores } from '@/lib/graduation/assessment/scoring';
import type { BehaviorGrade } from '@/lib/graduation/assessment/types';
import type { InputTableProps } from './rowTypes';
import { ChoiceCell, NumberCell, ScoreBadge } from './ScoreCells';

const GRADES: BehaviorGrade[] = ['상', '중', '하'];

/** 행동발달 입력 — 상·중·하(학급 비율 확인) + 감점. 산정 마감 이후에도 감점은 고칠 수 있다(규정 제6조 2항) */
export function BehaviorInputTable({ rows, rules, editable, pastDeadline, onSave }: InputTableProps) {
  const bh = rules.behavior;
  const th = 'text-center text-xs font-bold text-slate-700 whitespace-nowrap px-1.5';

  const { targets, actual } = useMemo(() => {
    const t = behaviorTargetCounts(rows.length, bh.ratio);
    const a: Record<BehaviorGrade, number> = { 상: 0, 중: 0, 하: 0 };
    rows.forEach((r) => {
      if (r.input.behaviorGrade) a[r.input.behaviorGrade] += 1;
    });
    return { targets: t, actual: a };
  }, [rows, bh.ratio]);

  const assigned = actual['상'] + actual['중'] + actual['하'];
  const mismatch = assigned === rows.length && GRADES.some((g) => actual[g] !== targets[g]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-bold text-slate-700">학급 비율 ({rows.length}명 기준)</span>
        {GRADES.map((g) => (
          <span
            key={g}
            className={`rounded-md border px-2 py-1 font-semibold whitespace-nowrap ${
              actual[g] > targets[g] ? 'border-destructive text-destructive bg-red-50' : 'border-slate-200 text-slate-700 bg-white'
            }`}
          >
            {g} {actual[g]}/{targets[g]}명 ({bh.ratio[g]}%)
          </span>
        ))}
        {assigned < rows.length && <span className="text-slate-500">미입력 {rows.length - assigned}명</span>}
      </div>
      {mismatch && (
        <p className="flex items-start gap-1.5 text-xs font-semibold text-destructive break-keep" role="alert">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          상·중·하 인원이 규정 비율({bh.ratio['상']}·{bh.ratio['중']}·{bh.ratio['하']}%)과 다릅니다. 인원을 맞추거나 위원회에서 협의해 주세요.
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <Table className="min-w-[900px] [&_td]:py-1">
          <TableHeader className="bg-slate-100">
            <TableRow>
              <TableHead className={th}>번호</TableHead>
              <TableHead className={`${th} text-left`}>이름</TableHead>
              <TableHead className={th}>
                행동평가
                <span className="block text-[10px] font-medium text-slate-500">
                  상{bh.points['상']}·중{bh.points['중']}·하{bh.points['하']}
                </span>
              </TableHead>
              {bh.deductions.map((d) => (
                <TableHead key={d.key} className={`${th} max-w-[150px] whitespace-normal break-keep`}>
                  {d.label}
                  <span className="block text-[10px] font-medium text-slate-500">
                    -{d.points}점{d.repeatable ? ' × 횟수' : ''}
                  </span>
                </TableHead>
              ))}
              <TableHead className={th}>감점</TableHead>
              <TableHead className={th}>행발 ({fmtScore(maxScores(rules).categories.behavior)})</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} className="hover:bg-slate-50">
                <TableCell className="text-center text-xs text-slate-600 px-1.5">{r.studentNum}</TableCell>
                <TableCell className="text-sm font-semibold whitespace-nowrap px-1.5">{r.student.name}</TableCell>
                <TableCell className="text-center px-1">
                  <ChoiceCell
                    ariaLabel={`${r.student.name} 행동평가`}
                    value={r.input.behaviorGrade}
                    disabled={!editable || pastDeadline}
                    options={GRADES.map((g) => ({ value: g, label: g }))}
                    onSave={(v) => onSave(r.id, { behaviorGrade: (v as BehaviorGrade) || null })}
                  />
                </TableCell>
                {bh.deductions.map((d) => (
                  <TableCell key={d.key} className="text-center px-1">
                    {d.repeatable ? (
                      <NumberCell
                        ariaLabel={`${r.student.name} ${d.label} 횟수`}
                        value={r.input.deductions?.[d.key]}
                        max={20}
                        disabled={!editable}
                        className="w-12"
                        onSave={(v) => onSave(r.id, { deductions: { [d.key]: v } })}
                      />
                    ) : (
                      <label className="inline-flex h-11 w-11 items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          aria-label={`${r.student.name} ${d.label}`}
                          className="h-5 w-5 accent-[#b01e23]"
                          checked={(r.input.deductions?.[d.key] || 0) > 0}
                          disabled={!editable}
                          onChange={(e) => onSave(r.id, { deductions: { [d.key]: e.target.checked ? 1 : null } })}
                        />
                      </label>
                    )}
                  </TableCell>
                ))}
                <TableCell className="text-center text-xs font-bold tabular-nums text-destructive px-1">
                  {r.result.deductionTotal ? `-${r.result.deductionTotal}` : ''}
                </TableCell>
                <TableCell className="text-center px-1">
                  <ScoreBadge value={r.result.categories.behavior} muted={!r.input.behaviorGrade} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
