'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, Ban, CheckCircle2, Clock, FileDown, Loader2, RefreshCw, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import {
  isPapsTransferGrade,
  onTransferPapsStudent,
  papsFactorLabel,
  requestTransferPapsCheck,
} from '@/lib/services/transferPapsService';
import { checkTransferPaps, downloadTransferPapsXlsx, type TransferPapsCheck } from './exportTransferPaps';
import { useTranslation } from '@/hooks/use-translation';

const fmtAt = (iso?: string | null) => {
  try {
    return iso ? format(new Date(iso), 'M/d HH:mm') : '';
  } catch {
    return '';
  }
};

/**
 * 체크리스트 '건강기록부' 단계의 PAPS 기록 (5·6학년만 — 다른 학년은 PAPS 기록을 보내지 않아 아무것도 그리지 않는다).
 * - 5대 체력요인(순발력·근력/근지구력·유연성·심폐지구력·BMI)이 모두 있으면 [PAPS 기록 내려받기].
 * - 빠진 요인이 있으면 해당 학년 체육 담당에게 확인 요청을 한 번 자동으로 보내고 응답 상태를 보여 준다.
 *   체육 담당이 [입력 완료]로 답하면 기록을 다시 확인하고, [PAPS 측정 미실시]면 보낼 기록이 없다고 안내한다.
 */
