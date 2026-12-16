'use client';

import { formatServicePeriod } from '@/lib/handover/returningTeacher';
import React, { useEffect, useState } from 'react';
import { getTeacherStampSignature, isActualSignature } from '@/lib/safety/stampHelper';
import { HandoverDocument, HandoverStatus } from '@/lib/types/handover';
import { describeReceiverCheckDone } from '@/lib/handover/handoverReceivers';
import { UserProfile } from '@/lib/types';
import {
  approveBySuccessor,
  isHandoverAwaitingSuccessorSignature,
  approveByVicePrincipal,
  compareHandoverItemsAsc,
  getHandoverStatusLabel,
  isHandoverInVpQueue,
  rejectHandoverDocument,
  requestHandoverRevision,
} from '@/lib/services/handoverService';
import { getHandoverItemTimingMeta } from '@/lib/handover/systemDutyBlueprints';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { HandoverPrintModal } from './HandoverPrintModal';
import { HandoverDirectEditDialog } from './HandoverDirectEditDialog';
import { HandoverFeedbackDialog, HandoverFeedbackMode, buildFeedbackTargetFromDoc } from './HandoverFeedbackDialog';
import { useToast } from '@/hooks/use-toast';
import {
  FolderOpen,
  Calendar,
  ExternalLink,
  CheckCircle,
  FileCheck2,
  Clock,
  ShieldCheck,
  UserCheck,
  Loader2,
  Pencil,
  MessageSquareWarning,
  RotateCcw
} from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface HandoverViewerProps {
  document: HandoverDocument;
  currentUserProfile: UserProfile;
  mode?: 'view' | 'successor' | 'vice_principal';
  onUpdated?: () => void;
}

