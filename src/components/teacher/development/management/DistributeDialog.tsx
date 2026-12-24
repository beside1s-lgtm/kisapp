'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonRow } from '@/components/ui/button-row';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import { distributeStaffDevBudgets, saveStaffDevBudgetTotal } from '@/lib/services/staffDevPlanService';
import { SPLIT_UNIT, kindCurrency, splitAmount, type SpentMap } from '@/lib/staff-dev/distribution';
import type { StaffDevCurrency, StaffDevGroup, StaffDevKind } from '@/lib/types/staffDevelopment';
import type { StaffDevPlan } from '@/lib/types/staffDevPlan';
import { KIND_META } from '../constants';
import { Field, MoneyInput, Segmented, errorText } from '../finance/FinanceBits';

interface Props {
  kind: StaffDevKind | null;
  /** 이 구분의 모임 전체 */
  groups: StaffDevGroup[];
  plan?: StaffDevPlan;
  spent: SpentMap;
  schoolYear: number;
  me: { email: string; name: string };
  onOpenChange: (open: boolean) => void;
}

/** 구분별 예산 총액을 정하고 모임마다 나눠 배정한다 */
export function DistributeDialog({ kind, groups, plan, spent, schoolYear, me, onOpenChange }: Props) {
  const { toast } = useToast();
  const [total, setTotal] = useState(0);
  const [currency, setCurrency] = useState<StaffDevCurrency>('VND');
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);

  // 창을 열 때만 현재 값으로 채운다 (입력 중에 다른 사람이 저장해도 입력을 지우지 않는다)
  useEffect(() => {
    if (!kind) return;
    setTotal(plan?.budgetTotal || 0);
    setCurrency(kindCurrency(groups, plan));
    setAmounts(Object.fromEntries(groups.map((g) => [g.id, g.budget?.totalAmount || 0])));
    setPicked(Object.fromEntries(groups.map((g) => [g.id, g.status !== 'closed'])));
    setShowErrors(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const sameCurrency = (g: StaffDevGroup) => !g.budget || g.budget.currency === currency;
  /** 여기서 금액을 바꿀 수 있는 모임 (종료·다른 통화 제외) */
  const editable = groups.filter((g) => g.status !== 'closed' && sameCurrency(g));
  const closed = groups.filter((g) => g.status === 'closed' && g.budget && sameCurrency(g));
  const other = groups.filter((g) => !sameCurrency(g));
  const closedSum = closed.reduce((s, g) => s + (g.budget?.totalAmount || 0), 0);
  const sum = closedSum + editable.reduce((s, g) => s + (amounts[g.id] || 0), 0);
  const left = total - sum;
  const targets = editable.filter((g) => picked[g.id]);
  const money = (n: number) => formatMoney(n, currency);

  const rowError = (g: StaffDevGroup): string => {
    const amount = amounts[g.id] || 0;
    if (amount === (g.budget?.totalAmount || 0)) return '';
    if (g.budget && amount === 0) return '배정 취소는 아래 표의 [관리]에서 해 주세요.';
    if (!g.budget) return '';
    const used = spent[g.id];
    if (used == null) return '사용액을 확인하지 못해 금액을 바꿀 수 없습니다.';
    return amount < used ? `이미 쓴 ${money(used)}보다 적습니다.` : '';
  };
  const changed = editable.filter((g) => (amounts[g.id] || 0) !== (g.budget?.totalAmount || 0));
  const totalError = total <= 0 ? '예산 총액을 입력해 주세요.' : left < 0 ? `배정 합계가 총액보다 ${money(-left)} 많습니다.` : '';
  const totalChanged = total !== (plan?.budgetTotal || 0) || currency !== plan?.currency;

  const split = (by: 'equal' | 'members') => {
    const fixed = sum - targets.reduce((s, g) => s + (amounts[g.id] || 0), 0);
    const parts = splitAmount(total - fixed, targets.map((g) => (by === 'equal' ? 1 : g.members.length)), SPLIT_UNIT[currency]);
    setAmounts((prev) => ({ ...prev, ...Object.fromEntries(targets.map((g, i) => [g.id, parts[i]])) }));
  };

  const submit = async () => {
    if (!kind) return;
    if (totalError || editable.some(rowError)) {
      setShowErrors(true);
      if (totalError) document.getElementById('sd-total')?.focus();
      else document.getElementById(`sd-amt-${editable.find(rowError)!.id}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      if (totalChanged) await saveStaffDevBudgetTotal(schoolYear, kind, total, currency, me);
      const failed = await distributeStaffDevBudgets(changed.map((group) => ({ group, amount: amounts[group.id] || 0 })), currency, me, KIND_META[kind].label);
      if (failed.length) {
        toast({ variant: 'destructive', title: `${failed.length}개 모임은 배정하지 못했습니다`, description: `${failed.map((g) => g.title).join(', ')} — 다시 저장해 주세요.` });
        return;
      }
      toast({ title: '예산을 저장했습니다.', description: changed.length ? `${changed.length}개 모임의 운영자에게 메신저로 알렸습니다.` : undefined });
      onOpenChange(false);
    } catch (e) {
      toast({ variant: 'destructive', title: '예산을 저장하지 못했습니다', description: errorText(e) });
    } finally {
      setSaving(false);
    }
  };

  const allPicked = useMemo(() => editable.length > 0 && editable.every((g) => picked[g.id]), [editable, picked]);

  return (
    <Dialog open={!!kind} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-2xl flex-col overflow-hidden">
        <DialogHeader className="shrink-0">
          <DialogTitle>{kind ? KIND_META[kind].label : ''} 예산 배분</DialogTitle>
          <DialogDescription className="break-keep">{schoolYear}학년도 예산 총액을 정하고 모임마다 나눕니다.</DialogDescription>
        </DialogHeader>

        <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-1 pb-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="sd-total" label="예산 총액" required error={showErrors ? totalError : undefined}>
              <MoneyInput id="sd-total" value={total} onChange={setTotal} invalid={showErrors && !!totalError} disabled={saving} />
            </Field>
            <div className="space-y-1.5">
              <Label>통화</Label>
              <Segmented value={currency} onChange={setCurrency} disabled={saving || groups.some((g) => g.budget)} options={[{ value: 'VND', label: '동 (VND)' }, { value: 'KRW', label: '원 (KRW)' }]} />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
                <Checkbox checked={allPicked} disabled={!editable.length} onCheckedChange={(v) => setPicked(Object.fromEntries(editable.map((g) => [g.id, v === true])))} />
                전체 선택
              </label>
              <span className="text-sm text-slate-600 tabular-nums">{targets.length}개 선택</span>
            </div>
            <ButtonRow className="[&>button]:flex-1">
              <Button variant="outline" disabled={saving || total <= 0 || !targets.length} onClick={() => split('equal')}>똑같이 나누기</Button>
              <Button variant="outline" disabled={saving || total <= 0 || !targets.length} onClick={() => split('members')}>회원 수대로 나누기</Button>
            </ButtonRow>
            <p className="break-keep text-xs text-slate-600">선택한 모임에 남은 예산을 나눕니다. {money(SPLIT_UNIT[currency])} 아래는 버리고, 금액은 직접 고칠 수 있습니다.</p>
          </div>

          <ul className="divide-y rounded-lg border">
            {editable.length === 0 && <li className="p-6 text-center text-sm text-slate-600">배정할 모임이 없습니다.</li>}
            {editable.map((g) => {
              const err = rowError(g);
              const used = g.budget ? spent[g.id] : 0;
              return (
                <li key={g.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:gap-3">
                  <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <Checkbox checked={!!picked[g.id]} onCheckedChange={(v) => setPicked((p) => ({ ...p, [g.id]: v === true }))} />
                    <span className="min-w-0">
                      <span className="block break-keep text-sm font-semibold text-slate-900">{g.title}</span>
                      <span className="block text-xs text-slate-600 tabular-nums">
                        {g.leaderName} · {g.members.length}명{used ? ` · 사용 ${money(used)}` : ''}
                      </span>
                    </span>
                  </label>
                  <div className="w-full shrink-0 sm:w-44">
                    <Label htmlFor={`sd-amt-${g.id}`} className="sr-only">{g.title} 배정액</Label>
                    <MoneyInput id={`sd-amt-${g.id}`} value={amounts[g.id] || 0} invalid={!!err} disabled={saving} onChange={(n) => setAmounts((p) => ({ ...p, [g.id]: n }))} />
                    {err && <p role="alert" className="mt-1 break-keep text-xs font-medium text-destructive">{err}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
          {(closed.length > 0 || other.length > 0) && (
            <p className="break-keep text-xs text-slate-600">
              {[closed.length > 0 && `종료된 ${closed.length}개 모임의 배정액 ${money(closedSum)}은 합계에 들어 있습니다.`, other.length > 0 && `다른 통화로 배정한 모임(${other.map((g) => g.title).join(', ')})은 아래 표의 [관리]에서 바꿔 주세요.`].filter(Boolean).join(' ')}
            </p>
          )}
        </div>

        <div className="shrink-0 space-y-2 border-t pt-3">
          <div className="flex items-baseline justify-between gap-2 text-sm tabular-nums">
            <span className="text-slate-700">배정 {money(sum)}</span>
            <span className={cn('font-bold', left < 0 ? 'text-destructive' : 'text-slate-900')}>{left < 0 ? '초과' : '남음'} {money(Math.abs(left))}</span>
          </div>
          <ButtonRow className="[&>button:first-child]:ml-auto">
            <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>닫기</Button>
            <Button disabled={saving || (!changed.length && !totalChanged)} onClick={submit}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? '저장 중…' : changed.length ? `${changed.length}개 모임 배정` : '총액 저장'}
            </Button>
          </ButtonRow>
        </div>
      </DialogContent>
    </Dialog>
  );
}
