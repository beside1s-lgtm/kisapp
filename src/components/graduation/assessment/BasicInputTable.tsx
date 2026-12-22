'use client';

import React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { OFFICER_ROLES, gradeRangeLabel } from '@/lib/graduation/assessment/defaultRules';
import { fmtScore, maxScores } from '@/lib/graduation/assessment/scoring';
import type { InputTableProps } from './rowTypes';
import { NumberCell, ScoreBadge, SuggestHint } from './ScoreCells';

/** 평가 외 기초 자료 입력 — 재학 연수 · 공로(임원) · 수상 · 봉사 · 팝스 */
export function BasicInputTable({ rows, rules, editable, pastDeadline, onSave, suggestions }: InputTableProps) {
  const disabled = !editable || pastDeadline;
  const max = maxScores(rules);
  const th = 'text-center text-xs font-bold text-slate-700 whitespace-nowrap px-1.5';

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <Table className="min-w-[1180px] [&_td]:py-1">
        <TableHeader className="bg-slate-100">
          <TableRow>
            <TableHead className={th} rowSpan={2}>번호</TableHead>
            <TableHead className={`${th} text-left`} rowSpan={2}>이름</TableHead>
            <TableHead className={th} colSpan={2}>재학 연수 ({fmtScore(max.categories.enrollment)})</TableHead>
            <TableHead className={th} colSpan={OFFICER_ROLES.length + 1}>공로 — 임원 횟수 ({fmtScore(max.categories.officer)})</TableHead>
            <TableHead className={th} colSpan={2}>수상 ({fmtScore(max.categories.award)})</TableHead>
            <TableHead className={th} colSpan={3}>봉사 ({fmtScore(max.categories.volunteer)})</TableHead>
            <TableHead className={th} colSpan={2}>팝스 ({fmtScore(max.paps)})</TableHead>
          </TableRow>
          <TableRow>
            <TableHead className={th}>년</TableHead>
            <TableHead className={th}>점수</TableHead>
            {OFFICER_ROLES.map((o) => (
              <TableHead key={o.key} className={th}>
                {o.label}
                <span className="block text-[10px] font-medium text-slate-500">{rules.officer.points[o.key]}점</span>
              </TableHead>
            ))}
            <TableHead className={th}>점수</TableHead>
            <TableHead className={th}>
              상장 수
              <span className="block text-[10px] font-medium text-slate-500">나이스 {gradeRangeLabel(rules.award.fromGrade ?? 3)}</span>
            </TableHead>
            <TableHead className={th}>점수</TableHead>
            <TableHead className={th}>
              봉사 시간
              <span className="block text-[10px] font-medium text-slate-500">{gradeRangeLabel(rules.volunteer.minGrade ?? 3)} · 비우면 자동</span>
            </TableHead>
            <TableHead className={th}>
              추가 시간
              <span className="block text-[10px] font-medium text-slate-500">전입 전 학교 등</span>
            </TableHead>
            <TableHead className={th}>점수</TableHead>
            <TableHead className={th}>
              2등급↑ 종목
              <span className="block text-[10px] font-medium text-slate-500">4종목 중</span>
            </TableHead>
            <TableHead className={th}>점수</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const missing = new Set(r.result.missing);
            const sug = suggestions?.[r.id];
            return (
              <TableRow key={r.id} className="hover:bg-slate-50">
                <TableCell className="text-center text-xs text-slate-600 px-1.5">{r.studentNum}</TableCell>
                <TableCell className="text-sm font-semibold whitespace-nowrap px-1.5">{r.student.name}</TableCell>
                <TableCell className="text-center px-1">
                  <NumberCell
                    ariaLabel={`${r.student.name} 재학 연수`}
                    value={r.input.enrollmentYears}
                    min={1}
                    max={6}
                    disabled={disabled}
                    onSave={(v) => onSave(r.id, { enrollmentYears: v })}
                  />
                </TableCell>
                <TableCell className="text-center px-1">
                  <ScoreBadge value={r.result.categories.enrollment} muted={missing.has('재학 연수')} />
                </TableCell>
                {OFFICER_ROLES.map((o) => (
                  <TableCell key={o.key} className="text-center px-1">
                    <NumberCell
                      ariaLabel={`${r.student.name} ${o.label} 횟수`}
                      value={r.input.officerCounts?.[o.key]}
                      max={8}
                      disabled={disabled}
                      className="w-12"
                      onSave={(v) => onSave(r.id, { officerCounts: { [o.key]: v } })}
                    />
                    {!!sug?.officer?.counts[o.key] && (
                      <SuggestHint label="자치" value={sug.officer.counts[o.key]} current={r.input.officerCounts?.[o.key] ?? null} />
                    )}
                  </TableCell>
                ))}
                <TableCell className="text-center px-1">
                  <ScoreBadge value={r.result.categories.officer} />
                </TableCell>
                <TableCell className="text-center px-1">
                  <NumberCell
                    ariaLabel={`${r.student.name} 수상 개수`}
                    value={r.input.awardCount}
                    max={99}
                    disabled={disabled}
                    onSave={(v) => onSave(r.id, { awardCount: v })}
                  />
                </TableCell>
                <TableCell className="text-center px-1">
                  <ScoreBadge value={r.result.categories.award} />
                </TableCell>
                <TableCell className="text-center px-1">
                  <NumberCell
                    ariaLabel={`${r.student.name} 봉사 시간`}
                    value={r.input.volunteerHours}
                    step={0.5}
                    max={999}
                    disabled={disabled}
                    className="w-16"
                    onSave={(v) => onSave(r.id, { volunteerHours: v })}
                  />
                  {sug?.volunteer && (
                    <SuggestHint
                      label={`시스템 ${sug.volunteer.matched.length}건`}
                      value={sug.volunteer.matched.length ? `${sug.volunteer.hours}h` : null}
                      current={`${r.input.volunteerHours ?? sug.volunteer.hours}h`}
                    />
                  )}
                </TableCell>
                <TableCell className="text-center px-1">
                  <NumberCell
                    ariaLabel={`${r.student.name} 추가 봉사 시간`}
                    value={r.input.volunteerExtraHours}
                    step={0.5}
                    max={999}
                    disabled={disabled}
                    className="w-16"
                    onSave={(v) => onSave(r.id, { volunteerExtraHours: v })}
                  />
                </TableCell>
                <TableCell className="text-center px-1">
                  <ScoreBadge value={r.result.categories.volunteer} muted={missing.has('봉사 시간')} />
                </TableCell>
                <TableCell className="text-center px-1">
                  <NumberCell
                    ariaLabel={`${r.student.name} 팝스 2등급 이상 종목 수`}
                    value={r.input.papsHighCount}
                    max={4}
                    disabled={disabled}
                    onSave={(v) => onSave(r.id, { papsHighCount: v })}
                  />
                  {sug?.paps && (
                    <SuggestHint
                      label={`시스템(${sug.paps.measured}/4 측정)`}
                      value={sug.paps.highCount}
                      current={r.input.papsHighCount}
                    />
                  )}
                  {sug?.papsNoGender && <span className="mt-0.5 block whitespace-nowrap text-[10px] font-semibold text-amber-700">성별 미등록 — 판정 불가</span>}
                </TableCell>
                <TableCell className="text-center px-1">
                  <ScoreBadge value={r.result.papsPoints} muted={missing.has('팝스')} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
