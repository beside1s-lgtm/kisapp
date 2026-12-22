'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DEDUCTION_SCOPES, DEFAULT_ASSESSMENT_RULES, OFFICER_ROLES } from '@/lib/graduation/assessment/defaultRules';
import type { AssessmentRules, BehaviorGrade } from '@/lib/graduation/assessment/types';
import { fmtScore, maxScores } from '@/lib/graduation/assessment/scoring';
import { GradeFromSelect } from './GradeFromSelect';
import { MaxScoreSummary } from './MaxScoreSummary';
import { SubjectScoreExample } from './SubjectScoreExample';

const GRADES: BehaviorGrade[] = ['상', '중', '하'];
const clone = (r: AssessmentRules) => JSON.parse(JSON.stringify(r)) as AssessmentRules;

function Num({
  label,
  value,
  onChange,
  disabled,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  step?: number;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
      <span className="whitespace-nowrap">{label}</span>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : ''}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
        className="h-10 w-20 rounded-md border border-slate-300 bg-white px-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-ring disabled:bg-slate-100"
      />
    </label>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <h4 className="text-sm font-bold text-slate-900">{title}</h4>
      <div className="flex flex-wrap gap-3">{children}</div>
    </section>
  );
}

/** 배점표 편집 (규정 확정 후에는 잠김) */
export function AssessmentRulesEditor({
  rules,
  vietGroups,
  locked,
  onSave,
}: {
  rules: AssessmentRules;
  vietGroups: { id: string; name: string; studentIds: string[] }[];
  locked: boolean;
  onSave: (rules: AssessmentRules) => Promise<void>;
}) {
  const [draft, setDraft] = useState<AssessmentRules>(() => clone(rules));
  const [saving, setSaving] = useState(false);
  const rulesKey = JSON.stringify(rules);
  const dirty = JSON.stringify(draft) !== rulesKey;

  useEffect(() => setDraft(JSON.parse(rulesKey)), [rulesKey]);

  const set = (fn: (d: AssessmentRules) => void) =>
    setDraft((prev) => {
      const next = clone(prev);
      fn(next);
      return next;
    });

  const save = async () => {
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  };

  const ev = draft.evaluation;
  const bh = draft.behavior;
  const d = locked;
  const max = maxScores(draft);
  const vietWeight = ev.subjects.find((s) => s.key === 'vietnamese')?.weight ?? 0;

  return (
    <div className="space-y-3">
      <MaxScoreSummary rules={draft} dirty={dirty} />

      <Block title={`공로 — 임원 직별 점수 (최대 ${fmtScore(max.categories.officer)}점)`}>
        {OFFICER_ROLES.map((o) => (
          <Num key={o.key} label={o.label} value={draft.officer.points[o.key]} disabled={d} onChange={(v) => set((x) => { x.officer.points[o.key] = v; })} />
        ))}
        <Num label="최대 점수" value={draft.officer.max} disabled={d} onChange={(v) => set((x) => { x.officer.max = v; })} />
      </Block>

      <Block title={`봉사 — 'N시간 초과' 경계와 단계별 점수 (최대 ${fmtScore(max.categories.volunteer)}점)`}>
        {draft.volunteer.points.map((p, i) => (
          <Num
            key={`vp-${i}`}
            label={i === 0 ? `${draft.volunteer.overHours[0]}시간 이하` : `${draft.volunteer.overHours[i - 1]}시간 초과`}
            value={p}
            disabled={d}
            onChange={(v) => set((x) => { x.volunteer.points[i] = v; })}
          />
        ))}
        {draft.volunteer.overHours.map((h, i) => (
          <Num key={`vh-${i}`} label={`경계 ${i + 1} (시간)`} value={h} disabled={d} onChange={(v) => set((x) => { x.volunteer.overHours[i] = v; })} />
        ))}
        <Num label="최대 점수" value={draft.volunteer.max} disabled={d} onChange={(v) => set((x) => { x.volunteer.max = v; })} />
        <GradeFromSelect label="봉사 시간을 세는 학년" value={draft.volunteer.minGrade ?? 3} disabled={d} onChange={(g) => set((x) => { x.volunteer.minGrade = g; })}>
          학생 봉사활동에 쌓인 시간(교내 봉사 명단, 확인서까지 낸 신청 봉사)을 이 학년만큼 더해 점수에 자동으로 넣습니다. 산정 마감일 뒤의 활동은 빠집니다.
        </GradeFromSelect>
      </Block>

      <Block title={`수상 (최대 ${fmtScore(max.categories.award)}점) · 재학 연수 (최대 ${fmtScore(max.categories.enrollment)}점)`}>
        <Num label="상장 1개당" value={draft.award.perAward} step={0.5} disabled={d} onChange={(v) => set((x) => { x.award.perAward = v; })} />
        <Num label="수상 최대" value={draft.award.max} disabled={d} onChange={(v) => set((x) => { x.award.max = v; })} />
        <GradeFromSelect label="상장을 세는 학년" value={draft.award.fromGrade ?? 3} disabled={d} onChange={(g) => set((x) => { x.award.fromGrade = g; })}>
          상장 수는 나이스를 보고 직접 입력합니다. 이 학년은 입력 화면에 기준으로 표시되며, 바꾸면 이미 적은 상장 수를 다시 확인해야 합니다.
        </GradeFromSelect>
        {draft.enrollment.pointsByYears.map((p, i) => (
          <Num key={`en-${i}`} label={`재학 ${i + 1}년`} value={p} disabled={d} onChange={(v) => set((x) => { x.enrollment.pointsByYears[i] = v; })} />
        ))}
      </Block>

      <Block title={`평가 — 교과 수행평가 (최대 ${fmtScore(max.categories.evaluation - max.vietLevel - max.paps)}점)`}>
        <Num label="수행평가 1건 만점" value={ev.scaleMax} disabled={d} onChange={(v) => set((x) => { x.evaluation.scaleMax = v; })} />
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
          <span>평균 방식</span>
          <select
            value={ev.averaging}
            disabled={d}
            onChange={(e) => set((x) => { x.evaluation.averaging = e.target.value as AssessmentRules['evaluation']['averaging']; })}
            className="h-10 rounded-md border border-slate-300 bg-white px-2 text-sm disabled:bg-slate-100"
          >
            <option value="perSemester">학기별 평균 → 두 학기 평균 (규정)</option>
            <option value="allItems">전체 평가 건 평균 (기존 엑셀)</option>
          </select>
        </label>
        <div className="w-full grid gap-2 sm:grid-cols-2">
          {ev.subjects.map((s, i) => (
            <div key={s.key} className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-2">
              {s.key === 'vietnamese' ? (
                <span className="w-full text-sm font-bold text-slate-800">{s.label} ① 수행평가 — 수업에서 얼마나 잘했는지</span>
              ) : (
                <span className="w-16 pb-2 text-sm font-bold text-slate-800">{s.label}</span>
              )}
              <Num label={s.key === 'vietnamese' ? '평가 배점(최대)' : '과목 배점(최대)'} value={s.weight} step={0.5} disabled={d} onChange={(v) => set((x) => { x.evaluation.subjects[i].weight = v; })} />
              <Num label="1학기 평가 건수" value={s.itemCounts[0]} disabled={d} onChange={(v) => set((x) => { x.evaluation.subjects[i].itemCounts[0] = Math.max(0, Math.min(10, Math.round(v))); })} />
              <Num label="2학기 평가 건수" value={s.itemCounts[1]} disabled={d} onChange={(v) => set((x) => { x.evaluation.subjects[i].itemCounts[1] = Math.max(0, Math.min(10, Math.round(v))); })} />
            </div>
          ))}
        </div>
        <SubjectScoreExample evaluation={ev} />
      </Block>

      <Block title={`평가 — 베트남어 ② 수업 레벨 (최대 ${fmtScore(max.vietLevel)}점)`}>
        <div className="w-full space-y-1 rounded-lg border border-blue-200 bg-blue-50/60 p-2.5 text-xs text-slate-700 break-keep">
          <p>
            <b className="text-slate-900">
              베트남어 {fmtScore(vietWeight + max.vietLevel)}점 = ① 수행평가 {fmtScore(vietWeight)}점 + ② 수업 레벨 {fmtScore(max.vietLevel)}점
            </b>
          </p>
          <p>수준별로 반이 나뉘어 평가 난이도가 다르므로, 어느 수준의 반에서 배우는지를 레벨 점수로 더합니다. 높은 수준의 반일수록 점수가 커야 합니다.</p>
        </div>
        {ev.vietLevels.map((l, i) => (
          <div key={`lv-${i}`} className="flex items-end gap-1 rounded-lg bg-slate-50 p-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>레벨 이름</span>
              <input
                value={l.label}
                disabled={d}
                onChange={(e) => set((x) => { x.evaluation.vietLevels[i].label = e.target.value; })}
                className="h-10 w-20 rounded-md border border-slate-300 bg-white px-2 text-sm disabled:bg-slate-100"
              />
            </label>
            <Num label="점수" value={l.points} step={0.5} disabled={d} onChange={(v) => set((x) => { x.evaluation.vietLevels[i].points = v; })} />
            {!d && ev.vietLevels.length > 1 && (
              <Button type="button" variant="ghost" size="icon" className="h-10 w-10" aria-label={`${l.label} 레벨 삭제`} onClick={() => set((x) => { x.evaluation.vietLevels.splice(i, 1); })}>
                <Trash2 className="w-4 h-4 text-slate-500" />
              </Button>
            )}
          </div>
        ))}
        {!d && (
          <Button type="button" variant="outline" className="h-10 self-end" onClick={() => set((x) => { x.evaluation.vietLevels.push({ label: '', points: 0 }); })}>
            <Plus className="w-4 h-4 mr-1" /> 레벨 추가
          </Button>
        )}
      </Block>

      <Block title="베트남어 레벨 대응표 — 6학년 수준별 수업 그룹 → 레벨 (자동 연동)">
        {vietGroups.length === 0 ? (
          <p className="text-xs text-slate-500 break-keep">
            교육활동 &gt; 수준별 수업 그룹에 6학년 베트남어 그룹을 만들면 여기서 레벨을 정할 수 있습니다.
          </p>
        ) : (
          vietGroups.map((g) => (
            <label key={g.id} className="flex flex-col gap-1 rounded-lg bg-slate-50 p-2 text-xs font-semibold text-slate-700">
              <span className="whitespace-nowrap">
                {g.name} <span className="font-medium text-slate-500">({g.studentIds.length}명)</span>
              </span>
              <select
                value={ev.vietGroupLevels?.[g.id] || ''}
                disabled={d}
                onChange={(e) =>
                  set((x) => {
                    const map = { ...(x.evaluation.vietGroupLevels || {}) };
                    if (e.target.value) map[g.id] = e.target.value;
                    else delete map[g.id];
                    x.evaluation.vietGroupLevels = map;
                  })
                }
                className="h-10 min-w-[6rem] rounded-md border border-slate-300 bg-white px-2 text-sm disabled:bg-slate-100"
              >
                <option value="">미지정</option>
                {ev.vietLevels.filter((l) => l.label).map((l) => (
                  <option key={l.label} value={l.label}>
                    {l.label} ({l.points}점)
                  </option>
                ))}
              </select>
            </label>
          ))
        )}
      </Block>

      <Block title={`평가 — 팝스 (${(ev.paps.events || []).join(' · ')} 중 2등급 이상 종목 수, 최대 ${fmtScore(max.paps)}점)`}>
        <Num label="기준 종목 수" value={ev.paps.minHighEvents} disabled={d} onChange={(v) => set((x) => { x.evaluation.paps.minHighEvents = v; })} />
        <Num label="기준 이상" value={ev.paps.high} disabled={d} onChange={(v) => set((x) => { x.evaluation.paps.high = v; })} />
        <Num label="기준 미만" value={ev.paps.low} disabled={d} onChange={(v) => set((x) => { x.evaluation.paps.low = v; })} />
      </Block>

      <Block title={`행동발달 — 급간 점수 · 학급 비율 · 감점 (최대 ${fmtScore(max.categories.behavior)}점)`}>
        {GRADES.map((g) => (
          <Num key={`bp-${g}`} label={`${g} 점수`} value={bh.points[g]} disabled={d} onChange={(v) => set((x) => { x.behavior.points[g] = v; })} />
        ))}
        {GRADES.map((g) => (
          <Num key={`br-${g}`} label={`${g} 비율(%)`} value={bh.ratio[g]} disabled={d} onChange={(v) => set((x) => { x.behavior.ratio[g] = v; })} />
        ))}
        <fieldset className="w-full space-y-1.5 rounded-lg border border-slate-200 p-2.5" disabled={d}>
          <legend className="px-1 text-xs font-bold text-slate-800">감점 사유 반영 기간</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {DEDUCTION_SCOPES.map((s) => (
              <label key={s.key} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
                <input
                  type="radio"
                  name="deduction-scope"
                  className="h-5 w-5"
                  checked={bh.deductionScope === s.key}
                  onChange={() => set((x) => { x.behavior.deductionScope = s.key; })}
                />
                {s.label}
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-600 break-keep">
            고른 기간에 받은 감점 사유만 점수에 반영하고, 그 밖의 학년에서 받은 것은 감점하지 않습니다. 「횟수만큼」은 기간 안의 횟수를 모두 더해 감점하고, 나머지 사유는 여러 번 받아도 한 번만 감점합니다.
          </p>
        </fieldset>
        <div className="w-full space-y-1.5">
          {bh.deductions.map((dd, i) => (
            <div key={dd.key} className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-2">
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>감점 사유</span>
                <input
                  value={dd.label}
                  disabled={d}
                  onChange={(e) => set((x) => { x.behavior.deductions[i].label = e.target.value; })}
                  className="h-10 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 text-sm disabled:bg-slate-100"
                />
              </label>
              <Num label="감점" value={dd.points} disabled={d} onChange={(v) => set((x) => { x.behavior.deductions[i].points = v; })} />
              <label className="inline-flex h-10 items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={dd.repeatable}
                  disabled={d}
                  onChange={(e) => set((x) => { x.behavior.deductions[i].repeatable = e.target.checked; })}
                />
                횟수만큼
              </label>
            </div>
          ))}
        </div>
      </Block>

      {!locked && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={() => setDraft(clone(DEFAULT_ASSESSMENT_RULES))}>
            <RotateCcw className="w-4 h-4 mr-1.5" /> 규정 기본값으로
          </Button>
          <Button type="button" className="h-11" disabled={!dirty || saving} onClick={save}>
            {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}
            배점표 저장
          </Button>
        </div>
      )}
    </div>
  );
}
