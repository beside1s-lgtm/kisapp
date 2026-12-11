'use client';

import { useEffect, useState } from 'react';
import { Loader2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { cancelStudentTransfer, TRANSFER_TYPE_LABEL } from '@/lib/services/studentTransferService';

/**
 * 체크리스트 팝업 하단의 [전출 신청 취소].
 * 한 번 누르면 확인 문구로 바뀌고, [취소하기]를 한 번 더 눌러야 취소된다 (팝업 안에 팝업을 겹치지 않음).
 */
export function TransferCancelButton({
  student,
  masterId,
  userEmail,
  onCancelled,
}: {
  student: MasterStudent;
  masterId: string;
  userEmail?: string;
  onCancelled?: () => void;
}) {
  const { toast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const name = student.nameKo || student.name;
  const typeLabel = TRANSFER_TYPE_LABEL[student.transferType || 'transfer'];

  // 다른 학생으로 바꾸면 확인 상태를 되돌린다
  useEffect(() => setConfirming(false), [masterId]);

  const cancel = async () => {
    if (busy || !masterId) return;
    setBusy(true);
    const res = await cancelStudentTransfer(masterId, userEmail);
    setBusy(false);
    setConfirming(false);
    if (!res.success) {
      toast({ variant: 'destructive', title: '전출 신청 취소 실패', description: res.error });
      return;
    }
    toast({ title: '전출 신청 취소 완료', description: `${name} 학생의 ${typeLabel} 신청을 취소했습니다. 학적 담당자에게 알림이 갑니다.` });
    onCancelled?.();
  };

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => setConfirming(true)}
        className="min-h-11 sm:min-h-10 border-[#B01E23]/40 text-[#B01E23] hover:bg-red-50 hover:text-[#B01E23]"
      >
        <Undo2 className="w-4 h-4" /> 전출 신청 취소
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 rounded-lg border border-[#B01E23]/30 bg-red-50 px-2.5 py-1.5">
      <span className="text-xs font-bold text-[#B01E23] break-keep">
        {name} 학생의 {typeLabel} 신청을 취소할까요? 체크리스트 기록도 지워집니다.
      </span>
      <Button type="button" variant="outline" onClick={() => setConfirming(false)} disabled={busy} className="min-h-11 sm:min-h-9 h-9">
        아니요
      </Button>
      <Button type="button" variant="destructive" onClick={cancel} disabled={busy} className="min-h-11 sm:min-h-9 h-9">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        {busy ? '취소하는 중' : '취소하기'}
      </Button>
    </div>
  );
}
