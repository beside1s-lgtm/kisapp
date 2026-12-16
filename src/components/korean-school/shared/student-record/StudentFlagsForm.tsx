'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { KS_PLACEMENT_LEVELS } from '@/lib/korean-school/constants';
import { updateKoreanSchoolStudentFlags } from '@/lib/services/koreanSchoolRecordService';
import type { KoreanSchoolStudent, KsLevel } from '@/lib/types/koreanSchool';

/** 반 편성 참고 수준 · 요주의 표시 */
export function StudentFlagsForm({ termId, student }: { termId: string; student: KoreanSchoolStudent }) {
  const { toast } = useToast();
  const [level, setLevel] = useState<KsLevel>(student.level || '');
  const [caution, setCaution] = useState(!!student.caution);
  const [reason, setReason] = useState(student.cautionReason || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLevel(student.level || '');
    setCaution(!!student.caution);
    setReason(student.cautionReason || '');
  }, [student.id, student.level, student.caution, student.cautionReason]);

  const dirty = level !== (student.level || '') || caution !== !!student.caution || reason.trim() !== (student.cautionReason || '');

  const save = async () => {
    setBusy(true);
    try {
      await updateKoreanSchoolStudentFlags(termId, student.id, { level, caution, cautionReason: caution ? reason.trim() : '' });
      toast({ title: '저장했습니다' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="space-y-1">
        <Label className="text-xs font-bold">반 편성 참고 수준</Label>
        <div className="flex gap-1.5" role="radiogroup" aria-label="반 편성 참고 수준">
          {(['', ...KS_PLACEMENT_LEVELS] as KsLevel[]).map((v) => (
            <Button
              key={v || 'none'}
              type="button"
              role="radio"
              aria-checked={level === v}
              size="sm"
              variant={level === v ? 'default' : 'outline'}
              className="h-9 min-w-[52px] text-xs"
              onClick={() => setLevel(v)}
            >
              {v || '없음'}
            </Button>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm cursor-pointer min-h-[36px]">
        <Checkbox checked={caution} onCheckedChange={(v) => setCaution(v === true)} />
        <span className="font-bold text-rose-800">요주의 학생</span>
        <span className="text-xs text-slate-600">반 편성 때 한 반에 몰리지 않게 나눕니다</span>
      </label>
      {caution && (
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="요주의 사유 (예: 수업 중 다툼이 잦음)" className="h-9 text-sm" maxLength={200} />
      )}
      <div className="flex justify-end">
        <Button size="sm" className="h-9" onClick={save} disabled={busy || !dirty}>
          {busy && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}저장
        </Button>
      </div>
    </div>
  );
}
