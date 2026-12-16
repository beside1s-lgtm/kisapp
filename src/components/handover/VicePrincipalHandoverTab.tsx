'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { HandoverDocument } from '@/lib/types/handover';
import { UserProfile } from '@/lib/types';
import {
  batchApproveByVicePrincipal,
  rejectHandoverDocument,
  requestHandoverRevision,
  resolveNextHandoverArchiveYear,
  CURRENT_SCHOOL_YEAR,
} from '@/lib/services/handoverService';
import { HandoverDirectEditDialog } from './HandoverDirectEditDialog';
import {
  HandoverFeedbackDialog,
  HandoverFeedbackMode,
  buildFeedbackTargetFromDoc,
} from './HandoverFeedbackDialog';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import {
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  Eye,
  Loader2,
  MessageSquareWarning,
  Pencil,
  RotateCcw,
  Search,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface VicePrincipalHandoverTabProps {
  vpDocs: HandoverDocument[];
  waitingAcademicHeadCount?: number;
  currentUserProfile: UserProfile;
  onOpenViewer: (doc: HandoverDocument) => void;
  onUpdated: () => Promise<void> | void;
}

export function VicePrincipalHandoverTab({
  vpDocs,
  waitingAcademicHeadCount = 0,
  currentUserProfile,
  onOpenViewer,
  onUpdated,
}: VicePrincipalHandoverTabProps) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [batchComment, setBatchComment] = useState('');
  const [isBatchApproving, setIsBatchApproving] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);

  // 직접 수정 & 수정요청/반려 모달 상태
  const [editingDoc, setEditingDoc] = useState<HandoverDocument | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackMode, setFeedbackMode] = useState<HandoverFeedbackMode>('revision');
  const [feedbackDoc, setFeedbackDoc] = useState<HandoverDocument | null>(null);
  const [isSendingFeedback, setIsSendingFeedback] = useState(false);

  // 대기 목록 변경 시 유효하지 않은 선택 ID 정리
  useEffect(() => {
    const validSet = new Set(vpDocs.map((d) => d.id));
    setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
  }, [vpDocs]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vpDocs;
    return vpDocs.filter(
      (d) =>
        (d.primaryDuty || '').toLowerCase().includes(q) ||
        (d.authorName || '').toLowerCase().includes(q) ||
        (d.authorDepartment || '').toLowerCase().includes(q)
    );
  }, [vpDocs, searchQuery]);

  const allFilteredSelected =
    filteredDocs.length > 0 && filteredDocs.every((d) => selectedIds.includes(d.id));

  const toggleSelectDoc = (docId: string) => {
    setSelectedIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredDocs.map((d) => d.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredDocs.map((d) => d.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const runBatchApprove = async (targetDocIds: string[]) => {
    if (targetDocIds.length === 0) {
      toast({ variant: 'destructive', description: t('c.handover.VicePrincipalHandoverTab.1') });
      return;
    }

    const nextYear = resolveNextHandoverArchiveYear(vpDocs[0]?.year || CURRENT_SCHOOL_YEAR);
    const confirmed = window.confirm(
      t('c.handover.VicePrincipalHandoverTab.2', { length: targetDocIds.length, nextYear })
    );
    if (!confirmed) return;

    setIsBatchApproving(true);
    setBatchProgress({ done: 0, total: targetDocIds.length });

    try {
      const signature = currentUserProfile.signature || '';
      const result = await batchApproveByVicePrincipal(
        targetDocIds,
        signature,
        batchComment.trim() || '일괄 최종 확인 및 결재 완료',
        currentUserProfile,
        (done, total) => setBatchProgress({ done, total })
      );

      if (result.failedIds.length === 0 && result.driveErrors.length === 0) {
        toast({
          title: t('c.handover.VicePrincipalHandoverTab.4'),
          description: t('c.handover.VicePrincipalHandoverTab.5', { approvedCount: result.approvedCount, targetYear: result.targetYear }),
        });
      } else {
        toast({
          variant: result.failedIds.length > 0 ? 'destructive' : 'default',
          title: t('c.handover.VicePrincipalHandoverTab.6'),
          description: `승인 ${result.approvedCount}/${result.totalRequested}건 완료 · Drive 저장 ${result.driveArchivedCount}건 완료${
            result.driveErrors.length > 0 ? t('c.handover.VicePrincipalHandoverTab.7', { length: result.driveErrors.length }) : ''
          }`,
        });
      }
      setBatchComment('');
      setSelectedIds([]);
      await onUpdated();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.VicePrincipalHandoverTab.8'),
        description: err?.message || t('c.handover.VicePrincipalHandoverTab.9'),
      });
    } finally {
      setIsBatchApproving(false);
      setBatchProgress(null);
    }
  };

  const openFeedback = (doc: HandoverDocument, mode: HandoverFeedbackMode) => {
    setFeedbackDoc(doc);
    setFeedbackMode(mode);
    setFeedbackOpen(true);
  };

  const handleConfirmFeedback = async (reason: string) => {
    if (!feedbackDoc) return;
    setIsSendingFeedback(true);
    try {
      if (feedbackMode === 'revision') {
        await requestHandoverRevision(
          feedbackDoc.id,
          reason,
          currentUserProfile.name || '교감',
          '교감'
        );
        toast({
          title: t('c.handover.HandoverAdminView.12'),
          description: t('c.handover.VicePrincipalHandoverTab.10', { authorName: feedbackDoc.authorName, primaryDuty: feedbackDoc.primaryDuty }),
        });
      } else {
        await rejectHandoverDocument(
          feedbackDoc.id,
          reason,
          currentUserProfile.name || '교감'
        );
        toast({
          title: t('c.handover.fixture.FixtureHandoverViewer.7'),
          description: t('c.handover.VicePrincipalHandoverTab.11', { authorName: feedbackDoc.authorName, primaryDuty: feedbackDoc.primaryDuty }),
        });
      }
      setFeedbackOpen(false);
      await onUpdated();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: feedbackMode === 'revision' ? t('c.handover.HandoverViewer.15') : t('c.handover.VicePrincipalHandoverTab.12'),
        description: err?.message || t('admin.new_applications.acknowledge_error'),
      });
    } finally {
      setIsSendingFeedback(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 상단 일괄 결재 컨트롤 바 (학교 공식 Blue 테마) */}
      <Card className="p-4 border border-[#0E6EB8]/20 bg-blue-50/25 rounded-2xl shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0E6EB8]" />
              <h3 className="font-bold text-sm text-slate-900">
                {t('c.handover.VicePrincipalHandoverTab.13', { length: vpDocs.length })}
              </h3>
              {waitingAcademicHeadCount > 0 && (
                <Badge
                  variant="outline"
                  className="bg-amber-50 text-amber-800 border-amber-300 text-[10px] font-bold"
                >
                  {t('c.handover.VicePrincipalHandoverTab.14', { waitingAcademicHeadCount })}
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-600">
              {t('c.handover.VicePrincipalHandoverTab.15')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleSelectAllFiltered}
              disabled={filteredDocs.length === 0 || isBatchApproving}
              className="h-8 text-xs font-bold bg-white border-[#0E6EB8]/30 text-[#0E6EB8] hover:bg-blue-50 gap-1"
            >
              {allFilteredSelected ? (
                <CheckSquare className="w-3.5 h-3.5 text-[#0E6EB8]" />
              ) : (
                <Square className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>{allFilteredSelected ? t('deselect') : t('c.handover.AcademicHeadStagingCard.12', { length: filteredDocs.length })}</span>
            </Button>

            {selectedIds.length > 0 && (
              <Button
                type="button"
                size="sm"
                onClick={() => runBatchApprove(selectedIds)}
                disabled={isBatchApproving}
                className="h-8 text-xs font-bold bg-[#1f5e94] hover:bg-[#184974] text-white gap-1.5 shadow-xs"
              >
                {isBatchApproving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>{t('c.handover.VicePrincipalHandoverTab.16', { length: selectedIds.length })}</span>
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={() => runBatchApprove(vpDocs.map((d) => d.id))}
              disabled={vpDocs.length === 0 || isBatchApproving}
              className="h-8 text-xs font-bold bg-[#0E6EB8] hover:bg-[#1f5e94] text-white gap-1.5 shadow-xs"
            >
              {isBatchApproving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                {batchProgress
                  ? t('c.handover.VicePrincipalHandoverTab.17', { done: batchProgress.done, total: batchProgress.total })
                  : t('c.handover.VicePrincipalHandoverTab.18', { length: vpDocs.length })}
              </span>
            </Button>
          </div>
        </div>

        {/* 일괄 결재 의견 및 검색 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('c.handover.VicePrincipalHandoverTab.19')}
              className="h-8 text-xs pl-8 bg-white border-slate-300"
            />
          </div>
          <Input
            value={batchComment}
            onChange={(e) => setBatchComment(e.target.value)}
            placeholder={t('c.handover.VicePrincipalHandoverTab.20')}
            className="h-8 text-xs bg-white border-slate-300"
          />
        </div>
      </Card>

      {/* 대기 문서 카드 목록 */}
      {filteredDocs.length === 0 ? (
        <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-1">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
          <p className="text-xs font-semibold text-slate-600">
            {vpDocs.length === 0
              ? t('c.handover.VicePrincipalHandoverTab.21')
              : t('c.handover.VicePrincipalHandoverTab.22')}
          </p>
          {waitingAcademicHeadCount > 0 && vpDocs.length === 0 && (
            <p className="text-[11px] text-amber-700 font-medium">
              {t('c.handover.VicePrincipalHandoverTab.23', { waitingAcademicHeadCount })}
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredDocs.map((doc) => {
            const isChecked = selectedIds.includes(doc.id);
            return (
              <Card
                key={doc.id}
                className={`p-4 rounded-xl transition-all space-y-3 shadow-2xs border ${
                  isChecked
                    ? 'border-[#0E6EB8] bg-blue-50/20 ring-1 ring-[#0E6EB8]/30'
                    : 'border-slate-200 bg-white hover:border-[#0E6EB8]/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleSelectDoc(doc.id)}
                      className="mt-0.5 text-[#0E6EB8] hover:text-[#1f5e94] shrink-0"
                      aria-label={t('c.handover.AcademicHeadStagingCard.19', { primaryDuty: doc.primaryDuty })}
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-[#0E6EB8]" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                    </button>

                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-black text-xs sm:text-sm text-slate-900 truncate">
                          {doc.primaryDuty}
                        </span>
                        {doc.lastEditedByName && (
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-[#0E6EB8] border-[#0E6EB8]/30 text-[9px] font-bold px-1.5 py-0"
                          >
                            {doc.lastEditedByRole || t('role.admin')} {' '}{t('c.handover.VicePrincipalHandoverTab.24')}
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {t('c.handover.VicePrincipalHandoverTab.25')}{' '} <b className="text-slate-800">{doc.authorName}</b>
                        {doc.authorDepartment ? ` (${doc.authorDepartment})` : ''}
                        {doc.targetSuccessorName ? t('c.handover.VicePrincipalHandoverTab.26', { targetSuccessorName: doc.targetSuccessorName }) : ''}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {t('c.handover.VicePrincipalHandoverTab.27')}{' '} {doc.academicHeadName || t('c.pe.team_balancer.ScoutingReportDialog.10')}
                        {doc.academicHeadReviewedAt ? ` (${doc.academicHeadReviewedAt.slice(0, 10)})` : ''}
                        {t('c.handover.VicePrincipalHandoverTab.28', { v: ' · ', length: (doc.items || []).length })}
                      </p>
                    </div>
                  </div>

                  <Badge
                    variant="outline"
                    className="bg-[#CEA320]/10 text-[#8d6917] text-[10px] border-[#CEA320]/40 font-bold shrink-0"
                  >
                    {t('c.afterschool.teacher.EvidenceApprovalCard.14')}
                  </Badge>
                </div>

                {doc.generalGuide && (
                  <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-100 rounded-lg p-2 line-clamp-2">
                    {doc.generalGuide}
                  </p>
                )}

                <div className="flex items-center justify-between gap-1.5 flex-wrap pt-1.5 border-t border-slate-100">
                  <div className="flex items-center gap-1 flex-wrap">
                    {doc.folderUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => window.open(doc.folderUrl, '_blank')}
                        className="h-7 text-[11px] text-slate-600 hover:bg-slate-100 px-2 gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{t('c.handover.VicePrincipalHandoverTab.29')}</span>
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center gap-1 flex-wrap ml-auto">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingDoc(doc)}
                      disabled={isBatchApproving}
                      className="h-7 text-[11px] font-bold text-[#0E6EB8] border-[#0E6EB8]/30 hover:bg-blue-50 px-2 gap-1"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{t('c.handover.HandoverViewer.60')}</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openFeedback(doc, 'revision')}
                      disabled={isBatchApproving}
                      className="h-7 text-[11px] font-bold text-orange-700 border-orange-200 hover:bg-orange-50 px-2 gap-1"
                    >
                      <MessageSquareWarning className="w-3 h-3" />
                      <span>{t('c.handover.AcademicHeadStagingCard.28')}</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openFeedback(doc, 'reject')}
                      disabled={isBatchApproving}
                      className="h-7 text-[11px] font-bold text-[#C30D23] border-[#C30D23]/30 hover:bg-rose-50 px-2 gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{t('teacher_afterschool.docs_status_rejected')}</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onOpenViewer(doc)}
                      disabled={isBatchApproving}
                      className="h-7 text-[11px] font-bold bg-[#0E6EB8] hover:bg-[#1f5e94] text-white px-2.5 gap-1"
                    >
                      <Eye className="w-3 h-3" />
                      <span>{t('c.handover.VicePrincipalHandoverTab.30')}</span>
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* 직접 수정 모달 */}
      <HandoverDirectEditDialog
        open={Boolean(editingDoc)}
        onOpenChange={(open) => {
          if (!open) setEditingDoc(null);
        }}
        document={editingDoc}
        currentUserProfile={currentUserProfile}
        reviewerRoleLabel="교감"
        onSaved={async () => {
          await onUpdated();
        }}
      />

      {/* 수정 요청 / 반려 사유 모달 */}
      <HandoverFeedbackDialog
        open={feedbackOpen}
        onOpenChange={setFeedbackOpen}
        mode={feedbackMode}
        targetDoc={feedbackDoc ? buildFeedbackTargetFromDoc(feedbackDoc) : null}
        isSubmitting={isSendingFeedback}
        onConfirm={handleConfirmFeedback}
      />
    </div>
  );
}
