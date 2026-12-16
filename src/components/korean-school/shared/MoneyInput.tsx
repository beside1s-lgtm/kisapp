'use client';

import { Input } from '@/components/ui/input';
import { formatVnd, parseAmount } from '@/lib/inspection/inspectionRules';
import { cn } from '@/lib/utils';

/** 동(VND) 금액 입력 — 쉼표 자동, 숫자만 */
export function MoneyInput({ value, onChange, className, disabled, id, placeholder = '0', ...rest }: {
  value: number;
  onChange: (v: number) => void;
  className?: string;
  disabled?: boolean;
  id?: string;
  placeholder?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
}) {
  return (
    <Input
      id={id}
      inputMode="numeric"
      value={value ? formatVnd(value) : ''}
      onChange={(e) => onChange(parseAmount(e.target.value))}
      placeholder={placeholder}
      disabled={disabled}
      className={cn('h-9 text-right font-bold tabular-nums', className)}
      {...rest}
    />
  );
}
