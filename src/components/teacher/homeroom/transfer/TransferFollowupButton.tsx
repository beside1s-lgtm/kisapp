'use client';

import { useEffect, useMemo, useState } from 'react';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { CheckCircle2, Loader2, SearchCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { TRANSFER_TYPE_LABEL } from '@/lib/services/studentTransferService';
import {
  completeTransferFollowup,
  onPendingTransferFollowups,
  type TransferFollowup,
} from '@/lib/services/transferFollowupService';
import { getTransferChecklist } from '@/lib/students/transferChecklist';
import { useTranslation } from '@/hooks/use-translation';

/**
 * 담임 업무 상단 바: 학적 담당자가 [전학 처리]를 마친 우리 반 학생이 있으면 [전출 후 확인 n] 버튼.
 * 누르면 체크리스트의 마지막 단계(전출 후: NEIS 학적 남아 있는지 확인)를 보여 주고, [확인 완료]로 끝낸다.
 */
export function TransferFollowupButton({
  inClass,
  userEmail,
}: {
  /** 학급 판정 (TransferProgressButton 과 같은 규칙) */
  inClass: (grade: string, classNum: string) => boolean;
  userEmail?: string;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [all, setAll] = useState<TransferFollowup[]>([]);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState('');

  useEffect(() => onPendingTransferFollowups(setAll), []);

  const list = useMemo(
    () => all.filter((f) => inClass(f.grade, f.classNum)).sort((a, b) => (a.transferDate || '').localeCompare(b.transferDate || '')),
    [all, inClass]
  );

  useEffect(() => {
    if (open && list.length === 0) setOpen(false);
  }, [open, list.length]);

  if (list.length === 0) return null;

  const complete = async (f: TransferFollowup) => {
    if (busyId) return;
    setBusyId(f.id);
    const res = await completeTransferFollowup(f.id, userEmail);
    setBusyId('');
    toast(
      res.success
        ? { title: t('c.teacher.homeroom.transfer.TransferFollowupButton.1'), description: t('c.teacher.homeroom.transfer.TransferFollowupButton.2', { studentName: f.studentName }) }
        : { variant: 'destructive', title: t('c.document_form.10'), description: res.error }
    );
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={t('c.teacher.homeroom.transfer.TransferFollowupButton.3', { length: list.length })}
        className="relative inline-flex h-7 items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-900 shrink-0 whitespace-nowrap shadow-2xs hover:bg-amber-100 after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']"
      >
        <SearchCheck className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{t('c.teacher.homeroom.transfer.TransferFollowupButton.4')}</span>
        <span className="sm:hidden">{t('c.teacher.homeroom.transfer.TransferChecklistDialog.14')}</span>
        <span className="tabular-nums">{list.length}</span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent hideCloseButton className="sm:max-w-xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="text-base">{t('c.teacher.homeroom.transfer.TransferFollowupButton.4')}</DialogTitle>
            <DialogDescription className="text-xs break-keep">
              {t('c.teacher.homeroom.transfer.TransferFollowupButton.5')}
            </DialogDescription>
          </DialogHeader>

          <ul className="space-y-3">
            {list.map((f) => {
              const allGroups = getTransferChecklist(f.transferType);
              const groups = allGroups.filter((g) => g.afterTransfer);
              const stepNumber = allGroups.length - groups.length + 1;
              const days = /^\d{4}-\d{2}-\d{2}$/.test(f.transferDate || '')
                ? differenceInCalendarDays(new Date(), parseISO(f.transferDate))
                : null;
              return (
                <li key={f.id} className="rounded-xl border-2 border-primary bg-white">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-3 pt-2.5">
                    <span className="text-sm font-extrabold text-slate-900">{f.studentName}</span>
                    <span className="text-xs text-slate-600">
                      {t('c.teacher.homeroom.transfer.TransferFollowupButton.6', { grade: f.grade, classNum: f.classNum })}{' '} {TRANSFER_TYPE_LABEL[f.transferType] || t('c.teacher.homeroom.transfer.TransferFollowupButton.7')}
                      {f.transferDate ? t('c.teacher.homeroom.transfer.TransferFollowupButton.8', { transferDate: f.transferDate }) : ''}
                      {days !== null && days >= 0 ? t('c.teacher.homeroom.transfer.TransferFollowupButton.9', { days }) : ''}
                    </span>
                    {f.destination && <span className="text-xs text-slate-500 break-keep">→ {f.destination}</span>}
                  </div>
                  {groups.map((g, gi) => (
                    <div key={g.title} className="px-3 pt-1.5">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {t('c.teacher.homeroom.transfer.TransferChecklistDialog.12', { v: stepNumber + gi, title: g.title })}
                      </h3>
                      <p className="text-[11px] text-slate-600 break-keep">{g.guide}</p>
                      <ul className="mt-1.5 space-y-1">
                        {g.items.map((item) => (
                          <li key={item.key} className="rounded-lg bg-slate-50 p-2">
                            <p className="text-sm font-bold text-slate-900 break-keep">{item.title}</p>
                            <p className="text-[11px] text-slate-600 break-keep mt-0.5">{item.detail}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  <div className="flex justify-end p-2.5">
                    <Button
                      type="button"
                      onClick={() => complete(f)}
                      disabled={!!busyId}
                      className="min-h-11 sm:min-h-9 h-9 text-xs font-bold"
                    >
                      {busyId === f.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      {t('c.teacher.homeroom.transfer.TransferFollowupButton.10')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="min-h-11 sm:min-h-10">
              {t('close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
