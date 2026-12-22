'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { deductionScopeOf } from '@/lib/graduation/assessment/defaultRules';
import { behaviorTargetCounts, deductionCount, fmtScore, maxScores, typedDeductions } from '@/lib/graduation/assessment/scoring';
import type { BehaviorGrade } from '@/lib/graduation/assessment/types';
import type { InputTableProps } from './rowTypes';
import { ChoiceCell, NumberCell, ScoreBadge } from './ScoreCells';

const GRADES: BehaviorGrade[] = ['상', '중', '하'];

/** 행동발달 입력 — 상·중·하(학급 비율 확인) + 감점. 산정 마감 이후에도 감점은 고칠 수 있다(규정 제6조 2항) */
export function BehaviorInputTable({ rows, rules, editable, pastDeadline, onSave }: InputTableProps) {
  const bh = rules.behavior;
  const th = 'text-center text-xs font-bold text-slate-700 whitespace-nowrap px-1.5';

  // 감점은 받은 학년별로 적는다 — 반영 기간이 6학년만이면 학년 선택 없이 6학년 칸만 보인다
  const scope = deductionScopeOf(bh.deductionScope);
  const [picked, setPicked] = useState(6);
  const grade = scope.grades.includes(picked) ? picked : 6;
  const saveDeduction = (id: string, key: string, v: number | null) =>
    onSave(id, grade === 6 ? { deductions: { [key]: v } } : { earlierDeductions: { [String(grade)]: { [key]: v } } });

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

      <p className="text-xs text-slate-600 break-keep">
        감점 반영 기간: <strong className="text-slate-900">{scope.label}</strong>. 이 기간에 받은 것만 적어 주세요. 스쿨버스 학생카드에서 발급한 지도요청서는 「통학버스 서면경고」에 자동으로 더해지니, 시스템 밖에서 받은 서면경고만 적습니다.
      </p>
      {scope.grades.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="감점을 받은 학년">
          <span className="text-xs font-bold text-slate-700">감점을 받은 학년</span>
          {scope.grades.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={grade === g}
              onClick={() => setPicked(g)}
              className={`h-11 rounded-lg border px-3 text-sm font-bold whitespace-nowrap ${
                grade === g ? 'border-primary bg-primary text-primary-foreground' : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {g}학년
            </button>
          ))}
          <span className="text-xs text-slate-600 break-keep">아래 감점 칸은 {grade}학년 때 받은 것이고, 감점 합계는 {scope.label} 전체입니다.</span>
        </div>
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
                {bh.deductions.map((d) => {
                  const typed = typedDeductions(r.input, grade)[d.key];
                  const notices = d.key === 'busWarning' ? r.busNotices[String(grade)] || 0 : 0;
                  const others = scope.grades.filter((g) => g !== grade && deductionCount(r.input, d.key, g, r.busNotices) > 0);
                  return (
                  <TableCell key={`${d.key}-${grade}`} className="text-center px-1">
                    {d.repeatable ? (
                      <NumberCell
                        ariaLabel={`${r.student.name} ${grade}학년 ${d.label} 횟수`}
                        value={typed}
                        max={20}
                        disabled={!editable}
                        className="w-12"
                        onSave={(v) => saveDeduction(r.id, d.key, v)}
                      />
                    ) : (
                      <label className="inline-flex h-11 w-11 items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          aria-label={`${r.student.name} ${grade}학년 ${d.label}`}
                          className="h-5 w-5 accent-[#b01e23]"
                          checked={(typed || 0) > 0}
                          disabled={!editable}
                          onChange={(e) => saveDeduction(r.id, d.key, e.target.checked ? 1 : null)}
                        />
                      </label>
                    )}
                    {notices > 0 && <span className="mt-0.5 block text-[11px] font-bold text-destructive whitespace-nowrap">+ 지도요청서 {notices}</span>}
                    {others.length > 0 && (
                      <span className="mt-0.5 block text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                        {others.map((g) => `${g}학년 ${deductionCount(r.input, d.key, g, r.busNotices)}`).join(' · ')}
                      </span>
                    )}
                  </TableCell>
                  );
                })}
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
