'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bus, CheckCheck, ChevronLeft, ChevronRight, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { KS_ATTENDANCE_LABELS, KS_ATTENDANCE_STYLES } from '@/lib/korean-school/constants';
import { formatYmdKo, todayYmd } from '@/lib/korean-school/format';
import { getClassDates, pickDefaultAttendanceDate } from '@/lib/korean-school/rules';
import { saveKoreanSchoolAttendance } from '@/lib/services/koreanSchoolClassService';
import type { KoreanSchoolAttendance, KoreanSchoolClass, KoreanSchoolStudent, KoreanSchoolTerm, KsAttendanceEntry, KsAttendanceStatus } from '@/lib/types/koreanSchool';
import { EmptyNote } from '../shared/SectionCard';
import { AttendanceSummaryTable } from './AttendanceSummaryTable';

const STATUSES: KsAttendanceStatus[] = ['present', 'absent', 'late', 'early'];

/** 한글학교 출석부: 수업일별 출결 입력 → 저장 시 스쿨버스 승차 정보에 반영 */
export function AttendanceTab({ term, cls, students, attendance, me }: {
  term: KoreanSchoolTerm;
  cls: KoreanSchoolClass;
  students: KoreanSchoolStudent[];
  attendance: KoreanSchoolAttendance[];
  me: string;
}) {
  const { toast } = useToast();
  const dates = useMemo(() => getClassDates(term, cls), [term, cls]);
  const [date, setDate] = useState(() => pickDefaultAttendanceDate(dates, todayYmd()));
  const [records, setRecords] = useState<Record<string, KsAttendanceEntry>>({});
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<'daily' | 'summary'>('daily');

  useEffect(() => {
    setDate((d) => (dates.includes(d) ? d : pickDefaultAttendanceDate(dates, todayYmd())));
  }, [dates]);

  const saved = useMemo(() => attendance.find((a) => a.classId === cls.id && a.date === date), [attendance, cls.id, date]);
  const savedKey = JSON.stringify(saved?.records || {});
  useEffect(() => {
    setRecords(JSON.parse(savedKey));
  }, [savedKey, date]);

  const statusOf = (id: string): KsAttendanceStatus => records[id]?.status || 'present';
  const setStatus = (id: string, status: KsAttendanceStatus) => setRecords((p) => ({ ...p, [id]: { ...(p[id] || {}), status } }));
  const setNote = (id: string, note: string) => setRecords((p) => ({ ...p, [id]: { status: p[id]?.status || 'present', note } }));
  const dirty = !saved || students.some((s) => statusOf(s.id) !== (saved.records?.[s.id]?.status || 'present') || (records[s.id]?.note || '') !== (saved.records?.[s.id]?.note || ''));
  const idx = dates.indexOf(date);
  const isFuture = date > todayYmd();
  const counts = STATUSES.map((st) => ({ st, n: students.filter((s) => statusOf(s.id) === st).length }));

  const save = async () => {
    setSaving(true);
    try {
      const full: Record<string, KsAttendanceEntry> = {};
      students.forEach((s) => { full[s.id] = { status: statusOf(s.id), ...(records[s.id]?.note?.trim() ? { note: records[s.id]!.note!.trim() } : {}) }; });
      const r = await saveKoreanSchoolAttendance({ termId: term.id, classId: cls.id, date, records: full, previous: saved?.records, students, updatedBy: me });
      toast({
        variant: r.busError ? 'destructive' : 'default',
        title: `${formatYmdKo(date)} 출석부를 저장했습니다`,
        description: r.busError ? `스쿨버스 반영 실패: ${r.busError}` : r.busSynced ? `스쿨버스 노선 ${r.busSynced}곳의 승차 정보에 반영했습니다.` : undefined,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  const statusButtons = (s: KoreanSchoolStudent) => (
    <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label={`${s.name} 출결`}>
      {STATUSES.map((st) => {
        const on = statusOf(s.id) === st;
        return (
          <button key={st} type="button" role="radio" aria-checked={on} onClick={() => setStatus(s.id, st)}
            className={`min-h-[40px] sm:min-h-[32px] px-2 rounded-md border text-xs font-bold whitespace-nowrap transition-colors ${on ? KS_ATTENDANCE_STYLES[st] + ' ring-1 ring-current' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}`}>
            {KS_ATTENDANCE_LABELS[st]}
          </button>
        );
      })}
    </div>
  );

  if (!dates.length) return <EmptyNote>수업일이 정해지지 않았습니다. 한글학교 담당자에게 연간계획(운영 기간·수업 요일) 입력을 요청해 주세요.</EmptyNote>;

  return (
    <div className="space-y-2">
      <div className="bg-white border border-slate-200 rounded-2xl p-2 sm:p-3 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
        <div className="flex items-center gap-1 min-w-0">
          <Button size="sm" variant="outline" className="h-9 w-9 p-0 shrink-0" disabled={idx <= 0} onClick={() => setDate(dates[idx - 1])} aria-label="이전 수업일"><ChevronLeft className="w-4 h-4" /></Button>
          <Select value={date} onValueChange={setDate}>
            <SelectTrigger className="h-9 flex-1 min-w-0 sm:w-[190px] text-sm font-bold"><SelectValue /></SelectTrigger>
            <SelectContent>{dates.map((d, i) => <SelectItem key={d} value={d}>{i + 1}회 · {formatYmdKo(d)}{attendance.some((a) => a.classId === cls.id && a.date === d) ? ' ✓' : ''}</SelectItem>)}</SelectContent>
          </Select>
          <Button size="sm" variant="outline" className="h-9 w-9 p-0 shrink-0" disabled={idx < 0 || idx >= dates.length - 1} onClick={() => setDate(dates[idx + 1])} aria-label="다음 수업일"><ChevronRight className="w-4 h-4" /></Button>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            {(['daily', 'summary'] as const).map((v) => (
              <button key={v} type="button" onClick={() => setView(v)} className={`px-2.5 min-h-[32px] rounded-md text-xs font-bold ${view === v ? 'bg-white shadow-2xs text-primary' : 'text-slate-600'}`}>{v === 'daily' ? '일별 입력' : '학기 누계'}</button>
            ))}
          </div>
          {view === 'daily' && (
            <>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setRecords({})}><CheckCheck className="w-3.5 h-3.5 mr-1" />모두 출석</Button>
              <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saving || !students.length || (!dirty && !!saved)}>
                {saving ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}{saved ? '고쳐 저장' : '저장'}
              </Button>
            </>
          )}
        </div>
      </div>

      {view === 'summary' ? (
        <AttendanceSummaryTable students={students} attendance={attendance.filter((a) => a.classId === cls.id)} dates={dates} />
      ) : !students.length ? (
        <EmptyNote>이 학급에 배정된 학생이 없습니다.</EmptyNote>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {counts.map(({ st, n }) => <span key={st} className={`px-2 py-0.5 rounded-full border font-bold whitespace-nowrap ${KS_ATTENDANCE_STYLES[st]}`}>{KS_ATTENDANCE_LABELS[st]} {n}</span>)}
            <span className={`ml-auto font-bold whitespace-nowrap ${saved ? 'text-emerald-700' : 'text-amber-800'}`}>{saved ? '저장됨' : '아직 저장 안 함'}</span>
            {isFuture && <span className="font-bold text-slate-600 whitespace-nowrap">미래 수업일 (미리 입력)</span>}
          </div>
          <p className="flex items-start gap-1 text-[11px] text-slate-600 break-keep"><Bus className="w-3.5 h-3.5 shrink-0 mt-px" />결석은 그날 토요 노선 전체, 조퇴는 귀가 노선에 &apos;안 탐&apos;으로 반영됩니다. 출석으로 되돌리면 다시 탑승 명단에 들어갑니다.</p>
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
            {students.map((s) => (
              <div key={s.id} className="p-2 sm:px-3 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                <div className="flex items-center gap-2 min-w-0 sm:w-[180px] shrink-0">
                  <span className="w-6 text-center text-xs font-bold text-slate-500 shrink-0">{s.number ?? '-'}</span>
                  <span className="font-extrabold text-slate-900 text-sm truncate">{s.name}</span>
                  {s.busUse && <Bus className="w-3.5 h-3.5 text-sky-600 shrink-0" aria-label="스쿨버스 이용" />}
                </div>
                <div className="sm:w-[300px] shrink-0">{statusButtons(s)}</div>
                <Input value={records[s.id]?.note || ''} onChange={(e) => setNote(s.id, e.target.value)} placeholder="사유·메모 (선택)" className="h-8 text-xs flex-1 min-w-0" />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
