'use client';

import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { AlertTriangle, ChevronDown, ChevronUp, FileDown, Loader2, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { loadVolunteerDocsOf } from '@/lib/services/volunteerRecordService';
import { isCompletedVolunteer, volunteerParts, volunteerTotals, type VolunteerPart } from '@/lib/volunteer/records';
import { rosterCandidates, rosterParts, type RosterCandidate, type SchoolRoster } from '@/lib/volunteer/schoolRoster';
import type { MasterStudent } from '@/lib/types/masterStudent';

const KIND = { school: '교내', personal: '개인', group: '단체' } as const;
const MAX = 400;
const selectCls = 'h-11 rounded-md border border-slate-300 bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';
const sum = (parts: VolunteerPart[]) => Math.round(parts.reduce((n, p) => n + p.hours, 0) * 100) / 100;

/** 개인별 누적 봉사 시간 조회 — 교내 봉사 명단 + 승인되고 확인서까지 낸 신청 봉사 */
export function StudentVolunteerLookup({
  students,
  rosters,
  rosterError,
  currentYear,
}: {
  students: MasterStudent[];
  rosters: SchoolRoster[] | null;
  rosterError: boolean;
  currentYear: number;
}) {
  const [grade, setGrade] = useState('');
  const [classNum, setClassNum] = useState('');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [docParts, setDocParts] = useState<VolunteerPart[]>([]);
  const [loading, setLoading] = useState(false);
  const [docError, setDocError] = useState(false);

  const all = useMemo(() => rosterCandidates(students, currentYear, currentYear), [students, currentYear]);
  const grades = [...new Set(all.map((c) => c.grade))];
  const classes = [...new Set(all.filter((c) => c.grade === grade).map((c) => c.classNum))];
  const q = query.replace(/\s+/g, '').toLowerCase();
  const chosen = useMemo(
    () => (!grade && !q ? [] : all.filter((c) => (!grade || c.grade === grade) && (!classNum || c.classNum === classNum) && (!q || c.name.replace(/\s+/g, '').toLowerCase().includes(q))).slice(0, MAX)),
    [all, grade, classNum, q]
  );
  const idsKey = chosen.map((c) => c.id).join('|');

  useEffect(() => {
    if (!idsKey) {
      setDocParts([]);
      return;
    }
    let alive = true;
    setLoading(true);
    // 이름을 치는 동안 글자마다 조회하지 않도록 잠깐 기다린다
    const timer = setTimeout(() => {
      loadVolunteerDocsOf(idsKey.split('|'))
        .then((docs) => {
          if (!alive) return;
          setDocParts(docs.filter(isCompletedVolunteer).flatMap(volunteerParts));
          setDocError(false);
        })
        .catch((err) => {
          console.error('[StudentVolunteerLookup] load failed:', err);
          if (alive) setDocError(true);
        })
        .finally(() => alive && setLoading(false));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [idsKey]);

  const parts = useMemo(() => [...docParts, ...(rosters || []).flatMap(rosterParts)], [docParts, rosters]);
  const totals = useMemo(() => volunteerTotals(parts), [parts]);
  const today = new Date().toISOString().slice(0, 10);
  const partsOf = (id: string) => parts.filter((p) => p.studentId === id).sort((a, b) => b.endDate.localeCompare(a.endDate));
  const from3 = (id: string) => sum(partsOf(id).filter((p) => Number(p.grade) >= 3));

  const exportExcel = () => {
    const rows = chosen.flatMap((c) =>
      partsOf(c.id).map((p) => [Number(c.grade), Number(c.classNum), Number(c.studentNum) || '', c.name, p.grade ? Number(p.grade) : '', `${p.startDate}-${p.endDate}`, p.hours, KIND[p.kind], p.title])
    );
    const totalRows = chosen.map((c) => [Number(c.grade), Number(c.classNum), Number(c.studentNum) || '', c.name, totals.get(c.id)?.count || 0, from3(c.id), totals.get(c.id)?.hours || 0]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['학년', '반', '번호', '이름', '활동 수', '3~6학년 시간', '전체 누적 시간'], ...totalRows]), '학생별 누적');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['학년', '반', '번호', '이름', '활동 당시 학년', '기간', '인정시간', '구분', '활동'], ...rows]), '활동 내역');
    XLSX.writeFile(wb, `봉사시간_${grade ? `${grade}학년${classNum ? `_${classNum}반` : ''}` : '검색결과'}_${today}.xlsx`);
  };

  return (
    <div className="space-y-3">
      <section className="space-y-2 rounded-xl border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1">
            <span className="block text-xs font-bold text-slate-700">학년</span>
            <select value={grade} onChange={(e) => { setGrade(e.target.value); setClassNum(''); }} className={selectCls}>
              <option value="">선택</option>
              {grades.map((g) => <option key={g} value={g}>{g}학년</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-xs font-bold text-slate-700">반</span>
            <select value={classNum} disabled={!grade} onChange={(e) => setClassNum(e.target.value)} className={`${selectCls} disabled:bg-slate-100`}>
              <option value="">전체</option>
              {classes.map((c) => <option key={c} value={c}>{c}반</option>)}
            </select>
          </label>
          <label className="relative min-w-0 flex-1 basis-48 space-y-1">
            <span className="block text-xs font-bold text-slate-700">이름</span>
            <Search className="absolute bottom-3.5 left-3 h-4 w-4 text-slate-500" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="학생 이름으로 찾기" className={`${selectCls} w-full pl-9`} />
          </label>
          <Button variant="outline" className="h-11" disabled={!chosen.length || loading || docError || rosterError} onClick={exportExcel}>
            <FileDown className="mr-1.5 h-4 w-4" />
            엑셀 받기
          </Button>
        </div>
        <p className="text-xs text-slate-600 break-keep">
          교내 봉사 명단과, 승인되고 확인서까지 낸 개인·단체 봉사를 모두 더합니다. 학년이 올라가도 계속 쌓입니다. 학생을 누르면 활동 내역이 나옵니다.
        </p>
        {(docError || rosterError) && (
          <p className="flex items-start gap-1.5 text-xs font-semibold text-destructive" role="alert">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {rosterError ? '교내 봉사 명단' : '신청 봉사 기록'}을 불러오지 못해 시간이 실제보다 적게 보일 수 있습니다. 새로고침해 주세요.
          </p>
        )}
      </section>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm sm:min-w-[560px]">
          <thead className="whitespace-nowrap bg-slate-100 text-xs font-bold text-slate-700">
            <tr>
              <th className="p-2 text-center">학년-반</th>
              <th className="p-2 text-center">번호</th>
              <th className="p-2 text-left">이름</th>
              <th className="hidden p-2 text-right sm:table-cell">교내</th>
              <th className="hidden p-2 text-right sm:table-cell">개인·단체</th>
              <th className="p-2 text-right">3~6학년</th>
              <th className="p-2 text-right">전체 누적</th>
              <th className="w-10 p-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {chosen.length === 0 && (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-600">
                  {grade || q ? '조건에 맞는 학생이 없습니다.' : '학년을 고르거나 이름을 입력해 주세요.'}
                </td>
              </tr>
            )}
            {chosen.length > 0 && (loading || rosters === null) ? (
              <tr>
                <td colSpan={8} className="p-8">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
                </td>
              </tr>
            ) : (
              chosen.map((c) => (
                <StudentRow key={c.id} c={c} parts={partsOf(c.id)} total={totals.get(c.id)?.hours || 0} from3={from3(c.id)} open={openId === c.id} today={today} onToggle={() => setOpenId(openId === c.id ? null : c.id)} />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StudentRow({ c, parts, total, from3, open, today, onToggle }: { c: RosterCandidate; parts: VolunteerPart[]; total: number; from3: number; open: boolean; today: string; onToggle: () => void }) {
  const school = parts.filter((p) => p.kind === 'school');
  return (
    <>
      <tr className="cursor-pointer hover:bg-slate-50" onClick={onToggle}>
        <td className="p-2 text-center whitespace-nowrap">{c.grade}-{c.classNum}</td>
        <td className="p-2 text-center tabular-nums">{c.studentNum || '-'}</td>
        <td className="p-2 font-bold whitespace-nowrap">{c.name}</td>
        <td className="hidden p-2 text-right tabular-nums sm:table-cell">{sum(school)}</td>
        <td className="hidden p-2 text-right tabular-nums sm:table-cell">{sum(parts.filter((p) => p.kind !== 'school'))}</td>
        <td className="p-2 text-right font-bold tabular-nums text-primary">{from3}</td>
        <td className="p-2 text-right font-bold tabular-nums">{total}</td>
        <td className="p-0 text-center">
          <button type="button" aria-expanded={open} aria-label={`${c.name} 활동 내역`} className="inline-flex h-11 w-11 items-center justify-center" onClick={(e) => { e.stopPropagation(); onToggle(); }}>
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </td>
      </tr>
      {open && (
        <tr className="bg-slate-50">
          <td colSpan={8} className="px-3 py-2">
            {parts.length === 0 ? (
              <p className="py-2 text-sm text-slate-600">쌓인 봉사 기록이 없습니다.</p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {parts.map((p) => (
                  <li key={`${p.docId}-${p.studentId}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <Badge variant="outline" className="bg-white whitespace-nowrap">{KIND[p.kind]}</Badge>
                    <span className="font-semibold">{p.title}</span>
                    <span className="text-xs text-slate-600 whitespace-nowrap">
                      {p.grade ? `${p.grade}학년 · ` : ''}{p.startDate} ~ {p.endDate}
                    </span>
                    {p.endDate > today && <Badge variant="outline" className="border-blue-200 bg-blue-50 whitespace-nowrap text-blue-800">진행 중</Badge>}
                    <span className="ml-auto font-bold tabular-nums whitespace-nowrap">{p.hours}시간</span>
                  </li>
                ))}
              </ul>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
