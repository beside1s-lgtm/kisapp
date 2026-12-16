'use client';

import Link from 'next/link';
import { ApprovalDoc } from '@/lib/types';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { FileText, User, EyeOff, Paperclip, CheckCircle2, Circle, XCircle, Printer } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/hooks/use-translation';

interface DocumentListProps {
  documents: ApprovalDoc[];
  selectable?: boolean;
  selectedDocIds?: string[];
  onSelectDoc?: (docId: string, checked: boolean) => void;
  isDocSelectable?: (doc: ApprovalDoc) => boolean;
  nonSelectableReason?: (doc: ApprovalDoc) => string;
  customBadges?: (doc: ApprovalDoc) => React.ReactNode;
  onPrintSingleDoc?: (doc: ApprovalDoc) => void;
}

// ─── 결재선 프로그레스 바 ─────────────────────────────────────────────
function ApprovalStepBar({ doc }: { doc: ApprovalDoc }) {
  if (!doc.approvers || doc.approvers.length === 0) return null;
  // 반려·회수·완료 상태에서도 선택적으로 표시
  const total = doc.approvers.length;

  return (
    <div className="mt-2.5 flex items-center gap-0 w-full overflow-x-auto">
      {doc.approvers.map((approver, idx) => {
        const isCurrent = doc.status === 'pending' && idx === doc.currentStep;
        const isDone = approver.status === 'approved';
        const isRejected = approver.status === 'rejected';
        const isLast = idx === total - 1;

        return (
          <div key={idx} className="flex items-center shrink-0">
            {/* 스텝 노드 */}
            <div className="flex flex-col items-center gap-0.5">
              <div
                className={cn(
                  'w-6 h-6 rounded-full flex items-center justify-center ring-2 transition-all',
                  isDone
                    ? 'bg-blue-500 ring-blue-300 text-white'
                    : isRejected
                    ? 'bg-red-500 ring-red-300 text-white'
                    : isCurrent
                    ? 'bg-amber-400 ring-amber-200 text-white animate-pulse'
                    : 'bg-muted ring-muted-foreground/20 text-muted-foreground'
                )}
              >
                {isDone ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : isRejected ? (
                  <XCircle className="w-3.5 h-3.5" />
                ) : (
                  <Circle className="w-3.5 h-3.5" />
                )}
              </div>
              {/* 결재자 직책 레이블 */}
              <span
                className={cn(
                  'text-[10px] font-medium whitespace-nowrap',
                  isDone
                    ? 'text-blue-500'
                    : isRejected
                    ? 'text-red-500'
                    : isCurrent
                    ? 'text-amber-500 font-bold'
                    : 'text-muted-foreground'
                )}
              >
                {approver.role}
              </span>
            </div>

            {/* 연결선 (마지막 제외) */}
            {!isLast && (
              <div
                className={cn(
                  'h-0.5 w-8 mx-0.5 mb-3.5 rounded-full',
                  isDone ? 'bg-blue-400' : 'bg-muted'
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
// ─────────────────────────────────────────────────────────────────────

export function DocumentList({
  documents,
  selectable = false,
  selectedDocIds = [],
  onSelectDoc,
  isDocSelectable,
  nonSelectableReason,
  customBadges,
  onPrintSingleDoc,
}: DocumentListProps) {
  const { t } = useTranslation();
  if (!documents || documents.length === 0) {
    return (
      <div className="text-center py-10 text-muted-foreground border-2 border-dashed rounded-lg">
        {t('c.document_list.1')}
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved': return <Badge className="bg-blue-600 hover:bg-blue-700 shrink-0">{t('teacher_afterschool.docs_status_approved')}</Badge>;
      case 'rejected': return <Badge variant="destructive" className="shrink-0">{t('teacher_afterschool.docs_status_rejected')}</Badge>;
      case 'recalled': return <Badge variant="outline" className="border-orange-500 text-orange-500 shrink-0">{t('parents.history.badge_recalled')}</Badge>;
      default: return <Badge variant="secondary" className="shrink-0">{t('c.document_list.2')}</Badge>;
    }
  };

  const getPublishBadge = (publishStatus: string | undefined) => {
    switch (publishStatus) {
      case '비공개':
        return (
          <Badge variant="outline" className="shrink-0 border-red-400 text-red-500 gap-1 text-[11px] py-0">
            <EyeOff className="h-2.5 w-2.5" />{t('c.document_list.3')}
          </Badge>
        );
      case '부분공개':
        return (
          <Badge variant="outline" className="shrink-0 border-amber-400 text-amber-600 gap-1 text-[11px] py-0">
            <Paperclip className="h-2.5 w-2.5" />{t('c.document_list.4')}
          </Badge>
        );
      default:
        return null;
    }
  };

  const getStepBadge = (doc: ApprovalDoc) => {
    if (doc.status !== 'pending') return null;
    const currentApprover = doc.approvers?.[doc.currentStep];
    if (!currentApprover) return null;
    return (
      <span className="text-xs text-amber-600 font-medium bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full shrink-0">
        {t('c.document_list.5', { role: currentApprover.role })}
      </span>
    );
  };

  const showStepBar = (doc: ApprovalDoc) =>
    (doc.status === 'pending' || doc.status === 'rejected') &&
    doc.approvers &&
    doc.approvers.length > 0;

  return (
    <div className="space-y-3">
      {documents.map((doc) => {
        const isSelectable = isDocSelectable ? isDocSelectable(doc) : true;
        const isSelected = selectedDocIds.includes(doc.id);
        const reasonText = !isSelectable && nonSelectableReason ? nonSelectableReason(doc) : '';

        return (
          <div key={doc.id} className="relative flex items-start gap-2.5 sm:gap-3 group">
            {/* 체크박스 (선택 모드일 때만 표시) */}
            {selectable && (
              <div 
                className="pt-4 sm:pt-5 pl-1 shrink-0" 
                onClick={(e) => e.stopPropagation()}
                title={reasonText || (isSelectable ? t('c.document_list.6') : t('c.document_list.7'))}
              >
                <Checkbox
                  checked={isSelected}
                  disabled={!isSelectable}
                  onCheckedChange={(checked) => {
                    if (onSelectDoc) {
                      onSelectDoc(doc.id, !!checked);
                    }
                  }}
                  className={cn(
                    "w-5 h-5 transition-transform duration-100",
                    !isSelectable ? "opacity-30 cursor-not-allowed" : "cursor-pointer"
                  )}
                />
              </div>
            )}

            {/* 카드 본체 */}
            <Link href={`/documents/${doc.id}`} className="block flex-1 min-w-0">
              <Card className={cn(
                "transition-all duration-200 hover:shadow-md border",
                isSelected ? "border-primary bg-primary/[0.02] ring-1 ring-primary/20" : "hover:border-primary/50"
              )}>
                <CardContent className="p-4 sm:p-5">
                  <div className="space-y-1.5 overflow-hidden">
                    {/* 배지 영역 */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {getStatusBadge(doc.status)}
                      <span className="text-xs text-muted-foreground font-mono">
                        {doc.docNo || t('c.document_list.8')}
                      </span>
                      {doc.docType === 'external' && <Badge variant="outline" className="text-xs shrink-0">{t('c.document_list.9')}</Badge>}
                      {doc.category === 'family' && <Badge variant="outline" className="text-xs border-green-500 text-green-600 shrink-0">{t('c.document_list.10')}</Badge>}
                      {getPublishBadge(doc.publishStatus)}
                      {customBadges && customBadges(doc)}
                    </div>

                    {/* 제목 */}
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-base truncate group-hover:text-primary transition-colors">
                        {doc.title}
                      </h3>
                      {onPrintSingleDoc && isSelectable && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onPrintSingleDoc(doc);
                          }}
                          className="h-7 px-2 text-xs text-slate-500 hover:text-primary hover:bg-primary/5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity hidden sm:flex items-center gap-1"
                          title={t('c.document_list.11')}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>{t('teacher_afterschool.print_sheet_short')}</span>
                        </Button>
                      )}
                    </div>

                    {/* 하단 메타 정보 */}
                    <div className="flex items-center gap-3 text-sm text-muted-foreground flex-wrap">
                      <div className="flex items-center gap-1">
                        <User className="h-3 w-3" />
                        <span>{doc.requesterName}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <FileText className="h-3 w-3" />
                        <span>
                          {doc.createdAt ? format(new Date(doc.createdAt), 'yyyy-MM-dd') : '-'}
                        </span>
                      </div>
                      {getStepBadge(doc)}
                    </div>

                    {/* 결재선 프로그레스 바 (진행중·반려 문서에만 표시) */}
                    {showStepBar(doc) && <ApprovalStepBar doc={doc} />}
                  </div>
                </CardContent>
              </Card>
            </Link>
          </div>
        );
      })}
    </div>
  );
}