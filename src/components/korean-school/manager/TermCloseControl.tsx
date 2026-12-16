'use client';

import { useMemo, useState } from 'react';
import { Flag, Loader2, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { formatDateTime } from '@/lib/korean-school/format';
import { closeKoreanSchoolTerm, previewTermClose, reopenKoreanSchoolTerm, type KsActor } from '@/lib/services/koreanSchoolRecordService';
import type { KoreanSchoolClass, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { ConfirmDialog } from '../shared/ConfirmDialog';

/** 학기 종료: 수료 처리 + 스쿨버스 명단 정리 / 종료 취소 */
export function TermCloseControl({ term, students, classes, me }: {
  term: KoreanSchoolTerm;
  students: KoreanSchoolStudent[];
  classes: KoreanSchoolClass[];
  me: KsActor;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => previewTermClose(students, classes), [students, classes]);

  const close = async () => {
    setBusy(true);
    try {
      const r = await closeKoreanSchoolTerm(term, students, classes, me);
      setOpen(false);
      toast({
        variant: r.bus.skipped.length ? 'destructive' : 'default',
        title: `${term.label}을(를) 종료했습니다`,
        description: [
          `수료 ${r.completed}명${r.notCompleted ? `, 미수료 ${r.notCompleted}명` : ''}`,
          `스쿨버스 명단에서 ${r.bus.removedStudentIds.length}명을 빼고 좌석 ${r.bus.seatsFreed}개를 비웠습니다.`,
          r.bus.skipped.length ? `빼지 못한 학생: ${r.bus.skipped.map((s) => `${s.name}(${s.reason})`).join(', ')}` : '',
        ].filter(Boolean).join(' '),
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '학기를 종료하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setBusy(false);
    }
  };

  if (term.closedAt) {
    return (
      <div className="flex items-center gap-1.5">
        <Badge variant="outline" className="bg-slate-200 text-slate-800 border-slate-400 text-[11px] font-bold whitespace-nowrap" title={`종료: ${formatDateTime(term.closedAt)} ${term.closedByName || ''}`}>
          <Flag className="w-3 h-3 mr-1" />종료된 학기
        </Badge>
        <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setReopen(true)}>
          <RotateCcw className="w-3.5 h-3.5 mr-1" />종료 취소
        </Button>
        <ConfirmDialog
          open={reopen}
          onOpenChange={setReopen}
          title="학기 종료를 취소할까요?"
          description="학기가 다시 진행 중으로 바뀝니다. 스쿨버스 명단은 되살아나지 않으니, 필요하면 [반 편성] 탭에서 [스쿨버스로 보내기]를 다시 눌러 주세요. 다시 종료하면 수료 여부를 새로 기록합니다."
          confirmLabel="종료 취소"
          onConfirm={async () => {
            try {
              await reopenKoreanSchoolTerm(term.id);
              toast({ title: '학기 종료를 취소했습니다' });
            } catch (err: any) {
              toast({ variant: 'destructive', title: '취소하지 못했습니다', description: err?.message || String(err) });
            }
          }}
        />
      </div>
    );
  }

  return (
    <>
      <Button size="sm" variant="outline" className="h-8 text-xs text-rose-800 border-rose-300" onClick={() => setOpen(true)}>
        <Flag className="w-3.5 h-3.5 mr-1" />학기 종료
      </Button>
      <Dialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{term.label}을(를) 종료할까요?</DialogTitle>
            <DialogDescription className="break-keep">평가와 수상 입력을 마친 뒤 종료해 주세요. 종료하면 아래 내용이 처리됩니다.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2 text-sm text-slate-800">
            <li className="rounded-lg bg-emerald-50 border border-emerald-200 p-2 break-keep">
              <b>수료 {preview.completed.length}명</b> — 확정되고 학급에 배정된 학생. 다음 학기에 다시 신청하면 수료 이력이 보입니다.
            </li>
            {preview.notCompleted.length > 0 && (
              <li className="rounded-lg bg-amber-50 border border-amber-200 p-2 break-keep">
                <b>미수료 {preview.notCompleted.length}명</b> — 확정했지만 학급에 배정되지 않은 학생: {preview.notCompleted.map((s) => s.name).join(', ')}
              </li>
            )}
            <li className="rounded-lg bg-sky-50 border border-sky-200 p-2 break-keep">
              <b>스쿨버스 명단에서 {preview.busLinked.length}명 빼기</b> — 토요일 버스 좌석도 빈자리로 돌립니다. 지난 승차 기록은 남습니다.
            </li>
            <li className="text-xs text-slate-600 break-keep">학생 명단·출석부·평가·수상·메모는 지우지 않고 이 학기 기록으로 남깁니다.</li>
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>취소</Button>
            <Button variant="destructive" onClick={close} disabled={busy}>
              {busy && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}학기 종료
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
