'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { MainLayout } from '@/components/layout/main-layout';
import { StudentCouncilManager } from '@/components/student-council/StudentCouncilManager';
import { useAuth } from '@/hooks/use-auth';
import { onOrgStructureUpdate } from '@/lib/services/settingsService';
import { checkStudentCouncilAccessPermission } from '@/lib/services/permissionService';
import { useSystemAcademicYear } from '@/lib/services/academicCalendarService';
import type { OrgStructure } from '@/lib/types';

/** 교육활동 > 학생 자치 — 학기별 전교어린이회 구성 */
export default function StudentCouncilPage() {
  const { user, profile } = useAuth();
  const systemYear = useSystemAcademicYear();
  const currentYear = systemYear || new Date().getFullYear();
  const [org, setOrg] = useState<Partial<OrgStructure> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onOrgStructureUpdate((o) => {
      setOrg(o);
      setLoading(false);
    });
    const timer = setTimeout(() => setLoading(false), 1200);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);

  const canAccess = useMemo(() => checkStudentCouncilAccessPermission(user?.email, profile, org), [user?.email, profile, org]);

  if (loading && !org) {
    return (
      <MainLayout title="학생 자치">
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  if (!canAccess) {
    return (
      <MainLayout title="학생 자치">
        <div className="max-w-xl mx-auto mt-16 p-6 bg-white border border-rose-200 rounded-2xl text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">접근 권한이 없습니다</h2>
          <p className="text-xs text-slate-600 leading-relaxed break-keep">
            학생 자치 페이지는 조직도에서 학생 자치 업무를 맡은 교원, 교장·교감·교무부장·6학년 부장과 관리자만 이용할 수 있습니다.
          </p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout title="학생 자치">
      <StudentCouncilManager currentYear={currentYear} editor={{ email: user?.email || '', name: profile?.name || user?.displayName || '' }} />
    </MainLayout>
  );
}
