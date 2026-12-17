'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { FixtureHandoverDocument } from '@/lib/types/fixtureHandover';
import { getFixtureRoomLabel } from '@/lib/services/fixtureSuccessorClaimService';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { Loader2, Archive } from 'lucide-react';

const REASON_CHIPS = ['교실 폐실', '특별실 통합', '용도 변경', '학급 감축'];

interface FixtureNoSuccessorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: FixtureHandoverDocument | null;
  onConfirm: (input: { reason: string; disposition: string }) => Promise<void>;
}

/** 인수인계 관리자: 인수 불필요(폐실·통합) 처리 → 인수자 없이 교감 결재로 */
export function FixtureNoSuccessorDialog({ open, onOpenChange, document, onConfirm }: FixtureNoSuccessorDialogProps) {
  const [reason, setReason] = useState('');
  const [disposition, setDisposition] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reasonRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setReason('');
    setDisposition('');
    setError('');
  }, [open]);

  if (!document) return null;
  const room = getFixtureRoomLabel(document);

  const submit = async () => {
    if (!reason.trim()) {
      setError('인수 불필요 사유를 입력하거나 아래 항목에서 골라 주세요.');
      reasonRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await onConfirm({ reason, disposition });
      onOpenChange(false);
    } catch {
      // 실패 시 창을 열어 둔다 (오류 안내는 호출부 토스트)
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">{room} 인수 불필요 처리</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            교실이 없어지거나 통합되어 받을 사람이 없는 경우에 사용합니다.
            처리하면 인수자 없이 교감 결재 대기로 넘어가고, 결재 후 보관됩니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="fixture-nosucc-reason" className="text-xs font-bold text-slate-700">
            사유 <span className="text-destructive" aria-hidden>*</span>
            <span className="sr-only">(필수)</span>
          </Label>
          <Input
            id="fixture-nosucc-reason"
            ref={reasonRef}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError('');
            }}
            placeholder="예: 3학년 학급 감축으로 3학년 5반 교실 폐실"
            className={cn('h-9 text-sm', error && 'border-destructive')}
            maxLength={120}
            aria-invalid={Boolean(error)}
          />
          <div className="flex flex-wrap gap-1.5">
            {REASON_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setReason(c);
                  setError('');
                }}
                className="min-h-[32px] px-2.5 rounded-full border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                {c}
              </button>
            ))}
          </div>
          {error && <p className="text-[11px] text-destructive">{error}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="fixture-nosucc-disp" className="text-xs font-bold text-slate-700">
            비품 처리 방법 (선택)
          </Label>
          <Input
            id="fixture-nosucc-disp"
            value={disposition}
            onChange={(e) => setDisposition(e.target.value)}
            placeholder="예: 비품 창고 이관, 4학년 1반으로 이동 배치"
            className="h-9 text-sm"
            maxLength={120}
          />
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            취소
          </Button>
          <Button type="button" variant="secondary" onClick={submit} disabled={busy} className="gap-1.5">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
            <span>인수 불필요로 처리</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
