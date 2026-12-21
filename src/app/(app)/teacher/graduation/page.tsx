'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { GraduationCap, ShieldAlert, Users, ListChecks, Loader2, Trophy } from 'lucide-react';
import { MainLayout } from '@/components/layout/main-layout';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/use-auth';
import { onOrgStructureUpdate } from '@/lib/services/settingsService';
import { checkGraduationAccessPermission } from '@/lib/services/permissionService';
import { onMasterStudentsUpdate } from '@/lib/services/masterStudentService';
import { useSystemAcademicYear } from '@/lib/services/academicCalendarService';
import {
  onGraduationRecordsUpdate,
  onGraduationTasksUpdate,
  type GraduationStudentRecord,
  type GraduationTaskItem,
} from '@/lib/services/graduationService';
import { GraduationOverviewCards } from '@/components/graduation/GraduationOverviewCards';
import { GraduationRosterTab } from '@/components/graduation/GraduationRosterTab';
import { GraduationChecklistTab } from '@/components/graduation/GraduationChecklistTab';
import { GraduationAssessmentTab } from '@/components/graduation/assessment/GraduationAssessmentTab';
import { getAssessmentAccess } from '@/lib/graduation/assessment/permission';
import type { OrgStructure } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';

type GraduationTab = 'roster' | 'checklist' | 'assessment';

