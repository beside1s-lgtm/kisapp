'use client';

import React, { useState } from 'react';
import { ClipboardList, MessageCircle, Phone } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { ParentConsultationTab } from '../ParentConsultationTab';
import { ParentNoticeTab } from './ParentNoticeTab';
import { ParentMessengerTab } from './ParentMessengerTab';
import { useTranslation } from '@/hooks/use-translation';

export type ParentCommunicationSubTab = 'notice' | 'messenger' | 'consultation';

interface ParentCommunicationTabProps {
  classKey: string;
  classLabel: string;
  students: MasterStudent[];
  userEmail?: string;
  initialRole?: 'TEACHER' | 'PARENT';
  defaultSubTab?: ParentCommunicationSubTab;
}

export const ParentCommunicationTab: React.FC<ParentCommunicationTabProps> = ({
  classKey,
  classLabel,
  students,
  userEmail,
  initialRole = 'TEACHER',
  defaultSubTab = 'consultation',
}) => {
  const { t } = useTranslation();
  const [subTab, setSubTab] = useState<ParentCommunicationSubTab>(defaultSubTab);

  return (
    <Tabs
      value={subTab}
      onValueChange={(val) => setSubTab(val as ParentCommunicationSubTab)}
      className="w-full flex flex-col space-y-3"
    >
      {/* 학부모소통 하위탭 네비게이션 (알림장 | 메신저 | 학부모상담) */}
      <div className="flex items-center justify-between bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
        <TabsList className="grid grid-cols-3 w-full sm:w-auto sm:inline-grid bg-slate-100 p-1 rounded-xl gap-1 h-auto shadow-2xs">
          <TabsTrigger
            value="notice"
            className="flex items-center justify-center gap-1.5 py-2 px-3 sm:px-4 text-xs sm:text-sm font-bold whitespace-nowrap rounded-lg data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-xs cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>{t('c.teacher.homeroom.parent_communication.ParentNoticeTab.1')}</span>
          </TabsTrigger>

          <TabsTrigger
            value="messenger"
            className="flex items-center justify-center gap-1.5 py-2 px-3 sm:px-4 text-xs sm:text-sm font-bold whitespace-nowrap rounded-lg data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-xs cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>{t('c.teacher.homeroom.parent_communication.ParentMessengerTab.1')}</span>
          </TabsTrigger>

          <TabsTrigger
            value="consultation"
            className="flex items-center justify-center gap-1.5 py-2 px-3 sm:px-4 text-xs sm:text-sm font-bold whitespace-nowrap rounded-lg data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-xs cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>{t('c.teacher.homeroom.parent_communication.ParentCommunicationTab.1')}</span>
          </TabsTrigger>
        </TabsList>
      </div>

      {/* 하위탭 1: 알림장 */}
      <TabsContent
        value="notice"
        className="data-[state=active]:flex data-[state=active]:flex-col data-[state=inactive]:hidden m-0"
      >
        <ParentNoticeTab
          classKey={classKey}
          classLabel={classLabel}
          students={students}
          userEmail={userEmail}
        />
      </TabsContent>

      {/* 하위탭 2: 메신저 */}
      <TabsContent
        value="messenger"
        className="data-[state=active]:flex data-[state=active]:flex-col data-[state=inactive]:hidden m-0"
      >
        <ParentMessengerTab
          classKey={classKey}
          classLabel={classLabel}
          students={students}
          userEmail={userEmail}
        />
      </TabsContent>

      {/* 하위탭 3: 학부모상담 (기존 기능 100% 보존) */}
      <TabsContent
        value="consultation"
        className="data-[state=active]:flex data-[state=active]:flex-col data-[state=inactive]:hidden m-0"
      >
        <ParentConsultationTab
          classKey={classKey}
          classLabel={classLabel}
          students={students}
          userEmail={userEmail}
          initialRole={initialRole}
        />
      </TabsContent>
    </Tabs>
  );
};
