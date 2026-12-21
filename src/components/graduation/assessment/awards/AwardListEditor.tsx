'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { AwardDef } from '@/lib/graduation/assessment/types';
import type { AssessmentRow } from '../rowTypes';

const studentLabel = (r: AssessmentRow) => `6-${r.classNum} ${r.studentNum}번 ${r.student.name}`;

/** KIS대상·대외상 목록 — 순서(=시상 순서)·인원·지정 수상자 */
export function AwardListEditor({
  awards,
  rows,
  locked,
  onSave,
}: {
  awards: AwardDef[];
  rows: AssessmentRow[];
  locked: boolean;
  onSave: (next: AwardDef[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState<AwardDef[]>(awards);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  useEffect(() => setDraft(awards), [awards]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(awards);
  const rowById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const pickable = useMemo(
    () =>
      rows
        .filter((r) => !r.transferring)
        .sort((a, b) => (parseInt(a.classNum, 10) || 0) - (parseInt(b.classNum, 10) || 0) || (parseInt(a.studentNum, 10) || 0) - (parseInt(b.studentNum, 10) || 0)),
    [rows]
  );

  const update = (i: number, patch: Partial<AwardDef>) => setDraft((d) => d.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const move = (i: number, dir: -1 | 1) =>
    setDraft((d) => {
      const j = i + dir;
      if (j < 0 || j >= d.length) return d;
      const next = [...d];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const save = async () => {
    const blank = draft.findIndex((a) => !a.name.trim());
    if (blank >= 0) {
      setNameError(`${blank + 1}번째 상의 이름을 입력해 주세요.`);
      document.getElementById(`award-name-${blank}`)?.focus();
      return;
    }
    setNameError(null);
    setSaving(true);
    try {
      await onSave(draft.map((a) => ({ ...a, name: a.name.trim(), count: Math.max(0, Math.floor(a.count || 0)) })));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-slate-100 text-xs font-bold text-slate-700">
            <tr>
              <th className="px-2 py-2 text-center whitespace-nowrap">순서</th>
              <th className="px-2 py-2 text-left whitespace-nowrap">상 이름</th>
              <th className="px-2 py-2 text-center whitespace-nowrap">구분</th>
              <th className="px-2 py-2 text-center whitespace-nowrap">인원</th>
              <th className="px-2 py-2 text-left whitespace-nowrap">지정 수상자 (외부기관 지정·특정 학생 대상 상)</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {draft.map((a, i) => (
              <tr key={a.id} className="border-t border-slate-100 align-top">
                <td className="px-1 py-1.5 text-center whitespace-nowrap">
                  <span className="inline-flex items-center">
                    <span className="w-5 text-xs font-bold tabular-nums">{i + 1}</span>
                    <Button variant="ghost" size="icon" className="h-9 w-9" disabled={locked || i === 0} onClick={() => move(i, -1)} aria-label={`${a.name} 위로`}>
                      <ArrowUp className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-9 w-9" disabled={locked || i === draft.length - 1} onClick={() => move(i, 1)} aria-label={`${a.name} 아래로`}>
                      <ArrowDown className="w-4 h-4" />
                    </Button>
                  </span>
                </td>
                <td className="px-2 py-1.5">
                  <Input
                    id={`award-name-${i}`}
                    value={a.name}
                    disabled={locked}
                    onChange={(e) => update(i, { name: e.target.value })}
                    aria-invalid={!!nameError && !a.name.trim()}
                    className={`h-10 min-w-[10rem] ${nameError && !a.name.trim() ? 'border-destructive' : ''}`}
                  />
                </td>
                <td className="px-2 py-1.5 text-center">
                  <select
                    value={a.kind}
                    disabled={locked}
                    onChange={(e) => update(i, { kind: e.target.value as AwardDef['kind'] })}
                    className="h-10 rounded-md border border-slate-300 bg-white px-2 text-sm disabled:bg-slate-100"
                    aria-label={`${a.name} 구분`}
                  >
                    <option value="kis">학교장상</option>
                    <option value="external">대외상</option>
                  </select>
                </td>
                <td className="px-2 py-1.5 text-center">
                  <Input
                    type="number"
                    min={0}
                    max={50}
                    value={a.count}
                    disabled={locked}
                    onChange={(e) => update(i, { count: Number(e.target.value) })}
                    className="h-10 w-16 text-center"
                    aria-label={`${a.name} 인원`}
                  />
                </td>
                <td className="px-2 py-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {(a.designatedIds || []).map((sid) => {
                      const r = rowById.get(sid);
                      return (
                        <span key={sid} className="inline-flex items-center gap-0.5 rounded-md border border-amber-300 bg-amber-50 pl-2 text-xs font-semibold text-amber-900 whitespace-nowrap">
                          {r ? studentLabel(r) : '명단에 없는 학생'}
                          {!locked && (
                            <button
                              type="button"
                              className="inline-flex h-8 w-8 items-center justify-center"
                              aria-label="지정 해제"
                              onClick={() => update(i, { designatedIds: (a.designatedIds || []).filter((x) => x !== sid) })}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </span>
                      );
                    })}
                    {!locked && (a.designatedIds || []).length < a.count && (
                      <select
                        value=""
                        onChange={(e) => e.target.value && update(i, { designatedIds: [...(a.designatedIds || []), e.target.value] })}
                        className="h-9 max-w-[12rem] rounded-md border border-dashed border-slate-300 bg-white px-1.5 text-xs text-slate-600"
                        aria-label={`${a.name} 수상자 지정`}
                      >
                        <option value="">+ 수상자 지정</option>
                        {pickable
                          .filter((r) => !(a.designatedIds || []).includes(r.id))
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {studentLabel(r)}
                            </option>
                          ))}
                      </select>
                    )}
                    {!(a.designatedIds || []).length && locked && <span className="text-xs text-slate-400">순위대로</span>}
                  </div>
                </td>
                <td className="px-1 py-1.5 text-center">
                  <Button variant="ghost" size="icon" className="h-10 w-10 text-destructive" disabled={locked} onClick={() => setDraft((d) => d.filter((_, j) => j !== i))} aria-label={`${a.name} 삭제`}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nameError && (
        <p className="text-xs font-semibold text-destructive" role="alert">
          {nameError}
        </p>
      )}
      {!locked && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            className="h-11"
            onClick={() => setDraft((d) => [...d, { id: `ext-${Date.now().toString(36)}`, name: '', kind: 'external', count: 1 }])}
          >
            <Plus className="w-4 h-4 mr-1.5" /> 기타 대외상 추가
          </Button>
          <Button className="h-11" disabled={!dirty || saving} onClick={save}>
            {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}
            시상 목록 저장
          </Button>
          {dirty && <span className="text-xs font-semibold text-amber-700">저장하지 않은 변경이 있습니다.</span>}
        </div>
      )}
    </div>
  );
}
