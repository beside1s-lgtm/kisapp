'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Printer, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { DEFAULT_KS_EVAL_AREAS, KS_ACHIEVEMENT_LEVELS, KS_DIAGNOSTIC_LEVELS } from '@/lib/korean-school/constants';
import { todayYmd } from '@/lib/korean-school/format';
import { printReportCards } from '@/lib/korean-school/printing';
import { buildAttendanceSummaries, getClassDates } from '@/lib/korean-school/rules';
import { saveKoreanSchoolEvaluation } from '@/lib/services/koreanSchoolClassService';
import type { KoreanSchoolAttendance, KoreanSchoolClass, KoreanSchoolEvaluation, KoreanSchoolStudent, KoreanSchoolTerm, KsDiagnosticEntry, KsFinalEntry } from '@/lib/types/koreanSchool';
import { EmptyNote } from '../shared/SectionCard';

type Mode = 'diagnostic' | 'final';

/** 평가·통지표: 학기 초 진단평가, 학기 말 영역별 성취 수준·종합 의견, 통지표 인쇄 */
export function EvaluationTab({ term, cls, students, attendance, evaluation }: {
  term: KoreanSchoolTerm;
  cls: KoreanSchoolClass;
  students: KoreanSchoolStudent[];
  attendance: KoreanSchoolAttendance[];
  evaluation: KoreanSchoolEvaluation | null;
}) {
  const { toast } = useToast();
  const [mode, setMode] = useState<Mode>('diagnostic');
  const [diag, setDiag] = useState<Record<string, KsDiagnosticEntry>>({});
  const [final, setFinal] = useState<Record<string, KsFinalEntry>>({});
  const [saving, setSaving] = useState(false);
  const areas = term.evaluationAreas?.[cls.course] || DEFAULT_KS_EVAL_AREAS[cls.course] || [];
  const diagKey = JSON.stringify(evaluation?.diagnostic || {});
  const finalKey = JSON.stringify(evaluation?.final || {});

  useEffect(() => { setDiag(JSON.parse(diagKey)); }, [diagKey]);
  useEffect(() => { setFinal(JSON.parse(finalKey)); }, [finalKey]);

  const dirty = mode === 'diagnostic' ? JSON.stringify(diag) !== diagKey : JSON.stringify(final) !== finalKey;
  const summaries = useMemo(() => buildAttendanceSummaries(students.map((s) => s.id), attendance), [students, attendance]);

  const setD = (id: string, patch: Partial<KsDiagnosticEntry>) => setDiag((p) => ({ ...p, [id]: { ...(p[id] || {}), ...patch } }));
  const setArea = (id: string, area: string, level: string) => setFinal((p) => ({ ...p, [id]: { ...(p[id] || {}), areas: { ...(p[id]?.areas || {}), [area]: level } } }));
  const setComment = (id: string, comment: string) => setFinal((p) => ({ ...p, [id]: { ...(p[id] || {}), comment } }));

  const save = async () => {
    setSaving(true);
    try {
      await saveKoreanSchoolEvaluation(term.id, cls.id, mode, mode === 'diagnostic' ? diag : final);
      toast({ title: mode === 'diagnostic' ? '진단평가를 저장했습니다' : '평가 결과·통지표 의견을 저장했습니다' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  const print = () => {
    if (dirty) {
      toast({ variant: 'destructive', title: '먼저 저장해 주세요', description: '저장하지 않은 내용이 있습니다.' });
      return;
    }
    const ok = printReportCards({ term, cls, students, summaries, classDayCount: getClassDates(term, cls).length, diagnostic: evaluation?.diagnostic || {}, final: evaluation?.final || {}, areas, issueDate: todayYmd() });
    if (!ok) toast({ variant: 'destructive', title: '팝업이 막혔습니다', description: '브라우저에서 팝업을 허용해 주세요.' });
  };

  if (!students.length) return <EmptyNote>이 학급에 배정된 학생이 없습니다.</EmptyNote>;

  return (
    <div className="space-y-2">
      <div className="bg-white border border-slate-200 rounded-2xl p-2 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 w-full sm:w-auto">
          {(['diagnostic', 'final'] as Mode[]).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={`flex-1 sm:flex-none px-3 min-h-[36px] rounded-md text-xs font-bold whitespace-nowrap ${mode === m ? 'bg-white shadow-2xs text-primary' : 'text-slate-600'}`}>
              {m === 'diagnostic' ? '학기 초 진단평가' : '학기 말 평가·통지표'}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 justify-end">
          {mode === 'final' && <Button size="sm" variant="outline" className="h-9 text-xs" onClick={print}><Printer className="w-3.5 h-3.5 mr-1" />통지표 인쇄</Button>}
          <Button size="sm" className="h-9 text-xs" onClick={save} disabled={saving || !dirty}>
            {saving ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}저장
          </Button>
        </div>
      </div>

      {mode === 'final' && !areas.length && <p className="text-xs font-bold text-amber-800">이 강좌의 평가 영역이 없습니다. 한글학교 담당자에게 평가 영역 설정을 요청해 주세요.</p>}

      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
        {students.map((s) => (
          <div key={s.id} className="p-2.5 sm:px-3 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-6 text-center text-xs font-bold text-slate-500">{s.number ?? '-'}</span>
              <span className="font-extrabold text-sm text-slate-900">{s.name}</span>
              <span className="text-[11px] text-slate-500">출석 {summaries[s.id]?.present ?? 0} · 결석 {summaries[s.id]?.absent ?? 0}</span>
            </div>
            {mode === 'diagnostic' ? (
              <div className="flex flex-col sm:flex-row gap-1.5 sm:items-center sm:pl-8">
                <Input value={diag[s.id]?.score || ''} onChange={(e) => setD(s.id, { score: e.target.value })} placeholder="점수" inputMode="decimal" className="h-8 text-xs sm:w-[90px]" aria-label={`${s.name} 진단평가 점수`} />
                <div className="flex gap-1">
                  {KS_DIAGNOSTIC_LEVELS.map((lv) => (
                    <button key={lv} type="button" onClick={() => setD(s.id, { level: diag[s.id]?.level === lv ? '' : lv })} aria-pressed={diag[s.id]?.level === lv}
                      className={`min-w-[44px] min-h-[36px] sm:min-h-[32px] rounded-md border text-xs font-bold ${diag[s.id]?.level === lv ? 'bg-primary text-white border-primary' : 'bg-white text-slate-600 border-slate-300'}`}>{lv}</button>
                  ))}
                </div>
                <Input value={diag[s.id]?.memo || ''} onChange={(e) => setD(s.id, { memo: e.target.value })} placeholder="진단 메모 (예: 받침 읽기 어려움)" className="h-8 text-xs flex-1 min-w-0" />
              </div>
            ) : (
              <div className="space-y-1.5 sm:pl-8">
                {areas.map((area) => (
                  <div key={area} className="flex flex-col sm:flex-row sm:items-center gap-1">
                    <span className="text-xs font-bold text-slate-700 sm:w-[90px] shrink-0">{area}</span>
                    <div className="grid grid-cols-4 gap-1 sm:flex">
                      {KS_ACHIEVEMENT_LEVELS.map((lv) => {
                        const on = final[s.id]?.areas?.[area] === lv;
                        return (
                          <button key={lv} type="button" onClick={() => setArea(s.id, area, on ? '' : lv)} aria-pressed={on}
                            className={`px-2 min-h-[36px] sm:min-h-[30px] rounded-md border text-[11px] font-bold whitespace-nowrap ${on ? 'bg-primary text-white border-primary' : 'bg-white text-slate-600 border-slate-300'}`}>{lv}</button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <Textarea value={final[s.id]?.comment || ''} onChange={(e) => setComment(s.id, e.target.value)} rows={2} placeholder="통지표 종합 의견" className="text-xs" aria-label={`${s.name} 종합 의견`} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
