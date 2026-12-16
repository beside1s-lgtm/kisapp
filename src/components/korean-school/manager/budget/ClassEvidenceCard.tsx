'use client';

import { useState } from 'react';
import { BellRing, CheckCheck, Download, FolderCheck, Loader2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { formatVnd } from '@/lib/inspection/inspectionRules';
import { budgetFileCount, budgetZipName, buildBudgetEvidenceZip, getBudgetStatus, saveBlob } from '@/lib/korean-school/budget';
import { formatYmdKo } from '@/lib/korean-school/format';
import { notifyBudgetDocsRequest, type KsSender } from '@/lib/korean-school/notify';
import { markKoreanSchoolBudgetRequested, setKoreanSchoolBudgetsConfirmed } from '@/lib/services/koreanSchoolBudgetService';
import type { KoreanSchoolBudget, KoreanSchoolClass, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { EmptyNote, SectionCard } from '../../shared/SectionCard';
import { BudgetRequestDialog } from './BudgetRequestDialog';
import { BudgetTable } from './BudgetTable';

/** 학급 증빙: 영수증·검수조서 제출 요청 · 일괄 확인 · 일괄 다운로드 */
export function ClassEvidenceCard({ term, classes, budgets, spentCls, me }: {
  term: KoreanSchoolTerm;
  classes: KoreanSchoolClass[]; // 정렬된 학급
  budgets: Map<string, KoreanSchoolBudget>;
  spentCls: Record<string, Record<string, number>>; // 학급별 항목 사용액
  me: KsSender;
}) {
  const { toast } = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [zipProgress, setZipProgress] = useState<string | null>(null);
  const sorted = classes;
  const byClass = budgets;
  const selectedClasses = sorted.filter((c) => selected.has(c.id));
  const submittedCount = sorted.filter((c) => ['submitted', 'confirmed'].includes(getBudgetStatus(byClass.get(c.id)))).length;
  const confirmedCount = sorted.filter((c) => byClass.get(c.id)?.confirmedAt).length;

  const onSelect = (ids: string[], on: boolean) => setSelected((prev) => {
    const next = new Set(prev);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    return next;
  });

  const sendRequest = async (input: { dueDate: string | null; note: string }) => {
    try {
      await markKoreanSchoolBudgetRequested(term.id, selectedClasses.map((c) => c.id), input, me);
    } catch (err: any) {
      toast({ variant: 'destructive', title: '요청을 기록하지 못했습니다', description: err?.message || String(err) });
      throw err;
    }
    // 메신저 발송 실패는 요청 기록과 격리 (notify 내부에서 catch)
    const sent = await notifyBudgetDocsRequest(
      selectedClasses.filter((c) => c.homeroomEmails?.length).map((c) => {
        const amount = byClass.get(c.id)?.amount || 0;
        return { classId: c.id, className: c.name, emails: c.homeroomEmails, amountText: amount ? `${formatVnd(amount)}동` : '' };
      }),
      term.label,
      { dueText: input.dueDate ? formatYmdKo(input.dueDate) : '', note: input.note },
      me,
    ).catch(() => 0);
    toast({
      title: `${selectedClasses.length}개 학급에 제출 요청을 기록했습니다`,
      description: sent ? `담임 ${sent}명에게 메신저 알림을 보냈습니다.` : '메신저 알림은 보내지 못했습니다(담임 미배정 또는 발송 실패).',
    });
  };

  const confirmSelected = async (on: boolean) => {
    const targets = on ? selectedClasses.filter((c) => budgetFileCount(byClass.get(c.id))) : selectedClasses.filter((c) => byClass.get(c.id)?.confirmedAt);
    if (!targets.length) {
      toast({ variant: 'destructive', title: on ? '선택한 학급 중 제출된 증빙이 없습니다' : '선택한 학급 중 확인한 학급이 없습니다' });
      return;
    }
    setConfirming(true);
    try {
      await setKoreanSchoolBudgetsConfirmed(term.id, targets.map((c) => c.id), on, me);
      toast({ title: on ? `${targets.length}개 학급을 확인 완료로 표시했습니다` : `${targets.length}개 학급 확인을 취소했습니다` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '처리하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setConfirming(false);
    }
  };

  const downloadZip = async () => {
    const pool = selectedClasses.length ? selectedClasses : sorted;
    const items = pool.map((cls) => ({ cls, budget: byClass.get(cls.id) })).filter((it): it is { cls: KoreanSchoolClass; budget: KoreanSchoolBudget } => !!budgetFileCount(it.budget));
    if (!items.length) {
      toast({ variant: 'destructive', title: '내려받을 증빙 파일이 없습니다' });
      return;
    }
    setZipProgress('0');
    try {
      const res = await buildBudgetEvidenceZip(items, (done, total) => setZipProgress(`${done}/${total}`));
      saveBlob(res.blob, budgetZipName(term.label));
      toast({
        title: `${items.length}개 학급 증빙 ${res.fileCount}건을 묶어 내려받았습니다`,
        description: res.failed.length ? `${res.failed.length}건은 묶지 못해 zip 안의 '_내려받지_못한_파일.txt'에 링크를 남겼습니다.` : undefined,
        variant: res.failed.length ? 'destructive' : 'default',
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '내려받지 못했습니다', description: err?.message || String(err) });
    } finally {
      setZipProgress(null);
    }
  };

  if (!sorted.length) return <EmptyNote>학급이 없습니다. [반 편성] 탭에서 학급을 먼저 만들어 주세요.</EmptyNote>;

  return (
    <SectionCard
      title="학급 증빙 (영수증 · 검수조서)"
      icon={<FolderCheck className="w-4 h-4" />}
      description={`제출 완료 ${submittedCount} / ${sorted.length}학급 · 확인 완료 ${confirmedCount}학급. 담임은 담임 화면 [예산] 탭에서 파일을 올리거나 검사검수 기능으로 검수조서를 상신합니다.`}
    >
      <div className="flex items-center gap-1.5 flex-wrap rounded-xl border border-slate-200 p-2">
        <span className="text-xs font-bold text-slate-700 whitespace-nowrap mr-auto">선택 {selectedClasses.length}학급</span>
        <Button size="sm" variant="outline" className="h-9 shrink-0" onClick={() => setRequestOpen(true)} disabled={!selectedClasses.length}>
          <BellRing className="w-4 h-4 mr-1" />제출 요청
        </Button>
        <Button size="sm" variant="outline" className="h-9 shrink-0" onClick={() => confirmSelected(true)} disabled={confirming || !selectedClasses.length}>
          {confirming ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <CheckCheck className="w-4 h-4 mr-1" />}일괄 확인
        </Button>
        <Button size="sm" variant="ghost" className="h-9 shrink-0" onClick={() => confirmSelected(false)} disabled={confirming || !selectedClasses.length}>
          <Undo2 className="w-4 h-4 mr-1" />확인 취소
        </Button>
        <Button size="sm" variant="secondary" className="h-9 shrink-0" onClick={downloadZip} disabled={zipProgress !== null}>
          {zipProgress !== null ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Download className="w-4 h-4 mr-1" />}
          {zipProgress !== null ? `묶는 중 ${zipProgress}` : selectedClasses.length ? '선택 일괄 다운로드' : '전체 일괄 다운로드'}
        </Button>
      </div>

      <BudgetTable classes={sorted} budgets={byClass} spentCls={spentCls} selected={selected} onSelect={onSelect} />

      <BudgetRequestDialog open={requestOpen} onOpenChange={setRequestOpen} targets={selectedClasses} onSend={sendRequest} />
    </SectionCard>
  );
}
