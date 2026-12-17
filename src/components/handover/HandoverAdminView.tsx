'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  HandoverDocument,
  TeacherAssignment,
  HandoverStatus
} from '@/lib/types/handover';
import { UserProfile, OrgStructure } from '@/lib/types';
import {
  getHandoversForVicePrincipal,
  getTeacherAssignments,
  routePendingHandoversToSuccessors,
  buildFacultyHandoverStatusList,
  filterValidHandoverFaculty,
  resolveFacultyDepartment,
  resolveTeacherAssignedDutiesList,
  rejectHandoverDocument,
  requestHandoverRevision,
  isHandoverEditableByAuthor,
  isHandoverInAcademicHeadQueue,
  isHandoverInVpQueue,
  getHandoverStatusLabel,
  syncHandoverNoticeEligibility,
  FacultyHandoverStatusRow,
  CURRENT_SCHOOL_YEAR
} from '@/lib/services/handoverService';
import {
  getHandoverExclusions,
  excludeFromHandover,
  includeInHandover,
  type HandoverExclusion,
} from '@/lib/services/handoverExclusionService';
import { HandoverExcludeDialog } from './admin/HandoverExcludeDialog';
import { ExcludedFacultySection } from './admin/ExcludedFacultySection';
import { AcademicHeadStagingCard } from './AcademicHeadStagingCard';
import { HandoverNoticeSendDialog } from './admin/HandoverNoticeSendDialog';
import { NextYearDutyRosterEditor } from './next-year-roster/NextYearDutyRosterEditor';
import {
  HandoverFeedbackDialog,
  HandoverFeedbackMode,
  buildFeedbackTargetFromDoc,
} from './HandoverFeedbackDialog';
import { getUsersDirectory } from '@/lib/services/userService';
import { getOrgStructure } from '@/lib/services/settingsService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import {
  BellRing,
  GitPullRequest,
  Users,
  CheckCircle2,
  Clock,
  Layers,
  Search,
  Loader2,
  Save,
  Send,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  RotateCcw,
  UserCheck,
  UserX,
  FileText
} from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface HandoverAdminViewProps {
  currentUserProfile: UserProfile;
  year?: number;
  org?: Partial<OrgStructure> | null;
  isLocked?: boolean;
  onOpenViewer?: (doc: HandoverDocument) => void;
  /** 상신·반려·수정요청 등으로 문서 상태가 바뀐 뒤 상위 화면(교감 결재 탭 등)을 갱신하기 위한 콜백 */
  onDocumentsChanged?: () => void;
}

