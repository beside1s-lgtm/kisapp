'use client';

import React, { useState, useEffect } from 'react';
import { UserProfile, OrgStructure } from '@/lib/types';
import { FixtureHandoverDocument } from '@/lib/types/fixtureHandover';
import {
  getFixtureDocuments,
  markFixtureSuccessorChecked,
  forwardFixtureHandoversToVicePrincipal,
  bulkApproveFixtureDocuments,
  recallFixtureDocument,
  openFixturePrintWindow,
  getFixtureStatusLabel,
  getDisplayVicePrincipalName
} from '@/lib/services/fixtureHandoverService';
import { CURRENT_SCHOOL_YEAR } from '@/lib/services/handoverService';
import { checkHandoverAdminPermission } from '@/lib/services/permissionService';
import { FixtureHandoverEditor } from './FixtureHandoverEditor';
import { FixtureHandoverViewer } from './FixtureHandoverViewer';
import { FixtureHandoverList } from './FixtureHandoverList';
import { FixtureSuccessorLinkSection } from './successor/FixtureSuccessorLinkSection';
import { canCancelOwnClaim, cancelFixtureClaim } from '@/lib/services/fixtureSuccessorClaimService';
import { HandoverNoticeSendDialog } from '../admin/HandoverNoticeSendDialog';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import {
  BellRing,
  Package,
  School,
  Building2,
  FileEdit,
  ListFilter,
  ShieldCheck,
  CheckCircle2,
  Clock,
  PlusCircle,
  Loader2,
  Inbox,
  Send,
  Eye,
  RotateCcw,
  User,
  Key,
  Printer,
  ChevronLeft
} from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface FixtureHandoverMainTabProps {
  currentUserProfile: UserProfile;
  org: OrgStructure | null;
  isLocked?: boolean;
}

