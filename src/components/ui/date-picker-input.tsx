'use client';

import React, { useMemo, useState } from 'react';
import { format, isValid, parse } from 'date-fns';
import { Calendar as CalendarIcon } from 'lucide-react';
import { PopoverAnchor } from '@radix-ui/react-popover';
import { Popover, PopoverContent } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface DatePickerInputProps {
  value: string;
  onChange: (nextVal: string) => void;
  placeholder?: string;
  className?: string;
  title?: string;
  disabled?: boolean;
}

/**
 * 직접 입력(YYYY-MM-DD 또는 숫자 8자리 자동 보정)과 하단 드롭다운 달력 선택을 동시에 지원하는 날짜 입력 컴포넌트.
 */
export const DatePickerInput: React.FC<DatePickerInputProps> = ({
  value,
  onChange,
  placeholder = '연도-월-일 (예: 2026-12-03)',
  className,
  title,
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);

  const parsedDate = useMemo(() => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const d = parse(value, 'yyyy-MM-dd', new Date());
    return isValid(d) ? d : undefined;
  }, [value]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (/^\d{8}$/.test(raw)) {
      onChange(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`);
      return;
    }
    onChange(raw);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="relative w-full min-w-0">
          <Input
            type="text"
            value={value}
            onChange={handleTextChange}
            onClick={() => !disabled && setOpen(true)}
            placeholder={placeholder}
            maxLength={10}
            title={title}
            disabled={disabled}
            className={cn('h-8 text-xs bg-white pl-2.5 pr-7 font-medium tabular-nums', className)}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              if (!disabled) setOpen((prev) => !prev);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 cursor-pointer disabled:opacity-50"
            title="달력에서 날짜 선택"
          >
            <CalendarIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </PopoverAnchor>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={4}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="w-auto p-0 z-[100001] rounded-md border bg-white text-slate-900 shadow-lg outline-none pointer-events-auto"
      >
        <Calendar
          mode="single"
          selected={parsedDate}
          defaultMonth={parsedDate}
          onSelect={(date) => {
            if (date) {
              onChange(format(date, 'yyyy-MM-dd'));
              setOpen(false);
            }
          }}
          initialFocus={false}
          className="p-2.5 w-[248px]"
          classNames={{
            months: 'flex flex-col',
            month: 'space-y-2 relative',
            month_caption: 'flex justify-center items-center h-7 relative',
            caption_label: 'text-xs font-bold text-slate-800',
            nav: 'flex items-center justify-between absolute inset-x-0 top-0 h-7 z-10 pointer-events-none',
            button_previous:
              'pointer-events-auto h-6 w-6 bg-white p-0 opacity-70 hover:opacity-100 inline-flex items-center justify-center rounded border border-slate-200 cursor-pointer',
            button_next:
              'pointer-events-auto h-6 w-6 bg-white p-0 opacity-70 hover:opacity-100 inline-flex items-center justify-center rounded border border-slate-200 cursor-pointer',
            month_grid: 'w-full border-collapse',
            weekdays: 'grid grid-cols-7',
            weekday: 'text-slate-500 w-8 h-7 font-semibold text-[11px] flex items-center justify-center',
            week: 'grid grid-cols-7 mt-0.5',
            day: 'h-8 w-8 p-0 text-center text-xs flex items-center justify-center rounded-md',
            day_button:
              'h-8 w-8 p-0 font-normal rounded-md hover:bg-indigo-50 hover:text-indigo-700 inline-flex items-center justify-center cursor-pointer transition-colors',
            selected: 'bg-indigo-600 text-white hover:bg-indigo-600 hover:text-white font-bold rounded-md',
            today: 'bg-slate-100 text-slate-900 font-bold rounded-md',
            outside: 'text-slate-300 opacity-60',
            disabled: 'text-slate-300 opacity-40',
          }}
        />
      </PopoverContent>
    </Popover>
  );
};
