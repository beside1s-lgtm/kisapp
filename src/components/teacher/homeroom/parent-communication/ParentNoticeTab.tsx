'use client';

import React from 'react';
import { ClipboardList, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { MasterStudent } from '@/lib/types/masterStudent';

export interface ParentNoticeTabProps {
  classKey: string;
  classLabel: string;
  students: MasterStudent[];
  userEmail?: string;
}

export const ParentNoticeTab: React.FC<ParentNoticeTabProps> = ({
  classLabel,
  students,
}) => {
  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white p-5 rounded-2xl border border-slate-200 shadow-xs gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 font-bold text-xs">
              {classLabel}
            </Badge>
            <h2 className="text-lg sm:text-xl font-black text-slate-800 tracking-tight">알림장</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            학부모님께 전달할 우리 반 알림장 및 가정 안내 사항을 작성하고 공유합니다.
          </p>
        </div>
        <Badge variant="secondary" className="bg-slate-100 text-slate-600 border-slate-200 text-xs font-bold shrink-0">
          재적 {students.length}명
        </Badge>
      </div>

      <Card className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 shadow-none">
        <CardContent className="py-12 px-6 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <ClipboardList className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full">
              <Sparkles className="w-3.5 h-3.5" />
              <span>기능 구축 예정</span>
            </div>
            <h3 className="text-base font-black text-slate-800 pt-1">학급 알림장 기능 준비 중</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              일일·주간 알림장 작성, 준비물 및 전달 사항 안내, 학부모 포털 실시간 연동 기능이 순차적으로 추가될 예정입니다.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
