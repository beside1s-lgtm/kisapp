'use client';

import { useState } from 'react';
import { Loader2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { cancelStudentTransfer, isTransferPending } from '@/lib/services/studentTransferService';

/** 전출 요청 정보 (master_students 문서의 전출 표시 필드) */
type TransferFields = {
  transferRequestedByName?: string;
  transferRequestedBy?: string;
  transferGradeClass?: string;
  transferRequestedAt?: { toDate?: () => Date };
};

/**
 * 학생 상세 창 상단: 담임이 '전출'로 표시한 학생이면 안내와 [전출 되돌리기] 버튼을 보여 준다.
 * 되돌리면 이전 재학 상태로 돌아가 학급 명단에 다시 나타난다.
 */
export function TransferPendingBanner({ student }: { student: MasterStudent }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [working, setWorking] = useState(false);

  const masterDocId = student.studentId || student.id;
  if (!isTransferPending(student) || !masterDocId) return null;

  const t = student as MasterStudent & TransferFields;
  const requestedAt = t.transferRequestedAt?.toDate?.();
  const who = t.transferRequestedByName || t.transferRequestedBy || '담임';

  const handleCancel = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (working) return;
    setWorking(true);
    try {
      const res = await cancelStudentTransfer(masterDocId, user?.email || undefined);
      if (res.success) {
        toast({ title: '전출 되돌리기 완료', description: `${student.name} 학생이 학급 명단에 다시 나타납니다.` });
        setConfirmOpen(false);
      } else {
        toast({ variant: 'destructive', title: '전출 되돌리기 실패', description: res.error });
      }
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3">
      <div className="text-xs text-rose-900 break-keep">
        <p className="font-bold text-sm">
          {student.transferPending === true
            ? `전출 신청됨 · 예정일 ${student.transferPlannedDate || '-'}${student.transferConfirmedDate ? ` · 확정일 ${student.transferConfirmedDate}` : ''}`
            : '전출 요청됨 · 학급 명단에서 빠진 상태'}
        </p>
        <p className="mt-0.5">
          {who} 선생님 신청{t.transferGradeClass ? ` (${t.transferGradeClass}반)` : ''}
          {requestedAt ? ` · ${requestedAt.toLocaleString('ko-KR')}` : ''}. 전학이 맞으면 [전학 처리], 잘못 표시됐으면 [전출 되돌리기]를 누르세요.
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setConfirmOpen(true)}
        className="h-9 shrink-0 text-xs font-bold border-rose-300 text-rose-700 hover:bg-rose-100"
      >
        <Undo2 className="mr-1 h-3.5 w-3.5" /> 전출 되돌리기
      </Button>

      <AlertDialog open={confirmOpen} onOpenChange={(o) => !working && setConfirmOpen(o)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base">{student.name} 학생의 전출을 되돌릴까요?</AlertDialogTitle>
            <AlertDialogDescription className="break-keep">
              전출 신청을 지우고 학급 명단에 남게 합니다. 신청한 담임과 학적 담당자에게 알림이 갑니다. 이미 명단에서 빠졌던 경우 자리배치도 좌석은 담임이 다시 지정해야 합니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={working} className="min-h-11 sm:min-h-10">아니요</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancel} disabled={working} className="min-h-11 sm:min-h-10">
              {working && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {working ? '처리 중…' : '예, 되돌리기'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
