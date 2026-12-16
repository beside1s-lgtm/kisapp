'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { formatYmdShort } from '@/lib/korean-school/format';
import { generateTermClassDates } from '@/lib/korean-school/rules';
import { saveKoreanSchoolClass } from '@/lib/services/koreanSchoolService';
import type { KoreanSchoolClass, KoreanSchoolTerm } from '@/lib/types/koreanSchool';

/** 학급별 수업일 지정: 기본 수업일 중 빼거나 다른 날을 더한다 */
export function ClassDatesDialog({ term, cls, open, onOpenChange }: { term: KoreanSchoolTerm; cls: KoreanSchoolClass | null; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { toast } = useToast();
  const defaults = useMemo(() => generateTermClassDates(term), [term]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [extra, setExtra] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !cls) return;
    setSelected(new Set(cls.classDates?.length ? cls.classDates : defaults));
    setExtra('');
  }, [open, cls?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = useMemo(() => Array.from(new Set([...defaults, ...selected])).sort(), [defaults, selected]);
  const toggle = (d: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(d)) next.delete(d); else next.add(d);
    return next;
  });

  const save = async (useDefault: boolean) => {
    if (!cls) return;
    setSaving(true);
    try {
      const dates = Array.from(selected).sort();
      const same = dates.length === defaults.length && dates.every((d, i) => d === defaults[i]);
      await saveKoreanSchoolClass(term.id, { id: cls.id, classDates: useDefault || same ? null : dates });
      toast({ title: `${cls.name} 수업일을 저장했습니다`, description: useDefault || same ? '학기 기본 수업일을 따릅니다.' : `수업일 ${dates.length}일` });
      onOpenChange(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{cls?.name} 수업일</DialogTitle>
          <DialogDescription>날짜를 눌러 넣거나 뺍니다. 선택한 날짜만 담임 출석부에 나타납니다. (선택 {selected.size}일)</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-1">
          {all.map((d) => {
            const on = selected.has(d);
            return (
              <button key={d} type="button" onClick={() => toggle(d)} aria-pressed={on}
                className={`min-h-[36px] px-2 rounded-md border text-xs font-bold whitespace-nowrap ${on ? 'bg-primary text-white border-primary' : 'bg-white text-slate-500 border-slate-300 line-through'}`}>
                {formatYmdShort(d)}{!defaults.includes(d) ? ' +' : ''}
              </button>
            );
          })}
          {!all.length && <p className="text-xs text-slate-600">연간계획에 운영 기간을 먼저 넣어 주세요.</p>}
        </div>
        <div className="flex gap-1.5">
          <Input type="date" value={extra} onChange={(e) => setExtra(e.target.value)} className="h-8 text-xs flex-1 min-w-0" />
          <Button type="button" size="sm" variant="outline" className="h-8 shrink-0" disabled={!extra} onClick={() => { setSelected((p) => new Set(p).add(extra)); setExtra(''); }}>
            <Plus className="w-3.5 h-3.5 mr-0.5" />보강일 추가
          </Button>
        </div>
        <DialogFooter className="gap-1.5">
          <Button variant="outline" onClick={() => save(true)} disabled={saving}>학기 기본 일정 사용</Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>취소</Button>
          <Button onClick={() => save(false)} disabled={saving}>{saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}저장</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
