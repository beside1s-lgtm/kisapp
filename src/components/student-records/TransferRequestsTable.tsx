'use client';

import { useState } from 'react';
import { ClipboardCheck, Loader2, Undo2, UserMinus, Inbox } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { MasterStudent } from '@/lib/types/masterStudent';
import {
  cancelStudentTransfer,
  confirmStudentTransfer,
  formatTransferDday,
  getTransferDday,
  isRemovedFromRoster,
  setTransferConfirmedDate,
  TRANSFER_TYPE_LABEL,
} from '@/lib/services/studentTransferService';
import { TransferConfirmedDateCell } from './TransferConfirmedDateCell';
import { TransferManagerChecklistDialog } from './TransferManagerChecklistDialog';
import { getTransferManagerProgress } from '@/lib/students/transferManagerChecklist';

/** master_students 문서의 전출 표시 필드 */
export type TransferStudent = MasterStudent & {
  transferRequestedByName?: string;
  transferRequestedBy?: string;
  transferGradeClass?: string;
  transferRequestedAt?: { toDate?: () => Date };
};

type PendingAction = { kind: 'confirm' | 'cancel'; student: TransferStudent } | null;

interface Props {
  students: TransferStudent[];
  /** ?student= 로 들어온 학생 (행 강조) */
  highlightId?: string | null;
  userEmail?: string;
  /** (사용 안 함) 예전 [상세] 버튼 표시 여부 — 호출부 호환용 */
  canOpenStudentAdmin?: boolean;
}

const TYPE_BADGE: Record<string, string> = {
  transfer: 'bg-sky-100 text-sky-800 border-sky-300',
  exemption: 'bg-amber-100 text-amber-900 border-amber-300',
  other: 'bg-slate-100 text-slate-700 border-slate-300',
};

/** D-day 배지 색: 지남(회색) · 3일 이내(빨강, 인계 마감) · 7일 이내(주황) · 그 외(파랑) */
function ddayClass(dday: number | null): string {
  if (dday === null) return 'bg-slate-100 text-slate-600 border-slate-300';
  if (dday < 0) return 'bg-slate-200 text-slate-700 border-slate-300';
  if (dday <= 3) return 'bg-rose-100 text-rose-800 border-rose-300';
  if (dday <= 7) return 'bg-amber-100 text-amber-900 border-amber-300';
  return 'bg-sky-100 text-sky-800 border-sky-300';
}

