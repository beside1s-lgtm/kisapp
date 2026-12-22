'use client';

import React from 'react';
import { subjectAverage } from '@/lib/graduation/assessment/scoring';
import type { AssessmentRules } from '@/lib/graduation/assessment/types';

const fmt = (v: number) => String(Math.round(v * 100) / 100);
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

/** 교과 수행평가 배점 설명 — 지금 배점표 값으로 첫 과목(국어) 점수를 계산해 보여 준다 */
export function SubjectScoreExample({ evaluation: ev }: { evaluation: AssessmentRules['evaluation'] }) {
  const sub = ev.subjects[0];
  const max = ev.scaleMax;
  if (!sub || !(max > 0)) return null;

  // 예시 점수: 1학기는 마지막 1건만, 2학기는 첫 건을 뺀 나머지가 만점보다 1점 낮은 경우
  const low = Math.max(0, max - 1);
  const s1 = Array.from({ length: sub.itemCounts[0] }, (_, i, n = sub.itemCounts[0]) => (i === n - 1 ? low : max));
  const s2 = Array.from({ length: sub.itemCounts[1] }, (_, i) => (i === 0 ? max : low));
  const average = subjectAverage(s1, s2, ev.averaging);
  if (average === null) return null;

  const total = s1.length + s2.length;
  const averageText =
    ev.averaging === 'allItems'
      ? `전체 ${total}건 합계 ${fmt([...s1, ...s2].reduce((a, b) => a + b, 0))} ÷ ${total} = 평균 ${fmt(average)}`
      : s1.length && s2.length
        ? `(1학기 평균 ${fmt(mean(s1))} + 2학기 평균 ${fmt(mean(s2))}) ÷ 2 = 평균 ${fmt(average)}`
        : `평균 ${fmt(average)}`;

  return (
    <div className="w-full space-y-1.5 rounded-lg border border-blue-200 bg-blue-50/60 p-2.5 text-xs text-slate-700 break-keep">
      <p>
        담임이 수행평가 1건마다 <b>0~{fmt(max)}점</b>을 적습니다. 평가 건수만큼 [점수 입력]에 칸이 생깁니다.
      </p>
      <p>
        <b className="text-slate-900">과목 점수 = 수행평가 평균 ÷ 1건 만점 × 과목 배점</b> (모두 만점이면 과목 배점을 그대로 받습니다)
      </p>
      <div className="rounded-md bg-white px-2.5 py-2">
        <p className="font-bold text-slate-900">
          계산 예시 — {sub.label} (1건 {fmt(max)}점 만점, 배점 {fmt(sub.weight)}점)
        </p>
        <p>
          {s1.length > 0 && <>1학기 {s1.map(fmt).join(', ')}점</>}
          {s1.length > 0 && s2.length > 0 && ' · '}
          {s2.length > 0 && <>2학기 {s2.map(fmt).join(', ')}점</>}
        </p>
        <p>{averageText}</p>
        <p>
          {fmt(average)} ÷ {fmt(max)} × {fmt(sub.weight)} = <b className="text-primary">{fmt((average / max) * sub.weight)}점</b>
        </p>
      </div>
      <p className="text-slate-600">위 숫자를 바꾸면 예시도 바로 바뀝니다. 베트남어는 이 점수(①)에 아래 수업 레벨 점수(②)를 더합니다.</p>
    </div>
  );
}
