'use client';

import React, { useState } from 'react';
import { UserProfile, OrgStructure } from '@/lib/types';
import { FixtureHandoverDocument } from '@/lib/types/fixtureHandover';
import {
  approveFixtureDocument,
  markFixtureSuccessorChecked,
  forwardFixtureHandoversToVicePrincipal,
  rejectFixtureDocument,
  recallFixtureDocument,
  openFixturePrintWindow,
  getFixtureStatusLabel,
  getDisplayVicePrincipalName
} from '@/lib/services/fixtureHandoverService';
import { getTeacherStampSignature } from '@/lib/safety/stampHelper';
import { FixtureItemTable } from './FixtureItemTable';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  Printer,
  Edit,
  CheckCircle2,
  ChevronLeft,
  School,
  Building2,
  Calendar,
  User,
  ShieldCheck,
  Loader2,
  Send,
  RotateCcw,
  Clock
} from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface FixtureHandoverViewerProps {
  document: FixtureHandoverDocument;
  currentUserProfile: UserProfile;
  org?: OrgStructure | null;
  isLocked?: boolean;
  isVicePrincipalOrAdmin?: boolean;
  isAcademicHead?: boolean;
  onEdit?: () => void;
  onRecall?: (doc: FixtureHandoverDocument) => void;
  onBack: () => void;
  hideBackButton?: boolean;
  onStatusUpdated?: () => void;
}

