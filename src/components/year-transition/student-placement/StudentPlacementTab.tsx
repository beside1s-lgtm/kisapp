'use client';

import { useCallback, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { autoNumberRows, isStayingGrade, type NumberingMode } from '@/lib/year-transition/placement';
import { classHeadcounts } from '@/lib/year-transition/checklist';
import { TRANSITION_GRADES } from '@/lib/year-transition/types';
import type { PlacementRow, TransitionGrade } from '@/lib/year-transition/types';
import { PlacementToolbar, type PlacementFilters } from './PlacementToolbar';
import { PlacementTable } from './PlacementTable';
import { downloadPlacementExcel, downloadRosterTemplate, readPlacementUpload } from './placementExcel';
import { RosterImportDialog } from './RosterImportDialog';
import type { RosterEntry } from '@/lib/year-transition/rosterExcel';

type Props = {
  targetYear: number;
  rows: PlacementRow[];
  setRows: (updater: (prev: PlacementRow[]) => PlacementRow[]) => void;
  classCounts: { [grade: string]: number };
  dirty: boolean;
  loading: boolean;
  onSave: () => Promise<void>;
  onReload: () => Promise<void>;
};

const INITIAL_FILTERS: PlacementFilters = { fromGrade: 'all', toGrade: 'all', toClass: 'all', status: 'all', search: '' };
const selCls = 'h-9 rounded-md border border-slate-300 bg-white px-1.5 text-xs font-bold text-slate-800 shrink-0';

/** 학생 진급·반편성 초안 탭 */
export function StudentPlacementTab({ targetYear, rows, setRows, classCounts, dirty, loading, onSave, onReload }: Props) {
  const { toast } = useToast();
  const [filters, setFilters] = useState<PlacementFilters>(INITIAL_FILTERS);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [roster, setRoster] = useState<{ fileName: string; sheetCount: number; entries: RosterEntry[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const [bulkGrade, setBulkGrade] = useState<TransitionGrade | ''>('');
  const [bulkClass, setBulkClass] = useState('');

  const visible = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filters.fromGrade !== 'all' && r.fromGrade !== filters.fromGrade) return false;
      if (filters.toGrade !== 'all' && r.toGrade !== filters.toGrade) return false;
      if (filters.toGrade !== 'all' && filters.toClass !== 'all' && r.toClass !== filters.toClass) return false;
      const staying = isStayingGrade(r.toGrade);
      if (filters.status === 'noClass' && !(staying && !r.toClass)) return false;
      if (filters.status === 'noNum' && !(staying && r.toClass && !r.toNum)) return false;
      if (filters.status === 'leaving' && staying) return false;
      if (filters.status === 'unsaved' && !r.isUnsaved) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.studentEmail.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rows, filters]);

  const dupNumKeys = useMemo(() => {
    const count = new Map<string, number>();
    rows.forEach((r) => {
      if (!isStayingGrade(r.toGrade) || !r.toClass || !r.toNum) return;
      const k = `${r.toGrade}-${r.toClass}-${r.toNum}`;
      count.set(k, (count.get(k) || 0) + 1);
    });
    return new Set(Array.from(count.entries()).filter(([, n]) => n > 1).map(([k]) => k));
  }, [rows]);

  const headcounts = useMemo(() => classHeadcounts(rows), [rows]);

  const onChange = useCallback(
    (id: string, patch: Partial<Pick<PlacementRow, 'toGrade' | 'toClass' | 'toNum'>>) =>
      setRows((prev) => prev.map((r) => (r.studentId === id ? { ...r, ...patch } : r))),
    [setRows],
  );

  const onToggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const onToggleAll = useCallback((ids: string[], checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (checked ? next.add(id) : next.delete(id)));
      return next;
    });
  }, []);

  const applyBulk = (mode: 'assign' | 'keepClass') => {
    if (selected.size === 0) return;
    setRows((prev) =>
      prev.map((r) => {
        if (!selected.has(r.studentId)) return r;
        if (mode === 'keepClass') {
          return isStayingGrade(r.toGrade) ? { ...r, toClass: r.fromClass, toNum: '' } : r;
        }
        const g = (bulkGrade || r.toGrade) as TransitionGrade;
        if (!isStayingGrade(g)) return { ...r, toGrade: g, toClass: '', toNum: '' };
        const changedClass = bulkClass && bulkClass !== r.toClass;
        return { ...r, toGrade: g, toClass: bulkClass || r.toClass, toNum: changedClass ? '' : r.toNum };
      }),
    );
    toast({ title: `${selected.size}명에게 적용했습니다.`, description: '[초안 저장]을 눌러야 저장됩니다.' });
    setSelected(new Set());
  };

  const handleAutoNumber = (numberingMode: NumberingMode) => {
    const onlyGrade = filters.toGrade !== 'all' && isStayingGrade(filters.toGrade as TransitionGrade) ? filters.toGrade : undefined;
    const scope = onlyGrade ? `차년도 ${onlyGrade}학년` : '차년도 전체 학년';
    const target = rows.filter((r) => isStayingGrade(r.toGrade) && r.toClass && (!onlyGrade || r.toGrade === onlyGrade));
    if (target.length === 0) {
      toast({ variant: 'destructive', title: '번호를 매길 학생이 없습니다.', description: '먼저 반을 배정하세요.' });
      return;
    }
    const hasNums = target.some((r) => r.toNum);
    const modeLabel = numberingMode === 'name' ? '가나다순' : '남학생 → 여학생 가나다순';
    if (!confirm(`${scope} ${target.length}명의 번호를 반별 ${modeLabel}으로 다시 매깁니다.${hasNums ? '\n이미 입력한 번호는 덮어씁니다.' : ''}\n계속할까요?`)) return;
    setRows((prev) => autoNumberRows(prev, numberingMode, onlyGrade));
    toast({ title: '번호를 매겼습니다.', description: '[초안 저장]을 눌러야 저장됩니다.' });
  };

  const handleUpload = async (file: File) => {
    try {
      const up = await readPlacementUpload(file, rows);
      if (up.kind === 'roster') {
        if (up.entries.length === 0) {
          toast({ variant: 'destructive', title: '명부에서 학생을 찾지 못했습니다.', description: '이름·이전학적 열이 있는 신학반 명부 양식인지 확인하세요.' });
          return;
        }
        setRoster({ fileName: file.name, sheetCount: up.sheetCount, entries: up.entries });
        return;
      }
      const res = up.result;
      if (res.applied === 0) {
        toast({ variant: 'destructive', title: '반영할 학생이 없습니다.', description: '신학반 명부 양식이거나, 학생계정이메일 열이 현재 학생과 일치하는 진급 양식인지 확인하세요.' });
        return;
      }
      setRows(() => res.rows);
      const notes = [
        res.unmatched.length ? `명단에 없는 학생 ${res.unmatched.length}명 제외` : '',
        res.invalid.length ? `학년 값 오류 ${res.invalid.length}행 제외 (${res.invalid.slice(0, 2).join(', ')})` : '',
      ].filter(Boolean);
      toast({
        title: `엑셀 ${res.applied}명 반영 (아직 저장 전)`,
        description: [...notes, '확인 후 [초안 저장]을 누르세요.'].join(' · '),
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: '엑셀을 읽지 못했습니다.', description: e?.message || '' });
    }
  };

  const handleRosterApply = (next: PlacementRow[], applied: number, transferred: number) => {
    setRows(() => next);
    setRoster(null);
    toast({
      title: `신학반 명부 ${applied}명 반영 (아직 저장 전)`,
      description: [transferred ? `전출 ${transferred}명 포함` : '', '확인 후 [초안 저장]을 누르세요.'].filter(Boolean).join(' · '),
    });
  };

  const handleTemplate = async () => {
    const label = filters.toGrade !== 'all' ? `차년도${filters.toGrade}학년` : filters.fromGrade !== 'all' ? `현재${filters.fromGrade}학년` : '전체';
    const n = await downloadRosterTemplate(visible, classCounts, targetYear, label);
    if (n === 0) {
      toast({ variant: 'destructive', title: '템플릿에 넣을 학생이 없습니다.', description: '졸업·전출 학생은 템플릿에 들어가지 않습니다. 필터를 확인하세요.' });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave();
      toast({ title: '진급·반편성 초안을 저장했습니다.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: '저장 실패', description: e?.message || '다시 시도해 주세요.' });
    } finally {
      setSaving(false);
    }
  };

  const handleReload = async () => {
    if (dirty && !confirm('저장하지 않은 변경 내용이 사라집니다. 학생 명단을 다시 불러올까요?')) return;
    setSelected(new Set());
    await onReload();
  };

  const toGradeForSummary = filters.toGrade !== 'all' && isStayingGrade(filters.toGrade as TransitionGrade) ? filters.toGrade : '';
  const bulkMaxClass = Number(classCounts[bulkGrade || ''] || 0) || 10;

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <PlacementToolbar
        filters={filters}
        onFilters={setFilters}
        maxClassForToGrade={Number(classCounts[filters.toGrade] || 0)}
        visibleCount={visible.length}
        totalCount={rows.length}
        onAutoNumber={handleAutoNumber}
        onDownload={() => downloadPlacementExcel(visible, targetYear, filters.fromGrade === 'all' ? '전체' : `현재${filters.fromGrade}학년`)}
        onTemplate={handleTemplate}
        onUpload={handleUpload}
        onReload={handleReload}
        onSave={handleSave}
        saving={saving}
        dirty={dirty}
      />

      {toGradeForSummary && (
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: Number(classCounts[toGradeForSummary] || 0) }, (_, i) => {
            const hc = headcounts.get(`${toGradeForSummary}-${i + 1}`);
            return (
              <span key={i} className="text-[11px] px-2 py-1 rounded-md border bg-white text-slate-700 whitespace-nowrap">
                <b className="text-slate-900">{i + 1}반</b> {hc?.total || 0}명 (남{hc?.male || 0}·여{hc?.female || 0})
              </span>
            );
          })}
          {Number(classCounts[toGradeForSummary] || 0) === 0 && (
            <span className="text-[11px] text-rose-700">[학급·담임] 탭에서 {toGradeForSummary}학년 학급 수를 먼저 정하세요.</span>
          )}
        </div>
      )}

      {selected.size > 0 && (
        <div className="flex items-center gap-1.5 rounded-lg border border-primary/30 bg-blue-50 px-2 py-1.5 overflow-x-auto overscroll-x-contain no-scrollbar">
          <span className="text-xs font-bold text-primary whitespace-nowrap shrink-0">선택 {selected.size}명</span>
          <select className={selCls} value={bulkGrade} onChange={(e) => setBulkGrade(e.target.value as TransitionGrade | '')} aria-label="일괄 학년">
            <option value="">학년 유지</option>
            {TRANSITION_GRADES.map((g) => (
              <option key={g} value={g}>{isStayingGrade(g) ? `${g}학년` : g}</option>
            ))}
          </select>
          <select className={selCls} value={bulkClass} onChange={(e) => setBulkClass(e.target.value)} aria-label="일괄 반">
            <option value="">반 유지</option>
            {Array.from({ length: bulkMaxClass }, (_, i) => String(i + 1)).map((c) => (
              <option key={c} value={c}>{c}반</option>
            ))}
          </select>
          <Button size="sm" className="h-9 text-xs font-bold shrink-0" onClick={() => applyBulk('assign')} disabled={!bulkGrade && !bulkClass}>
            적용
          </Button>
          <Button variant="outline" size="sm" className="h-9 text-xs font-bold shrink-0" onClick={() => applyBulk('keepClass')}>
            현재 반 그대로
          </Button>
          <Button variant="ghost" size="sm" className="h-9 text-xs shrink-0" onClick={() => setSelected(new Set())}>
            선택 해제
          </Button>
        </div>
      )}

      <PlacementTable
        rows={visible}
        classCounts={classCounts}
        dupNumKeys={dupNumKeys}
        selected={selected}
        onToggle={onToggle}
        onToggleAll={onToggleAll}
        onChange={onChange}
      />
      {roster && (
        <RosterImportDialog
          open
          onOpenChange={(v) => !v && setRoster(null)}
          fileName={roster.fileName}
          sheetCount={roster.sheetCount}
          entries={roster.entries}
          rows={rows}
          classCounts={classCounts}
          onApply={handleRosterApply}
        />
      )}

      <p className="text-[11px] text-slate-600 break-keep">
        ※ 6학년은 기본으로 &lsquo;졸업&rsquo;, 나머지는 학년+1로 표시됩니다. 반·번호를 정한 뒤 [초안 저장]을 눌러야 저장되며, 실제 학적은 [학년도 전환] 실행 전까지 바뀌지 않습니다. [템플릿](신학반 명부)에 반을 나눠 올리면 이전학적(현재 학년·반)과 이름으로 학생을 찾아 차년도 학년·반·번호를 채웁니다.
      </p>
    </div>
  );
}
