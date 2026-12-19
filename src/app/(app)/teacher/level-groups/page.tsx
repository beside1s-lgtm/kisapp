'use client';

import { useEffect, useMemo, useState } from 'react';
import { Layers, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MainLayout } from '@/components/layout/main-layout';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import type { OrgStructure, UserProfile } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { onOrgStructureUpdate } from '@/lib/services/settingsService';
import { onUsersDirectoryUpdate } from '@/lib/services/userService';
import { isStudentEmail } from '@/lib/services/masterStudentService';
import {
  canEditLevelGroups,
  DEFAULT_LEVEL_SUBJECTS,
  newLevelGroupId,
  onGradeStudents,
  onLevelGroupsDoc,
  saveLevelGroups,
  type LevelGroup,
  type LevelSubject,
  type LevelSubjectDef,
} from '@/lib/services/levelGroupService';
import { LevelGroupManager } from '@/components/teacher/level-groups/LevelGroupManager';
import { LevelGroupStudentTable } from '@/components/teacher/level-groups/LevelGroupStudentTable';
import { LevelSubjectSettingsDialog } from '@/components/teacher/level-groups/LevelSubjectSettingsDialog';
import { LevelGroupTemplateButtons } from '@/components/teacher/level-groups/LevelGroupTemplateButtons';
import { LevelGroupSetupTemplateButtons } from '@/components/teacher/level-groups/LevelGroupSetupTemplateButtons';

const GRADES = ['1', '2', '3', '4', '5', '6'];

/**
 * 교육활동 > 수준별 수업 그룹
 * 학년별로 과목(기본 영어·베트남어, 과목 설정으로 추가)별 수준별 그룹을 만들고 담당 교사와 학생을 배정한다.
 * 전출자 교과 평가 요청이 이 배정으로 "학생을 가르친 교사"를 찾는다.
 */