export function FixtureHandoverViewer({
  document: docItem,
  currentUserProfile,
  org,
  isLocked = false,
  isVicePrincipalOrAdmin = false,
  isAcademicHead = false,
  onEdit,
  onRecall,
  onBack,
  hideBackButton = false,
  onStatusUpdated
}: FixtureHandoverViewerProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [isProcessing, setIsProcessing] = useState(false);

  const isClass = docItem.type === 'CLASSROOM';
  const currentEmailLower = currentUserProfile.email?.trim().toLowerCase() || '';
  const isAuthor =
    docItem.authorEmail && currentEmailLower === docItem.authorEmail.toLowerCase();
  const isSuccessor =
    docItem.successorEmail && currentEmailLower === docItem.successorEmail.toLowerCase();
  const displayVpName = getDisplayVicePrincipalName(docItem, org);

  // 1. 후임 인수자 비품 수신 확인 핸들러
  const handleSuccessorCheck = async () => {
    if (!window.confirm(`"${isClass ? `${docItem.grade}학년 ${docItem.classNum}반` : docItem.roomName}"의 비품 목록 및 윈도우 비밀번호를 확인하였으며, 수신 확인을 완료하시겠습니까?`)) {
      return;
    }
    setIsProcessing(true);
    try {
      await markFixtureSuccessorChecked(
        docItem.id,
        currentUserProfile.name || '',
        currentUserProfile.email || ''
      );
      toast({
        title: t('c.handover.fixture.FixtureHandoverMainTab.67'),
        description: t('c.handover.fixture.FixtureHandoverViewer.1')
      });
      if (onStatusUpdated) onStatusUpdated();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.fixture.FixtureHandoverMainTab.9'),
        description: err?.message || t('admin.new_applications.acknowledge_error')
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // 2. 교무부장 확인 완료 및 교감 결재 상신 핸들러
  const handleForwardToVp = async () => {
    if (!window.confirm(`"${isClass ? `${docItem.grade}학년 ${docItem.classNum}반` : docItem.roomName}" 비품 인계서의 교무부장 확인을 완료하고 교감 최종 결재로 상신하시겠습니까?`)) {
      return;
    }
    setIsProcessing(true);
    try {
      await forwardFixtureHandoversToVicePrincipal(
        [docItem.id],
        currentUserProfile.name || '교무부장',
        currentUserProfile.email || ''
      );
      toast({
        title: t('c.handover.fixture.FixtureHandoverViewer.2'),
        description: t('c.handover.fixture.FixtureHandoverViewer.3')
      });
      if (onStatusUpdated) onStatusUpdated();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.fixture.FixtureHandoverMainTab.14'),
        description: err?.message || t('admin.new_applications.acknowledge_error')
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // 3. 교감 최종 입회/결재 완료 핸들러
  const handleVpApprove = async () => {
    if (!window.confirm(`"${isClass ? `${docItem.grade}학년 ${docItem.classNum}반` : docItem.roomName}" 비품 인계서의 교감 최종 입회(결재)를 승인하시겠습니까?`)) {
      return;
    }
    setIsProcessing(true);
    try {
      await approveFixtureDocument(
        docItem.id,
        currentUserProfile.name || displayVpName,
        currentUserProfile.email || ''
      );
      toast({
        title: t('c.handover.fixture.FixtureHandoverViewer.4'),
        description: t('c.handover.fixture.FixtureHandoverViewer.5')
      });
      if (onStatusUpdated) onStatusUpdated();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.fixture.FixtureHandoverMainTab.9'),
        description: err?.message || t('admin.new_applications.acknowledge_error')
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // 4. 반려 처리 핸들러
  const handleReject = async () => {
    const reason = window.prompt(t('c.handover.fixture.FixtureHandoverViewer.6'));
    if (reason === null) return;
    if (!reason.trim()) {
      alert(t('c.afterschool.teacher.AdminControlRoom.5'));
      return;
    }
    setIsProcessing(true);
    try {
      await rejectFixtureDocument(docItem.id, reason.trim(), currentUserProfile.name || '');
      toast({
        title: t('c.handover.fixture.FixtureHandoverViewer.7'),
        description: t('c.handover.fixture.FixtureHandoverViewer.8')
      });
      if (onStatusUpdated) onStatusUpdated();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.document_view.17'),
        description: err?.message || t('c.handover.fixture.FixtureHandoverViewer.9')
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // 5. 인계자 문서 회수 핸들러 (제출 후 수정이 필요할 때 DRAFT로 복귀)
  const handleRecall = async () => {
    if (isLocked) {
      alert(t('c.handover.fixture.FixtureHandoverViewer.10'));
      return;
    }
    if (
      !window.confirm(
        t('c.handover.fixture.FixtureHandoverMainTab.2')
      )
    ) {
      return;
    }
    setIsProcessing(true);
    try {
      await recallFixtureDocument(docItem.id);
      toast({
        title: t('c.handover.fixture.FixtureHandoverMainTab.3'),
        description: t('c.handover.fixture.FixtureHandoverMainTab.4')
      });
      if (onRecall) {
        onRecall(docItem);
      } else if (onStatusUpdated) {
        onStatusUpdated();
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.fixture.FixtureHandoverMainTab.5'),
        description: err?.message || t('admin.new_applications.acknowledge_error')
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const getStatusBadge = () => {
    switch (docItem.status) {
      case 'APPROVED':
        return (
          <Badge className="bg-emerald-600 text-white font-bold gap-1 text-xs">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{t('c.handover.fixture.FixtureHandoverList.23')}</span>
          </Badge>
        );
      case 'READY_FOR_VP_APPROVAL':
        return (
          <Badge className="bg-[#CEA320] text-white font-bold gap-1 text-xs">
            <Clock className="w-3.5 h-3.5" />
            <span>{t('c.afterschool.teacher.EvidenceApprovalCard.14')}</span>
          </Badge>
        );
      case 'SUBMITTED_WAITING_ACADEMIC_HEAD':
      case 'SUBMITTED':
        return (
          <Badge className="bg-[#0E6EB8] text-white font-bold gap-1 text-xs">
            <Clock className="w-3.5 h-3.5" />
            <span>{t('c.handover.fixture.FixtureHandoverList.24')}</span>
          </Badge>
        );
      case 'SUBMITTED_WAITING_SUCCESSOR':
        return (
          <Badge className="bg-amber-500 text-white font-bold gap-1 text-xs">
            <Clock className="w-3.5 h-3.5" />
            <span>{t('c.handover.fixture.FixtureHandoverViewer.11')}</span>
          </Badge>
        );
      case 'REJECTED':
        return (
          <Badge className="bg-[#C30D23] text-white font-bold gap-1 text-xs">
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('ui.docstatus.rejected')}</span>
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-slate-600 border-slate-300 font-bold text-xs">
            <span>{t('c.handover.fixture.FixtureHandoverViewer.12')}</span>
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* 상단 툴바 */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2">
          {!hideBackButton && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onBack}
              className="h-8 text-xs font-bold gap-1 text-slate-700 hover:bg-slate-100"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t('c.handover.fixture.FixtureHandoverEditor.23')}</span>
            </Button>
          )}
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span>{isClass ? t('c.handover.fixture.FixtureHandoverViewer.13', { grade: docItem.grade, classNum: docItem.classNum }) : t('c.handover.fixture.FixtureHandoverMainTab.39', { roomName: docItem.roomName })}</span>
              {getStatusBadge()}
            </h2>
            <p className="text-xs text-slate-500">
              {t('c.handover.fixture.FixtureHandoverViewer.14', { year: docItem.year, targetNextYear: docItem.targetNextYear, handoverDate: docItem.handoverDate })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openFixturePrintWindow(docItem)}
            className="h-8 text-xs font-bold gap-1.5 text-[#0E6EB8] border-[#0E6EB8]/30 bg-blue-50/50 hover:bg-blue-50"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t('c.handover.fixture.FixtureHandoverMainTab.42')}</span>
          </Button>

          {/* 회수하여 수정하기 버튼: 인계자 본인이며 교감 최종 승인 전이고 DRAFT가 아닐 때 (마감 잠금 아닐 때만) */}
          {isAuthor && !isLocked && docItem.status !== 'APPROVED' && docItem.status !== 'DRAFT' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessing}
              onClick={handleRecall}
              className="h-8 text-xs font-bold gap-1.5 text-[#C30D23] border-[#C30D23]/30 bg-rose-50/30 hover:bg-rose-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('c.handover.fixture.FixtureHandoverMainTab.44')}</span>
            </Button>
          )}

          {/* 수정하기 버튼: 인계자 본인은 DRAFT·REJECTED일 때만 (제출 후에는 '회수하여 수정하기' 사용),
              교감·관리자는 타인 인계서의 승인 전 문서만 직권 수정 (마감 잠금 아닐 때만) */}
          {!isLocked &&
            ((isAuthor && (docItem.status === 'DRAFT' || docItem.status === 'REJECTED')) ||
              (!isAuthor && isVicePrincipalOrAdmin && docItem.status !== 'APPROVED')) &&
            onEdit && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onEdit}
                className="h-8 text-xs font-bold gap-1.5 text-slate-700 border-slate-300 hover:bg-slate-50"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>{t('c.pe.TournamentManagement.42')}</span>
              </Button>
            )}

          {/* 1단계 액션: 후임 인수자 비품 수신 확인 (마감 잠금 아닐 때만) */}
          {!isLocked && docItem.status === 'SUBMITTED_WAITING_SUCCESSOR' && (isSuccessor || isVicePrincipalOrAdmin) && (
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={handleSuccessorCheck}
              className="h-8 text-xs font-bold gap-1.5 bg-[#0E6EB8] hover:bg-[#1f5e94] text-white shadow-2xs"
            >
              {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{t('c.handover.fixture.FixtureHandoverMainTab.7')}</span>
            </Button>
          )}

          {/* 2단계 액션: 교무부장 확인 완료 및 교감 상신 (마감 잠금 아닐 때만) */}
          {!isLocked && (docItem.status === 'SUBMITTED_WAITING_ACADEMIC_HEAD' || docItem.status === 'SUBMITTED') && (isAcademicHead || isVicePrincipalOrAdmin) && (
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={handleForwardToVp}
              className="h-8 text-xs font-bold gap-1.5 bg-[#0E6EB8] hover:bg-[#1f5e94] text-white shadow-2xs"
            >
              {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{t('c.handover.fixture.FixtureHandoverViewer.15')}</span>
            </Button>
          )}

          {/* 3단계 액션: 교감 최종 입회/결재 */}
          {(docItem.status === 'READY_FOR_VP_APPROVAL' || docItem.status === 'SUBMITTED') && isVicePrincipalOrAdmin && (
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={handleVpApprove}
              className="h-8 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs"
            >
              {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>{t('c.handover.fixture.FixtureHandoverViewer.16')}</span>
            </Button>
          )}

          {/* 반려 액션 */}
          {docItem.status !== 'APPROVED' && docItem.status !== 'DRAFT' && (isAcademicHead || isVicePrincipalOrAdmin) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessing}
              onClick={handleReject}
              className="h-8 text-xs font-bold gap-1 text-[#C30D23] border-[#C30D23]/30 hover:bg-rose-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('teacher_afterschool.docs_status_rejected')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* 정보 요약 카드 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-slate-200 shadow-2xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-700 rounded-xl">
              {isClass ? <School className="w-5 h-5" /> : <Building2 className="w-5 h-5" />}
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverViewer.17')}</span>
              <p className="text-sm font-bold text-slate-900">
                {isClass ? t('c.handover.fixture.FixtureHandoverViewer.18', { grade: docItem.grade, classNum: docItem.classNum }) : t('c.handover.fixture.FixtureHandoverViewer.19', { roomName: docItem.roomName })}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-2xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl">
              <User className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverViewer.20')}</span>
              <p className="text-sm font-bold text-slate-900">
                {t('c.handover.fixture.FixtureHandoverViewer.21', { authorName: docItem.authorName })}{' '}
                {docItem.noSuccessorRequired ? '인수 불필요' : docItem.successorName || t('c.pe.TournamentManagement.11')}
              </p>
              {docItem.successorAssignedBy === 'self' && docItem.successorName && (
                <p className="text-[11px] text-slate-500">후임자 직접 인수</p>
              )}
              {docItem.successorAssignedBy === 'manager' && docItem.successorAssignedByName && (
                <p className="text-[11px] text-slate-500">{docItem.successorAssignedByName} 지정</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-2xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 bg-amber-50 text-amber-700 rounded-xl">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.fixture.FixtureHandoverViewer.22')}</span>
              <p className="text-sm font-bold text-slate-900">
                {displayVpName} {docItem.approvedAt ? t('c.handover.fixture.FixtureHandoverViewer.23') : t('c.handover.fixture.FixtureHandoverViewer.24')}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 인수자 연결 메모: 차년도 사용 공간 / 인수 불필요(폐실·통합) 처리 내역 */}
      {(docItem.nextYearSpaceNote || docItem.noSuccessorRequired) && (
        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 space-y-1 break-keep">
          {docItem.nextYearSpaceNote && (
            <p>
              <strong className="text-slate-900">차년도 사용 공간:</strong> {docItem.nextYearSpaceNote}
            </p>
          )}
          {docItem.noSuccessorRequired && (
            <>
              <p>
                <strong className="text-slate-900">인수 불필요:</strong> {docItem.noSuccessorReason}
                {docItem.noSuccessorMarkedByName ? ` (${docItem.noSuccessorMarkedByName} 처리)` : ''}
              </p>
              {docItem.noSuccessorDisposition && (
                <p>
                  <strong className="text-slate-900">비품 처리:</strong> {docItem.noSuccessorDisposition}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* 비품 목록 표 */}
      <Card className="border-slate-200 shadow-2xs">
        <CardHeader className="py-3.5 px-5 bg-slate-50/70 border-b border-slate-200">
          <CardTitle className="text-xs font-bold text-slate-800">
            {t('c.handover.fixture.FixtureHandoverViewer.25', { v: docItem.items?.length || 0 })}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5">
          <FixtureItemTable
            items={docItem.items || []}
            onChange={() => {}}
            windowsPassword={docItem.windowsPassword || t('none')}
            onWindowsPasswordChange={() => {}}
            readOnly={true}
          />
        </CardContent>
      </Card>

      {/* 3단계 인계・인수 결재 서명 날인 현황 카드 */}
      <Card className="border-slate-200 shadow-2xs">
        <CardHeader className="py-3.5 px-5 bg-slate-50/70 border-b border-slate-200">
          <CardTitle className="text-xs font-bold text-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>{t('c.handover.fixture.FixtureHandoverViewer.26')}</span>
            </span>
            <span className="text-[11px] font-normal text-slate-500">
              {t('c.handover.fixture.FixtureHandoverViewer.27')}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* 1. 인계자 서명 */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">{t('c.handover.fixture.FixtureHandoverViewer.28')}{docItem.authorRole || t('ui.role.교사')})</span>
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-bold">
                  {t('c.handover.fixture.FixtureHandoverViewer.29')}
                </Badge>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm font-bold text-slate-900">{docItem.authorName}</span>
                <img
                  src={docItem.authorSignature || getTeacherStampSignature(docItem.authorName)}
                  alt={t('c.handover.fixture.FixtureHandoverViewer.30')}
                  className="h-9 max-w-[80px] object-contain border border-slate-200/50 rounded bg-white p-0.5 shadow-2xs"
                />
              </div>
              <p className="text-[10px] text-slate-400">{t('c.handover.fixture.FixtureHandoverViewer.31')}{' '} {docItem.submittedAt ? docItem.submittedAt.split('T')[0] : docItem.handoverDate}</p>
            </div>

            {/* 2. 인수자 서명 */}
            <div className={`border rounded-xl p-4 space-y-2 ${docItem.successorChecked ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200 bg-slate-50/40'}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">{t('c.handover.fixture.FixtureHandoverViewer.32')}{docItem.successorRole || t('ui.role.교사')})</span>
                {docItem.successorChecked ? (
                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-bold">
                    {t('c.handover.fixture.FixtureHandoverViewer.33')}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50 text-[10px] font-bold">
                    {t('c.handover.fixture.FixtureHandoverViewer.34')}
                  </Badge>
                )}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm font-bold text-slate-900">{docItem.successorName || t('c.pe.TournamentManagement.11')}</span>
                {docItem.successorChecked ? (
                  <img
                    src={docItem.successorSignature || getTeacherStampSignature(docItem.successorName || '교사')}
                    alt={t('c.handover.fixture.FixtureHandoverViewer.35')}
                    className="h-9 max-w-[80px] object-contain border border-emerald-200/50 rounded bg-white p-0.5 shadow-2xs"
                  />
                ) : (
                  <span className="text-xs text-slate-400 font-bold px-3 py-1 bg-white rounded border border-dashed border-slate-300">
                    {t('c.handover.fixture.FixtureHandoverViewer.36')}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400">
                {docItem.successorCheckedAt ? t('c.handover.fixture.FixtureHandoverViewer.37', { v: docItem.successorCheckedAt.split('T')[0] }) : t('c.handover.fixture.FixtureHandoverViewer.38')}
              </p>
            </div>

            {/* 3. 입회자 (교감) 서명 */}
            <div className={`border rounded-xl p-4 space-y-2 ${docItem.status === 'APPROVED' ? 'border-blue-200 bg-blue-50/30' : 'border-slate-200 bg-slate-50/40'}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">{t('c.handover.fixture.FixtureHandoverViewer.39')}{docItem.vicePrincipalRole || t('ui.role.교감')})</span>
                {docItem.status === 'APPROVED' ? (
                  <Badge className="bg-blue-100 text-blue-800 border-blue-200 text-[10px] font-bold">
                    {t('c.handover.fixture.FixtureHandoverViewer.40')}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-slate-600 border-slate-300 bg-slate-100 text-[10px] font-bold">
                    {t('c.handover.fixture.FixtureHandoverViewer.41')}
                  </Badge>
                )}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm font-bold text-slate-900">{displayVpName}</span>
                {docItem.status === 'APPROVED' ? (
                  <img
                    src={docItem.vicePrincipalSignature || getTeacherStampSignature(displayVpName)}
                    alt={t('p.teacher.afterschool.evidence_approval.12')}
                    className="h-9 max-w-[80px] object-contain border border-blue-200/50 rounded bg-white p-0.5 shadow-2xs"
                  />
                ) : (
                  <span className="text-xs text-slate-400 font-bold px-3 py-1 bg-white rounded border border-dashed border-slate-300">
                    {t('c.handover.fixture.FixtureHandoverViewer.42')}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400">
                {docItem.approvedAt ? t('c.handover.fixture.FixtureHandoverViewer.43', { v: docItem.approvedAt.split('T')[0] }) : t('c.handover.fixture.FixtureHandoverViewer.44')}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
