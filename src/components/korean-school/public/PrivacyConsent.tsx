'use client';

import { Checkbox } from '@/components/ui/checkbox';

/** 개인정보 수집·이용 동의 */
export function PrivacyConsent({ id, items, purpose, checked, onChange, error }: {
  id: string;
  items: string;
  purpose: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string;
}) {
  return (
    <div className={`rounded-xl border p-3 space-y-2 ${error ? 'border-destructive bg-rose-50' : 'border-slate-200 bg-slate-50'}`}>
      <div className="text-sm font-black text-slate-900">개인정보 수집·이용 동의<span className="text-destructive ml-0.5" aria-label="필수">*</span></div>
      <dl className="grid grid-cols-[72px_1fr] gap-x-2 gap-y-1 text-xs text-slate-700">
        <dt className="font-bold">수집 항목</dt><dd className="break-keep">{items}</dd>
        <dt className="font-bold">이용 목적</dt><dd className="break-keep">{purpose}</dd>
        <dt className="font-bold">보유 기간</dt><dd className="break-keep">해당 학년도가 끝난 뒤 1년까지 보관하고 파기합니다.</dd>
      </dl>
      <p className="text-[11px] text-slate-600 break-keep">동의하지 않을 수 있으나, 동의하지 않으면 신청할 수 없습니다.</p>
      <label htmlFor={id} className="flex items-center gap-2 min-h-[44px] cursor-pointer">
        <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} aria-invalid={!!error} />
        <span className="text-sm font-bold text-slate-900">위 내용에 동의합니다.</span>
      </label>
      {error && <p className="text-xs font-bold text-destructive" role="alert">{error}</p>}
    </div>
  );
}
