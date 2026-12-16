'use client';

import { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { todayYmd } from '@/lib/services/studentTransferService';
import { buildTransferFormHwpx, transferFormFileName } from '@/lib/students/transferFormHwpx';
import { useTranslation } from '@/hooks/use-translation';

/**
 * 체크리스트 '원서 작성' 항목의 [원서 양식 내려받기] 버튼.
 * 학년·반·이름·성별·전출 예정일·제출일자(오늘)를 채운 한글(HWPX) 파일을 내려받는다.
 */
export function TransferFormDownloadButton({ student }: { student: MasterStudent }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const input = {
        grade: student.grade,
        classNum: student.classNum,
        name: student.nameKo || student.name,
        gender: student.gender,
        type: student.transferType || 'transfer',
        plannedDate: student.transferPlannedDate,
        submitDate: todayYmd(),
      };
      const { blob } = await buildTransferFormHwpx(input);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = transferFormFileName(input);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('c.teacher.homeroom.transfer.TransferFormDownloadButton.1'), description: e?.message || t('c.teacher.homeroom.transfer.TransferFormDownloadButton.2') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-2.5 pb-2.5 pl-10">
      <Button
        type="button"
        variant="outline"
        onClick={handleDownload}
        disabled={busy}
        className="min-h-11 sm:min-h-9 h-auto w-full sm:w-auto justify-start border-[#2471B2]/40 text-[#2471B2] hover:bg-blue-50 text-xs font-bold"
      >
        {busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <FileDown className="w-4 h-4 mr-1.5" />}
        {t('c.teacher.homeroom.transfer.TransferFormDownloadButton.3')}
      </Button>
      <p className="mt-1 text-[11px] text-slate-500 break-keep">
        {t('c.teacher.homeroom.transfer.TransferFormDownloadButton.4')}
      </p>
    </div>
  );
}
