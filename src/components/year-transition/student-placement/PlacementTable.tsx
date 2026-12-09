'use client';

import { memo } from 'react';
import { cn } from '@/lib/utils';
import { isStayingGrade } from '@/lib/year-transition/placement';
import { TRANSITION_GRADES } from '@/lib/year-transition/types';
import type { PlacementRow, TransitionGrade } from '@/lib/year-transition/types';

type Props = {
  rows: PlacementRow[];
  classCounts: { [grade: string]: number };
  dupNumKeys: Set<string>;
  selected: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[], checked: boolean) => void;
  onChange: (id: string, patch: Partial<Pick<PlacementRow, 'toGrade' | 'toClass' | 'toNum'>>) => void;
};

const selectCls = 'h-9 rounded-md border border-slate-300 bg-white px-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const Row = memo(function Row({
  r,
  maxClass,
  dupNum,
  checked,
  onToggle,
  onChange,
}: {
  r: PlacementRow;
  maxClass: number;
  dupNum: boolean;
  checked: boolean;
  onToggle: (id: string) => void;
  onChange: Props['onChange'];
}) {
  const staying = isStayingGrade(r.toGrade);
  const outOfRange = staying && !!r.toClass && maxClass > 0 && Number(r.toClass) > maxClass;
  const classOptions = Array.from({ length: Math.max(maxClass, 1) }, (_, i) => String(i + 1));
  if (r.toClass && !classOptions.includes(r.toClass)) classOptions.push(r.toClass);
  const gradeJump = staying && Number(r.toGrade) !== Number(r.fromGrade) + 1;

  return (
    <tr className={cn('border-b last:border-0', checked && 'bg-blue-50/60')}>
      <td className="px-2 py-1 text-center">
        <input
          type="checkbox"
          className="w-4 h-4 align-middle"
          checked={checked}
          onChange={() => onToggle(r.studentId)}
          aria-label={`${r.name} 선택`}
        />
      </td>
      <td className="px-2 py-1 text-sm text-slate-700 whitespace-nowrap">
        {r.fromGrade}-{r.fromClass}-{r.fromNum || '?'}
      </td>
      <td className="px-2 py-1 text-sm font-bold text-foreground whitespace-nowrap">
        {r.name}
        {r.isUnsaved && <span className="ml-1 text-[10px] font-bold text-amber-800 bg-amber-100 rounded px-1">미저장</span>}
      </td>
      <td className="px-2 py-1 text-sm text-slate-700 text-center whitespace-nowrap">{r.gender || '-'}</td>
      <td className="px-2 py-1">
        <select
          className={cn(selectCls, 'w-[76px]', gradeJump && 'border-amber-400 bg-amber-50', !staying && 'text-slate-600')}
          value={r.toGrade}
          onChange={(e) => {
            const g = e.target.value as TransitionGrade;
            onChange(r.studentId, isStayingGrade(g) ? { toGrade: g } : { toGrade: g, toClass: '', toNum: '' });
          }}
          aria-label={`${r.name} 차년도 학년`}
        >
          {TRANSITION_GRADES.map((g) => (
            <option key={g} value={g}>
              {isStayingGrade(g) ? `${g}학년` : g}
            </option>
          ))}
        </select>
      </td>
      <td className="px-2 py-1">
        {staying ? (
          <select
            className={cn(selectCls, 'w-[70px]', (!r.toClass || outOfRange) && 'border-rose-400 bg-rose-50')}
            value={r.toClass}
            onChange={(e) => onChange(r.studentId, { toClass: e.target.value })}
            aria-label={`${r.name} 차년도 반`}
          >
            <option value="">미정</option>
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c}반
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs text-slate-500">-</span>
        )}
      </td>
      <td className="px-2 py-1">
        {staying ? (
          <input
            inputMode="numeric"
            className={cn(selectCls, 'w-[56px] text-center', r.toClass && (!r.toNum || dupNum) && 'border-rose-400 bg-rose-50')}
            value={r.toNum}
            placeholder="-"
            onChange={(e) => onChange(r.studentId, { toNum: e.target.value.replace(/[^0-9]/g, '').slice(0, 3) })}
            aria-label={`${r.name} 차년도 번호`}
          />
        ) : (
          <span className="text-xs text-slate-500">-</span>
        )}
      </td>
    </tr>
  );
});

/** 학생 진급·반편성 편집 표 (상단 고정 툴바가 있으므로 thead는 sticky 미사용) */
export function PlacementTable({ rows, classCounts, dupNumKeys, selected, onToggle, onToggleAll, onChange }: Props) {
  const ids = rows.map((r) => r.studentId);
  const allChecked = ids.length > 0 && ids.every((id) => selected.has(id));
  return (
    <div className="rounded-xl border bg-card overflow-x-auto">
      <table className="w-full min-w-[620px] border-collapse">
        <thead className="bg-slate-100">
          <tr className="text-xs text-slate-700">
            <th className="px-2 py-2 w-10">
              <input
                type="checkbox"
                className="w-4 h-4 align-middle"
                checked={allChecked}
                onChange={(e) => onToggleAll(ids, e.target.checked)}
                aria-label="보이는 학생 전체 선택"
              />
            </th>
            <th className="px-2 py-2 text-left whitespace-nowrap">현재 학년-반-번호</th>
            <th className="px-2 py-2 text-left whitespace-nowrap">이름</th>
            <th className="px-2 py-2 whitespace-nowrap">성별</th>
            <th className="px-2 py-2 text-left whitespace-nowrap text-primary">차년도 학년</th>
            <th className="px-2 py-2 text-left whitespace-nowrap text-primary">반</th>
            <th className="px-2 py-2 text-left whitespace-nowrap text-primary">번호</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                조건에 맞는 학생이 없습니다.
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <Row
                key={r.studentId}
                r={r}
                maxClass={Number(classCounts[r.toGrade] || 0)}
                dupNum={dupNumKeys.has(`${r.toGrade}-${r.toClass}-${r.toNum}`)}
                checked={selected.has(r.studentId)}
                onToggle={onToggle}
                onChange={onChange}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
