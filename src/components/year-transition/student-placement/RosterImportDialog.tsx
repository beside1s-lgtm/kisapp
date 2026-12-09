'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  applyRosterMatches,
  groupRosterEntries,
  matchRosterEntries,
  type RosterEntry,
} from '@/lib/year-transition/rosterExcel';
import type { PlacementRow } from '@/lib/year-transition/types';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fileName: string;
  sheetCount: number;
  entries: RosterEntry[];
  rows: PlacementRow[];
  classCounts: { [grade: string]: number };
  onApply: (rows: PlacementRow[], applied: number, transferred: number) => void;
};

const selCls = 'h-9 rounded-md border border-slate-300 bg-white px-1.5 text-sm font-bold text-slate-900';

/** 신학반 명부 업로드 미리보기: 반 표기(가·나·다) → 차년도 반 번호 맞추기, 못 찾은 학생 확인 후 반영 */
export function RosterImportDialog({ open, onOpenChange, fileName, sheetCount, entries, rows, classCounts, onApply }: Props) {
  const groups = useMemo(() => groupRosterEntries(entries), [entries]);
  const match = useMemo(() => matchRosterEntries(rows, entries), [rows, entries]);
  // 파일을 올릴 때마다 새로 마운트되므로 초기값만 정하면 된다
  const [classMap, setClassMap] = useState<{ [key: string]: string }>(() =>
    Object.fromEntries(groupRosterEntries(entries).map((g) => [g.key, g.defaultClass])),
  );
  const [leavingAsTransfer, setLeavingAsTransfer] = useState(true);

  const matchedByGroup = useMemo(() => {
    const m = new Map<string, number>();
    match.matches.forEach(({ entry: e }) => {
      if (leavingAsTransfer && e.leaving) return;
      const k = `${e.toGrade}|${e.classLabel}`;
      m.set(k, (m.get(k) || 0) + 1);
    });
    return m;
  }, [match, leavingAsTransfer]);

  const leaving = match.matches.filter((m) => m.entry.leaving).map((m) => m.entry);

  /** 같은 학년에서 두 반 표기가 같은 반 번호로 겹치는지 */
  const dupTargets = useMemo(() => {
    const seen = new Map<string, number>();
    groups.forEach((g) => {
      if (!classMap[g.key]) return;
      const k = `${g.toGrade}-${classMap[g.key]}`;
      seen.set(k, (seen.get(k) || 0) + 1);
    });
    return new Set(Array.from(seen.entries()).filter(([, n]) => n > 1).map(([k]) => k));
  }, [groups, classMap]);

  const applyCount = match.matches.filter((m) => (leavingAsTransfer && m.entry.leaving) || !!classMap[`${m.entry.toGrade}|${m.entry.classLabel}`]).length;
  const blocked = dupTargets.size > 0 || applyCount === 0;

  const handleApply = () => {
    const res = applyRosterMatches(rows, match.matches, classMap, leavingAsTransfer);
    onApply(res.rows, res.applied, res.transferred);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col gap-3">
        <DialogHeader>
          <DialogTitle>신학반 명부 불러오기</DialogTitle>
          <DialogDescription className="break-keep">
            {fileName} · 시트 {sheetCount}장 · 학생 {entries.length}명 — 이전학적(현재 학년·반)과 이름이 모두 같은 학생만 반영합니다.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-3 pr-1">
          {/* 반 맞추기 */}
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900">반 맞추기</h3>
            <p className="text-xs text-slate-600 break-keep">가반=1반, 나반=2반 순서로 맞췄습니다. 추첨 등으로 실제 반 번호가 다르면 바꾸세요.</p>
            <div className="rounded-lg border divide-y">
              {groups.map((g) => {
                const target = classMap[g.key] || '';
                const max = Math.max(Number(classCounts[g.toGrade] || 0), groups.filter((x) => x.toGrade === g.toGrade).length, Number(g.defaultClass) || 0);
                const dup = dupTargets.has(`${g.toGrade}-${target}`);
                const over = !!target && Number(classCounts[g.toGrade] || 0) > 0 && Number(target) > Number(classCounts[g.toGrade]);
                return (
                  <div key={g.key} className="flex items-center gap-2 px-3 py-1.5">
                    <span className="text-sm font-bold text-slate-900 w-24 shrink-0 whitespace-nowrap">
                      {g.toGrade}학년 {g.classLabel}반
                    </span>
                    <span className="text-slate-500 shrink-0" aria-hidden>→</span>
                    <select
                      className={`${selCls} ${dup ? 'border-destructive bg-rose-50' : ''}`}
                      value={target}
                      onChange={(e) => setClassMap((m) => ({ ...m, [g.key]: e.target.value }))}
                      aria-label={`${g.toGrade}학년 ${g.classLabel}반의 차년도 반`}
                    >
                      <option value="">반영 안 함</option>
                      {Array.from({ length: max }, (_, i) => String(i + 1)).map((c) => (
                        <option key={c} value={c}>{g.toGrade}학년 {c}반</option>
                      ))}
                    </select>
                    <span className="text-xs text-slate-700 whitespace-nowrap ml-auto">
                      {matchedByGroup.get(g.key) || 0} / {g.count}명
                    </span>
                    {dup && <span className="text-xs font-bold text-destructive whitespace-nowrap">반 겹침</span>}
                    {!dup && over && <span className="text-xs font-bold text-amber-800 whitespace-nowrap">학급 수 초과</span>}
                  </div>
                );
              })}
              {groups.length === 0 && <p className="px-3 py-2 text-xs text-slate-600">반 정보가 있는 학생 행이 없습니다.</p>}
            </div>
          </section>

          {/* 전출 예정 */}
          {leaving.length > 0 && (
            <label className="flex items-start gap-2 rounded-lg border px-3 py-2 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 mt-0.5 shrink-0" checked={leavingAsTransfer} onChange={(e) => setLeavingAsTransfer(e.target.checked)} />
              <span className="text-sm text-slate-900 break-keep">
                비고에 &lsquo;전출&rsquo;이 적힌 <b>{leaving.length}명</b>은 차년도 &lsquo;전출&rsquo;로 처리
                <span className="block text-xs text-slate-600">{leaving.map((e) => e.name).join(', ')}</span>
              </span>
            </label>
          )}

          {/* 확인이 필요한 학생 */}
          {match.unmatched.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-sm font-bold text-destructive flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" /> 찾지 못한 학생 {match.unmatched.length}명 (반영 안 됨)
              </h3>
              <ul className="rounded-lg border border-rose-200 bg-rose-50/50 divide-y divide-rose-100 max-h-40 overflow-y-auto text-xs">
                {match.unmatched.map(({ entry: e, reason }) => (
                  <li key={`${e.sheet}-${e.rowNo}`} className="flex flex-wrap items-center gap-x-2 px-3 py-1">
                    <b className="text-slate-900">{e.name}</b>
                    <span className="text-slate-700 whitespace-nowrap">
                      이전 {e.fromGrade || '?'}-{e.fromClass || '?'}-{e.fromNum || '?'}
                    </span>
                    <span className="text-rose-800">{reason}</span>
                    <span className="text-slate-500 ml-auto whitespace-nowrap">{e.sheet} {e.rowNo}행</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {match.missing.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-sm font-bold text-amber-900 flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" /> 명부에 없는 현재 학생 {match.missing.length}명 (기존 초안 유지)
              </h3>
              <p className="text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 break-keep max-h-24 overflow-y-auto">
                {match.missing.map((r) => `${r.name}(${r.fromGrade}-${r.fromClass}-${r.fromNum || '?'})`).join(', ')}
              </p>
            </section>
          )}

          {match.noClass.length > 0 && (
            <p className="text-xs text-slate-600 break-keep">
              차년도 반이 비어 있는 {match.noClass.length}명(미배정 시트 등)은 반영하지 않습니다.
            </p>
          )}

          {match.unmatched.length === 0 && match.missing.length === 0 && match.matches.length > 0 && (
            <p className="text-xs font-bold text-emerald-800 flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> 명부의 모든 학생을 찾았습니다.
            </p>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            취소
          </Button>
          <Button onClick={handleApply} disabled={blocked}>
            {applyCount}명 반영
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
