'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Award, Medal, Plus, Printer, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { KS_PERFECT_ATTENDANCE_TITLE } from '@/lib/korean-school/constants';
import { todayYmd } from '@/lib/korean-school/format';
import { printAwardList } from '@/lib/korean-school/printing';
import { buildAttendanceSummaries, getClassDates, isPerfectAttendance, sortClasses } from '@/lib/korean-school/rules';
import { addKoreanSchoolAwards, deleteKoreanSchoolAwards } from '@/lib/services/koreanSchoolClassService';
import type { KoreanSchoolAttendance, KoreanSchoolAward, KoreanSchoolClass, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import { EmptyNote, SectionCard } from '../../shared/SectionCard';
import { AwardDialog } from './AwardDialog';

/** 수상: 개근상 자동 판별(출석부 기준) + 수상자 직접 입력 + 수상자 명단 인쇄 */
export function AwardsCard({ term, classes, students, attendance, awards }: {
  term: KoreanSchoolTerm;
  classes: KoreanSchoolClass[];
  students: KoreanSchoolStudent[];
  attendance: KoreanSchoolAttendance[];
  awards: KoreanSchoolAward[];
}) {
  const { toast } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [confirmPerfect, setConfirmPerfect] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<KoreanSchoolAward | null>(null);
  const sorted = useMemo(() => sortClasses(classes, term.courses), [classes, term.courses]);

  const { candidates, gaps } = useMemo(() => {
    const today = todayYmd();
    const awarded = new Set(awards.filter((a) => a.kind === 'perfect_attendance').map((a) => a.studentId));
    const list: { student: KoreanSchoolStudent; cls: KoreanSchoolClass; days: number }[] = [];
    const missing: { cls: KoreanSchoolClass; missing: number }[] = [];
    sorted.forEach((cls) => {
      const members = students.filter((s) => s.status === 'enrolled' && s.classId === cls.id);
      const docs = attendance.filter((d) => d.classId === cls.id);
      const summaries = buildAttendanceSummaries(members.map((s) => s.id), docs);
      members.forEach((s) => {
        if (!awarded.has(s.id) && isPerfectAttendance(summaries[s.id])) list.push({ student: s, cls, days: summaries[s.id].recordedDays });
      });
      const saved = new Set(docs.map((d) => d.date));
      const pastDates = getClassDates(term, cls).filter((d) => d <= today);
      const notSaved = pastDates.filter((d) => !saved.has(d)).length;
      if (members.length && notSaved) missing.push({ cls, missing: notSaved });
    });
    return { candidates: list, gaps: missing };
  }, [sorted, students, attendance, awards, term]);

  const sortedAwards = useMemo(() => [...awards].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'perfect_attendance' ? 1 : -1) || a.title.localeCompare(b.title, 'ko') || String(a.className || '').localeCompare(String(b.className || ''), 'ko') || a.studentName.localeCompare(b.studentName, 'ko')), [awards]);

  return (
    <SectionCard
      title={`수상 (${awards.length}건)`}
      icon={<Award className="w-4 h-4" />}
      description="개근상은 담임 출석부에서 결석·지각·조퇴가 한 번도 없는 학생을 자동으로 찾습니다. 출석부를 쓴 날만 셉니다."
      actions={
        <>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => { if (!printAwardList(term, sortedAwards)) toast({ variant: 'destructive', title: '팝업이 막혔습니다', description: '브라우저에서 팝업을 허용해 주세요.' }); }} disabled={!awards.length}>
            <Printer className="w-3.5 h-3.5 mr-1" />수상자 명단 인쇄
          </Button>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAddOpen(true)}>
            <Plus className="w-3.5 h-3.5 mr-1" />수상자 입력
          </Button>
          <Button size="sm" variant="gold" className="h-8 text-xs" onClick={() => setConfirmPerfect(true)} disabled={!candidates.length}>
            <Medal className="w-3.5 h-3.5 mr-1" />개근상 {candidates.length}명 등록
          </Button>
        </>
      }
    >
      {gaps.length > 0 && (
        <div className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 break-keep">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>출석부를 쓰지 않은 수업일이 있어 개근 판별이 정확하지 않을 수 있습니다: {gaps.map((g) => `${g.cls.name} ${g.missing}일`).join(', ')}</span>
        </div>
      )}
      {candidates.length > 0 && (
        <div className="flex flex-wrap gap-1">
          <span className="text-xs font-bold text-slate-700 mr-1">개근 후보</span>
          {candidates.map((c) => (
            <Badge key={c.student.id} variant="outline" className="bg-amber-50 text-amber-900 border-amber-300 text-[11px] font-bold whitespace-nowrap">{c.cls.name} {c.student.name} ({c.days}일)</Badge>
          ))}
        </div>
      )}
      {sortedAwards.length ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <Table className="min-w-[620px]">
            <TableHeader>
              <TableRow className="bg-slate-100">
                <TableHead className="text-xs whitespace-nowrap">상</TableHead>
                <TableHead className="text-xs whitespace-nowrap">학급</TableHead>
                <TableHead className="text-xs whitespace-nowrap">이름</TableHead>
                <TableHead className="text-xs">공적</TableHead>
                <TableHead className="text-xs whitespace-nowrap text-right">삭제</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedAwards.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="text-xs font-bold whitespace-nowrap">{a.title}{a.kind === 'perfect_attendance' && <span className="ml-1 text-[10px] font-normal text-slate-500">자동</span>}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{a.className || '-'}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{a.studentName}</TableCell>
                  <TableCell className="text-xs break-keep">{a.note || '-'}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-rose-700" onClick={() => setDeleteTarget(a)} aria-label="삭제"><Trash2 className="w-3.5 h-3.5" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyNote>등록한 수상자가 없습니다.</EmptyNote>
      )}

      <AwardDialog term={term} classes={classes} students={students} open={addOpen} onOpenChange={setAddOpen} />
      <ConfirmDialog
        open={confirmPerfect}
        onOpenChange={setConfirmPerfect}
        title={`개근상 ${candidates.length}명을 등록할까요?`}
        description="출석부 기준 결석·지각·조퇴가 없는 학생입니다. 등록 후에도 한 명씩 지울 수 있습니다."
        confirmLabel="등록"
        onConfirm={async () => {
          try {
            await addKoreanSchoolAwards(term.id, candidates.map((c) => ({ title: KS_PERFECT_ATTENDANCE_TITLE, kind: 'perfect_attendance' as const, studentId: c.student.id, studentName: c.student.name, classId: c.cls.id, className: c.cls.name, note: `수업 ${c.days}일 모두 출석` })));
            toast({ title: `개근상 ${candidates.length}명을 등록했습니다` });
          } catch (err: any) {
            toast({ variant: 'destructive', title: '등록하지 못했습니다', description: err?.message || String(err) });
          }
        }}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`${deleteTarget?.studentName || ''} 학생의 ${deleteTarget?.title || ''}을(를) 지울까요?`}
        confirmLabel="삭제"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await deleteKoreanSchoolAwards(term.id, [deleteTarget.id]);
            toast({ title: '삭제했습니다' });
          } catch (err: any) {
            toast({ variant: 'destructive', title: '삭제하지 못했습니다', description: err?.message || String(err) });
          }
        }}
      />
    </SectionCard>
  );
}
