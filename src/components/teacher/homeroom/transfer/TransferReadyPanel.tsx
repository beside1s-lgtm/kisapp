'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { sendTransferReadyReport } from '@/lib/services/transferChecklistService';

interface Props {
  student: MasterStudent;
  masterId: string;
  /** 전출 전 단계 진행 (화면의 체크 상태 기준) */
  readyProgress: { done: number; total: number; ready: boolean };
  /** 체크 저장 중이면 보내기를 막는다 */
  busy: boolean;
  userEmail?: string;
}

const formatSentAt = (v: any): string => {
  const d: Date | null = v?.toDate ? v.toDate() : v instanceof Date ? v : null;
  if (!d) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * 체크리스트 하단: 전출 전 단계를 모두 마치면 학적 담당자에게 [준비 완료]를 보낸다.
 * 보낸 뒤 항목을 해제하면 표시가 지워지고 다시 보내야 한다.
 */
export function TransferReadyPanel({ student, masterId, readyProgress, busy, userEmail }: Props) {
  const { toast } = useToast();
  const [sending, setSending] = useState(false);
  const sentAt = student.transferReadyAt ? formatSentAt(student.transferReadyAt) : '';
  const sent = !!student.transferReadyAt;
  const remaining = readyProgress.total - readyProgress.done;

  const handleSend = async () => {
    if (sending || busy || !readyProgress.ready) return;
    setSending(true);
    try {
      const res = await sendTransferReadyReport(masterId, userEmail);
      if (!res.success) {
        toast({ variant: 'destructive', title: '준비 완료 보내기 실패', description: res.error });
        return;
      }
      toast({
        title: '준비 완료를 보냈습니다',
        description:
          res.notified > 0
            ? `학적 담당자 ${res.notified}명에게 알렸습니다. 담당자가 서류를 확인하고 [전학 처리]합니다.`
            : '준비 완료는 기록했지만 메신저를 보내지 못했습니다. 학적 담당자에게 직접 알려 주세요.',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className={
        sent
          ? 'rounded-xl border border-emerald-300 bg-emerald-50 p-3 space-y-2'
          : readyProgress.ready
            ? 'rounded-xl border-2 border-primary bg-blue-50 p-3 space-y-2'
            : 'rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2'
      }
    >
      {sent ? (
        <p className="flex items-start gap-1.5 text-sm font-bold text-emerald-800 break-keep">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            학적 담당자에게 준비 완료를 보냈습니다.
            <span className="block text-[11px] font-medium text-emerald-700">
              {sentAt}
              {student.transferReadyByName ? ` · ${student.transferReadyByName}` : ''} — 담당자가 서류를 확인한 뒤 [전학 처리]합니다.
            </span>
          </span>
        </p>
      ) : readyProgress.ready ? (
        <p className="text-sm font-bold text-[#2471B2] break-keep">
          전출 전 할 일을 모두 마쳤습니다. 학적 담당자에게 준비 완료를 보내 주세요.
        </p>
      ) : (
        <p className="text-xs text-slate-600 break-keep">
          전출 전 할 일 <b className="text-slate-800">{remaining}개</b>가 남았습니다. 모두 체크하면 학적 담당자에게{' '}
          <b className="text-slate-800">준비 완료</b>를 보낼 수 있습니다.
        </p>
      )}
      {!sent || readyProgress.ready ? (
        <Button
          type="button"
          onClick={handleSend}
          disabled={!readyProgress.ready || sending || busy}
          variant={sent ? 'outline' : 'default'}
          className="w-full min-h-11"
        >
          {sending ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />}
          {sending
            ? '보내는 중…'
            : sent
              ? '준비 완료 다시 보내기'
              : `준비 완료 보내기 (${readyProgress.done}/${readyProgress.total})`}
        </Button>
      ) : null}
    </div>
  );
}
