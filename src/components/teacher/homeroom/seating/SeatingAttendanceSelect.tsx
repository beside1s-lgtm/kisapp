'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ToastAction } from '@/components/ui/toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import {
  requestStudentTransfer,
  cancelStudentTransfer,
  formatTransferDday,
  getTransferDday,
  TRANSFER_TYPE_LABEL,
} from '@/lib/services/studentTransferService';
import { TransferRequestDialog, type TransferRequestFormValue } from './TransferRequestDialog';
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
  /** 통합 학생 계정 (전출 신청 정보 표시·수정용) */
  student?: MasterStudent | null;
  /** '전출' 신청을 보낸 뒤 호출 (팝업 닫기 등). 학생은 예정일까지 명단에 남으므로 좌석은 비우지 않는다. */
  onTransferred?: () => void;
}

/** 드롭다운의 '전출' 항목 값 (출결 상태가 아니라 신청 입력창을 여는 동작) */
const TRANSFER_VALUE = '__TRANSFER__';
/** 드롭다운의 '전출 신청 취소' 항목 값 */
const TRANSFER_CANCEL_VALUE = '__TRANSFER_CANCEL__';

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
  student,
  onTransferred,
}) => {
  const { toast } = useToast();
  const today = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const gradeClass = useMemo(() => normalizeGradeClassKey(classKey), [classKey]);
  const [records, setRecords] = useState<HomeroomAttendanceRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferring, setTransferring] = useState(false);

  const transferPending = student?.transferPending === true;
  const transferDday = transferPending ? getTransferDday(student) : null;
  const transferInitial = useMemo<Partial<TransferRequestFormValue> | null>(
    () =>
      transferPending && student
        ? {
            type: student.transferType || 'transfer',
            plannedDate: student.transferPlannedDate || '',
            destination: student.transferDestination || '',
            reason: student.transferReason || '',
            copies: {
              schoolRecord: student.transferCopies?.schoolRecord ?? 1,
              healthRecord: student.transferCopies?.healthRecord ?? 1,
              enrollmentCert: student.transferCopies?.enrollmentCert ?? 0,
            },
          }
        : null,
    [transferPending, student]
  );

  const handleCancelTransfer = async () => {
    if (!masterId || transferring) return;
    setTransferring(true);
    try {
      const res = await cancelStudentTransfer(masterId, userEmail);
      toast(
        res.success
          ? { title: '전출 신청 취소 완료', description: `${studentName} 학생의 전출 신청을 취소했습니다. 학적 담당자에게 알림이 갑니다.` }
          : { variant: 'destructive', title: '전출 신청 취소 실패', description: res.error }
      );
    } finally {
      setTransferring(false);
    }
  };

  const handleSubmitTransfer = async (value: TransferRequestFormValue) => {
    if (transferring) return;
    if (!masterId) {
      toast({ variant: 'destructive', title: '전출 신청 불가', description: '통합 학생 계정이 연결되지 않은 학생입니다. 학생 계정 관리에서 처리해 주세요.' });
      setTransferOpen(false);
      return;
    }
    const wasPending = transferPending;
    setTransferring(true);
    try {
      const res = await requestStudentTransfer({
        masterId,
        studentName,
        gradeClass,
        requesterEmail: userEmail,
        type: value.type,
        plannedDate: value.plannedDate,
        destination: value.destination,
        reason: value.reason,
        copies: value.copies,
      });
      if (!res.success) {
        toast({ variant: 'destructive', title: '전출 신청 실패', description: res.error || '저장 중 오류가 발생했습니다.' });
        return;
      }
      const typeLabel = TRANSFER_TYPE_LABEL[value.type];
      toast({
        title: wasPending ? `${typeLabel} 신청 수정 완료` : `${typeLabel} 신청 완료`,
        description:
          (res.notified > 0
            ? `학적 담당자 ${res.notified}명에게 알렸습니다. `
            : '담당자에게 알리지 못했으니 학적 담당자에게 직접 알려 주세요. ') +
          `${studentName} 학생은 ${value.plannedDate}까지 학급 명단에 남습니다.`,
        ...(wasPending
          ? {}
          : {
              action: (
                <ToastAction
                  altText="전출 신청 취소"
                  onClick={async () => {
                    const undo = await cancelStudentTransfer(masterId, userEmail);
                    toast(
                      undo.success
                        ? { title: '전출 신청 취소 완료', description: `${studentName} 학생의 전출 신청을 취소했습니다.` }
                        : { variant: 'destructive', title: '전출 신청 취소 실패', description: undo.error }
                    );
                  }}
                >
                  취소
                </ToastAction>
              ),
            }),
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
      {(saving || transferring) && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />}
      {transferPending && (
        <Badge
          className="h-6 px-1.5 text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 whitespace-nowrap hover:bg-rose-100"
          title={`전출 예정일 ${student?.transferPlannedDate || '-'}${student?.transferConfirmedDate ? ` · 확정일 ${student.transferConfirmedDate}` : ''}`}
        >
          {TRANSFER_TYPE_LABEL[student?.transferType || 'transfer']} {formatTransferDday(transferDday)}
        </Badge>
      )}
      <Select
        value={current}
        onValueChange={(v) => {
          // '전출'은 선택만으로 바뀌지 않는다: 신청 입력창만 연다 (Select 값은 current 그대로 유지)
          if (v === TRANSFER_VALUE) {
            setTransferOpen(true);
            return;
          }
          if (v === TRANSFER_CANCEL_VALUE) {
            handleCancelTransfer();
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
          <SelectItem value={TRANSFER_VALUE} className="text-xs font-bold text-slate-600">
            {transferPending ? '전출 신청 수정' : '전출 신청'}
          </SelectItem>
          {transferPending && (
            <SelectItem value={TRANSFER_CANCEL_VALUE} className="text-xs font-bold text-rose-700">전출 신청 취소</SelectItem>
          )}
        </SelectContent>
      </Select>

      <TransferRequestDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        studentName={studentName}
        initial={transferInitial}
        submitting={transferring}
        onSubmit={handleSubmitTransfer}
        container={container}
      />
    </div>
  );
};