export default function TeacherGraduationPage() {
  const { user, profile } = useAuth();
  const systemYear = useSystemAcademicYear();
  const academicYear = systemYear || new Date().getFullYear();

  const [orgStructure, setOrgStructure] = useState<Partial<OrgStructure> | null>(null);
  const [allStudents, setAllStudents] = useState<MasterStudent[]>([]);
  const [recordsMap, setRecordsMap] = useState<Record<string, GraduationStudentRecord>>({});
  const [tasks, setTasks] = useState<GraduationTaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<GraduationTab>('roster');

  useEffect(() => {
    const unsubOrg = onOrgStructureUpdate((org) => {
      setOrgStructure(org);
      setLoading(false);
    });
    const unsubStudents = onMasterStudentsUpdate((students) => {
      setAllStudents(students || []);
      setLoading(false);
    });
    const timer = setTimeout(() => setLoading(false), 1200);
    return () => {
      clearTimeout(timer);
      unsubOrg();
      unsubStudents();
    };
  }, []);

  useEffect(() => {
    const unsubRecords = onGraduationRecordsUpdate(academicYear, setRecordsMap);
    const unsubTasks = onGraduationTasksUpdate(academicYear, setTasks);
    return () => {
      unsubRecords();
      unsubTasks();
    };
  }, [academicYear]);

  const perm = useMemo(
    () => checkGraduationAccessPermission(profile, orgStructure),
    [profile, orgStructure]
  );
  // 졸업사정은 위원회 위원만 (규정상 비공개)
  const canViewAssessment = useMemo(
    () => getAssessmentAccess(user?.email, orgStructure, Boolean(profile?.isAdmin)).canView,
    [user?.email, orgStructure, profile?.isAdmin]
  );

  // 메신저 [바로가기] ?tab=assessment — 위원 확인이 끝난 뒤 졸업사정 탭으로 연다
  useEffect(() => {
    if (canViewAssessment && new URLSearchParams(window.location.search).get('tab') === 'assessment') setActiveTab('assessment');
  }, [canViewAssessment]);

  // 6학년 졸업 대상자 추출 (전출·이미 졸업 처리 제외, 반→번호 순 정렬)
  const grade6Students = useMemo(() => {
    return allStudents
      .filter((s) => String(s.grade || '').trim() === '6' && s.status !== 'transferred')
      .sort((a, b) => {
        const cDiff = (parseInt(String(a.classNum || '0'), 10) || 0) - (parseInt(String(b.classNum || '0'), 10) || 0);
        if (cDiff !== 0) return cDiff;
        return (parseInt(String(a.studentNum || '0'), 10) || 0) - (parseInt(String(b.studentNum || '0'), 10) || 0);
      });
  }, [allStudents]);

  const stats = useMemo(() => {
    let readyCount = 0;
    let missingProfileCount = 0;
    grade6Students.forEach((s) => {
      const sid = s.studentId || s.id || '';
      if (recordsMap[sid]?.status === 'ready') readyCount++;
      if (!s.nameEn || !s.photoUrl) missingProfileCount++;
    });
    const completedTasks = tasks.filter((t) => t.completed).length;
    return {
      totalStudents: grade6Students.length,
      readyCount,
      missingProfileCount,
      completedTasks,
      totalTasks: tasks.length,
    };
  }, [grade6Students, recordsMap, tasks]);

  return (
    <MainLayout
      title={
        <div className="flex items-center gap-2 min-w-0">
          <GraduationCap className="w-5 h-5 text-amber-600 shrink-0" />
          <span className="font-bold text-slate-800 truncate">졸업 업무 관리</span>
          <Badge variant="outline" className="bg-blue-50 text-[#0E6EB8] border-blue-200 text-[10px] font-bold shrink-0">
            {academicYear}학년도
          </Badge>
          {perm.roleTitle && (
            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-[10px] font-bold shrink-0">
              {perm.roleTitle}
            </Badge>
          )}
        </div>
      }
      contentClassName="px-2 sm:px-4 pb-6 pt-2 sm:pt-3 font-body"
    >
      {loading ? (
        <div className="flex h-[50vh] items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
        </div>
      ) : !perm.canAccess ? (
        <div className="max-w-xl mx-auto my-12 p-6 bg-amber-50 border border-amber-200 rounded-2xl text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
          <h2 className="text-lg font-bold text-amber-900">졸업 업무 접근 권한이 없습니다</h2>
          <p className="text-xs text-amber-700 leading-relaxed">
            현재 로그인하신 계정({user?.email})은 졸업 업무 담당자, 6학년 부장 및 담임으로 지정되어 있지 않습니다.
            조직도 설정에서 담당자를 확인해 주세요.
          </p>
        </div>
      ) : (
        <div className="w-full max-w-7xl mx-auto space-y-3 sm:space-y-4">
          {/* 상단 현황 요약 카드 */}
          <GraduationOverviewCards
            totalStudents={stats.totalStudents}
            readyCount={stats.readyCount}
            missingProfileCount={stats.missingProfileCount}
            completedTasks={stats.completedTasks}
            totalTasks={stats.totalTasks}
          />

          {/* 2대 핵심 탭: 졸업 대상자 관리 / 졸업 준비 체크리스트 */}
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as GraduationTab)}
            className="w-full space-y-3"
          >
            <TabsList className={`${canViewAssessment ? 'flex justify-start overflow-x-auto overscroll-x-contain no-scrollbar sm:grid-cols-3 [&>button]:shrink-0' : 'grid grid-cols-2'} w-full sm:w-auto sm:inline-grid bg-slate-100 p-1 rounded-xl gap-1 h-auto shadow-2xs`}>
              <TabsTrigger
                value="roster"
                className="flex items-center justify-center gap-1.5 py-2 px-4 text-xs sm:text-sm font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-xs cursor-pointer"
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>졸업 대상자 관리 ({stats.totalStudents})</span>
              </TabsTrigger>
              <TabsTrigger
                value="checklist"
                className="flex items-center justify-center gap-1.5 py-2 px-4 text-xs sm:text-sm font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-xs cursor-pointer"
              >
                <ListChecks className="w-4 h-4 shrink-0" />
                <span>졸업 준비 체크리스트 ({stats.completedTasks}/{stats.totalTasks})</span>
              </TabsTrigger>
              {canViewAssessment && (
                <TabsTrigger
                  value="assessment"
                  className="flex items-center justify-center gap-1.5 py-2 px-4 text-xs sm:text-sm font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-xs cursor-pointer"
                >
                  <Trophy className="w-4 h-4 shrink-0" />
                  <span>졸업사정</span>
                </TabsTrigger>
              )}
            </TabsList>

            <TabsContent
              value="roster"
              className="data-[state=active]:block data-[state=inactive]:hidden m-0"
            >
              <GraduationRosterTab
                academicYear={academicYear}
                students={grade6Students}
                recordsMap={recordsMap}
                userEmail={user?.email || undefined}
              />
            </TabsContent>

            <TabsContent
              value="checklist"
              className="data-[state=active]:block data-[state=inactive]:hidden m-0"
            >
              <GraduationChecklistTab
                academicYear={academicYear}
                tasks={tasks}
                userEmail={user?.email || undefined}
              />
            </TabsContent>

            {canViewAssessment && (
              <TabsContent
                value="assessment"
                className="data-[state=active]:block data-[state=inactive]:hidden m-0"
              >
                <GraduationAssessmentTab
                  academicYear={academicYear}
                  students={grade6Students}
                  orgStructure={orgStructure}
                  userEmail={user?.email || undefined}
                  isAdmin={Boolean(profile?.isAdmin)}
                />
              </TabsContent>
            )}
          </Tabs>
        </div>
      )}
    </MainLayout>
  );
}
