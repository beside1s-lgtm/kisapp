'use client';

import { useMemo, useState } from 'react';
import { ListOrdered, Loader2, NotebookPen, Search, Shuffle, UsersRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { ksGradeLabel } from '@/lib/korean-school/constants';
import { autoAssignStudents, mergeUpdates, placementTargets, renumberClasses } from '@/lib/korean-school/placement';
import { gradeSortKey, sortClasses } from '@/lib/korean-school/rules';
import { updateKoreanSchoolStudents } from '@/lib/services/koreanSchoolService';
import { ksPersonKey, type KsActor, type KsHistoryEntry } from '@/lib/services/koreanSchoolRecordService';
import type { KoreanSchoolClass, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { EmptyNote, SectionCard } from '../../shared/SectionCard';
import { StudentBadges } from '../../shared/student-record/StudentBadges';
import { StudentRecordDialog } from '../../shared/student-record/StudentRecordDialog';
import { ClassBalanceSummary } from './ClassBalanceSummary';

const UNASSIGNED = '__none__';

/** 학생 반 배정: 자동 배정 · 개별 이동 · 번호 정리 */
export function StudentPlacementPanel({ term, classes, students, history, historyLoading, me }: {
  term: KoreanSchoolTerm;
  classes: KoreanSchoolClass[];
  students: KoreanSchoolStudent[];
  history: Map<string, KsHistoryEntry[]>;
  historyLoading?: boolean;
  me: KsActor;
}) {
  const { toast } = useToast();
  const [course, setCourse] = useState('all');
  const [view, setView] = useState<'all' | 'unassigned' | string>('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [recordId, setRecordId] = useState<string | null>(null);
  const recordStudent = students.find((s) => s.id === recordId) || null;

  const sortedClasses = useMemo(() => sortClasses(classes, term.courses), [classes, term.courses]);
  const classIds = useMemo(() => new Set(classes.map((c) => c.id)), [classes]);
  const enrolled = useMemo(() => placementTargets(students), [students]);
  const unassignedCount = enrolled.filter((s) => !s.classId || !classIds.has(s.classId)).length;

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrolled
      .filter((s) => course === 'all' || s.course === course)
      .filter((s) => view === 'all' || (view === 'unassigned' ? !s.classId || !classIds.has(s.classId) : s.classId === view))
      .filter((s) => !q || s.name.toLowerCase().includes(q) || String(s.nameEn || '').toLowerCase().includes(q))
      .sort((a, b) => a.course.localeCompare(b.course, 'ko') || gradeSortKey(a.grade) - gradeSortKey(b.grade) || (a.number ?? 999) - (b.number ?? 999) || a.name.localeCompare(b.name, 'ko'));
  }, [enrolled, course, view, search, classIds]);

  const run = async (key: string, fn: () => Promise<string | null>) => {
    setBusy(key);
    try {
      const msg = await fn();
      if (msg) toast({ title: msg });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setBusy(null);
    }
  };

  const autoAssign = () => run('auto', async () => {
    const { updates, noClass } = autoAssignStudents(students, classes);
    if (!updates.length) return noClass.length ? `학급이 없는 강좌·학년의 학생 ${noClass.length}명은 배정하지 못했습니다.` : '배정할 학생이 없습니다.';
    const touched = Array.from(new Set(updates.map((u) => u.patch.classId as string)));
    await updateKoreanSchoolStudents(term.id, mergeUpdates(updates, renumberClasses(students, touched, updates)));
    return `${updates.length}명을 배정했습니다${noClass.length ? ` (학급 없음 ${noClass.length}명)` : ''}`;
  });

  const renumberAll = () => run('renumber', async () => {
    const updates = renumberClasses(students, classes.map((c) => c.id));
    if (!updates.length) return '번호가 이미 정리되어 있습니다.';
    await updateKoreanSchoolStudents(term.id, updates);
    return `${updates.length}명의 번호를 정리했습니다`;
  });

  const move = (s: KoreanSchoolStudent, target: string) => run(s.id, async () => {
    const classId = target === UNASSIGNED ? null : target;
    const base = [{ id: s.id, patch: { classId, number: null } }];
    const touched = [classId, s.classId].filter((id): id is string => !!id && classIds.has(id));
    await updateKoreanSchoolStudents(term.id, mergeUpdates(base, renumberClasses(students, touched, base)));
    return null;
  });

  return (
    <SectionCard
      title={`학생 배정 (확정 ${enrolled.length}명 · 미배정 ${unassignedCount}명)`}
      icon={<UsersRound className="w-4 h-4" />}
      description="자동 배정은 미배정 학생을 같은 강좌·학년 학급에 인원·요주의·수준·성별을 고르게 나눕니다. 수준과 요주의는 이름 옆 [기록]에서 정합니다. 반 안 번호는 이름 가나다순입니다."
      actions={
        <>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={renumberAll} disabled={!!busy || !classes.length}>
            {busy === 'renumber' ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <ListOrdered className="w-3.5 h-3.5 mr-1" />}번호 정리
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={autoAssign} disabled={!!busy || !classes.length || !unassignedCount}>
            {busy === 'auto' ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Shuffle className="w-3.5 h-3.5 mr-1" />}미배정 {unassignedCount}명 자동 배정
          </Button>
        </>
      }
    >
      <div className="flex items-center gap-1.5 flex-wrap">
        <Select value={course} onValueChange={setCourse}>
          <SelectTrigger className="h-8 w-[104px] text-xs shrink-0"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">전체 강좌</SelectItem>
            {term.courses.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={view} onValueChange={setView}>
          <SelectTrigger className="h-8 w-[150px] text-xs shrink-0"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">전체 학생</SelectItem>
            <SelectItem value="unassigned">미배정만</SelectItem>
            {sortedClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="relative flex-1 min-w-[140px]">
          <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="이름 검색" className="h-8 text-xs pl-7" />
        </div>
      </div>

      <ClassBalanceSummary classes={classes} students={students} courses={term.courses} course={course} />

      {rows.length ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow className="bg-slate-100">
                <TableHead className="text-xs whitespace-nowrap">강좌·학년</TableHead>
                <TableHead className="text-xs whitespace-nowrap">이름</TableHead>
                <TableHead className="text-xs whitespace-nowrap">성별</TableHead>
                <TableHead className="text-xs whitespace-nowrap">번호</TableHead>
                <TableHead className="text-xs whitespace-nowrap">배정 학급</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s) => {
                const options = sortedClasses.filter((c) => c.course === s.course);
                const assigned = s.classId && classIds.has(s.classId) ? s.classId : UNASSIGNED;
                return (
                  <TableRow key={s.id}>
                    <TableCell className="text-xs whitespace-nowrap">{s.course} · {ksGradeLabel(s.grade)}</TableCell>
                    <TableCell className="text-xs font-bold whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <span>{s.name}</span>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 shrink-0" onClick={() => setRecordId(s.id)} aria-label={`${s.name} 학생 기록`} title="학생 기록">
                          <NotebookPen className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                      <StudentBadges student={s} history={history.get(ksPersonKey(s))} />
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">{s.gender || '-'}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap">{assigned !== UNASSIGNED ? s.number ?? '-' : '-'}</TableCell>
                    <TableCell className="text-xs">
                      <div className="flex items-center gap-1.5">
                        <Select value={assigned} onValueChange={(v) => move(s, v)} disabled={busy === s.id}>
                          <SelectTrigger className={`h-8 w-[170px] text-xs ${assigned === UNASSIGNED ? 'border-amber-400 bg-amber-50' : ''}`}><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value={UNASSIGNED}>미배정</SelectItem>
                            {options.map((c) => (
                              <SelectItem key={c.id} value={c.id}>{c.name}{c.grade !== s.grade ? ' (다른 학년)' : ''}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {busy === s.id && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />}
                        {assigned !== UNASSIGNED && classes.find((c) => c.id === assigned)?.grade !== s.grade && (
                          <Badge variant="outline" className="bg-amber-50 text-amber-900 border-amber-300 text-[10px] whitespace-nowrap">학년 다름</Badge>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyNote>{enrolled.length ? '조건에 맞는 학생이 없습니다.' : '확정된 학생이 없습니다. [수강 신청] 탭에서 신청 학생을 먼저 확정해 주세요.'}</EmptyNote>
      )}

      <StudentRecordDialog
        termId={term.id}
        student={recordStudent}
        className={recordStudent?.classId ? classes.find((c) => c.id === recordStudent.classId)?.name : undefined}
        history={history}
        historyLoading={historyLoading}
        me={me}
        canManage
        onOpenChange={(v) => !v && setRecordId(null)}
      />
    </SectionCard>
  );
}
