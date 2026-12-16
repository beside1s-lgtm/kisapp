'use client';

import React from 'react';
import { MessageCircle, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { useTranslation } from '@/hooks/use-translation';

export interface ParentMessengerTabProps {
  classKey: string;
  classLabel: string;
  students: MasterStudent[];
  userEmail?: string;
}

export const ParentMessengerTab: React.FC<ParentMessengerTabProps> = ({
  classLabel,
  students,
}) => {
  const { t } = useTranslation();
  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white p-5 rounded-2xl border border-slate-200 shadow-xs gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 font-bold text-xs">
              {classLabel}
            </Badge>
            <h2 className="text-lg sm:text-xl font-black text-slate-800 tracking-tight">{t('c.teacher.homeroom.parent_communication.ParentMessengerTab.1')}</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {t('c.teacher.homeroom.parent_communication.ParentMessengerTab.2')}
          </p>
        </div>
        <Badge variant="secondary" className="bg-slate-100 text-slate-600 border-slate-200 text-xs font-bold shrink-0">
          {t('c.teacher.homeroom.ClassManagementTab.49', { length: students.length })}
        </Badge>
      </div>

      <Card className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 shadow-none">
        <CardContent className="py-12 px-6 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <MessageCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('c.teacher.homeroom.parent_communication.ParentNoticeTab.3')}</span>
            </div>
            <h3 className="text-base font-black text-slate-800 pt-1">{t('c.teacher.homeroom.parent_communication.ParentMessengerTab.3')}</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t('c.teacher.homeroom.parent_communication.ParentMessengerTab.4')}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
