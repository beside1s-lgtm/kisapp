'use client';

import { useMemo } from 'react';
import { KS_ATTENDANCE_LABELS } from '@/lib/korean-school/constants';
import { formatYmdShort } from '@/lib/korean-school/format';
import { buildAttendanceSummaries, isPerfectAttendance } from '@/lib/korean-school/rules';
import type { KoreanSchoolAttendance, KoreanSchoolStudent, KsAttendanceStatus } from '@/lib/types/koreanSchool';

const MARK: Record<KsAttendanceStatus, { sym: string; cls: string }> = {
  present: { sym: '○', cls: 'text-emerald-700' },
  absent: { sym: '×', cls: 'text-rose-700 font-black' },
  late: { sym: '△', cls: 'text-amber-700 font-black' },
  early: { sym: '◁', cls: 'text-sky-700 font-black' },
};

/** 학기 누계 출석부 (날짜 × 학생 표, 개근 표시) */
export function AttendanceSummaryTable({ students, attendance, dates }: { students: KoreanSchoolStudent[]; attendance: KoreanSchoolAttendance[]; dates: string[] }) {
  const byDate = useMemo(() => new Map(attendance.map((a) => [a.date, a])), [attendance]);
  const summaries = useMemo(() => buildAttendanceSummaries(students.map((s) => s.id), attendance), [students, attendance]);
  const savedCount = dates.filter((d) => byDate.has(d)).length;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-700">
        <span>출석부 저장 <b>{savedCount}</b> / {dates.length}일</span>
        {(Object.keys(MARK) as KsAttendanceStatus[]).map((k) => <span key={k}><span className={MARK[k].cls}>{MARK[k].sym}</span> {KS_ATTENDANCE_LABELS[k]}</span>)}
        <span className="text-slate-500">빈칸: 저장 전</span>
      </div>
      <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
        <table className="text-xs border-collapse min-w-full">
          <thead>
            <tr className="bg-slate-100">
              <th className="px-2 py-1.5 text-left whitespace-nowrap border-b border-slate-200 sticky left-0 bg-slate-100 z-10">번호·이름</th>
              {dates.map((d) => <th key={d} className="px-1 py-1.5 font-bold whitespace-nowrap border-b border-l border-slate-200 text-[10px]">{formatYmdShort(d)}</th>)}
              {(['present', 'absent', 'late', 'early'] as KsAttendanceStatus[]).map((k) => <th key={k} className="px-1.5 py-1.5 whitespace-nowrap border-b border-l border-slate-200">{KS_ATTENDANCE_LABELS[k]}</th>)}
              <th className="px-1.5 py-1.5 whitespace-nowrap border-b border-l border-slate-200">개근</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => {
              const sum = summaries[s.id];
              return (
                <tr key={s.id} className="border-b border-slate-100">
                  <td className="px-2 py-1 whitespace-nowrap font-bold sticky left-0 bg-white z-10">{s.number ?? '-'} {s.name}</td>
                  {dates.map((d) => {
                    const doc = byDate.get(d);
                    if (!doc) return <td key={d} className="border-l border-slate-100" />;
                    const st: KsAttendanceStatus = doc.records?.[s.id]?.status || 'present';
                    return <td key={d} className={`text-center border-l border-slate-100 ${MARK[st].cls}`} title={doc.records?.[s.id]?.note || undefined}>{MARK[st].sym}</td>;
                  })}
                  <td className="text-center border-l border-slate-100">{sum.present}</td>
                  <td className="text-center border-l border-slate-100 text-rose-700 font-bold">{sum.absent || ''}</td>
                  <td className="text-center border-l border-slate-100 text-amber-700 font-bold">{sum.late || ''}</td>
                  <td className="text-center border-l border-slate-100 text-sky-700 font-bold">{sum.early || ''}</td>
                  <td className="text-center border-l border-slate-100">{isPerfectAttendance(sum) ? <span className="font-black text-amber-700">개근</span> : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
