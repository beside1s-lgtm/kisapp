'use client';

import { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { todayYmd } from '@/lib/services/studentTransferService';
import { buildTransferFormHwpx, transferFormFileName } from '@/lib/students/transferFormHwpx';

/**
 * 체크리스트 '원서 작성' 항목의 [원서 양식 내려받기] 버튼.
 * 학년·반·이름·성별·전출 예정일·제출일자(오늘)를 채운 한글(HWPX) 파일을 내려받는다.
 */
export function TransferFormDownloadButton({ student }: { student: MasterStudent }) {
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
      toast({ variant: 'destructive', title: '원서 양식 내려받기 실패', description: e?.message || '파일을 만들지 못했습니다.' });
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
        원서 양식 내려받기 (한글)
      </Button>
      <p className="mt-1 text-[11px] text-slate-500 break-keep">
        학년·반·이름·성별·사유(✔)·전출 예정일·제출일자(오늘)를 채운 파일입니다. 주민등록번호·지역/학교명·서류 부수·보호자 서명은 학부모와 함께 작성하고, 전출확정일은 비워 두세요.
      </p>
    </div>
  );
}
