'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarRange, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { KS_WEEKDAY_LABELS } from '@/lib/korean-school/constants';
import { formatYmdShort } from '@/lib/korean-school/format';
import { generateTermClassDates } from '@/lib/korean-school/rules';
import { updateKoreanSchoolTerm } from '@/lib/services/koreanSchoolService';
import type { KoreanSchoolTerm, KsDateItem } from '@/lib/types/koreanSchool';
import { DateItemsEditor } from '../../shared/DateItemsEditor';
import { SectionCard } from '../../shared/SectionCard';

/** 연간계획: 운영 기간 · 수업 요일·시간 · 휴업일 · 행사 */
export function AnnualPlanCard({ term }: { term: KoreanSchoolTerm }) {
  const { toast } = useToast();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [weekday, setWeekday] = useState('6');
  const [time, setTime] = useState('');
  const [holidays, setHolidays] = useState<KsDateItem[]>([]);
  const [events, setEvents] = useState<KsDateItem[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const sourceKey = JSON.stringify([term.id, term.operationStart, term.operationEnd, term.classWeekday, term.classTime, term.holidays, term.events]);
  useEffect(() => {
    setStart(term.operationStart || '');
    setEnd(term.operationEnd || '');
    setWeekday(String(term.classWeekday ?? 6));
    setTime(term.classTime || '');
    setHolidays(term.holidays || []);
    setEvents(term.events || []);
    setError('');
  }, [sourceKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const preview = useMemo(
    () => generateTermClassDates({ operationStart: start || null, operationEnd: end || null, classWeekday: parseInt(weekday, 10), holidays }),
    [start, end, weekday, holidays],
  );

  const save = async () => {
    if (start && end && start > end) {
      setError('운영 종료일은 시작일보다 뒤여야 합니다.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await updateKoreanSchoolTerm(term.id, {
        operationStart: start || null,
        operationEnd: end || null,
        classWeekday: parseInt(weekday, 10),
        classTime: time.trim(),
        holidays,
        events,
      });
      toast({ title: '연간계획을 저장했습니다', description: `기본 수업일 ${preview.length}일` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="연간계획"
      icon={<CalendarRange className="w-4 h-4" />}
      description="운영 기간 중 수업 요일에서 휴업일을 뺀 날이 기본 수업일이 됩니다. 학급마다 수업일을 따로 정할 수도 있습니다."
      actions={
        <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}저장
        </Button>
      }
    >
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="space-y-1">
          <Label htmlFor="ks-op-start" className="text-xs font-bold">운영 시작일</Label>
          <Input id="ks-op-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-9 text-sm" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ks-op-end" className="text-xs font-bold">운영 종료일</Label>
          <Input id="ks-op-end" type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} className={`h-9 text-sm ${error ? 'border-destructive' : ''}`} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs font-bold">수업 요일</Label>
          <Select value={weekday} onValueChange={setWeekday}>
            <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>{KS_WEEKDAY_LABELS.map((w, i) => <SelectItem key={w} value={String(i)}>{w}요일</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="ks-op-time" className="text-xs font-bold">수업 시간</Label>
          <Input id="ks-op-time" value={time} onChange={(e) => setTime(e.target.value)} placeholder="예: 09:00~12:00" className="h-9 text-sm" />
        </div>
      </div>
      {error && <p className="text-xs font-bold text-destructive" role="alert">{error}</p>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs font-bold">휴업일 (수업 없음)</Label>
          <DateItemsEditor items={holidays} onChange={setHolidays} namePlaceholder="예: 뗏 연휴" emptyText="등록한 휴업일이 없습니다." />
        </div>
        <div className="space-y-1">
          <Label className="text-xs font-bold">행사</Label>
          <DateItemsEditor items={events} onChange={setEvents} namePlaceholder="예: 입학식, 한글날 행사, 수료식" emptyText="등록한 행사가 없습니다." />
        </div>
      </div>
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1.5">
        <div className="text-xs font-bold text-slate-800">기본 수업일 {preview.length}일 (저장 전 미리보기)</div>
        {preview.length ? (
          <div className="flex flex-wrap gap-1">
            {preview.map((d) => {
              const ev = events.find((e) => e.date === d);
              return (
                <span key={d} className={`text-[11px] font-bold rounded-md px-1.5 py-0.5 border whitespace-nowrap ${ev ? 'bg-amber-50 text-amber-900 border-amber-300' : 'bg-white text-slate-800 border-slate-300'}`} title={ev?.name}>
                  {formatYmdShort(d)}{ev ? ` ${ev.name}` : ''}
                </span>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-600">운영 시작일과 종료일을 넣으면 수업일이 계산됩니다.</p>
        )}
      </div>
    </SectionCard>
  );
}
