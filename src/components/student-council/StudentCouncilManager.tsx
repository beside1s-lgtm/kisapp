'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CopyPlus, Flag, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { onMasterStudentsUpdate } from '@/lib/services/masterStudentService';
import { onStudentCouncilTermsUpdate, saveCouncilTerm } from '@/lib/services/studentCouncilService';
import { validateCouncilMembers } from '@/lib/student-council/logic';
import { COUNCIL_ROLES, type CouncilMember, type CouncilRole, type CouncilSemester, type CouncilTerm } from '@/lib/student-council/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { cn } from '@/lib/utils';
import { ClassOfficerSection } from './ClassOfficerSection';
import { SchoolOfficerSection } from './SchoolOfficerSection';
import { councilCandidates, type CouncilCandidate } from './councilStudents';

const toMember = (c: CouncilCandidate, role: CouncilRole): CouncilMember => ({
  studentId: c.id,
  name: c.name,
  grade: c.grade,
  classNum: c.classNum,
  studentNum: c.studentNum || null,
  role,
});

/** 학생 자치 — 학년도·학기 선택, 전교·학급 임원 구성, 저장(통합 학생 계정 이력 동기화) */
export function StudentCouncilManager({
  currentYear,
  editor,
}: {
  currentYear: number;
  editor: { email: string; name?: string };
}) {
  const { toast } = useToast();
  const [year, setYear] = useState(currentYear);
  const [semester, setSemester] = useState<CouncilSemester>(1);
  const [grade, setGrade] = useState('6');
  const [terms, setTerms] = useState<CouncilTerm[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [students, setStudents] = useState<MasterStudent[]>([]);
  const [draft, setDraft] = useState<CouncilMember[]>([]);
  const [electedOn, setElectedOn] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => onStudentCouncilTermsUpdate(setTerms, () => setLoadError(true)), []);
  useEffect(() => onMasterStudentsUpdate(setStudents), []);

  const saved = useMemo(() => terms?.find((t) => t.academicYear === year && t.semester === semester) || null, [terms, year, semester]);
  const savedKey = JSON.stringify([saved?.members || [], saved?.electedOn || '', saved?.note || '']);

  // 학기를 바꾸거나 다른 사람이 저장하면 저장된 구성으로 다시 맞춘다
  useEffect(() => {
    setDraft(saved?.members || []);
    setElectedOn(saved?.electedOn || '');
    setNote(saved?.note || '');
    setErrors([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, semester, savedKey]);

  const candidates = useMemo(() => councilCandidates(students, year, currentYear), [students, year, currentYear]);
  const byId = useMemo(() => new Map(candidates.map((c) => [c.id, c])), [candidates]);
  const dirty = JSON.stringify([draft, electedOn, note]) !== savedKey;
  const firstTerm = year === currentYear && semester === 2 ? terms?.find((t) => t.academicYear === year && t.semester === 1) : null;

  const addSchool = (role: CouncilRole, c: CouncilCandidate) => setDraft((d) => [...d.filter((m) => m.studentId !== c.id), toMember(c, role)]);
  const removeSchool = (role: CouncilRole, id: string) => setDraft((d) => d.filter((m) => !(m.role === role && m.studentId === id)));

  const setSlot = (g: string, cls: string, role: CouncilRole, index: number, studentId: string | null) => {
    setDraft((d) => {
      const holders = d.filter((m) => m.role === role && m.grade === g && m.classNum === cls);
      const target = holders[index];
      let next = target ? d.filter((m) => m !== target) : [...d];
      if (studentId) {
        const c = byId.get(studentId);
        if (c) {
          next = next.filter((m) => m.studentId !== studentId);
          const at = target ? d.indexOf(target) : next.length;
          next.splice(Math.min(at, next.length), 0, toMember(c, role));
        }
      }
      return next;
    });
  };

  const copyFirstTerm = () => {
    if (!firstTerm) return;
    setDraft(firstTerm.members.filter((m) => byId.has(m.studentId)));
    toast({ title: '1학기 구성을 가져왔습니다', description: '바뀐 임원만 고친 뒤 [저장]을 눌러 주세요.' });
  };

  const save = async () => {
    const errs = validateCouncilMembers(draft);
    setErrors(errs);
    if (errs.length) return;
    setSaving(true);
    try {
      const res = await saveCouncilTerm({ academicYear: year, semester, members: draft, electedOn, note }, saved?.members || [], editor);
      toast({
        title: `${year}학년도 ${semester}학기 전교어린이회를 저장했습니다`,
        description:
          `통합 학생 계정 ${res.syncedStudents}명의 임원 이력을 고쳤습니다.` +
          (res.missingStudents.length ? ` 계정 문서를 찾지 못한 학생 ${res.missingStudents.length}명은 이력이 반영되지 않았습니다.` : ''),
      });
    } catch (err) {
      console.error('[StudentCouncilManager] save failed:', err);
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: '권한이나 네트워크를 확인한 뒤 다시 시도해 주세요.' });
    } finally {
      setSaving(false);
    }
  };

  const counts = COUNCIL_ROLES.map((r) => ({ ...r, n: draft.filter((m) => m.role === r.key).length }));
  const years = [currentYear, currentYear - 1, currentYear - 2];

  return (
    <div className="w-full max-w-6xl mx-auto overflow-x-hidden space-y-3">
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-50 text-primary flex items-center justify-center shrink-0">
            <Flag className="w-4 h-4" />
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900">학생 자치 — 전교어린이회 구성</h1>
          {saved?.updatedAt && (
            <Badge variant="outline" className="text-[11px] whitespace-nowrap">
              저장 {saved.updatedAt.slice(0, 10)} {saved.updatedByName || ''}
            </Badge>
          )}
          {dirty && (
            <Badge variant="outline" className="text-[11px] whitespace-nowrap border-amber-300 bg-amber-50 text-amber-800">
              저장 안 한 변경 있음
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1">
            <span className="block text-xs font-bold text-slate-700">학년도</span>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="h-11 rounded-md border border-slate-300 bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}학년도
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1">
            <span className="block text-xs font-bold text-slate-700">학기</span>
            <div className="flex gap-1">
              {([1, 2] as CouncilSemester[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSemester(s)}
                  className={cn(
                    'h-11 px-4 rounded-md border text-sm font-bold whitespace-nowrap',
                    s === semester ? 'border-primary bg-primary text-primary-foreground' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  )}
                >
                  {s}학기
                </button>
              ))}
            </div>
          </div>
          <label className="space-y-1">
            <span className="block text-xs font-bold text-slate-700">임원 선거일</span>
            <input
              type="date"
              value={electedOn}
              onChange={(e) => setElectedOn(e.target.value)}
              className="h-11 rounded-md border border-slate-300 bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <div className="flex flex-wrap gap-2 ml-auto">
            {firstTerm && draft.length === 0 && (
              <Button variant="outline" className="h-11" onClick={copyFirstTerm}>
                <CopyPlus className="w-4 h-4 mr-1.5" />
                1학기 구성 가져오기
              </Button>
            )}
            <Button className="h-11" onClick={save} disabled={!dirty || saving}>
              {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}
              저장
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {counts.map((c) => (
            <span key={c.key} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 whitespace-nowrap">
              <b className="text-slate-800">{c.label}</b> <span className="text-slate-700">{c.n}명</span>
            </span>
          ))}
        </div>

        {errors.length > 0 && (
          <ul className="space-y-0.5 rounded-lg border border-destructive/40 bg-red-50 p-2 text-xs font-semibold text-destructive" role="alert">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        {loadError && (
          <p className="text-xs font-semibold text-destructive" role="alert">
            전교어린이회 자료를 읽지 못했습니다. 교직원 계정으로 로그인했는지 확인해 주세요.
          </p>
        )}
        <p className="text-[11px] text-slate-600 break-keep">
          저장하면 학생마다 통합 학생 계정에 임원 이력(학년도·학기·직·당시 학년반)이 남고, 졸업사정 [점수 입력]의 공로 칸에 시스템 값으로 표시됩니다. 한 학생은 한 학기에 한 직만 맡을 수 있습니다.
          {year !== currentYear && ' 지난 학년도는 학적 이력이 있는 학생만 당시 학년·반으로 나옵니다.'}
        </p>
      </section>

      {terms === null ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : (
        <>
          <SchoolOfficerSection members={draft} candidates={candidates} disabled={saving} onAdd={addSchool} onRemove={removeSchool} />
          <ClassOfficerSection grade={grade} onGradeChange={setGrade} members={draft} candidates={candidates} disabled={saving} onSetSlot={setSlot} />
          <section className="space-y-1 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
            <label htmlFor="council-note" className="text-sm font-bold text-slate-800">
              메모
            </label>
            <Textarea id="council-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="보궐 선거, 임원 교체 사유 등" className="min-h-[72px]" />
          </section>
        </>
      )}
    </div>
  );
}