export function HandoverViewer({
  document: propDocument,
  currentUserProfile,
  mode = 'view',
  onUpdated,
}: HandoverViewerProps) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const [document, setDocument] = useState<HandoverDocument>(propDocument);
  const [comment, setComment] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDirectEditOpen, setIsDirectEditOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackMode, setFeedbackMode] = useState<HandoverFeedbackMode>('revision');

  useEffect(() => {
    setDocument(propDocument);
  }, [propDocument]);

  // 인수자 확인·서명 처리 (등록 서명이 없으면 성명 직인으로 대체)
  const handleSuccessorApprove = async () => {
    const registered = currentUserProfile.signature || '';
    const signature = isActualSignature(registered)
      ? registered
      : getTeacherStampSignature(currentUserProfile.name || document.targetSuccessorName || '교사');

    const confirmed = window.confirm(t('c.handover.HandoverViewer.1'));
    if (!confirmed) return;

    setIsProcessing(true);
    try {
      await approveBySuccessor(document.id, signature, comment, currentUserProfile);
      toast({
        title: t('c.handover.HandoverViewer.2'),
        description: describeReceiverCheckDone(document),
      });
      onUpdated?.();
    } catch (err: any) {
      console.error('successor approve error:', err);
      toast({
        variant: 'destructive',
        title: t('c.teacher.homeroom.ParentConsultationTab.5'),
        description: err.message || t('c.handover.HandoverViewer.3'),
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // 교감 최종 승인 처리
  const handleVicePrincipalApprove = async () => {
    const signature = currentUserProfile.signature || '';
    const nextTargetYear = (Number(document.year) || new Date().getFullYear()) + 1;
    const confirmed = window.confirm(
      t('c.handover.HandoverViewer.4', { nextTargetYear })
    );
    if (!confirmed) return;

    setIsProcessing(true);
    try {
      const result = await approveByVicePrincipal(document.id, signature, comment, currentUserProfile);
      if (result.driveArchived) {
        toast({
          title: t('c.handover.HandoverViewer.5'),
          description: t('c.handover.HandoverViewer.6', { targetYear: result.targetYear }),
        });
      } else if (result.archiveError) {
        toast({
          variant: 'destructive',
          title: t('c.handover.HandoverViewer.7'),
          description: t('c.handover.HandoverViewer.8', { targetYear: result.targetYear, archiveError: result.archiveError }),
        });
      } else {
        toast({
          title: t('c.handover.HandoverViewer.9'),
          description: t('c.handover.HandoverViewer.10'),
        });
      }
      onUpdated?.();
    } catch (err: any) {
      console.error('vp approve error:', err);
      toast({
        variant: 'destructive',
        title: t('c.teacher.homeroom.ParentConsultationTab.5'),
        description: err.message || t('c.handover.HandoverViewer.11'),
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const getStatusBadge = (status: HandoverStatus) => {
    switch (status) {
      case 'DRAFT':
        return <Badge variant="outline" className="bg-slate-100 text-slate-700">{getHandoverStatusLabel(status)}</Badge>;
      case 'SUBMITTED_WAITING_ACADEMIC_HEAD':
      case 'SUBMITTED_WAITING_SUCCESSOR':
        return <Badge variant="outline" className="bg-sky-50 text-sky-800 border-sky-300 font-bold">{getHandoverStatusLabel(status)}</Badge>;
      case 'ASSIGNED_TO_SUCCESSOR':
        return <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-300">{getHandoverStatusLabel(status)}</Badge>;
      case 'READY_FOR_VP_APPROVAL':
      case 'SUCCESSOR_APPROVED':
        return <Badge variant="outline" className="bg-purple-50 text-purple-800 border-purple-300 font-bold">{getHandoverStatusLabel(status)}</Badge>;
      case 'REVISION_REQUESTED':
        return <Badge variant="outline" className="bg-orange-50 text-orange-800 border-orange-300 font-bold">{getHandoverStatusLabel(status)}</Badge>;
      case 'REJECTED':
        return <Badge variant="destructive" className="font-bold">{getHandoverStatusLabel(status)}</Badge>;
      case 'VICE_PRINCIPAL_APPROVED':
      case 'ARCHIVED':
        return <Badge className="bg-emerald-600 text-white font-bold">{t('c.handover.HandoverViewer.12')}</Badge>;
      default:
        return null;
    }
  };

  const handleConfirmFeedback = async (reason: string) => {
    setIsProcessing(true);
    try {
      if (feedbackMode === 'revision') {
        await requestHandoverRevision(
          document.id,
          reason,
          currentUserProfile.name || '교감',
          mode === 'vice_principal' ? '교감' : '교무부장'
        );
        toast({
          title: t('c.handover.HandoverAdminView.12'),
          description: t('c.handover.HandoverViewer.13', { authorName: document.authorName }),
        });
      } else {
        await rejectHandoverDocument(
          document.id,
          reason,
          currentUserProfile.name || '관리자'
        );
        toast({
          title: t('c.handover.fixture.FixtureHandoverViewer.7'),
          description: t('c.handover.HandoverViewer.14', { authorName: document.authorName }),
        });
      }
      setFeedbackOpen(false);
      onUpdated?.();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: feedbackMode === 'revision' ? t('c.handover.HandoverViewer.15') : t('c.document_view.17'),
        description: err?.message || t('admin.new_applications.acknowledge_error'),
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 헤더 바 */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-black text-slate-900 tracking-tight">
              {t('c.handover.HandoverViewer.16', { year: document.year, primaryDuty: document.primaryDuty })}
            </span>
            {getStatusBadge(document.status)}
          </div>
          {document.subDuties && document.subDuties.length > 0 && (
            <p className="text-xs text-slate-500">
              {t('c.handover.HandoverViewer.17')}{' '} <b className="text-slate-700">{document.subDuties.join(', ')}</b>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>{t('c.handover.HandoverViewer.18')}{' '} <b className="text-slate-800">{document.authorName}</b> ({document.authorEmail})</span>
            <span>{t('c.handover.fixture.FixtureHandoverEditor.76')}{' '} <b className="text-slate-800">{document.targetSuccessorName || t('unassigned')}</b></span>
            {document.submittedAt && (
              <span className="flex items-center gap-1 text-[11px] text-slate-400">
                <Clock className="w-3 h-3" /> {' '}{t('c.handover.HandoverViewer.19', { v: document.submittedAt.slice(0, 10) })}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <HandoverPrintModal document={document} />
        </div>
      </div>

      {/* 결재선 현황 카드 */}
      <Card className="border border-slate-200 rounded-2xl shadow-2xs">
        <CardHeader className="p-4 pb-2 border-b border-slate-100">
          <CardTitle className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
            {t('c.handover.HandoverViewer.20')}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 1. 인계자 */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-center">
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.HandoverViewer.21')}</span>
              <div className="font-bold text-xs text-slate-900">{document.authorName}</div>
              <div className="text-[10px] text-slate-400">{document.authorEmail}</div>
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 text-[10px] border-emerald-200 font-bold">
                {t('c.handover.HandoverViewer.22')}
              </Badge>
            </div>

            {/* 2. 교무부장 */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-center">
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.HandoverViewer.23')}</span>
              <div className="font-bold text-xs text-slate-900">{document.academicHeadName || t('ui.role.교무부장')}</div>
              <div className="text-[10px] text-slate-400">
                {document.academicHeadReviewedAt ? document.academicHeadReviewedAt.slice(0, 10) : '-'}
              </div>
              {document.academicHeadReviewedAt ? (
                <Badge variant="outline" className="bg-sky-50 text-sky-700 text-[10px] border-sky-200 font-bold">
                  {t('c.handover.HandoverViewer.24')}
                </Badge>
              ) : (
                <Badge variant="outline" className="bg-slate-100 text-slate-500 text-[10px]">
                  {t('c.handover.HandoverAdminView.56')}
                </Badge>
              )}
            </div>

            {/* 3. 인수자 */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-center">
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.HandoverViewer.25')}</span>
              <div className="font-bold text-xs text-slate-900">{document.targetSuccessorName || t('unassigned')}</div>
              <div className="text-[10px] text-slate-400">{document.targetSuccessorEmail || '-'}</div>
              {document.successorSignature ? (
                <div className="space-y-1">
                  <Badge variant="outline" className="bg-blue-50 text-blue-700 text-[10px] border-blue-200 font-bold">
                    {t('c.handover.HandoverViewer.26')}
                  </Badge>
                  <img src={document.successorSignature} alt={t('c.handover.fixture.FixtureHandoverViewer.35')} className="h-6 mx-auto object-contain" />
                </div>
              ) : document.successorChecked ? (
                <Badge variant="outline" className="bg-amber-50 text-amber-700 text-[10px] border-amber-200 font-bold">
                  {t('c.handover.HandoverViewer.27')}
                </Badge>
              ) : (
                <Badge variant="outline" className="bg-slate-100 text-slate-500 text-[10px]">
                  {document.targetSuccessorName ? t('c.handover.HandoverViewer.28') : t('c.handover.HandoverViewer.29')}
                </Badge>
              )}
            </div>

            {/* 4. 교감 */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-center">
              <span className="text-[11px] font-bold text-slate-500">{t('c.handover.HandoverViewer.30')}</span>
              <div className="font-bold text-xs text-slate-900">{document.vicePrincipalName || t('ui.role.교감')}</div>
              <div className="text-[10px] text-slate-400">{document.vicePrincipalEmail || '-'}</div>
              {document.vicePrincipalReviewedAt ? (
                <div className="space-y-1">
                  <Badge className="bg-emerald-600 text-white text-[10px] font-bold">
                    {t('c.handover.HandoverViewer.9')}
                  </Badge>
                  {document.vicePrincipalSignature && (
                    <img src={document.vicePrincipalSignature} alt={t('p.teacher.afterschool.evidence_approval.12')} className="h-6 mx-auto object-contain" />
                  )}
                </div>
              ) : (
                <Badge variant="outline" className="bg-slate-100 text-slate-500 text-[10px]">
                  {isHandoverInVpQueue(document.status) ? t('c.afterschool.teacher.EvidenceApprovalCard.14') : t('c.handover.HandoverViewer.31')}
                </Badge>
              )}
            </div>
          </div>

          {document.lastEditedByName && (
            <div className="mt-3 p-2.5 bg-blue-50/70 border border-[#0E6EB8]/30 rounded-xl text-[11px] text-slate-800 flex items-center justify-between gap-2 flex-wrap">
              <span>
                {t('c.handover.HandoverViewer.32')}{' '} <b>{document.lastEditedByRole || t('role.admin')} {document.lastEditedByName}</b>
              </span>
              {document.lastEditedAt && (
                <span className="text-[#0E6EB8] font-medium">{document.lastEditedAt.slice(0, 16).replace('T', ' ')}</span>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 전년도 업무 폴더 및 비상 연락처 */}
      <Card className="border border-slate-200 rounded-2xl shadow-2xs">
        <CardHeader className="p-4 pb-2 border-b border-slate-100">
          <CardTitle className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <FolderOpen className="w-4 h-4 text-[#0E6EB8]" />
            {t('c.handover.HandoverViewer.33')}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 p-3 bg-blue-50/50 border border-[#0E6EB8]/20 rounded-xl">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-slate-900">{t('c.handover.HandoverViewer.34')}</span>
              <p className="text-[11px] text-[#0E6EB8] truncate max-w-md">
                {document.folderUrl || t('c.handover.HandoverViewer.35')}
              </p>
            </div>
            {document.folderUrl && (
              <Button
                type="button"
                size="sm"
                onClick={() => window.open(document.folderUrl, '_blank')}
                className="h-8 text-xs font-bold bg-[#0E6EB8] hover:bg-[#1f5e94] text-white gap-1 shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t('c.handover.HandoverViewer.36')}</span>
              </Button>
            )}
          </div>

          {(document.archivedDriveFileUrl || document.archivedDriveFolderUrl) && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
              <div className="space-y-0.5 min-w-0">
                <span className="text-xs font-bold text-emerald-950">
                  {t('c.handover.HandoverViewer.37', { v: document.archivedTargetYear || (Number(document.year) + 1) })}
                </span>
                <p className="text-[11px] text-emerald-700 truncate max-w-md">
                  {t('c.handover.HandoverViewer.38')}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                {document.archivedDriveFileUrl && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => window.open(document.archivedDriveFileUrl, '_blank')}
                    className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{t('c.handover.HandoverViewer.39')}</span>
                  </Button>
                )}
                {document.archivedDriveFolderUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => window.open(document.archivedDriveFolderUrl, '_blank')}
                    className="h-8 text-xs font-bold border-emerald-300 text-emerald-800 bg-white hover:bg-emerald-50 gap-1 shrink-0"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>{t('c.handover.HandoverViewer.40', { v: document.archivedTargetYear || (Number(document.year) + 1) })}</span>
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="text-xs text-slate-700">
            <span className="font-semibold text-slate-500 mr-2">{t('c.handover.HandoverViewer.41')}</span>
            <span className="font-bold text-slate-800">{document.contactInfo || document.authorEmail}</span>
          </div>

          {document.returningInfo && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <span className="text-xs font-bold text-sky-800">{t('c.handover.HandoverViewer.42')}</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-700">
                <div><span className="font-semibold text-slate-500 mr-2">{t('c.handover.HandoverViewer.43')}</span>{document.returningInfo.koreaOriginalSchool || '-'}</div>
                <div><span className="font-semibold text-slate-500 mr-2">{t('c.handover.HandoverViewer.44')}</span>{formatServicePeriod(document.returningInfo) || '-'}</div>
                <div className="sm:col-span-2"><span className="font-semibold text-slate-500 mr-2">{t('c.handover.HandoverViewer.45')}</span>{document.returningInfo.koreaAddress || '-'}</div>
              </div>
              {(document.returningInfo.serviceYears || []).length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700">
                        <th className="border border-slate-300 px-1 py-1">{t('p.field_trip_registry.4')}</th>
                        <th className="border border-slate-300 px-1 py-1">{t('student.grade')}</th>
                        <th className="border border-slate-300 px-1 py-1">{t('c.handover.HandoverViewer.46')}</th>
                        <th className="border border-slate-300 px-1 py-1">{t('c.handover.HandoverViewer.47')}</th>
                        <th className="border border-slate-300 px-1 py-1">{t('c.handover.HandoverViewer.48')}</th>
                        <th className="border border-slate-300 px-1 py-1">{t('teacher_afterschool.th_remarks')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {document.returningInfo.serviceYears.map(r => (
                        <tr key={r.schoolYear} className="text-center">
                          <td className="border border-slate-300 px-1 py-1 font-bold">{r.schoolYear}</td>
                          <td className="border border-slate-300 px-1 py-1">{r.grade}</td>
                          <td className="border border-slate-300 px-1 py-1">{r.homeroom}</td>
                          <td className="border border-slate-300 px-1 py-1">{r.department}</td>
                          <td className="border border-slate-300 px-1 py-1">{r.duty}</td>
                          <td className="border border-slate-300 px-1 py-1">{r.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {document.generalGuide && (
            <div className="space-y-1 pt-2 border-t border-slate-100">
              <span className="text-xs font-bold text-slate-700">{t('c.handover.HandoverViewer.49')}</span>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                {document.generalGuide}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 시기별 업무 타임라인 */}
      <Card className="border border-slate-200 rounded-2xl shadow-2xs">
        <CardHeader className="p-4 pb-2 border-b border-slate-100 flex flex-row items-center justify-between">
          <CardTitle className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-indigo-600" />
            {t('c.handover.HandoverViewer.50', { length: (document.items || []).length })}
          </CardTitle>
          <span className="text-[11px] text-slate-400">{t('c.handover.HandoverViewer.51')}</span>
        </CardHeader>
        <CardContent className="p-4 space-y-3">
          {(document.items || []).length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">{t('c.handover.HandoverDirectEditDialog.26')}</p>
          ) : (
            <div className="space-y-2.5">
              {[...(document.items || [])].sort(compareHandoverItemsAsc).map(item => {
                const timingMeta = getHandoverItemTimingMeta(item);
                return (
                <div
                  key={item.id}
                  className="p-3 bg-slate-50/70 border border-slate-200 rounded-xl hover:bg-white hover:border-indigo-300 transition-all space-y-1.5"
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="bg-white text-slate-800 text-[10px] font-bold border-slate-300">
                        {item.period}
                      </Badge>
                      <Badge variant="outline" className="bg-indigo-50 text-indigo-700 text-[10px] font-semibold border-indigo-200">
                        {item.category}
                      </Badge>
                      {timingMeta.isSystemAuto && (
                        <Badge variant="outline" className={`text-[10px] font-bold ${timingMeta.timingBadgeClass}`}>
                          {timingMeta.timingBadgeText}
                        </Badge>
                      )}
                      <span className="text-xs font-bold text-slate-900">{item.documentTitle}</span>
                      <span className="text-[11px] text-slate-500 font-medium">
                        {timingMeta.dateOrScheduleText}
                      </span>
                    </div>

                    {item.folderUrl && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => window.open(item.folderUrl, '_blank')}
                        className="h-6 text-[10px] font-bold text-[#0E6EB8] border-[#0E6EB8]/30 bg-white hover:bg-blue-50 px-2 gap-1 shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{t('c.handover.HandoverViewer.52')}</span>
                      </Button>
                    )}
                  </div>

                  {item.summary && (
                    <p className="text-[11px] text-slate-600 pl-1 leading-relaxed">
                      {item.summary}
                    </p>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 인수자 결재 모드 패널 */}
      {mode === 'successor' && isHandoverAwaitingSuccessorSignature(document) && (
        <Card className="border-2 border-blue-300 bg-blue-50/40 rounded-2xl shadow-sm p-4 space-y-3">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-blue-600" />
            <div>
              <h4 className="font-bold text-xs sm:text-sm text-blue-950">{t('c.handover.HandoverViewer.53')}</h4>
              <p className="text-[11px] text-blue-700">{t('c.handover.HandoverViewer.54')}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-slate-700">{t('c.handover.HandoverViewer.55')}</Label>
            <Textarea
              placeholder={t('c.handover.HandoverViewer.56')}
              value={comment}
              onChange={e => setComment(e.target.value)}
              rows={2}
              className="text-xs bg-white border-blue-200"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleSuccessorApprove}
              disabled={isProcessing}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-9 px-4 gap-1.5 shadow-xs"
            >
              {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileCheck2 className="w-3.5 h-3.5" />}
              <span>{t('c.handover.HandoverViewer.57')}</span>
            </Button>
          </div>
        </Card>
      )}

      {/* 교감 최종 승인 / 직접수정 / 수정요청 / 반려 패널 */}
      {mode === 'vice_principal' && isHandoverInVpQueue(document.status) && (
        <Card className="border-2 border-[#0E6EB8]/40 bg-blue-50/30 rounded-2xl shadow-sm p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#0E6EB8]" />
              <div>
                <h4 className="font-bold text-xs sm:text-sm text-slate-900">{t('c.handover.HandoverViewer.58')}</h4>
                <p className="text-[11px] text-slate-600">
                  {t('c.handover.HandoverViewer.59')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsDirectEditOpen(true)}
                disabled={isProcessing}
                className="h-8 text-xs font-bold bg-white text-[#0E6EB8] border-[#0E6EB8]/30 hover:bg-blue-50 gap-1"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{t('c.handover.HandoverViewer.60')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setFeedbackMode('revision');
                  setFeedbackOpen(true);
                }}
                disabled={isProcessing}
                className="h-8 text-xs font-bold bg-white text-orange-700 border-orange-300 hover:bg-orange-50 gap-1"
              >
                <MessageSquareWarning className="w-3.5 h-3.5" />
                <span>{t('c.handover.AcademicHeadStagingCard.28')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setFeedbackMode('reject');
                  setFeedbackOpen(true);
                }}
                disabled={isProcessing}
                className="h-8 text-xs font-bold bg-white text-rose-600 border-rose-300 hover:bg-rose-50 gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('teacher_afterschool.docs_status_rejected')}</span>
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-slate-700">{t('c.handover.HandoverViewer.61')}</Label>
            <Textarea
              placeholder={t('c.handover.HandoverViewer.62')}
              value={comment}
              onChange={e => setComment(e.target.value)}
              rows={2}
              className="text-xs bg-white border-indigo-200"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleVicePrincipalApprove}
              disabled={isProcessing}
              className="bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs h-9 px-4 gap-1.5 shadow-xs"
            >
              {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
              <span>{t('c.handover.HandoverViewer.63')}</span>
            </Button>
          </div>
        </Card>
      )}

      <HandoverDirectEditDialog
        open={isDirectEditOpen}
        onOpenChange={setIsDirectEditOpen}
        document={document}
        currentUserProfile={currentUserProfile}
        reviewerRoleLabel={mode === 'vice_principal' ? '교감' : '관리자'}
        onSaved={(updatedDoc) => {
          setDocument(updatedDoc);
        }}
      />

      <HandoverFeedbackDialog
        open={feedbackOpen}
        onOpenChange={setFeedbackOpen}
        mode={feedbackMode}
        targetDoc={buildFeedbackTargetFromDoc(document)}
        isSubmitting={isProcessing}
        onConfirm={handleConfirmFeedback}
      />
    </div>
  );
}
