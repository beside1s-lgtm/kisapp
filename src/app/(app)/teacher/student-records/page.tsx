'use client';

import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Loader2, ShieldAlert, UserMinus } from 'lucide-react';
import { MainLayout } from '@/components/layout/main-layout';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/hooks/use-auth';
import { onOrgStructureUpdate } from '@/lib/services/settingsService';
import { checkHomeroomAccessPermission } from '@/lib/services/permissionService';
import { onMasterStudentsUpdate } from '@/lib/services/masterStudentService';
import { isTransferPending } from '@/lib/services/studentTransferService';
import { AttendanceShortcutCards } from '@/components/student-records/AttendanceShortcutCards';
import { TransferRequestsTable, type TransferStudent } from '@/components/student-records/TransferRequestsTable';
import type { OrgStructure } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';

const num = (v: unknown) => parseInt(String(v ?? '').replace(/[^0-9]/g, ''), 10) || 0;

/**
 * 학생출결/전출 업무 (학생출결 및 학적 담당자·시스템 설정 담당자 전용)
 * - 담임이 자리배치도에서 '전출'로 표시한 학생을 [전학 처리]로 확정하거나 [되돌리기]
 * - 출결 관련 기존 화면 바로가기
 * - ?student={master_students 문서 ID} 로 들어오면 해당 행을 강조 (메신저 '전출 처리 요청' 바로가기)
 */
export default function StudentRecordsPage() {
  const { user, profile } = useAuth();
  const [orgStructure, setOrgStructure] = useState<Partial<OrgStructure> | null>(null);
  const [allStudents, setAllStudents] = useState<MasterStudent[]>([]);
  const [orgLoaded, setOrgLoaded] = useState(false);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') setHighlightId(new URLSearchParams(window.location.search).get('student'));
    const unsubOrg = onOrgStructureUpdate((org) => {
      setOrgStructure(org);
      setOrgLoaded(true);
    });
    const unsubStudents = onMasterStudentsUpdate((students) => {
      setAllStudents(students || []);
      setStudentsLoaded(true);
    });
    return () => {
      unsubOrg();
      unsubStudents();
    };
  }, []);

  const perm = useMemo(
    () => checkHomeroomAccessPermission(user?.email, profile, orgStructure),
    [user?.email, profile, orgStructure]
  );
  const canAccess = perm.canAccessAllClasses;

  const transferStudents = useMemo(
    () =>
      (allStudents.filter(isTransferPending) as TransferStudent[]).sort(
        (a, b) => num(a.grade) - num(b.grade) || num(a.classNum) - num(b.classNum) || num(a.studentNum) - num(b.studentNum)
      ),
    [allStudents]
  );

  const loading = !orgLoaded || (canAccess && !studentsLoaded);

  return (
    <MainLayout
      title={
        <div className="flex items-center gap-2 min-w-0">
          <ClipboardCheck className="w-5 h-5 text-primary shrink-0" />
          <span className="truncate">학생출결/전출</span>
        </div>
      }
      contentClassName="px-2 sm:px-4 pb-6 pt-2 sm:pt-3 font-body"
    >
      {loading ? (
        <div className="flex h-[50vh] items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
        </div>
      ) : !canAccess ? (
        <div className="max-w-xl mx-auto my-12 p-6 bg-amber-50 border border-amber-200 rounded-2xl text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
          <h2 className="text-lg font-bold text-amber-900">학생출결/전출 업무 접근 권한이 없습니다</h2>
          <p className="text-sm text-amber-800 break-keep">
            조직도에서 &lsquo;학생출결 및 학적&rsquo; 업무 담당자로 지정되었거나 시스템 설정 담당자만 이용할 수 있습니다.
          </p>
        </div>
      ) : (
        <div className="w-full max-w-6xl mx-auto overflow-x-hidden space-y-5">
          <section className="space-y-2">
            <h2 className="text-sm font-bold text-slate-700">출결 업무 바로가기</h2>
            <AttendanceShortcutCards />
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
                <UserMinus className="w-4 h-4 text-rose-600" />
                전출 요청
                <Badge className="bg-destructive text-destructive-foreground text-[11px] px-1.5 py-0">{transferStudents.length}</Badge>
              </h2>
              <p className="text-xs text-slate-500 break-keep">
                담임이 자리배치도에서 &lsquo;전출&rsquo;로 표시한 학생입니다. 학급 명단에서는 이미 빠져 있습니다.
              </p>
            </div>
            <TransferRequestsTable
              students={transferStudents}
              highlightId={highlightId}
              userEmail={user?.email || undefined}
              canOpenStudentAdmin={perm.isSystemManager}
            />
          </section>
        </div>
      )}
    </MainLayout>
  );
}
