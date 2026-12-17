'use client';

import React, { useEffect, useState } from 'react';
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
import { Loader2, UserPlus } from 'lucide-react';

interface FixtureClaimDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: FixtureHandoverDocument | null;
  /** 내가 인수(후임자) / 관리자 지정 화면과 달리 공간 메모만 받는다 */
  onConfirm: (nextYearSpaceNote: string) => Promise<void>;
}

/** 후임자 직접 인수 확인 창: 차년도 사용 공간(이동·변경) 메모를 선택 입력 */
export function FixtureClaimDialog({ open, onOpenChange, document, onConfirm }: FixtureClaimDialogProps) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setNote('');
  }, [open]);

  if (!document) return null;
  const room = getFixtureRoomLabel(document);

  const submit = async () => {
    setBusy(true);
    try {
      await onConfirm(note);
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
          <DialogTitle className="text-base font-bold">{room} 비품 인계서 인수</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {document.authorName} 선생님이 작성한 비품 인계서({document.items?.length || 0}개 품목)를 내가 인수합니다.
            인수하면 인수 확인 대기로 바뀌고, 품목을 확인한 뒤 인수 확인·서명을 하면 됩니다.
            서명 전에는 [인수 취소]로 되돌릴 수 있습니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="fixture-claim-note" className="text-xs font-bold text-slate-700">
            차년도 사용 공간 (선택)
          </Label>
          <Input
            id="fixture-claim-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="예: 3학년 2반 → 4학년 1반 교실로 이동"
            className="h-9 text-sm"
            maxLength={100}
          />
          <p className="text-[11px] text-slate-500">교실이 바뀌거나 다른 용도로 쓰게 되면 적어 주세요. 인수 내역에 함께 남습니다.</p>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            취소
          </Button>
          <Button type="button" onClick={submit} disabled={busy} className="gap-1.5">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            <span>내가 인수</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
