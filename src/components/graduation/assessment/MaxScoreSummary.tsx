'use client';

import React from 'react';
import { AlertTriangle, Sigma } from 'lucide-react';
import { CATEGORY_LABELS, TIEBREAK_ORDER } from '@/lib/graduation/assessment/defaultRules';
import { fmtScore, maxScores } from '@/lib/graduation/assessment/scoring';
import type { AssessmentRules } from '@/lib/graduation/assessment/types';
import { cn } from '@/lib/utils';

const STANDARD_TOTAL = 100;

/** 배점표 총점(만점) 요약 — 영역별 최대 점수와 합계. 규정 총점 100점이 아니면 알린다 */
export function MaxScoreSummary({ rules, dirty }: { rules: AssessmentRules; dirty: boolean }) {
  const max = maxScores(rules);
  const diff = max.total - STANDARD_TOTAL;
  const ok = Math.abs(diff) < 1e-6;

  return (
    <section
      className={cn('space-y-2 rounded-xl border p-3', ok ? 'border-blue-200 bg-blue-50/60' : 'border-amber-300 bg-amber-50')}
      aria-label="배점표 총점"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h4 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Sigma className="w-4 h-4 text-primary shrink-0" /> 총점 (만점)
        </h4>
        <span className="text-xl font-black tabular-nums text-slate-900">{fmtScore(max.total)}점</span>
        {dirty && <span className="text-xs font-semibold text-amber-800">아직 저장하지 않은 값 기준</span>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-700">
        {TIEBREAK_ORDER.map((k, i) => (
          <React.Fragment key={k}>
            {i > 0 && <span aria-hidden="true">+</span>}
            <span className="rounded-lg border border-slate-200 bg-white px-2 py-1 whitespace-nowrap">
              {CATEGORY_LABELS[k]} <b className="tabular-nums text-slate-900">{fmtScore(max.categories[k])}</b>
            </span>
          </React.Fragment>
        ))}
      </div>
      <p className="text-xs text-slate-600 break-keep">
        평가 {fmtScore(max.categories.evaluation)}점 ={' '}
        {rules.evaluation.subjects.map((s) => `${s.label}${s.key === 'vietnamese' ? ' ① 수행평가' : ''} ${fmtScore(s.weight)}`).join(' + ')}
        {max.vietLevel > 0 && ` + 베트남어 ② 수업 레벨 ${fmtScore(max.vietLevel)}`} + 팝스 {fmtScore(max.paps)}
      </p>
      {!ok && (
        <p className="flex items-start gap-1.5 text-xs font-semibold text-amber-900 break-keep" role="alert">
          <AlertTriangle className="mt-0.5 w-3.5 h-3.5 shrink-0" />
          규정 총점 {STANDARD_TOTAL}점보다 {fmtScore(Math.abs(diff))}점 {diff > 0 ? '많습니다' : '적습니다'}. 배점을 확인해 주세요.
        </p>
      )}
    </section>
  );
}
