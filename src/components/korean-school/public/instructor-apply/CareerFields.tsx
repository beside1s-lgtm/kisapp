'use client';

import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { KS_MAX_KS_HISTORY, KS_MAX_TEACHING_CAREER, KS_SCHOOL_NAME } from '@/lib/korean-school/instructorApplication';
import type { KsPastTeaching, KsTeachingCareer } from '@/lib/types/koreanSchool';

const RemoveButton = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <Button type="button" variant="ghost" className="h-10 w-10 p-0 shrink-0 text-slate-500" onClick={onClick} aria-label={label}><X className="w-4 h-4" /></Button>
);

/** 외부 교원 교직 경력 (총 년수 + 학교명·재직 기간 최대 6줄) */
export function TeachingCareerFields({ years, onYears, rows, onRows }: { years: string; onYears: (v: string) => void; rows: KsTeachingCareer[]; onRows: (v: KsTeachingCareer[]) => void }) {
  const update = (i: number, patch: Partial<KsTeachingCareer>) => onRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  return (
    <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3">
      <legend className="text-sm font-bold px-1">교직 경력 (외부 교원)</legend>
      <div className="flex items-center gap-2">
        <Label htmlFor="ks-ins-years" className="text-sm shrink-0">총</Label>
        <Input id="ks-ins-years" inputMode="numeric" value={years} onChange={(e) => onYears(e.target.value.replace(/[^\d.]/g, '').slice(0, 4))} className="h-10 w-20" />
        <span className="text-sm">년</span>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <Input value={r.school} onChange={(e) => update(i, { school: e.target.value })} placeholder="학교명" aria-label={`${i + 1}번째 학교명`} className="h-10 flex-1 min-w-0" />
          <Input value={r.period} onChange={(e) => update(i, { period: e.target.value })} placeholder="재직 기간 (예: 2018.3~2022.2)" aria-label={`${i + 1}번째 재직 기간`} className="h-10 flex-1 min-w-0" />
          <RemoveButton onClick={() => onRows(rows.filter((_, idx) => idx !== i))} label={`${i + 1}번째 경력 지우기`} />
        </div>
      ))}
      {rows.length < KS_MAX_TEACHING_CAREER && (
        <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => onRows([...rows, { school: '', period: '' }])}><Plus className="w-4 h-4 mr-1" />학교 추가</Button>
      )}
    </fieldset>
  );
}

const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: 12 }, (_, i) => String(thisYear - i));

/** 토요한글학교 교육경력 (년도·학기·담당 학년) */
export function KsHistoryFields({ rows, onRows }: { rows: KsPastTeaching[]; onRows: (v: KsPastTeaching[]) => void }) {
  const update = (i: number, patch: Partial<KsPastTeaching>) => onRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  return (
    <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3">
      <legend className="text-sm font-bold px-1">{KS_SCHOOL_NAME} 교육경력 (총 {rows.length}학기)</legend>
      {!rows.length && <p className="text-xs text-slate-600">처음 지원하시면 비워 두세요.</p>}
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <Select value={r.year || 'none'} onValueChange={(v) => update(i, { year: v === 'none' ? '' : v })}>
            <SelectTrigger className="h-10 flex-1 min-w-0" aria-label={`${i + 1}번째 년도`}><SelectValue placeholder="년도" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">년도</SelectItem>
              {YEARS.map((y) => <SelectItem key={y} value={y}>{y}년</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={r.semester || 'none'} onValueChange={(v) => update(i, { semester: v === 'none' ? '' : v })}>
            <SelectTrigger className="h-10 w-24 shrink-0" aria-label={`${i + 1}번째 학기`}><SelectValue placeholder="학기" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">학기</SelectItem>
              <SelectItem value="1">1학기</SelectItem>
              <SelectItem value="2">2학기</SelectItem>
            </SelectContent>
          </Select>
          <Input value={r.grade} onChange={(e) => update(i, { grade: e.target.value.slice(0, 10) })} placeholder="담당 학년" aria-label={`${i + 1}번째 담당 학년`} className="h-10 flex-1 min-w-0" />
          <RemoveButton onClick={() => onRows(rows.filter((_, idx) => idx !== i))} label={`${i + 1}번째 교육경력 지우기`} />
        </div>
      ))}
      {rows.length < KS_MAX_KS_HISTORY && (
        <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => onRows([...rows, { year: '', semester: '', grade: '' }])}><Plus className="w-4 h-4 mr-1" />학기 추가</Button>
      )}
    </fieldset>
  );
}
