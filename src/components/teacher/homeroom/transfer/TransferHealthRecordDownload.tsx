'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Clock, FileDown, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { openFileInNewTab } from '@/lib/utils';
import type { DepartmentTask } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import {
  getHealthRecordFile,
  onTransferHealthRecordTask,
  requestTransferHealthRecord,
} from '@/lib/services/transferHealthRecordService';
import { useTranslation } from '@/hooks/use-translation';

/**
 * 체크리스트 '건강기록부' 단계: 보건교사가 올린 건강기록부를 받는다.
 * - 올라왔으면 [건강기록부 내려받기], 아직이면 '아직 준비되지 않음'.
 * - 이 기능 전에 신청한 학생처럼 요청이 없으면 [보건교사에게 업로드 요청]으로 보낼 수 있다.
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
