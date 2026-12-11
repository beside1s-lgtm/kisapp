'use client';

import React from 'react';
import Link from 'next/link';
import { FileText, Loader2, Printer, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { ApprovalDoc } from '@/lib/types';
import { computeTotals, formatVnd } from '@/lib/inspection/inspectionRules';
import { inspectionPrintInputFromDoc, printInspection } from '@/lib/inspection/inspectionPrint';

const STATUS: Record<string, { label: string; className: string }> = {
  pending: { label: '교감 결재 대기', className: 'bg-amber-100 text-amber-900 border-amber-300' },
  approved: { label: '결재 완료', className: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  rejected: { label: '반려', className: 'bg-red-100 text-[#B01E23] border-red-300' },
  recalled: { label: '회수', className: 'bg-slate-100 text-slate-700 border-slate-300' },
};

/** 내 검수조서 목록 — 결재 완료 건은 [출력] 한 번으로 3장 모두 인쇄 */
export function InspectionHistory({
  docs,
  loading,
  onRewrite,
}: {
  docs: ApprovalDoc[];
  loading: boolean;
  onRewrite: (doc: ApprovalDoc) => void;
}) {
  const { toast } = useToast();

  const handlePrint = (doc: ApprovalDoc) => {
    const input = inspectionPrintInputFromDoc(doc);
    if (!input) return;
    if (!printInspection(input)) {
      toast({ variant: 'destructive', title: '팝업이 차단되었습니다.', description: '브라우저 팝업 차단을 해제한 뒤 다시 눌러 주세요.' });
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }
  if (docs.length === 0) {
    return <p className="py-16 text-center text-sm text-slate-500">작성한 검수조서가 없습니다.</p>;
  }

  return (
    <ul className="space-y-2">
      {docs.map((doc) => {
        const d = doc.inspectionData;
        const st = STATUS[doc.status] || STATUS.pending;
        const total = d ? computeTotals(d.items).amount : 0;
        const canRewrite = doc.status === 'rejected' || doc.status === 'recalled';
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
                <p className="mt-1 text-xs text-slate-600">
                  검수일 {d?.inspectionDate || '-'} · 품목 {d?.items.length || 0}개 · 합계{' '}
                  <span className="font-bold tabular-nums">{formatVnd(total)}</span>동 · {doc.docNo}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button asChild variant="ghost" size="sm" className="h-10 gap-1 font-semibold">
                  <Link href={`/documents/${doc.id}`}>
                    <FileText className="h-4 w-4" /> 보기
                  </Link>
                </Button>
                {canRewrite ? (
                  <Button type="button" variant="outline" size="sm" className="h-10 gap-1 font-semibold" onClick={() => onRewrite(doc)}>
                    <RotateCcw className="h-4 w-4" /> 다시 작성
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    className="h-10 gap-1 font-bold"
                    disabled={doc.status !== 'approved'}
                    onClick={() => handlePrint(doc)}
                  >
                    <Printer className="h-4 w-4" /> 출력
                  </Button>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
