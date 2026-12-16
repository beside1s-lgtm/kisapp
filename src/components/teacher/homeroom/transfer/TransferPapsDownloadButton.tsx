'use client';

import { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { downloadTransferPapsXlsx } from './exportTransferPaps';
import { useTranslation } from '@/hooks/use-translation';

/**
 * 체크리스트 '건강기록부' 단계의 [PAPS 기록 내려받기] 버튼.
 * 체육 [학생 기록 조회] → [PAPS 기록 추출]과 같은 엑셀 파일을 받는다.
 */
export function TransferPapsDownloadButton({ student }: { student: MasterStudent }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await downloadTransferPapsXlsx(student);
      if (!ok) {
        toast({
          title: t('c.teacher.homeroom.transfer.TransferPapsDownloadButton.1'),
          description: t('c.teacher.homeroom.transfer.TransferPapsDownloadButton.2', { v: student.nameKo || student.name }),
        });
      }
    } catch (e: any) {
      console.error(e);
      toast({ variant: 'destructive', title: t('c.teacher.homeroom.transfer.TransferPapsDownloadButton.3'), description: e?.message || t('p.teacher.inspection.9') });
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
        {t('c.teacher.homeroom.transfer.TransferPapsDownloadButton.4')}
      </Button>
      <p className="mt-1 text-[11px] text-slate-500 break-keep">
        {t('c.teacher.homeroom.transfer.TransferPapsDownloadButton.5')}
      </p>
    </div>
  );
}
