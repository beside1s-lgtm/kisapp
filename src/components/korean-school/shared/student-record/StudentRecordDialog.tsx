'use client';

import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ksGradeLabel } from '@/lib/korean-school/constants';
import { ksPersonKey, type KsActor, type KsHistoryEntry } from '@/lib/services/koreanSchoolRecordService';
import type { KoreanSchoolStudent } from '@/lib/types/koreanSchool';
import { StudentFlagsForm } from './StudentFlagsForm';
import { StudentHistorySection } from './StudentHistorySection';
import { StudentNotesSection } from './StudentNotesSection';

/** 학생 기록 (교직원 전용): 반 편성 참고 수준 · 요주의 · 메모 · 지난 학기 수료 이력 */
export function StudentRecordDialog({ termId, student, className, history, historyLoading, me, canManage, onOpenChange }: {
  termId: string;
  student: KoreanSchoolStudent | null; // 실시간 목록에서 찾은 최신 학생 문서 (null이면 닫힘)
  className?: string;
  history: Map<string, KsHistoryEntry[]>;
  historyLoading?: boolean;
  me: KsActor;
  canManage: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const entries = student ? history.get(ksPersonKey(student)) || [] : [];

  return (
    <Dialog open={!!student} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        {student && (
          <>
            <DialogHeader>
              <DialogTitle className="break-keep">
                {student.name} <span className="text-sm font-normal text-slate-600">{student.course} · {ksGradeLabel(student.grade)}{className ? ` · ${className}` : ''}</span>
              </DialogTitle>
              <DialogDescription className="flex items-center gap-1 text-xs font-bold text-rose-800">
                <Lock className="w-3.5 h-3.5 shrink-0" />교직원만 보는 기록입니다. 학부모 화면·통지표·엑셀에는 나오지 않습니다.
              </DialogDescription>
            </DialogHeader>

            <section className="space-y-2 rounded-xl border border-slate-200 p-3">
              <h3 className="text-sm font-black text-slate-900">반 편성 참고</h3>
              <StudentFlagsForm termId={termId} student={student} />
            </section>

            <section className="space-y-2 rounded-xl border border-slate-200 p-3">
              <h3 className="text-sm font-black text-slate-900">이번 학기 메모</h3>
              <StudentNotesSection termId={termId} student={student} me={me} canManage={canManage} />
            </section>

            <section className="space-y-2 rounded-xl border border-slate-200 p-3">
              <h3 className="text-sm font-black text-slate-900">지난 학기 기록</h3>
              <StudentHistorySection entries={entries} loading={historyLoading} />
            </section>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>닫기</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
