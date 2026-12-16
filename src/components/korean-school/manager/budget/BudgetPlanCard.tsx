'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Lock, PencilLine, Plus, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { formatVnd } from '@/lib/inspection/inspectionRules';
import {
  categoryPlanned,
  changedCountClasses,
  computeClassAllocations,
  KS_BUDGET_KIND_LABELS,
  newCategoryId,
  planTotal,
  sumCounts,
  sumValues,
} from '@/lib/korean-school/budgetPlan';
import { formatDateTime } from '@/lib/korean-school/format';
import type { KoreanSchoolBudgetPlan, KoreanSchoolClass, KsBudgetCategory, KsBudgetCategoryKind } from '@/lib/types/koreanSchool';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import { MoneyInput } from '../../shared/MoneyInput';
import { SectionCard } from '../../shared/SectionCard';

/** 예산 편성: 총액 → 항목별 편성(공통 금액 / 학급별 1인당 단가) → 확정 시 학급에 학생 수대로 배분 */
export function BudgetPlanCard({ plan, classes, counts, onSaveDraft, onConfirm, onReopen }: {
  plan: KoreanSchoolBudgetPlan;
  classes: KoreanSchoolClass[];
  counts: Record<string, number>;
  onSaveDraft: (draft: Pick<KoreanSchoolBudgetPlan, 'totalAmount' | 'categories'>) => Promise<void>;
  onConfirm: (draft: Pick<KoreanSchoolBudgetPlan, 'totalAmount' | 'categories'>) => Promise<void>;
  onReopen: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [total, setTotal] = useState(plan.totalAmount);
  const [cats, setCats] = useState<KsBudgetCategory[]>(plan.categories);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const locked = plan.status === 'confirmed';

  // 서버 편성이 바뀌면 (고치는 중이 아닐 때) 화면 값을 맞춘다
  useEffect(() => {
    if (dirty) return;
    setTotal(plan.totalAmount);
    setCats(plan.categories);
  }, [plan, dirty]);

  const draft = { totalAmount: total, categories: cats };
  const draftPlan: KoreanSchoolBudgetPlan = { ...plan, ...draft };
  const studentTotal = sumCounts(counts);
  const planned = planTotal(draftPlan, counts);
  const left = total - planned;
  const allocations = useMemo(() => computeClassAllocations(draftPlan, counts), [cats, counts]); // eslint-disable-line react-hooks/exhaustive-deps
  const perClassCats = cats.filter((c) => c.kind === 'per_class');
  const changed = changedCountClasses(plan, counts);

  const patchCat = (id: string, p: Partial<KsBudgetCategory>) => {
    setDirty(true);
    setCats((prev) => prev.map((c) => (c.id === id ? { ...c, ...p } : c)));
    setErrors((e) => {
      const n = { ...e };
      delete n[id];
      return n;
    });
  };

  const validate = (): boolean => {
    const found: Record<string, string> = {};
    if (total <= 0) found.total = '예산 총액을 넣어 주세요.';
    const names = new Set<string>();
    cats.forEach((c) => {
      const name = c.name.trim();
      if (!name) found[c.id] = '항목 이름을 넣어 주세요.';
      else if (names.has(name)) found[c.id] = '같은 이름의 항목이 있습니다.';
      names.add(name);
    });
    if (!cats.length) found.total = '예산 항목이 하나 이상 있어야 합니다.';
    if (total > 0 && planned > total) found.total = `편성 합계가 총액보다 ${formatVnd(planned - total)}동 많습니다.`;
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      const el = document.getElementById(`ks-plan-${first}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
      toast({ variant: 'destructive', title: '편성 내용을 확인해 주세요', description: found[first] });
      return false;
    }
    return true;
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSaveDraft({ totalAmount: total, categories: cats.map((c) => ({ ...c, name: c.name.trim() })) });
      setDirty(false);
      toast({ title: '편성을 임시 저장했습니다' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  const confirm = async () => {
    try {
      await onConfirm({ totalAmount: total, categories: cats.map((c) => ({ ...c, name: c.name.trim() })) });
      setDirty(false);
      setConfirmOpen(false);
      toast({ title: '예산 편성을 확정했습니다', description: `${classes.length}개 학급에 학생 수대로 배분했습니다.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '확정하지 못했습니다', description: err?.message || String(err) });
    }
  };

  const reopen = async () => {
    try {
      await onReopen();
      setReopenOpen(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: '처리하지 못했습니다', description: err?.message || String(err) });
    }
  };

  return (
    <SectionCard
      title={<>예산 편성 {locked ? <span className="ml-1 text-[11px] font-bold rounded-md border px-1.5 py-0.5 bg-emerald-100 text-emerald-800 border-emerald-300 whitespace-nowrap">확정</span> : <span className="ml-1 text-[11px] font-bold rounded-md border px-1.5 py-0.5 bg-amber-100 text-amber-900 border-amber-300 whitespace-nowrap">편성 중</span>}</>}
      icon={<PencilLine className="w-4 h-4" />}
      description={locked
        ? `${plan.confirmedByName || ''} ${formatDateTime(plan.confirmedAt)} 확정 · 학급별 항목은 확정 시점 학생 수로 배분되었습니다.`
        : '총액을 넣고 항목별로 편성합니다. 학급별 항목은 학생 1인당 단가 × 학급 학생 수(수강 확정·반 배정)로 학급에 배분됩니다.'}
      actions={locked ? (
        <Button size="sm" variant="outline" className="h-9" onClick={() => setReopenOpen(true)}><Lock className="w-4 h-4 mr-1.5" />편성 수정</Button>
      ) : (
        <>
          <Button size="sm" variant="outline" className="h-9" onClick={save} disabled={saving || !dirty}>
            {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}임시 저장
          </Button>
          <Button size="sm" className="h-9" onClick={() => validate() && setConfirmOpen(true)}>
            <CheckCircle2 className="w-4 h-4 mr-1.5" />편성 확정
          </Button>
        </>
      )}
    >
      {locked && changed.length > 0 && (
        <p className="text-xs font-bold text-[#B01E23] bg-rose-50 border border-rose-200 rounded-lg p-2 break-keep">
          확정 뒤 학생 수가 바뀐 학급이 {changed.length}개 있습니다. [편성 수정] 후 다시 확정하면 지금 학생 수로 다시 배분됩니다.
        </p>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="col-span-2 sm:col-span-1 space-y-1">
          <label htmlFor="ks-plan-total" className="text-[11px] font-bold text-slate-700">예산 총액(동) <span className="text-destructive">*</span></label>
          <MoneyInput id="ks-plan-total" value={total} onChange={(v) => { setDirty(true); setTotal(v); setErrors((e) => ({ ...e, total: '' })); }} disabled={locked}
            className={errors.total ? 'border-destructive' : ''} aria-invalid={!!errors.total} />
          {errors.total && <p className="text-[11px] font-bold text-destructive break-keep">{errors.total}</p>}
        </div>
        {[
          ['편성 합계', `${formatVnd(planned)}동`, ''],
          ['미편성 잔액', `${formatVnd(left)}동`, left < 0 ? 'text-destructive' : ''],
          ['배분 기준 학생', `${studentTotal}명 · ${classes.length}학급`, ''],
        ].map(([k, v, cls]) => (
          <div key={k} className="rounded-xl border border-slate-200 bg-slate-50 p-2 min-w-0">
            <div className="text-[11px] font-bold text-slate-600">{k}</div>
            <div className={`text-sm font-black whitespace-nowrap truncate ${cls || 'text-slate-900'}`}>{v}</div>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <Table className="min-w-[860px]">
          <TableHeader>
            <TableRow className="bg-slate-100">
              <TableHead className="text-xs whitespace-nowrap">예산 항목</TableHead>
              <TableHead className="text-xs whitespace-nowrap w-[110px]">구분</TableHead>
              <TableHead className="text-xs whitespace-nowrap w-[210px]">편성 기준</TableHead>
              <TableHead className="text-xs whitespace-nowrap text-right">편성액</TableHead>
              <TableHead className="text-xs whitespace-nowrap text-right">비율</TableHead>
              <TableHead className="text-xs whitespace-nowrap">비고</TableHead>
              {!locked && <TableHead className="w-10" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {cats.map((c) => {
              const amt = categoryPlanned(c, counts);
              return (
                <TableRow key={c.id}>
                  <TableCell>
                    <Input id={`ks-plan-${c.id}`} value={c.name} onChange={(e) => patchCat(c.id, { name: e.target.value })} disabled={locked}
                      className={`h-9 text-sm font-bold min-w-[120px] ${errors[c.id] ? 'border-destructive' : ''}`} aria-invalid={!!errors[c.id]} aria-label="항목 이름" />
                    {errors[c.id] && <p className="text-[11px] font-bold text-destructive">{errors[c.id]}</p>}
                  </TableCell>
                  <TableCell>
                    <Select value={c.kind} onValueChange={(v) => patchCat(c.id, { kind: v as KsBudgetCategoryKind })} disabled={locked}>
                      <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="common">{KS_BUDGET_KIND_LABELS.common}</SelectItem>
                        <SelectItem value="per_class">{KS_BUDGET_KIND_LABELS.per_class}</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    {c.kind === 'per_class' ? (
                      <div className="flex items-center gap-1">
                        <MoneyInput value={c.perStudent} onChange={(v) => patchCat(c.id, { perStudent: v })} disabled={locked} className="flex-1 min-w-0" aria-label={`${c.name} 1인당 단가`} />
                        <span className="text-[11px] text-slate-700 whitespace-nowrap">동 × {studentTotal}명</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <MoneyInput value={c.amount} onChange={(v) => patchCat(c.id, { amount: v })} disabled={locked} className="flex-1 min-w-0" aria-label={`${c.name} 편성액`} />
                        <span className="text-[11px] text-slate-700">동</span>
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm font-bold text-right whitespace-nowrap tabular-nums">{formatVnd(amt)}</TableCell>
                  <TableCell className="text-xs text-right whitespace-nowrap tabular-nums">{total > 0 ? `${Math.round((amt / total) * 1000) / 10}%` : '-'}</TableCell>
                  <TableCell>
                    <Input value={c.memo || ''} onChange={(e) => patchCat(c.id, { memo: e.target.value })} disabled={locked} className="h-9 text-xs min-w-[120px]" placeholder="산출 근거 등" aria-label={`${c.name} 비고`} />
                  </TableCell>
                  {!locked && (
                    <TableCell>
                      <Button size="sm" variant="ghost" className="h-9 w-9 p-0 text-destructive" onClick={() => { setDirty(true); setCats((p) => p.filter((x) => x.id !== c.id)); }} aria-label={`${c.name} 항목 삭제`}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
            <TableRow className="bg-slate-50">
              <TableCell colSpan={3} className="text-xs font-black">합계</TableCell>
              <TableCell className="text-sm font-black text-right tabular-nums whitespace-nowrap">{formatVnd(planned)}</TableCell>
              <TableCell className="text-xs text-right tabular-nums">{total > 0 ? `${Math.round((planned / total) * 1000) / 10}%` : '-'}</TableCell>
              <TableCell colSpan={locked ? 1 : 2} />
            </TableRow>
          </TableBody>
        </Table>
      </div>
      {!locked && (
        <Button size="sm" variant="outline" className="h-9" onClick={() => { setDirty(true); setCats((p) => [...p, { id: newCategoryId(), name: '', kind: 'common', amount: 0, perStudent: 0 }]); }}>
          <Plus className="w-4 h-4 mr-1" />항목 추가
        </Button>
      )}

      {perClassCats.length > 0 && classes.length > 0 && (
        <div className="space-y-1">
          <div className="text-xs font-black text-slate-800">학급 배분 {locked ? '(확정)' : '미리 보기'}</div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <Table className="min-w-[560px]">
              <TableHeader>
                <TableRow className="bg-slate-100">
                  <TableHead className="text-xs whitespace-nowrap">학급</TableHead>
                  <TableHead className="text-xs whitespace-nowrap text-right">학생 수</TableHead>
                  {perClassCats.map((c) => <TableHead key={c.id} className="text-xs whitespace-nowrap text-right">{c.name || '(이름 없음)'}</TableHead>)}
                  <TableHead className="text-xs whitespace-nowrap text-right">학급 합계</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {classes.map((cls) => (
                  <TableRow key={cls.id}>
                    <TableCell className="text-xs font-bold whitespace-nowrap">{cls.name}</TableCell>
                    <TableCell className="text-xs text-right tabular-nums">{counts[cls.id] || 0}명</TableCell>
                    {perClassCats.map((c) => <TableCell key={c.id} className="text-xs text-right tabular-nums whitespace-nowrap">{formatVnd(allocations[cls.id]?.[c.id] || 0)}</TableCell>)}
                    <TableCell className="text-xs font-bold text-right tabular-nums whitespace-nowrap">{formatVnd(sumValues(allocations[cls.id]))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="예산 편성을 확정할까요?"
        description={<>총액 {formatVnd(total)}동 중 {formatVnd(planned)}동을 편성합니다{left > 0 ? ` (미편성 ${formatVnd(left)}동)` : ''}. 학급별 항목은 지금 학생 수({studentTotal}명)로 {classes.length}개 학급에 배분되고, 담임 화면 예산 탭에 우리 반 예산으로 표시됩니다.</>}
        confirmLabel="편성 확정"
        onConfirm={confirm}
      />
      <ConfirmDialog
        open={reopenOpen}
        onOpenChange={setReopenOpen}
        title="편성을 다시 고칠까요?"
        description="확정이 풀리고 편성 중 상태가 됩니다. 학급 배분액은 다시 확정할 때 새로 계산됩니다. 집행 내역과 담임 제출물은 그대로 남습니다."
        confirmLabel="편성 수정"
        onConfirm={reopen}
      />
    </SectionCard>
  );
}
