'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';

interface Props {
  /** 저장된 확정일 (yyyy-MM-dd, 없으면 '') */
  value: string;
  studentName: string;
  onSave: (date: string | null) => Promise<{ success: boolean; error?: string }>;
}

/**
 * 전출 요청 표의 '확정일' 칸: 학적 담당자가 날짜를 고르고 [저장].
 * 확정일 다음 날부터 학급 명단에서 빠지고, 신청한 담임에게 메신저 알림이 간다.
 */
export function TransferConfirmedDateCell({ value, studentName, onSave }: Props) {
  const { toast } = useToast();
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);

  useEffect(() => setDraft(value), [value]);

  const dirty = draft !== value;

  const save = async () => {
    if (saving || !dirty) return;
    setSaving(true);
    try {
      const res = await onSave(draft || null);
      if (res.success) {
        toast({
          title: draft ? '확정일 저장 완료' : '확정일 삭제 완료',
          description: draft
            ? `${studentName} 학생은 ${draft}까지 학급 명단에 남습니다. 담임에게 알렸습니다.`
            : `${studentName} 학생은 예정일 기준으로 다시 관리됩니다.`,
        });
      } else {
        toast({ variant: 'destructive', title: '확정일 저장 실패', description: res.error });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-1">
      <Input
        type="date"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        aria-label={`${studentName} 전출 확정일`}
        className="h-9 w-[140px] text-xs"
      />
      <Button
        type="button"
        size="sm"
        variant={dirty ? 'default' : 'outline'}
        disabled={!dirty || saving}
        onClick={save}
        className="h-9 px-2 text-xs shrink-0"
      >
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
        <span className="ml-1">저장</span>
      </Button>
    </div>
  );
}
