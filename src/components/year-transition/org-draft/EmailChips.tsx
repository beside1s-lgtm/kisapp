'use client';

import { X } from 'lucide-react';
import { SearchableUserSelect } from '@/components/settings-modal';
import { cn } from '@/lib/utils';

export type FacultyOption = { name: string; email: string };

type Props = {
  emails: string[];
  faculty: FacultyOption[];
  nameOf: (email: string) => string;
  onChange: (emails: string[]) => void;
  /** 경고 표시할 이메일 (예: 떠나는 교원) */
  warnEmails?: Set<string>;
  addLabel?: string;
  single?: boolean;
};

const lc = (e?: string | null) => (e || '').trim().toLowerCase();

/** 교원 여러 명 지정 칩 + 검색 추가 */
export function EmailChips({ emails, faculty, nameOf, onChange, warnEmails, addLabel = '+ 추가', single }: Props) {
  const list = emails.map(lc).filter(Boolean);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {list.map((em) => {
        const warn = warnEmails?.has(em);
        return (
          <span
            key={em}
            className={cn(
              'inline-flex items-center gap-0.5 rounded-md border pl-2 pr-0.5 h-8 text-xs font-bold whitespace-nowrap',
              warn ? 'border-amber-400 bg-amber-50 text-amber-900' : 'border-slate-300 bg-white text-slate-800',
            )}
            title={warn ? '올해 떠나는 교원' : em}
          >
            {nameOf(em)}
            <button
              type="button"
              className="p-1.5 text-slate-500 hover:text-destructive"
              onClick={() => onChange(list.filter((x) => x !== em))}
              aria-label={`${nameOf(em)} 빼기`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
        );
      })}
      {(!single || list.length === 0) && (
        <SearchableUserSelect
          users={faculty.filter((u) => !list.includes(lc(u.email)))}
          value=""
          onSelect={(em) => em && onChange(single ? [lc(em)] : [...list, lc(em)])}
          clearOnSelect
          placeholder={addLabel}
          triggerClassName="h-8 w-28 text-xs bg-white border-dashed"
        />
      )}
    </div>
  );
}
