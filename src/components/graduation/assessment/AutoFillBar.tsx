'use client';

import React, { useMemo, useState } from 'react';
import { DatabaseZap, Loader2, RefreshCw, Wand2 } from 'lucide-react';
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
import type { StudentAssessmentInput } from '@/lib/graduation/assessment/types';
import type { AssessmentRow } from './rowTypes';
import type { AssessmentSources } from './useAssessmentSources';

type Mode = 'empty' | 'all';

/** 이 반 학생들에게 반영할 시스템 값 (mode=empty 이면 빈 칸만) */
export function buildAutoFillPatches(rows: AssessmentRow[], sources: AssessmentSources, mode: Mode) {
  const patches: Record<string, Partial<StudentAssessmentInput>> = {};
  let cells = 0;
  rows.forEach((r) => {
    const sug = sources.suggestions[r.id];
    if (!sug) return;
    const p: Partial<StudentAssessmentInput> = {};
    const empty = (v: unknown) => v === undefined || v === null || v === '';
    const papsVal = sug.paps?.highCount;
    if (sources.loadedAt && papsVal !== undefined && papsVal !== null && (mode === 'all' || empty(r.input.papsHighCount)) && papsVal !== r.input.papsHighCount) {
      p.papsHighCount = papsVal;
    }
    const vol = sug.volunteer;
    if (sources.loadedAt && vol && vol.matched.length > 0 && (mode === 'all' || empty(r.input.volunteerHours)) && vol.hours !== r.input.volunteerHours) {
      p.volunteerHours = vol.hours;
    }
    if (sug.vietLevel && (mode === 'all' || empty(r.input.vietLevel)) && sug.vietLevel !== r.input.vietLevel) {
      p.vietLevel = sug.vietLevel;
    }
    const n = Object.keys(p).length;
    if (n) {
      patches[r.id] = p;
      cells += n;
    }
  });
  return { patches, cells };
}

/** [시스템 자료 불러오기] + 이 반에 [빈 칸만 채우기] / [시스템 값으로 바꾸기] */
export function AutoFillBar({
  rows,
  classLabel,
  sources,
  canApply,
  onApply,
}: {
  rows: AssessmentRow[];
  classLabel: string;
  sources: AssessmentSources;
  canApply: boolean;
  onApply: (patches: Record<string, Partial<StudentAssessmentInput>>) => Promise<void>;
}) {
  const [confirmAll, setConfirmAll] = useState(false);
  const [applying, setApplying] = useState<Mode | null>(null);
  const emptyPlan = useMemo(() => buildAutoFillPatches(rows, sources, 'empty'), [rows, sources]);
  const allPlan = useMemo(() => buildAutoFillPatches(rows, sources, 'all'), [rows, sources]);

  const apply = async (mode: Mode) => {
    setApplying(mode);
    try {
      await onApply((mode === 'empty' ? emptyPlan : allPlan).patches);
    } finally {
      setApplying(null);
      setConfirmAll(false);
    }
  };

  const unverified = rows.reduce((n, r) => n + (sources.suggestions[r.id]?.volunteer?.unverified || 0), 0);
  const noGender = rows.filter((r) => sources.suggestions[r.id]?.papsNoGender).length;

  return (
    <div className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50/60 p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <DatabaseZap className="w-4 h-4 text-primary shrink-0" />
        <span className="text-xs font-bold text-slate-800 break-keep">
          시스템 자료 연동 — 팝스(체육 기록 4종목) · 봉사(결재 완료 문서) · 베트남어 레벨(수준별 그룹)
        </span>
        <Button variant="outline" className="h-11 ml-auto" onClick={sources.load} disabled={sources.loading}>
          {sources.loading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-1.5" />}
          {sources.loadedAt ? '다시 불러오기' : '시스템 자료 불러오기'}
        </Button>
        {canApply && (
          <>
            <Button className="h-11" disabled={emptyPlan.cells === 0 || applying !== null} onClick={() => apply('empty')}>
              {applying === 'empty' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Wand2 className="w-4 h-4 mr-1.5" />}
              빈 칸만 채우기 ({emptyPlan.cells})
            </Button>
            <Button variant="outline" className="h-11" disabled={allPlan.cells === 0 || applying !== null} onClick={() => setConfirmAll(true)}>
              시스템 값으로 바꾸기 ({allPlan.cells})
            </Button>
          </>
        )}
      </div>
      {sources.error && (
        <p className="text-xs font-semibold text-destructive" role="alert">
          {sources.error}
        </p>
      )}
      <p className="text-[11px] text-slate-600 break-keep">
        {sources.loadedAt
          ? `${sources.loadedAt.slice(11, 16)} 기준. 표의 '시스템' 값은 저장 전 참고용이며, 버튼을 눌러야 ${classLabel}에 저장됩니다.`
          : '베트남어 레벨은 [규정·위원회]의 레벨 대응표로 바로 표시됩니다. 팝스·봉사는 [시스템 자료 불러오기]를 누르면 표시됩니다.'}
        {unverified > 0 && ` 그해 학적 이력이 없어 자동 합산하지 않은 같은 이름의 봉사 문서 ${unverified}건은 직접 확인해 주세요.`}
        {noGender > 0 && ` 성별 미등록 ${noGender}명은 팝스 등급을 정할 수 없어 제외했습니다.`}
      </p>

      <AlertDialog open={confirmAll} onOpenChange={setConfirmAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{classLabel} 입력값을 시스템 값으로 바꿀까요?</AlertDialogTitle>
            <AlertDialogDescription className="break-keep">
              팝스·교내 봉사 시간·베트남어 레벨 {allPlan.cells}칸이 시스템 값으로 바뀝니다. 직접 고친 값도 덮어씁니다. 전입 전 학교 봉사 시간(추가 칸)은 바뀌지 않습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">취소</AlertDialogCancel>
            <AlertDialogAction className="h-11" onClick={() => apply('all')}>
              바꾸기
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
