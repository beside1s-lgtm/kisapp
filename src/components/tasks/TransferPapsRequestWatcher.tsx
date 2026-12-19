'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, Ban, CheckCircle2, Loader2, PencilLine } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import {
  onMyTransferPapsRequests,
  papsFactorLabel,
  papsInputLink,
  papsStudentLabel,
  respondTransferPapsRequest,
  type TransferPapsStatus,
} from '@/lib/services/transferPapsService';
import { checkTransferPaps } from '@/components/teacher/homeroom/transfer/exportTransferPaps';

const laterKey = (email: string) => `kis_transfer_paps_later:${email}`;

/**
 * 체육 담당: 전출 학생 PAPS 기록 확인 요청 카드 (화면 오른쪽 아래).
 * - [입력하러 가기]: 체육 > 기록 입력의 그 학생 개별 입력창으로 이동
 * - [입력 완료]: 기록을 다시 확인해 5대 체력요인이 다 있으면 담임에게 알림 (아직 빠지면 무엇이 빠졌는지 알려 준다)
 * - [PAPS 측정 미실시]: 아직 측정하지 않아 보낼 기록이 없다고 담임에게 알림
 * 메신저 팝업에서 답해도 같은 학생 문서가 바뀌어 이 카드에서 사라진다.
 */
export function TransferPapsRequestWatcher() {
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
    return onMyTransferPapsRequests(myEmail, setList);
  }, [enabled, myEmail]);

  if (!enabled || later || list.length === 0) return null;

  const respond = async (s: MasterStudent, status: Exclude<TransferPapsStatus, 'requested'>) => {
    if (busy) return;
    const id = s.studentId || s.id;
    setBusy(`${id}:${status}`);
    try {
      if (status === 'entered') {
        const check = await checkTransferPaps(s);
        if (check.missingFactors.length > 0) {
          toast({
            variant: 'destructive',
            title: '아직 빠진 기록이 있습니다',
            description: `${papsStudentLabel(s)}: ${check.missingFactors.map(papsFactorLabel).join(', ')} 기록을 입력한 뒤 다시 눌러 주세요. 측정하지 않았다면 [PAPS 측정 미실시]를 누르세요.`,
          });
          return;
        }
      }
      const res = await respondTransferPapsRequest(s, status, { email: myEmail, name: myName });
      if (!res.success) {
        toast({ variant: 'destructive', title: '응답 실패', description: res.error || '잠시 후 다시 시도해 주세요.' });
        return;
      }
      toast({
        title: status === 'entered' ? '입력 완료로 답했습니다' : 'PAPS 측정 미실시로 답했습니다',
        description: `${papsStudentLabel(s)} 담임에게 알림을 보냈습니다.`,
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: '응답 실패', description: e?.message || '잠시 후 다시 시도해 주세요.' });
    } finally {
      setBusy(null);
    }
  };

  const postpone = () => {
    setLater(true);
    try { sessionStorage.setItem(laterKey(myEmail), '1'); } catch {}
  };

  return (
    <div
      role="dialog"
      aria-label="전출 학생 PAPS 기록 확인 요청"
      className="fixed right-3 sm:right-6 bottom-20 sm:bottom-6 z-[70] w-[calc(100vw-1.5rem)] max-w-sm rounded-2xl border-2 border-[#2471B2]/40 bg-white shadow-2xl animate-in slide-in-from-bottom-4 fade-in duration-300 print:hidden"
    >
      <div className="flex items-center gap-2 p-3.5 pb-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2471B2] text-white">
          <Activity className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-black text-slate-900 break-keep">전출 학생 PAPS 기록을 확인해 주세요</p>
          <p className="text-[11px] text-slate-600 break-keep">담임이 PAPS 기록을 보내려는데 빠진 요인이 있습니다.</p>
        </div>
      </div>

      <ul className="px-3.5 space-y-2 max-h-[50vh] overflow-y-auto overscroll-contain">
        {list.map((s) => {
          const id = s.studentId || s.id || '';
          const req = s.transferPapsRequest!;
          return (
            <li key={id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <p className="text-xs font-bold text-slate-900 break-keep">{papsStudentLabel(s)}</p>
              <p className="text-[11px] text-slate-600 break-keep">
                빠진 요인: <b className="text-[#B01E23]">{req.missingFactors.map(papsFactorLabel).join(', ')}</b>
              </p>
              <p className="text-[11px] text-slate-500">요청 {req.requestedByName || '담임'}</p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                <Link
                  href={papsInputLink(id)}
                  className="min-h-11 sm:min-h-9 flex items-center justify-center gap-1 rounded-lg border border-[#2471B2]/40 bg-white px-1.5 text-[11px] font-bold text-[#2471B2] hover:bg-blue-50 text-center break-keep"
                >
                  <PencilLine className="h-3.5 w-3.5 shrink-0" /> 입력하러 가기
                </Link>
                <button
                  type="button"
                  onClick={() => respond(s, 'entered')}
                  disabled={!!busy}
                  className="min-h-11 sm:min-h-9 flex items-center justify-center gap-1 rounded-lg bg-[#2471B2] px-1.5 text-[11px] font-bold text-white hover:bg-[#1d5d93] disabled:opacity-50 break-keep"
                >
                  {busy === `${id}:entered` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                  입력 완료
                </button>
                <button
                  type="button"
                  onClick={() => respond(s, 'not_measured')}
                  disabled={!!busy}
                  className="min-h-11 sm:min-h-9 flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 break-keep"
                >
                  {busy === `${id}:not_measured` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5 shrink-0" />}
                  PAPS 측정 미실시
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between gap-2 p-3.5 pt-2.5">
        <p className="text-[10.5px] text-slate-500 break-keep">메신저 팝업에서도 답할 수 있습니다.</p>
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
