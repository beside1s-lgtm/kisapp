'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { createEmptyInspection, InspectionForm } from '@/components/teacher/inspection/InspectionForm';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getInspectionWitness } from '@/lib/services/inspectionService';
import { linkKoreanSchoolBudgetInspection } from '@/lib/services/koreanSchoolBudgetService';
import type { InspectionData } from '@/lib/types/inspection';
import type { KoreanSchoolClass, KoreanSchoolTerm, KsBudgetCategory } from '@/lib/types/koreanSchool';

/**
 * 검사검수 기능(물품 검수조서)을 그대로 띄워 작성·상신하고,
 * 상신된 결재 문서를 이 학급 예산에 연결한다. (결재선: 검수자 본인 → 입회자 교감)
 */
export function KsInspectionDialog({ open, onOpenChange, term, cls, categories }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  term: KoreanSchoolTerm;
  cls: KoreanSchoolClass;
  /** 우리 반에 배분된 학급별 예산 항목 (학급운영비·학습준비물비 등) */
  categories: KsBudgetCategory[];
}) {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [witness, setWitness] = useState<{ email: string; name: string } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [initialData, setInitialData] = useState<InspectionData | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [categoryId, setCategoryId] = useState('');
  useEffect(() => {
    if (open) setCategoryId((prev) => (categories.some((c) => c.id === prev) ? prev : categories[0]?.id || ''));
  }, [open, categories]);
  const categoryName = categories.find((c) => c.id === categoryId)?.name || '학급 운영';

  useEffect(() => {
    if (!open) return;
    setLoaded(false);
    getInspectionWitness()
      .then((w) => {
        setWitness(w);
        const base = createEmptyInspection(profile?.name || '', w);
        setInitialData({ ...base, projectName: `한글학교 ${cls.name} ${categoryName}` });
        setFormKey((k) => k + 1);
      })
      .catch(() => setWitness(null))
      .finally(() => setLoaded(true));
  }, [open, cls.name, profile?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmitted = async (res: { docId: string; docNo?: string; data: InspectionData }) => {
    if (!profile || !res.docId) {
      onOpenChange(false);
      return;
    }
    try {
      await linkKoreanSchoolBudgetInspection(term.id, cls.id, {
        docId: res.docId,
        docNo: res.docNo,
        title: `물품 검수조서 - ${res.data.projectName.trim()}`,
        totalAmount: Number(res.data.totalAmount) || 0,
        categoryId: categoryId || undefined,
        submittedAt: new Date().toISOString(),
        submittedBy: (profile.email || '').toLowerCase(),
        submittedByName: profile.name || '',
      });
      toast({ title: '검수조서를 학급 예산에 제출했습니다', description: '교감 결재와 별도로 한글학교 담당자 화면에 제출로 표시됩니다.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '상신은 됐지만 예산에 연결하지 못했습니다', description: err?.message || String(err) });
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[calc(100vw-1rem)] max-h-[92vh] overflow-y-auto overscroll-contain p-3 sm:p-5">
        <DialogHeader>
          <DialogTitle>검수조서 작성 · {cls.name}</DialogTitle>
          <DialogDescription className="break-keep">
            교원 서비스 [검사검수]와 같은 양식입니다. 상신하면 교감(입회자) 결재로 올라가고, 이 학급 예산의 검수조서로 함께 제출됩니다.
          </DialogDescription>
        </DialogHeader>
        {categories.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-2">
            <span className="text-xs font-bold text-slate-800 whitespace-nowrap">예산 항목 <span className="text-destructive">*</span></span>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger className="h-10 flex-1 min-w-0 max-w-[240px] bg-white" aria-label="예산 항목"><SelectValue /></SelectTrigger>
              <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
            <span className="hidden sm:inline text-[11px] text-slate-600 break-keep">검수조서 금액이 이 항목 사용액으로 들어갑니다.</span>
          </div>
        )}
        {!profile || !loaded || !initialData ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-600"><Loader2 className="w-4 h-4 animate-spin" />불러오는 중…</div>
        ) : (
          <InspectionForm
            key={formKey}
            profile={profile}
            witness={witness}
            initialData={initialData}
            defaultHolder={profile.name || ''}
            onSubmitted={onSubmitted}
            onDraftsChanged={() => {}}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
