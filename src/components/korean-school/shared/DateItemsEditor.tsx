'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatYmdKo } from '@/lib/korean-school/format';
import type { KsDateItem } from '@/lib/types/koreanSchool';

/** 날짜 + 이름 목록 편집 (휴업일·행사) */
export function DateItemsEditor({ items, onChange, namePlaceholder, emptyText }: {
  items: KsDateItem[];
  onChange: (next: KsDateItem[]) => void;
  namePlaceholder: string;
  emptyText: string;
}) {
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
  const add = () => {
    if (!date) return;
    onChange([...items.filter((i) => !(i.date === date && i.name === name.trim())), { date, name: name.trim() }]);
    setDate('');
    setName('');
  };
  return (
    <div className="space-y-1.5">
      <div className="flex flex-col sm:flex-row gap-1.5">
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-8 text-xs sm:w-[150px] shrink-0" />
        <div className="flex gap-1.5 flex-1 min-w-0">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={namePlaceholder} className="h-8 text-xs flex-1 min-w-0"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <Button type="button" size="sm" variant="outline" className="h-8 px-2.5 shrink-0" onClick={add} disabled={!date}>
            <Plus className="w-3.5 h-3.5 mr-0.5" />추가
          </Button>
        </div>
      </div>
      {sorted.length ? (
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {sorted.map((i) => (
            <li key={`${i.date}_${i.name}`} className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
              <span className="font-bold text-slate-800 whitespace-nowrap">{formatYmdKo(i.date)}</span>
              <span className="flex-1 min-w-0 truncate text-slate-700">{i.name || '-'}</span>
              <button type="button" className="p-1.5 rounded-md hover:bg-rose-50 text-rose-700" onClick={() => onChange(items.filter((x) => x !== i))} aria-label="삭제">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-500">{emptyText}</p>
      )}
    </div>
  );
}
