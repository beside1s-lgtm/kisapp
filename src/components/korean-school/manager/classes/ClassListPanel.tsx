'use client';

import { useMemo, useState } from 'react';
import { FileCheck2, FileX2, LayoutGrid, Pencil, Plus, Trash2, Wand2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { ksClassName, ksGradeLabel } from '@/lib/korean-school/constants';
import type { KsSender } from '@/lib/korean-school/notify';
import { gradeSortKey, sortClasses } from '@/lib/korean-school/rules';
import { deleteKoreanSchoolClass, saveKoreanSchoolClass } from '@/lib/services/koreanSchoolService';
import type { KoreanSchoolClass, KoreanSchoolInstructor, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import { EmptyNote, SectionCard } from '../../shared/SectionCard';
import { ClassEditDialog } from './ClassEditDialog';

/** 학급 목록: 만들기 · 담임 배정 · 삭제 */
export function ClassListPanel({ term, classes, students, instructors, me }: {
  term: KoreanSchoolTerm;
  classes: KoreanSchoolClass[];
  students: KoreanSchoolStudent[];
  instructors: KoreanSchoolInstructor[];
  me: KsSender;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<KoreanSchoolClass | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<KoreanSchoolClass | null>(null);
  const [autoOpen, setAutoOpen] = useState(false);

  const sorted = useMemo(() => sortClasses(classes, term.courses), [classes, term.courses]);
  const enrolled = students.filter((s) => s.status === 'enrolled');
  const countOf = (classId: string) => enrolled.filter((s) => s.classId === classId).length;

  const missingGroups = useMemo(() => {
    const have = new Set(classes.map((c) => `${c.course}|${c.grade}`));
    const map = new Map<string, { course: string; grade: string; count: number }>();
    enrolled.forEach((s) => {
      const key = `${s.course}|${s.grade}`;
      if (have.has(key)) return;
      map.set(key, { course: s.course, grade: s.grade, count: (map.get(key)?.count || 0) + 1 });
    });
    return [...map.values()].sort((a, b) => a.course.localeCompare(b.course, 'ko') || gradeSortKey(a.grade) - gradeSortKey(b.grade));
  }, [classes, enrolled]);

  return (
    <SectionCard
      title={`학급 (${classes.length}개)`}
      icon={<LayoutGrid className="w-4 h-4" />}
      description="학급을 만들고 담임을 정합니다. 담임에게는 KIS 메신저로 배정 알림이 갑니다."
      actions={
        <>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAutoOpen(true)} disabled={!missingGroups.length}>
            <Wand2 className="w-3.5 h-3.5 mr-1" />신청 학년별 1반씩 만들기
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={() => { setEditing(null); setEditOpen(true); }}>
            <Plus className="w-3.5 h-3.5 mr-1" />학급 만들기
          </Button>
        </>
      }
    >
      {sorted.length ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
          {sorted.map((c) => (
            <div key={c.id} className="border border-slate-200 rounded-xl p-2.5 flex flex-col gap-1.5 bg-slate-50/60">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-black text-slate-900 text-sm truncate">{c.name}</div>
                  <div className="text-[11px] text-slate-600">{c.course} · {ksGradeLabel(c.grade)}{c.room ? ` · ${c.room}` : ''}</div>
                </div>
                <Badge variant="outline" className="bg-white text-slate-800 border-slate-300 text-[11px] font-bold whitespace-nowrap shrink-0">{countOf(c.id)}명</Badge>
              </div>
              <div className="text-xs text-slate-800 break-keep">
                담임 {c.homeroomNames?.length ? <b>{c.homeroomNames.join(', ')}</b> : <span className="font-bold text-destructive">미배정</span>}
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className={`inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap ${c.curriculumPlan ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {c.curriculumPlan ? <FileCheck2 className="w-3.5 h-3.5" /> : <FileX2 className="w-3.5 h-3.5" />}
                  운영계획 {c.curriculumPlan ? '제출' : '미제출'}
                </span>
                <div className="flex gap-0.5">
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => { setEditing(c); setEditOpen(true); }} aria-label={`${c.name} 수정`}><Pencil className="w-3.5 h-3.5" /></Button>
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-rose-700" onClick={() => setDeleteTarget(c)} aria-label={`${c.name} 삭제`}><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyNote>아직 학급이 없습니다. 신청 마감 후 [신청 학년별 1반씩 만들기] 또는 [학급 만들기]로 시작하세요.</EmptyNote>
      )}

      <ClassEditDialog term={term} open={editOpen} onOpenChange={setEditOpen} cls={editing} classes={classes} instructors={instructors} me={me} />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`${deleteTarget?.name || ''}을(를) 삭제할까요?`}
        description={`배정된 학생 ${deleteTarget ? countOf(deleteTarget.id) : 0}명은 미배정으로 돌아갑니다. 이미 쓴 출석부·평가 기록은 남지만 화면에서는 보이지 않습니다.`}
        confirmLabel="삭제"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await deleteKoreanSchoolClass(term.id, deleteTarget.id, students.filter((s) => s.classId === deleteTarget.id).map((s) => s.id));
            toast({ title: '학급을 삭제했습니다' });
          } catch (err: any) {
            toast({ variant: 'destructive', title: '삭제하지 못했습니다', description: err?.message || String(err) });
          }
        }}
      />
      <ConfirmDialog
        open={autoOpen}
        onOpenChange={setAutoOpen}
        title={`학급 ${missingGroups.length}개를 만들까요?`}
        description={<ul className="list-disc pl-5 space-y-0.5">{missingGroups.map((g) => <li key={`${g.course}|${g.grade}`}>{ksClassName(g.course, g.grade, '1')} (확정 {g.count}명)</li>)}</ul>}
        confirmLabel="만들기"
        onConfirm={async () => {
          try {
            for (const g of missingGroups) {
              await saveKoreanSchoolClass(term.id, { course: g.course, grade: g.grade, classNum: '1', name: ksClassName(g.course, g.grade, '1'), homeroomEmails: [], homeroomNames: [] });
            }
            toast({ title: `학급 ${missingGroups.length}개를 만들었습니다`, description: '이제 담임을 정하고 학생을 배정하세요.' });
          } catch (err: any) {
            toast({ variant: 'destructive', title: '학급을 만들지 못했습니다', description: err?.message || String(err) });
          }
        }}
      />
    </SectionCard>
  );
}
