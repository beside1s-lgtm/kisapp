'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Gavel, Loader2, Lock, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { useTranslation } from '@/hooks/use-translation';
import { isStudentEmail, onMasterStudentsUpdate } from '@/lib/services/masterStudentService';
import { sendMessengerPopup } from '@/lib/services/messengerService';
import * as service from '@/lib/services/studentGuidanceService';
import { getUsersDirectory } from '@/lib/services/userService';
import type { ApprovalDraft } from '@/lib/student-guidance/drafts';
import { canUseGuidanceRecords, guidanceStudents, koreanDate, schoolYearOf, todayStr } from '@/lib/student-guidance/logic';
import { openPrint } from '@/lib/student-guidance/printHtml';
import type { CommitteeMember, GuidanceCase, GuidanceMeeting, PreventionItem, Semester } from '@/lib/student-guidance/types';
import type { OrgStructure } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { cn } from '@/lib/utils';
import { CasesPanel } from './CasesPanel';
import { CommitteePanel } from './CommitteePanel';
import { PreventionPanel } from './PreventionPanel';
import { selectClass } from './fields';

type View = 'prevention' | 'committee' | 'cases';
const VIEWS: { key: View; label: string; icon: React.ElementType; restricted?: boolean }[] = [
  { key: 'prevention', label: '학교폭력 예방교육', icon: ShieldCheck },
  { key: 'committee', label: '선도위원회', icon: Users, restricted: true },
  { key: 'cases', label: '사안·징계', icon: Gavel, restricted: true },
];

const Loading = () => (
  <div className="flex justify-center py-14" role="status" aria-label="불러오는 중">
    <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
  </div>
);
const LoadError = () => (
  <p className="rounded-xl border border-destructive/40 bg-red-50 px-4 py-8 text-center text-sm font-semibold text-destructive break-keep" role="alert">
    자료를 불러오지 못했습니다. 열람 권한이나 네트워크를 확인한 뒤 새로고침해 주세요.
  </p>
);

