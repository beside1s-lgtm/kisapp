'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Award, ShieldAlert, Loader2 } from 'lucide-react';
import { MainLayout } from '@/components/layout/main-layout';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/use-auth';
import { onOrgStructureUpdate } from '@/lib/services/settingsService';
import { checkScholarshipAccessPermission } from '@/lib/services/permissionService';
import { useSystemAcademicYear } from '@/lib/services/academicCalendarService';
import type { OrgStructure } from '@/lib/types';

export default function TeacherScholarshipPage() {
  const { user, profile } = useAuth();
  const systemYear = useSystemAcademicYear();
  const academicYear = systemYear || new Date().getFullYear();

  const [orgStructure, setOrgStructure] = useState<Partial<OrgStructure> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubOrg = onOrgStructureUpdate((org) => {
      setOrgStructure(org);
      setLoading(false);
    });
    const timer = setTimeout(() => setLoading(false), 1200);
    return () => {
      clearTimeout(timer);
      unsubOrg();
    };
  }, []);

  const canAccess = useMemo(
    () => checkScholarshipAccessPermission(user?.email, profile, orgStructure),
    [user?.email, profile, orgStructure]
  );

  if (loading && !orgStructure) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
        </div>
      </MainLayout>
    );
  }

  if (!canAccess) {
    return (
      <MainLayout>
        <div className="max-w-xl mx-auto mt-16 p-6 bg-white border border-rose-200 rounded-2xl text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">접근 권한이 없습니다</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            장학금 관리 페이지는 장학 업무 담당자 및 학교 관리자만 이용할 수 있습니다.
          </p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="w-full max-w-7xl mx-auto overflow-x-hidden space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-2xs">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Award className="w-4 h-4" />
              </div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                장학금 관리
              </h1>
              <Badge variant="outline" className="text-[11px] font-bold border-indigo-200 text-indigo-700 bg-indigo-50">
                {academicYear}학년도
              </Badge>
              <Badge variant="outline" className="text-[11px] font-semibold border-amber-200 text-amber-700 bg-amber-50">
                준비 중
              </Badge>
            </div>
            <p className="text-xs text-slate-500">
              장학금 선발, 장학생 추천 및 지급 현황을 관리하는 전용 업무 공간입니다.
            </p>
          </div>
        </div>

        <Card className="border border-slate-200 rounded-2xl bg-white shadow-2xs">
          <CardContent className="py-16 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700">장학금 업무 페이지를 준비 중입니다.</p>
            <p className="text-xs text-slate-500">
              세부 기능 요구사항이 확정되면 이곳에 장학금 관리 화면이 구성됩니다.
            </p>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
