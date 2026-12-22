'use client';

import { useEffect, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { classLabel, isClassKey, roomFloor } from '@/lib/year-transition/roomLayout';

type Props = {
  roomId: string;
  /** 이 방의 지금 쓰임 (편집 중인 배치 기준) */
  value: string;
  classes: string[];
  unplaced: string[];
  swapping: boolean;
  onPickClass: (key: string) => void;
  onSetUse: (use: string) => void;
  onToggleSwap: () => void;
};

/** 고른 방의 쓰임 바꾸기: 학급 지정, 다른 방과 맞바꾸기, 학급이 아닌 쓰임 */
export function RoomEditPanel({ roomId, value, classes, unplaced, swapping, onPickClass, onSetUse, onToggleSwap }: Props) {
  const [text, setText] = useState('');
  useEffect(() => setText(isClassKey(value) ? '' : value), [roomId, value]);
  const waiting = new Set(unplaced);

  return (
    <section className="rounded-xl border border-primary bg-card p-3 space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-extrabold text-slate-900 mr-auto">
          {roomFloor(roomId)} · {isClassKey(value) ? classLabel(value) : value || '빈 교실'}
        </h3>
        <Button variant={swapping ? 'default' : 'outline'} size="sm" className="min-h-[44px] sm:min-h-[36px] gap-1 text-xs font-bold" onClick={onToggleSwap}>
          <ArrowLeftRight className="w-3.5 h-3.5" /> {swapping ? '맞바꿀 방을 누르세요 (취소)' : '다른 방과 맞바꾸기'}
        </Button>
      </div>
      <div>
        <p className="text-xs text-slate-600 mb-1 break-keep">이 방에 둘 학급을 고르세요. 이미 다른 방에 있는 학급이면 두 방이 서로 바뀝니다. 붉은 글자는 아직 교실이 없는 학급입니다.</p>
        <div className="flex flex-wrap gap-1">
          {classes.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onPickClass(k)}
              aria-pressed={value === k}
              className={cn(
                'min-h-[44px] min-w-[44px] sm:min-h-[36px] rounded-md border px-2 text-sm font-bold',
                value === k ? 'bg-primary text-white border-primary' : waiting.has(k) ? 'border-destructive text-destructive bg-rose-50' : 'bg-white text-slate-700 hover:bg-slate-50',
              )}
            >
              {k}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-1.5 max-w-md">
        <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={20} placeholder="학급이 아닌 쓰임 (예: 상담실)" aria-label="학급이 아닌 쓰임" className="flex-1 min-w-0 h-11 sm:h-9 text-sm" />
        <Button variant="outline" size="sm" className="h-11 sm:h-9 shrink-0 text-xs font-bold" disabled={!text.trim() || text.trim() === value || isClassKey(text.trim())} onClick={() => onSetUse(text)}>
          적용
        </Button>
        <Button variant="outline" size="sm" className="h-11 sm:h-9 shrink-0 text-xs font-bold" disabled={!value} onClick={() => onSetUse('')}>
          비우기
        </Button>
      </div>
    </section>
  );
}
