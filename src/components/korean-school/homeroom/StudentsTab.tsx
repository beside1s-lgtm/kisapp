'use client';

import { useState } from 'react';
import { Lock, NotebookPen, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useKoreanSchoolHistory } from '@/hooks/use-korean-school';
import { ksPersonKey } from '@/lib/services/koreanSchoolRecordService';
import type { KoreanSchoolClass, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { EmptyNote, SectionCard } from '../shared/SectionCard';
import { StudentBadges } from '../shared/student-record/StudentBadges';
import { StudentRecordDialog } from '../shared/student-record/StudentRecordDialog';

/** 담임 학생 관리: 메모 · 요주의 · 반 편성 참고 수준 · 지난 학기 기록 (교직원 전용) */
export function StudentsTab({ term, cls, students, me, canManage }: {
  term: KoreanSchoolTerm;
  cls: KoreanSchoolClass;
  students: KoreanSchoolStudent[];
  me: { email: string; name?: string };
  canManage: boolean;
}) {
  const { history, loading } = useKoreanSchoolHistory(term.id, true);
  const [recordId, setRecordId] = useState<string | null>(null);
  const recordStudent = students.find((s) => s.id === recordId) || null;

  return (
    <SectionCard
      title={`학생 관리 (${students.length}명)`}
      icon={<UsersRound className="w-4 h-4" />}
      description="학생마다 수업 태도·학습 상황 메모를 남기고, 요주의 학생과 반 편성 참고 수준을 표시합니다. 다음 학기 반 편성 때 담당자가 참고합니다."
    >
      <p className="flex items-center gap-1 text-xs font-bold text-rose-800">
        <Lock className="w-3.5 h-3.5 shrink-0" />교직원만 보는 기록입니다. 학부모에게는 보이지 않습니다.
      </p>
      {students.length ? (
        <ul className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
          {students.map((s) => {
            const notes = [...(s.staffNotes || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            return (
              <li key={s.id} className="flex items-center gap-2 px-2.5 py-2">
                <span className="w-7 text-center text-xs font-bold text-slate-600 shrink-0">{s.number ?? '-'}</span>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-sm font-bold text-slate-900">{s.name}</span>
                    {s.gender && <span className="text-xs text-slate-600">({s.gender})</span>}
                    <StudentBadges student={s} history={history.get(ksPersonKey(s))} />
                  </div>
                  {notes[0] && <p className="text-xs text-slate-700 truncate">최근 메모: {notes[0].text}</p>}
                </div>
                <Button size="sm" variant="outline" className="h-11 sm:h-9 shrink-0 text-xs" onClick={() => setRecordId(s.id)}>
                  <NotebookPen className="w-3.5 h-3.5 mr-1" />기록
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyNote>이 학급에 배정된 학생이 없습니다.</EmptyNote>
      )}

      <StudentRecordDialog
        termId={term.id}
        student={recordStudent}
        className={cls.name}
        history={history}
        historyLoading={loading}
        me={me}
        canManage={canManage}
        onOpenChange={(v) => !v && setRecordId(null)}
      />
    </SectionCard>
  );
}
