'use client';

import { useState } from 'react';
import { Loader2, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { unassignStudentFromAllRoutes } from '@/lib/kisbus/assignments';
import type { DayOfWeek } from '@/lib/kisbus/types';
import { useTranslation } from '@/hooks/use-translation';

export interface BusUnassignTarget {
  studentId: string;
  studentName: string;
  dayOfWeek: DayOfWeek;
  dayLabel: string;
  routeId: string;
  busNo: string;
}

/**
 * "하교 버스 탑승 해제" 확인 모달.
 *
 * teacher/homeroom/page.tsx의 Dialog(busUnassignTarget) 블록을 그대로
 * 옮긴 것으로, 이 다이얼로그가 다루는 상태(target)는 부모에 남아 있고,
 * 해제 처리 자체는 이 다이얼로그 안에서만 쓰이는 완전히 독립적인 동작이라
 * 로딩 상태(isUnassigning)와 함께 그대로 이 컴포넌트로 옮겼다
 * (동작 변경 없음 — 기존에 부모에 있던 isBusUnassigning 상태와 onClick
 * 핸들러 로직을 텍스트 그대로 이전).
 */
export interface BusUnassignConfirmDialogProps {
  target: BusUnassignTarget | null;
  onClose: () => void;
}

export function BusUnassignConfirmDialog({ target, onClose }: BusUnassignConfirmDialogProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [isUnassigning, setIsUnassigning] = useState(false);

  const handleConfirm = async () => {
    if (!target) return;
    setIsUnassigning(true);
    try {
      await unassignStudentFromAllRoutes(
        target.studentId,
        ['Afternoon'],
        target.dayOfWeek
      );
      toast({
        title: t('c.teacher.homeroom.BusUnassignConfirmDialog.1'),
        description: t('c.teacher.homeroom.BusUnassignConfirmDialog.2', { studentName: target.studentName, dayLabel: target.dayLabel, busNo: target.busNo }),
      });
      onClose();
    } catch (err) {
      console.error('[BusUnassign]', err);
      toast({
        title: t('c.teacher.homeroom.BusUnassignConfirmDialog.3'),
        description: t('c.teacher.homeroom.BusUnassignConfirmDialog.4'),
        variant: 'destructive',
      });
    } finally {
      setIsUnassigning(false);
    }
  };

  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-[420px] w-[95vw] rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <LogOut className="h-4 w-4 text-red-500 shrink-0" />
            {t('c.teacher.homeroom.BusUnassignConfirmDialog.5')}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 pt-1">
            {target && (
              <>
                <span className="font-semibold text-slate-700">{target.studentName}</span> {' '}{t('c.teacher.homeroom.BusUnassignConfirmDialog.6', { v: ' ' })}
                <span className="font-semibold text-blue-700">{t('c.teacher.homeroom.BusUnassignConfirmDialog.10', { dayLabel: target.dayLabel })}</span> {' '}{t('c.teacher.homeroom.BusUnassignConfirmDialog.7')}
                <span className="font-semibold">{target.busNo}</span>{t('c.teacher.homeroom.BusUnassignConfirmDialog.8')}
                <br />
                {t('c.teacher.homeroom.BusUnassignConfirmDialog.9')}
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="pt-2 border-t flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-8 text-xs font-medium"
            disabled={isUnassigning}
          >
            {t('c.teacher.homeroom.BusUnassignConfirmDialog.11')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={isUnassigning}
            className="h-8 text-xs font-bold"
            onClick={handleConfirm}
          >
            {isUnassigning ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
            {t('c.teacher.homeroom.BusUnassignConfirmDialog.12')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
