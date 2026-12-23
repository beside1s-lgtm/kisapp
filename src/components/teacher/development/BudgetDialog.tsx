'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { computeBudgetTotal, formatMoney } from '@/lib/services/staffDevBudgetService';
import type { StaffDevBudget, StaffDevBudgetMode, StaffDevCurrency, StaffDevGroup } from '@/lib/types/staffDevelopment';
import { canManageGroup } from './constants';
import { BudgetUsePanel } from './finance/BudgetUsePanel';
import { DuesPanel } from './finance/DuesPanel';
import { useBudgetExpenses } from './finance/useFinance';

type BudgetInput = Omit<StaffDevBudget, 'allocatedBy' | 'allocatedByName' | 'allocatedAt'>;

interface Props {
  group: StaffDevGroup | null;
  me: { email: string; name: string; isAdmin?: boolean };
  onOpenChange: (open: boolean) => void;
  onSubmit: (budget: BudgetInput) => Promise<void>;
  onClear: () => Promise<void>;
}

/** 숫자만 남겨 정수로 (1,000,000 입력 허용) */
const toNumber = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;
const withComma = (n: number) => (n ? Math.round(n).toLocaleString('en-US') : '');

/** 탭 내용만 스크롤 (좌우 여백은 포커스 테두리가 잘리지 않게) */
const PANEL_CLASS = '-mx-1 mb-0 mt-0 min-h-0 space-y-4 overflow-y-auto overscroll-contain px-1 pb-1 data-[state=inactive]:hidden';

function CloseFooter({ onClose }: { onClose: () => void }) {
  return (
    <DialogFooter>
      <Button variant="outline" className="h-11" onClick={onClose}>
        닫기
      </Button>
    </DialogFooter>
  );
}

function Choice<T extends string>({ value, current, onPick, disabled, children }: { value: T; current: T; disabled?: boolean; onPick: (v: T) => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onPick(value)}
      className={cn(
        'min-h-11 rounded-lg border px-3 text-sm font-semibold transition-colors break-keep disabled:opacity-60',
        current === value ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background hover:bg-accent'
      )}
    >
      {children}
    </button>
  );
}

