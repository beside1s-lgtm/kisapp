'use client';

import { useEffect, useState } from 'react';
import { BellRing, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { KoreanSchoolClass } from '@/lib/types/koreanSchool';

/** 영수증·검수조서 제출 요청 창 (기한·안내 입력 → 담임 메신저 팝업) */
export function BudgetRequestDialog({ open, onOpenChange, targets, onSend }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targets: KoreanSchoolClass[];
  onSend: (input: { dueDate: string | null; note: string }) => Promise<void>;
}) {
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setDueDate('');
      setNote('');
    }
  }, [open]);

  const noHomeroom = targets.filter((c) => !c.homeroomEmails?.length);

  const send = async () => {
    setBusy(true);
    try {
      await onSend({ dueDate: dueDate || null, note: note.trim() });
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!busy) onOpenChange(v); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>영수증·검수조서 제출 요청</DialogTitle>
          <DialogDescription className="break-keep">
            {targets.length}개 학급 담임에게 메신저 팝업으로 요청합니다. 팝업의 [바로가기]를 누르면 담임 화면 예산 탭이 열립니다.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1">
            {targets.map((c) => (
              <span key={c.id} className={`text-[11px] font-bold rounded-md border px-1.5 py-0.5 whitespace-nowrap ${c.homeroomEmails?.length ? 'bg-slate-50 border-slate-300 text-slate-800' : 'bg-rose-50 border-rose-300 text-rose-800'}`}>
                {c.name}{c.homeroomEmails?.length ? '' : ' (담임 없음)'}
              </span>
            ))}
          </div>
          {noHomeroom.length > 0 && (
            <p className="text-xs font-bold text-destructive break-keep">담임이 없는 {noHomeroom.length}개 학급은 요청 기록만 남고 알림은 가지 않습니다.</p>
          )}
          <div className="space-y-1">
            <Label htmlFor="ks-budget-due" className="text-xs font-bold">제출 기한 (선택)</Label>
            <Input id="ks-budget-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-10" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-budget-note" className="text-xs font-bold">안내 (선택)</Label>
            <Textarea id="ks-budget-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="예: 학기말 정산을 위해 사용한 영수증 원본 사진도 함께 올려 주세요." />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>취소</Button>
          <Button onClick={send} disabled={busy || !targets.length}>
            {busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <BellRing className="w-4 h-4 mr-1.5" />}요청 보내기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
