'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { CheckCircle2, Clock, FileDown, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { openFileInNewTab } from '@/lib/utils';
import type { DepartmentTask } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import {
  getHealthRecordFile,
  getHealthRecordPrinted,
  onTransferHealthRecordTask,
  requestTransferHealthRecord,
} from '@/lib/services/transferHealthRecordService';
import { useTranslation } from '@/hooks/use-translation';

const fmtAt = (iso?: string) => {
  try {
    return iso ? format(new Date(iso), 'M/d HH:mm') : '';
  } catch {
    return '';
  }
};

/**
 * 체크리스트 '건강기록부' 단계: 보건교사가 출력을 마쳤는지 보여 준다.
 * - 개인정보 보호를 위해 파일은 주고받지 않는다. 보건교사가 [출력 완료]를 누르면 '출력 완료 — 보건실에서 받아 가세요'.
 * - 아직이면 '보건실 출력 대기'. 이 기능 전에 신청한 학생처럼 요청이 없으면 [보건교사에게 출력 요청]으로 보낼 수 있다.
 * - 예전 방식으로 파일이 올라온 건은 [건강기록부 내려받기]를 그대로 보여 준다.
 */
export function TransferHealthRecordDownload({ student }: { student: MasterStudent }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const taskId = student.transferHealthRecordTaskId || null;
  const [task, setTask] = useState<DepartmentTask | null | undefined>(taskId ? undefined : null);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (!taskId) {
      setTask(null);
      return;
    }
    setTask(undefined);
    return onTransferHealthRecordTask(taskId, setTask);
  }, [taskId]);

  const file = getHealthRecordFile(task);
  const printed = getHealthRecordPrinted(task);
  const masterId = student.studentId || student.id;

  const request = async () => {
    if (requesting || !masterId) return;
    setRequesting(true);
    const res = await requestTransferHealthRecord(masterId);
    setRequesting(false);
    toast(
      res.success
        ? { title: t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.1'), description: t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.2') }
        : { variant: 'destructive', title: t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.3'), description: res.error }
    );
  };

  return (
    <div className="px-2.5 pb-2 pl-10">
      {task === undefined ? (
        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> {' '}{t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.4')}
        </p>
      ) : printed ? (
        <>
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 break-keep">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {' '}{t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.12')}
          </span>
          <p className="mt-1 text-[11px] text-slate-500 break-keep">
            {t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.13', {
              name: printed.printerName || t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.14'),
              at: fmtAt(printed.printedAt),
            })}
          </p>
        </>
      ) : file ? (
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => openFileInNewTab(file.fileUrl, file.fileName)}
            className="min-h-11 sm:min-h-9 h-auto w-full sm:w-auto justify-start border-emerald-500/50 text-emerald-700 hover:bg-emerald-50 text-xs font-bold"
          >
            <FileDown className="w-4 h-4 mr-1.5 shrink-0" />
            <span className="truncate">{t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.5', { fileName: file.fileName })}</span>
          </Button>
          <p className="mt-1 text-[11px] text-slate-500 break-keep">
            {file.submitterName ? t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.7', { submitterName: file.submitterName }) : ''}
            {file.submittedAt ? `${format(new Date(file.submittedAt), 'M월 d일 HH:mm')}에 ` : ''}{t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.6')}
          </p>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-600 whitespace-nowrap">
            <Clock className="h-3.5 w-3.5" /> {' '}{t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.9')}
          </span>
          {task ? (
            <span className="text-[11px] text-slate-500 break-keep">
              {t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.1')}{task.deadline ? t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.10', { deadline: task.deadline }) : ''}.
            </span>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={request}
              disabled={requesting}
              className="min-h-11 sm:min-h-9 h-auto text-xs font-bold"
            >
              {requesting ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Send className="w-3.5 h-3.5 mr-1" />}
              {t('c.teacher.homeroom.transfer.TransferHealthRecordDownload.11')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
