'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { sendTransferReadyReport } from '@/lib/services/transferChecklistService';
import { useTranslation } from '@/hooks/use-translation';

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
  const { t } = useTranslation();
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
        toast({ variant: 'destructive', title: t('c.teacher.homeroom.transfer.TransferReadyPanel.1'), description: res.error });
        return;
      }
      toast({
        title: t('c.teacher.homeroom.transfer.TransferReadyPanel.2'),
        description:
          res.notified > 0
            ? t('c.teacher.homeroom.transfer.TransferReadyPanel.3', { notified: res.notified })
            : t('c.teacher.homeroom.transfer.TransferReadyPanel.4'),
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
            {t('c.teacher.homeroom.transfer.TransferReadyPanel.5')}
            <span className="block text-[11px] font-medium text-emerald-700">
              {sentAt}
              {student.transferReadyByName ? ` · ${student.transferReadyByName}` : ''} {' '}{t('c.teacher.homeroom.transfer.TransferReadyPanel.6')}
            </span>
          </span>
        </p>
      ) : readyProgress.ready ? (
        <p className="text-sm font-bold text-[#2471B2] break-keep">
          {t('c.teacher.homeroom.transfer.TransferReadyPanel.7')}
        </p>
      ) : (
        <p className="text-xs text-slate-600 break-keep">
          {t('c.teacher.homeroom.transfer.TransferReadyPanel.8')}{' '} <b className="text-slate-800">{t('c.teacher.homeroom.transfer.TransferReadyPanel.11', { remaining })}</b>{t('c.teacher.homeroom.transfer.TransferReadyPanel.9', { v: ' ' })}
          <b className="text-slate-800">{t('c.teacher.homeroom.transfer.TransferReadyPanel.12')}</b>{t('c.teacher.homeroom.transfer.TransferReadyPanel.10')}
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
            ? t('c.teacher.homeroom.seating.TransferRequestDialog.20')
            : sent
              ? t('c.teacher.homeroom.transfer.TransferReadyPanel.13')
              : t('c.teacher.homeroom.transfer.TransferReadyPanel.14', { done: readyProgress.done, total: readyProgress.total })}
        </Button>
      ) : null}
    </div>
  );
}
