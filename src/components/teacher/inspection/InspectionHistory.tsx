'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { Copy, FileText, Loader2, PenLine, Printer, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import type { ApprovalDoc } from '@/lib/types';
import type { InspectionData } from '@/lib/types/inspection';
import type { InspectionDraft } from '@/lib/inspection/inspectionDrafts';
import { computeInvoice, formatVnd } from '@/lib/inspection/inspectionRules';
import { inspectionPrintInputFromDoc, printInspection } from '@/lib/inspection/inspectionPrint';
import { useTranslation } from '@/hooks/use-translation';

const STATUS: Record<string, { label: string; className: string }> = {
  pending: { label: '교감 결재 대기', className: 'bg-amber-100 text-amber-900 border-amber-300' },
  approved: { label: '결재 완료', className: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  rejected: { label: '반려', className: 'bg-red-100 text-[#B01E23] border-red-300' },
  recalled: { label: '회수', className: 'bg-slate-100 text-slate-700 border-slate-300' },
};

/** 반려·회수 문서만 삭제 가능 (결재 대기는 회수 후, 결재 완료는 공문서라 삭제 불가) */
const canDeleteDoc = (doc: ApprovalDoc) => doc.status === 'rejected' || doc.status === 'recalled';

function Summary({ d, extra }: { d?: InspectionData; extra?: string }) {
  const { t } = useTranslation();
  const total = d ? computeInvoice(d).grand : 0;
  return (
    <p className="mt-1 text-xs text-slate-600">
      {t('c.teacher.inspection.InspectionHistory.3', { v: d?.inspectionDate || '-' })}{' '} {d?.items.filter((it) => it.name.trim()).length || 0}{t('c.teacher.inspection.InspectionHistory.4', { v: ' ' })}
      <span className="font-bold tabular-nums">{formatVnd(total)}</span>{t('c.teacher.inspection.InspectionItemsSection.22')}{extra ? ` · ${extra}` : ''}
    </p>
  );
}

type DeleteTarget = { kind: 'draft'; draft: InspectionDraft } | { kind: 'doc'; doc: ApprovalDoc };

/** 내 검수조서 — 임시 저장본(이어 쓰기·삭제) + 상신 문서(보기·재사용·출력·삭제) */
export function InspectionHistory({
  docs,
  loading,
  drafts,
  onOpenDraft,
  onDeleteDraft,
  onReuse,
  onDeleteDoc,
}: {
  docs: ApprovalDoc[];
  loading: boolean;
  drafts: InspectionDraft[];
  onOpenDraft: (draft: InspectionDraft) => void;
  onDeleteDraft: (draft: InspectionDraft) => void;
  onReuse: (doc: ApprovalDoc) => void;
  onDeleteDoc: (doc: ApprovalDoc) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [target, setTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handlePrint = (doc: ApprovalDoc) => {
    const input = inspectionPrintInputFromDoc(doc);
    if (!input) return;
    if (!printInspection(input)) {
      toast({ variant: 'destructive', title: t('c.teacher.inspection.InspectionHistory.5'), description: t('c.teacher.inspection.InspectionHistory.6') });
    }
  };

  const confirmDelete = async () => {
    if (!target) return;
    if (target.kind === 'draft') {
      onDeleteDraft(target.draft);
      setTarget(null);
      return;
    }
    setDeleting(true);
    const ok = await onDeleteDoc(target.doc);
    setDeleting(false);
    if (ok) setTarget(null);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const targetName =
    target?.kind === 'draft'
      ? target.draft.data.projectName || t('c.teacher.inspection.InspectionHistory.7')
      : target?.doc.inspectionData?.projectName || target?.doc.title;

  return (
    <div className="space-y-5">
      {drafts.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-black text-slate-800">{t('c.teacher.inspection.InspectionHistory.8', { length: drafts.length })}</h3>
          <ul className="space-y-2">
            {drafts.map((dr) => (
              <li key={dr.id} className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 sm:p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="whitespace-nowrap border-slate-300 bg-white text-slate-700">
                        {t('c.teacher.inspection.InspectionForm.27')}
                      </Badge>
                      <span className="truncate font-bold text-slate-900">{dr.data.projectName || t('c.teacher.inspection.InspectionHistory.7')}</span>
                    </div>
                    <Summary d={dr.data} extra={`${format(new Date(dr.savedAt), 'M월 d일 HH:mm')} 저장`} />
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button type="button" size="sm" className="h-10 gap-1 font-bold" onClick={() => onOpenDraft(dr)}>
                      <PenLine className="h-4 w-4" /> {' '}{t('c.teacher.inspection.InspectionHistory.10')}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-10 gap-1 font-semibold text-[#B01E23]"
                      onClick={() => setTarget({ kind: 'draft', draft: dr })}
                    >
                      <Trash2 className="h-4 w-4" /> {' '}{t('delete')}
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        {drafts.length > 0 && <h3 className="text-sm font-black text-slate-800">{t('c.teacher.inspection.InspectionHistory.11', { length: docs.length })}</h3>}
        {docs.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">{t('c.teacher.inspection.InspectionHistory.12')}</p>
        ) : (
          <ul className="space-y-2">
            {docs.map((doc) => {
              const d = doc.inspectionData;
              const st = STATUS[doc.status] || STATUS.pending;
              return (
                <li key={doc.id} className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={`whitespace-nowrap ${st.className}`}>
                          {st.label}
                        </Badge>
                        <span className="truncate font-bold text-slate-900">{d?.projectName || doc.title}</span>
                      </div>
                      <Summary d={d} extra={doc.docNo} />
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button asChild variant="ghost" size="sm" className="h-10 gap-1 font-semibold">
                        <Link href={`/documents/${doc.id}`}>
                          <FileText className="h-4 w-4" /> {' '}{t('c.teacher.inspection.InspectionHistory.13')}
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-10 gap-1 font-semibold"
                        disabled={!d}
                        onClick={() => onReuse(doc)}
                      >
                        <Copy className="h-4 w-4" /> {' '}{t('c.teacher.inspection.InspectionHistory.14')}
                      </Button>
                      {doc.status === 'approved' && (
                        <Button type="button" size="sm" className="h-10 gap-1 font-bold" onClick={() => handlePrint(doc)}>
                          <Printer className="h-4 w-4" /> {' '}{t('c.document_view.56')}
                        </Button>
                      )}
                      {canDeleteDoc(doc) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-10 gap-1 font-semibold text-[#B01E23]"
                          onClick={() => setTarget({ kind: 'doc', doc })}
                        >
                          <Trash2 className="h-4 w-4" /> {' '}{t('delete')}
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {docs.some((d) => d.status === 'pending' || d.status === 'approved') && (
          <p className="text-xs text-slate-500 break-keep">
            {t('c.teacher.inspection.InspectionHistory.15')}
          </p>
        )}
      </section>

      <AlertDialog open={!!target} onOpenChange={(o) => !o && !deleting && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{target?.kind === 'draft' ? t('c.teacher.inspection.InspectionHistory.16') : t('c.teacher.inspection.InspectionHistory.17')}</AlertDialogTitle>
            <AlertDialogDescription className="break-keep">
              {t('c.teacher.inspection.InspectionHistory.18', { targetName })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
            >
              {deleting && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
