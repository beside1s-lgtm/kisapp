'use client';

import React, { useMemo, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { normalizeGradeClassKey } from '@/lib/services/homeroomAttendanceSync';
import {
  requestStudentTransfer,
  cancelStudentTransfer,
  TRANSFER_TYPE_LABEL,
} from '@/lib/services/studentTransferService';
import {
  TransferRequestDialog,
  type TransferRequestFormValue,
} from '@/components/teacher/homeroom/seating/TransferRequestDialog';

/** 전출 신청·수정·취소 대상 학생 */
export interface TransferTarget {
  /** 통합 학생 계정 문서 ID (studentId 우선) */
  masterId?: string;
  studentName: string;
  /** 통합 학생 계정 (기존 신청 내용 프리필용) */
  student?: MasterStudent | null;
}

interface Options {
  classKey: string;
  userEmail?: string;
  /** 전체화면 자리배치도처럼 포털 위치를 바꿔야 할 때 */
  container?: HTMLElement;
  /** 신청(또는 수정)이 저장된 뒤 호출 */
  onSubmitted?: () => void;
}

/**
 * 담임 전출 신청·수정·취소 공용 훅.
 * 자리배치도 출결 드롭다운과 출석부 표의 '오늘 출결' 드롭다운이 같은 동작을 쓴다.
 * 반환된 dialog를 화면에 한 번만 렌더링하면 된다.
 */
export function useTransferRequestActions({ classKey, userEmail, container, onSubmitted }: Options) {
  const { toast } = useToast();
  const gradeClass = useMemo(() => normalizeGradeClassKey(classKey), [classKey]);
  const [target, setTarget] = useState<TransferTarget | null>(null);
  const [transferring, setTransferring] = useState(false);

  const targetPending = target?.student?.transferPending === true;
  const initial = useMemo<Partial<TransferRequestFormValue> | null>(() => {
    const s = target?.student;
    if (!s || s.transferPending !== true) return null;
    return {
      type: s.transferType || 'transfer',
      plannedDate: s.transferPlannedDate || '',
      destination: s.transferDestination || '',
      reason: s.transferReason || '',
    };
  }, [target]);

  const openRequest = (t: TransferTarget) => setTarget(t);

  const cancelRequest = async (t: TransferTarget) => {
    if (!t.masterId || transferring) return;
    setTransferring(true);
    try {
      const res = await cancelStudentTransfer(t.masterId, userEmail);
      toast(
        res.success
          ? { title: '전출 신청 취소 완료', description: `${t.studentName} 학생의 전출 신청을 취소했습니다. 학적 담당자에게 알림이 갑니다.` }
          : { variant: 'destructive', title: '전출 신청 취소 실패', description: res.error }
      );
    } finally {
      setTransferring(false);
    }
  };

  const handleSubmit = async (value: TransferRequestFormValue) => {
    if (!target || transferring) return;
    const { masterId, studentName } = target;
    if (!masterId) {
      toast({ variant: 'destructive', title: '전출 신청 불가', description: '통합 학생 계정이 연결되지 않은 학생입니다. 학생 계정 관리에서 처리해 주세요.' });
      setTarget(null);
      return;
    }
    const wasPending = targetPending;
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
          `${studentName} 학생은 ${value.plannedDate}까지 학급 명단에 남습니다. 상단 [전출 처리 진행]에서 체크리스트를 확인하세요.`,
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
      setTarget(null);
      onSubmitted?.();
    } finally {
      setTransferring(false);
    }
  };

  const dialog = (
    <TransferRequestDialog
      open={target !== null}
      onOpenChange={(o) => {
        if (!o) setTarget(null);
      }}
      studentName={target?.studentName || ''}
      initial={initial}
      submitting={transferring}
      onSubmit={handleSubmit}
      container={container}
    />
  );

  return { transferring, openRequest, cancelRequest, dialog };
}
