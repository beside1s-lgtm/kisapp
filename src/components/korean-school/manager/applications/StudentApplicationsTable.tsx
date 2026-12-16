'use client';

import { useMemo, useState } from 'react';
import { Bus, CheckCheck, Download, Loader2, NotebookPen, Pencil, RotateCcw, Search, UserPlus, Users, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { KS_STUDENT_STATUS_LABELS, ksGradeLabel } from '@/lib/korean-school/constants';
import { exportKoreanSchoolStudents } from '@/lib/korean-school/excel';
import { formatDateTime } from '@/lib/korean-school/format';
import { gradeSortKey } from '@/lib/korean-school/rules';
import { updateKoreanSchoolStudents } from '@/lib/services/koreanSchoolService';
import { ksPersonKey, type KsActor, type KsHistoryEntry } from '@/lib/services/koreanSchoolRecordService';
import type { KoreanSchoolClass, KoreanSchoolStudent, KoreanSchoolTerm, KsStudentStatus } from '@/lib/types/koreanSchool';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import { EmptyNote, SectionCard } from '../../shared/SectionCard';
import { StudentBadges } from '../../shared/student-record/StudentBadges';
import { StudentRecordDialog } from '../../shared/student-record/StudentRecordDialog';
import { StudentFormDialog } from './StudentFormDialog';
import { StudentImportButton } from './StudentImportButton';

const STATUS_STYLE: Record<KsStudentStatus, string> = {
  applied: 'bg-amber-100 text-amber-900 border-amber-300',
  enrolled: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-300',
};

/** 수강 신청 명단: 확정·취소 처리, 직접 등록, 엑셀 */
export function StudentApplicationsTable({ term, students, classes, history, historyLoading, me }: {
  term: KoreanSchoolTerm;
  students: KoreanSchoolStudent[];
  classes: KoreanSchoolClass[];
  history: Map<string, KsHistoryEntry[]>;
  historyLoading?: boolean;
  me: KsActor;
}) {
  const { toast } = useToast();
  const [course, setCourse] = useState('all');
  const [grade, setGrade] = useState('all');
  const [status, setStatus] = useState<'all' | KsStudentStatus>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<KoreanSchoolStudent | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<KoreanSchoolStudent | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [recordId, setRecordId] = useState<string | null>(null);
  const recordStudent = students.find((s) => s.id === recordId) || null;
  const classById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => course === 'all' || s.course === course)
      .filter((s) => grade === 'all' || s.grade === grade)
      .filter((s) => status === 'all' || s.status === status)
      .filter((s) => !q || [s.name, s.nameEn, s.phone, s.address, s.parentName].some((v) => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => a.course.localeCompare(b.course, 'ko') || gradeSortKey(a.grade) - gradeSortKey(b.grade) || a.name.localeCompare(b.name, 'ko'));
  }, [students, course, grade, status, search]);

  const active = students.filter((s) => s.status !== 'cancelled');
  const applied = students.filter((s) => s.status === 'applied');
  const stats = term.courses.map((c) => ({ course: c, count: active.filter((s) => s.course === c).length }));

  const setStatusFor = async (s: KoreanSchoolStudent, next: KsStudentStatus) => {
    setBusyId(s.id);
    try {
      await updateKoreanSchoolStudents(term.id, [{ id: s.id, patch: next === 'cancelled' ? { status: next, classId: null, number: null } : { status: next } }]);
      toast({ title: `${s.name} 학생을 ${KS_STUDENT_STATUS_LABELS[next]} 처리했습니다` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '처리하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SectionCard
      title={`수강 신청 명단 (${active.length}명)`}
      icon={<Users className="w-4 h-4" />}
      description="신청서는 '신청' 상태로 들어옵니다. 확정한 학생만 반 편성에 나타납니다."
      actions={
        <>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => exportKoreanSchoolStudents(term, filtered, classes)} disabled={!filtered.length}>
            <Download className="w-3.5 h-3.5 mr-1" />엑셀
          </Button>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
            <UserPlus className="w-3.5 h-3.5 mr-1" />직접 등록
          </Button>
          <StudentImportButton term={term} students={students} />
          <Button size="sm" className="h-8 text-xs" onClick={() => setConfirmAll(true)} disabled={!applied.length}>
            <CheckCheck className="w-3.5 h-3.5 mr-1" />신청 {applied.length}명 모두 확정
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-1.5">
        {stats.map((s) => (
          <Badge key={s.course} variant="outline" className="bg-slate-50 text-slate-800 border-slate-300 text-xs font-bold whitespace-nowrap">{s.course} {s.count}명</Badge>
        ))}
        <Badge variant="outline" className="bg-sky-50 text-sky-800 border-sky-300 text-xs font-bold whitespace-nowrap">
          <Bus className="w-3 h-3 mr-1" />버스 {active.filter((s) => s.busUse).length}명
        </Badge>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <Select value={course} onValueChange={setCourse}>
          <SelectTrigger className="h-8 w-[104px] text-xs shrink-0"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">전체 강좌</SelectItem>
            {term.courses.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={grade} onValueChange={setGrade}>
          <SelectTrigger className="h-8 w-[96px] text-xs shrink-0"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">전체 학년</SelectItem>
            {term.grades.map((g) => <SelectItem key={g} value={g}>{ksGradeLabel(g)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="h-8 w-[92px] text-xs shrink-0"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">전체 상태</SelectItem>
            {(Object.keys(KS_STUDENT_STATUS_LABELS) as KsStudentStatus[]).map((s) => <SelectItem key={s} value={s}>{KS_STUDENT_STATUS_LABELS[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="relative flex-1 min-w-[140px]">
          <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="이름·전화·주소 검색" className="h-8 text-xs pl-7" />
        </div>
      </div>

      {filtered.length ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <Table className="min-w-[1000px]">
            <TableHeader>
              <TableRow className="bg-slate-100">
                <TableHead className="text-xs whitespace-nowrap">상태</TableHead>
                <TableHead className="text-xs whitespace-nowrap">강좌·학년</TableHead>
                <TableHead className="text-xs whitespace-nowrap">이름</TableHead>
                <TableHead className="text-xs whitespace-nowrap">전화번호</TableHead>
                <TableHead className="text-xs">주소</TableHead>
                <TableHead className="text-xs whitespace-nowrap">버스</TableHead>
                <TableHead className="text-xs whitespace-nowrap">배정 학급</TableHead>
                <TableHead className="text-xs whitespace-nowrap">신청 일시</TableHead>
                <TableHead className="text-xs whitespace-nowrap text-right">관리</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => (
                <TableRow key={s.id} className={s.status === 'cancelled' ? 'opacity-60' : ''}>
                  <TableCell><Badge variant="outline" className={`${STATUS_STYLE[s.status]} text-[11px] font-bold whitespace-nowrap`}>{KS_STUDENT_STATUS_LABELS[s.status]}</Badge></TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{s.course} · {ksGradeLabel(s.grade)}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap font-bold text-slate-900">
                    {s.name}{s.gender ? <span className="ml-1 font-normal text-slate-600">({s.gender})</span> : null}
                    {s.source === 'manual' && <span className="ml-1 text-[10px] font-normal text-slate-500">직접</span>}
                    <div className="mt-0.5"><StudentBadges student={s} history={history.get(ksPersonKey(s))} /></div>
                    {s.parentName && <div className="text-[11px] font-normal text-slate-600">보호자 {s.parentName}</div>}
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{s.phone}</TableCell>
                  <TableCell className="text-xs max-w-[220px] break-keep">{s.address}{s.memo && <div className="text-[11px] text-slate-500 mt-0.5">메모: {s.memo}</div>}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{s.busUse ? <span className="font-bold text-sky-700">이용</span> : '-'}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{s.classId ? classById.get(s.classId)?.name || '-' : '-'}</TableCell>
                  <TableCell className="text-[11px] whitespace-nowrap text-slate-600">{formatDateTime(s.submittedAt)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {busyId === s.id && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />}
                      {s.status === 'applied' && (
                        <Button size="sm" className="h-7 px-2 text-[11px]" disabled={busyId === s.id} onClick={() => setStatusFor(s, 'enrolled')}>확정</Button>
                      )}
                      {s.status === 'cancelled' ? (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" disabled={busyId === s.id} onClick={() => setStatusFor(s, 'applied')}>
                          <RotateCcw className="w-3 h-3 mr-0.5" />되살리기
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-[11px] text-rose-700" disabled={busyId === s.id} onClick={() => setCancelTarget(s)}>
                          <XCircle className="w-3 h-3 mr-0.5" />취소
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setRecordId(s.id)} aria-label="학생 기록 (메모·요주의·지난 학기)" title="학생 기록">
                        <NotebookPen className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => { setEditing(s); setFormOpen(true); }} aria-label="수정">
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyNote>{students.length ? '조건에 맞는 학생이 없습니다.' : '아직 신청한 학생이 없습니다. 신청 링크를 안내문으로 보내 주세요.'}</EmptyNote>
      )}

      <StudentFormDialog term={term} open={formOpen} onOpenChange={setFormOpen} student={editing} />
      <StudentRecordDialog
        termId={term.id}
        student={recordStudent}
        className={recordStudent?.classId ? classById.get(recordStudent.classId)?.name : undefined}
        history={history}
        historyLoading={historyLoading}
        me={me}
        canManage
        onOpenChange={(v) => !v && setRecordId(null)}
      />
      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title={`신청 학생 ${applied.length}명을 모두 확정할까요?`}
        description="확정한 학생은 반 편성 화면에 나타납니다. 정원 초과 등으로 뺄 학생은 먼저 취소해 주세요."
        confirmLabel="모두 확정"
        onConfirm={async () => {
          try {
            await updateKoreanSchoolStudents(term.id, applied.map((s) => ({ id: s.id, patch: { status: 'enrolled' } })));
            toast({ title: `${applied.length}명을 확정했습니다` });
          } catch (err: any) {
            toast({ variant: 'destructive', title: '확정하지 못했습니다', description: err?.message || String(err) });
          }
        }}
      />
      <ConfirmDialog
        open={!!cancelTarget}
        onOpenChange={(v) => !v && setCancelTarget(null)}
        title={`${cancelTarget?.name || ''} 학생의 신청을 취소할까요?`}
        description="배정된 학급에서도 빠집니다. 스쿨버스 명단에 보낸 학생이라면 스쿨버스 관리자에게도 알려 주세요."
        confirmLabel="신청 취소"
        destructive
        onConfirm={async () => { if (cancelTarget) await setStatusFor(cancelTarget, 'cancelled'); }}
      />
    </SectionCard>
  );
}
