'use client';

import React, { useMemo } from 'react';
import type { ApprovalDoc } from '@/lib/types';
import { inspectionPrintInputFromDoc } from '@/lib/inspection/inspectionPrint';
import { InspectionSheets } from './InspectionSheets';

/** 결재 상세 화면(document-view)용 물품 검수조서 보기 — 교감 승인 후 입회자 서명이 찍힌다 */
export function InspectionFormView({ doc }: { doc: ApprovalDoc }) {
  const input = useMemo(() => inspectionPrintInputFromDoc(doc), [doc]);
  if (!input) {
    return <p className="text-sm text-muted-foreground py-10 text-center">검수조서 내용을 불러오지 못했습니다.</p>;
  }
  const witness = doc.approvers?.[0];
  return (
    <div className="space-y-3">
      {doc.status === 'pending' && witness?.status !== 'approved' && (
        <p className="print:hidden text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          입회자(교감) 결재가 끝나면 서명이 들어갑니다.
        </p>
      )}
      <InspectionSheets input={input} />
    </div>
  );
}