export function BudgetDialog({ group, me, onOpenChange, onSubmit, onClear }: Props) {
  const [mode, setMode] = useState<StaffDevBudgetMode>('per_member');
  const [currency, setCurrency] = useState<StaffDevCurrency>('VND');
  const [perMember, setPerMember] = useState(0);
  const [basis, setBasis] = useState<'members' | 'manual'>('members');
  const [manualHeadcount, setManualHeadcount] = useState(0);
  const [lumpSum, setLumpSum] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const { rows: expenses, spent } = useBudgetExpenses(group?.id);
  /** 사용 내역이 있으면 통화를 바꾸거나 배정을 취소할 수 없다 (이미 차감한 금액의 기준이 사라짐) */
  const hasExpenses = expenses.length > 0;

  useEffect(() => {
    if (!group) return;
    const b = group.budget;
    setError('');
    setMode(b?.mode || 'per_member');
    setCurrency(b?.currency || 'VND');
    setPerMember(b?.perMemberAmount || 0);
    setBasis(b?.headcountBasis || 'members');
    setManualHeadcount(b?.headcountBasis === 'manual' ? b.headcount || 0 : group.members.length);
    setLumpSum(b?.mode === 'lump_sum' ? b.totalAmount : 0);
    setNote(b?.note || '');
  }, [group]);

  if (!group) return null;
  const headcount = basis === 'members' ? group.members.length : manualHeadcount;
  const showDues = group.memberEmails.includes(me.email) || canManageGroup(group, me.email, me.isAdmin);
  const total = computeBudgetTotal({ mode, perMemberAmount: perMember, headcount, totalAmount: lumpSum });

  const submit = async () => {
    if (total <= 0) {
      setError(mode === 'per_member' ? '1인당 금액과 인원을 입력해 주세요.' : '총 운영비를 입력해 주세요.');
      amountRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSubmit(
        mode === 'per_member'
          ? { mode, currency, perMemberAmount: perMember, headcountBasis: basis, headcount, totalAmount: total, note }
          : { mode, currency, totalAmount: lumpSum, note }
      );
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const clear = async () => {
    setSaving(true);
    try {
      await onClear();
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!group} onOpenChange={(o) => !saving && onOpenChange(o)}>
      {/* 탭마다 높이가 달라도 탭바가 움직이지 않도록 창 위쪽을 고정하고, 탭 내용만 스크롤한다 */}
      <DialogContent className="top-[5vh] flex max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-xl translate-y-0 flex-col overflow-hidden data-[state=closed]:!slide-out-to-top-0 data-[state=open]:!slide-in-from-top-0">
        <DialogHeader className="shrink-0">
          <DialogTitle>활동비·회비 관리</DialogTitle>
          <DialogDescription className="break-keep">
            {group.title} · 현재 회원 {group.members.length}명
          </DialogDescription>
        </DialogHeader>

        <Tabs key={group.id} defaultValue="allocate" className="flex min-h-0 min-w-0 flex-col gap-4">
          <TabsList className={cn('grid h-11 w-full shrink-0', showDues ? 'grid-cols-3' : 'grid-cols-2')}>
            <TabsTrigger value="allocate" className="h-9 px-1 font-bold">배정</TabsTrigger>
            <TabsTrigger value="use" className="h-9 px-1 font-bold">영수증·검수조서</TabsTrigger>
            {showDues && <TabsTrigger value="dues" className="h-9 px-1 font-bold">회비</TabsTrigger>}
          </TabsList>
          <TabsContent value="use" className={PANEL_CLASS}>
            <BudgetUsePanel group={group} me={me} />
            <CloseFooter onClose={() => onOpenChange(false)} />
          </TabsContent>
          {showDues && (
            <TabsContent value="dues" className={PANEL_CLASS}>
              <DuesPanel group={group} me={me} />
              <CloseFooter onClose={() => onOpenChange(false)} />
            </TabsContent>
          )}
          <TabsContent value="allocate" className={PANEL_CLASS}>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>배정 방식</Label>
            <div className="grid grid-cols-2 gap-1.5">
              <Choice value="per_member" current={mode} onPick={setMode}>
                인원 기준 (1인당)
              </Choice>
              <Choice value="lump_sum" current={mode} onPick={setMode}>
                총 운영비 한 번에
              </Choice>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>통화</Label>
            <div className="grid grid-cols-2 gap-1.5">
              <Choice value="VND" disabled={hasExpenses} current={currency} onPick={setCurrency}>
                동 (VND)
              </Choice>
              <Choice value="KRW" disabled={hasExpenses} current={currency} onPick={setCurrency}>
                원 (KRW)
              </Choice>
            </div>
            {hasExpenses && <p className="text-xs text-slate-600 break-keep">사용 내역이 있어 통화 변경과 배정 취소를 할 수 없습니다.</p>}
          </div>

          {mode === 'per_member' ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="bd-per">
                  1인당 금액<span className="ml-0.5 text-destructive" aria-hidden="true">*</span>
                  <span className="sr-only">필수</span>
                </Label>
                <Input
                  id="bd-per"
                  ref={amountRef}
                  inputMode="numeric"
                  className={cn('h-11 text-right tabular-nums', error && 'border-destructive')}
                  value={withComma(perMember)}
                  onChange={(e) => setPerMember(toNumber(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>인원 산정</Label>
                <div className="grid grid-cols-2 gap-1.5">
                  <Choice value="members" current={basis} onPick={setBasis}>
                    현재 회원 수 ({group.members.length}명)
                  </Choice>
                  <Choice value="manual" current={basis} onPick={setBasis}>
                    직접 입력 (정회원 수 등)
                  </Choice>
                </div>
                {basis === 'manual' && (
                  <Input
                    aria-label="산정 인원"
                    type="number"
                    min={0}
                    inputMode="numeric"
                    className="h-11"
                    value={manualHeadcount || ''}
                    onChange={(e) => setManualHeadcount(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                  />
                )}
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="bd-total">
                총 운영비<span className="ml-0.5 text-destructive" aria-hidden="true">*</span>
                <span className="sr-only">필수</span>
              </Label>
              <Input
                id="bd-total"
                ref={amountRef}
                inputMode="numeric"
                className={cn('h-11 text-right tabular-nums', error && 'border-destructive')}
                value={withComma(lumpSum)}
                onChange={(e) => setLumpSum(toNumber(e.target.value))}
              />
            </div>
          )}
          {error && <p className="text-xs font-medium text-destructive">{error}</p>}

          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
            <p className="text-xs font-semibold text-slate-700">배정 총액</p>
            <p className="text-xl font-black tabular-nums text-slate-900">{formatMoney(total, currency)}</p>
            {mode === 'per_member' && (
              <p className="text-xs text-slate-600 tabular-nums">
                {formatMoney(perMember, currency)} × {headcount}명
              </p>
            )}
            {hasExpenses && (
              <p className={cn('mt-1 text-sm font-semibold tabular-nums', total < spent ? 'text-destructive' : 'text-slate-800')}>
                사용 {formatMoney(spent, currency)} · 남은 활동비 {formatMoney(total - spent, currency)}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bd-note">비고</Label>
            <Textarea id="bd-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {group.budget && !hasExpenses ? (
            <Button variant="outline" className="h-11 text-destructive hover:text-destructive" onClick={clear} disabled={saving}>
              배정 취소
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)} disabled={saving}>
              닫기
            </Button>
            <Button className="h-11" onClick={submit} disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {saving ? '저장 중…' : '배정 저장'}
            </Button>
          </div>
        </DialogFooter>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
