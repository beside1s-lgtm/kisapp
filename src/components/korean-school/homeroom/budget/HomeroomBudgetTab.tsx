'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardCheck, FileCheck2, Loader2, Receipt, Upload, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { formatVnd } from '@/lib/inspection/inspectionRules';
import { getBudgetStatus, KS_BUDGET_STATUS_LABELS, KS_BUDGET_STATUS_STYLES } from '@/lib/korean-school/budget';
import { collectSpends, emptyBudgetPlan, spentByClass, sumValues } from '@/lib/korean-school/budgetPlan';
import { formatDateTime, formatYmdKo } from '@/lib/korean-school/format';
import {
  onKoreanSchoolBudgetExpensesUpdate,
  onKoreanSchoolBudgetPlanUpdate,
  onKoreanSchoolBudgetsUpdate,
  removeKoreanSchoolBudgetFile,
  unlinkKoreanSchoolBudgetInspection,
  uploadKoreanSchoolBudgetFiles,
} from '@/lib/services/koreanSchoolBudgetService';
import type { KoreanSchoolBudget, KoreanSchoolBudgetExpense, KoreanSchoolBudgetPlan, KoreanSchoolClass, KoreanSchoolTerm, KsBudgetFileKind, KsBudgetInspectionLink, KsUploadedFile } from '@/lib/types/koreanSchool';
import { BudgetFileList, BudgetInspectionDocList } from '../../shared/BudgetFileList';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import { SectionCard } from '../../shared/SectionCard';
import { KsInspectionDialog } from './KsInspectionDialog';

const MAX_MB = 50;
const MAX_FILES = 10;
const ACCEPT = 'image/*,application/pdf,.hwp,.hwpx,.doc,.docx,.xls,.xlsx';

