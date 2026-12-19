'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { CheckCircle2, Clock, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { onTransferPapsStudent } from '@/lib/services/transferPapsService';
import { requestTransferEval, resolveEvalTeachers, type EvalTeacher } from '@/lib/services/transferEvalService';

const fmtAt = (iso?: string | null) => {
  try {
    return iso ? format(new Date(iso), 'M/d HH:mm') : '';
  } catch {
    return '';
  }
};

/**
 * 체크리스트 '교과학습발달상황 입력' 단계: [교과 평가 요청]
 * 학생을 가르친 교과 담당(학년 교과 담당 + 수준별 영어·베트남어 그룹 담당)을 골라 평가 입력을 요청하고,
 * 교사별 입력 완료 상태를 실시간으로 보여 준다.
 */
export function TransferEvalRequestButton({ student }: { student: MasterStudent }) {
  const { toast } = useToast();
  const { user, profile } = useAuth();
  const masterId = student.studentId || student.id || '';
  const myEmail = (profile?.email || user?.email || '').trim().toLowerCase();
  const myName = profile?.name || user?.displayName || myEmail;

  const [live, setLive] = useState<MasterStudent | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<EvalTeacher[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!masterId) return;
    return onTransferPapsStudent(masterId, setLive);
  }, [masterId]);

  const req = (live || student).transferEvalRequest || null;
  const doneSet = new Set((req?.targets || []).filter((x) => x.status === 'done').map((x) => x.email));

  const openDialog = async () => {
    setOpen(true);
    setLoading(true);
    try {
      const list = await resolveEvalTeachers(live || student, myEmail);
      // 이미 요청한 교사도 목록에 (후보에서 빠졌더라도)
      (req?.targets || []).forEach((x) => {
        if (!list.some((c) => c.email === x.email)) list.push({ email: x.email, name: x.name, subjects: x.subjects });
      });
      setCandidates(list);
      setPicked(new Set(list.filter((c) => !doneSet.has(c.email)).map((c) => c.email)));
    } catch (e: any) {
      toast({ variant: 'destructive', title: '교과 담당 교사를 불러오지 못했습니다', description: e?.message });
    } finally {
      setLoading(false);
    }
  };

  const send = async () => {
    if (sending) return;
    setSending(true);
    const res = await requestTransferEval(live || student, candidates.filter((c) => picked.has(c.email)), { email: myEmail, name: myName });
    setSending(false);
    if (!res.success) {
      toast({ variant: 'destructive', title: '교과 평가 요청 실패', description: res.error });
      return;
    }
    setOpen(false);
    toast({ title: '교과 평가 입력을 요청했습니다', description: `${res.notified || 0}명에게 '전출자 평가 입력 요청' 알림을 보냈습니다.` });
  };

  const pendingCount = (req?.targets || []).filter((x) => x.status !== 'done').length;

  return (
    <div className="px-2.5 pb-2.5 pl-10 space-y-1.5">
      {req && req.targets.length > 0 && (
        <ul className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px] space-y-0.5">
          {req.targets.map((x) => (
            <li key={x.email} className="flex items-center gap-1.5 break-keep">
              {x.status === 'done' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              )}
              <span className="font-semibold text-slate-800">{x.name}</span>
              <span className="text-slate-500">({x.subjects.join(', ')})</span>
              <span className={`ml-auto whitespace-nowrap ${x.status === 'done' ? 'font-bold text-emerald-700' : 'text-slate-500'}`}>
                {x.status === 'done' ? `입력 완료 ${fmtAt(x.doneAt)}` : '입력 대기'}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="outline"
        onClick={openDialog}
        className="min-h-11 sm:min-h-9 h-auto w-full sm:w-auto justify-start border-[#2471B2]/40 text-[#2471B2] hover:bg-blue-50 text-xs font-bold"
      >
        <Send className="w-4 h-4 mr-1.5" />
        {req ? (pendingCount ? `교과 평가 다시 요청 (대기 ${pendingCount}명)` : '교과 평가 추가 요청') : '교과 평가 요청'}
      </Button>
      <p className="text-[11px] text-slate-500 break-keep">
        학기 중간 전출로 교과 평가가 아직 없으면, 이 학생을 가르친 교과 담당에게 NEIS 입력을 요청합니다. 영어·베트남어는 [수준별 수업 그룹]에 배정된 그룹 담당에게 갑니다.
      </p>

      <Dialog open={open} onOpenChange={(o) => !sending && setOpen(o)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>전출자 평가 입력 요청</DialogTitle>
            <DialogDescription className="break-keep">
              요청할 교과 담당 교사를 확인하세요. 받은 교사는 [입력하러 가기](NEIS)로 입력한 뒤 [입력 완료]를 누릅니다.
            </DialogDescription>
          </DialogHeader>
          {loading ? (
            <p className="flex items-center gap-1.5 py-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> 교과 담당 교사 확인 중…
            </p>
          ) : candidates.length === 0 ? (
            <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 break-keep">
              이 학년의 교과 담당 교사가 없습니다. 시스템 설정 &gt; 조직도의 [학년 교과 담당]과 교육활동 &gt; [수준별 수업 그룹]을 먼저 설정해 주세요.
            </p>
          ) : (
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {candidates.map((c) => {
                const done = doneSet.has(c.email);
                return (
                  <li key={c.email}>
                    <label className={`flex min-h-11 items-center gap-2.5 rounded-lg border p-2 ${done ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 cursor-pointer hover:bg-slate-50'}`}>
                      <Checkbox
                        checked={done || picked.has(c.email)}
                        disabled={done}
                        onCheckedChange={(v) =>
                          setPicked((p) => {
                            const n = new Set(p);
                            if (v) n.add(c.email);
                            else n.delete(c.email);
                            return n;
                          })
                        }
                        className="h-5 w-5"
                      />
                      <span className="min-w-0 flex-1 text-sm">
                        <b className="text-slate-900">{c.name}</b> <span className="text-xs text-slate-500">{c.subjects.join(', ')}</span>
                      </span>
                      {done && <span className="whitespace-nowrap text-[11px] font-bold text-emerald-700">입력 완료</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={sending}>
              취소
            </Button>
            <Button type="button" onClick={send} disabled={sending || loading || picked.size === 0} className="gap-1.5 font-bold">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {sending ? '보내는 중…' : `${picked.size}명에게 요청`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
