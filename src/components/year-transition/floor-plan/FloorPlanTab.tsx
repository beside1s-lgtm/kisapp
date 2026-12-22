'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { OrgStructure } from '@/lib/types';
import { saveRoomLayout } from '@/lib/services/roomLayoutService';
import { classKeysOf } from '@/lib/year-transition/checklist';
import { FLOORS } from '@/lib/year-transition/floorPlan';
import {
  assignRoom, classLabel, currentClassKeys, defaultRoomUse, isClassKey, strayRooms, swapGrades, swapRooms, unplacedClasses,
  type RoomLayoutDoc, type RoomUse,
} from '@/lib/year-transition/roomLayout';
import { SCHOOL_GRADES, type FacilityLite, type YearTransitionDraft } from '@/lib/year-transition/types';
import { FloorMap, type RoomView } from './FloorMap';
import { RoomEditPanel } from './RoomEditPanel';

type Props = {
  sourceYear: number;
  targetYear: number;
  facilities: FacilityLite[] | null;
  layout: RoomLayoutDoc | null;
  layoutState: 'loading' | 'ready' | 'error';
  prevRooms: RoomUse | null;
  homeroom: YearTransitionDraft;
  currentOrg: Partial<OrgStructure> | null;
  nameOf: (email: string) => string;
  userEmail: string;
  onDirtyChange: (dirty: boolean) => void;
};

type Mode = 'next' | 'current';
type Uses = Record<Mode, RoomUse>;