/** 담임 예산 탭: 우리 반 예산 확인 · 영수증 올리기 · 검수조서(검사검수 작성 또는 파일) 제출 */
export function HomeroomBudgetTab({ term, cls, me }: { term: KoreanSchoolTerm; cls: KoreanSchoolClass; me: { email: string; name?: string } }) {
  const { toast } = useToast();
  const [budget, setBudget] = useState<KoreanSchoolBudget | null>(null);
  const [uploading, setUploading] = useState<KsBudgetFileKind | null>(null);
  const [inspectionOpen, setInspectionOpen] = useState(false);
  const [removing, setRemoving] = useState<{ kind: KsBudgetFileKind; file: KsUploadedFile } | { link: KsBudgetInspectionLink } | null>(null);
  const receiptRef = useRef<HTMLInputElement>(null);
  const inspectionRef = useRef<HTMLInputElement>(null);

  const [plan, setPlan] = useState<KoreanSchoolBudgetPlan>(emptyBudgetPlan());
  const [expenses, setExpenses] = useState<KoreanSchoolBudgetExpense[]>([]);

  useEffect(() => onKoreanSchoolBudgetsUpdate(term.id, (rows) => setBudget(rows.find((b) => b.classId === cls.id) || null)), [term.id, cls.id]);
  useEffect(() => onKoreanSchoolBudgetPlanUpdate(term.id, setPlan), [term.id]);
  useEffect(() => onKoreanSchoolBudgetExpensesUpdate(term.id, (rows) => setExpenses(rows.filter((e) => e.classId === cls.id))), [term.id, cls.id]);

  // 우리 반에 배분된 학급별 항목 · 사용액 (담당자 집행 기록 + 우리 반 전자 검수조서)
  const perClassCats = plan.categories.filter((c) => c.kind === 'per_class');
  const used = useMemo(() => {
    const ids = new Set(perClassCats.map((c) => c.id));
    const spends = collectSpends(plan, budget ? [budget] : [], expenses).filter((x) => ids.has(x.categoryId));
    return spentByClass(spends)[cls.id] || {};
  }, [plan, budget, expenses, cls.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const alloc = budget?.allocations || {};

  const status = getBudgetStatus(budget);
  const amount = budget?.amount || 0;
  const spent = sumValues(used);
  const locked = !!budget?.confirmedAt;

  const upload = async (kind: KsBudgetFileKind, list: FileList | null) => {
    const files = Array.from(list || []);
    if (!files.length) return;
    const big = files.find((f) => f.size > MAX_MB * 1024 * 1024);
    if (big) {
      toast({ variant: 'destructive', title: `${MAX_MB}MB가 넘는 파일은 올릴 수 없습니다`, description: big.name });
      return;
    }
    if (files.length > MAX_FILES) {
      toast({ variant: 'destructive', title: `한 번에 ${MAX_FILES}개까지 올릴 수 있습니다` });
      return;
    }
    setUploading(kind);
    try {
      await uploadKoreanSchoolBudgetFiles(term.id, cls.id, kind, files, me);
      toast({ title: `${kind === 'receipt' ? '영수증' : '검수조서'} ${files.length}개를 올렸습니다`, description: '한글학교 담당자 화면에 제출로 표시됩니다.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '올리지 못했습니다', description: err?.message || String(err) });
    } finally {
      setUploading(null);
      if (receiptRef.current) receiptRef.current.value = '';
      if (inspectionRef.current) inspectionRef.current.value = '';
    }
  };

  const confirmRemove = async () => {
    if (!removing) return;
    try {
      if ('link' in removing) await unlinkKoreanSchoolBudgetInspection(term.id, cls.id, removing.link);
      else await removeKoreanSchoolBudgetFile(term.id, cls.id, removing.kind, removing.file);
      toast({ title: '삭제했습니다' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '삭제하지 못했습니다', description: err?.message || String(err) });
    }
    setRemoving(null);
  };

  return (
    <div className="space-y-3">
      <SectionCard title="우리 반 예산" icon={<Wallet className="w-4 h-4" />} description={plan.status === 'confirmed'
        ? `${term.label} · 확정된 예산 편성에서 우리 반 학생 ${budget?.studentCount ?? 0}명 기준으로 배분된 금액입니다.`
        : `${term.label} · 한글학교 담당자가 예산을 편성하는 중입니다. 확정되면 우리 반 예산이 표시됩니다.`}>
        <div className="grid grid-cols-3 gap-2">
          {[
            ['배분 예산', amount ? `${formatVnd(amount)}동` : '미배분'],
            ['사용액', `${formatVnd(spent)}동`],
            ['잔액', amount ? `${formatVnd(amount - spent)}동` : '-'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-slate-200 bg-slate-50 p-2 min-w-0">
              <div className="text-[11px] font-bold text-slate-600">{k}</div>
              <div className={`text-sm sm:text-base font-black truncate ${k === '잔액' && amount - spent < 0 ? 'text-destructive' : 'text-slate-900'}`}>{v}</div>
            </div>
          ))}
        </div>
        {perClassCats.length > 0 && amount > 0 && (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="text-left font-bold px-2 py-1.5 whitespace-nowrap">예산 항목</th>
                  <th className="text-right font-bold px-2 py-1.5 whitespace-nowrap">배분</th>
                  <th className="text-right font-bold px-2 py-1.5 whitespace-nowrap">사용</th>
                  <th className="text-right font-bold px-2 py-1.5 whitespace-nowrap">잔액</th>
                </tr>
              </thead>
              <tbody>
                {perClassCats.map((c) => {
                  const a = alloc[c.id] || 0;
                  const u = used[c.id] || 0;
                  return (
                    <tr key={c.id} className="border-t border-slate-200">
                      <td className="px-2 py-1.5 font-bold whitespace-nowrap">{c.name}<span className="font-normal text-slate-600"> (1인 {formatVnd(c.perStudent)}동)</span></td>
                      <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{formatVnd(a)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{formatVnd(u)}</td>
                      <td className={`px-2 py-1.5 text-right font-bold tabular-nums whitespace-nowrap ${a - u < 0 ? 'text-destructive' : ''}`}>{formatVnd(a - u)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {budget?.purpose && <p className="text-xs text-slate-700 break-keep"><b>용도·안내</b> {budget.purpose}</p>}
        <div className="flex items-center gap-1.5 flex-wrap text-xs">
          <span className={`inline-block font-bold rounded-md border px-1.5 py-0.5 whitespace-nowrap ${KS_BUDGET_STATUS_STYLES[status]}`}>{KS_BUDGET_STATUS_LABELS[status]}</span>
          {budget?.requestedAt && !locked && (
            <span className="font-bold text-[#B01E23] break-keep">
              제출 요청 {formatDateTime(budget.requestedAt)}{budget.dueDate ? ` · 기한 ${formatYmdKo(budget.dueDate)}까지` : ''}
            </span>
          )}
          {locked && <span className="text-emerald-800 font-bold">담당자 확인 완료 ({formatDateTime(budget!.confirmedAt)})</span>}
        </div>
        {budget?.requestNote && !locked && <p className="text-xs text-slate-800 bg-amber-50 border border-amber-300 rounded-lg p-2 break-keep">{budget.requestNote}</p>}
      </SectionCard>

      <SectionCard
        title="영수증"
        icon={<Receipt className="w-4 h-4" />}
        description="사용한 영수증 사진이나 PDF를 올려 주세요. 여러 장을 한 번에 고를 수 있습니다."
        actions={
          <>
            <input ref={receiptRef} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => upload('receipt', e.target.files)} />
            <Button size="sm" className="h-10" onClick={() => receiptRef.current?.click()} disabled={!!uploading}>
              {uploading === 'receipt' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Upload className="w-4 h-4 mr-1.5" />}영수증 올리기
            </Button>
          </>
        }
      >
        <BudgetFileList files={budget?.receipts || []} onRemove={locked ? undefined : (file) => setRemoving({ kind: 'receipt', file })} />
      </SectionCard>

      <SectionCard
        title="검수조서"
        icon={<FileCheck2 className="w-4 h-4" />}
        description="[검수조서 작성]은 교원 서비스 검사검수와 같은 양식으로 작성해 교감 결재로 상신하고 이 학급 예산에 함께 제출합니다. 이미 만든 검수조서 파일이 있으면 [파일 올리기]를 쓰세요."
        actions={
          <>
            <input ref={inspectionRef} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => upload('inspection', e.target.files)} />
            <Button size="sm" className="h-10" onClick={() => setInspectionOpen(true)}>
              <ClipboardCheck className="w-4 h-4 mr-1.5" />검수조서 작성
            </Button>
            <Button size="sm" variant="outline" className="h-10" onClick={() => inspectionRef.current?.click()} disabled={!!uploading}>
              {uploading === 'inspection' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Upload className="w-4 h-4 mr-1.5" />}파일 올리기
            </Button>
          </>
        }
      >
        <div className="space-y-1">
          <BudgetInspectionDocList docs={budget?.inspectionDocs || []} onUnlink={locked ? undefined : (link) => setRemoving({ link })} />
          {(budget?.inspections.length || !budget?.inspectionDocs.length) ? (
            <BudgetFileList files={budget?.inspections || []} onRemove={locked ? undefined : (file) => setRemoving({ kind: 'inspection', file })} />
          ) : null}
        </div>
      </SectionCard>

      <KsInspectionDialog open={inspectionOpen} onOpenChange={setInspectionOpen} term={term} cls={cls} categories={perClassCats} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(v) => !v && setRemoving(null)}
        title={removing && 'link' in removing ? '검수조서 연결을 해제할까요?' : '파일을 삭제할까요?'}
        description={removing && 'link' in removing
          ? '학급 예산 제출 목록에서만 빠집니다. 결재 문서는 그대로 남습니다.'
          : '올린 파일이 삭제되며 되돌릴 수 없습니다.'}
        confirmLabel={removing && 'link' in removing ? '연결 해제' : '삭제'}
        destructive
        onConfirm={confirmRemove}
      />
    </div>
  );
}
