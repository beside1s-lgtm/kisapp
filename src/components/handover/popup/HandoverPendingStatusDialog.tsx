'use client';

/**
 * 웹 로그인 시 학년 말 인계서 미제출 안내 팝업.
 * 업무·비품 인계서 각각의 제출 현황을 보여 주고, 아직 제출하지 않은 인계서로만 바로가기를 단다.
 * (이미 제출한 종류는 상위에서 null 로 넘어와 행·버튼 모두 나오지 않는다)
 */
import React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { BellRing, ClipboardList, Package, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HandoverPendingState } from '@/lib/services/handoverPendingStatusService';
import type { HandoverDeadlineInfo } from '@/lib/handover/handoverDeadline';

const STATE_LABEL: Record<HandoverPendingState, { text: string; cls: string }> = {
  draft: { text: '임시저장만 됨 · 제출 필요', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  rejected: { text: '반려됨 · 다시 제출', cls: 'bg-rose-100 text-rose-800 border-rose-300' },
  none: { text: '미제출', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  deadline?: string;
  deadlineInfo?: HandoverDeadlineInfo | null;
  duty: HandoverPendingState | null;
  fixture: HandoverPendingState | null;
  onOpenDuty: () => void;
  onOpenFixture: () => void;
}

function Row({
  icon,
  name,
  desc,
  state,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  name: string;
  desc: string;
  state: HandoverPendingState;
  actionLabel: string;
  onAction: () => void;
}) {
  const s = STATE_LABEL[state];
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50">
      <div className="flex items-start gap-2.5 flex-1 min-w-0">
        <div className="mt-0.5 shrink-0 text-primary">{icon}</div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-sm text-slate-900 break-keep">{name}</span>
            <Badge variant="outline" className={cn('text-[11px] font-semibold whitespace-nowrap', s.cls)}>
              {s.text}
            </Badge>
          </div>
          <p className="text-xs text-slate-600 mt-0.5 break-keep">{desc}</p>
        </div>
      </div>
      <Button size="sm" className="min-h-[44px] sm:min-h-9 shrink-0 gap-1" onClick={onAction}>
        {actionLabel}
        <ArrowRight className="w-3.5 h-3.5" />
      </Button>
    </div>
  );
}

export function HandoverPendingStatusDialog({
  open,
  onOpenChange,
  title,
  deadline,
  deadlineInfo,
  duty,
  fixture,
  onOpenDuty,
  onOpenFixture,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        className={cn(
          'w-[95vw] max-w-lg p-5 gap-4 rounded-2xl',
          deadlineInfo?.urgent && 'border-2 border-[#B01E23] ring-4 ring-rose-300/70'
        )}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="space-y-1.5 text-left">
          <Badge className="w-fit gap-1 text-xs">
            <BellRing className="w-3.5 h-3.5" />
            학년 말 인수인계
          </Badge>
          <DialogTitle className="text-base break-keep">{title || '아직 제출하지 않은 인계서가 있습니다'}</DialogTitle>
          <DialogDescription className="text-xs break-keep">
            아래 인계서를 작성해 [제출하기]까지 눌러야 제출이 완료됩니다.
            {deadline && (
              <span className={cn('block mt-1 font-semibold', deadlineInfo?.urgent ? 'text-[#B01E23]' : 'text-slate-700')}>
                제출 기한: {deadline}
                {deadlineInfo ? ` (${deadlineInfo.label})` : ''}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {duty && (
            <Row
              icon={<ClipboardList className="w-5 h-5" />}
              name="업무 인수인계서"
              desc="올해 맡은 업무를 차년도 담당자에게 넘기는 인계서"
              state={duty}
              actionLabel={duty === 'none' ? '작성하기' : '이어서 작성'}
              onAction={onOpenDuty}
            />
          )}
          {fixture && (
            <Row
              icon={<Package className="w-5 h-5" />}
              name="비품 인계서 (학급·특별실)"
              desc="맡은 학급·특별실의 비품 목록을 넘기는 인계서 · 업무 인수인계서와 별도로 제출"
              state={fixture}
              actionLabel="비품 인계서로"
              onAction={onOpenFixture}
            />
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => onOpenChange(false)}>
            닫기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
