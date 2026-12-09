'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { RESTORE_STEPS } from '@/lib/services/yearTransitionRunService';
import type { TransitionRunDoc } from '@/lib/year-transition/types';
import { StepIcon } from './TransitionRunDialog';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  run: TransitionRunDoc;
  busy: boolean;
  progress: string;
  error: string | null;
  onRestore: () => void;
};

/** 학년도 전환 되돌리기 (보관본으로 복원) */
export function RestoreDialog({ open, onOpenChange, run, busy, progress, error, onRestore }: Props) {
  const [text, setText] = useState('');
  const phrase = `${run.targetYear}학년도 전환 취소`;
  const restored = run.status === 'restored';

  useEffect(() => {
    if (!open) setText('');
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" onInteractOutside={(e) => busy && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{run.targetYear}학년도 전환 되돌리기</DialogTitle>
          <DialogDescription className="break-keep">
            전환 직전에 보관한 상태로 조직도·시설 담당·학생 학년/반/번호·시스템 학년도를 되돌립니다.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-1 break-keep">
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" /> 되돌리기 전에 확인하세요
          </p>
          <ul className="list-disc pl-5 space-y-0.5">
            <li>전환 뒤 새로 쌓인 자료(새 학년도 출석·결재·학급 기록 등)는 지워지지 않고 남습니다.</li>
            <li>전환 뒤 조직도·시설을 고쳤다면 그 내용은 보관본으로 덮어씁니다.</li>
            <li>전환 뒤 고친 새 학년도 학사일정은 보관해 두었다가 다시 전환할 때 불러옵니다.</li>
          </ul>
        </div>

        <ol className="rounded-lg border divide-y">
          {RESTORE_STEPS.map((s, i) => {
            const st = run.restoreSteps?.[s.id];
            return (
              <li key={s.id} className="flex items-start gap-2 px-3 py-2">
                <StepIcon state={st} />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 break-keep">{i + 1}. {s.label}</div>
                  {st?.detail && <div className="text-xs text-slate-600 break-keep">{st.detail}</div>}
                  {st?.error && <div className="text-xs text-rose-700 break-keep">{st.error}</div>}
                </div>
              </li>
            );
          })}
        </ol>

        {busy && (
          <p className="text-sm text-primary font-bold flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> {progress || '진행 중'} — 창을 닫거나 새로고침하지 마세요.
          </p>
        )}
        {error && !busy && <p className="text-sm text-rose-700 break-keep">{error}</p>}
        {restored && <p className="text-sm font-bold text-emerald-800">복원이 완료되었습니다.</p>}

        {!busy && !restored && (
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-800">
              확인을 위해 <b className="text-destructive">{phrase}</b>을(를) 입력하세요. <span className="text-destructive" aria-hidden>*</span>
            </span>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={phrase} aria-required />
          </label>
        )}

        <DialogFooter className="gap-2">
          {restored ? (
            <Button className="h-11 font-bold" onClick={() => window.location.reload()}>
              새로고침
            </Button>
          ) : (
            <>
              <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)} disabled={busy}>
                취소
              </Button>
              <Button variant="destructive" className="h-11 font-bold gap-1.5" disabled={busy || text.trim() !== phrase} onClick={onRestore}>
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {busy ? '되돌리는 중' : '전환 되돌리기'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
