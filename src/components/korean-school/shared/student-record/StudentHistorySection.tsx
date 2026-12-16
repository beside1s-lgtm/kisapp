'use client';

import { Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ksGradeLabel } from '@/lib/korean-school/constants';
import type { KsHistoryEntry } from '@/lib/services/koreanSchoolRecordService';
import { NoteItem } from './StudentNotesSection';

function completionBadge(e: KsHistoryEntry) {
  if (e.status === 'cancelled') return { text: '신청 취소', cls: 'bg-slate-100 text-slate-600 border-slate-300' };
  if (e.completed === true) return { text: '수료', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
  if (e.completed === false) return { text: '미수료', cls: 'bg-amber-100 text-amber-900 border-amber-300' };
  return { text: e.termClosed ? '기록 없음' : '진행 중', cls: 'bg-sky-50 text-sky-800 border-sky-300' };
}

/** 다른 학기 기록: 수료 여부 · 학급 · 수준 · 요주의 · 메모 (읽기 전용) */
export function StudentHistorySection({ entries, loading }: { entries: KsHistoryEntry[]; loading?: boolean }) {
  if (loading && !entries.length) {
    return <p className="flex items-center gap-1.5 text-xs text-slate-600"><Loader2 className="w-3.5 h-3.5 animate-spin" />지난 학기 기록을 찾는 중…</p>;
  }
  if (!entries.length) return <p className="text-xs text-slate-600">다른 학기 기록이 없습니다. (이름과 보호자 전화번호가 같은 신청만 같은 학생으로 찾습니다)</p>;
  return (
    <ul className="space-y-2">
      {entries.map((e) => {
        const badge = completionBadge(e);
        return (
          <li key={`${e.termId}_${e.studentId}`} className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-black text-slate-900">{e.termLabel}</span>
              <span className="text-slate-700">{e.course} · {ksGradeLabel(e.grade)}{e.className ? ` · ${e.className}` : ''}</span>
              <Badge variant="outline" className={`${badge.cls} text-[10px] font-bold whitespace-nowrap`}>{badge.text}</Badge>
              {e.level && <Badge variant="outline" className="bg-white text-slate-800 border-slate-300 text-[10px] font-bold whitespace-nowrap">수준 {e.level}</Badge>}
              {e.caution && (
                <Badge variant="outline" className="bg-rose-100 text-rose-800 border-rose-300 text-[10px] font-bold whitespace-nowrap">요주의{e.cautionReason ? `: ${e.cautionReason}` : ''}</Badge>
              )}
            </div>
            {e.notes.length > 0 && (
              <ul className="space-y-1">
                {[...e.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((n) => <NoteItem key={n.id} note={n} />)}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
