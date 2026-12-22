'use client';

import React from 'react';
import { Pencil, Printer, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { koreanPeriod } from '@/lib/bus-guidance/logic';
import type { BusGuidanceRequest } from '@/lib/bus-guidance/types';
import { cn } from '@/lib/utils';

/** 이 학생에게 발급한 지도요청서 목록 — 다시 출력·고치기·취소 */
export function GuidanceHistory({
  list,
  canManage,
  onPrint,
  onEdit,
  onCancel,
}: {
  list: BusGuidanceRequest[];
  canManage: (r: BusGuidanceRequest) => boolean;
  onPrint: (r: BusGuidanceRequest) => void;
  onEdit: (r: BusGuidanceRequest) => void;
  onCancel: (r: BusGuidanceRequest) => void;
}) {
  if (!list.length) return <p className="text-xs text-slate-600">이 학생에게 발급한 지도요청서가 없습니다.</p>;
  return (
    <ul className="space-y-1.5">
      {list.map((r) => {
        const cancelled = r.status === 'cancelled';
        return (
          <li key={r.id} className={cn('flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5', cancelled ? 'bg-slate-50' : 'bg-white')}>
            <div className="min-w-0 flex-1 text-xs text-slate-700">
              <p className={cn('text-sm font-bold text-slate-900', cancelled && 'line-through text-slate-500')}>
                {r.round}차 · {koreanPeriod(r.incidentStart, r.incidentEnd)}
              </p>
              <p className="break-keep">
                {cancelled ? '취소됨 · 감점에서 제외' : `발행 ${r.issuedOn}`} · 작성 {r.createdByName || r.createdBy}
              </p>
            </div>
            {!cancelled && (
              <div className="flex shrink-0 gap-1">
                <Button type="button" variant="outline" className="h-11 px-3" onClick={() => onPrint(r)}>
                  <Printer className="mr-1 h-4 w-4" /> 출력
                </Button>
                {canManage(r) && (
                  <>
                    <Button type="button" variant="outline" className="h-11 px-3" onClick={() => onEdit(r)}>
                      <Pencil className="mr-1 h-4 w-4" /> 수정
                    </Button>
                    <Button type="button" variant="ghost" className="h-11 px-3 text-destructive" onClick={() => onCancel(r)}>
                      <XCircle className="mr-1 h-4 w-4" /> 발급 취소
                    </Button>
                  </>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
