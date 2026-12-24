'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, Network, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonRow } from '@/components/ui/button-row';
import { useToast } from '@/hooks/use-toast';
import { fetchStaffDevSpent } from '@/lib/services/staffDevFinanceService';
import { subscribeStaffDevPlanReports, subscribeStaffDevPlans } from '@/lib/services/staffDevPlanService';
import { getUsersDirectory } from '@/lib/services/userService';
import { summarizeKind, type SpentMap } from '@/lib/staff-dev/distribution';
import { PLAN_KINDS, buildPlanDraft } from '@/lib/staff-dev/planDraft';
import type { StaffDevGroup, StaffDevKind } from '@/lib/types/staffDevelopment';
import type { StaffDevPlan, StaffDevPlanMap, StaffDevPlanReport, StaffDevPlanScope, StaffDevPlanText } from '@/lib/types/staffDevPlan';
import { BudgetOverview } from '../BudgetOverview';
import { KIND_META } from '../constants';
import { DistributeDialog } from './DistributeDialog';
import { KindCard } from './KindCard';
import { PlanDialog } from './PlanDialog';
import { PlanReportBadge } from './PlanReportBadge';

interface Props {
  groups: StaffDevGroup[];
  schoolYear: number;
  /** 조직도 연수 업무(연수/수업나눔 등) 담당자 이메일 */
  managerEmails: string[];
  me: { email: string; name: string };
  onAllocate: (group: StaffDevGroup) => void;
  onOpen: (group: StaffDevGroup) => void;
  /** 값이 바뀌면 사용액을 다시 불러온다 (관리·상세 창을 닫았을 때) */
  refreshKey: string;
}

/** 담당자 전용 [운영 관리] 탭 — 구분별 현황·운영 계획·예산 배분 */
export function ManagementPanel({ groups, schoolYear, managerEmails, me, onAllocate, onOpen, refreshKey }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [plans, setPlans] = useState<StaffDevPlanMap | null>(null);
  const [planFailed, setPlanFailed] = useState(false);
  const [reports, setReports] = useState<Partial<Record<StaffDevPlanScope, StaffDevPlanReport>>>({});
  const [spent, setSpent] = useState<SpentMap>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [distributeKind, setDistributeKind] = useState<StaffDevKind | null>(null);
  const [planKind, setPlanKind] = useState<StaffDevKind | null>(null);

  useEffect(() => {
    setPlans(null);
    setPlanFailed(false);
    setReports({});
    const stops = [subscribeStaffDevPlans(schoolYear, setPlans, () => setPlanFailed(true)), subscribeStaffDevPlanReports(schoolYear, setReports)];
    return () => stops.forEach((stop) => stop());
  }, [schoolYear]);

  useEffect(() => {
    let alive = true;
    groups
      .filter((g) => g.budget)
      .forEach((g) => {
        fetchStaffDevSpent(g.id)
          .catch(() => null)
          .then((v) => alive && setSpent((prev) => ({ ...prev, [g.id]: v })));
      });
    return () => {
      alive = false;
    };
  }, [groups, refreshKey]);

  useEffect(() => {
    if (managerEmails.length === 0) return;
    getUsersDirectory()
      .then((users) => setNames(Object.fromEntries(users.filter((u) => u.email).map((u) => [u.email.toLowerCase(), u.name || u.email]))))
      .catch(() => {});
  }, [managerEmails.length]);

  /** 방금 입력한 내용이 구독으로 돌아오기 전에도 계획서에 들어가게 한다 */
  const withText = (kind: StaffDevKind, text: StaffDevPlanText): StaffDevPlanMap => ({
    ...plans,
    [kind]: { budgetTotal: 0, currency: 'VND', ...plans?.[kind], ...text } as StaffDevPlan,
  });

  const preview = (scope: StaffDevPlanScope, map: StaffDevPlanMap) => {
    const w = window.open('', '_blank');
    if (!w) {
      toast({ variant: 'destructive', title: '새 창을 열지 못했습니다', description: '브라우저의 팝업 차단을 풀고 다시 눌러 주세요.' });
      return;
    }
    w.document.write(buildPlanDraft(scope, schoolYear, groups, map).planHtml);
    w.document.close();
  };

  const report = (scope: StaffDevPlanScope, map: StaffDevPlanMap) => {
    sessionStorage.setItem('pending_doc_draft', JSON.stringify(buildPlanDraft(scope, schoolYear, groups, map).draft));
    router.push('/new');
  };

  const missing = PLAN_KINDS.filter((k) => !plans?.[k]?.purpose.trim() || !plans?.[k]?.operation.trim());

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-lg border bg-slate-50 px-3 py-2">
        <Network className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
        <p className="break-keep text-sm text-slate-700">
          <span className="font-semibold">업무 담당</span> {managerEmails.length > 0 ? managerEmails.map((e) => names[e] || e).join(', ') : '지정되지 않음'}
          <span className="block text-xs text-slate-600">[설정 &gt; 조직도 &gt; 업무 담당 설정]에서 &lsquo;연수&rsquo;가 들어간 업무(예: 연수/수업나눔)에 배정된 교원이 담당합니다.</span>
        </p>
      </div>

      {planFailed && (
        <p role="alert" className="break-keep rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          운영 계획과 예산 총액을 불러오지 못했습니다. 새로고침해도 같으면 관리자에게 알려 주세요.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {PLAN_KINDS.map((k) => (
          <KindCard
            key={k}
            kind={k}
            summary={summarizeKind(groups, k, plans?.[k], spent)}
            plan={plans?.[k]}
            report={reports[k]}
            disabled={!plans || planFailed}
            onDistribute={() => setDistributeKind(k)}
            onPlan={() => setPlanKind(k)}
          />
        ))}
      </div>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-2xs md:flex-row md:items-center" aria-label="종합 운영 계획">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 md:justify-start">
            <h2 className="text-base font-bold text-slate-900">종합 운영 계획</h2>
            {reports.all && <PlanReportBadge report={reports.all} written />}
          </div>
          <p className="break-keep text-sm text-slate-600">
            {missing.length ? `${missing.map((k) => KIND_META[k].label).join(', ')} 계획의 목적과 운영 내용을 먼저 써 주세요.` : '세 계획을 계획서 하나로 묶어 결재를 올립니다.'}
          </p>
        </div>
        <ButtonRow className="md:w-auto [&>button]:flex-1">
          <Button variant="outline" disabled={!plans} onClick={() => preview('all', plans || {})}>
            <Eye className="h-4 w-4" /> 미리보기
          </Button>
          <Button disabled={!plans || missing.length > 0} onClick={() => report('all', plans || {})}>
            <Send className="h-4 w-4" /> 결재 올리기
          </Button>
        </ButtonRow>
      </section>

      <BudgetOverview groups={groups} schoolYear={schoolYear} spent={spent} onAllocate={onAllocate} onOpen={onOpen} />

      <DistributeDialog
        kind={distributeKind}
        groups={groups.filter((g) => g.kind === distributeKind)}
        plan={distributeKind ? plans?.[distributeKind] : undefined}
        spent={spent}
        schoolYear={schoolYear}
        me={me}
        onOpenChange={(o) => !o && setDistributeKind(null)}
      />
      <PlanDialog
        kind={planKind}
        plan={planKind ? plans?.[planKind] : undefined}
        schoolYear={schoolYear}
        me={me}
        onOpenChange={(o) => !o && setPlanKind(null)}
        onPreview={(k, text) => preview(k, withText(k, text))}
        onReport={(k, text) => report(k, withText(k, text))}
      />
    </div>
  );
}
