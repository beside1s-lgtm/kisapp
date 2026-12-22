'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { MainLayout } from '@/components/layout/main-layout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useYearTransition } from '@/hooks/use-year-transition';
import { buildChecklist, checklistSummary } from '@/lib/year-transition/checklist';
import { YearTransitionHeader } from '@/components/year-transition/YearTransitionHeader';
import { TransitionChecklist } from '@/components/year-transition/TransitionChecklist';
import { HomeroomDraftTab } from '@/components/year-transition/HomeroomDraftTab';
import { StudentPlacementTab } from '@/components/year-transition/student-placement/StudentPlacementTab';
import { OrgDraftTab } from '@/components/year-transition/org-draft/OrgDraftTab';
import { LinksTab } from '@/components/year-transition/LinksTab';
import { FloorPlanTab } from '@/components/year-transition/floor-plan/FloorPlanTab';
import { classKeysOf } from '@/lib/year-transition/checklist';
import { overlayRooms, planRooms, roomChecklistItem } from '@/lib/year-transition/roomLayout';
import { StaffMovesTab } from '@/components/year-transition/staff-moves/StaffMovesTab';
import { onNewTeachersUpdate, type NewTeacher } from '@/lib/services/yearTransitionStaffService';
import type { UserProfile } from '@/lib/types';
import { useYearTransitionOrg } from '@/hooks/use-year-transition-org';
import { buildOrgChecklist } from '@/lib/year-transition/orgChecklist';
import { useYearTransitionRun } from '@/hooks/use-year-transition-run';
import { TransitionRunDialog } from '@/components/year-transition/run/TransitionRunDialog';
import { RestoreDialog } from '@/components/year-transition/run/RestoreDialog';
import { TransitionStatusBanner } from '@/components/year-transition/run/TransitionStatusBanner';
import { isStayingGrade } from '@/lib/year-transition/placement';
import { useTranslation } from '@/hooks/use-translation';
import i18n from '@/lib/i18n';

type TabKey = 'checklist' | 'staff' | 'homeroom' | 'students' | 'org' | 'rooms' | 'links';
const lc = (e?: string | null) => (e || '').trim().toLowerCase();

/**
 * 학년도 전환 준비 (/admin/year-transition)
 * 차년도 학급·담임·학생 진급·반편성·조직도를 초안으로 준비하고, 업무분장표·시설 매핑과 함께 점검한다.
 * 준비 중에는 현재 학년도 데이터를 읽기만 하고, [학년도 전환]을 실행해야 실제 데이터가 바뀐다.
 */
