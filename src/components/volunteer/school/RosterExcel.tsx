'use client';

import React, { useRef, useState } from 'react';
import { Download, Loader2, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { saveRoster } from '@/lib/services/schoolVolunteerService';
import { baseHoursOf, buildRosterTemplate, parseRosterExcel, type RosterParseResult, type RosterRow } from '@/lib/volunteer/rosterExcel';
import { rosterId, type RosterCandidate, type SchoolProgram, type SchoolRoster, type SchoolSemester } from '@/lib/volunteer/schoolRoster';

export interface RosterExcelScope {
  year: number;
  semester: SchoolSemester;
  /** 지금 화면에 보이는 활동 전체 — 한 파일로 함께 올린다 */
  programs: SchoolProgram[];
  rosters: Map<string, SchoolRoster>;
  range: { startDate: string; endDate: string };
  candidates: RosterCandidate[];
}

const STATE: Record<RosterRow['state'], { label: string; cls: string }> = {
  error: { label: '등록 안 함', cls: 'border-destructive/40 bg-red-50 text-destructive' },
  new: { label: '새로 등록', cls: 'border-blue-200 bg-blue-50 text-primary' },
  hours: { label: '시간 변경', cls: 'border-amber-300 bg-amber-50 text-amber-900' },
  same: { label: '이미 등록됨', cls: 'border-slate-200 bg-slate-50 text-slate-600' },
};
const ORDER = Object.keys(STATE);

/** 엑셀 양식 받기 + 올리기 (미리 본 뒤 등록) */
export function RosterExcel({
  scope,
  current,
}: {
  scope: RosterExcelScope;
  /** 지금 고른 활동의 저장 전 입력값 */
  current: { programId: string; hours: number | null; startDate: string; endDate: string };
}) {
  const { year, semester, programs, rosters, range, candidates } = scope;
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'template' | 'read' | 'save' | null>(null);
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<RosterParseResult | null>(null);
  // 닫히는 동안에도 내용이 남아 있도록 열림 상태를 따로 둔다
  const [open, setOpen] = useState(false);

  const baseHours = () =>
    new Map(programs.map((p) => [p.id, baseHoursOf(p, rosters.get(rosterId(year, semester, p.id)), p.id === current.programId ? current.hours : null)]));

  const download = async () => {
    setBusy('template');
    try {
      const url = URL.createObjectURL(new Blob([await buildRosterTemplate({ year, semester }, programs, baseHours())], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${year}학년도_${semester}학기_교내봉사_명단양식.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      console.error('[RosterExcel] template:', err);
      toast({ variant: 'destructive', title: '양식을 만들지 못했습니다', description: '잠시 뒤 다시 눌러 주세요.' });
    } finally {
      setBusy(null);
    }
  };

  const read = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('read');
    setFileName(file.name);
    try {
      setResult(parseRosterExcel(await file.arrayBuffer(), { year, semester }, programs, rosters, baseHours(), candidates));
    } catch (err) {
      console.error('[RosterExcel] parse:', err);
      setResult({ fileError: '파일을 읽지 못했습니다. 암호를 풀고 엑셀(.xlsx) 파일로 저장한 뒤 다시 올려 주세요.', rows: [], imports: [] });
    } finally {
      setOpen(true);
      setBusy(null);
    }
  };

  const save = async () => {
    if (!result) return;
    setBusy('save');
    const failed: string[] = [];
    let done = 0;
    for (const { program, baseHours: hours, entries } of result.imports) {
      const old = rosters.get(rosterId(year, semester, program.id));
      const period = old || (program.id === current.programId ? current : range);
      try {
        await saveRoster(
          { academicYear: year, semester, programId: program.id, programName: old?.programName || program.name, hours, startDate: period.startDate, endDate: period.endDate },
          entries
        );
        done += entries.length;
      } catch (err) {
        console.error('[RosterExcel] save:', program.id, err);
        failed.push(program.name);
      }
    }
    setBusy(null);
    if (failed.length) {
      toast({ variant: 'destructive', title: `저장하지 못한 활동: ${failed.join(', ')}`, description: `${done}건은 저장했습니다. 봉사활동 담당자나 관리자 계정인지 확인한 뒤 같은 파일을 다시 올려 주세요.` });
    } else {
      toast({ title: `${done}건을 저장했습니다` });
    }
    setOpen(false);
  };

  const rows = result ? [...result.rows].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.rowNo - b.rowNo) : [];
  const count = (s: RosterRow['state']) => rows.filter((r) => r.state === s).length;
  const saveCount = count('new') + count('hours');

  return (
    <>
      <Button variant="outline" className="h-11" disabled={!!busy} onClick={download}>
        {busy === 'template' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}
        엑셀 양식 받기
      </Button>
      <Button variant="outline" className="h-11" disabled={!!busy} onClick={() => fileRef.current?.click()}>
        {busy === 'read' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />}
        엑셀 올리기
      </Button>
      <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" aria-label="교내 봉사 명단 엑셀 파일" onChange={read} />

      <Dialog open={open} onOpenChange={(o) => !o && busy !== 'save' && setOpen(false)}>
        <DialogContent className="flex max-h-[90vh] max-w-3xl flex-col">
          <DialogHeader>
            <DialogTitle>{year}학년도 {semester}학기 교내 봉사 명단 확인</DialogTitle>
            <DialogDescription className="break-all">{fileName}</DialogDescription>
          </DialogHeader>
          {result?.fileError || rows.length === 0 ? (
            <p className="rounded-lg border border-destructive/40 bg-red-50 p-3 text-sm font-semibold text-destructive break-keep" role="alert">
              {result?.fileError || '적힌 학생이 없습니다. 「명단」 시트에 한 줄에 한 명씩 적어 주세요.'}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {(['new', 'hours', 'same', 'error'] as const).filter(count).map((s) => (
                  <Badge key={s} variant="outline" className={`whitespace-nowrap ${STATE[s].cls}`}>{STATE[s].label} {count(s)}건</Badge>
                ))}
              </div>
              <div className="min-h-0 flex-1 overflow-auto overscroll-contain rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                    <tr>
                      <th className="p-2 text-center whitespace-nowrap">줄</th>
                      <th className="p-2 text-left">학생·활동</th>
                      <th className="p-2 text-center whitespace-nowrap">시간</th>
                      <th className="p-2 text-left">결과</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.map((r) => (
                      <tr key={r.rowNo}>
                        <td className="p-2 text-center tabular-nums text-slate-600">{r.rowNo}</td>
                        <td className="p-2">
                          <span className="block font-bold text-slate-900 break-keep">{r.student}</span>
                          <span className="block text-xs text-slate-600 break-keep">{r.activity || '활동 없음'}</span>
                          {r.message && <span className="mt-0.5 block text-xs font-semibold text-destructive break-keep">{r.message}</span>}
                        </td>
                        <td className="p-2 text-center tabular-nums">{r.hours ?? '-'}</td>
                        <td className="p-2">
                          <Badge variant="outline" className={`whitespace-nowrap ${STATE[r.state].cls}`}>{STATE[r.state].label}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" className="h-11" disabled={busy === 'save'} onClick={() => setOpen(false)}>
              {saveCount ? '취소' : '닫기'}
            </Button>
            {saveCount > 0 && (
              <Button className="h-11" disabled={busy === 'save'} onClick={save}>
                {busy === 'save' && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                {saveCount}건 저장
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
