'use client';

import React, { useMemo } from 'react';
import {
  buildInspectionPages,
  INSPECTION_SHEET_CSS,
  type InspectionPrintInput,
} from '@/lib/inspection/inspectionPrint';

/**
 * 검수조서 출력물 미리보기 (인쇄 팝업과 같은 HTML을 그대로 보여 준다 — 화면 = 출력물)
 * 사용자 입력 텍스트는 buildInspectionPages 안에서 모두 escape 된다.
 */
export function InspectionSheets({ input }: { input: InspectionPrintInput }) {
  const pages = useMemo(() => buildInspectionPages(input), [input]);
  return (
    <div className="w-full overflow-x-auto overscroll-x-contain">
      <style>{`${INSPECTION_SHEET_CSS}
.insp-preview .insp-sheet { margin: 0 auto 16px; box-shadow: 0 1px 8px rgba(15,23,42,.18); }`}</style>
      <div className="insp-preview min-w-[210mm] py-2">
        {pages.map((html, i) => (
          <div key={i} dangerouslySetInnerHTML={{ __html: html }} />
        ))}
      </div>
    </div>
  );
}
