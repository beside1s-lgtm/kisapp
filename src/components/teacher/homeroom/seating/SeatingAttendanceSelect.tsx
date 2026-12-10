'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ToastAction } from '@/components/ui/toast';
import { requestStudentTransfer, cancelStudentTransfer } from '@/lib/services/studentTransferService';
import {
  onHomeroomAttendanceUpdate,
  saveHomeroomAttendanceAndSync,
  normalizeGradeClassKey,
  type HomeroomAttendanceRecord,
  type HomeroomAttendanceStatus,
} from '@/lib/services/homeroomAttendanceSync';

const STATUS_LABEL: Record<HomeroomAttendanceStatus, string> = {
  ATTEND: '출석',
  ABSENT: '결석',
  EARLY_LEAVE: '조퇴',
  INDIVIDUAL_DISMISSAL: '개별하교',
};

interface SeatingAttendanceSelectProps {
  classKey: string;
  /** 출석부 기록에 사용하는 학생 키 (studentId || id) */
  studentId: string;
  /** 통합학생계정 문서 ID (기록 매칭 보조) */
  masterId?: string;
  studentName: string;
  userEmail?: string;
  /** '전출' 확정 후 호출 (좌석 비우기·팝업 닫기 등) */
  onTransferred?: () => void;
}

/** 드롭다운의 '전출' 항목 값 (출결 상태가 아니라 확인 팝업을 여는 동작) */
const TRANSFER_VALUE = '__TRANSFER__';

/**
 * 자리배치도 학생 관리 팝업 전용 — 오늘 출결(출석/결석/조퇴/개별하교) 드롭다운.
 * 담임 출석부(homeroom_daily_attendance) 저장과 동시에
 * 스쿨버스 '오늘 안 탐'(notBoarding) 및 방과후 출석부가 자동 동기화된다.
 */
