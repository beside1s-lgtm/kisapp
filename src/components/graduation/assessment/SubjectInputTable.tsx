'use client';

import React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { SubjectKey } from '@/lib/graduation/assessment/types';
import type { AssessmentRow, InputTableProps } from './rowTypes';
import { ChoiceCell, NumberCell, ScoreBadge, SuggestHint } from './ScoreCells';

/** 교과 수행평가 입력 — 과목 하나씩 1·2학기 항목 점수를 넣는다 (베트남어는 레벨도) */
export function SubjectInputTable({
  rows,
  rules,
  editable,
  pastDeadline,
  onSave,
  subjectKey,
  suggestions,
}: InputTableProps & { subjectKey: SubjectKey }) {
  const ev = rules.evaluation;
  const subject = ev.subjects.find((s) => s.key === subjectKey);
  if (!subject) return null;
  const disabled = !editable || pastDeadline;
  const isViet = subjectKey === 'vietnamese';
  const [n1, n2] = subject.itemCounts;
  const th = 'text-center text-xs font-bold text-slate-700 whitespace-nowrap px-1.5';

  const saveItem = (r: AssessmentRow, sem: 's1' | 's2', index: number, v: number | null) => {
    const count = sem === 's1' ? n1 : n2;
    const current = r.input.subjects?.[subjectKey]?.[sem] || [];
    const next = Array.from({ length: count }, (_, i) => (i === index ? v : current[i] ?? null));
    return onSave(r.id, { subjects: { [subjectKey]: { [sem]: next } } });
  };

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-600 break-keep">
        항목 점수는 0~{ev.scaleMax}점으로 입력합니다.{' '}
        {ev.averaging === 'perSemester' ? '학기별 평균을 낸 뒤 두 학기를 평균' : '입력한 모든 항목을 평균'}하여 ÷{ev.scaleMax}×
        {subject.weight}점으로 환산합니다.
        {isViet && ` 베트남어는 레벨 점수(최대 ${Math.max(...ev.vietLevels.map((l) => l.points))}점)를 더합니다.`}
      </p>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <Table className="min-w-[900px] [&_td]:py-1">
          <TableHeader className="bg-slate-100">
            <TableRow>
              <TableHead className={th} rowSpan={2}>번호</TableHead>
              <TableHead className={`${th} text-left`} rowSpan={2}>이름</TableHead>
              {isViet && <TableHead className={th} colSpan={2}>레벨</TableHead>}
              <TableHead className={th} colSpan={n1}>6학년 1학기</TableHead>
              <TableHead className={th} colSpan={n2}>6학년 2학기</TableHead>
              <TableHead className={th} rowSpan={2}>평균</TableHead>
              <TableHead className={th} rowSpan={2}>환산 ({subject.weight})</TableHead>
            </TableRow>
            <TableRow>
              {isViet && (
                <>
                  <TableHead className={th}>레벨</TableHead>
                  <TableHead className={th}>점수</TableHead>
                </>
              )}
              {Array.from({ length: n1 }, (_, i) => (
                <TableHead key={`h1-${i}`} className={th}>{i + 1}</TableHead>
              ))}
              {Array.from({ length: n2 }, (_, i) => (
                <TableHead key={`h2-${i}`} className={th}>{i + 1}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const res = r.result.subjects.find((s) => s.key === subjectKey);
              const sc = r.input.subjects?.[subjectKey];
              return (
                <TableRow key={r.id} className="hover:bg-slate-50">
                  <TableCell className="text-center text-xs text-slate-600 px-1.5">{r.studentNum}</TableCell>
                  <TableCell className="text-sm font-semibold whitespace-nowrap px-1.5">{r.student.name}</TableCell>
                  {isViet && (
                    <>
                      <TableCell className="text-center px-1">
                        <ChoiceCell
                          ariaLabel={`${r.student.name} 베트남어 레벨`}
                          value={r.input.vietLevel}
                          disabled={disabled}
                          options={ev.vietLevels.map((l) => ({ value: l.label, label: l.label }))}
                          onSave={(v) => onSave(r.id, { vietLevel: v })}
                        />
                        {suggestions?.[r.id]?.vietLevel && (
                          <SuggestHint label="수준별 그룹" value={suggestions[r.id].vietLevel} current={r.input.vietLevel} />
                        )}
                      </TableCell>
                      <TableCell className="text-center px-1">
                        <ScoreBadge value={r.result.vietLevelPoints} muted={!r.input.vietLevel} />
                      </TableCell>
                    </>
                  )}
                  {Array.from({ length: n1 }, (_, i) => (
                    <TableCell key={`s1-${i}`} className="text-center px-1">
                      <NumberCell
                        ariaLabel={`${r.student.name} ${subject.label} 1학기 ${i + 1}`}
                        value={sc?.s1?.[i]}
                        max={ev.scaleMax}
                        step={ev.scaleMax > 10 ? 1 : 0.5}
                        disabled={disabled}
                        className="w-12"
                        onSave={(v) => saveItem(r, 's1', i, v)}
                      />
                    </TableCell>
                  ))}
                  {Array.from({ length: n2 }, (_, i) => (
                    <TableCell key={`s2-${i}`} className="text-center px-1">
                      <NumberCell
                        ariaLabel={`${r.student.name} ${subject.label} 2학기 ${i + 1}`}
                        value={sc?.s2?.[i]}
                        max={ev.scaleMax}
                        step={ev.scaleMax > 10 ? 1 : 0.5}
                        disabled={disabled}
                        className="w-12"
                        onSave={(v) => saveItem(r, 's2', i, v)}
                      />
                    </TableCell>
                  ))}
                  <TableCell className="text-center text-xs tabular-nums text-slate-700 px-1">
                    {res?.average == null ? '-' : Math.round(res.average * 100) / 100}
                  </TableCell>
                  <TableCell className="text-center px-1">
                    <ScoreBadge value={res?.score || 0} muted={res?.average == null} />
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
