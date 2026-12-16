'use client';

import { useEffect, useState } from 'react';
import { ListChecks, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { DEFAULT_KS_EVAL_AREAS, KS_ACHIEVEMENT_LEVELS } from '@/lib/korean-school/constants';
import { updateKoreanSchoolTerm } from '@/lib/services/koreanSchoolService';
import type { KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { ChipListEditor } from '../../shared/ChipListEditor';
import { SectionCard } from '../../shared/SectionCard';

/** 강좌별 학기말 평가 영역 (통지표 항목) */
export function EvaluationAreasCard({ term }: { term: KoreanSchoolTerm }) {
  const { toast } = useToast();
  const [areas, setAreas] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);

  const sourceKey = JSON.stringify([term.id, term.courses, term.evaluationAreas]);
  useEffect(() => {
    const next: Record<string, string[]> = {};
    term.courses.forEach((c) => { next[c] = term.evaluationAreas?.[c] || DEFAULT_KS_EVAL_AREAS[c] || []; });
    setAreas(next);
  }, [sourceKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    setSaving(true);
    try {
      await updateKoreanSchoolTerm(term.id, { evaluationAreas: areas });
      toast({ title: '평가 영역을 저장했습니다' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="평가 영역 (통지표 항목)"
      icon={<ListChecks className="w-4 h-4" />}
      description={`담임은 영역마다 성취 수준(${KS_ACHIEVEMENT_LEVELS.join(' · ')})을 고르고 종합 의견을 씁니다.`}
      actions={
        <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}저장
        </Button>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {term.courses.map((c) => (
          <div key={c} className="space-y-1">
            <Label className="text-xs font-bold">{c}</Label>
            <ChipListEditor values={areas[c] || []} onChange={(v) => setAreas((p) => ({ ...p, [c]: v }))} placeholder="예: 듣기, 말하기" />
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
