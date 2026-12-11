'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { TRANSFER_TYPE_LABEL } from '@/lib/services/studentTransferService';
import { updateTransferManagerChecklistItem } from '@/lib/services/transferChecklistService';
import { getTransferManagerChecklist, getTransferManagerProgress } from '@/lib/students/transferManagerChecklist';

/**
 * 학적(전출) 담당자 체크리스트 팝업: 서류 받기·확인 → 결재·행정실 이관 → NEIS 처리.
 * 체크는 바로 저장한다. 모두 마치면 목록의 [전학 처리]로 스쿨버스·방과후·계정을 정리한다.
 */
export function TransferManagerChecklistDialog({
  student,
  open,
  onOpenChange,
}: {
  student: MasterStudent | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const [optimistic, setOptimistic] = useState<Record<string, boolean>>({});
  const [savingKey, setSavingKey] = useState('');
  const masterId = student ? student.studentId || student.id || '' : '';

  useEffect(() => setOptimistic({}), [masterId]);

  if (!student) return null;
  const type = student.transferType || 'transfer';
  const groups = getTransferManagerChecklist(type, { planned: student.transferPlannedDate, confirmed: student.transferConfirmedDate });
  const checked: Record<string, boolean> = { ...(student.transferManagerChecklist || {}), ...optimistic };
  const progress = getTransferManagerProgress(type, checked);

  const toggle = async (key: string, next: boolean) => {
    if (savingKey) return;
    setOptimistic((p) => ({ ...p, [key]: next }));
    setSavingKey(key);
    const res = await updateTransferManagerChecklistItem(masterId, key, next);
    setSavingKey('');
    if (!res.success) {
      setOptimistic((p) => {
        const n = { ...p };
        delete n[key];
        return n;
      });
      toast({ variant: 'destructive', title: '체크리스트 저장 실패', description: res.error });
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: '복사했습니다', description: 'NEIS 입력란에 붙여 넣으세요.' });
    } catch {
      toast({ variant: 'destructive', title: '복사하지 못했습니다', description: text });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent hideCloseButton className="sm:max-w-xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="text-left">
          <DialogTitle className="text-base">
            {TRANSFER_TYPE_LABEL[type]} 처리 체크리스트 · {student.nameKo || student.name}
          </DialogTitle>
          <DialogDescription className="text-xs break-keep">
            {student.grade}학년 {student.classNum}반 · 예정일 {student.transferPlannedDate || '-'} · 확정일{' '}
            {student.transferConfirmedDate || '미기입'}
            {student.transferDestination ? ` · ${student.transferDestination}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div
          className={cn(
            'rounded-lg border px-3 py-2 text-xs font-bold break-keep',
            student.transferReadyAt ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-600'
          )}
        >
          {student.transferReadyAt
            ? `담임 ${student.transferReadyByName || ''} 선생님이 서류 준비 완료를 보냈습니다.`
            : '담임이 아직 서류 준비 완료를 보내지 않았습니다.'}{' '}
          <span className="tabular-nums">· 담당자 할 일 {progress.done}/{progress.total}</span>
        </div>

        <ol className="space-y-3">
          {groups.map((g, gi) => {
            const done = g.items.every((i) => checked[i.key]);
            return (
              <li key={g.title} className="rounded-xl border border-slate-200 bg-white">
                <h3 className="flex items-center gap-2 px-3 pt-2.5 text-sm font-extrabold text-slate-900">
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs',
                      done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-600'
                    )}
                    aria-hidden
                  >
                    {done ? <CheckCircle2 className="h-4 w-4" /> : gi + 1}
                  </span>
                  {g.title}
                </h3>
                <ul className="mt-1.5 divide-y divide-slate-100 border-t border-slate-100">
                  {g.items.map((item) => {
                    const id = `mgr-check-${masterId}-${item.key}`;
                    const isChecked = checked[item.key] === true;
                    return (
                      <li key={item.key}>
                        <label htmlFor={id} className="flex items-start gap-2.5 p-2.5 min-h-11 cursor-pointer hover:bg-slate-50">
                          <Checkbox
                            id={id}
                            checked={isChecked}
                            disabled={!!savingKey}
                            onCheckedChange={(v) => toggle(item.key, v === true)}
                            className="mt-0.5 h-5 w-5 shrink-0"
                          />
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                'flex items-center gap-1 text-sm font-bold break-keep',
                                isChecked ? 'text-slate-400 line-through' : 'text-slate-900'
                              )}
                            >
                              {item.title}
                              {savingKey === item.key && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-slate-600 break-keep">{item.detail}</span>
                          </span>
                        </label>
                        {item.copyText && (
                          <div className="flex items-start gap-2 px-2.5 pb-2.5 pl-10">
                            <p className="flex-1 min-w-0 rounded-md border border-dashed border-slate-300 bg-slate-50 p-2 text-[11px] text-slate-800 break-keep">
                              {item.copyText}
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => copy(item.copyText!)}
                              className="shrink-0 min-h-11 sm:min-h-9 h-9 text-xs"
                            >
                              <Copy className="h-3.5 w-3.5" /> 복사
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {g.note && (
                  <p className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 break-keep rounded-b-xl">
                    ※ {g.note}
                  </p>
                )}
              </li>
            );
          })}
        </ol>

        <p className="text-[11px] text-slate-600 break-keep">
          모두 마치면 목록의 <b className="text-[#B01E23]">[전학 처리]</b>로 스쿨버스 좌석·방과후 수강·학생 계정을 정리합니다.
        </p>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="min-h-11 sm:min-h-10">
            닫기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