export function HandoverAdminView({
  currentUserProfile,
  year = CURRENT_SCHOOL_YEAR,
  org,
  isLocked = false,
  onOpenViewer,
  onDocumentsChanged,
}: HandoverAdminViewProps) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const [documents, setDocuments] = useState<HandoverDocument[]>([]);
  const [facultyStatusList, setFacultyStatusList] = useState<FacultyHandoverStatusRow[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [allFaculty, setAllFaculty] = useState<UserProfile[]>([]);
  const [loadedOrg, setLoadedOrg] = useState<Partial<OrgStructure> | null>(null);
  const [loading, setLoading] = useState(true);

  // 상단 탭: 제출 현황 명렬표 vs 업무 분장/인수자 배정표
  const [adminSubTab, setAdminSubTab] = useState<'status' | 'assignments'>('status');

  // 팝업 발송 모달 상태
  const [isNoticeDialogOpen, setIsNoticeDialogOpen] = useState(false);
  const [isRouting, setIsRouting] = useState(false);

  // 명렬표 필터 및 검색
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUBMITTED' | 'UNSUBMITTED' | 'CHECKED' | 'UNCHECKED' | 'REJECTED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // 반려 / 수정 요청 모달 상태
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [targetRejectRow, setTargetRejectRow] = useState<FacultyHandoverStatusRow | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  const [stagingFeedbackOpen, setStagingFeedbackOpen] = useState(false);
  const [stagingFeedbackMode, setStagingFeedbackMode] = useState<HandoverFeedbackMode>('revision');
  const [stagingFeedbackDoc, setStagingFeedbackDoc] = useState<HandoverDocument | null>(null);
  const [isSendingStagingFeedback, setIsSendingStagingFeedback] = useState(false);

  // 작성 대상 제외 (원어민·베트남어 강사 등)
  const [exclusions, setExclusions] = useState<HandoverExclusion[]>([]);
  const [excludeTarget, setExcludeTarget] = useState<FacultyHandoverStatusRow | null>(null);

  const handleExclude = async (reason: string) => {
    if (!excludeTarget) return;
    try {
      await excludeFromHandover(
        year,
        { email: excludeTarget.email, name: excludeTarget.name },
        reason,
        { email: currentUserProfile.email || '', name: currentUserProfile.name || '' }
      );
      toast({ title: '작성 대상에서 제외', description: `${excludeTarget.name} 선생님을 업무 인수인계서 작성 대상에서 뺐습니다.` });
      await loadData();
    } catch (e: any) {
      toast({ variant: 'destructive', title: '제외하지 못했습니다', description: e?.message || String(e) });
      throw e;
    }
  };

  const handleInclude = async (email: string) => {
    try {
      await includeInHandover(year, email);
      toast({ title: '다시 포함', description: '업무 인수인계서 작성 대상에 다시 포함했습니다.' });
      await loadData();
    } catch (e: any) {
      toast({ variant: 'destructive', title: '포함하지 못했습니다', description: e?.message || String(e) });
    }
  };

  // 중복 네트워크 요청 차단 및 로딩 최적화
  // 문서 상태 변경 후: 이 화면 + 상위 페이지(교감 결재 대기 목록·건수) 함께 갱신
  const reloadAndNotify = async () => {
    await loadData();
    onDocumentsChanged?.();
  };

  const loadData = async () => {
    setLoading(true);
    try {
      // 1회 단일 Promise.all 호출: 중복 호출 완전 배제
      const [docs, assignList, users, fetchedOrg, exclusionList] = await Promise.all([
        getHandoversForVicePrincipal(year),
        getTeacherAssignments(year),
        getUsersDirectory(),
        org ? Promise.resolve(org) : getOrgStructure(),
        getHandoverExclusions(year),
      ]);
      setExclusions(exclusionList);

      const effectiveOrg = (org || fetchedOrg) as Partial<OrgStructure>;
      setLoadedOrg(effectiveOrg);
      setDocuments(docs);

      // 교원 정밀 필터링: 학생, 학부모, 교장, 교감 완전 배제 및 소속 부서가 있는 교사/강사만 선별
      const facultyOnly = filterValidHandoverFaculty(users || [], effectiveOrg);
      setAllFaculty(facultyOnly);

      // 0ms 인메모리 매핑으로 상태 명렬표 즉시 구성
      // 배정 업무가 없는 교원·강사는 업무 인수인계서 작성 대상이 아니므로 제출 현황에서 제외
      // 교무부장이 제외한 교원(원어민·베트남어 강사 등)도 제외
      const excludedSet = new Set(exclusionList.map(e => e.email.trim().toLowerCase()));
      const statusRows = buildFacultyHandoverStatusList(facultyOnly, docs, effectiveOrg, excludedSet).filter(
        r => r.dutyHandoverRequired
      );
      setFacultyStatusList(statusRows);

      // 켜져 있는 작성 요청 공지의 대상 명단을 현재 기준으로 조용히 맞춘다 (메신저 팝업 발송 없음)
      if (!isLocked) {
        syncHandoverNoticeEligibility(year).catch(e => console.warn('[handover] 작성 요청 대상 명단 갱신 실패:', e));
      }

      // 교원 목록 기반으로 assignment 동기화 (기존 데이터 유지 + 신규 교원 추가)
      const existingMap = new Map((assignList || []).map((a: TeacherAssignment) => [a.teacherEmail.toLowerCase(), a]));
      const mergedList: TeacherAssignment[] = facultyOnly.map((f: UserProfile) => {
        const cleanEmail = f.email.trim().toLowerCase();
        const existing = existingMap.get(cleanEmail);
        const resolvedDept = f.dept || resolveFacultyDepartment(f, effectiveOrg) || '';
        const defaultList = resolveTeacherAssignedDutiesList(cleanEmail, effectiveOrg, resolvedDept);
        const defaultDuty = defaultList[0] || '일반 교무 업무';
        const defaultSubDuties = defaultList.slice(1);
        if (existing) {
          return {
            ...existing,
            department: existing.department || resolvedDept,
            primaryDuty:
              existing.primaryDuty && existing.primaryDuty !== '일반 교무 업무'
                ? existing.primaryDuty
                : defaultDuty,
            subDuties:
              existing.subDuties && existing.subDuties.length > 0
                ? existing.subDuties
                : defaultSubDuties,
          };
        }
        return {
          id: `${year}_${cleanEmail}`,
          year,
          teacherEmail: cleanEmail,
          teacherName: f.name || cleanEmail,
          department: resolvedDept,
          primaryDuty: defaultDuty,
          subDuties: defaultSubDuties,
        };
      });

      setAssignments(mergedList);
    } catch (err) {
      console.error('[HandoverAdminView] loadData error:', err);
      toast({ variant: 'destructive', description: t('c.handover.HandoverAdminView.2') });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [year, org]);

  // 대기 인계서 자동 라우팅 실행
  const handleAutoRoute = async () => {
    setIsRouting(true);
    try {
      const result = await routePendingHandoversToSuccessors(year);
      toast({
        title: t('c.handover.HandoverAdminView.3'),
        description:
          result.routedCount > 0
            ? t('c.handover.HandoverAdminView.4', { routedCount: result.routedCount })
            : t('c.handover.HandoverAdminView.5'),
      });
      await reloadAndNotify();
    } catch (err) {
      console.error('route error:', err);
      toast({ variant: 'destructive', description: t('c.handover.HandoverAdminView.6') });
    } finally {
      setIsRouting(false);
    }
  };


  // 반려 모달 열기
  const openRejectModal = (row: FacultyHandoverStatusRow) => {
    setTargetRejectRow(row);
    setRejectionReasonInput('');
    setRejectModalOpen(true);
  };

  // 반려 처리 실행
  const handleConfirmReject = async () => {
    if (!targetRejectRow?.documentId) {
      toast({ variant: 'destructive', description: t('c.handover.HandoverAdminView.7') });
      return;
    }

    setIsRejecting(true);
    try {
      const reason = rejectionReasonInput.trim() || '인수인계서 내용 보완이 필요하여 반려되었습니다. 수정 후 다시 제출해 주세요.';
      await rejectHandoverDocument(targetRejectRow.documentId, reason, currentUserProfile.name);

      toast({
        title: t('c.handover.HandoverAdminView.9'),
        description: t('c.handover.HandoverAdminView.10', { name: targetRejectRow.name }),
      });
      setRejectModalOpen(false);
      await reloadAndNotify();
    } catch (err) {
      console.error('reject error:', err);
      toast({ variant: 'destructive', description: t('c.handover.HandoverAdminView.11') });
    } finally {
      setIsRejecting(false);
    }
  };

  // KPI 통계 계산
  const statusStats = useMemo(() => {
    const total = facultyStatusList.length;
    const submitted = facultyStatusList.filter(f => f.status === 'SUBMITTED').length;
    const unsubmitted = facultyStatusList.filter(f => f.status === 'UNSUBMITTED').length;
    const rejected = facultyStatusList.filter(f => f.status === 'REJECTED').length;
    const rate = total > 0 ? Math.round((submitted / total) * 100) : 0;

    // 제출된 인수인계 문서 중 인수자가 수신 확인 완료한 건수 및 비율 산출
    const submittedDocs = documents.filter(d => !isHandoverEditableByAuthor(d.status));
    const checkedDocs = submittedDocs.filter(d => Boolean(d.successorChecked));
    const checkedCount = checkedDocs.length;
    const submittedDocsCount = submittedDocs.length;
    const checkedRate = submittedDocsCount > 0 ? Math.round((checkedCount / submittedDocsCount) * 100) : 0;

    return { total, submitted, unsubmitted, rejected, rate, checkedCount, checkedRate, submittedDocsCount };
  }, [facultyStatusList, documents]);

  const academicHeadQueueDocs = useMemo(() => {
    // 이전에 제출되어 소속 부서가 비어 있는 문서는 명렬표(조직도 기준) 부서로 표시 보강
    const deptByEmail = new Map(
      facultyStatusList.map(f => [(f.email || '').trim().toLowerCase(), f.dept] as const)
    );
    return documents
      .filter(d => isHandoverInAcademicHeadQueue(d.status))
      .map(d =>
        d.authorDepartment
          ? d
          : { ...d, authorDepartment: deptByEmail.get((d.authorEmail || '').trim().toLowerCase()) || '' }
      );
  }, [documents, facultyStatusList]);

  const forwardedToVpCount = useMemo(
    () => documents.filter(d => isHandoverInVpQueue(d.status)).length,
    [documents]
  );

  const handleConfirmStagingFeedback = async (reason: string) => {
    if (!stagingFeedbackDoc) return;
    setIsSendingStagingFeedback(true);
    try {
      if (stagingFeedbackMode === 'revision') {
        await requestHandoverRevision(
          stagingFeedbackDoc.id,
          reason,
          currentUserProfile.name || '교무부장',
          '교무부장'
        );
        toast({
          title: t('c.handover.HandoverAdminView.12'),
          description: t('c.handover.HandoverAdminView.13', { authorName: stagingFeedbackDoc.authorName }),
        });
      } else {
        await rejectHandoverDocument(
          stagingFeedbackDoc.id,
          reason,
          currentUserProfile.name || '교무부장'
        );
        toast({
          title: t('c.handover.HandoverAdminView.9'),
          description: t('c.handover.HandoverAdminView.14', { authorName: stagingFeedbackDoc.authorName }),
        });
      }
      setStagingFeedbackOpen(false);
      await reloadAndNotify();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        description: err?.message || t('c.handover.HandoverAdminView.15'),
      });
    } finally {
      setIsSendingStagingFeedback(false);
    }
  };

  // 명렬표 필터링
  const filteredStatusList = useMemo(() => {
    return facultyStatusList.filter(row => {
      if (statusFilter === 'SUBMITTED' && row.status !== 'SUBMITTED') return false;
      if (statusFilter === 'UNSUBMITTED' && row.status !== 'UNSUBMITTED') return false;
      if (statusFilter === 'REJECTED' && row.status !== 'REJECTED') return false;
      if (statusFilter === 'CHECKED' && (!row.successorChecked || row.status !== 'SUBMITTED')) return false;
      if (statusFilter === 'UNCHECKED' && (row.successorChecked || row.status !== 'SUBMITTED')) return false;

      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.dept.toLowerCase().includes(q) ||
        row.primaryDuty.toLowerCase().includes(q) ||
        (row.targetSuccessorName && row.targetSuccessorName.toLowerCase().includes(q))
      );
    });
  }, [facultyStatusList, statusFilter, searchQuery]);


  return (
    <div className="space-y-6">
      {/* 초경량 네이티브 datalist: 수만 개의 Option DOM 생성을 방지하여 브라우저 프리징 100% 방어 */}
      <datalist id="faculty-successor-datalist">
        {allFaculty.map(f => (
          <option key={f.email} value={`${f.name} (${f.email})`} />
        ))}
      </datalist>

      {/* 상단 KPI 현황 카드 (학교 공식 색상: KIS Blue #0E6EB8, Red #C30D23, Gold #CEA320) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
        <Card className="p-3 bg-white border border-slate-200 rounded-xl shadow-2xs text-center">
          <span className="text-[10px] font-bold text-slate-500">{t('c.handover.HandoverAdminView.16')}</span>
          <div className="text-xl font-black text-slate-900 mt-0.5">{t('c.handover.HandoverAdminView.17', { total: statusStats.total })}</div>
        </Card>

        <Card className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl shadow-2xs text-center">
          <span className="text-[10px] font-bold text-emerald-800 flex items-center justify-center gap-1">
            <UserCheck className="w-3 h-3" />
            {t('p.parents.apply.51')}
          </span>
          <div className="text-xl font-black text-emerald-700 mt-0.5">
            {t('c.handover.HandoverAdminView.18', { submitted: statusStats.submitted })}{' '} <span className="text-xs font-semibold">({statusStats.rate}%)</span>
          </div>
        </Card>

        <Card className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl shadow-2xs text-center">
          <span className="text-[10px] font-bold text-amber-800 flex items-center justify-center gap-1">
            <UserX className="w-3 h-3" />
            {t('c.handover.HandoverAdminView.19')}
          </span>
          <div className="text-xl font-black text-amber-700 mt-0.5">{t('c.handover.HandoverAdminView.20', { unsubmitted: statusStats.unsubmitted })}</div>
        </Card>

        {/* 4번째 카드: 반려 건수 -> 인수자 수신 확인 건수 (제출 N건 중 N건 확인 / N%) */}
        <Card className="p-3 bg-blue-50/70 border border-[#0E6EB8]/30 rounded-xl shadow-2xs text-center">
          <span className="text-[10px] font-bold text-[#0E6EB8] flex items-center justify-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            {t('c.handover.HandoverAdminView.21')}
          </span>
          <div className="text-xl font-black text-[#0E6EB8] mt-0.5">
            {t('c.handover.HandoverAdminView.22', { checkedCount: statusStats.checkedCount })}{' '} <span className="text-xs font-semibold">({statusStats.checkedRate}%)</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {t('c.handover.HandoverAdminView.23', { submittedDocsCount: statusStats.submittedDocsCount })}
          </div>
        </Card>

        <Card className="p-3 bg-slate-50/80 border border-slate-200 rounded-xl shadow-2xs text-center col-span-2 sm:col-span-1">
          <span className="text-[10px] font-bold text-slate-600">{t('c.handover.HandoverAdminView.24')}</span>
          <div className="text-sm font-black text-[#0E6EB8] mt-1">
            {t('c.handover.HandoverAdminView.25', { length: academicHeadQueueDocs.length, forwardedToVpCount })}{' '} {documents.filter(d => d.status === 'VICE_PRINCIPAL_APPROVED' || d.status === 'ARCHIVED').length}
          </div>
        </Card>
      </div>

      {/* 핵심 액션 바 (학교 공식 Blue 테마) */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 sm:gap-3 p-3 sm:p-4 bg-[#0E6EB8]/5 border border-[#0E6EB8]/20 rounded-2xl shadow-2xs">
        <div className="space-y-0.5 min-w-0 flex-1">
          <h3 className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0E6EB8] shrink-0" />
            <span>{t('c.handover.HandoverAdminView.26')}</span>
          </h3>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            {t('c.handover.HandoverAdminView.27')}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap w-full sm:w-auto justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
            title={t('p.recalled.12')}
            aria-label={t('p.recalled.12')}
            className="h-8 w-8 p-0 shrink-0 border-[#0E6EB8]/30 text-[#0E6EB8] bg-white hover:bg-blue-50 flex items-center justify-center"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setIsNoticeDialogOpen(true)}
            title={t('c.handover.HandoverAdminView.28')}
            className="h-8 px-2.5 sm:px-3 text-[11px] sm:text-xs font-bold bg-[#0E6EB8] hover:bg-[#1f5e94] text-white gap-1 sm:gap-1.5 shadow-xs whitespace-nowrap shrink-0 flex items-center"
          >
            <BellRing className="w-3.5 h-3.5 shrink-0" />
            <span>{t('c.handover.fixture.FixtureHandoverMainTab.74')}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleAutoRoute}
            disabled={isRouting}
            title={t('c.handover.HandoverAdminView.29')}
            className="h-8 px-2.5 sm:px-3 text-[11px] sm:text-xs font-bold bg-[#1f5e94] hover:bg-[#184974] text-white gap-1 sm:gap-1.5 shadow-xs whitespace-nowrap shrink-0 flex items-center"
          >
            {isRouting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <GitPullRequest className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{t('c.handover.HandoverAdminView.30')}</span>
          </Button>
        </div>
      </div>

      {/* 서브 탭 전환: 1. 제출 여부 명렬표 vs 2. 업무 분장 및 차년도 인수자 매핑 (학교 공식 Blue 테마) */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setAdminSubTab('status')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
            adminSubTab === 'status'
              ? 'bg-[#0E6EB8] text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>{t('c.handover.HandoverAdminView.31', { length: facultyStatusList.length })}</span>
        </button>

        <button
          type="button"
          onClick={() => setAdminSubTab('assignments')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
            adminSubTab === 'assignments'
              ? 'bg-[#0E6EB8] text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{t('c.handover.HandoverAdminView.32', { v: year + 1 })}</span>
        </button>
      </div>

      {/* 1. 교무부장 확인 대기 (일괄 상신) + 전체 교원 인계서 제출 여부 명렬표 */}
      {adminSubTab === 'status' && (
        <div className="space-y-4">
          <AcademicHeadStagingCard
            queueDocs={academicHeadQueueDocs}
            forwardedToVpCount={forwardedToVpCount}
            currentUserProfile={currentUserProfile}
            onOpenViewer={onOpenViewer}
            onOpenRevision={(doc) => {
              setStagingFeedbackDoc(doc);
              setStagingFeedbackMode('revision');
              setStagingFeedbackOpen(true);
            }}
            onOpenReject={(doc) => {
              setStagingFeedbackDoc(doc);
              setStagingFeedbackMode('reject');
              setStagingFeedbackOpen(true);
            }}
            onForwarded={reloadAndNotify}
          />

          <Card className="border border-slate-200 rounded-2xl shadow-2xs overflow-hidden bg-white">
          <CardHeader className="p-4 pb-2 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
            <div className="space-y-0.5">
              <CardTitle className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#0E6EB8]" />
                <span>{t('c.handover.HandoverAdminView.33')}</span>
                <Badge variant="outline" className="text-[10px] ml-1 bg-blue-50 text-[#0E6EB8] border-[#0E6EB8]/30 font-bold">
                  {t('c.document_form.MobileCirculationDialog.2', { length: facultyStatusList.length })}
                </Badge>
              </CardTitle>
              <p className="text-[11px] text-slate-500">
                {t('c.handover.HandoverAdminView.34')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* 상태 필터 탭 */}
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 flex-wrap">
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors ${
                    statusFilter === 'ALL' ? 'bg-white text-[#0E6EB8] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('c.handover.HandoverAdminView.35', { total: statusStats.total })}
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('SUBMITTED')}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors ${
                    statusFilter === 'SUBMITTED' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('c.handover.HandoverAdminView.36', { submitted: statusStats.submitted })}
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('CHECKED')}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors ${
                    statusFilter === 'CHECKED' ? 'bg-white text-[#0E6EB8] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('c.handover.HandoverAdminView.37', { checkedCount: statusStats.checkedCount })}
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('UNCHECKED')}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors ${
                    statusFilter === 'UNCHECKED' ? 'bg-white text-amber-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('c.handover.HandoverAdminView.38', { Math: Math.max(0, statusStats.submitted - statusStats.checkedCount) })}
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('UNSUBMITTED')}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors ${
                    statusFilter === 'UNSUBMITTED' ? 'bg-white text-amber-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('c.handover.HandoverAdminView.39', { unsubmitted: statusStats.unsubmitted })}
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('REJECTED')}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors ${
                    statusFilter === 'REJECTED' ? 'bg-white text-[#C30D23] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('c.handover.HandoverAdminView.40', { rejected: statusStats.rejected })}
                </button>
              </div>

              {/* 검색창 */}
              <div className="relative flex-1 sm:w-44">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <Input
                  placeholder={t('c.handover.HandoverAdminView.41')}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="h-8 text-xs pl-8 bg-white border-slate-300"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="sticky top-0 bg-slate-100 z-10 border-b border-slate-200">
                  <tr className="text-[11px] text-slate-600">
                    <th className="p-2.5 font-bold w-16 text-center">{t('c.handover.HandoverAdminView.42')}</th>
                    <th className="p-2.5 font-bold w-28">{t('c.handover.HandoverAdminView.43')}</th>
                    <th className="p-2.5 font-bold w-24">{t('c.teacher.disease.StaffDiseaseForm.31')}</th>
                    <th className="p-2.5 font-bold w-36">{t('c.handover.HandoverAdminView.44')}</th>
                    <th className="p-2.5 font-bold w-24">{t('c.handover.HandoverAdminView.45')}</th>
                    <th className="p-2.5 font-bold w-32">{t('c.handover.HandoverAdminView.21')}</th>
                    <th className="p-2.5 font-bold w-28 whitespace-nowrap">{t('c.handover.HandoverAdminView.46')}</th>
                    <th className="p-2.5 font-bold w-28 text-center">{t('c.handover.HandoverAdminView.47')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStatusList.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-8 text-xs text-slate-400">
                        {loading ? t('loading.data') : t('c.handover.HandoverAdminView.48')}
                      </td>
                    </tr>
                  ) : (
                    filteredStatusList.map(row => (
                      <tr key={row.email} className="hover:bg-blue-50/30 transition-colors">
                        {/* 제출 상태 배지 */}
                        <td className="p-2.5 text-center">
                          {row.status === 'SUBMITTED' && (
                            <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white font-bold text-[10px] px-2 py-0.5 shadow-2xs">
                              {t('teacher_page.bus_status_completed')}
                            </Badge>
                          )}
                          {row.status === 'SUBMITTED' && (
                            <div className="mt-1 text-[10px] font-bold text-[#0E6EB8] whitespace-nowrap" title={t('c.handover.HandoverAdminView.50')}>
                              {t('c.handover.HandoverAdminView.49', { v: row.submittedDocCount || 1 })}
                            </div>
                          )}
                          {row.status === 'UNSUBMITTED' && (
                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 font-bold text-[10px] px-2 py-0.5">
                              {t('c.teacher.disease.StaffDiseaseHistory.20')}
                            </Badge>
                          )}
                          {row.status === 'REJECTED' && (
                            <Badge
                              variant="outline"
                              className={`font-bold text-[10px] px-2 py-0.5 ${
                                row.rawStatus === 'REVISION_REQUESTED'
                                  ? 'bg-orange-50 text-orange-800 border-orange-300'
                                  : 'bg-[#C30D23]/10 text-[#C30D23] border-[#C30D23]/30'
                              }`}
                            >
                              {row.rawStatus === 'REVISION_REQUESTED' ? t('c.handover.HandoverAdminView.51') : t('ui.docstatus.rejected')}
                            </Badge>
                          )}
                        </td>

                        {/* 성명 */}
                        <td className="p-2.5">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{row.name}</span>
                            <span className="text-[10px] font-normal text-slate-400">({row.role})</span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[140px]">{row.email}</div>
                        </td>

                        {/* 소속 부서 */}
                        <td className="p-2.5 text-slate-700 font-medium">
                          {row.dept || <span className="text-slate-400">{t('c.handover.HandoverAdminView.52')}</span>}
                        </td>

                        {/* 주 업무명 */}
                        <td className="p-2.5 font-bold text-slate-800">
                          {row.documents && row.documents.length > 1 ? (
                            <div className="space-y-1">
                              {row.documents.map((d) => (
                                <div key={d.id} className="flex items-center gap-1.5 flex-wrap">
                                  <span>{d.primaryDuty}</span>
                                  <Badge variant="outline" className="text-[9px] px-1 py-0 bg-slate-50">
                                    {getHandoverStatusLabel(d.status)}
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          ) : (
                            row.primaryDuty
                          )}
                        </td>

                        {/* 제출 일시 */}
                        <td className="p-2.5 text-slate-500 text-[11px]">
                          {row.submittedAt ? row.submittedAt.slice(0, 10) : <span className="text-slate-400">-</span>}
                        </td>

                        {/* 인수자 수신 확인 */}
                        <td className="p-2.5">
                          {row.status === 'SUBMITTED' ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-slate-800 text-[11px] truncate max-w-[120px]">
                                {row.targetSuccessorName || t('c.handover.HandoverAdminView.53')}
                              </div>
                              {row.successorChecked ? (
                                <Badge className="bg-[#0E6EB8] hover:bg-[#0E6EB8] text-white font-bold text-[9px] px-1.5 py-0 shadow-2xs">
                                  {t('c.pe.team_balancer.ScoutingReportDialog.10')}{' '} {row.successorCheckedAt ? `(${row.successorCheckedAt.slice(5, 10)})` : ''}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="bg-slate-50 text-slate-500 border-slate-300 font-medium text-[9px] px-1.5 py-0">
                                  {t('c.handover.HandoverAdminView.54')}
                                </Badge>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[10px]">-</span>
                          )}
                        </td>

                        {/* 반려 사유 / 비고 */}
                        <td className="p-2.5 whitespace-nowrap">
                          {row.status === 'REJECTED' ? (
                            <div
                              className={`text-[11px] font-medium truncate max-w-[140px] ${
                                row.rawStatus === 'REVISION_REQUESTED' ? 'text-orange-700' : 'text-[#C30D23]'
                              }`}
                              title={row.revisionRequestReason || row.rejectionReason || (row.rawStatus === 'REVISION_REQUESTED' ? t('c.handover.AcademicHeadStagingCard.28') : t('teacher_afterschool.docs_status_rejected'))}
                            >
                              {row.revisionRequestReason || row.rejectionReason || (row.rawStatus === 'REVISION_REQUESTED' ? t('c.handover.AcademicHeadStagingCard.28') : t('teacher_afterschool.docs_status_rejected'))}
                            </div>
                          ) : row.status === 'SUBMITTED' ? (
                            <span className="text-[11px] font-semibold text-[#0E6EB8]">
                              {row.documents && row.documents.length > 1
                                ? t('c.handover.HandoverAdminView.55', { v: row.submittedDocCount || 1, length: row.documents.length })
                                : row.rawStatus === 'SUBMITTED_WAITING_ACADEMIC_HEAD' || row.rawStatus === 'SUBMITTED_WAITING_SUCCESSOR'
                                ? t('c.handover.HandoverAdminView.56')
                                : row.rawStatus === 'READY_FOR_VP_APPROVAL' || row.rawStatus === 'SUCCESSOR_APPROVED'
                                ? t('c.afterschool.teacher.EvidenceApprovalCard.14')
                                : row.rawStatus === 'VICE_PRINCIPAL_APPROVED' || row.rawStatus === 'ARCHIVED'
                                ? t('ui.docstatus.approved')
                                : t('p.parents.apply.51')}
                            </span>
                          ) : (
                            <span className="text-[11px] text-amber-600 font-medium">{t('c.handover.HandoverAdminView.57')}</span>
                          )}
                        </td>

                        {/* 관리 액션 */}
                        <td className="p-2.5 text-center">
                          {row.documents && row.documents.length > 1 ? (
                            <div className="flex flex-col items-center gap-1">
                              {row.documents.map((d) => (
                                <div key={d.id} className="flex items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => onOpenViewer?.(d)}
                                    className="h-6 text-[10px] font-bold text-[#0E6EB8] hover:bg-blue-50 px-1.5"
                                    title={t('c.handover.HandoverAdminView.58', { primaryDuty: d.primaryDuty })}
                                  >
                                    <ExternalLink className="w-3 h-3 mr-0.5" /> {d.primaryDuty.slice(0, 6)}
                                  </Button>
                                  {!isHandoverEditableByAuthor(d.status) && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => openRejectModal({ ...row, documentId: d.id, document: d, primaryDuty: d.primaryDuty })}
                                      className="h-6 text-[10px] font-bold text-[#C30D23] border-[#C30D23]/30 hover:bg-rose-50 px-1.5"
                                    >
                                      <RotateCcw className="w-2.5 h-2.5" />
                                    </Button>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="flex items-center justify-center gap-1">
                              {/* 열람 버튼 */}
                              {row.document && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => onOpenViewer?.(row.document!)}
                                  className="h-6 text-[10px] font-bold text-[#0E6EB8] hover:bg-blue-50 px-2"
                                >
                                  <ExternalLink className="w-3 h-3 mr-0.5" /> {' '}{t('c.teacher.homeroom.GradeMaterialsTab.35')}
                                </Button>
                              )}

                              {/* 반려 버튼 (제출 완료된 건에 대해 반려 가능) */}
                              {row.status === 'SUBMITTED' && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openRejectModal(row)}
                                  className="h-6 text-[10px] font-bold text-[#C30D23] border-[#C30D23]/30 hover:bg-rose-50 px-2"
                                  title={t('c.handover.HandoverAdminView.59')}
                                >
                                  <RotateCcw className="w-3 h-3 mr-0.5" /> {' '}{t('teacher_afterschool.docs_status_rejected')}
                                </Button>
                              )}

                              {/* 작성 대상 제외 (제출 기록이 없는 교원만: 원어민·베트남어 강사 등) */}
                              {row.status !== 'SUBMITTED' && !isLocked && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setExcludeTarget(row)}
                                  className="h-6 text-[10px] font-bold text-slate-600 border-slate-300 hover:bg-slate-100 px-2 whitespace-nowrap"
                                  title="업무 인수인계서 작성 대상에서 제외"
                                >
                                  <UserX className="w-3 h-3 mr-0.5" /> 제외
                                </Button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <ExcludedFacultySection exclusions={exclusions} isLocked={isLocked} onInclude={handleInclude} />
          </CardContent>
        </Card>
        </div>
      )}

      {/* 2. 차년도 업무분장표: 차년도 업무마다 담당자 1명 + 넘겨받을 올해 업무 → 인계서 인수자 자동 연결 */}
      {adminSubTab === 'assignments' && (
        <NextYearDutyRosterEditor
          year={year}
          org={loadedOrg}
          faculty={allFaculty}
          documents={documents}
          currentUserProfile={currentUserProfile}
          isLocked={isLocked}
          onSaved={reloadAndNotify}
        />
      )}

      <HandoverExcludeDialog
        open={Boolean(excludeTarget)}
        onOpenChange={(v) => !v && setExcludeTarget(null)}
        target={excludeTarget ? { email: excludeTarget.email, name: excludeTarget.name, dept: excludeTarget.dept } : null}
        onConfirm={handleExclude}
      />

      {/* 3. 학년 말 인수인계 알림 팝업 발송 모달 (업무·비품 통합 — 비품 탭 [팝업 발송]과 같은 창) */}
      <HandoverNoticeSendDialog
        open={isNoticeDialogOpen}
        onOpenChange={setIsNoticeDialogOpen}
        year={year}
        isLocked={isLocked}
        currentUserProfile={currentUserProfile}
      />

      {/* 4. 인계서 반려 모달 */}
      <Dialog open={rejectModalOpen} onOpenChange={setRejectModalOpen}>
        <DialogContent className="max-w-md p-5 bg-white border border-[#C30D23]/30 rounded-2xl shadow-xl">
          <DialogHeader className="space-y-1.5 pb-2 border-b">
            <div className="flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#C30D23]" />
              <Badge className="bg-[#C30D23] text-white font-bold text-xs">{t('c.handover.HandoverAdminView.60')}</Badge>
            </div>
            <DialogTitle className="text-sm sm:text-base font-bold text-slate-900">
              {t('c.handover.HandoverAdminView.61', { name: targetRejectRow?.name })}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {t('c.handover.HandoverAdminView.62')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2 text-xs">
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 space-y-1">
              <div><b>{t('c.handover.HandoverAdminView.63')}</b> {targetRejectRow?.primaryDuty}</div>
              <div><b>{t('c.handover.HandoverAdminView.64')}</b> {targetRejectRow?.dept || t('c.document_form.166')} ({targetRejectRow?.email})</div>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverAdminView.65')}</Label>
              <Textarea
                value={rejectionReasonInput}
                onChange={e => setRejectionReasonInput(e.target.value)}
                placeholder={t('c.handover.HandoverAdminView.66')}
                rows={3}
                className="text-xs bg-white border-slate-300 resize-none"
              />
            </div>
          </div>

          <DialogFooter className="pt-2 border-t flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRejectModalOpen(false)}
              className="h-8 text-xs"
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmReject}
              disabled={isRejecting}
              className="h-8 text-xs font-bold bg-[#C30D23] hover:bg-[#96181c] text-white gap-1"
            >
              {isRejecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              <span>{t('c.handover.HandoverAdminView.67')}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 5. 확인 대기 인계서 수정 요청 / 반려 사유 모달 */}
      <HandoverFeedbackDialog
        open={stagingFeedbackOpen}
        onOpenChange={setStagingFeedbackOpen}
        mode={stagingFeedbackMode}
        targetDoc={stagingFeedbackDoc ? buildFeedbackTargetFromDoc(stagingFeedbackDoc) : null}
        isSubmitting={isSendingStagingFeedback}
        onConfirm={handleConfirmStagingFeedback}
      />
    </div>
  );
}