export default function YearTransitionPage() {
  useTranslation();
  const t = useYearTransition();
  const [tab, setTab] = useState<TabKey>('checklist');
  const [homeroomDirty, setHomeroomDirty] = useState(false);
  const [orgDirty, setOrgDirty] = useState(false);
  const [roomsDirty, setRoomsDirty] = useState(false);
  const o = useYearTransitionOrg(t.sourceYear, t.targetYear, t.userEmail);
  const r = useYearTransitionRun(t.sourceYear, t.targetYear, t.userEmail);
  const [runOpen, setRunOpen] = useState(false);
  const [restoreWhich, setRestoreWhich] = useState<'last' | 'next' | null>(null);
  const restoreRun = restoreWhich === 'last' ? r.lastRun : restoreWhich === 'next' ? r.nextRun : null;

  const leaving = useMemo(() => new Set((t.org?.returningTeacherEmails || []).map(lc).filter(Boolean)), [t.org]);

  // 교원 이동: 신임 교원 명단 (차년도 초안 배정 후보에 추가, 귀임 교원은 후보에서 제외)
  const [newTeachers, setNewTeachers] = useState<NewTeacher[]>([]);
  useEffect(() => {
    if (!t.targetYear) return;
    return onNewTeachersUpdate(t.targetYear, setNewTeachers);
  }, [t.targetYear]);
  const nextFaculty = useMemo<UserProfile[]>(() => {
    // 신임 교원은 시스템 계정이 등록된 뒤에도 (신임) 표시를 유지한다
    const incoming = new Set(newTeachers.map((n) => n.email));
    const base = t.faculty
      .filter((u) => !leaving.has(lc(u.email)))
      .map((u) => (incoming.has(lc(u.email)) ? { ...u, name: `${u.name} (신임)` } : u));
    const have = new Set(base.map((u) => lc(u.email)));
    const added = newTeachers
      .filter((n) => !have.has(n.email))
      .map((n) => ({ uid: `new:${n.email}`, email: n.email, name: `${n.name} (신임)`, role: n.role || '교사' }) as UserProfile);
    return [...base, ...added];
  }, [t.faculty, leaving, newTeachers]);
  // 점검표: 신임 교원 이메일도 "알려진 교직원"으로 취급
  const facultyEmails = useMemo(
    () => new Set([...t.faculty.map((u) => lc(u.email)), ...newTeachers.map((n) => n.email)].filter(Boolean)),
    [t.faculty, newTeachers],
  );
  const nextNameOf = useCallback(
    (email: string) => {
      const n = newTeachers.find((x) => x.email === lc(email));
      return n ? `${n.name} (신임)` : t.nameOf(email);
    },
    [newTeachers, t.nameOf],
  );

  // 저장된 교실 배치를 시설 목록에 덧씌워 차년도 담당·점검에 함께 쓴다
  const nextFacilities = useMemo(() => {
    const classes = t.draft ? classKeysOf(t.draft) : [];
    if (!o.facilities || !o.roomLayout || classes.length === 0) return o.facilities;
    return overlayRooms(o.facilities, planRooms(o.facilities, o.roomLayout, classes));
  }, [o.facilities, o.roomLayout, t.draft]);

  const checklist = useMemo(() => {
    if (!t.draft) return [];
    return [
      ...buildChecklist(t.draft, t.rows, t.nameOf),
      ...buildOrgChecklist({
        orgDraft: o.orgDraft,
        currentOrg: t.org,
        homeroom: t.draft,
        roster: o.roster,
        facilities: nextFacilities,
        facultyEmails,
        nameOf: t.nameOf,
      }),
      roomChecklistItem(o.roomLayout, o.roomLayoutState === 'ready', classKeysOf(t.draft)),
    ];
  }, [t.draft, t.rows, t.nameOf, t.org, o.orgDraft, o.roster, nextFacilities, o.roomLayout, o.roomLayoutState, facultyEmails]);
  const summary = useMemo(() => checklistSummary(checklist), [checklist]);

  const anyDirty = homeroomDirty || orgDirty || roomsDirty || t.rowsDirty;
  useEffect(() => {
    if (!anyDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [anyDirty]);

  // 전환 실행을 막는 사유 (이어서 실행할 때는 점검표 오류를 막지 않음 — 이미 일부 반영되어 점검 결과가 달라질 수 있음)
  const resuming = !!r.nextRun && (r.nextRun.status === 'failed' || r.nextRun.status === 'running');
  const blockers = useMemo(() => {
    const out: string[] = [];
    if (!t.canRun) out.push(i18n.t('p.admin.year_transition.1'));
    if (anyDirty) out.push(i18n.t('p.admin.year_transition.2'));
    if (t.studentsLoading) out.push(i18n.t('p.admin.year_transition.3'));
    const unsaved = t.rows.filter((x) => x.isUnsaved).length;
    if (unsaved) out.push(i18n.t('p.admin.year_transition.4', { unsaved }));
    if (!resuming && summary.error > 0) out.push(i18n.t('p.admin.year_transition.5', { error: summary.error }));
    if (r.nextRun?.status === 'completed') out.push(i18n.t('p.admin.year_transition.6', { targetYear: t.targetYear }));
    if (r.nextRun?.status === 'restore_failed' || r.nextRun?.status === 'restoring') out.push(i18n.t('p.admin.year_transition.7'));
    return out;
  }, [t.canRun, anyDirty, t.studentsLoading, t.rows, resuming, summary.error, r.nextRun?.status, t.targetYear]);

  const runSummary = useMemo(() => {
    const staying = t.rows.filter((x) => isStayingGrade(x.toGrade)).length;
    const grad = t.rows.filter((x) => x.toGrade === '졸업').length;
    const out = t.rows.filter((x) => x.toGrade === '전출').length;
    return [
      i18n.t('p.admin.year_transition.8', { length: t.rows.length, staying, grad, out }),
      `조직도: ${o.orgDraft ? i18n.t('p.admin.year_transition.9') : i18n.t('p.admin.year_transition.10')} + 학급·담임 초안`,
      i18n.t('p.admin.year_transition.11'),
      i18n.t('p.admin.year_transition.12', { targetYear: t.targetYear }),
      i18n.t('p.admin.year_transition.13'),
    ];
  }, [t.rows, o.orgDraft, t.targetYear]);

  const doRun = useCallback(async () => {
    if (!t.draft || !t.sourceYear || !t.targetYear) return;
    await r.run({
      sourceYear: t.sourceYear,
      targetYear: t.targetYear,
      homeroom: t.draft,
      orgDraft: o.orgDraft,
      nameOf: t.nameOf,
    });
  }, [r, t.draft, t.sourceYear, t.targetYear, t.nameOf, o.orgDraft]);

  // 실행·복원 중에는 페이지를 떠나지 않도록
  useEffect(() => {
    if (!r.busy) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [r.busy]);

  const onHomeroomDirty = useCallback((d: boolean) => setHomeroomDirty(d), []);
  const onRoomsDirty = useCallback((d: boolean) => setRoomsDirty(d), []);
  const onOrgDirty = useCallback((d: boolean) => setOrgDirty(d), []);

  let body: React.ReactNode;
  if (t.loading) {
    body = (
      <div className="flex justify-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  } else if (!t.canManage) {
    body = (
      <div className="max-w-md mx-auto mt-16 rounded-xl border bg-card p-6 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-destructive mx-auto" />
        <p className="font-bold">{i18n.t('p.admin.year_transition.14')}</p>
        <p className="text-sm text-slate-600 break-keep">{i18n.t('p.admin.year_transition.15')}</p>
      </div>
    );
  } else if (!t.draft || !t.sourceYear || !t.targetYear) {
    body = <p className="py-16 text-center text-sm text-destructive">{t.loadError || i18n.t('p.admin.year_transition.16')}</p>;
  } else {
    body = (
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} className="w-full">
        <div className="pt-1.5 sm:pt-3 space-y-2">
          <TransitionStatusBanner
            nextRun={r.nextRun}
            lastRun={r.lastRun}
            lastHasSnapshot={r.lastHasSnapshot}
            isAdmin={t.canRun}
            nameOf={t.nameOf}
            onOpenRun={() => setRunOpen(true)}
            onOpenRestore={setRestoreWhich}
          />
          <YearTransitionHeader
            sourceYear={t.sourceYear}
            targetYear={t.targetYear}
            summary={summary}
            canRun={t.canRun}
            runHint={
              blockers.length
                ? i18n.t('p.admin.year_transition.17', { length: blockers.length })
                : i18n.t('p.admin.year_transition.18')
            }
            onOpenRun={() => setRunOpen(true)}
          />
        </div>
        <div className="sticky top-0 z-30 bg-background pt-1.5 sm:pt-2 pb-2">
          <TabsList className="w-full justify-start overflow-x-auto overscroll-x-contain no-scrollbar h-auto">
            <TabsTrigger value="checklist" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              {i18n.t('p.admin.year_transition.19')}
              {summary.error > 0 && <span className="ml-1 rounded-full bg-destructive text-white text-[10px] px-1.5">{summary.error}</span>}
            </TabsTrigger>
            <TabsTrigger value="staff" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              교원 이동
            </TabsTrigger>
            <TabsTrigger value="homeroom" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              {i18n.t('p.admin.year_transition.20', { v: homeroomDirty ? ' •' : '' })}
            </TabsTrigger>
            <TabsTrigger value="students" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              {i18n.t('p.admin.year_transition.21', { v: t.rowsDirty ? ' •' : '' })}
            </TabsTrigger>
            <TabsTrigger value="org" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              {i18n.t('p.admin.year_transition.22', { v: orgDirty ? ' •' : '' })}
            </TabsTrigger>
            <TabsTrigger value="rooms" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              교실 배치{roomsDirty ? ' •' : ''}
            </TabsTrigger>
            <TabsTrigger value="links" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              {i18n.t('p.admin.year_transition.23')}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="checklist" className="m-0 data-[state=inactive]:hidden">
          <TransitionChecklist items={checklist} onGoTab={(k) => setTab(k as TabKey)} />
        </TabsContent>
        <TabsContent value="staff" className="m-0 data-[state=inactive]:hidden">
          <StaffMovesTab
            targetYear={t.targetYear}
            currentOrg={t.org}
            faculty={t.faculty}
            newTeachers={newTeachers}
            onAccountsChanged={t.reloadUsers}
            userEmail={t.userEmail}
            canEdit={t.canManage}
          />
        </TabsContent>
        {/* 편집 중 상태 보존을 위해 비활성 탭도 마운트 유지 */}
        <TabsContent value="homeroom" forceMount className="m-0 data-[state=inactive]:hidden">
          <HomeroomDraftTab
            draft={t.draft}
            org={t.org}
            orgDraft={o.orgDraft}
            facilities={nextFacilities}
            leaving={leaving}
            faculty={nextFaculty}
            rows={t.rows}
            userEmail={t.userEmail}
            onDirtyChange={onHomeroomDirty}
          />
        </TabsContent>
        <TabsContent value="students" forceMount className="m-0 data-[state=inactive]:hidden">
          <StudentPlacementTab
            targetYear={t.targetYear}
            rows={t.rows}
            setRows={t.setRows}
            classCounts={t.draft.classCounts}
            dirty={t.rowsDirty}
            loading={t.studentsLoading}
            onSave={t.saveRows}
            onReload={t.reloadStudents}
          />
        </TabsContent>
        <TabsContent value="org" forceMount className="m-0 data-[state=inactive]:hidden">
          <OrgDraftTab
            targetYear={t.targetYear}
            currentOrg={t.org}
            orgDraft={o.orgDraft}
            loaded={o.orgDraftLoaded}
            roster={o.roster}
            faculty={nextFaculty}
            nameOf={nextNameOf}
            onSave={o.saveOrg}
            onDirtyChange={onOrgDirty}
          />
        </TabsContent>
        <TabsContent value="rooms" forceMount className="m-0 data-[state=inactive]:hidden">
          <FloorPlanTab
            sourceYear={t.sourceYear}
            targetYear={t.targetYear}
            facilities={o.facilities}
            layout={o.roomLayout}
            layoutState={o.roomLayoutState}
            prevRooms={o.prevRooms}
            homeroom={t.draft}
            currentOrg={t.org}
            nameOf={t.nameOf}
            userEmail={t.userEmail}
            onDirtyChange={onRoomsDirty}
          />
        </TabsContent>
        <TabsContent value="links" className="m-0 data-[state=inactive]:hidden">
          <LinksTab
            roster={o.roster}
            facilities={nextFacilities}
            homeroom={t.draft}
            currentOrg={t.org}
            orgDraft={o.orgDraft}
            leaving={leaving}
            nameOf={t.nameOf}
            onReload={o.reloadLinks}
          />
        </TabsContent>

        <TransitionRunDialog
          open={runOpen}
          onOpenChange={(v) => {
            setRunOpen(v);
            if (!v) r.setError(null);
          }}
          sourceYear={t.sourceYear}
          targetYear={t.targetYear}
          blockers={blockers}
          summaryLines={runSummary}
          run={r.nextRun}
          busy={r.busy === 'run'}
          progress={r.progress}
          error={r.error}
          onRun={doRun}
        />
        {restoreRun && (
          <RestoreDialog
            open
            onOpenChange={(v) => {
              if (v) return;
              setRestoreWhich(null);
              r.setError(null);
            }}
            run={restoreRun}
            busy={r.busy === 'restore'}
            progress={r.progress}
            error={r.error}
            onRestore={() => r.restore(restoreRun.targetYear)}
          />
        )}
      </Tabs>
    );
  }

  return (
    <MainLayout contentClassName="px-1.5 sm:px-3 pb-1.5 sm:pb-3 pt-0">
      <div className="w-full max-w-7xl mx-auto overflow-x-hidden">{body}</div>
    </MainLayout>
  );
}
