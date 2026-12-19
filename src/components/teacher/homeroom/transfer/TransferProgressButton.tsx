'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { getTransferEffectiveDate } from '@/lib/services/studentTransferService';
import { getTransferReadyProgress } from '@/lib/students/transferChecklist';
import { TransferChecklistDialog } from './TransferChecklistDialog';
import { TransferFollowupButton } from './TransferFollowupButton';
import { useTranslation } from '@/hooks/use-translation';

interface Props {
  /** 통합 학생 전체 (예정일이 지나 명단에서 빠진 전출 학생도 포함해야 한다) */
  allStudents: MasterStudent[];
  /** 선택된 학급 키 (예: '3-1', '유치원국화반-2') */
  classKey: string;
  userEmail?: string;
}

const toNum = (v: string) => parseInt(v.replace(/[^0-9]/g, ''), 10);
const isKinder = (v: string) => v.includes('유치') || v.toUpperCase() === 'K';

/** 학급 키와 학생 학년·반이 같은지 (담임 출석부 명단 판정과 같은 규칙) */
function inClass(s: Pick<MasterStudent, 'grade' | 'classNum'>, classKey: string): boolean {
  const [tg = '', tc = ''] = classKey.split(/[-_\s]/).filter(Boolean);
  const sg = String(s.grade || '').trim();
  const sc = String(s.classNum || '').trim();
  if (sg === tg && sc === tc) return true;
  const [tgn, tcn, sgn, scn] = [toNum(tg), toNum(tc), toNum(sg), toNum(sc)];
  if ([tgn, tcn, sgn, scn].some((n) => isNaN(n))) return false;
  return tgn === sgn && tcn === scn && isKinder(tg) === isKinder(sg);
}

/**
 * 담임 업무 상단 바: 학급에 전출 신청 학생이 있으면 [전출 처리 진행] 버튼을 보여 주고,
 * 누르면 담임 전출 처리 체크리스트 팝업을 연다.
 */
export function TransferProgressButton({ allStudents, classKey, userEmail }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const autoOpened = useRef(false);

  const students = useMemo(
    () =>
      allStudents
        .filter((s) => s.transferPending === true && inClass(s, classKey))
        .sort((a, b) => (getTransferEffectiveDate(a) || '9999').localeCompare(getTransferEffectiveDate(b) || '9999')),
    [allStudents, classKey]
  );

  // 메신저 알림 [바로가기] (/teacher/homeroom?transfer=checklist): 학급에 전출 신청 학생이 있으면 체크리스트를 바로 연다
  useEffect(() => {
    if (autoOpened.current || students.length === 0) return;
    try {
      if (new URLSearchParams(window.location.search).get('transfer') !== 'checklist') return;
    } catch {
      return;
    }
    autoOpened.current = true;
    setOpen(true);
  }, [students.length]);

  const followupInClass = useCallback(
    (grade: string, classNum: string) => !!classKey && inClass({ grade, classNum } as any, classKey),
    [classKey]
  );
  // 학적 담당자가 [전학 처리]를 마친 학생: 체크리스트 마지막 단계(전출 후 확인)
  const followup = classKey ? <TransferFollowupButton inClass={followupInClass} userEmail={userEmail} /> : null;

  if (!classKey || students.length === 0) return followup;

  const progress = students.reduce(
    (acc, s) => {
      const p = getTransferReadyProgress(s.transferType, s.transferChecklist);
      return { done: acc.done + p.done, total: acc.total + p.total };
    },
    { done: 0, total: 0 }
  );
  /** 모든 학생이 학적 담당자에게 준비 완료를 보냈으면 초록색 */
  const allSent = students.every((s) => !!s.transferReadyAt);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`전출 신청 ${students.length}명 · 체크리스트 ${progress.done}/${progress.total} 완료${allSent ? t('c.teacher.homeroom.transfer.TransferProgressButton.1') : ''}`}
        className={cn(
          'inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold shrink-0 whitespace-nowrap shadow-2xs transition-colors',
          'relative after:absolute after:-inset-y-2 after:inset-x-0 after:content-[""]', // 터치 영역 확장
          allSent
            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            : 'border-rose-300 bg-rose-50 text-[#B01E23] hover:bg-rose-100'
        )}
      >
        <ClipboardList className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{t('c.teacher.homeroom.transfer.TransferProgressButton.2')}</span>
        <span className="sm:hidden">{t('c.teacher.homeroom.transfer.TransferFollowupButton.7')}</span>
        <span className="tabular-nums opacity-90">
          {students.length > 1 ? t('c.teacher.homeroom.transfer.TransferProgressButton.3', { length: students.length }) : ''}
          {allSent ? t('c.teacher.homeroom.transfer.TransferReadyPanel.12') : `${progress.done}/${progress.total}`}
        </span>
      </button>
      <TransferChecklistDialog open={open} onOpenChange={setOpen} students={students} userEmail={userEmail} />
      {followup}
    </>
  );
}
