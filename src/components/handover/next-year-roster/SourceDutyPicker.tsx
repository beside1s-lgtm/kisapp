'use client';

import React, { useState } from 'react';
import { Plus, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { normalizeDutyName } from '@/lib/handover/handoverReceivers';
import type { ThisYearDutyCatalogItem } from '@/lib/services/handoverRosterService';
import { ROSTER_ITEM_CLICKABLE } from './AssigneePicker';
import { useTranslation } from '@/hooks/use-translation';

/**
 * 차년도 업무분장표 — 넘겨받을 '올해 업무' 다중 선택
 * 올해 업무 목록(조직도 담당 업무 + 인계서 업무명)에서 고르며, 목록에 없는 업무명은 검색어 그대로 추가할 수 있다.
 */
export function SourceDutyPicker({
  catalog,
  selected,
  onToggle,
  invalid,
  triggerId,
}: {
  catalog: ThisYearDutyCatalogItem[];
  selected: string[];
  onToggle: (duty: string) => void;
  invalid?: boolean;
  triggerId?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selectedKeys = new Set(selected.map(normalizeDutyName));
  const searchKey = normalizeDutyName(search);
  const canAddCustom = Boolean(searchKey) && !catalog.some(c => normalizeDutyName(c.duty) === searchKey) && !selectedKeys.has(searchKey);

  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (!v) setSearch(''); }}>
      <PopoverTrigger asChild>
        <Button
          id={triggerId}
          type="button"
          variant="outline"
          aria-invalid={invalid || undefined}
          className={cn(
            'h-8 min-h-[32px] px-2 text-[11px] font-bold gap-1 whitespace-nowrap shrink-0',
            invalid ? 'border-destructive text-destructive' : 'border-slate-300 text-slate-700'
          )}
        >
          <Plus className="w-3.5 h-3.5" />
          {t('c.handover.next_year_roster.SourceDutyPicker.1')}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[340px] p-0" align="start">
        <Command>
          <CommandInput placeholder={t('c.handover.next_year_roster.SourceDutyPicker.2')} value={search} onValueChange={setSearch} />
          <CommandList className="max-h-[300px]">
            <CommandEmpty>{t('c.handover.next_year_roster.SourceDutyPicker.3')}</CommandEmpty>
            {canAddCustom && (
              <CommandGroup heading={t('apply.custom_dest_prompt_short')}>
                <CommandItem className={ROSTER_ITEM_CLICKABLE} value={`__custom__ ${search}`} onSelect={() => { onToggle(search.trim()); setSearch(''); }}>
                  <Plus className="w-3.5 h-3.5 mr-1.5 text-[#0E6EB8]" />
                  {t('c.handover.next_year_roster.SourceDutyPicker.4', { search: search.trim() })}
                </CommandItem>
              </CommandGroup>
            )}
            <CommandGroup heading={t('c.handover.next_year_roster.SourceDutyPicker.5', { length: catalog.length })}>
              {catalog.map(item => {
                const on = selectedKeys.has(normalizeDutyName(item.duty));
                return (
                  <CommandItem
                    key={item.duty}
                    value={`${item.duty} ${item.owners.map(o => o.name).join(' ')}`}
                    onSelect={() => onToggle(item.duty)}
                    className={cn('flex items-start gap-1.5', ROSTER_ITEM_CLICKABLE)}
                  >
                    <Check className={cn('w-3.5 h-3.5 mt-0.5 shrink-0', on ? 'text-[#0E6EB8]' : 'opacity-0')} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 break-keep">{item.duty}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {t('c.handover.next_year_roster.SourceDutyPicker.6')}{' '} {item.owners.map(o => o.name).join(', ') || '-'}
                        {item.submittedCount > 0 && <span className="ml-1 text-emerald-700 font-bold">{t('c.handover.next_year_roster.SourceDutyPicker.7', { submittedCount: item.submittedCount })}</span>}
                      </div>
                    </div>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
