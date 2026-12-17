'use client';

import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, UserMinus } from 'lucide-react';

const REASON_CHIPS = ['원어민 교사', '베트남어 강사', '시간강사', '담당 업무 없음'];

interface HandoverExcludeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: { email: string; name: string; dept?: string } | null;
  onConfirm: (reason: string) => Promise<void>;
}

/** 교무부장: 업무 인수인계서 작성 대상에서 제외 (사유 선택·입력) */
export function HandoverExcludeDialog({ open, onOpenChange, target, onConfirm }: HandoverExcludeDialogProps) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  if (!target) return null;

  const submit = async () => {
    setBusy(true);
    try {
      await onConfirm(reason);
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
          <DialogTitle className="text-base font-bold">{target.name} 작성 대상 제외</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed break-keep">
            {target.dept ? `${target.dept} · ` : ''}이 교원은 올해 업무 인수인계서를 쓰지 않습니다.
            제출 현황과 작성 요청 팝업(웹·메신저)에서 빠지며, 아래 「제외된 교원」에서 언제든 다시 포함할 수 있습니다.
            비품 인계서 대상에는 영향이 없습니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="handover-exclude-reason" className="text-xs font-bold text-slate-700">
            제외 사유 (선택)
          </Label>
          <Input
            id="handover-exclude-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="예: 원어민 교사"
            className="h-9 text-sm"
            maxLength={60}
          />
          <div className="flex flex-wrap gap-1.5">
            {REASON_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setReason(c)}
                className="min-h-[32px] px-2.5 rounded-full border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            취소
          </Button>
          <Button type="button" onClick={submit} disabled={busy} className="gap-1.5">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserMinus className="w-4 h-4" />}
            <span>대상에서 제외</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
