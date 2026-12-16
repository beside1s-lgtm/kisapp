'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CalendarCheck, ClipboardList, FileCheck2, FolderOpen, Images, Loader2, NotebookPen, Users, Wallet } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useKoreanSchoolTermData } from '@/hooks/use-korean-school';
import { sortClasses, sortStudents } from '@/lib/korean-school/rules';
import { onKoreanSchoolAttendanceUpdate, onKoreanSchoolEvaluationsUpdate, onKoreanSchoolPostsUpdate } from '@/lib/services/koreanSchoolClassService';
import type { KoreanSchoolAttendance, KoreanSchoolEvaluation, KoreanSchoolPost, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { EmptyNote } from '../shared/SectionCard';
import { AlbumTab } from './AlbumTab';
import { AttendanceTab } from './AttendanceTab';
import { HomeroomBudgetTab } from './budget/HomeroomBudgetTab';
import { CurriculumPlanTab } from './CurriculumPlanTab';
import { EvaluationTab } from './EvaluationTab';
import { MaterialsTab } from './MaterialsTab';
import { StudentsTab } from './StudentsTab';

const TABS = [
  { value: 'attendance', label: '출석부', icon: CalendarCheck },
  { value: 'students', label: '학생 관리', short: '학생', icon: NotebookPen },
  { value: 'album', label: '학급 앨범', short: '앨범', icon: Images },
  { value: 'materials', label: '수업 자료', short: '자료', icon: FolderOpen },
  { value: 'plan', label: '운영계획', short: '계획', icon: FileCheck2 },
  { value: 'evaluation', label: '평가·통지표', short: '평가', icon: ClipboardList },
  { value: 'budget', label: '예산', short: '예산', icon: Wallet },
] as const;
type TabValue = (typeof TABS)[number]['value'];

const PANEL = 'data-[state=active]:flex data-[state=active]:flex-col data-[state=inactive]:hidden m-0 gap-3 pt-2 sm:pt-3';

/** 한글학교 담임 학급 관리 (담임 업무 화면 구성을 따른다) */
export function HomeroomView({ term, me, canSeeAll, initialClassId, initialTab, headerExtra }: {
  term: KoreanSchoolTerm | null;
  me: { email: string; name?: string };
  canSeeAll: boolean;
  initialClassId?: string | null;
  initialTab?: string | null;
  headerExtra?: ReactNode;
}) {
  const { classes, students, loading } = useKoreanSchoolTermData(term?.id || null, false);
  const myEmail = me.email.toLowerCase();
  const myClasses = useMemo(
    () => sortClasses(canSeeAll ? classes : classes.filter((c) => c.homeroomEmails?.includes(myEmail)), term?.courses || []),
    [classes, canSeeAll, myEmail, term?.courses],
  );
  const [classId, setClassId] = useState<string | null>(initialClassId || null);
  const [tab, setTab] = useState<TabValue>(TABS.some((t) => t.value === initialTab) ? (initialTab as TabValue) : 'attendance');
  const [attendance, setAttendance] = useState<KoreanSchoolAttendance[]>([]);
  const [posts, setPosts] = useState<KoreanSchoolPost[]>([]);
  const [evaluations, setEvaluations] = useState<KoreanSchoolEvaluation[]>([]);

  useEffect(() => {
    if (loading) return;
    if (!classId || !myClasses.some((c) => c.id === classId)) setClassId(myClasses[0]?.id || null);
  }, [loading, myClasses, classId]);

  useEffect(() => {
    if (!classId) {
      setAttendance([]);
      return;
    }
    return onKoreanSchoolAttendanceUpdate(term?.id, classId, setAttendance);
  }, [term?.id, classId]);
  useEffect(() => onKoreanSchoolPostsUpdate(term?.id, classId, setPosts), [term?.id, classId]);
  useEffect(() => onKoreanSchoolEvaluationsUpdate(term?.id, setEvaluations), [term?.id]);

  const cls = myClasses.find((c) => c.id === classId) || null;
  const classStudents = useMemo(() => sortStudents(students.filter((s) => s.status === 'enrolled' && s.classId === classId)), [students, classId]);

  if (!term) {
    return (
      <div className="space-y-2 pt-2">
        {headerExtra && <div className="flex justify-end">{headerExtra}</div>}
        <EmptyNote>운영 중인 한글학교 학기가 없습니다.</EmptyNote>
      </div>
    );
  }
  if (loading) return <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-600"><Loader2 className="w-4 h-4 animate-spin" />불러오는 중…</div>;
  if (!cls) {
    return (
      <div className="space-y-2 pt-2">
        {headerExtra && <div className="flex justify-end">{headerExtra}</div>}
        <EmptyNote>{term.label}에 담임으로 배정된 한글학교 학급이 없습니다. 배정되면 이곳에서 출석부와 학급 자료를 관리합니다.</EmptyNote>
      </div>
    );
  }

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)} className="flex flex-col min-w-0">
      <div className="sticky top-0 z-30 bg-background pt-1.5 sm:pt-3 pb-1.5 space-y-1.5">
        <div className="flex items-center gap-2 flex-wrap justify-between">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {myClasses.length > 1 ? (
              <Select value={cls.id} onValueChange={setClassId}>
                <SelectTrigger className="h-9 w-auto min-w-[170px] max-w-full text-sm font-black bg-white"><SelectValue /></SelectTrigger>
                <SelectContent>{myClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            ) : (
              <span className="text-sm sm:text-base font-black text-slate-900 truncate">{cls.name}</span>
            )}
            <span className="inline-flex items-center gap-1 text-xs text-slate-700 whitespace-nowrap"><Users className="w-3.5 h-3.5" />{classStudents.length}명</span>
            <span className="hidden sm:inline text-xs text-slate-600 truncate">담임 {cls.homeroomNames?.join(', ') || '-'} · {term.label}</span>
          </div>
          {headerExtra}
        </div>
        <TabsList className="grid grid-cols-7 w-full h-auto p-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <TabsTrigger key={t.value} value={t.value} className="flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 px-1 py-1.5 min-h-[44px] text-[11px] sm:text-xs lg:text-sm font-bold">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">{'short' in t ? t.short : t.label}</span>
                <span className="hidden sm:inline">{t.label}</span>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </div>

      <TabsContent value="attendance" className={PANEL}>
        <AttendanceTab term={term} cls={cls} students={classStudents} attendance={attendance} me={me.email} />
      </TabsContent>
      <TabsContent value="students" className={PANEL}>
        {tab === 'students' && <StudentsTab term={term} cls={cls} students={classStudents} me={me} canManage={canSeeAll} />}
      </TabsContent>
      <TabsContent value="album" className={PANEL}>
        <AlbumTab term={term} cls={cls} posts={posts.filter((p) => p.kind === 'photo')} me={me} />
      </TabsContent>
      <TabsContent value="materials" className={PANEL}>
        <MaterialsTab term={term} cls={cls} posts={posts.filter((p) => p.kind === 'material')} me={me} />
      </TabsContent>
      <TabsContent value="plan" className={PANEL}>
        <CurriculumPlanTab term={term} cls={cls} me={me} />
      </TabsContent>
      <TabsContent value="evaluation" className={PANEL}>
        <EvaluationTab term={term} cls={cls} students={classStudents} attendance={attendance} evaluation={evaluations.find((e) => e.id === cls.id) || null} />
      </TabsContent>
      <TabsContent value="budget" className={PANEL}>
        {tab === 'budget' && <HomeroomBudgetTab term={term} cls={cls} me={me} />}
      </TabsContent>
    </Tabs>
  );
}
