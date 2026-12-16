'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** 문자열 목록 편집 (강좌·학년·평가 영역) */
export function ChipListEditor({ values, onChange, placeholder, format }: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  format?: (v: string) => string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const items = draft.split(',').map((v) => v.trim()).filter(Boolean).filter((v) => !values.includes(v));
    if (items.length) onChange([...values, ...items]);
    setDraft('');
  };
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-50 pl-2.5 pr-1 py-0.5 text-xs font-bold text-slate-800 whitespace-nowrap">
            {format ? format(v) : v}
            <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} className="rounded-full p-1 hover:bg-slate-200" aria-label={`${v} 삭제`}>
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        {!values.length && <span className="text-xs text-slate-500">항목이 없습니다.</span>}
      </div>
      <div className="flex gap-1.5">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className="h-8 text-xs flex-1 min-w-0"
        />
        <Button type="button" size="sm" variant="outline" className="h-8 px-2.5 shrink-0" onClick={add}>
          <Plus className="w-3.5 h-3.5 mr-0.5" />추가
        </Button>
      </div>
    </div>
  );
}
