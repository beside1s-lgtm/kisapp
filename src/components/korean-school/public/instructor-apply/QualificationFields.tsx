'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { KS_QUALIFICATION_KINDS, KS_QUALIFICATION_LABELS } from '@/lib/korean-school/instructorApplication';
import type { KsQualificationKind } from '@/lib/types/koreanSchool';

/** 자격 요건: 보유한 자격을 모두 고르고 발급기관/발급번호/발급일자를 적는다 (없으면 '없음') */
export function QualificationFields({ value, onChange }: { value: Partial<Record<KsQualificationKind, string>>; onChange: (v: Partial<Record<KsQualificationKind, string>>) => void }) {
  const none = Object.keys(value).length === 0;
  const toggle = (k: KsQualificationKind, on: boolean) => {
    const next = { ...value };
    if (on) next[k] = next[k] || '';
    else delete next[k];
    onChange(next);
  };
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-bold">자격 요건</legend>
      <p className="text-xs text-slate-600 break-keep">보유한 자격을 모두 고르고 발급기관 / 발급번호 / 발급일자를 적어 주세요.</p>
      <div className="space-y-1.5">
        {KS_QUALIFICATION_KINDS.map((k) => {
          const on = k in value;
          return (
            <div key={k} className={`rounded-xl border p-2.5 ${on ? 'border-primary/50 bg-blue-50/50' : 'border-slate-200'}`}>
              <label className="flex items-center gap-2 cursor-pointer min-h-[28px]">
                <Checkbox checked={on} onCheckedChange={(v) => toggle(k, v === true)} />
                <span className="text-sm font-bold text-slate-900 break-keep">{KS_QUALIFICATION_LABELS[k]}</span>
              </label>
              {on && (
                <Input
                  value={value[k] || ''}
                  onChange={(e) => onChange({ ...value, [k]: e.target.value })}
                  placeholder="발급기관 / 발급번호 / 발급일자"
                  aria-label={`${KS_QUALIFICATION_LABELS[k]} 발급 정보`}
                  className="mt-2 h-10"
                />
              )}
            </div>
          );
        })}
        <label className="flex items-center gap-2 cursor-pointer rounded-xl border border-slate-200 p-2.5 min-h-[44px]">
          <Checkbox checked={none} onCheckedChange={(v) => v === true && onChange({})} />
          <span className="text-sm font-bold text-slate-900">없음</span>
        </label>
      </div>
    </fieldset>
  );
}
