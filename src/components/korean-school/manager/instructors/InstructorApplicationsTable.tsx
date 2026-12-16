'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, KeyRound, Loader2, Printer, ShieldOff, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { KOREAN_SCHOOL_INSTRUCTOR_ROLE, KS_AFFILIATION_LABELS, KS_INSTRUCTOR_STATUS_LABELS } from '@/lib/korean-school/constants';
import { ksWorkPeriodText } from '@/lib/korean-school/instructorApplication';
import { printInstructorApplications } from '@/lib/korean-school/instructorPrint';
import { notifyInstructorSelected, type KsSender } from '@/lib/korean-school/notify';
import { grantKoreanSchoolAccess, revokeKoreanSchoolAccess, updateKoreanSchoolInstructor } from '@/lib/services/koreanSchoolService';
import { getUsersDirectory } from '@/lib/services/userService';
import type { KoreanSchoolInstructor, KoreanSchoolTerm, KsInstructorStatus } from '@/lib/types/koreanSchool';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import { EmptyNote, SectionCard } from '../../shared/SectionCard';
import { InstructorDetailDialog } from './InstructorDetailDialog';
import { InstructorFormDialog } from './InstructorFormDialog';
import { InstructorImportButton } from './InstructorImportButton';

const STATUS_STYLE: Record<KsInstructorStatus, string> = {
  applied: 'bg-amber-100 text-amber-900 border-amber-300',
  approved: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  rejected: 'bg-slate-100 text-slate-600 border-slate-300',
};

