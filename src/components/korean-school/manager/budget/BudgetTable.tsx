'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatVnd } from '@/lib/inspection/inspectionRules';
import { sumValues } from '@/lib/korean-school/budgetPlan';
import { getBudgetStatus, KS_BUDGET_STATUS_LABELS, KS_BUDGET_STATUS_STYLES } from '@/lib/korean-school/budget';
import { formatDateTime, formatYmdShort } from '@/lib/korean-school/format';
import type { KoreanSchoolBudget, KoreanSchoolClass } from '@/lib/types/koreanSchool';
import { BudgetFileList, BudgetInspectionDocList } from '../../shared/BudgetFileList';

/** 학급별 예산 · 제출 현황 표 (선택 → 일괄 요청·확인·다운로드) */
export function BudgetTable({ classes, budgets, spentCls, selected, onSelect }: {
  classes: KoreanSchoolClass[];
  budgets: Map<string, KoreanSchoolBudget>;
  spentCls: Record<string, Record<string, number>>;
  selected: Set<string>;
  onSelect: (ids: string[], on: boolean) => void;
}) {
  const allOn = classes.length > 0 && classes.every((c) => selected.has(c.id));

  return (
    <div className="overflow-x-auto border border-slate-200 rounded-xl">
      <Table className="min-w-[980px]">
        <TableHeader>
          <TableRow className="bg-slate-100">
            <TableHead className="w-10">
              <Checkbox checked={allOn} onCheckedChange={(v) => onSelect(classes.map((c) => c.id), !!v)} aria-label="전체 선택" />
            </TableHead>
            <TableHead className="text-xs whitespace-nowrap">학급 · 담임</TableHead>
            <TableHead className="text-xs whitespace-nowrap text-right">학생 · 배분액(동)</TableHead>
            <TableHead className="text-xs whitespace-nowrap">상태</TableHead>
            <TableHead className="text-xs whitespace-nowrap">영수증</TableHead>
            <TableHead className="text-xs whitespace-nowrap">검수조서</TableHead>
            <TableHead className="text-xs whitespace-nowrap text-right">사용액 · 잔액</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {classes.map((c) => {
            const b = budgets.get(c.id);
            const status = getBudgetStatus(b);
            const spent = sumValues(spentCls[c.id]);
            const amount = b?.amount || 0;
            return (
              <TableRow key={c.id} className={selected.has(c.id) ? 'bg-primary/5' : ''}>
                <TableCell>
                  <Checkbox checked={selected.has(c.id)} onCheckedChange={(v) => onSelect([c.id], !!v)} aria-label={`${c.name} 선택`} />
                </TableCell>
                <TableCell className="text-xs">
                  <div className="font-bold whitespace-nowrap">{c.name}</div>
                  <div className="text-slate-600 break-keep">{c.homeroomNames?.join(', ') || <span className="text-destructive font-bold">담임 미배정</span>}</div>
                </TableCell>
                <TableCell className="text-xs text-right whitespace-nowrap tabular-nums">
                  <div className="text-slate-600">{b?.studentCount ?? 0}명</div>
                  <div className="font-bold">{formatVnd(amount)}</div>
                </TableCell>
                <TableCell className="text-xs">
                  <span className={`inline-block text-[11px] font-bold rounded-md border px-1.5 py-0.5 whitespace-nowrap ${KS_BUDGET_STATUS_STYLES[status]}`}>{KS_BUDGET_STATUS_LABELS[status]}</span>
                  {b?.requestedAt && status !== 'confirmed' && (
                    <div className="mt-0.5 text-[11px] text-slate-600 whitespace-nowrap">요청 {formatDateTime(b.requestedAt)}{b.dueDate ? ` · 기한 ${formatYmdShort(b.dueDate)}` : ''}</div>
                  )}
                  {b?.confirmedAt && <div className="mt-0.5 text-[11px] text-slate-600 whitespace-nowrap">{b.confirmedByName || ''} {formatDateTime(b.confirmedAt)}</div>}
                </TableCell>
                <TableCell className="max-w-[220px]"><BudgetFileList files={b?.receipts || []} compact /></TableCell>
                <TableCell className="max-w-[240px] space-y-0.5">
                  <BudgetInspectionDocList docs={b?.inspectionDocs || []} compact />
                  {(b?.inspections.length || !b?.inspectionDocs.length) ? <BudgetFileList files={b?.inspections || []} compact /> : null}
                </TableCell>
                <TableCell className="text-xs text-right whitespace-nowrap">
                  <div>{formatVnd(spent)}동</div>
                  <div className={`font-bold ${amount - spent < 0 ? 'text-destructive' : 'text-slate-800'}`}>{amount ? `${formatVnd(amount - spent)}동` : '-'}</div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
