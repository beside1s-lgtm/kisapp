'use client';

import React from 'react';
import { Users, CheckCircle2, AlertCircle, ListChecks } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

interface GraduationOverviewCardsProps {
  totalStudents: number;
  readyCount: number;
  missingProfileCount: number;
  completedTasks: number;
  totalTasks: number;
}

export const GraduationOverviewCards: React.FC<GraduationOverviewCardsProps> = ({
  totalStudents,
  readyCount,
  missingProfileCount,
  completedTasks,
  totalTasks,
}) => {
  const taskPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
      <Card className="rounded-xl border-slate-200 shadow-2xs bg-white">
        <CardContent className="p-3 sm:p-4 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] sm:text-xs font-semibold text-slate-500">전체 졸업 대상자</div>
            <div className="text-lg sm:text-2xl font-black text-slate-900 mt-0.5">{totalStudents}명</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
            <Users className="w-4 h-4" />
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-xl border-slate-200 shadow-2xs bg-white">
        <CardContent className="p-3 sm:p-4 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] sm:text-xs font-semibold text-slate-500">사정 확인 완료</div>
            <div className="text-lg sm:text-2xl font-black text-emerald-700 mt-0.5">{readyCount}명</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-xl border-slate-200 shadow-2xs bg-white">
        <CardContent className="p-3 sm:p-4 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] sm:text-xs font-semibold text-slate-500">영문명·사진 미등록</div>
            <div className="text-lg sm:text-2xl font-black text-rose-600 mt-0.5">{missingProfileCount}명</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
            <AlertCircle className="w-4 h-4" />
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-xl border-slate-200 shadow-2xs bg-white">
        <CardContent className="p-3 sm:p-4 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] sm:text-xs font-semibold text-slate-500">업무 체크리스트</div>
            <div className="text-lg sm:text-2xl font-black text-indigo-700 mt-0.5">
              {completedTasks}/{totalTasks}
              <span className="text-xs font-bold text-indigo-500 ml-1">({taskPct}%)</span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shrink-0">
            <ListChecks className="w-4 h-4" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
