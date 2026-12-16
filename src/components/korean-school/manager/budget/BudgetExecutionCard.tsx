'use client';

import { BarChart3 } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatVnd } from '@/lib/inspection/inspectionRules';
import { categoryPlanned, executionRate, KS_BUDGET_KIND_LABELS, sumValues } from '@/lib/korean-school/budgetPlan';
import type { KoreanSchoolBudget, KoreanSchoolBudgetPlan, KoreanSchoolClass } from '@/lib/types/koreanSchool';
import { EmptyNote, SectionCard } from '../../shared/SectionCard';

function RateBar({ rate }: { rate: number }) {
  const over = rate > 100;
  return (
    <div className="flex items-center gap-1.5 justify-end">
      <div className="h-2 w-16 rounded-full bg-slate-200 overflow-hidden">
        <div className={`h-full ${over ? 'bg-[#B01E23]' : 'bg-primary'}`} style={{ width: `${Math.min(100, rate)}%` }} />
      </div>
      <span className={`tabular-nums ${over ? 'text-destructive font-bold' : ''}`}>{rate}%</span>
    </div>
  );
}

/** 집행 현황: 항목별 편성액·사용액·잔액 + 학급별 배분 항목 사용 현황 */
export function BudgetExecutionCard({ plan, classes, budgets, counts, spentCat, spentCls }: {
  plan: KoreanSchoolBudgetPlan;
  classes: KoreanSchoolClass[];
  budgets: Map<string, KoreanSchoolBudget>;
  counts: Record<string, number>;
  spentCat: Record<string, number>;
  spentCls: Record<string, Record<string, number>>;
}) {
  const confirmed = plan.status === 'confirmed';
  // 확정된 편성은 확정 시점 학생 수 기준
  const baseCounts = confirmed && plan.studentCounts ? plan.studentCounts : counts;
  const perClassCats = plan.categories.filter((c) => c.kind === 'per_class');
  const rows = plan.categories.map((c) => {
    const planned = categoryPlanned(c, baseCounts);
    const spent = spentCat[c.id] || 0;
    return { c, planned, spent, left: planned - spent };
  });
  const tPlanned = rows.reduce((s, r) => s + r.planned, 0);
  const tSpent = rows.reduce((s, r) => s + r.spent, 0);

  return (
    <div className="space-y-3">
      <SectionCard
        title="항목별 집행 현황"
        icon={<BarChart3 className="w-4 h-4" />}
        description={confirmed ? `예산 총액 ${formatVnd(plan.totalAmount)}동 · 사용액은 집행 내역과 담임이 상신한 검수조서 금액의 합입니다.` : '아직 편성을 확정하지 않았습니다. 아래 금액은 편성 중인 값입니다.'}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            ['예산 총액', `${formatVnd(plan.totalAmount)}동`, ''],
            ['편성액', `${formatVnd(tPlanned)}동`, ''],
            ['사용액', `${formatVnd(tSpent)}동`, ''],
            ['잔액', `${formatVnd(tPlanned - tSpent)}동`, tPlanned - tSpent < 0 ? 'text-destructive' : ''],
          ].map(([k, v, cls]) => (
            <div key={k} className="rounded-xl border border-slate-200 bg-slate-50 p-2 min-w-0">
              <div className="text-[11px] font-bold text-slate-600">{k}</div>
              <div className={`text-sm sm:text-base font-black truncate ${cls || 'text-slate-900'}`}>{v}</div>
            </div>
          ))}
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow className="bg-slate-100">
                <TableHead className="text-xs whitespace-nowrap">예산 항목</TableHead>
                <TableHead className="text-xs whitespace-nowrap">구분</TableHead>
                <TableHead className="text-xs whitespace-nowrap text-right">편성액</TableHead>
                <TableHead className="text-xs whitespace-nowrap text-right">사용액</TableHead>
                <TableHead className="text-xs whitespace-nowrap text-right">잔액</TableHead>
                <TableHead className="text-xs whitespace-nowrap text-right">집행률</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ c, planned, spent, left }) => (
                <TableRow key={c.id}>
                  <TableCell className="text-sm font-bold whitespace-nowrap">{c.name}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{KS_BUDGET_KIND_LABELS[c.kind]}{c.kind === 'per_class' ? ` (1인 ${formatVnd(c.perStudent)}동)` : ''}</TableCell>
                  <TableCell className="text-sm text-right tabular-nums whitespace-nowrap">{formatVnd(planned)}</TableCell>
                  <TableCell className="text-sm text-right tabular-nums whitespace-nowrap">{formatVnd(spent)}</TableCell>
                  <TableCell className={`text-sm font-bold text-right tabular-nums whitespace-nowrap ${left < 0 ? 'text-destructive' : ''}`}>{formatVnd(left)}</TableCell>
                  <TableCell className="text-xs"><RateBar rate={executionRate(spent, planned)} /></TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-slate-50">
                <TableCell colSpan={2} className="text-xs font-black">합계</TableCell>
                <TableCell className="text-sm font-black text-right tabular-nums whitespace-nowrap">{formatVnd(tPlanned)}</TableCell>
                <TableCell className="text-sm font-black text-right tabular-nums whitespace-nowrap">{formatVnd(tSpent)}</TableCell>
                <TableCell className="text-sm font-black text-right tabular-nums whitespace-nowrap">{formatVnd(tPlanned - tSpent)}</TableCell>
                <TableCell className="text-xs"><RateBar rate={executionRate(tSpent, tPlanned)} /></TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </SectionCard>

      <SectionCard title="학급별 배분 · 사용 현황" icon={<BarChart3 className="w-4 h-4" />} description="학급별 항목의 학급 배분액과 사용액(잔액)입니다.">
        {!perClassCats.length ? (
          <EmptyNote>학급별 항목이 없습니다. 편성에서 구분을 '학급별'로 정한 항목이 학생 수대로 학급에 배분됩니다.</EmptyNote>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <Table className="min-w-[720px]">
              <TableHeader>
                <TableRow className="bg-slate-100">
                  <TableHead className="text-xs whitespace-nowrap">학급</TableHead>
                  <TableHead className="text-xs whitespace-nowrap text-right">학생 수</TableHead>
                  {perClassCats.map((c) => <TableHead key={c.id} className="text-xs whitespace-nowrap text-right">{c.name}<br /><span className="font-normal">배분 / 사용 / 잔액</span></TableHead>)}
                  <TableHead className="text-xs whitespace-nowrap text-right">학급 잔액</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {classes.map((cls) => {
                  const alloc = budgets.get(cls.id)?.allocations || {};
                  const used = spentCls[cls.id] || {};
                  const totalLeft = perClassCats.reduce((s, c) => s + (alloc[c.id] || 0) - (used[c.id] || 0), 0);
                  return (
                    <TableRow key={cls.id}>
                      <TableCell className="text-xs font-bold whitespace-nowrap">{cls.name}<div className="font-normal text-slate-600">{cls.homeroomNames?.join(', ') || '담임 미배정'}</div></TableCell>
                      <TableCell className="text-xs text-right tabular-nums">{budgets.get(cls.id)?.studentCount ?? baseCounts[cls.id] ?? 0}명</TableCell>
                      {perClassCats.map((c) => {
                        const a = alloc[c.id] || 0;
                        const u = used[c.id] || 0;
                        return (
                          <TableCell key={c.id} className="text-xs text-right tabular-nums whitespace-nowrap">
                            {formatVnd(a)} / {formatVnd(u)} / <b className={a - u < 0 ? 'text-destructive' : ''}>{formatVnd(a - u)}</b>
                          </TableCell>
                        );
                      })}
                      <TableCell className={`text-xs font-black text-right tabular-nums whitespace-nowrap ${totalLeft < 0 ? 'text-destructive' : ''}`}>{formatVnd(totalLeft)}</TableCell>
                    </TableRow>
                  );
                })}
                <TableRow className="bg-slate-50">
                  <TableCell colSpan={2} className="text-xs font-black">합계</TableCell>
                  {perClassCats.map((c) => {
                    const a = classes.reduce((s, cls) => s + (budgets.get(cls.id)?.allocations?.[c.id] || 0), 0);
                    const u = classes.reduce((s, cls) => s + (spentCls[cls.id]?.[c.id] || 0), 0);
                    return <TableCell key={c.id} className="text-xs font-bold text-right tabular-nums whitespace-nowrap">{formatVnd(a)} / {formatVnd(u)} / {formatVnd(a - u)}</TableCell>;
                  })}
                  <TableCell className="text-xs font-black text-right tabular-nums whitespace-nowrap">
                    {formatVnd(classes.reduce((s, cls) => s + sumValues(budgets.get(cls.id)?.allocations) - perClassCats.reduce((x, c) => x + (spentCls[cls.id]?.[c.id] || 0), 0), 0))}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
