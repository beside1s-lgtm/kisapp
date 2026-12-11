'use client';

import { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { downloadTransferPapsXlsx } from './exportTransferPaps';

/**
 * 체크리스트 '건강기록부' 단계의 [PAPS 기록 내려받기] 버튼.
 * 체육 [학생 기록 조회] → [PAPS 기록 추출]과 같은 엑셀 파일을 받는다.
 */
export function TransferPapsDownloadButton({ student }: { student: MasterStudent }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await downloadTransferPapsXlsx(student);
      if (!ok) {
        toast({
          title: 'PAPS 기록이 없습니다',
          description: `${student.nameKo || student.name} 학생의 PAPS 측정 기록이 체육 페이지에 없습니다. 체육 담당 교사에게 확인해 주세요.`,
        });
      }
    } catch (e: any) {
      console.error(e);
      toast({ variant: 'destructive', title: 'PAPS 기록 내려받기 실패', description: e?.message || '잠시 후 다시 시도해 주세요.' });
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
        PAPS 기록 내려받기 (엑셀)
      </Button>
      <p className="mt-1 text-[11px] text-slate-500 break-keep">
        체육 [학생 기록 조회]의 [PAPS 기록 추출]과 같은 파일입니다. 종목별 최고 기록과 신장·체중이 들어갑니다.
      </p>
    </div>
  );
}
