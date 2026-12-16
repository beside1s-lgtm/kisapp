'use client';

import { useState, type ReactNode } from 'react';
import { Award, CalendarRange, ClipboardList, LayoutGrid, Loader2, UserCog, Wallet } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useKoreanSchoolHistory, useKoreanSchoolTermData } from '@/hooks/use-korean-school';
import type { KsSender } from '@/lib/korean-school/notify';
import type { KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { EmptyNote } from '../shared/SectionCard';
import { ApplySettingsCard } from './applications/ApplySettingsCard';
import { StudentApplicationsTable } from './applications/StudentApplicationsTable';
import { BudgetTab } from './budget/BudgetTab';
import { BusSyncCard } from './classes/BusSyncCard';
import { ClassListPanel } from './classes/ClassListPanel';
import { StudentPlacementPanel } from './classes/StudentPlacementPanel';
import { EvaluationAwardsTab } from './evaluation/EvaluationAwardsTab';
import { InstructorApplicationsTable } from './instructors/InstructorApplicationsTable';
import { InstructorSettingsCard } from './instructors/InstructorSettingsCard';
import { AnnualPlanCard } from './plan/AnnualPlanCard';
import { ClassPlanTable } from './plan/ClassPlanTable';
import { TermBar } from './TermBar';
import { TermCloseControl } from './TermCloseControl';

const TABS = [
  { value: 'apply', label: '수강 신청', short: '신청', icon: ClipboardList },
  { value: 'instructors', label: '강사', short: '강사', icon: UserCog },
  { value: 'classes', label: '반 편성', short: '반편성', icon: LayoutGrid },
  { value: 'plan', label: '연간계획', short: '계획', icon: CalendarRange },
  { value: 'evaluation', label: '평가·수상', short: '평가', icon: Award },
  { value: 'budget', label: '예산', short: '예산', icon: Wallet },
] as const;

const PANEL = 'data-[state=active]:flex data-[state=active]:flex-col data-[state=inactive]:hidden m-0 gap-3 pt-2 sm:pt-3';

/** 한글학교 담당자 화면 (방과후 담당자 화면 구성을 따른다) */
export function ManagerView({ terms, termId, onSelectTerm, me, headerExtra }: {
  terms: KoreanSchoolTerm[];
  termId: string | null;
  onSelectTerm: (id: string) => void;
  me: KsSender;
  headerExtra?: ReactNode;
}) {
  const [tab, setTab] = useState<string>('apply');
  const term = terms.find((t) => t.id === termId) || null;
  const { classes, students, instructors, loading } = useKoreanSchoolTermData(term?.id || null, true);
  // 지난 학기 수료 이력·메모 (수강 신청·반 편성 탭에서 씀)
  const { history, loading: historyLoading } = useKoreanSchoolHistory(term?.id || null, !!term && (tab === 'apply' || tab === 'classes'));
  const record = { history, historyLoading, me };

  return (
    <Tabs value={tab} onValueChange={setTab} className="flex flex-col min-w-0">
      <div className="sticky top-0 z-30 bg-background pt-1.5 sm:pt-3 pb-1.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <TermBar terms={terms} termId={termId} onSelect={onSelectTerm} />
            {term && !loading && <TermCloseControl term={term} students={students} classes={classes} me={me} />}
          </div>
          {headerExtra}
        </div>
        {term && (
          <TabsList className="grid grid-cols-6 w-full h-auto p-1">
            {TABS.map(({ value, label, short, icon: Icon }) => (
              <TabsTrigger key={value} value={value} className="flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1.5 min-h-[44px] text-[11px] sm:text-sm font-bold">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        )}
      </div>

      {!term ? (
        <EmptyNote>
          {terms.length ? '학기를 골라 주세요.' : <>아직 학기가 없습니다. 위의 <b>[새 학기]</b>로 첫 학기를 만들면 수강 신청·강사 모집·반 편성을 시작할 수 있습니다.</>}
        </EmptyNote>
      ) : loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-600"><Loader2 className="w-4 h-4 animate-spin" />불러오는 중…</div>
      ) : (
        <>
          <TabsContent value="apply" className={PANEL}>
            <ApplySettingsCard term={term} />
            <StudentApplicationsTable term={term} students={students} classes={classes} {...record} />
          </TabsContent>
          <TabsContent value="instructors" className={PANEL}>
            <InstructorSettingsCard term={term} me={me} />
            <InstructorApplicationsTable term={term} instructors={instructors} me={me} />
          </TabsContent>
          <TabsContent value="classes" className={PANEL}>
            <ClassListPanel term={term} classes={classes} students={students} instructors={instructors} me={me} />
            <StudentPlacementPanel term={term} classes={classes} students={students} {...record} />
            <BusSyncCard term={term} classes={classes} students={students} />
          </TabsContent>
          <TabsContent value="plan" className={PANEL}>
            <AnnualPlanCard term={term} />
            <ClassPlanTable term={term} classes={classes} me={me} />
          </TabsContent>
          <TabsContent value="evaluation" className={PANEL}>
            {tab === 'evaluation' && <EvaluationAwardsTab term={term} classes={classes} students={students} me={me} />}
          </TabsContent>
          <TabsContent value="budget" className={PANEL}>
            {tab === 'budget' && <BudgetTab term={term} classes={classes} students={students} me={me} />}
          </TabsContent>
        </>
      )}
    </Tabs>
  );
}
