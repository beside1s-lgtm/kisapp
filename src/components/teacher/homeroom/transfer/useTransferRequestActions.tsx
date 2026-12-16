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
import { useTranslation } from '@/hooks/use-translation';
import i18n from '@/lib/i18n';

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
  const { t } = useTranslation();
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
          ? { title: i18n.t('c.teacher.homeroom.transfer.useTransferRequestActions.1'), description: i18n.t('c.teacher.homeroom.transfer.useTransferRequestActions.2', { studentName: t.studentName }) }
          : { variant: 'destructive', title: i18n.t('c.teacher.homeroom.transfer.useTransferRequestActions.3'), description: res.error }
      );
    } finally {
      setTransferring(false);
    }
  };

  const handleSubmit = async (value: TransferRequestFormValue) => {
    if (!target || transferring) return;
    const { masterId, studentName } = target;
    if (!masterId) {
      toast({ variant: 'destructive', title: t('c.teacher.homeroom.transfer.useTransferRequestActions.4'), description: t('c.teacher.homeroom.transfer.useTransferRequestActions.5') });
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
        toast({ variant: 'destructive', title: t('c.teacher.homeroom.transfer.useTransferRequestActions.6'), description: res.error || t('c.batch_document_print_modal.13') });
        return;
      }
      const typeLabel = TRANSFER_TYPE_LABEL[value.type];
      toast({
        title: wasPending ? t('c.teacher.homeroom.transfer.useTransferRequestActions.7', { typeLabel }) : t('c.teacher.homeroom.transfer.useTransferRequestActions.8', { typeLabel }),
        description:
          (res.notified > 0
            ? t('c.teacher.homeroom.transfer.useTransferRequestActions.9', { notified: res.notified })
            : t('c.teacher.homeroom.transfer.useTransferRequestActions.10')) +
          t('c.teacher.homeroom.transfer.useTransferRequestActions.11', { studentName, plannedDate: value.plannedDate }),
        ...(wasPending
          ? {}
          : {
              action: (
                <ToastAction
                  altText={t('c.teacher.homeroom.HomeroomAttendanceTab.15')}
                  onClick={async () => {
                    const undo = await cancelStudentTransfer(masterId, userEmail);
                    toast(
                      undo.success
                        ? { title: t('c.teacher.homeroom.transfer.useTransferRequestActions.1'), description: t('c.teacher.homeroom.transfer.useTransferRequestActions.12', { studentName }) }
                        : { variant: 'destructive', title: t('c.teacher.homeroom.transfer.useTransferRequestActions.3'), description: undo.error }
                    );
                  }}
                >
                  {t('cancel')}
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
