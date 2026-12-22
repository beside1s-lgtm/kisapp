'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileText, ListPlus, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { audienceCoverage, audienceLabel, DEFAULT_ITEMS, koreanDate, sortItems } from '@/lib/student-guidance/logic';
import { preventionPlanDraft, preventionResultDraft, type ApprovalDraft } from '@/lib/student-guidance/drafts';
import type { PreventionItem, Semester } from '@/lib/student-guidance/types';
import { cn } from '@/lib/utils';
import { Pill } from './fields';
import { PreventionItemDialog } from './PreventionItemDialog';

/** 학교폭력 예방교육 — 학기별 계획, 실시 기록, 계획·결과 기안 */
export function PreventionPanel({
  year,
  semester,
  items,
  newId,
  onSemester,
  onSave,
  onDelete,
  onDraft,
}: {
  year: number;
  semester: Semester;
  items: PreventionItem[];
  newId: () => string;
  onSemester: (s: Semester) => void;
  onSave: (items: PreventionItem[]) => Promise<boolean>;
  onDelete: (item: PreventionItem) => Promise<boolean>;
  onDraft: (draft: ApprovalDraft) => void;
}) {
  const [editing, setEditing] = useState<{ item: PreventionItem; isNew: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const list = useMemo(() => sortItems(items.filter((i) => i.semester === semester)), [items, semester]);
  const coverage = audienceCoverage(items, semester);
  const doneCount = list.filter((i) => i.doneOn).length;

  const loadDefaults = async () => {
    setLoading(true);
    await onSave(DEFAULT_ITEMS.filter((i) => i.semester === semester).map((i) => ({ ...i, id: newId() })));
    setLoading(false);
  };
  const add = () =>
    setEditing({ isNew: true, item: { id: newId(), semester, audience: 'student', title: '', target: '1~6학년', period: '', hours: 1, method: '', leader: '' } });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="학기 선택">
          {([1, 2] as Semester[]).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={semester === s}
              onClick={() => onSemester(s)}
              className={cn('h-11 rounded-md px-4 text-sm font-bold whitespace-nowrap', semester === s ? 'bg-white text-primary shadow-sm' : 'text-slate-600')}
            >
              {s}학기
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button variant="outline" className="h-11" onClick={add}>
            <Plus /> 교육 추가
          </Button>
          <Button variant="outline" className="h-11" disabled={doneCount === 0} onClick={() => onDraft(preventionResultDraft(year, semester, items))}>
            <CheckCircle2 /> 결과 보고 기안
          </Button>
          <Button className="h-11" disabled={list.length === 0} onClick={() => onDraft(preventionPlanDraft(year, semester, items))}>
            <FileText /> 계획 기안 작성
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm">
        <span className="font-bold text-slate-800">학기별 1회 이상 교육</span>
        {coverage.map((c) => (
          <span key={c.key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            {c.label}
            <Pill
              className={
                c.done ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : c.planned ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-rose-100 text-rose-800 border-rose-300'
              }
            >
              {c.done ? `실시 ${c.done}건` : c.planned ? '실시 전' : '계획 없음'}
            </Pill>
          </span>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center">
          <p className="text-sm text-slate-700 break-keep">{year}학년도 {semester}학기 예방교육 계획이 없습니다.</p>
          <Button variant="outline" className="h-11" disabled={loading} onClick={loadDefaults}>
            {loading ? <Loader2 className="animate-spin" /> : <ListPlus />} 기본 계획 불러오기
          </Button>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {list.map((i) => (
            <li key={i.id}>
              <button type="button" className="flex w-full flex-col gap-1.5 p-3 text-left hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-4" onClick={() => setEditing({ item: i, isNew: false })}>
                <span className="w-20 shrink-0 text-sm font-bold text-slate-700">{i.period}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-slate-900 break-keep">{i.title}</span>
                  <span className="block text-xs text-slate-600 break-keep">
                    {audienceLabel(i.audience)} · {i.target} · {i.hours}시간{i.leader ? ` · ${i.leader}` : ''}
                  </span>
                  {(i.resultNote || i.method) && <span className="block text-xs text-slate-600 break-keep">{i.resultNote || i.method}</span>}
                </span>
                <Pill className={i.doneOn ? 'self-start bg-emerald-100 text-emerald-800 border-emerald-300 sm:self-center' : 'self-start bg-slate-100 text-slate-700 border-slate-300 sm:self-center'}>
                  {i.doneOn ? `${koreanDate(i.doneOn).replace(/^\d+년 /, '')} 실시` : '실시 전'}
                </Pill>
              </button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <PreventionItemDialog key={editing.item.id} item={editing.item} isNew={editing.isNew} onClose={() => setEditing(null)} onSave={(i) => onSave([i])} onDelete={onDelete} />
      )}
    </div>
  );
}