export default function LevelGroupsPage() {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [org, setOrg] = useState<Partial<OrgStructure> | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [groups, setGroups] = useState<LevelGroup[]>([]);
  const [students, setStudents] = useState<MasterStudent[]>([]);
  const [grade, setGrade] = useState('5');
  const [subject, setSubject] = useState<LevelSubject>('english');

  useEffect(() => onOrgStructureUpdate(setOrg), []);
  const [subjects, setSubjects] = useState<LevelSubjectDef[]>(DEFAULT_LEVEL_SUBJECTS);
  const [subjectSettingsOpen, setSubjectSettingsOpen] = useState(false);
  useEffect(
    () =>
      onLevelGroupsDoc((g, subs) => {
        setGroups(g);
        setSubjects(subs);
      }),
    []
  );
  useEffect(
    () =>
      onUsersDirectoryUpdate((list) =>
        setUsers((list || []).filter((u) => !!u.email && !isStudentEmail(u.email) && !(u as any).isParent))
      ),
    []
  );
  const [studentsLoading, setStudentsLoading] = useState(true);
  useEffect(() => {
    setStudentsLoading(true);
    setStudents([]);
    return onGradeStudents(grade, (list) => {
      setStudents(list);
      setStudentsLoading(false);
    });
  }, [grade]);

  const canEdit = canEditLevelGroups(user?.email, profile, org);
  const current = useMemo(
    () => groups.filter((g) => g.grade === grade && g.subject === subject).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ko')),
    [groups, grade, subject]
  );

  const save = async (next: LevelGroup[], msg?: string) => {
    const prev = groups;
    setGroups(next);
    try {
      await saveLevelGroups(next);
      if (msg) toast({ title: msg });
    } catch (e: any) {
      setGroups(prev);
      toast({ variant: 'destructive', title: '저장 실패', description: e?.message || '잠시 후 다시 시도해 주세요.' });
    }
  };
  const patch = (id: string, fn: (g: LevelGroup) => LevelGroup) => save(groups.map((g) => (g.id === id ? fn(g) : g)));

  // 선택한 과목이 설정에서 지워지면 첫 과목으로
  useEffect(() => {
    if (subjects.length && !subjects.some((s) => s.key === subject)) setSubject(subjects[0].key);
  }, [subjects, subject]);
  const subjectLabel = subjects.find((s) => s.key === subject)?.label || '';
  const teacherName = (email: string) => users.find((u) => (u.email || '').toLowerCase() === email)?.name || email;

  return (
    <MainLayout
      title={
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-5 h-5 text-[#2471B2] shrink-0" />
          <span className="truncate">수준별 수업 그룹</span>
        </div>
      }
    >
      <div className="mx-auto w-full max-w-6xl overflow-x-hidden space-y-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <p className="text-xs text-slate-600 break-keep">
            학생 그룹은 1차로 <b>학년-반</b>, 2차로 <b>과목별 수준별 그룹</b>(영어·베트남어 등, [과목 설정]에서 추가)으로 나눕니다. 그룹마다 담당 교사를 지정하면 전출자 교과 평가 요청 등이 그 학생을 가르친 교사에게 갑니다.
            {!canEdit && ' (보기 전용 — 편집은 학년 교과 담당·교과전담·학년부장·교무부장·관리자)'}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div role="radiogroup" aria-label="과목" className="flex gap-1 rounded-xl bg-slate-100 p-1">
              {subjects.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  role="radio"
                  aria-checked={subject === s.key}
                  onClick={() => setSubject(s.key)}
                  className={`h-10 rounded-lg px-4 text-sm font-bold transition-colors ${subject === s.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            {canEdit && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setSubjectSettingsOpen(true)}
                className="h-11 sm:h-10 shrink-0 gap-1 text-xs font-bold"
                aria-label="수준별 수업 과목 설정"
              >
                <Settings2 className="h-4 w-4" /> 과목 설정
              </Button>
            )}
            <Select value={grade} onValueChange={setGrade}>
              <SelectTrigger className="h-11 sm:h-10 w-28 text-sm font-bold" aria-label="학년 선택">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GRADES.map((g) => (
                  <SelectItem key={g} value={g}>
                    {g}학년
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-xs text-slate-500">
              {grade}학년 {subjectLabel} 그룹 {current.length}개
            </span>
            {/* 전 학년·과목 그룹과 담당 교사 일괄 등록 */}
            <div className="flex gap-2 sm:ml-auto">
              <LevelGroupSetupTemplateButtons groups={groups} subjects={subjects} users={users} canEdit={canEdit} />
            </div>
          </div>
        </div>

        <LevelGroupManager
          groups={current}
          users={users}
          canEdit={canEdit}
          onAdd={(name) =>
            save(
              [...groups, { id: newLevelGroupId(), subject, grade, name, teacherEmails: [], studentIds: [], order: current.length }],
              `${grade}학년 ${subjectLabel} '${name}' 그룹을 추가했습니다.`
            )
          }
          onRename={(id, name) => patch(id, (g) => ({ ...g, name }))}
          onAddTeacher={(id, email) => patch(id, (g) => ({ ...g, teacherEmails: Array.from(new Set([...g.teacherEmails, email.toLowerCase()])) }))}
          onRemoveTeacher={(id, email) => patch(id, (g) => ({ ...g, teacherEmails: g.teacherEmails.filter((e) => e !== email) }))}
          onDelete={(id) => {
            const g = groups.find((x) => x.id === id);
            if (g && g.studentIds.length && !window.confirm(`'${g.name}' 그룹에 학생 ${g.studentIds.length}명이 배정되어 있습니다. 삭제하면 배정이 풀립니다. 삭제할까요?`)) return;
            save(groups.filter((x) => x.id !== id), '그룹을 삭제했습니다.');
          }}
        />

        <LevelGroupStudentTable
          students={students}
          loading={studentsLoading}
          groups={current}
          canEdit={canEdit}
          actions={
            <LevelGroupTemplateButtons
              grade={grade}
              subjectLabel={subjectLabel}
              students={students}
              groups={current}
              canEdit={canEdit}
              teacherName={teacherName}
              onApply={(assignments) =>
                save(
                  groups.map((g) => {
                    if (g.grade !== grade || g.subject !== subject) return g;
                    // 엑셀에 나온 학생은 엑셀 값대로, 나오지 않은 학생은 그대로 둔다
                    const kept = g.studentIds.filter((id) => !assignments.has(id));
                    const added = [...assignments].filter(([, gid]) => gid === g.id).map(([id]) => id);
                    return { ...g, studentIds: [...kept, ...added] };
                  })
                )
              }
            />
          }
          onAssign={(studentId, groupId) =>
            // 같은 학년·과목 안에서는 한 그룹에만 속한다
            save(
              groups.map((g) => {
                if (g.grade !== grade || g.subject !== subject) return g;
                const without = g.studentIds.filter((x) => x !== studentId);
                return { ...g, studentIds: g.id === groupId ? [...without, studentId] : without };
              })
            )
          }
        />
      </div>
      <LevelSubjectSettingsDialog open={subjectSettingsOpen} onOpenChange={setSubjectSettingsOpen} subjects={subjects} groups={groups} />
    </MainLayout>
  );
}
