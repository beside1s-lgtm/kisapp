'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  UserCheck,
  ShieldAlert,
  Loader2,
  Users,
  CalendarClock,
  ClipboardList,
  FileText,
  Sparkles,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/main-layout';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/use-auth';
import { onOrgStructureUpdate } from '@/lib/services/settingsService';
import { checkAdmissionsAccessPermission } from '@/lib/services/permissionService';
import { useSystemAcademicYear } from '@/lib/services/academicCalendarService';
import type { OrgStructure } from '@/lib/types';

export default function TeacherAdmissionsPage() {
  const { user, profile } = useAuth();
  const systemYear = useSystemAcademicYear();
  const academicYear = systemYear || new Date().getFullYear();

  const [orgStructure, setOrgStructure] = useState<Partial<OrgStructure> | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'applicants' | 'schedule' | 'docs'>('applicants');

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
    () => checkAdmissionsAccessPermission(user?.email, profile, orgStructure),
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
            신입생 인터뷰 업무 페이지는 신입생 모집·입학 담당자 및 학교 관리자만 이용할 수 있습니다.
          </p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="w-full max-w-7xl mx-auto overflow-x-hidden space-y-4">
        {/* 상단 헤더 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-2xs">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                신입생 인터뷰 관리
              </h1>
              <Badge variant="outline" className="text-[11px] font-bold border-indigo-200 text-indigo-700 bg-indigo-50">
                {academicYear}학년도
              </Badge>
              <Badge variant="outline" className="text-[11px] font-semibold border-amber-200 text-amber-700 bg-amber-50">
                기능 준비 중
              </Badge>
            </div>
            <p className="text-xs text-slate-500">
              신입생 지원자 현황, 면접 일정 배정, 인터뷰 평가 기록 및 입학 안내 업무를 관리하는 전용 공간입니다.
            </p>
          </div>
        </div>

        {/* 요약 KPI 카드 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="border border-slate-200 rounded-xl shadow-2xs bg-white">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-slate-500">전체 지원자</p>
                <p className="text-xl font-black text-slate-900">0명</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </CardContent>
          </Card>
          <Card className="border border-slate-200 rounded-xl shadow-2xs bg-white">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-slate-500">면접 예정</p>
                <p className="text-xl font-black text-indigo-700">0명</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <CalendarClock className="w-4 h-4" />
              </div>
            </CardContent>
          </Card>
          <Card className="border border-slate-200 rounded-xl shadow-2xs bg-white">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-slate-500">인터뷰 완료</p>
                <p className="text-xl font-black text-emerald-700">0명</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <ClipboardList className="w-4 h-4" />
              </div>
            </CardContent>
          </Card>
          <Card className="border border-slate-200 rounded-xl shadow-2xs bg-white">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-slate-500">입학 확정·대기</p>
                <p className="text-xl font-black text-amber-700">0명</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 업무 탭 영역 */}
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="w-full">
          <TabsList className="bg-slate-100 p-1 rounded-xl">
            <TabsTrigger value="applicants" className="text-xs font-bold rounded-lg">
              지원자·면접 명단
            </TabsTrigger>
            <TabsTrigger value="schedule" className="text-xs font-bold rounded-lg">
              면접 일정·평가표
            </TabsTrigger>
            <TabsTrigger value="docs" className="text-xs font-bold rounded-lg">
              안내·기안 연동
            </TabsTrigger>
          </TabsList>

          <TabsContent value="applicants" className="mt-3 data-[state=inactive]:hidden">
            <Card className="border border-slate-200 rounded-2xl bg-white shadow-2xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <span>신입생 지원자 및 인터뷰 명단</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="py-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-700">세부 기능을 준비 중입니다.</p>
                <p className="text-xs text-slate-500">
                  지원자 등록·엑셀 업로드, 지원 학년별 필터, 인터뷰 상태 관리 기능이 순차적으로 추가될 예정입니다.
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="schedule" className="mt-3 data-[state=inactive]:hidden">
            <Card className="border border-slate-200 rounded-2xl bg-white shadow-2xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-indigo-600" />
                  <span>면접 일정 및 평가표</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="py-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-700">면접 일정·평가표 구성을 준비 중입니다.</p>
                <p className="text-xs text-slate-500">
                  면접관 배정, 일자별 시간표, 항목별 인터뷰 평가 기록 기능이 이 탭에 연결될 예정입니다.
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="docs" className="mt-3 data-[state=inactive]:hidden">
            <Card className="border border-slate-200 rounded-2xl bg-white shadow-2xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>입학 안내 및 전자결재 기안 연동</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="py-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-700">기안·안내 연동 기능을 준비 중입니다.</p>
                <p className="text-xs text-slate-500">
                  신입생 면접 결과 보고, 입학 확정자 명단 기안 상신 및 학생 계정 일괄 등록 연동이 추가될 예정입니다.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