/** [교실 배치] 탭: 건물 도면 위에서 올해·차년도 교실 배치를 정한다 (전환 전까지 실제 시설 자료는 바뀌지 않음) */
export function FloorPlanTab(p: Props) {
  const { toast } = useToast();
  const [mode, setMode] = useState<Mode>('next');
  const [edited, setEdited] = useState<Uses | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [g1, setG1] = useState('3');
  const [g2, setG2] = useState('6');
  const [saving, setSaving] = useState(false);

  const classes = useMemo(
    () => ({ next: classKeysOf(p.homeroom), current: currentClassKeys(p.facilities || []) }),
    [p.homeroom, p.facilities],
  );
  const base = useMemo<Uses>(
    () =>
      p.layout
        ? { current: p.layout.current, next: p.layout.next }
        : { current: p.prevRooms || defaultRoomUse(classes.current), next: defaultRoomUse(classes.next) },
    [p.layout, p.prevRooms, classes],
  );
  const uses = edited || base;
  const use = uses[mode];
  const dirty = !!edited;

  const { onDirtyChange } = p;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const change = (next: RoomUse) => setEdited({ ...uses, [mode]: next });
  const missing = { next: unplacedClasses(uses.next, classes.next), current: unplacedClasses(uses.current, classes.current) };
  const stray = new Set(strayRooms(use, classes[mode]).map((s) => s.roomId));

  const teacherOf = (key: string) => {
    const email = mode === 'next' ? p.homeroom.homerooms?.[key] : p.currentOrg?.homerooms?.[key];
    return email ? p.nameOf(email) : '';
  };
  const viewOf = (id: string): RoomView => {
    const v = use[id] || '';
    const now = uses.current[id] || '';
    const moved = mode === 'next' && now !== v;
    const note = moved && isClassKey(now) ? `올해 ${now}` : undefined;
    if (!v) return { title: '빈 교실', note, tone: 'empty' };
    if (!isClassKey(v)) return { title: v.replace(' ', '\n'), note, tone: 'other' };
    if (stray.has(id)) return { title: v, sub: '없는 학급', tone: 'error' };
    return { title: v, sub: teacherOf(v), note, tone: moved ? 'changed' : 'class' };
  };

  const select = (id: string) => {
    if (swapping && selected) {
      if (id !== selected) change(swapRooms(use, selected, id));
      setSwapping(false);
      return;
    }
    setSelected((cur) => (cur === id ? null : id));
  };
  const pickClass = (key: string) => {
    if (!selected || use[selected] === key) return;
    const at = Object.keys(use).find((id) => use[id] === key);
    change(at ? swapRooms(use, selected, at) : assignRoom(use, selected, key));
  };
  const save = async () => {
    setSaving(true);
    try {
      await saveRoomLayout(p.targetYear, uses.current, uses.next, p.userEmail);
      setEdited(null);
      toast({ title: '교실 배치를 저장했습니다.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다.', description: e?.message });
    } finally {
      setSaving(false);
    }
  };

  if (p.layoutState === 'error') {
    return <p className="py-12 text-center text-sm text-destructive">교실 배치를 불러오지 못했습니다. 페이지를 새로고침해 주세요.</p>;
  }
  if (p.layoutState === 'loading' || !p.facilities) {
    return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  const selectCls = 'h-11 sm:h-9 rounded-md border bg-white px-2 text-sm font-bold';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border overflow-hidden shrink-0" role="group" aria-label="볼 학년도">
          {(['next', 'current'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m);
                setSelected(null);
                setSwapping(false);
              }}
              className={cn('min-h-[44px] sm:min-h-[36px] px-3 text-sm font-bold whitespace-nowrap', mode === m ? 'bg-primary text-white' : 'bg-white text-slate-700')}
            >
              {m === 'next' ? `${p.targetYear} 배치` : `${p.sourceYear} 배치`}
              {missing[m].length > 0 && <span className="ml-1 rounded-full bg-destructive text-white text-[10px] px-1.5">{missing[m].length}</span>}
            </button>
          ))}
        </div>
        {mode === 'next' && (
          <div className="flex items-center gap-1">
            <select value={g1} onChange={(e) => setG1(e.target.value)} className={selectCls} aria-label="맞바꿀 첫 학년">
              {SCHOOL_GRADES.map((g) => <option key={g} value={g}>{g}학년</option>)}
            </select>
            <ArrowLeftRight className="w-4 h-4 text-slate-500 shrink-0" />
            <select value={g2} onChange={(e) => setG2(e.target.value)} className={selectCls} aria-label="맞바꿀 둘째 학년">
              {SCHOOL_GRADES.map((g) => <option key={g} value={g}>{g}학년</option>)}
            </select>
            <Button variant="outline" size="sm" className="h-11 sm:h-9 text-xs font-bold shrink-0" disabled={g1 === g2} onClick={() => change(swapGrades(use, g1, g2))}>
              학년 맞바꾸기
            </Button>
          </div>
        )}
        <div className="flex items-center gap-1.5 ml-auto">
          {dirty && (
            <Button variant="outline" size="sm" className="h-11 sm:h-9 text-xs font-bold" disabled={saving} onClick={() => setEdited(null)}>
              변경 취소
            </Button>
          )}
          <Button size="sm" className="h-11 sm:h-9 gap-1 text-xs font-bold" disabled={saving || (!dirty && !!p.layout)} onClick={save}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} 저장
          </Button>
        </div>
      </div>

      <p className="text-xs text-slate-600 break-keep">
        {mode === 'next'
          ? '방을 누르면 내년에 쓸 학급을 바꿀 수 있습니다. 노란 방은 올해와 달라지는 곳, 회색은 중등·공용 공간(위치 참고용)입니다.'
          : '올해 실제로 쓰는 교실을 맞춰 두면, 전환할 때 비품 목록과 안전점검 기록이 방을 따라갑니다.'}
        {!p.layout && ' 아직 저장 전이며, 배치도 그림의 자리를 시작값으로 보여 드립니다.'}
      </p>
      {missing[mode].length > 0 && (
        <p className="rounded-lg border border-destructive bg-rose-50 px-3 py-2 text-sm font-bold text-destructive break-keep">
          교실이 없는 학급: {missing[mode].map(classLabel).join(', ')}
        </p>
      )}
      {selected && (
        <RoomEditPanel
          roomId={selected}
          value={use[selected] || ''}
          classes={classes[mode]}
          unplaced={missing[mode]}
          swapping={swapping}
          onPickClass={pickClass}
          onSetUse={(v) => change(assignRoom(use, selected, v))}
          onToggleSwap={() => setSwapping((s) => !s)}
        />
      )}
      {FLOORS.map((f) => (
        <section key={f.id} className="rounded-xl border bg-card overflow-hidden">
          <h3 className="px-3 py-2 bg-slate-100 text-sm font-extrabold text-slate-900">본관 {f.label}</h3>
          <div className="p-2">
            <FloorMap floor={f} viewOf={viewOf} selectedId={selected} onSelect={select} />
          </div>
        </section>
      ))}
    </div>
  );
}
