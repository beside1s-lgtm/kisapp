'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { getAllMasterStudents } from '@/lib/services/masterStudentService';
import { getPeItems, getPeRecords } from '@/lib/services/peService';
import { getAllHealthStudentRecords } from '@/lib/services/healthService';
import type { Student, MeasurementItem, MeasurementRecord } from '@/lib/pe/types';
import { getOrgStructure, saveOrgStructure } from '@/lib/services/settingsService';
import { checkHealthAccessPermission, checkHealthRecordAccessPermission, getHealthAuthorizedEmails } from '@/lib/services/permissionService';
import type { OrgStructure } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { HeartPulse, RefreshCw, Loader2, ShieldCheck, Stethoscope, ShieldAlert, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { HealthRecordManagement } from '@/components/health/HealthRecordManagement';
import { DiseaseSurveillanceManagement } from '@/components/health/DiseaseSurveillanceManagement';
import { ClipboardList, Activity, PlaneTakeoff } from 'lucide-react';
import { TransferHealthRecordTab } from '@/components/health/transfer-health-record/TransferHealthRecordTab';
import { getHealthRecordFile, onTransferHealthRecordTasks } from '@/lib/services/transferHealthRecordService';
import type { DepartmentTask } from '@/lib/types';
import { useTranslation } from '@/hooks/use-translation';

function HealthDashboardSkeleton() {
  return (
    <div className="container mx-auto p-4 space-y-4">
      <Skeleton className="h-14 w-full rounded-xl" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
      <Skeleton className="h-[500px] w-full rounded-2xl" />
    </div>
  );
}

export default function TeacherHealthPage() {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const school = 'KISH';
  const router = useRouter();

  const [students, setStudents] = useState<Student[]>([]);
  const [items, setItems] = useState<MeasurementItem[]>([]);
  const [records, setRecords] = useState<MeasurementRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'records' | 'diseases' | 'transfers'>('records');

  // 전출생 건강기록부 업로드 요청 (탭 이름에 올릴 건수 표시)
  const [transferTasks, setTransferTasks] = useState<DepartmentTask[]>([]);
  useEffect(() => onTransferHealthRecordTasks(setTransferTasks), []);
  const transferPendingCount = transferTasks.filter((t) => t.status === 'active' && !getHealthRecordFile(t)).length;

  const [org, setOrg] = useState<Partial<OrgStructure> | null>(null);
  const [isOrgLoading, setIsOrgLoading] = useState(true);

  // 조직도 및 담당 업무 로드
  useEffect(() => {
    getOrgStructure().then(data => {
      setOrg(data || null);
      setIsOrgLoading(false);
    }).catch(() => {
      setIsOrgLoading(false);
    });
  }, []);

  const hasHealthPermission = useMemo(() => {
    return checkHealthAccessPermission(user?.email, profile, org);
  }, [user?.email, profile, org]);

  // 개인 민감정보(건강기록부) 조회/수정은 오직 보건 교사 및 학생 건강 업무 담당자만 허용
  const hasHealthRecordPermission = useMemo(() => {
    return checkHealthRecordAccessPermission(user?.email, org);
  }, [user?.email, org]);

  useEffect(() => {
    if (!isOrgLoading && hasHealthPermission && !hasHealthRecordPermission && activeTab === 'records') {
      setActiveTab('diseases');
    }
  }, [isOrgLoading, hasHealthPermission, hasHealthRecordPermission, activeTab]);

  // Firestore 보안 규칙(student_health_records)과 실시간 일치를 위해 보건/건강 담당자 이메일 목록 백그라운드 동기화
  useEffect(() => {
    if (isOrgLoading || !org || !hasHealthRecordPermission) return;
    const expected = getHealthAuthorizedEmails(org).sort();
    const current: string[] = Array.isArray((org as any).healthAuthorizedEmails)
      ? [...(org as any).healthAuthorizedEmails].sort()
      : [];
    if (JSON.stringify(expected) !== JSON.stringify(current)) {
      saveOrgStructure({ healthAuthorizedEmails: expected } as any).catch(() => {});
    }
  }, [isOrgLoading, org, hasHealthRecordPermission]);

  const CACHE_KEY = `health_dash_cache_v6_${school}`;

  const loadData = useCallback(async (force = false) => {
    if (isOrgLoading || !hasHealthPermission) return;

    // 1. 캐시 복원 (건강기록부 민감정보 권한자만 캐시 사용)
    if (!force && hasHealthRecordPermission) {
      try {
        const cached = sessionStorage.getItem(CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && Array.isArray(parsed.students) && parsed.students.length > 0) {
            setStudents(parsed.students);
            setItems(parsed.items || []);
            setRecords(parsed.records || []);
            setIsLoading(false);
          }
        }
      } catch (e) {}
    } else {
      setIsRefreshing(true);
    }

    try {
      // 1단계: 마스터 학생 명단(1,006명) 및 기본 측정 종목 우선 초고속 로드 (< 150ms)
      const [masterList, peItems] = await Promise.all([
        getAllMasterStudents(),
        getPeItems(school),
      ]);

      const peUuidToMasterIdMap = new Map<string, string>();
      masterList.forEach(s => {
        const masterId = s.id || s.studentId;
        if ((s as any).peStudentId) peUuidToMasterIdMap.set((s as any).peStudentId, masterId);
        peUuidToMasterIdMap.set(masterId, masterId);
      });

      const baseStudents: Student[] = masterList.map(s => ({
        id: s.id || s.studentId,
        school: '호치민시한국국제학교',
        grade: String(s.grade || ''),
        classNum: String(s.classNum || (s as any).class || ''),
        studentNum: String(s.studentNum || (s as any).number || ''),
        name: s.nameKo || s.name,
        gender: (s.gender as string)?.toLowerCase() === 'female' || (s.gender as any) === '여' ? '여' : '남',
        accessCode: (s as any).studentCode || '',
        personalCode: (s as any).studentCode || '',
        photoUrl: (s as any).photoUrl || '',
        peStudentId: (s as any).peStudentId || '',
        officialSchoolName: '호치민시한국국제학교',
      }));

      // 1차 학생 명단으로 UI 즉시 표시 (스켈레톤 해제)
      setStudents(baseStudents);
      setItems(peItems);
      setIsLoading(false);

      // 2단계: 건강기록부 상세 맵(보건교사/건강담당자 전용) 및 PAPS 측정 기록 백그라운드 비동기 스트리밍 병합
      Promise.all([
        hasHealthRecordPermission ? getAllHealthStudentRecords() : Promise.resolve({} as Record<string, Partial<Student>>),
        getPeRecords(school),
      ]).then(([healthRecordsMap, rawPeRecords]) => {
        const peRecords = rawPeRecords.map(r => ({
          ...r,
          studentId: peUuidToMasterIdMap.get(r.studentId) || r.studentId,
        }));
        setRecords(peRecords);

        // 통합학생계정의 academicHistory(진급 누적) Map 구성
        const masterMap = new Map(masterList.map(m => [m.id || m.studentId, m]));

        setStudents(prev => {
          const merged = prev.map(s => {
            const hData = healthRecordsMap[s.id] || {};
            const master = masterMap.get(s.id);

            // 재학이력 병합: 기존 저장/이관된 schoolHistory + 통합학생계정 진급 누적 academicHistory + 현재 학년
            const combinedHistory = [...(hData.schoolHistory || [])];

            // 1) 통합학생계정 진급 누적 이력(academicHistory) 병합
            (master?.academicHistory || []).forEach(ah => {
              const ahGrade = String(ah.grade || '').trim();
              if (!ahGrade) return;
              const exists = combinedHistory.some(
                h => String(h.grade).trim() === ahGrade && String(h.classNum).trim() === String(ah.classNum || '').trim()
              );
              if (!exists) {
                combinedHistory.push({
                  schoolName: hData.officialSchoolName || '호치민시한국국제학교',
                  grade: ahGrade,
                  classNum: String(ah.classNum || ''),
                  studentNum: String(ah.studentNum || ''),
                  teacherName: '',
                });
              }
            });

            // 2) 현재 재학 중인 통합학생계정 학년/반/번호가 이력에 없으면 자동 추가
            if (s.grade) {
              const curGrade = String(s.grade).trim();
              const curClass = String(s.classNum || '').trim();
              const hasCurrent = combinedHistory.some(
                h => String(h.grade).trim() === curGrade && String(h.classNum).trim() === curClass
              );
              if (!hasCurrent) {
                combinedHistory.push({
                  schoolName: hData.officialSchoolName || '호치민시한국국제학교',
                  grade: curGrade,
                  classNum: curClass,
                  studentNum: String(s.studentNum || '').trim(),
                  teacherName: hData.teacherName || '',
                });
              }
            }

            // 학년 오름차순 정렬 (1학년 -> 12학년)
            combinedHistory.sort((a, b) => (parseInt(a.grade) || 0) - (parseInt(b.grade) || 0));

            return {
              ...s,
              residentRegistrationNumber: hData.residentRegistrationNumber,
              guardianName: hData.guardianName || master?.parentName || '',
              bloodType: hData.bloodType,
              officialSchoolName: hData.officialSchoolName || '호치민시한국국제학교',
              teacherName: hData.teacherName,
              schoolHistory: combinedHistory,
              preSchoolImmunizations: hData.preSchoolImmunizations || {},
              postSchoolImmunizations: hData.postSchoolImmunizations || [],
              healthExams: hData.healthExams || {},
              otherExams: hData.otherExams || [],
              legacyGrowth: hData.legacyGrowth || {},
              legacyAbility: hData.legacyAbility || {},
            };
          });

          // 캐시 갱신 (건강기록부 열람 권한자만 캐시 저장)
          if (hasHealthRecordPermission) {
            try {
              sessionStorage.setItem(CACHE_KEY, JSON.stringify({
                students: merged,
                items: peItems,
                records: peRecords,
              }));
            } catch (e) {}
          }

          return merged;
        });
      }).catch(err => {
        console.error('Background health records fetch error:', err);
      });

    } catch (e) {
      console.error('Failed to load Health primary data:', e);
      setIsLoading(false);
    } finally {
      setIsRefreshing(false);
    }
  }, [school, CACHE_KEY, isOrgLoading, hasHealthPermission, hasHealthRecordPermission]);

  useEffect(() => {
    if (isOrgLoading) return;
    if (!hasHealthPermission) {
      setIsLoading(false);
      return;
    }
    loadData();
  }, [isOrgLoading, hasHealthPermission, loadData]);

  if (isLoading || isOrgLoading) {
    return <HealthDashboardSkeleton />;
  }

  if (!hasHealthPermission) {
    return (
      <div className="flex-1 w-full h-full min-h-0 overflow-y-auto overscroll-contain">
        <div className="w-full max-w-2xl mx-auto py-12 px-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto shadow-2xs">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-black text-slate-900">{t('p.teacher.health.2')}</h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
              {t('p.teacher.pe.14')}{user?.email || t('lost_and_found.status.unknown')}{t('p.teacher.health.3')}
            </p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 text-left text-xs text-slate-600 space-y-1 border border-slate-200/70 max-w-md mx-auto">
            <p className="font-bold text-slate-800">{t('p.teacher.pe.16')}</p>
            <p>{t('p.teacher.pe.17')}</p>
            <p>{t('p.teacher.health.4')}</p>
            <p>{t('p.teacher.health.5')}</p>
          </div>
          <div className="pt-2 flex justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push('/inbox')}
              className="text-xs font-bold"
            >
              <Home className="w-3.5 h-3.5 mr-1" />
              {t('p.teacher.pe.20')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

  return (
    <div className="flex-1 w-full h-full min-h-0 overflow-y-auto overscroll-contain">
      <div className="w-full max-w-7xl mx-auto px-2 sm:px-6 py-3 space-y-4 pb-32">
        {/* 1. 보건실 상단 타이틀 & 액션 바 */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-white shadow-md">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black text-slate-900">{t('p.teacher.health.6')}</h1>
                <Badge variant="outline" className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border-emerald-200">
                  {t('p.teacher.health.7')}
                </Badge>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                {t('p.teacher.health.8', { length: students.length })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadData(true)}
              disabled={isRefreshing}
              className="h-8 px-2.5 text-xs text-slate-700 border-slate-200"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isRefreshing ? 'animate-spin' : ''}`} />
              {t('p.recalled.12')}
            </Button>
          </div>
        </div>

        {/* 2. 업무 전환 탭바 */}
        <div className="bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('records')}
            className={`flex-1 sm:flex-none sm:min-w-[200px] h-10 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'records'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            {t('p.teacher.health.9')}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('diseases')}
            className={`flex-1 sm:flex-none sm:min-w-[200px] h-10 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'diseases'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Activity className="w-4 h-4" />
            {t('p.teacher.health.10')}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('transfers')}
            className={`flex-1 sm:flex-none sm:min-w-[200px] h-10 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'transfers'
                ? 'bg-[#2471B2] text-white shadow-xs'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <PlaneTakeoff className="w-4 h-4" />
            {t('p.teacher.health.11')}
            {transferPendingCount > 0 && (
              <span className="rounded-full bg-[#B01E23] px-1.5 text-[11px] leading-5 text-white">{transferPendingCount}</span>
            )}
          </button>
        </div>

        {/* 3. 탭별 메인 컨텐츠 */}
        {activeTab === 'records' ? (
          hasHealthRecordPermission ? (
            <HealthRecordManagement
              students={students}
              items={items}
              records={records}
              onUpdate={() => loadData(true)}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">{t('p.teacher.health.12')}</h3>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                {t('p.teacher.health.13')}{' '} <strong>{t('p.teacher.health.15')}</strong>{t('p.teacher.health.14')}
              </p>
            </div>
          )
        ) : activeTab === 'diseases' ? (
          <DiseaseSurveillanceManagement
            students={students}
          />
        ) : (
          <TransferHealthRecordTab tasks={transferTasks} />
        )}
      </div>
    </div>
  );
}
