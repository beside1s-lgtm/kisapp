'use client';

import { AlertTriangle, GraduationCap, MessageSquareText } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { summarizeHistory, type KsHistoryEntry } from '@/lib/services/koreanSchoolRecordService';
import type { KoreanSchoolStudent } from '@/lib/types/koreanSchool';

const BADGE = 'text-[10px] font-bold whitespace-nowrap px-1.5 py-0';

/** 학생 이름 옆 표시: 요주의 · 수준 · 메모 수 · 지난 학기 수료 (교직원 화면 전용) */
export function StudentBadges({ student, history, showHistory = true }: {
  student: KoreanSchoolStudent;
  history?: KsHistoryEntry[];
  showHistory?: boolean;
}) {
  const sum = summarizeHistory(history);
  const noteCount = student.staffNotes?.length || 0;
  const completedTitle = (history || [])
    .filter((e) => e.completed === true)
    .map((e) => `${e.termLabel} ${e.course} ${e.className || ''}`.trim())
    .join('\n');

  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {student.caution && (
        <Badge variant="outline" className={`${BADGE} bg-rose-100 text-rose-800 border-rose-300`} title={student.cautionReason || '요주의 학생'}>
          <AlertTriangle className="w-3 h-3 mr-0.5" />요주의
        </Badge>
      )}
      {student.level && (
        <Badge variant="outline" className={`${BADGE} bg-slate-100 text-slate-800 border-slate-300`} title="반 편성 참고 수준">수준 {student.level}</Badge>
      )}
      {noteCount > 0 && (
        <Badge variant="outline" className={`${BADGE} bg-sky-50 text-sky-800 border-sky-300`} title="교직원 메모">
          <MessageSquareText className="w-3 h-3 mr-0.5" />{noteCount}
        </Badge>
      )}
      {showHistory && sum.completedCount > 0 && (
        <Badge variant="outline" className={`${BADGE} bg-emerald-50 text-emerald-800 border-emerald-300`} title={completedTitle}>
          <GraduationCap className="w-3 h-3 mr-0.5" />수료 {sum.completedCount}회
        </Badge>
      )}
      {showHistory && !student.caution && sum.pastCaution && (
        <Badge variant="outline" className={`${BADGE} bg-white text-rose-700 border-rose-300`} title={`${sum.pastCaution.termLabel}: ${sum.pastCaution.cautionReason || '요주의'}`}>
          지난 학기 요주의
        </Badge>
      )}
    </span>
  );
}