export function TransferPapsDownloadButton({ student }: { student: MasterStudent }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { user, profile } = useAuth();
  const masterId = student.studentId || student.id || '';
  const papsGrade = isPapsTransferGrade(student.grade);

  const [live, setLive] = useState<MasterStudent | null>(null);
  const [check, setCheck] = useState<TransferPapsCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const autoRequested = useRef(false);

  const cur = live || student;
  const req = cur.transferPapsRequest || null;
  const myEmail = (profile?.email || user?.email || '').trim().toLowerCase();
  const myName = profile?.name || user?.displayName || myEmail;

  useEffect(() => {
    if (!papsGrade || !masterId) return;
    return onTransferPapsStudent(masterId, setLive);
  }, [papsGrade, masterId]);

  const runCheck = useCallback(async () => {
    if (!papsGrade) return;
    setChecking(true);
    try {
      setCheck(await checkTransferPaps(student));
    } catch (e) {
      console.warn('[TransferPapsDownloadButton] PAPS 기록 확인 실패:', e);
    } finally {
      setChecking(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [papsGrade, masterId]);

  // 처음 열 때, 체육 담당이 응답했을 때 기록을 다시 확인한다
  useEffect(() => {
    runCheck();
  }, [runCheck, req?.status, req?.respondedAt]);

  const sendRequest = useCallback(
    async (missing: string[], auto: boolean) => {
      if (requesting || !myEmail) return;
      setRequesting(true);
      const res = await requestTransferPapsCheck(cur, missing, { email: myEmail, name: myName });
      setRequesting(false);
      if (!res.success) {
        toast({ variant: 'destructive', title: '체육 담당 확인 요청 실패', description: res.error });
        return;
      }
      toast({
        title: auto ? 'PAPS 기록이 부족해 체육 담당에게 확인을 요청했습니다' : '체육 담당에게 다시 요청했습니다',
        description: `${(res.targetNames || []).join(', ')} 선생님에게 메신저 알림을 보냈습니다.`,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [requesting, myEmail, myName, cur]
  );

  const missing = check?.missingFactors || [];
  const complete = !!check && missing.length === 0;

  // 기록이 모자라고 아직 요청한 적이 없으면 한 번 자동으로 요청한다
  useEffect(() => {
    if (!check || complete || req || autoRequested.current || !myEmail) return;
    autoRequested.current = true;
    sendRequest(missing, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check, complete, req, myEmail]);

  if (!papsGrade) return null;

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await downloadTransferPapsXlsx(student, check || undefined);
      if (!ok) {
        toast({
          title: t('c.teacher.homeroom.transfer.TransferPapsDownloadButton.1'),
          description: t('c.teacher.homeroom.transfer.TransferPapsDownloadButton.2', { v: student.nameKo || student.name }),
        });
      }
    } catch (e: any) {
      console.error(e);
      toast({ variant: 'destructive', title: t('c.teacher.homeroom.transfer.TransferPapsDownloadButton.3'), description: e?.message || t('p.teacher.inspection.9') });
    } finally {
      setBusy(false);
    }
  };

  const hasRows = (check?.summary.papsRows.length || 0) > 0;
  const downloadBtn = (label: string, primary: boolean) => (
    <Button
      type="button"
      variant="outline"
      onClick={handleDownload}
      disabled={busy}
      className={`min-h-11 sm:min-h-9 h-auto w-full sm:w-auto justify-start text-xs font-bold ${
        primary ? 'border-[#2471B2]/40 text-[#2471B2] hover:bg-blue-50' : 'border-slate-300 text-slate-700 hover:bg-slate-50'
      }`}
    >
      {busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <FileDown className="w-4 h-4 mr-1.5" />}
      {label}
    </Button>
  );

  if (!check) {
    return (
      <div className="px-2.5 pb-2.5 pl-10">
        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> PAPS 기록 확인 중…
        </p>
      </div>
    );
  }

  if (complete) {
    return (
      <div className="px-2.5 pb-2.5 pl-10">
        {downloadBtn(t('c.teacher.homeroom.transfer.TransferPapsDownloadButton.4'), true)}
        <p className="mt-1 text-[11px] text-slate-500 break-keep">{t('c.teacher.homeroom.transfer.TransferPapsDownloadButton.5')}</p>
      </div>
    );
  }

  const status = req?.status;
  return (
    <div className="px-2.5 pb-2.5 pl-10 space-y-1.5">
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-900 break-keep">
        <p className="flex items-center gap-1 font-bold">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> PAPS 기록 부족
        </p>
        <p className="mt-0.5">
          기록 없는 요인: <b>{missing.map(papsFactorLabel).join(', ')}</b>
        </p>
      </div>

      {status === 'not_measured' ? (
        <p className="flex items-start gap-1.5 rounded-lg border border-slate-300 bg-slate-50 p-2.5 text-[11px] text-slate-700 break-keep">
          <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            <b>PAPS 측정 미실시</b> — {req?.responderName || '체육 담당'} 선생님이 {fmtAt(req?.respondedAt)}에 답했습니다. 보낼 PAPS 기록이 없습니다.
          </span>
        </p>
      ) : status === 'requested' ? (
        <p className="flex items-start gap-1.5 text-[11px] text-slate-600 break-keep">
          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>체육 담당에게 확인을 요청했습니다 ({fmtAt(req?.requestedAt)}). 입력하거나 측정 미실시로 답하면 알려 드립니다.</span>
        </p>
      ) : status === 'entered' ? (
        <p className="flex items-start gap-1.5 text-[11px] text-slate-600 break-keep">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span>
            {req?.responderName || '체육 담당'} 선생님이 {fmtAt(req?.respondedAt)}에 입력 완료로 답했지만 아직 빠진 요인이 있습니다.
          </span>
        </p>
      ) : requesting ? (
        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> 체육 담당에게 확인 요청 중…
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {status !== 'not_measured' && (
          <Button
            type="button"
            variant="outline"
            onClick={() => sendRequest(missing, false)}
            disabled={requesting}
            className="min-h-11 sm:min-h-9 h-auto text-xs font-bold"
          >
            {requesting ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Send className="w-3.5 h-3.5 mr-1" />}
            {req ? '체육 담당에게 다시 요청' : '체육 담당에게 확인 요청'}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          onClick={runCheck}
          disabled={checking}
          className="min-h-11 sm:min-h-9 h-auto text-xs font-semibold text-slate-600"
        >
          {checking ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1" />}
          기록 다시 확인
        </Button>
        {hasRows && downloadBtn('있는 기록만 내려받기 (엑셀)', false)}
      </div>
    </div>
  );
}