/** 3. 학생 생활지도 — 예방교육 계획, 선도위원회, 사안·징계 화면의 자료 구독과 저장 조율 */
export function StudentGuidanceTab({ org }: { org: Partial<OrgStructure> | null }) {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const thisYear = schoolYearOf(todayStr());
  const month = new Date().getMonth() + 1;

  const [view, setView] = useState<View>('prevention');
  const [year, setYear] = useState(thisYear);
  const [semester, setSemester] = useState<Semester>(month >= 3 && month <= 8 ? 1 : 2);
  const [items, setItems] = useState<PreventionItem[] | null>(null);
  const [members, setMembers] = useState<CommitteeMember[] | null>(null);
  const [meetings, setMeetings] = useState<GuidanceMeeting[] | null>(null);
  const [cases, setCases] = useState<GuidanceCase[] | null>(null);
  const [errors, setErrors] = useState({ plan: false, records: false });
  const [masters, setMasters] = useState<MasterStudent[]>([]);
  const [staff, setStaff] = useState<{ name: string; email: string }[]>([]);

  const allowed = canUseGuidanceRecords(user?.email, profile, org);
  const restrictedView = view !== 'prevention';
  const by: service.Actor = { email: user?.email || '', name: profile?.name || user?.displayName || '' };

  useEffect(() => {
    setItems(null);
    setErrors((e) => ({ ...e, plan: false }));
    return service.onPreventionItemsUpdate(year, setItems, () => setErrors((e) => ({ ...e, plan: true })));
  }, [year]);

  useEffect(() => {
    setMembers(null);
    setMeetings(null);
    setCases(null);
    setErrors((e) => ({ ...e, records: false }));
    if (!allowed) return;
    const fail = () => setErrors((e) => ({ ...e, records: true }));
    const stops = [service.onCommitteeUpdate(year, setMembers, fail), service.onMeetingsUpdate(year, setMeetings, fail), service.onCasesUpdate(year, setCases, fail)];
    return () => stops.forEach((stop) => stop());
  }, [year, allowed]);

  // 학생·교직원 명단은 필요한 화면을 열었을 때만 불러온다
  const needStudents = allowed && view === 'cases';
  useEffect(() => (needStudents ? onMasterStudentsUpdate(setMasters) : undefined), [needStudents]);
  const needStaff = allowed && view === 'committee';
  useEffect(() => {
    if (!needStaff) return;
    getUsersDirectory().then((users) =>
      setStaff(
        users
          .filter((u) => u.name && u.email && !isStudentEmail(u.email) && !['학부모', '학생', 'parent', 'student'].includes(String(u.role || '')))
          .map((u) => ({ name: u.name as string, email: u.email.toLowerCase() }))
          .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
      )
    );
  }, [needStaff]);
  const students = useMemo(() => guidanceStudents(masters), [masters]);

  /** 저장 공통 처리 — 성공하면 true */
  const run = async (job: () => Promise<unknown>, done: string) => {
    try {
      await job();
      toast({ title: done });
      return true;
    } catch (err) {
      console.error('[StudentGuidanceTab] save failed:', err);
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: '권한이나 네트워크를 확인한 뒤 다시 시도해 주세요.' });
      return false;
    }
  };

  const startDraft = (draft: ApprovalDraft) => {
    try {
      sessionStorage.setItem('pending_doc_draft', JSON.stringify(draft));
      router.push('/new');
    } catch (err) {
      console.error('[StudentGuidanceTab] draft failed:', err);
      toast({ variant: 'destructive', title: '기안 화면을 열지 못했습니다' });
    }
  };
  const print = (doc: { html: string }) => {
    if (!openPrint(doc)) toast({ variant: 'destructive', title: '인쇄 창이 막혔습니다', description: '브라우저에서 이 사이트의 팝업을 허용해 주세요.' });
  };

  const notify = async (m: GuidanceMeeting) => {
    try {
      // 위원은 사안 기록 열람 권한이 없을 수 있어 학생 정보와 링크 없이 일정만 알린다
      const sent = await sendMessengerPopup((members || []).map((x) => x.email), {
        title: `제${m.round}회 선도위원회 소집`,
        body: `일시: ${koreanDate(m.date)} ${m.time}\n장소: ${m.place}\n위원께서는 참석해 주시기 바랍니다.`,
        fromEmail: by.email,
        fromName: by.name,
        source: 'student_guidance',
      });
      toast({ title: `위원 ${sent}명에게 메신저 알림을 보냈습니다` });
      await service.markMeetingNoticeSent(m.id, by).catch((err) => console.error('[StudentGuidanceTab] notice stamp failed:', err));
    } catch (err) {
      console.error('[StudentGuidanceTab] notify failed:', err);
      toast({ variant: 'destructive', title: '알림을 보내지 못했습니다', description: '잠시 뒤 다시 시도해 주세요.' });
    }
  };

  const renderView = () => {
    if (!restrictedView) {
      if (errors.plan) return <LoadError />;
      if (!items) return <Loading />;
      return (
        <PreventionPanel
          year={year}
          semester={semester}
          items={items}
          newId={service.newItemId}
          onSemester={setSemester}
          onSave={(list) => run(() => service.savePreventionItems(year, list, by), '예방교육 계획을 저장했습니다')}
          onDelete={(i) => run(() => service.deletePreventionItem(year, i.id, by), '예방교육을 삭제했습니다')}
          onDraft={startDraft}
        />
      );
    }
    if (!allowed) {
      return (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-10 text-center">
          <Lock className="mx-auto h-6 w-6 text-slate-500" />
          <p className="text-sm font-bold text-slate-900">학생 징계 기록은 담당자만 볼 수 있습니다</p>
          <p className="text-sm text-slate-700 break-keep">교장, 교감, 조직도의 &lsquo;안전지도 담당자&rsquo;로 지정된 계정만 열 수 있습니다.</p>
        </div>
      );
    }
    if (errors.records) return <LoadError />;
    if (!members || !meetings || !cases) return <Loading />;
    return view === 'committee' ? (
      <CommitteePanel
        year={year}
        members={members}
        meetings={meetings}
        cases={cases}
        staff={staff}
        onSaveMembers={(list) => run(() => service.saveCommittee(year, list, by), '위원 구성을 저장했습니다')}
        onSaveMeeting={(id, input, caseIds, linkedIds) => run(() => service.saveMeeting(year, id, input, caseIds, linkedIds, by), '회의를 저장했습니다')}
        onNotify={notify}
        onDraft={startDraft}
        onPrint={print}
      />
    ) : (
      <CasesPanel
        year={year}
        cases={cases}
        meetings={meetings}
        students={students}
        onCreate={(list, input) => run(() => service.createCases(list, input, by), `사안 ${list.length}건을 접수했습니다`)}
        onSave={(id, patch) => run(() => service.updateCase(id, patch, by), patch.cancelledOn ? '등록을 취소했습니다' : '사안을 저장했습니다')}
        onPrint={print}
      />
    );
  };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-2xs sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900">{t('p.teacher.safety.8')}</h2>
          <p className="text-sm text-slate-600 break-keep">{t('p.teacher.safety.9')}</p>
        </div>
        <select className={`${selectClass} !w-32 shrink-0`} aria-label="학년도" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => (
            <option key={y} value={y}>{y}학년도</option>
          ))}
        </select>
      </div>
      <div className="flex overflow-x-auto overscroll-x-contain border-b border-slate-200 no-scrollbar" role="tablist">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={view === v.key}
            onClick={() => setView(v.key)}
            className={cn(
              'inline-flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm font-bold whitespace-nowrap sm:px-4',
              view === v.key ? 'border-primary text-primary' : 'border-transparent text-slate-600 hover:text-slate-900'
            )}
          >
            <v.icon className="h-4 w-4" />
            {v.label}
            {v.restricted && !allowed && <Lock className="h-3.5 w-3.5" aria-label="담당자 전용" />}
          </button>
        ))}
      </div>
      {renderView()}
    </section>
  );
}
