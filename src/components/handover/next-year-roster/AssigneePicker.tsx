'use client';

import React, { useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';

/**
 * cmdk v1 은 선택 가능한 항목에도 data-disabled="false" 를 붙이는데, 공용 CommandItem 의 data-[disabled] 스타일이
 * 값과 관계없이 걸려 클릭이 막힌다. 공용 ui 파일은 건드리지 않고 이 분장표 화면 항목에서만 되살린다.
 */
export const ROSTER_ITEM_CLICKABLE = 'data-[disabled=false]:pointer-events-auto data-[disabled=false]:opacity-100 cursor-pointer';

/** 차년도 업무분장표 — 담당 교사 선택 (이름·부서·이메일 검색) */
export function AssigneePicker({
  options,
  value,
  onSelect,
  invalid,
  disabled,
}: {
  options: { value: string; label: string; name: string }[];
  value: string;
  onSelect: (value: string, name: string) => void;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const selected = options.find(o => o.value === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn('h-8 w-full justify-between px-2 text-xs font-normal', invalid && 'border-destructive')}
        >
          <span className={cn('truncate', !selected && 'text-slate-400')}>{selected ? selected.label : t('c.handover.next_year_roster.AssigneePicker.1')}</span>
          <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-[280px]" align="start">
        <Command>
          <CommandInput placeholder={t('c.handover.next_year_roster.AssigneePicker.2')} />
          <CommandList className="max-h-[280px]">
            <CommandEmpty>{t('c.handover.next_year_roster.AssigneePicker.3')}</CommandEmpty>
            <CommandGroup>
              {options.map(o => (
                <CommandItem
                  key={o.value}
                  value={`${o.label} ${o.value}`}
                  onSelect={() => {
                    onSelect(o.value, o.name);
                    setOpen(false);
                  }}
                  className={cn('text-xs', ROSTER_ITEM_CLICKABLE)}
                >
                  <Check className={cn('mr-1.5 h-3.5 w-3.5', value === o.value ? 'opacity-100' : 'opacity-0')} />
                  {o.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