export const SeatingAttendanceSelect: React.FC<SeatingAttendanceSelectProps> = ({
  classKey,
  studentId,
  masterId,
  studentName,
  userEmail,
  onTransferred,
}) => {
  const { toast } = useToast();
  const today = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const gradeClass = useMemo(() => normalizeGradeClassKey(classKey), [classKey]);
  const [records, setRecords] = useState<HomeroomAttendanceRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferring, setTransferring] = useState(false);

  const handleConfirmTransfer = async (e: React.MouseEvent) => {
    e.preventDefault(); // 처리 끝날 때까지 팝업 유지 (중복 클릭 방지)
    if (transferring) return;
    if (!masterId) {
      toast({ variant: 'destructive', title: '전출 처리 불가', description: '통합 학생 계정이 연결되지 않은 학생입니다. 학생 계정 관리에서 처리해 주세요.' });
      setTransferOpen(false);
      return;
    }
    setTransferring(true);
    try {
      const res = await requestStudentTransfer({ masterId, studentName, gradeClass, requesterEmail: userEmail });
      if (!res.success) {
        toast({ variant: 'destructive', title: '전출 처리 실패', description: res.error || '저장 중 오류가 발생했습니다.' });
        return;
      }
      toast({
        title: '전출 처리 요청 완료',
        description:
          res.notified > 0
            ? `${studentName} 학생을 학급 명단에서 뺐고, 학적 담당자 ${res.notified}명에게 처리 요청을 보냈습니다.`
            : `${studentName} 학생을 학급 명단에서 뺐습니다. 담당자에게 요청을 보내지 못했으니 학적 담당자에게 직접 알려 주세요.`,
        action: (
          <ToastAction
            altText="전출 되돌리기"
            onClick={async () => {
              const undo = await cancelStudentTransfer(masterId, userEmail);
              toast(
                undo.success
                  ? { title: '전출 되돌리기 완료', description: `${studentName} 학생이 학급 명단에 다시 나타납니다. 좌석은 다시 지정해 주세요.` }
                  : { variant: 'destructive', title: '전출 되돌리기 실패', description: undo.error }
              );
            }}
          >
            되돌리기
          </ToastAction>
        ),
      });
      setTransferOpen(false);
      onTransferred?.();
    } finally {
      setTransferring(false);
    }
  };

  useEffect(() => {
    if (!gradeClass) return;
    return onHomeroomAttendanceUpdate(today, gradeClass, setRecords);
  }, [today, gradeClass]);

  const current: HomeroomAttendanceStatus = useMemo(() => {
    const keys = new Set([studentId, masterId].filter(Boolean));
    const rec = records.find((r) => keys.has(r.masterStudentId || '') || keys.has(r.studentId));
    return rec?.status || 'ATTEND';
  }, [records, studentId, masterId]);

  const handleChange = async (val: HomeroomAttendanceStatus) => {
    if (!studentId || val === current) return;
    setSaving(true);
    try {
      const res = await saveHomeroomAttendanceAndSync({
        date: today,
        studentId,
        ...(masterId ? { masterStudentId: masterId } : {}),
        studentName,
        gradeClass,
        status: val,
        source: 'manual',
        updatedBy: userEmail || '',
      });
      if (res.success) {
        toast({
          title: '출결 반영 완료',
          description: `${studentName} 학생: [${STATUS_LABEL[val]}] (출석부·스쿨버스·방과후 자동 동기화)`,
        });
      } else {
        toast({ variant: 'destructive', title: '출결 반영 실패', description: res.error || '저장 중 오류가 발생했습니다.' });
      }
    } finally {
      setSaving(false);
    }
  };

  const container = typeof document !== 'undefined' ? (document.fullscreenElement as HTMLElement) || undefined : undefined;

  return (
    <div className="flex items-center gap-1 shrink-0" title="오늘 출결 (출석부·스쿨버스 자동 반영)">
      {saving && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />}
      <Select
        value={current}
        onValueChange={(v) => {
          // '전출'은 선택만으로 바뀌지 않는다: 확인 팝업만 연다 (Select 값은 current 그대로 유지)
          if (v === TRANSFER_VALUE) {
            setTransferOpen(true);
            return;
          }
          handleChange(v as HomeroomAttendanceStatus);
        }}
        disabled={saving || transferring}
      >
        <SelectTrigger
          aria-label="오늘 출결 및 버스 탑승 상태"
          className={cn(
            'h-8 px-2.5 text-xs font-bold rounded-lg border cursor-pointer min-w-[84px] whitespace-nowrap',
            current === 'ATTEND' && 'bg-emerald-50 text-emerald-700 border-emerald-300',
            current === 'ABSENT' && 'bg-rose-50 text-rose-700 border-rose-300',
            current === 'EARLY_LEAVE' && 'bg-amber-50 text-amber-700 border-amber-300',
            current === 'INDIVIDUAL_DISMISSAL' && 'bg-purple-50 text-purple-700 border-purple-300'
          )}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent container={container}>
          <SelectItem value="ATTEND" className="text-xs font-bold text-emerald-700">출석</SelectItem>
          <SelectItem value="ABSENT" className="text-xs font-bold text-rose-700">결석</SelectItem>
          <SelectItem value="EARLY_LEAVE" className="text-xs font-bold text-amber-700">조퇴</SelectItem>
          <SelectItem value="INDIVIDUAL_DISMISSAL" className="text-xs font-bold text-purple-700">개별하교</SelectItem>
          <SelectSeparator />
          <SelectItem value={TRANSFER_VALUE} className="text-xs font-bold text-slate-600">전출</SelectItem>
        </SelectContent>
      </Select>

      <AlertDialogPrimitive.Root open={transferOpen} onOpenChange={(o) => !transferring && setTransferOpen(o)}>
        <AlertDialogPrimitive.Portal container={container}>
          <AlertDialogPrimitive.Overlay className="fixed inset-0 z-[100000] bg-black/60" />
          <AlertDialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[100000] grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border bg-background p-6 shadow-lg">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-base">{studentName} 학생을 전출 처리할까요?</AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-1.5 text-sm text-slate-600 break-keep">
                  <p>[예]를 누르면 학적 담당자에게 전출 처리 요청을 보내고, 이 학급 명단에서 학생을 뺍니다.</p>
                  <p className="text-xs text-slate-500">
                    스쿨버스 좌석 해제·방과후 수강 취소·계정 정리는 학적 담당자가 [학생 계정 관리]에서 확정합니다.
                  </p>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={transferring} className="min-h-11 sm:min-h-10">아니요</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmTransfer}
                disabled={transferring}
                className="min-h-11 sm:min-h-10 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {transferring && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
                {transferring ? '처리 중…' : '예'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogPrimitive.Content>
        </AlertDialogPrimitive.Portal>
      </AlertDialogPrimitive.Root>
    </div>
  );
};
