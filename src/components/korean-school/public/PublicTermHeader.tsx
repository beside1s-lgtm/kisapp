'use client';

import { CalendarClock, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/korean-school/format';
import type { KsPublicTermInfo } from '@/lib/types/koreanSchool';
import { publicStateMessage } from './usePublicTerm';

/** 신청 기간 · 안내문 · 상태 안내 */
export function PublicTermHeader({ term, loading, error, reload, what }: { term: KsPublicTermInfo | null; loading: boolean; error: string | null; reload: () => void; what: string }) {
  if (loading) return <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-600"><Loader2 className="w-4 h-4 animate-spin" />불러오는 중…</div>;
  if (error) {
    return (
      <div className="bg-white border border-rose-200 rounded-2xl p-4 text-center space-y-2">
        <p className="text-sm font-bold text-destructive">{error}</p>
        <Button variant="outline" size="sm" onClick={reload}><RefreshCw className="w-3.5 h-3.5 mr-1" />다시 시도</Button>
      </div>
    );
  }
  const stateMsg = publicStateMessage(term, what);
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
      {term && <div className="text-base font-black text-slate-900">{term.label}</div>}
      {term && (term.openAt || term.closeAt) && (
        <div className="flex items-start gap-1.5 text-sm text-slate-800">
          <CalendarClock className="w-4 h-4 mt-0.5 text-primary shrink-0" />
          <span className="break-keep">{what} 기간: {term.openAt ? formatDateTime(term.openAt) : '-'} ~ {term.closeAt ? formatDateTime(term.closeAt) : '-'}</span>
        </div>
      )}
      {term?.notice && <p className="text-sm text-slate-700 whitespace-pre-wrap break-keep bg-slate-50 border border-slate-200 rounded-xl p-3">{term.notice}</p>}
      {stateMsg && <p className="text-sm font-bold text-[#B01E23] break-keep">{stateMsg} 문의는 한글학교 담당자에게 해 주세요.</p>}
    </div>
  );
}
