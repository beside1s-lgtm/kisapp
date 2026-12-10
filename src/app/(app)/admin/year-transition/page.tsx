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
import { useYearTransitionOrg } from '@/hooks/use-year-transition-org';
import { buildOrgChecklist } from '@/lib/year-transition/orgChecklist';
import { useYearTransitionRun } from '@/hooks/use-year-transition-run';
import { TransitionRunDialog } from '@/components/year-transition/run/TransitionRunDialog';
import { RestoreDialog } from '@/components/year-transition/run/RestoreDialog';
import { TransitionStatusBanner } from '@/components/year-transition/run/TransitionStatusBanner';
import { isStayingGrade } from '@/lib/year-transition/placement';

type TabKey = 'checklist' | 'homeroom' | 'students' | 'org' | 'links';
const lc = (e?: string | null) => (e || '').trim().toLowerCase();

/**
 * 학년도 전환 준비 (/admin/year-transition)
 * 차년도 학급·담임·학생 진급·반편성·조직도를 초안으로 준비하고, 업무분장표·시설 매핑과 함께 점검한다.
 * 준비 중에는 현재 학년도 데이터를 읽기만 하고, [학년도 전환]을 실행해야 실제 데이터가 바뀐다.
 */
export default function YearTransitionPage() {
  const t = useYearTransition();
  const [tab, setTab] = useState<TabKey>('checklist');
  const [homeroomDirty, setHomeroomDirty] = useState(false);
  const [orgDirty, setOrgDirty] = useState(false);
  const o = useYearTransitionOrg(t.sourceYear, t.targetYear, t.userEmail);
  const r = useYearTransitionRun(t.sourceYear, t.targetYear, t.userEmail);
  const [runOpen, setRunOpen] = useState(false);
  const [restoreWhich, setRestoreWhich] = useState<'last' | 'next' | null>(null);
  const restoreRun = restoreWhich === 'last' ? r.lastRun : restoreWhich === 'next' ? r.nextRun : null;

  const facultyEmails = useMemo(() => new Set(t.faculty.map((u) => lc(u.email)).filter(Boolean)), [t.faculty]);
  const leaving = useMemo(() => new Set((t.org?.returningTeacherEmails || []).map(lc).filter(Boolean)), [t.org]);

  const checklist = useMemo(() => {
    if (!t.draft) return [];
    return [
      ...buildChecklist(t.draft, t.rows, t.nameOf),
      ...buildOrgChecklist({
        orgDraft: o.orgDraft,
        currentOrg: t.org,
        homeroom: t.draft,
        roster: o.roster,
        facilities: o.facilities,
        facultyEmails,
        nameOf: t.nameOf,
      }),
    ];
  }, [t.draft, t.rows, t.nameOf, t.org, o.orgDraft, o.roster, o.facilities, facultyEmails]);
  const summary = useMemo(() => checklistSummary(checklist), [checklist]);

  const anyDirty = homeroomDirty || orgDirty || t.rowsDirty;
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
    if (!t.canRun) out.push('전환 실행은 관리자·시스템 설정 담당자만 할 수 있습니다.');
    if (anyDirty) out.push('저장하지 않은 수정이 있습니다. 각 탭에서 [저장]한 뒤 실행하세요.');
    if (t.studentsLoading) out.push('학생 명단을 불러오는 중입니다.');
    const unsaved = t.rows.filter((x) => x.isUnsaved).length;
    if (unsaved) out.push(`진급·반편성 초안에 저장되지 않은 학생이 ${unsaved}명 있습니다. [학생 진급·반편성] 탭에서 확인 후 [저장]하세요.`);
    if (!resuming && summary.error > 0) out.push(`점검표 오류 ${summary.error}건을 먼저 해결하세요.`);
    if (r.nextRun?.status === 'completed') out.push(`${t.targetYear}학년도 전환은 이미 완료되었습니다.`);
    if (r.nextRun?.status === 'restore_failed' || r.nextRun?.status === 'restoring') out.push('전환 되돌리기가 끝나지 않았습니다. 위 안내의 [다시 되돌리기]를 먼저 마쳐 주세요.');
    return out;
  }, [t.canRun, anyDirty, t.studentsLoading, t.rows, resuming, summary.error, r.nextRun?.status, t.targetYear]);

  const runSummary = useMemo(() => {
    const staying = t.rows.filter((x) => isStayingGrade(x.toGrade)).length;
    const grad = t.rows.filter((x) => x.toGrade === '졸업').length;
    const out = t.rows.filter((x) => x.toGrade === '전출').length;
    return [
      `학생 ${t.rows.length}명: 진급·재학 ${staying}명 · 졸업 ${grad}명 · 전출 ${out}명`,
      `조직도: ${o.orgDraft ? '저장된 조직도 초안' : '조직도 초안 없음 → 올해 조직도(담임 제외) 유지'} + 학급·담임 초안`,
      '시설: 차년도 매핑 반영, 교실 담당은 담임 초안·특별실 담당은 교과전담 초안 기준 (직접 지정 우선)',
      `시스템 학년도 ${t.targetYear}학년도로 변경 (학사일정은 1년 옮긴 초안, 방과후 학년도도 변경)`,
      '확인 필요 항목은 실행을 막지 않습니다. 점검표를 한 번 더 확인하세요.',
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
        <p className="font-bold">접근 권한이 없습니다.</p>
        <p className="text-sm text-slate-600 break-keep">학년도 전환 준비는 관리자, 시스템 설정 담당자, 교무부장만 사용할 수 있습니다.</p>
      </div>
    );
  } else if (!t.draft || !t.sourceYear || !t.targetYear) {
    body = <p className="py-16 text-center text-sm text-destructive">{t.loadError || '학년도 정보를 불러오지 못했습니다.'}</p>;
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
                ? `실행 전 확인할 것 ${blockers.length}건 — 버튼을 눌러 확인하세요.`
                : '준비 완료. 버튼을 눌러 최종 확인 후 실행합니다.'
            }
            onOpenRun={() => setRunOpen(true)}
          />
        </div>
        <div className="sticky top-0 z-30 bg-background pt-1.5 sm:pt-2 pb-2">
          <TabsList className="w-full justify-start overflow-x-auto overscroll-x-contain no-scrollbar h-auto">
            <TabsTrigger value="checklist" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              점검표
              {summary.error > 0 && <span className="ml-1 rounded-full bg-destructive text-white text-[10px] px-1.5">{summary.error}</span>}
            </TabsTrigger>
            <TabsTrigger value="homeroom" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              학급·담임{homeroomDirty && ' •'}
            </TabsTrigger>
            <TabsTrigger value="students" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              학생 진급·반편성{t.rowsDirty && ' •'}
            </TabsTrigger>
            <TabsTrigger value="org" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              조직도{orgDirty && ' •'}
            </TabsTrigger>
            <TabsTrigger value="links" className="min-h-[40px] text-xs sm:text-sm font-bold whitespace-nowrap">
              업무분장표·시설
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="checklist" className="m-0 data-[state=inactive]:hidden">
          <TransitionChecklist items={checklist} onGoTab={(k) => setTab(k as TabKey)} />
        </TabsContent>
        {/* 편집 중 상태 보존을 위해 비활성 탭도 마운트 유지 */}
        <TabsContent value="homeroom" forceMount className="m-0 data-[state=inactive]:hidden">
          <HomeroomDraftTab
            draft={t.draft}
            org={t.org}
            orgDraft={o.orgDraft}
            facilities={o.facilities}
            leaving={leaving}
            faculty={t.faculty}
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
            faculty={t.faculty}
            nameOf={t.nameOf}
            onSave={o.saveOrg}
            onDirtyChange={onOrgDirty}
          />
        </TabsContent>
        <TabsContent value="links" className="m-0 data-[state=inactive]:hidden">
          <LinksTab
            roster={o.roster}
            facilities={o.facilities}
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
