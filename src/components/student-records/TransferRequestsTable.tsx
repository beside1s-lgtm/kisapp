'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Loader2, Undo2, UserMinus, Inbox } from 'lucide-react';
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
import { cancelStudentTransfer, confirmStudentTransfer } from '@/lib/services/studentTransferService';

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
  /** 통합 학생 계정 관리(/admin/students) 접근 가능 시 [상세] 버튼 표시 */
  canOpenStudentAdmin?: boolean;
}

/** 담임이 '전출'로 표시한 학생 목록: [전학 처리] 확정 또는 [되돌리기] */
export function TransferRequestsTable({ students, highlightId, userEmail, canOpenStudentAdmin }: Props) {
  const { toast } = useToast();
  const [pending, setPending] = useState<PendingAction>(null);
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
        <Table className="min-w-[760px]">
          <TableHeader className="bg-slate-100">
            <TableRow>
              <TableHead className="whitespace-nowrap">학년·반·번호</TableHead>
              <TableHead className="whitespace-nowrap">이름</TableHead>
              <TableHead className="whitespace-nowrap">요청한 선생님</TableHead>
              <TableHead className="whitespace-nowrap">요청 일시</TableHead>
              <TableHead className="whitespace-nowrap text-right">처리</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {students.map((s) => {
              const at = s.transferRequestedAt?.toDate?.();
              const isHighlight = !!highlightId && (s.id === highlightId || s.studentId === highlightId);
              return (
                <TableRow key={s.id || s.studentId} className={cn(isHighlight && 'bg-amber-50 ring-2 ring-inset ring-amber-300')}>
                  <TableCell className="whitespace-nowrap font-medium text-slate-700">
                    {s.grade}학년 {s.classNum}반 {s.studentNum ? `${s.studentNum}번` : ''}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="font-bold text-slate-900">{s.name}</span>
                    <Badge className="ml-1.5 text-[10px] bg-rose-100 text-rose-800 border border-rose-300 px-1 py-0 whitespace-nowrap">전출 요청</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-slate-700">{s.transferRequestedByName || s.transferRequestedBy || '-'}</TableCell>
                  <TableCell className="whitespace-nowrap text-slate-600 text-xs">{at ? at.toLocaleString('ko-KR') : '-'}</TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {canOpenStudentAdmin && (
                        <Button asChild variant="ghost" size="sm" className="h-9 text-xs">
                          <Link href={`/admin/students?student=${encodeURIComponent(s.id || s.studentId)}`}>
                            <ExternalLink className="mr-1 h-3.5 w-3.5" /> 상세
                          </Link>
                        </Button>
                      )}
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
                  <p>다음을 한 번에 처리하며 되돌릴 수 없습니다.</p>
                  <ul className="list-disc pl-5 text-xs space-y-0.5">
                    <li>배정된 스쿨버스 좌석 해제 (빈자리로 반환)</li>
                    <li>신청된 방과후 수업 전수 취소</li>
                    <li>학생 계정 및 마스터 DB 영구 삭제</li>
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-slate-600 break-keep">
                  전출 표시를 지우고 학급 명단에 다시 나타나게 합니다. 요청한 담임에게 알림이 갑니다.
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
