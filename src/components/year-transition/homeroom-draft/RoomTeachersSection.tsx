'use client';

import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchableUserSelect } from '@/components/settings-modal';
import { cn } from '@/lib/utils';
import { FACILITY_SOURCE_LABEL, type NextFacilityTeacher } from '@/lib/year-transition/facilityPlan';
import type { FacilityLite } from '@/lib/year-transition/types';
import type { FacultyOption } from '../org-draft/EmailChips';

type Props = {
  /** 교실을 뺀 활성 시설 */
  rooms: FacilityLite[];
  plan: Map<string, NextFacilityTeacher>;
  faculty: FacultyOption[];
  nameOf: (email: string) => string;
  leaving: Set<string>;
  /** email = '' 담당 없음, null = 자동으로 되돌림 */
  onAssign: (facilityId: string, email: string | null) => void;
};

/** 특별실·공용 시설 차년도 담당 (자동 배정 결과 + 직접 지정) */
export function RoomTeachersSection({ rooms, plan, faculty, nameOf, leaving, onAssign }: Props) {
  if (rooms.length === 0) return null;
  return (
    <section className="rounded-xl border bg-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 bg-slate-100">
        <h3 className="text-sm font-extrabold text-slate-900 whitespace-nowrap">특별실 차년도 담당 ({rooms.length})</h3>
        <span className="text-xs text-slate-600 break-keep">교과전담 기준으로 자동 배정됩니다. 다르게 맡길 곳만 직접 고르세요.</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-2.5">
        {rooms.map((f) => {
          const p = plan.get(f.id);
          const manual = p?.source === 'manual';
          const email = p?.email || '';
          const missing = !p || (p.source === 'none' && (!!f.teacherEmail || !!f.teacherName));
          const warn = !!email && leaving.has(email);
          const label = p?.source ? FACILITY_SOURCE_LABEL[p.source] : '';
          return (
            <div
              key={f.id}
              className={cn(
                'rounded-lg border px-2.5 py-2 space-y-1',
                missing ? 'border-rose-200 bg-rose-50/40' : warn ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white',
              )}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm font-extrabold text-slate-900 truncate">{f.fullName}</span>
                <span className="text-[11px] text-slate-600 whitespace-nowrap ml-auto">올해 {f.teacherEmail ? nameOf(f.teacherEmail) : f.teacherName || '-'}</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="flex-1 min-w-0">
                  <SearchableUserSelect
                    users={faculty}
                    value={email}
                    onSelect={(v) => onAssign(f.id, v || '')}
                    allowUnassign
                    unassignLabel="담당 없음"
                    placeholder={p?.name || '미정'}
                    triggerClassName={cn('h-9 w-full text-xs bg-white', manual && 'border-primary')}
                  />
                </div>
                {manual && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9 w-9 p-0 shrink-0 text-slate-500"
                    onClick={() => onAssign(f.id, null)}
                    title="자동 배정으로 되돌리기"
                    aria-label={`${f.fullName} 자동 배정으로 되돌리기`}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </Button>
                )}
              </div>
              <p className={cn('text-[11px] break-keep', missing ? 'text-rose-700 font-bold' : 'text-slate-600')}>
                {[label, p?.note, warn ? '올해 떠나는 교원' : ''].filter(Boolean).join(' · ') || '담당 없음'}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
