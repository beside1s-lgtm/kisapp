'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, FileText, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { completeTransferEval, evalStudentLabel, NEIS_URL, onMyTransferEvalRequests } from '@/lib/services/transferEvalService';

const laterKey = (email: string) => `kis_transfer_eval_later:${email}`;

/**
 * 교과 담당: '전출자 평가 입력 요청' 카드 (화면 가운데 아래).
 * [입력하러 가기] = NEIS, [입력 완료] = 담임에게 알림. 입력 완료하면 이 카드와 메신저 팝업 모두 다시 뜨지 않는다.
 */
export function TransferEvalRequestWatcher() {
  const { user, profile, loading, isParent } = useAuth();
  const { toast } = useToast();
  const [list, setList] = useState<MasterStudent[]>([]);
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const myEmail = (profile?.email || user?.email || '').trim().toLowerCase();
  const myName = profile?.name || user?.displayName || myEmail;
  const enabled = !loading && !!myEmail && !isParent;

  useEffect(() => {
    if (!enabled) return;
    try { setLater(sessionStorage.getItem(laterKey(myEmail)) === '1'); } catch {}
    return onMyTransferEvalRequests(myEmail, setList);
  }, [enabled, myEmail]);

  if (!enabled || later || list.length === 0) return null;

  const complete = async (s: MasterStudent) => {
    const id = s.studentId || s.id || '';
    if (busy || !id) return;
    setBusy(id);
    const res = await completeTransferEval(id, { email: myEmail, name: myName });
    setBusy(null);
    if (!res.success) {
      toast({ variant: 'destructive', title: '입력 완료 처리 실패', description: res.error });
      return;
    }
    toast({ title: '입력 완료로 처리했습니다', description: `${evalStudentLabel(s)} 담임에게 알림을 보냈습니다.` });
  };

  const postpone = () => {
    setLater(true);
    try { sessionStorage.setItem(laterKey(myEmail), '1'); } catch {}
  };

  return (
    <div
      role="dialog"
      aria-label="전출자 평가 입력 요청"
      className="fixed left-1/2 -translate-x-1/2 bottom-20 sm:bottom-6 z-[70] w-[calc(100vw-1.5rem)] max-w-sm rounded-2xl border-2 border-[#C49832]/60 bg-white shadow-2xl animate-in slide-in-from-bottom-4 fade-in duration-300 print:hidden"
    >
      <div className="flex items-center gap-2 p-3.5 pb-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#C49832] text-white">
          <FileText className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-black text-slate-900 break-keep">전출자 평가 입력 요청</p>
          <p className="text-[11px] text-slate-600 break-keep">NEIS에 교과 평가를 입력한 뒤 [입력 완료]를 눌러 주세요.</p>
        </div>
      </div>

      <ul className="px-3.5 space-y-2 max-h-[50vh] overflow-y-auto overscroll-contain">
        {list.map((s) => {
          const id = s.studentId || s.id || '';
          const req = s.transferEvalRequest;
          const mine = req?.targets.find((x) => x.email === myEmail);
          return (
            <li key={id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <p className="text-xs font-bold text-slate-900 break-keep">{evalStudentLabel(s)}</p>
              <p className="text-[11px] text-slate-600 break-keep">
                {mine?.subjects?.length ? `${mine.subjects.join(', ')} · ` : ''}요청 {req?.requestedByName || '담임'}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <a
                  href={NEIS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-11 sm:min-h-9 flex items-center justify-center gap-1 rounded-lg border border-[#2471B2]/40 bg-white px-2 text-xs font-bold text-[#2471B2] hover:bg-blue-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> 입력하러 가기
                </a>
                <button
                  type="button"
                  onClick={() => complete(s)}
                  disabled={!!busy}
                  className="min-h-11 sm:min-h-9 flex items-center justify-center gap-1 rounded-lg bg-[#2471B2] px-2 text-xs font-bold text-white hover:bg-[#1d5d93] disabled:opacity-50"
                >
                  {busy === id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  입력 완료
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between gap-2 p-3.5 pt-2.5">
        <p className="text-[10.5px] text-slate-500 break-keep">메신저 팝업에서도 [입력 완료]를 누를 수 있습니다.</p>
        <button
          type="button"
          onClick={postpone}
          className="min-h-11 sm:min-h-8 px-3 text-xs font-bold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
        >
          나중에
        </button>
      </div>
    </div>
  );
}
