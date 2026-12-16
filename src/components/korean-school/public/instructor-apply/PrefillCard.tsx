'use client';

import { useState } from 'react';
import { CheckCircle2, Download, Loader2, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { formatDateTime } from '@/lib/korean-school/format';
import { buildStaffAuthHeaders } from '@/lib/staffApiHeaders';
import type { KsInstructorPrefill } from '@/lib/types/koreanSchool';

/**
 * 앱 계정(교직원·한글학교 강사)으로 로그인한 신청자: 계정 정보와 이전 지원서를 불러와 입력칸을 채운다.
 * 로그인하지 않았으면 로그인 안내만 보인다. (남의 지원서를 이메일로 불러올 수 없도록 본인 확인은 로그인으로만)
 */
export function PrefillCard({ onLoaded }: { onLoaded: (p: KsInstructorPrefill) => void }) {
  const { user, profile, isParent, loading } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<KsInstructorPrefill | null>(null);

  if (loading) return null;

  if (!user || isParent) {
    const redirect = encodeURIComponent('/korean-school/instructor');
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm space-y-2">
        <p className="text-slate-800 break-keep">본교 교직원이나 한글학교 강사 계정이 있으면 로그인해서 내 정보와 <b>지난 지원서</b>를 불러올 수 있습니다.</p>
        <Button asChild variant="outline" className="h-10">
          <a href={`/login?redirect=${redirect}`}><LogIn className="w-4 h-4 mr-1.5" />로그인하고 불러오기</a>
        </Button>
      </div>
    );
  }

  const load = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/korean-school/instructor/prefill', { headers: await buildStaffAuthHeaders(), cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!json.success) throw new Error(json.error || '불러오지 못했습니다.');
      setResult(json.prefill);
      onLoaded(json.prefill);
    } catch (err: any) {
      setError(err?.message || '불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-primary/30 bg-[#eef6fc] p-3 text-sm space-y-2">
      <p className="text-slate-800 break-keep"><b>{profile?.name || user.email}</b> 선생님 계정으로 로그인되어 있습니다. 내 정보와 지난 지원서를 불러와 채울 수 있습니다.</p>
      {result ? (
        <div className="flex items-start gap-1.5 text-emerald-800 font-bold break-keep">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            {result.previous
              ? `${result.previous.isCurrentTerm ? '이번 학기에 낸' : `${result.previous.termLabel}`} 지원서(${formatDateTime(result.previous.submittedAt)})를 불러왔습니다.`
              : '계정 정보를 불러왔습니다. 지난 지원서는 없습니다.'}
            {result.history.length > 0 && ` 한글학교 교육경력 ${result.history.length}학기를 채웠습니다.`} 내용을 확인하고 고쳐 주세요.
          </span>
        </div>
      ) : (
        <Button type="button" className="h-10" onClick={load} disabled={busy}>
          {busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Download className="w-4 h-4 mr-1.5" />}내 정보·지난 지원서 불러오기
        </Button>
      )}
      {error && <p className="text-xs font-bold text-destructive" role="alert">{error}</p>}
    </div>
  );
}