/** 담임이 '전출'을 신청한 학생 목록: 확정일 기입, [전학 처리] 확정 또는 [되돌리기] */
export function TransferRequestsTable({ students, highlightId, userEmail }: Props) {
  const { toast } = useToast();
  const [pending, setPending] = useState<PendingAction>(null);
  /** 담당자 체크리스트를 연 학생 (목록이 실시간으로 바뀌어도 최신 값을 보도록 id로 보관) */
  const [checklistId, setChecklistId] = useState<string | null>(null);
  const checklistStudent = checklistId ? students.find((x) => (x.studentId || x.id) === checklistId) || null : null;
  const [working, setWorking] = useState(false);

  const run = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!pending || working) return;
    const { kind, student } = pending;
    setWorking(true);
    try {
      if (kind === 'cancel') {
        const res = await cancelStudentTransfer(student.studentId || student.id || '', userEmail);
        toast(
          res.success
            ? { title: '전출 되돌리기 완료', description: `${student.name} 학생이 학급 명단에 다시 나타납니다.` }
            : { variant: 'destructive', title: '전출 되돌리기 실패', description: res.error }
        );
        if (res.success) setPending(null);
      } else {
        const res = await confirmStudentTransfer(student, userEmail);
        toast(
          res.success
            ? {
                title: '전학 처리 완료',
                description: `${student.name} 학생 정보를 정리했습니다. (스쿨버스 좌석 ${res.busSeatsReleased ?? 0}석 반환, 방과후 ${res.enrollmentsRemoved ?? 0}건 취소)`,
              }
            : { variant: 'destructive', title: '전학 처리 실패', description: res.error }
        );
        if (res.success) setPending(null);
      }
    } finally {
      setWorking(false);
    }
  };

  if (students.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-sm text-slate-500">
        <Inbox className="h-6 w-6 text-slate-400" />
        처리할 전출 요청이 없습니다.
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <Table className="min-w-[1180px]">
          <TableHeader className="bg-slate-100">
            <TableRow>
              <TableHead className="whitespace-nowrap">학년·반·번호</TableHead>
              <TableHead className="whitespace-nowrap">이름</TableHead>
              <TableHead className="whitespace-nowrap">유형</TableHead>
              <TableHead className="whitespace-nowrap">예정일</TableHead>
              <TableHead className="whitespace-nowrap">확정일</TableHead>
              <TableHead className="whitespace-nowrap">가는 학교</TableHead>
              <TableHead className="whitespace-nowrap">신청한 선생님</TableHead>
              <TableHead className="whitespace-nowrap text-right">처리</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {students.map((s) => {
              const at = s.transferRequestedAt?.toDate?.();
              const legacy = s.transferPending !== true; // 예전 방식(즉시 명단 제외) 표시
              const dday = legacy ? null : getTransferDday(s);
              const removed = isRemovedFromRoster(s);
              const typeKey = s.transferType || 'transfer';
              const isHighlight = !!highlightId && (s.id === highlightId || s.studentId === highlightId);
              return (
                <TableRow key={s.id || s.studentId} className={cn(isHighlight && 'bg-amber-50 ring-2 ring-inset ring-amber-300')}>
                  <TableCell className="whitespace-nowrap font-medium text-slate-700">
                    {s.grade}학년 {s.classNum}반 {s.studentNum ? `${s.studentNum}번` : ''}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="font-bold text-slate-900">{s.name}</span>
                    <Badge
                      className={cn(
                        'ml-1.5 text-[10px] border px-1 py-0 whitespace-nowrap',
                        removed ? 'bg-slate-200 text-slate-700 border-slate-300' : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      )}
                    >
                      {removed ? '명단 제외됨' : '명단 유지 중'}
                    </Badge>
                    {s.transferReadyAt ? (
                      <Badge
                        className="ml-1 text-[10px] border px-1 py-0 whitespace-nowrap bg-blue-50 text-[#2471B2] border-blue-300 hover:bg-blue-50"
                        title={`담임 ${s.transferReadyByName || ''} 선생님이 체크리스트를 마치고 서류 인계를 알렸습니다.`}
                      >
                        서류 준비 완료
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {legacy ? (
                      <span className="text-xs text-slate-400">-</span>
                    ) : (
                      <Badge className={cn('text-[11px] border px-1.5 py-0 whitespace-nowrap', TYPE_BADGE[typeKey])}>
                        {TRANSFER_TYPE_LABEL[typeKey]}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {legacy ? (
                      <span className="text-xs text-slate-400">미입력</span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <span className="text-xs text-slate-700 tabular-nums">{s.transferPlannedDate || '-'}</span>
                        {dday !== null && (
                          <Badge className={cn('text-[10px] border px-1 py-0 whitespace-nowrap', ddayClass(dday))} title="확정일이 있으면 확정일 기준">
                            {formatTransferDday(dday)}
                          </Badge>
                        )}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {legacy ? (
                      <span className="text-xs text-slate-400">-</span>
                    ) : (
                      <TransferConfirmedDateCell
                        value={s.transferConfirmedDate || ''}
                        studentName={s.name}
                        onSave={(date) => setTransferConfirmedDate(s.studentId || s.id || '', date, userEmail)}
                      />
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-slate-700 max-w-[220px]">
                    <p className="truncate" title={s.transferDestination || ''}>{s.transferDestination || '-'}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-slate-700 text-xs">
                    <p>{s.transferRequestedByName || s.transferRequestedBy || '-'}</p>
                    <p className="text-[11px] text-slate-500">{at ? at.toLocaleString('ko-KR') : ''}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {s.transferPending === true && (() => {
                        const p = getTransferManagerProgress(s.transferType, s.transferManagerChecklist);
                        const all = p.total > 0 && p.done === p.total;
                        return (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setChecklistId(s.studentId || s.id || null)}
                            className={cn(
                              'h-9 text-xs font-bold',
                              all ? 'border-emerald-300 text-emerald-700 hover:bg-emerald-50' : 'border-[#2471B2]/40 text-[#2471B2] hover:bg-blue-50'
                            )}
                          >
                            <ClipboardCheck className="mr-1 h-3.5 w-3.5" /> 체크리스트
                            <span className="ml-0.5 tabular-nums">{p.done}/{p.total}</span>
                          </Button>
                        );
                      })()}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPending({ kind: 'cancel', student: s })}
                        className="h-9 text-xs font-bold"
                      >
                        <Undo2 className="mr-1 h-3.5 w-3.5" /> 되돌리기
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setPending({ kind: 'confirm', student: s })}
                        className="h-9 text-xs font-bold"
                      >
                        <UserMinus className="mr-1 h-3.5 w-3.5" /> 전학 처리
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <TransferManagerChecklistDialog
        student={checklistStudent}
        open={!!checklistStudent}
        onOpenChange={(o) => !o && setChecklistId(null)}
      />

      <AlertDialog open={!!pending} onOpenChange={(o) => !working && !o && setPending(null)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base">
              {pending?.kind === 'confirm'
                ? `${pending.student.name} 학생을 전학 처리할까요?`
                : `${pending?.student.name} 학생의 전출을 되돌릴까요?`}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              {pending?.kind === 'confirm' ? (
                <div className="space-y-1 text-sm text-slate-600 break-keep">
                  {(() => {
                    const d = pending.student.transferPending === true ? getTransferDday(pending.student) : null;
                    return d !== null && d > 0 ? (
                      <p className="rounded-md border border-rose-300 bg-rose-50 px-2 py-1.5 text-xs font-bold text-[#B01E23]">
                        아직 전출일 전입니다 ({formatTransferDday(d)}). 지금 처리하면 담임 출석부에서도 바로 빠집니다.
                      </p>
                    ) : null;
                  })()}
                  <p>다음을 한 번에 처리하며 되돌릴 수 없습니다.</p>
                  <ul className="list-disc pl-5 text-xs space-y-0.5">
                    <li>배정된 스쿨버스 좌석 해제 (빈자리로 반환)</li>
                    <li>신청된 방과후 수업 전수 취소</li>
                    <li>학생 계정 및 마스터 DB 영구 삭제</li>
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-slate-600 break-keep">
                  전출 신청을 지우고 학급 명단에 남게 합니다. 신청한 담임에게 알림이 갑니다.
                </p>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={working} className="min-h-11 sm:min-h-10">아니요</AlertDialogCancel>
            <AlertDialogAction
              onClick={run}
              disabled={working}
              className={cn('min-h-11 sm:min-h-10', pending?.kind === 'confirm' && 'bg-destructive text-destructive-foreground hover:bg-destructive/90')}
            >
              {working && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {working ? '처리 중…' : pending?.kind === 'confirm' ? '예, 전학 처리' : '예, 되돌리기'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
