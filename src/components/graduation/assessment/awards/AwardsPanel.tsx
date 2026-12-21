'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BellRing, CheckCircle2, FileSignature, Loader2, Lock, Unlock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { DEFAULT_AWARDS } from '@/lib/graduation/assessment/defaultRules';
import { allocateAwards, specialtyIssues } from '@/lib/graduation/assessment/awards';
import { buildAwardReport, type ReportStudent } from '@/lib/graduation/assessment/awardReport';
import { canEditClass, type AssessmentAccess } from '@/lib/graduation/assessment/permission';
import type { AssessmentYearDoc, AwardDef, SpecialtyAward } from '@/lib/graduation/assessment/types';
import type { AssessmentRow } from '../rowTypes';
import { AwardListEditor } from './AwardListEditor';
import { AwardAllocationTable } from './AwardAllocationTable';
import { SpecialtyTable } from './SpecialtyTable';

/** [시상] — KIS대상·대외상 배정, 특기상·6년 개근상 입력, 시상 확정, 결과 보고 기안 */
export function AwardsPanel({
  rows,
  classNums,
  data,
  access,
  academicYear,
  initialClass,
  onSaveAwards,
  onSaveSpecialty,
  onSaveAttendance,
  onSetConfirmed,
  onRequestSpecialty,
  onDrafted,
}: {
  rows: AssessmentRow[];
  classNums: string[];
  data: AssessmentYearDoc;
  access: AssessmentAccess;
  academicYear: number;
  initialClass?: string;
  onSaveAwards: (next: AwardDef[]) => Promise<void>;
  onSaveSpecialty: (studentId: string, value: SpecialtyAward | null) => Promise<void>;
  onSaveAttendance: (studentId: string, on: boolean) => Promise<void>;
  onSetConfirmed: (confirmed: boolean) => Promise<void>;
  /** 특기상 미입력 반 담임에게 메신저 팝업 — 보낸 사람 수 반환 */
  onRequestSpecialty: (classNums: string[]) => Promise<number>;
  onDrafted: () => Promise<void>;
}) {
  const router = useRouter();
  const awards = data.awards?.length ? data.awards : DEFAULT_AWARDS;
  const specialties = data.specialties || {};
  const attendance = data.perfectAttendance || {};
  const confirmed = data.awardsStatus === 'confirmed';

  const defaultClass = initialClass && classNums.includes(initialClass) ? initialClass : access.editableClasses === 'all' ? classNums[0] : access.editableClasses[0];
  const [classNum, setClassNum] = useState(defaultClass || '');
  useEffect(() => {
    if (!classNum && defaultClass) setClassNum(defaultClass);
  }, [classNum, defaultClass]);

  const [busy, setBusy] = useState<'confirm' | 'request' | 'draft' | null>(null);
  const [askConfirm, setAskConfirm] = useState(false);

  const rowById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const allocation = useMemo(
    () =>
      allocateAwards(
        rows.map((r) => ({ id: r.id, gradeRank: r.gradeRank, transferring: r.transferring, incomplete: r.result.missing.length > 0 })),
        awards
      ),
    [rows, awards]
  );
  const issues = useMemo(
    () =>
      specialtyIssues(
        rows.map((r) => ({
          id: r.id,
          transferring: r.transferring,
          schoolOfficer: (r.input.officerCounts?.schoolVice || 0) + (r.input.officerCounts?.schoolPresident || 0) > 0,
        })),
        specialties
      ),
    [rows, specialties]
  );
  const missingByClass = useMemo(() => {
    const m: Record<string, number> = {};
    issues.missing.forEach((id) => {
      const c = rowById.get(id)?.classNum || '';
      m[c] = (m[c] || 0) + 1;
    });
    return m;
  }, [issues.missing, rowById]);

  const classRows = useMemo(
    () => rows.filter((r) => r.classNum === classNum).sort((a, b) => (parseInt(a.studentNum, 10) || 0) - (parseInt(b.studentNum, 10) || 0)),
    [rows, classNum]
  );
  const warnings = [
    issues.missing.length > 0 && `특기상 미정 ${issues.missing.length}명`,
    issues.notOfficer.length > 0 && `공로 부문 자격 없음 ${issues.notOfficer.length}명`,
    allocation.tieGroups.length > 0 && `동점으로 갈린 학생 ${allocation.tieGroups.length}건`,
    allocation.incompleteWinners.length > 0 && `미입력 항목이 있는 수상자 ${allocation.incompleteWinners.length}명`,
    allocation.perAward.some((p) => p.shortage > 0) && '인원을 채우지 못한 상',
  ].filter(Boolean) as string[];

  const run = async (kind: 'confirm' | 'request' | 'draft', fn: () => Promise<void>) => {
    setBusy(kind);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  const draftReport = () =>
    run('draft', async () => {
      const students = new Map<string, ReportStudent>(
        rows.map((r) => [r.id, { id: r.id, classNum: r.classNum, studentNum: r.studentNum, name: r.student.name, gradeRank: r.gradeRank, total: r.result.total }])
      );
      const report = buildAwardReport({
        academicYear,
        meetingDate: data.meetingDate,
        awards: allocation.assignments,
        specialties: Object.entries(specialties)
          .filter(([id]) => rowById.has(id) && !rowById.get(id)!.transferring)
          .map(([studentId, v]) => ({ studentId, category: v.category, note: v.note })),
        perfectAttendance: Object.keys(attendance).filter((id) => attendance[id] && rowById.has(id) && !rowById.get(id)!.transferring),
        students,
        graduateCount: rows.filter((r) => !r.transferring).length,
      });
      sessionStorage.setItem('pending_doc_draft', JSON.stringify({ ...report, handoverCategory: '졸업 업무' }));
      await onDrafted().catch(() => undefined);
      router.push('/new');
    });

  return (
    <div className="space-y-4">
      {/* 상태·주요 액션 */}
      <div
        className={cn(
          'flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2',
          confirmed ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-white'
        )}
      >
        {confirmed ? <Lock className="w-4 h-4 text-emerald-700" /> : <CheckCircle2 className="w-4 h-4 text-slate-500" />}
        <span className="text-sm font-bold text-slate-800 break-keep">
          {confirmed ? `시상 확정됨 (${(data.awardsConfirmedAt || '').slice(0, 10)})` : '시상 배정 중 — 점수·지정·특기상이 바뀌면 바로 다시 계산됩니다.'}
        </span>
        {warnings.length > 0 && <span className="text-xs font-semibold text-amber-800 break-keep">점검: {warnings.join(' · ')}</span>}
        {access.canManage && (
          <div className="ml-auto flex flex-wrap gap-2">
            {confirmed ? (
              <>
                <Button variant="outline" className="h-11" disabled={busy !== null} onClick={() => run('confirm', () => onSetConfirmed(false))}>
                  <Unlock className="w-4 h-4 mr-1.5" /> 확정 풀기
                </Button>
                <Button className="h-11" disabled={busy !== null} onClick={draftReport}>
                  {busy === 'draft' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <FileSignature className="w-4 h-4 mr-1.5" />}
                  결과 보고 기안
                </Button>
              </>
            ) : (
              <Button className="h-11" disabled={busy !== null} onClick={() => setAskConfirm(true)}>
                {busy === 'confirm' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Lock className="w-4 h-4 mr-1.5" />}
                시상 확정
              </Button>
            )}
          </div>
        )}
      </div>
      {data.reportDraftedAt && (
        <p className="text-xs text-slate-600">결과 보고 기안으로 넘긴 시각: {data.reportDraftedAt.slice(0, 16).replace('T', ' ')}</p>
      )}

      {/* KIS대상·대외상 */}
      <section className="space-y-2">
        <h3 className="text-sm font-black text-slate-900">학교장상(KIS대상) · 대외상 — 위 순서대로 높은 등위 학생에게 수여, 중복 수상 없음</h3>
        {access.canManage && <AwardListEditor awards={awards} rows={rows} locked={confirmed} onSave={onSaveAwards} />}
        <AwardAllocationTable allocation={allocation} rowById={rowById} />
      </section>

      {/* 특기상·개근상 */}
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-black text-slate-900">학교장상(특기상 1인 1수상) · 6년 개근상</h3>
          <span className="text-xs text-slate-600 break-keep">
            {Object.entries(issues.counts)
              .map(([k, v]) => `${k} ${v}`)
              .join(' · ') || '아직 정한 학생이 없습니다'}
          </span>
          {access.canManage && !confirmed && Object.keys(missingByClass).length > 0 && (
            <Button
              variant="outline"
              className="h-11 ml-auto"
              disabled={busy !== null}
              onClick={() => run('request', async () => void (await onRequestSpecialty(Object.keys(missingByClass))))}
            >
              {busy === 'request' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <BellRing className="w-4 h-4 mr-1.5" />}
              미정 반 담임에게 입력 요청
            </Button>
          )}
        </div>
        <div className="flex items-center gap-1 overflow-x-auto overscroll-x-contain no-scrollbar">
          {classNums.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setClassNum(c)}
              className={cn(
                'relative h-11 min-w-[3.25rem] shrink-0 rounded-lg border px-3 text-sm font-bold',
                c === classNum ? 'border-primary bg-primary text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              6-{c}
              {missingByClass[c] ? (
                <span className="absolute -right-1 -top-1 rounded-full bg-[#b01e23] px-1.5 text-[10px] leading-4 text-white">{missingByClass[c]}</span>
              ) : null}
            </button>
          ))}
        </div>
        {!canEditClass(access, classNum) && <p className="text-xs text-slate-600">이 반은 열람만 할 수 있습니다.</p>}
        <SpecialtyTable
          rows={classRows}
          specialties={specialties}
          perfectAttendance={attendance}
          editable={canEditClass(access, classNum) && !confirmed}
          onSaveSpecialty={onSaveSpecialty}
          onSaveAttendance={onSaveAttendance}
        />
        <p className="text-[11px] text-slate-600 break-keep">
          6년 개근상: 6년 동안 결석·조퇴·지각이 1회도 없는 학생(NEIS 확인). 타 국제학교·베트남 현지학교 학적이 있었던 학생은 제외하고, NEIS가 연동되는 한국 학교 재학 기간은 합산합니다.
        </p>
      </section>

      <AlertDialog open={askConfirm} onOpenChange={setAskConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>시상을 확정할까요?</AlertDialogTitle>
            <AlertDialogDescription className="break-keep">
              확정하면 시상 목록·특기상·개근상 입력이 잠기고 [결과 보고 기안]을 쓸 수 있습니다.
              {warnings.length > 0 ? ` 아직 점검할 점이 있습니다: ${warnings.join(', ')}.` : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">취소</AlertDialogCancel>
            <AlertDialogAction className="h-11" onClick={() => run('confirm', () => onSetConfirmed(true))}>
              확정
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
