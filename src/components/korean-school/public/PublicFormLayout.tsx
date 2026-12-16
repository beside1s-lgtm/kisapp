import type { ReactNode } from 'react';

/** 한글학교 공개 신청 화면 틀 (로그인 없이 링크로 접속) */
export function PublicFormLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-slate-50">
      <div className="h-1 w-full bg-primary" />
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <img src="/images/kis_symbol.png" alt="" className="w-9 h-9 object-contain shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-slate-600">호치민시한국국제학교 한글학교</div>
            <h1 className="text-base sm:text-lg font-black text-slate-900 break-keep">{title}</h1>
          </div>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-3 sm:px-4 py-4 pb-16 space-y-3">
        {subtitle && <p className="text-sm text-slate-700 break-keep">{subtitle}</p>}
        {children}
      </main>
    </div>
  );
}
