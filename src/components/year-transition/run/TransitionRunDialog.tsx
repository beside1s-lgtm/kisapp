'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { RUN_STEPS } from '@/lib/year-transition/types';
import type { RunStepState, TransitionRunDoc } from '@/lib/year-transition/types';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceYear: number;
  targetYear: number;
  /** 실행을 막는 사유 (비어 있으면 실행 가능) */
  blockers: string[];
  /** 실행 요약 (학생 수 등) */
  summaryLines: string[];
  run: TransitionRunDoc | null;
  busy: boolean;
  progress: string;
  error: string | null;
  onRun: () => void;
};

export function StepIcon({ state }: { state?: RunStepState }) {
  const s = state?.status || 'pending';
  if (s === 'done') return <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-label="완료" />;
  if (s === 'failed') return <XCircle className="w-4 h-4 text-rose-700 shrink-0" aria-label="실패" />;
  if (s === 'running') return <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" aria-label="진행 중" />;
  return <CircleDashed className="w-4 h-4 text-slate-400 shrink-0" aria-label="대기" />;
}

/** [학년도 전환] 최종 확인 + 단계별 진행 */
export function TransitionRunDialog({ open, onOpenChange, sourceYear, targetYear, blockers, summaryLines, run, busy, progress, error, onRun }: Props) {
  const [confirmText, setConfirmText] = useState('');
  const phrase = `${targetYear}학년도 전환`;
  const done = run?.status === 'completed';
  const resuming = run && (run.status === 'failed' || run.status === 'running') && !busy;

  useEffect(() => {
    if (!open) setConfirmText('');
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" onInteractOutside={(e) => busy && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>
            {sourceYear}학년도 → {targetYear}학년도 전환
          </DialogTitle>
          <DialogDescription className="break-keep">
            준비한 초안으로 조직도·담임·시설 담당·학생 학적·시스템 학년도를 한 번에 바꿉니다. 바꾸기 전 상태를 보관하므로 전환 직후에는 복원할 수 있습니다.
          </DialogDescription>
        </DialogHeader>

        {!busy && !done && blockers.length > 0 && (
          <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 space-y-1">
            <p className="text-sm font-bold text-rose-800 flex items-center gap-1.5">
              <XCircle className="w-4 h-4" /> 아직 실행할 수 없습니다
            </p>
            <ul className="list-disc pl-5 text-xs text-rose-900 space-y-0.5">
              {blockers.map((b) => (
                <li key={b} className="break-keep">{b}</li>
              ))}
            </ul>
          </div>
        )}

        {!done && (
          <ul className="text-xs text-slate-700 space-y-0.5 list-disc pl-5">
            {summaryLines.map((l) => (
              <li key={l} className="break-keep">{l}</li>
            ))}
          </ul>
        )}

        <ol className="rounded-lg border divide-y">
          {RUN_STEPS.map((s, i) => {
            const st = run?.steps?.[s.id];
            return (
              <li key={s.id} className="flex items-start gap-2 px-3 py-2">
                <StepIcon state={st} />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 break-keep">
                    {i + 1}. {s.label}
                  </div>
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
        {error && !busy && (
          <p className="text-sm text-rose-700 break-keep flex items-start gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
          </p>
        )}
        {done && (
          <p className="text-sm font-bold text-emerald-800 break-keep">
            {targetYear}학년도 전환이 완료되었습니다. 설정 &gt; 학사 일정 관리에서 새 학년도 학기·방학 날짜를 실제 날짜로 고쳐 주세요.
          </p>
        )}

        {!busy && !done && blockers.length === 0 && (
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-800">
              확인을 위해 <b className="text-destructive">{phrase}</b>을(를) 입력하세요. <span className="text-destructive" aria-hidden>*</span>
            </span>
            <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder={phrase} aria-required />
          </label>
        )}

        <DialogFooter className="gap-2">
          {done ? (
            <Button className="h-11 font-bold" onClick={() => window.location.reload()}>
              새 학년도 화면으로
            </Button>
          ) : (
            <>
              <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)} disabled={busy}>
                취소
              </Button>
              <Button
                className={cn('h-11 font-bold gap-1.5')}
                disabled={busy || blockers.length > 0 || confirmText.trim() !== phrase}
                onClick={onRun}
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {busy ? '전환 중' : resuming ? '실패한 단계부터 이어서 실행' : `${targetYear}학년도로 전환`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
