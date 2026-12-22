'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { InspectionPhoto } from '@/lib/types/inspection';
import type { StaffDevCurrency } from '@/lib/types/staffDevelopment';

/** 숫자만 남겨 정수로 (1,000,000 입력 허용) */
export const toNumber = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;
export const withComma = (n: number) => (n ? Math.round(n).toLocaleString('en-US') : '');
export const errorText = (e: unknown) => (e instanceof Error ? e.message : '잠시 후 다시 시도해 주세요.');

/** 라벨 + 입력칸 + 인라인 오류 */
export function Field({ id, label, required, error, children }: { id: string; label: string; required?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required && (
          <>
            <span className="ml-0.5 text-destructive" aria-hidden="true">*</span>
            <span className="sr-only">필수</span>
          </>
        )}
      </Label>
      {children}
      {error && <p role="alert" className="text-xs font-medium text-destructive break-keep">{error}</p>}
    </div>
  );
}

export function MoneyInput({ id, value, onChange, invalid, disabled }: { id: string; value: number; onChange: (n: number) => void; invalid?: boolean; disabled?: boolean }) {
  return (
    <Input
      id={id}
      inputMode="numeric"
      disabled={disabled}
      aria-invalid={invalid || undefined}
      className={cn('h-11 text-right tabular-nums', invalid && 'border-destructive')}
      value={withComma(value)}
      onChange={(e) => onChange(toNumber(e.target.value))}
    />
  );
}

export function Segmented<T extends string>({ value, options, onChange, disabled }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={disabled}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'min-h-11 rounded-lg border px-3 text-sm font-semibold transition-colors break-keep disabled:opacity-60',
            value === o.value ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background hover:bg-accent'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const CURRENCY_OPTIONS: { value: StaffDevCurrency; label: string }[] = [
  { value: 'VND', label: '동 (VND)' },
  { value: 'KRW', label: '원 (KRW)' },
];

/** 합계 칸 (배정액·사용액·잔액 등) */
export function MoneyStats({ items }: { items: { label: string; value: string; danger?: boolean }[] }) {
  return (
    <div className="grid grid-cols-1 divide-y rounded-lg border bg-card min-[420px]:grid-cols-3 min-[420px]:divide-x min-[420px]:divide-y-0">
      {items.map((i) => (
        <div key={i.label} className="flex items-center justify-between gap-2 px-3 py-2 min-[420px]:block">
          <p className="text-xs font-semibold text-slate-600">{i.label}</p>
          <p className={cn('whitespace-nowrap text-sm font-black tabular-nums sm:text-base', i.danger ? 'text-destructive' : 'text-slate-900')}>{i.value}</p>
        </div>
      ))}
    </div>
  );
}

export function PhotoLinks({ photos }: { photos: InspectionPhoto[] }) {
  if (!photos?.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {photos.map((p, i) => (
        <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`영수증 ${i + 1} 크게 보기`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.url} alt={`영수증 ${i + 1}`} className="h-14 w-14 rounded-md border bg-slate-50 object-cover" />
        </a>
      ))}
    </div>
  );
}

export function PanelState({ loading, error }: { loading: boolean; error: boolean }) {
  if (error) return <p className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">내역을 불러오지 못했습니다. 새로고침 후에도 같으면 관리자에게 알려 주세요.</p>;
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin" /> 불러오는 중…
      </div>
    );
  }
  return null;
}

export type FinanceConfirm = { title: string; description: string; actionLabel: string; danger?: boolean; run: () => Promise<void> } | null;

export function ConfirmDialog({ confirm, busy, onClose, onRun }: { confirm: FinanceConfirm; busy: boolean; onClose: () => void; onRun: () => void }) {
  return (
    <AlertDialog open={!!confirm} onOpenChange={(o) => !o && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
          <AlertDialogDescription className="whitespace-pre-line break-keep">{confirm?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11" disabled={busy}>취소</AlertDialogCancel>
          <AlertDialogAction
            className={cn('h-11', confirm?.danger && 'bg-destructive text-destructive-foreground hover:bg-destructive/90')}
            disabled={busy}
            onClick={(e) => {
              e.preventDefault();
              onRun();
            }}
          >
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {confirm?.actionLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