export function FixtureHandoverMainTab({
  currentUserProfile,
  org,
  isLocked = false
}: FixtureHandoverMainTabProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const userEmailLower = currentUserProfile.email?.trim().toLowerCase() || '';
  const handoverPerm = checkHandoverAdminPermission(currentUserProfile, org);

  const isAcademicHead =
    currentUserProfile.isAdmin ||
    (org?.academicHead && org.academicHead.trim().toLowerCase() === userEmailLower) ||
    handoverPerm.canAccess;

  const isVicePrincipal =
    currentUserProfile.isAdmin ||
    (org?.vicePrincipal && org.vicePrincipal.trim().toLowerCase() === userEmailLower);

  const isVpOrAdmin = isVicePrincipal || isAcademicHead;

  // 상태 관리
  const [activeSubTab, setActiveSubTab] = useState<'write' | 'received' | 'academic' | 'vp' | 'list'>('write');

  // 교감 최종 결재 탭은 조직도에 지정된 교감 본인에게만 노출 (업무 인수인계 탭바와 동일 기준)
  const isVicePrincipalOnly = Boolean(
    org?.vicePrincipal && org.vicePrincipal.trim().toLowerCase() === userEmailLower
  );
  // 교감 전용 모드: 교감은 최종 결재만 수행하므로 다른 탭을 숨긴다.
  const isVpOnlyMode = isVicePrincipalOnly && !isAcademicHead;
  // 비품 인수인계 알림 팝업 발송 (작성 요청 / 인수 확인 요청)
  const [isNoticeDialogOpen, setIsNoticeDialogOpen] = useState(false);
  const effectiveSubTab = isVpOnlyMode
    ? 'vp'
    : activeSubTab === 'vp' && !isVicePrincipalOnly
      ? 'write'
      : activeSubTab;
  const [allDocs, setAllDocs] = useState<FixtureHandoverDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // 작성/수정 모드 여부 (이미 제출된 문서가 있는 경우 기본값 false -> 제출 완료 페이지 표시)
  const [isWritingOrEditing, setIsWritingOrEditing] = useState(false);
  const [selectedSubmittedDocId, setSelectedSubmittedDocId] = useState<string | null>(null);

  // 교무부장 일괄 상신 선택 상태
  const [selectedAcademicIds, setSelectedAcademicIds] = useState<string[]>([]);
  const [isForwardingToVp, setIsForwardingToVp] = useState(false);

  // 교감 일괄 결재 선택 상태
  const [selectedVpIds, setSelectedVpIds] = useState<string[]>([]);
  const [isBulkApproving, setIsBulkApproving] = useState(false);

  // 현재 열람 / 수정 중인 문서
  const [selectedDocForView, setSelectedDocForView] = useState<FixtureHandoverDocument | null>(null);
  const [selectedDocForEdit, setSelectedDocForEdit] = useState<FixtureHandoverDocument | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      console.log('[FixtureMainTab.loadData] fetching fixture docs...');
      const docs = await getFixtureDocuments(CURRENT_SCHOOL_YEAR);
      console.log('[FixtureMainTab.loadData] fetched docs count:', docs.length, docs);
      setAllDocs(docs);

      const myDocs = docs.filter(
        (d) => d.authorEmail?.trim().toLowerCase() === userEmailLower
      );
      const mySubmitted = myDocs.filter((d) => d.status && d.status !== 'DRAFT');
      const myDraft = myDocs.find((d) => !d.status || d.status === 'DRAFT');

      // 제출된 문서가 있으면 기본 선택 설정
      if (mySubmitted.length > 0) {
        if (!selectedSubmittedDocId || !mySubmitted.some((d) => d.id === selectedSubmittedDocId)) {
          setSelectedSubmittedDocId(mySubmitted[0].id);
        }
      } else {
        // 제출된 문서가 없으면 바로 작성 폼 열기
        setIsWritingOrEditing(true);
      }

      // 작성 초안이 있으면 에디터 초기값 바인딩
      if (myDraft && !selectedDocForEdit) {
        setSelectedDocForEdit(myDraft);
      }
    } catch (err) {
      console.error('[FixtureHandoverMainTab] load error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [userEmailLower]);

  // 통계 계산
  const totalCount = allDocs.length;
  const classroomCount = allDocs.filter((d) => d.type === 'CLASSROOM').length;
  const specialCount = allDocs.filter((d) => d.type === 'SPECIAL_ROOM').length;

  // 1단계: 후임 인수자 확인 대기
  const waitingSuccessorCount = allDocs.filter(
    (d) => d.status === 'SUBMITTED_WAITING_SUCCESSOR'
  ).length;

  // 2단계: 교무부장 확인 대기 (인수자 확인 완료 또는 미지정 건)
  const waitingAcademicDocs = allDocs.filter(
    (d) => d.status === 'SUBMITTED_WAITING_ACADEMIC_HEAD' || d.status === 'SUBMITTED'
  );
  const waitingAcademicCount = waitingAcademicDocs.length;

  // 3단계: 교감 결재 대기
  const readyVpDocs = allDocs.filter((d) => d.status === 'READY_FOR_VP_APPROVAL');
  const readyVpCount = readyVpDocs.length;

  // 4단계: 교감 확인 완료
  const approvedCount = allDocs.filter((d) => d.status === 'APPROVED').length;

  // 내게 전달된 수신 비품 인계서
  const myReceivedDocs = allDocs.filter(
    (d) => d.successorEmail?.trim().toLowerCase() === userEmailLower
  );
  const myPendingReceivedCount = myReceivedDocs.filter(
    (d) => d.status === 'SUBMITTED_WAITING_SUCCESSOR' || !d.successorChecked
  ).length;

  // 내 작성 문서 목록 및 제출 완료 문서 판별
  const myDocs = allDocs.filter(
    (d) => d.authorEmail?.trim().toLowerCase() === userEmailLower
  );
  const mySubmittedDocs = myDocs.filter((d) => d.status && d.status !== 'DRAFT');
  const myDraftDocs = myDocs.filter((d) => !d.status || d.status === 'DRAFT');

  // 현재 활성화된 제출 완료 문서
  const currentSubmittedDoc =
    mySubmittedDocs.find((d) => d.id === selectedSubmittedDocId) ||
    mySubmittedDocs[0] ||
    null;

  // 인계자 문서 회수 액션 (제출 후 수정이 필요할 때)
  const handleRecallDoc = async (docToRecall: FixtureHandoverDocument) => {
    if (isLocked) {
      alert(t('c.handover.fixture.FixtureHandoverMainTab.1'));
      return;
    }
    if (
      !window.confirm(
        t('c.handover.fixture.FixtureHandoverMainTab.2')
      )
    ) {
      return;
    }
    try {
      await recallFixtureDocument(docToRecall.id);
      toast({
        title: t('c.handover.fixture.FixtureHandoverMainTab.3'),
        description: t('c.handover.fixture.FixtureHandoverMainTab.4')
      });
      await loadData();
      const updated = await getFixtureDocuments(CURRENT_SCHOOL_YEAR);
      const found = updated.find((d) => d.id === docToRecall.id);
      setSelectedDocForEdit(found || { ...docToRecall, status: 'DRAFT' });
      setIsWritingOrEditing(true);
      setActiveSubTab('write');
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.fixture.FixtureHandoverMainTab.5'),
        description: err?.message || t('admin.new_applications.acknowledge_error')
      });
    }
  };

  // 1. 단일 문서 열람 뷰어
  if (selectedDocForView) {
    return (
      <FixtureHandoverViewer
        document={selectedDocForView}
        currentUserProfile={currentUserProfile}
        org={org}
        isLocked={isLocked}
        isVicePrincipalOrAdmin={isVpOrAdmin}
        isAcademicHead={isAcademicHead}
        onBack={() => setSelectedDocForView(null)}
        onRecall={async (docToRecall) => {
          setSelectedDocForView(null);
          await handleRecallDoc(docToRecall);
        }}
        onEdit={() => {
          setSelectedDocForEdit(selectedDocForView);
          setSelectedDocForView(null);
          setIsWritingOrEditing(true);
          setActiveSubTab('write');
        }}
        onStatusUpdated={async () => {
          await loadData();
          setSelectedDocForView(null);
        }}
      />
    );
  }

  // 후임자 단건 수신 확인 액션
  const handleCheckReceivedDoc = async (docItem: FixtureHandoverDocument) => {
    const isClass = docItem.type === 'CLASSROOM';
    const name = isClass ? `${docItem.grade}학년 ${docItem.classNum}반` : docItem.roomName;
    if (!window.confirm(t('c.handover.fixture.FixtureHandoverMainTab.6', { name }))) {
      return;
    }
    try {
      await markFixtureSuccessorChecked(
        docItem.id,
        currentUserProfile.name || '',
        currentUserProfile.email || ''
      );
      toast({
        title: t('c.handover.fixture.FixtureHandoverMainTab.7'),
        description: t('c.handover.fixture.FixtureHandoverMainTab.8', { name })
      });
      await loadData();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.fixture.FixtureHandoverMainTab.9'),
        description: err?.message || t('admin.new_applications.acknowledge_error')
      });
    }
  };

  // 교무부장 일괄 상신 액션
  const handleBulkForwardToVp = async () => {
    if (selectedAcademicIds.length === 0) return;
    if (!window.confirm(t('c.handover.fixture.FixtureHandoverMainTab.10', { length: selectedAcademicIds.length }))) {
      return;
    }
    setIsForwardingToVp(true);
    try {
      await forwardFixtureHandoversToVicePrincipal(
        selectedAcademicIds,
        currentUserProfile.name || '교무부장',
        currentUserProfile.email || ''
      );
      toast({
        title: t('c.handover.fixture.FixtureHandoverMainTab.12'),
        description: t('c.handover.fixture.FixtureHandoverMainTab.13', { length: selectedAcademicIds.length })
      });
      setSelectedAcademicIds([]);
      await loadData();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.fixture.FixtureHandoverMainTab.14'),
        description: err?.message || t('c.handover.fixture.FixtureHandoverMainTab.15')
      });
    } finally {
      setIsForwardingToVp(false);
    }
  };

  // 교감 일괄 최종 결재 액션
  const handleBulkVpApprove = async () => {
    if (selectedVpIds.length === 0) return;
    if (!window.confirm(t('c.handover.fixture.FixtureHandoverMainTab.16', { length: selectedVpIds.length }))) {
      return;
    }
    setIsBulkApproving(true);
    try {
      await bulkApproveFixtureDocuments(
        selectedVpIds,
        currentUserProfile.name || getDisplayVicePrincipalName(null, org),
        currentUserProfile.email || ''
      );
      toast({
        title: t('c.handover.fixture.FixtureHandoverMainTab.17'),
        description: t('c.handover.fixture.FixtureHandoverList.4', { length: selectedVpIds.length })
      });
      setSelectedVpIds([]);
      await loadData();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.fixture.FixtureHandoverMainTab.18'),
        description: err?.message || t('c.handover.fixture.FixtureHandoverMainTab.19')
      });
    } finally {
      setIsBulkApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 요약 통계 카드 바 (KIS 학교 브랜드 테마) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <Card className="border-slate-200 shadow-2xs">
          <CardContent className="p-3.5 flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-[#0E6EB8] rounded-lg">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverMainTab.20')}</span>
              <p className="text-base font-bold text-slate-900">{t('c.handover.fixture.FixtureHandoverMainTab.21', { totalCount })}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-2xs">
          <CardContent className="p-3.5 flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-[#0E6EB8] rounded-lg">
              <School className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverEditor.46')}</span>
              <p className="text-base font-bold text-[#0E6EB8]">{t('c.handover.fixture.FixtureHandoverMainTab.22', { classroomCount })}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-2xs">
          <CardContent className="p-3.5 flex items-center gap-2.5">
            <div className="p-2 bg-amber-50 text-amber-700 rounded-lg">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverEditor.47')}</span>
              <p className="text-base font-bold text-amber-700">{t('c.handover.fixture.FixtureHandoverMainTab.23', { specialCount })}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-2xs">
          <CardContent className="p-3.5 flex items-center gap-2.5">
            <div className="p-2 bg-amber-50 text-amber-700 rounded-lg">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverMainTab.24')}</span>
              <p className="text-base font-bold text-amber-700">
                {t('c.handover.fixture.FixtureHandoverMainTab.25', { v: waitingSuccessorCount + waitingAcademicCount })}
                <span className="text-[10px] text-slate-400 font-normal ml-1">
                  {t('c.handover.fixture.FixtureHandoverMainTab.26', { waitingSuccessorCount, waitingAcademicCount })}
                </span>
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-2xs col-span-2 sm:col-span-1">
          <CardContent className="p-3.5 flex items-center gap-2.5">
            <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverMainTab.27')}</span>
              <p className="text-base font-bold text-emerald-700">
                {t('c.handover.fixture.FixtureHandoverMainTab.28', { readyVpCount, approvedCount })}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 내부 서브 탭 네비게이션 */}
      <Tabs
        value={effectiveSubTab}
        onValueChange={(val) => setActiveSubTab(val as any)}
        className="w-full"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b pb-2">
          <TabsList className="bg-slate-100 p-1 rounded-xl h-auto flex flex-wrap gap-1">
            {!isVpOnlyMode && (
            <>
            <TabsTrigger
              value="write"
              className="text-xs font-bold px-3 py-1.5 data-[state=active]:bg-white data-[state=active]:text-[#0E6EB8] data-[state=active]:shadow-2xs rounded-lg gap-1.5"
            >
              <FileEdit className="w-3.5 h-3.5" />
              <span>
                {mySubmittedDocs.length > 0 && !isWritingOrEditing
                  ? t('c.handover.fixture.FixtureHandoverMainTab.29')
                  : t('c.handover.fixture.FixtureHandoverMainTab.30')}
              </span>
              {mySubmittedDocs.length > 0 && !isWritingOrEditing && (
                <Badge className="text-[10px] h-4 px-1.5 bg-emerald-600 text-white font-bold ml-1">
                  {t('p.parents.apply.51')}
                </Badge>
              )}
            </TabsTrigger>

            <TabsTrigger
              value="received"
              className="text-xs font-bold px-3 py-1.5 data-[state=active]:bg-white data-[state=active]:text-[#0E6EB8] data-[state=active]:shadow-2xs rounded-lg gap-1.5"
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>{t('c.handover.fixture.FixtureHandoverMainTab.31')}</span>
              {myPendingReceivedCount > 0 ? (
                <Badge className="text-[10px] h-4 px-1.5 bg-[#C30D23] text-white font-bold">
                  {myPendingReceivedCount}
                </Badge>
              ) : myReceivedDocs.length > 0 ? (
                <Badge variant="secondary" className="text-[10px] h-4 px-1 bg-slate-200 text-slate-700 font-bold">
                  {myReceivedDocs.length}
                </Badge>
              ) : null}
            </TabsTrigger>

            {isVpOrAdmin && !isVpOnlyMode && (
              <TabsTrigger
                value="academic"
                className="text-xs font-bold px-3 py-1.5 data-[state=active]:bg-white data-[state=active]:text-[#0E6EB8] data-[state=active]:shadow-2xs rounded-lg gap-1.5"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{t('c.handover.fixture.FixtureHandoverMainTab.32')}</span>
                {waitingAcademicCount > 0 && (
                  <Badge className="text-[10px] h-4 px-1.5 bg-[#0E6EB8] text-white font-bold">
                    {waitingAcademicCount}
                  </Badge>
                )}
              </TabsTrigger>
            )}

            </>
            )}

            {isVicePrincipalOnly && (
              <TabsTrigger
                value="vp"
                className="text-xs font-bold px-3 py-1.5 data-[state=active]:bg-white data-[state=active]:text-emerald-700 data-[state=active]:shadow-2xs rounded-lg gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{t('c.handover.fixture.FixtureHandoverMainTab.33')}</span>
                {readyVpCount > 0 && (
                  <Badge className="text-[10px] h-4 px-1.5 bg-emerald-600 text-white font-bold">
                    {readyVpCount}
                  </Badge>
                )}
              </TabsTrigger>
            )}

          </TabsList>

          <div className="flex items-center gap-2 flex-wrap sm:ml-auto">
          {effectiveSubTab === 'write' && (
            <div className="flex items-center gap-2">
              {currentSubmittedDoc && !isWritingOrEditing ? (
                !isLocked && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedDocForEdit(null);
                      setIsWritingOrEditing(true);
                    }}
                    className="h-7 text-xs font-bold gap-1 text-[#0E6EB8] border-[#0E6EB8]/30 bg-blue-50/50 hover:bg-blue-50"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>{t('c.handover.fixture.FixtureHandoverMainTab.34')}</span>
                  </Button>
                )
              ) : mySubmittedDocs.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsWritingOrEditing(false)}
                  className="h-7 text-xs font-bold gap-1 text-slate-700 border-slate-300 hover:bg-slate-50"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{t('c.handover.fixture.FixtureHandoverMainTab.35')}</span>
                </Button>
              ) : null}
            </div>
          )}

          {/* 전체 비품 인계서 목록 (탭바와 분리된 우측 전용 진입 버튼) */}
          {!isVpOnlyMode && (
            <TabsList className="bg-transparent p-0 h-auto shrink-0">
              <TabsTrigger
                value="list"
                className="text-xs font-bold px-3 py-1.5 h-9 rounded-lg gap-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 data-[state=active]:bg-slate-700 data-[state=active]:text-white data-[state=active]:border-slate-700 data-[state=active]:shadow-2xs"
              >
                <ListFilter className="w-3.5 h-3.5" />
                <span>{t('c.handover.fixture.FixtureHandoverMainTab.36')}</span>
                {totalCount > 0 && (
                  <Badge variant="secondary" className="text-[10px] h-4 px-1 bg-slate-200 text-slate-700 font-bold">
                    {totalCount}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          )}
          </div>
        </div>

        {/* 1. 내 비품 인계서 (제출 완료 뷰 또는 작성/수정 에디터) */}
        <TabsContent value="write" className="mt-4">
          {currentSubmittedDoc && !isWritingOrEditing ? (
            <div className="space-y-5">
              {/* 복수 제출 건이 있을 때 문서 선택 탭 바 */}
              {mySubmittedDocs.length > 1 && (
                <div className="flex items-center gap-2 p-2 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar">
                  <span className="text-xs font-bold text-slate-600 shrink-0 ml-1">
                    {t('c.handover.fixture.FixtureHandoverMainTab.37', { length: mySubmittedDocs.length })}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {mySubmittedDocs.map((docItem) => {
                      const isSel = docItem.id === currentSubmittedDoc.id;
                      const title =
                        docItem.type === 'CLASSROOM'
                          ? `${docItem.grade}학년 ${docItem.classNum}반`
                          : docItem.roomName || '특별실';
                      return (
                        <button
                          key={docItem.id}
                          type="button"
                          onClick={() => setSelectedSubmittedDocId(docItem.id)}
                          className={`text-xs px-2.5 py-1 rounded-lg font-bold transition-all ${
                            isSel
                              ? 'bg-white text-[#0E6EB8] shadow-2xs border border-[#0E6EB8]/20'
                              : 'text-slate-600 hover:bg-slate-200/60'
                          }`}
                        >
                          {title} ({getFixtureStatusLabel(docItem.status)})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 제출 완료 안내 배너 카드 */}
              <div className="bg-gradient-to-r from-emerald-50/90 via-teal-50/60 to-blue-50/70 border border-emerald-200/90 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-xs shrink-0 mt-0.5">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-slate-900">
                          {currentSubmittedDoc.type === 'CLASSROOM'
                            ? t('c.handover.fixture.FixtureHandoverMainTab.38', { grade: currentSubmittedDoc.grade, classNum: currentSubmittedDoc.classNum })
                            : t('c.handover.fixture.FixtureHandoverMainTab.39', { roomName: currentSubmittedDoc.roomName })}
                        </h3>
                        <Badge className="bg-emerald-600 text-white font-bold text-xs">
                          {t('p.parents.apply.51')}
                        </Badge>
                        <Badge variant="outline" className="text-slate-600 border-slate-300 font-bold text-xs">
                          {t('c.handover.fixture.FixtureHandoverMainTab.40', { v: getFixtureStatusLabel(currentSubmittedDoc.status) })}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        {t('c.handover.fixture.FixtureHandoverMainTab.41')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openFixturePrintWindow(currentSubmittedDoc)}
                      className="h-8 text-xs font-bold gap-1.5 text-[#0E6EB8] border-[#0E6EB8]/30 bg-white/80 hover:bg-white shadow-2xs"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t('c.handover.fixture.FixtureHandoverMainTab.42')}</span>
                    </Button>

                    {isLocked ? (
                      <Badge className="bg-rose-50 text-[#C30D23] border border-rose-200 text-xs px-2.5 py-1">
                        {t('c.handover.fixture.FixtureHandoverMainTab.43')}
                      </Badge>
                    ) : currentSubmittedDoc.status !== 'APPROVED' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleRecallDoc(currentSubmittedDoc)}
                        className="h-8 text-xs font-bold gap-1.5 text-[#C30D23] border-[#C30D23]/30 bg-white/80 hover:bg-rose-50 shadow-2xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t('c.handover.fixture.FixtureHandoverMainTab.44')}</span>
                      </Button>
                    ) : (
                      <Badge className="bg-slate-100 text-slate-600 border border-slate-200 text-xs px-2.5 py-1">
                        {t('c.handover.fixture.FixtureHandoverMainTab.45')}
                      </Badge>
                    )}

                    {!isLocked && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedDocForEdit(null);
                          setIsWritingOrEditing(true);
                        }}
                        className="h-8 text-xs font-bold gap-1 text-slate-700 bg-white/80 hover:bg-white border-slate-200 shadow-2xs"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>{t('c.handover.fixture.FixtureHandoverMainTab.46')}</span>
                      </Button>
                    )}
                  </div>
                </div>

                {/* 4단계 인계-결재 프로세스 상태 바 */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-emerald-100/80">
                  <div className="p-2.5 bg-white/90 rounded-xl border border-emerald-100 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverMainTab.47')}</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <p className="text-xs font-bold text-slate-900 mt-0.5">
                      {currentSubmittedDoc.authorName || t('c.handover.fixture.FixtureHandoverMainTab.49')} {' '}{t('c.handover.fixture.FixtureHandoverMainTab.48')}
                    </p>
                    <span className="text-[10px] text-slate-400">{t('c.handover.fixture.FixtureHandoverMainTab.50')}</span>
                  </div>

                  <div className="p-2.5 bg-white/90 rounded-xl border border-emerald-100 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverMainTab.51')}</span>
                      {currentSubmittedDoc.successorChecked ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-amber-500" />
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-900 mt-0.5">
                      {currentSubmittedDoc.successorName || t('c.handover.fixture.FixtureHandoverMainTab.52')}
                    </p>
                    <span className="text-[10px] text-slate-400">
                      {currentSubmittedDoc.successorChecked
                        ? t('c.handover.fixture.FixtureHandoverMainTab.53')
                        : currentSubmittedDoc.successorName
                        ? t('c.handover.fixture.FixtureHandoverMainTab.54')
                        : t('c.handover.fixture.FixtureHandoverMainTab.55')}
                    </span>
                  </div>

                  <div className="p-2.5 bg-white/90 rounded-xl border border-emerald-100 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverMainTab.56')}</span>
                      {currentSubmittedDoc.academicHeadChecked ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-amber-500" />
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-900 mt-0.5">
                      {currentSubmittedDoc.academicHeadName || t('ui.role.교무부장')}
                    </p>
                    <span className="text-[10px] text-slate-400">
                      {currentSubmittedDoc.academicHeadChecked ? t('c.handover.fixture.FixtureHandoverMainTab.57') : t('c.handover.fixture.FixtureHandoverMainTab.58')}
                    </span>
                  </div>

                  <div className="p-2.5 bg-white/90 rounded-xl border border-emerald-100 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverMainTab.59')}</span>
                      {currentSubmittedDoc.status === 'APPROVED' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-900 mt-0.5">
                      {getDisplayVicePrincipalName(currentSubmittedDoc, org)}
                    </p>
                    <span className="text-[10px] text-slate-400">
                      {currentSubmittedDoc.status === 'APPROVED' ? t('c.handover.fixture.FixtureHandoverMainTab.60') : t('parents.history.badge_pending')}
                    </span>
                  </div>
                </div>
              </div>

              {/* 제출된 인계서 상세 내용 뷰어 */}
              <FixtureHandoverViewer
                document={currentSubmittedDoc}
                currentUserProfile={currentUserProfile}
                org={org}
                isLocked={isLocked}
                isVicePrincipalOrAdmin={isVpOrAdmin}
                isAcademicHead={isAcademicHead}
                hideBackButton={true}
                onBack={() => {}}
                onRecall={() => handleRecallDoc(currentSubmittedDoc)}
                onEdit={() => {
                  setSelectedDocForEdit(currentSubmittedDoc);
                  setIsWritingOrEditing(true);
                }}
                onStatusUpdated={async () => {
                  await loadData();
                }}
              />
            </div>
          ) : (
            <div className="space-y-4">
              {mySubmittedDocs.length > 0 && (
                <div className="flex items-center justify-between p-3 bg-blue-50/70 border border-blue-200/70 rounded-xl">
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#0E6EB8]" />
                    <span className="text-xs font-bold text-[#0E6EB8]">
                      {t('c.handover.fixture.FixtureHandoverMainTab.61', { length: mySubmittedDocs.length })}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsWritingOrEditing(false)}
                    className="h-7 text-xs font-bold gap-1 text-slate-700 bg-white hover:bg-slate-50 border-slate-300"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t('c.handover.fixture.FixtureHandoverMainTab.62')}</span>
                  </Button>
                </div>
              )}
              <FixtureHandoverEditor
                initialDoc={selectedDocForEdit}
                currentUserProfile={currentUserProfile}
                org={org}
                isLocked={isLocked}
                onSaved={async (docId) => {
                  await loadData();
                  const updated = await getFixtureDocuments(CURRENT_SCHOOL_YEAR);
                  const found = updated.find((d) => d.id === docId);
                  if (found && found.status && found.status !== 'DRAFT') {
                    setSelectedSubmittedDocId(found.id);
                    setIsWritingOrEditing(false);
                  } else if (found) {
                    setSelectedDocForEdit(found);
                  }
                }}
              />
            </div>
          )}
        </TabsContent>

        {/* 2. 수신 비품 인계서 목록 탭 */}
        <TabsContent value="received" className="mt-4 space-y-4">
          <Card className="border border-slate-200 rounded-2xl shadow-2xs bg-white">
            <CardHeader className="p-4 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <CardTitle className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Inbox className="w-4 h-4 text-[#0E6EB8]" />
                  <span>{t('c.handover.fixture.FixtureHandoverMainTab.63', { length: myReceivedDocs.length })}</span>
                </CardTitle>
                <p className="text-[11px] text-slate-500">
                  {t('c.handover.fixture.FixtureHandoverMainTab.64')}
                </p>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              {myReceivedDocs.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  {t('c.handover.fixture.FixtureHandoverMainTab.65')}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {myReceivedDocs.map((docItem) => {
                    const isClass = docItem.type === 'CLASSROOM';
                    const name = isClass ? `${docItem.grade}학년 ${docItem.classNum}반` : docItem.roomName;
                    const isChecked = docItem.successorChecked || docItem.status !== 'SUBMITTED_WAITING_SUCCESSOR';

                    return (
                      <Card key={docItem.id} className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/40">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div className="p-2 bg-blue-50 text-[#0E6EB8] rounded-lg">
                              {isClass ? <School className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                            </div>
                            <div>
                              <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                                <span>{name}</span>
                                <Badge variant="outline" className="text-[10px] font-semibold bg-white">
                                  {isClass ? t('c.handover.fixture.FixtureHandoverEditor.46') : t('c.safety.inspection.InspectionGridTable.1')}
                                </Badge>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {t('c.handover.fixture.FixtureHandoverMainTab.66', { authorName: docItem.authorName, handoverDate: docItem.handoverDate })}
                              </div>
                            </div>
                          </div>
                          {isChecked ? (
                            <Badge className="bg-emerald-600 text-white font-bold text-[10px] gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{t('c.handover.fixture.FixtureHandoverMainTab.67')}</span>
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-500 text-white font-bold text-[10px] gap-1 animate-pulse">
                              <Clock className="w-3 h-3" />
                              <span>{t('c.handover.fixture.FixtureHandoverMainTab.68')}</span>
                            </Badge>
                          )}
                        </div>

                        {docItem.nextYearSpaceNote && (
                          <p className="text-[11px] text-slate-600 break-keep">
                            <strong className="text-slate-800">차년도 사용 공간:</strong> {docItem.nextYearSpaceNote}
                          </p>
                        )}

                        <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                            <Key className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{t('c.handover.fixture.FixtureHandoverMainTab.69')}</span>
                            <span className="font-extrabold underline">{docItem.windowsPassword || t('none')}</span>
                          </div>
                          <span className="text-[11px] text-slate-600">
                            {t('c.handover.fixture.FixtureHandoverMainTab.70')}{' '} <strong>{t('c.handover.fixture.FixtureHandoverList.22', { v: docItem.items?.length || 0 })}</strong>
                          </span>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedDocForView(docItem)}
                            className="h-7 text-xs font-bold gap-1 text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{t('c.handover.fixture.FixtureHandoverMainTab.71')}</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openFixturePrintWindow(docItem)}
                            className="h-7 text-xs font-bold gap-1 text-[#0E6EB8] border-[#0E6EB8]/30 hover:bg-blue-50"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>{t('p.parents.volunteer.82')}</span>
                          </Button>
                          {!isLocked && canCancelOwnClaim(docItem, userEmailLower) && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                if (!window.confirm('이 비품 인계서 인수를 취소할까요? 다시 인수자 미정 상태가 됩니다.')) return;
                                try {
                                  await cancelFixtureClaim(docItem.id, {
                                    email: userEmailLower,
                                    name: currentUserProfile.name || userEmailLower,
                                  });
                                  toast({ title: '인수 취소', description: '인수자 미정 목록으로 되돌렸습니다.' });
                                  await loadData();
                                } catch (e: any) {
                                  toast({ variant: 'destructive', title: '인수 취소 실패', description: e?.message || String(e) });
                                }
                              }}
                              className="h-7 text-xs font-bold gap-1 text-slate-700"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>인수 취소</span>
                            </Button>
                          )}
                          {!isChecked && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleCheckReceivedDoc(docItem)}
                              className="h-7 text-xs font-bold gap-1 bg-[#0E6EB8] hover:bg-[#1f5e94] text-white shadow-2xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{t('c.handover.fixture.FixtureHandoverMainTab.67')}</span>
                            </Button>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 인수자 미정 인계서: 후임자가 골라 직접 인수 (교무부장 부재·후임 미정 대비) */}
          <FixtureSuccessorLinkSection
            mode="teacher"
            docs={allDocs}
            currentUserProfile={currentUserProfile}
            isLocked={isLocked}
            onView={(d) => setSelectedDocForView(d)}
            onChanged={loadData}
          />
        </TabsContent>

        {/* 3. 교무부장 총괄 확인 및 교감 상신 탭 */}
        {isVpOrAdmin && (
          <TabsContent value="academic" className="mt-4 space-y-4">
            {/* 인수자 연결 관리: 인수자 지정·변경·해제, 인수 불필요(폐실·통합) 처리 */}
            {isAcademicHead && (
              <FixtureSuccessorLinkSection
                mode="manager"
                docs={allDocs}
                currentUserProfile={currentUserProfile}
                isLocked={isLocked}
                onView={(d) => setSelectedDocForView(d)}
                onChanged={loadData}
              />
            )}
            {isAcademicHead && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 p-3 sm:p-4 bg-[#0E6EB8]/5 border border-[#0E6EB8]/20 rounded-2xl">
                <div className="space-y-0.5 min-w-0 flex-1">
                  <h3 className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-1.5">
                    <BellRing className="w-4 h-4 text-[#0E6EB8] shrink-0" />
                    <span>{t('c.handover.fixture.FixtureHandoverMainTab.72')}</span>
                  </h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {t('c.handover.fixture.FixtureHandoverMainTab.73')}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setIsNoticeDialogOpen(true)}
                  disabled={isLocked}
                  className="h-8 text-xs font-bold gap-1 bg-[#0E6EB8] hover:bg-[#1f5e94] text-white shrink-0 self-end sm:self-auto"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>{t('c.handover.fixture.FixtureHandoverMainTab.74')}</span>
                </Button>
              </div>
            )}
            <Card className="border border-slate-200 rounded-2xl shadow-2xs bg-white">
              <CardHeader className="p-4 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <CardTitle className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#0E6EB8]" />
                    <span>{t('c.handover.AcademicHeadStagingCard.8', { length: waitingAcademicDocs.length })}</span>
                  </CardTitle>
                  <p className="text-[11px] text-slate-500">
                    {t('c.handover.fixture.FixtureHandoverMainTab.75')}
                  </p>
                </div>

                {waitingAcademicDocs.length > 0 && (
                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (selectedAcademicIds.length === waitingAcademicDocs.length) {
                          setSelectedAcademicIds([]);
                        } else {
                          setSelectedAcademicIds(waitingAcademicDocs.map((d) => d.id));
                        }
                      }}
                      className="h-8 text-xs font-bold text-slate-700 border-slate-300"
                    >
                      <span>
                        {selectedAcademicIds.length === waitingAcademicDocs.length ? t('deselect_all') : t('c.handover.AcademicHeadStagingCard.12', { length: waitingAcademicDocs.length })}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isForwardingToVp || selectedAcademicIds.length === 0}
                      onClick={handleBulkForwardToVp}
                      className="h-8 text-xs font-bold gap-1 bg-[#0E6EB8] hover:bg-[#1f5e94] text-white shadow-2xs"
                    >
                      {isForwardingToVp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>{t('c.handover.fixture.FixtureHandoverMainTab.76', { length: selectedAcademicIds.length })}</span>
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="p-4">
                {waitingAcademicDocs.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    {t('c.handover.fixture.FixtureHandoverMainTab.77')}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {waitingAcademicDocs.map((docItem) => {
                      const isClass = docItem.type === 'CLASSROOM';
                      const name = isClass ? `${docItem.grade}학년 ${docItem.classNum}반` : docItem.roomName;
                      const isSelected = selectedAcademicIds.includes(docItem.id);

                      return (
                        <div
                          key={docItem.id}
                          className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                            isSelected ? 'bg-blue-50/40 border-[#0E6EB8]' : 'bg-slate-50/30 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={(checked) => {
                                setSelectedAcademicIds((prev) =>
                                  checked ? [...prev, docItem.id] : prev.filter((id) => id !== docItem.id)
                                );
                              }}
                            />
                            <div>
                              <div className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-2">
                                <span>{name}</span>
                                <Badge variant="outline" className="text-[10px] bg-white text-slate-700">
                                  {isClass ? t('c.handover.fixture.FixtureHandoverEditor.46') : t('c.safety.inspection.InspectionGridTable.1')}
                                </Badge>
                                <Badge className="text-[10px] bg-[#0E6EB8] text-white font-bold">
                                  {getFixtureStatusLabel(docItem.status)}
                                </Badge>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                                <span>{t('c.handover.fixture.FixtureHandoverMainTab.78', { authorName: docItem.authorName })}</span>
                                <span>→</span>
                                <span>{t('c.handover.fixture.FixtureHandoverEditor.76')}{' '} {docItem.successorName || t('c.pe.TournamentManagement.11')}</span>
                                {docItem.successorChecked ? (
                                  <span className="text-emerald-700 font-bold">{t('c.handover.fixture.FixtureHandoverMainTab.79')}</span>
                                ) : docItem.successorEmail ? (
                                  <span className="text-amber-600 font-medium">{t('c.handover.fixture.FixtureHandoverMainTab.80')}</span>
                                ) : (
                                  <span className="text-slate-400">{t('c.handover.fixture.FixtureHandoverMainTab.81')}</span>
                                )}
                                <span>|</span>
                                <span>{t('c.handover.fixture.FixtureHandoverMainTab.82', { v: docItem.items?.length || 0 })}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedDocForView(docItem)}
                              className="h-7 text-xs font-bold gap-1 text-[#0E6EB8] hover:bg-blue-50"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{t('c.teacher.homeroom.GradeMaterialsTab.35')}</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openFixturePrintWindow(docItem)}
                              className="h-7 text-xs font-bold gap-1 text-slate-700 border-slate-300 hover:bg-slate-50"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>{t('teacher_afterschool.print_sheet_short')}</span>
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* 4. 교감 최종 결재 탭 */}
        {isVpOrAdmin && (
          <TabsContent value="vp" className="mt-4 space-y-4">
            <Card className="border border-slate-200 rounded-2xl shadow-2xs bg-white">
              <CardHeader className="p-4 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <CardTitle className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>{t('c.handover.fixture.FixtureHandoverMainTab.83', { length: readyVpDocs.length })}</span>
                  </CardTitle>
                  <p className="text-[11px] text-slate-500">
                    {t('c.handover.fixture.FixtureHandoverMainTab.84')}
                  </p>
                </div>

                {readyVpDocs.length > 0 && (
                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (selectedVpIds.length === readyVpDocs.length) {
                          setSelectedVpIds([]);
                        } else {
                          setSelectedVpIds(readyVpDocs.map((d) => d.id));
                        }
                      }}
                      className="h-8 text-xs font-bold text-slate-700 border-slate-300"
                    >
                      <span>
                        {selectedVpIds.length === readyVpDocs.length ? t('deselect_all') : t('c.handover.AcademicHeadStagingCard.12', { length: readyVpDocs.length })}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBulkApproving || selectedVpIds.length === 0}
                      onClick={handleBulkVpApprove}
                      className="h-8 text-xs font-bold gap-1 bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs"
                    >
                      {isBulkApproving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                      <span>{t('c.handover.fixture.FixtureHandoverMainTab.85', { length: selectedVpIds.length })}</span>
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="p-4">
                {readyVpDocs.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    {t('c.handover.fixture.FixtureHandoverMainTab.86')}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {readyVpDocs.map((docItem) => {
                      const isClass = docItem.type === 'CLASSROOM';
                      const name = isClass ? `${docItem.grade}학년 ${docItem.classNum}반` : docItem.roomName;
                      const isSelected = selectedVpIds.includes(docItem.id);

                      return (
                        <div
                          key={docItem.id}
                          className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                            isSelected ? 'bg-emerald-50/40 border-emerald-600' : 'bg-slate-50/30 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={(checked) => {
                                setSelectedVpIds((prev) =>
                                  checked ? [...prev, docItem.id] : prev.filter((id) => id !== docItem.id)
                                );
                              }}
                            />
                            <div>
                              <div className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-2">
                                <span>{name}</span>
                                <Badge variant="outline" className="text-[10px] bg-white text-slate-700">
                                  {isClass ? t('c.handover.fixture.FixtureHandoverEditor.46') : t('c.safety.inspection.InspectionGridTable.1')}
                                </Badge>
                                <Badge className="text-[10px] bg-[#CEA320] text-white font-bold">
                                  {t('c.afterschool.teacher.EvidenceApprovalCard.14')}
                                </Badge>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                                <span>{t('c.handover.fixture.FixtureHandoverMainTab.78', { authorName: docItem.authorName })}</span>
                                <span>→</span>
                                <span>{t('c.handover.fixture.FixtureHandoverEditor.76')}{' '} {docItem.successorName || t('c.pe.TournamentManagement.11')}</span>
                                <span>|</span>
                                <span>{t('c.handover.fixture.FixtureHandoverMainTab.87')}{' '} {docItem.academicHeadName || t('ui.role.교무부장')}</span>
                                <span>|</span>
                                <span>{t('c.handover.fixture.FixtureHandoverMainTab.82', { v: docItem.items?.length || 0 })}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedDocForView(docItem)}
                              className="h-7 text-xs font-bold gap-1 text-[#0E6EB8] hover:bg-blue-50"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{t('c.teacher.homeroom.GradeMaterialsTab.35')}</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openFixturePrintWindow(docItem)}
                              className="h-7 text-xs font-bold gap-1 text-slate-700 border-slate-300 hover:bg-slate-50"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>{t('teacher_afterschool.print_sheet_short')}</span>
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* 5. 전체 목록 탭 */}
        <TabsContent value="list" className="mt-4">
          <FixtureHandoverList
            documents={allDocs}
            currentUserProfile={currentUserProfile}
            isVicePrincipalOrAdmin={isVpOrAdmin}
            onViewDoc={(doc) => setSelectedDocForView(doc)}
            onEditDoc={(doc) => {
              setSelectedDocForEdit(doc);
              setActiveSubTab('write');
            }}
            onRefresh={loadData}
          />
        </TabsContent>
      </Tabs>
      {isAcademicHead && (
        <HandoverNoticeSendDialog
          open={isNoticeDialogOpen}
          onOpenChange={setIsNoticeDialogOpen}
          year={CURRENT_SCHOOL_YEAR}
          isLocked={isLocked}
          currentUserProfile={currentUserProfile}
        />
      )}
    </div>
  );
}