/** 강사 신청 명단: 선발 · 시스템 접근 권한 부여/회수 */
export function InstructorApplicationsTable({ term, instructors, me }: { term: KoreanSchoolTerm; instructors: KoreanSchoolInstructor[]; me: KsSender }) {
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<Map<string, string>>(new Map());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detail, setDetail] = useState<KoreanSchoolInstructor | null>(null);
  const [grantTarget, setGrantTarget] = useState<KoreanSchoolInstructor | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<KoreanSchoolInstructor | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const loadAccounts = useCallback(async (force = false) => {
    try {
      const users = await getUsersDirectory(force);
      setAccounts(new Map(users.map((u) => [(u.email || '').toLowerCase(), u.role || ''])));
    } catch {
      // 계정 확인 실패 시 표시만 생략
    }
  }, []);
  useEffect(() => { loadAccounts(); }, [loadAccounts]);

  const sorted = useMemo(() => [...instructors].sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name, 'ko') : a.status === 'approved' ? -1 : b.status === 'approved' ? 1 : a.status === 'applied' ? -1 : 1)), [instructors]);
  const approvedCount = instructors.filter((i) => i.status === 'approved').length;

  const print = (list: KoreanSchoolInstructor[]) => {
    const ok = printInstructorApplications(list, { termLabel: term.label, workPeriod: ksWorkPeriodText(term), courses: term.courses });
    if (!ok) toast({ variant: 'destructive', title: '팝업이 막혀 있습니다', description: '브라우저에서 이 사이트의 팝업을 허용한 뒤 다시 눌러 주세요.' });
  };
  const printable = sorted.filter((i) => i.status !== 'rejected');

  const setStatus = async (ins: KoreanSchoolInstructor, status: KsInstructorStatus) => {
    setBusyId(ins.id);
    try {
      await updateKoreanSchoolInstructor(term.id, ins.id, { status });
      if (status === 'approved' && accounts.has(ins.email.toLowerCase())) {
        notifyInstructorSelected([ins.email], term.label, me).catch(() => {});
      }
      toast({ title: `${ins.name} 선생님: ${KS_INSTRUCTOR_STATUS_LABELS[status]}` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '처리하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setBusyId(null);
    }
  };

  const accountLabel = (ins: KoreanSchoolInstructor) => {
    const role = accounts.get(ins.email.toLowerCase());
    if (role === undefined) return <span className="text-slate-500">계정 없음</span>;
    if (role === KOREAN_SCHOOL_INSTRUCTOR_ROLE) return <span className="font-bold text-indigo-700">한글학교 전용</span>;
    return <span className="text-slate-700">교직원 계정{role ? `(${role})` : ''}</span>;
  };

  return (
    <SectionCard
      title={`강사 신청 명단 (선발 ${approvedCount}명 / 신청 ${instructors.length}명)`}
      icon={<Users className="w-4 h-4" />}
      description="선발한 강사를 [반 편성]에서 학급 담임으로 배정합니다. 본교 계정이 없는 강사는 [권한 부여]로 한글학교 담임 기능만 쓰는 계정을 만듭니다."
      actions={
        <>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAddOpen(true)}><UserPlus className="w-3.5 h-3.5 mr-1" />강사 직접 추가</Button>
          <InstructorImportButton term={term} />
          <Button size="sm" variant="outline" className="h-8 text-xs" disabled={!printable.length} onClick={() => print(printable)} title="미선발을 뺀 신청자 지원서를 한 번에 출력합니다">
            <Printer className="w-3.5 h-3.5 mr-1" />지원서 모두 출력
          </Button>
        </>
      }
    >
      {sorted.length ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <Table className="min-w-[980px]">
            <TableHeader>
              <TableRow className="bg-slate-100">
                <TableHead className="text-xs whitespace-nowrap">상태</TableHead>
                <TableHead className="text-xs whitespace-nowrap">이름</TableHead>
                <TableHead className="text-xs whitespace-nowrap">소속</TableHead>
                <TableHead className="text-xs whitespace-nowrap">연락처</TableHead>
                <TableHead className="text-xs whitespace-nowrap">희망</TableHead>
                <TableHead className="text-xs whitespace-nowrap">시스템 권한</TableHead>
                <TableHead className="text-xs whitespace-nowrap text-right">관리</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((ins) => {
                const role = accounts.get(ins.email.toLowerCase());
                const canGrant = ins.status === 'approved' && role === undefined;
                const canRevoke = role === KOREAN_SCHOOL_INSTRUCTOR_ROLE;
                return (
                  <TableRow key={ins.id}>
                    <TableCell><Badge variant="outline" className={`${STATUS_STYLE[ins.status]} text-[11px] font-bold whitespace-nowrap`}>{KS_INSTRUCTOR_STATUS_LABELS[ins.status]}</Badge></TableCell>
                    <TableCell className="text-xs font-bold text-slate-900 whitespace-nowrap">{ins.name}</TableCell>
                    <TableCell className="text-xs break-keep">{KS_AFFILIATION_LABELS[ins.affiliation] || '-'}{ins.affiliationDetail && <div className="text-[11px] text-slate-600">{ins.affiliationDetail}</div>}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap">{ins.email}<div className="text-[11px] text-slate-600">{ins.phone}</div></TableCell>
                    <TableCell className="text-xs whitespace-nowrap">{[ins.desiredCourse, ins.desiredGrades].filter(Boolean).join(' · ') || '-'}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      {ins.needsSystemAccess && <Badge variant="outline" className="bg-indigo-50 text-indigo-800 border-indigo-300 text-[10px] font-bold mr-1 whitespace-nowrap">권한 요청</Badge>}
                      {accountLabel(ins)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {busyId === ins.id && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />}
                        {ins.status !== 'approved' && (
                          <Button size="sm" className="h-7 px-2 text-[11px]" disabled={busyId === ins.id} onClick={() => setStatus(ins, 'approved')}><UserCheck className="w-3 h-3 mr-0.5" />선발</Button>
                        )}
                        {ins.status !== 'rejected' && (
                          <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" disabled={busyId === ins.id} onClick={() => setStatus(ins, 'rejected')}><UserX className="w-3 h-3 mr-0.5" />미선발</Button>
                        )}
                        {canGrant && (
                          <Button size="sm" variant="gold" className="h-7 px-2 text-[11px]" onClick={() => setGrantTarget(ins)}><KeyRound className="w-3 h-3 mr-0.5" />권한 부여</Button>
                        )}
                        {canRevoke && (
                          <Button size="sm" variant="outline" className="h-7 px-2 text-[11px] text-rose-700" onClick={() => setRevokeTarget(ins)}><ShieldOff className="w-3 h-3 mr-0.5" />권한 회수</Button>
                        )}
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setDetail(ins)} aria-label="신청서 보기"><Eye className="w-3.5 h-3.5" /></Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => print([ins])} aria-label="지원서 출력"><Printer className="w-3.5 h-3.5" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyNote>아직 강사 신청이 없습니다. 강사 신청 링크를 보내 주세요.</EmptyNote>
      )}

      <InstructorDetailDialog detail={detail} onClose={() => setDetail(null)} onPrint={(ins) => print([ins])} />

      <ConfirmDialog
        open={!!grantTarget}
        onOpenChange={(v) => !v && setGrantTarget(null)}
        title={`${grantTarget?.name || ''} 선생님에게 한글학교 담임 권한을 줄까요?`}
        description={
          <div className="space-y-1.5">
            <p>{grantTarget?.email} 계정을 &apos;{KOREAN_SCHOOL_INSTRUCTOR_ROLE}&apos; 직책으로 만듭니다. 로그인하면 한글학교 화면만 쓸 수 있습니다.</p>
            {grantTarget && !grantTarget.email.toLowerCase().endsWith('@kshcm.net') && (
              <p className="font-bold text-destructive">학교 계정(@kshcm.net)이 아니어서 이대로는 로그인할 수 없습니다. 학교 계정을 발급받은 뒤 그 이메일로 다시 등록해 주세요.</p>
            )}
          </div>
        }
        confirmLabel="권한 부여"
        onConfirm={async () => {
          if (!grantTarget) return;
          try {
            const r = await grantKoreanSchoolAccess(term.id, grantTarget);
            await loadAccounts(true);
            toast({ title: r.created ? '계정을 만들었습니다' : '이미 시스템 계정이 있습니다', description: r.created ? '담임 학급을 배정하면 그 학급 화면이 열립니다.' : `기존 계정(${r.existingRole || '직책 없음'})으로 로그인해 담임 화면을 씁니다.` });
          } catch (err: any) {
            toast({ variant: 'destructive', title: '권한을 주지 못했습니다', description: err?.message || String(err) });
          }
        }}
      />
      <ConfirmDialog
        open={!!revokeTarget}
        onOpenChange={(v) => !v && setRevokeTarget(null)}
        title={`${revokeTarget?.name || ''} 선생님의 한글학교 계정을 없앨까요?`}
        description="한글학교 전용으로 만든 계정만 지웁니다. 지우면 그 이메일로는 더 이상 로그인할 수 없습니다."
        confirmLabel="권한 회수"
        destructive
        onConfirm={async () => {
          if (!revokeTarget) return;
          try {
            await revokeKoreanSchoolAccess(term.id, revokeTarget);
            await loadAccounts(true);
            toast({ title: '권한을 회수했습니다' });
          } catch (err: any) {
            toast({ variant: 'destructive', title: '회수하지 못했습니다', description: err?.message || String(err) });
          }
        }}
      />
      <InstructorFormDialog term={term} open={addOpen} onOpenChange={setAddOpen} />
    </SectionCard>
  );
}
