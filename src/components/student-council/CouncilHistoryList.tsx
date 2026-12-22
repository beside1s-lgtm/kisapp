'use client';

import React from 'react';
import { Flag } from 'lucide-react';
import { councilRoleLabel, type CouncilHistoryRecord } from '@/lib/student-council/types';

/** 통합 학생 계정 상세 — 학생 자치 임원 이력 (교육활동 > 학생 자치에서 저장한 값) */
export function CouncilHistoryList({ history }: { history?: CouncilHistoryRecord[] }) {
  const list = [...(history || [])].sort((a, b) => b.academicYear - a.academicYear || b.semester - a.semester);
  return (
    <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 text-xs space-y-2">
      <h5 className="font-bold text-slate-900 flex items-center gap-1.5 text-sm">
        <Flag className="h-4 w-4 text-primary" /> 학생 자치 임원 이력
      </h5>
      {list.length === 0 ? (
        <p className="text-slate-600">기록된 임원 이력이 없습니다. (교육활동 &gt; 학생 자치에서 학기별로 저장됩니다)</p>
      ) : (
        <ul className="divide-y divide-blue-100 rounded-lg border border-blue-100 bg-white">
          {list.map((h) => (
            <li key={`${h.academicYear}-${h.semester}-${h.role}`} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="text-slate-700 whitespace-nowrap">
                {h.academicYear}학년도 {h.semester}학기 · {h.grade}학년 {h.classNum}반
              </span>
              <b className="text-primary whitespace-nowrap">{councilRoleLabel(h.role)}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
