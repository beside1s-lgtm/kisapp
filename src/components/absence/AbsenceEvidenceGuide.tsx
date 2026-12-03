'use client';

import React, { useState } from 'react';
import { Info, ChevronDown, ChevronUp } from 'lucide-react';
import { getAbsenceGuidance } from '@/lib/absence/absenceGuidance';

interface AbsenceEvidenceGuideProps {
  absenceType?: string;
  compact?: boolean;
}

export const AbsenceEvidenceGuide: React.FC<AbsenceEvidenceGuideProps> = ({
  absenceType,
  compact = false,
}) => {
  const guidance = getAbsenceGuidance(absenceType);
  const [expanded, setExpanded] = useState(true);

  if (guidance.subCategories.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600 flex items-start gap-1.5">
        <Info className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
        <span>{guidance.evidenceHint}</span>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-indigo-200/80 bg-indigo-50/50 px-2.5 py-2 text-[11px] text-indigo-950 space-y-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-1.5 min-w-0">
          <Info className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
          <span className="leading-snug">{guidance.evidenceHint}</span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-700 hover:text-indigo-900 shrink-0 cursor-pointer whitespace-nowrap"
        >
          <span>{expanded ? '기준 접기' : '사유별 서류 보기'}</span>
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      {expanded && (
        <div className={`pt-1.5 border-t border-indigo-200/70 space-y-2 ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
          {guidance.subCategories.map((group) => (
            <div key={group.category} className="space-y-0.5">
              <div className="font-bold text-indigo-900">{group.category}</div>
              <ul className="space-y-0.5 pl-2.5 text-slate-700">
                {group.items.map((item) => (
                  <li key={item.label} className="leading-snug">
                    <span className="font-semibold text-slate-800">{item.label}:</span> {item.docs}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
