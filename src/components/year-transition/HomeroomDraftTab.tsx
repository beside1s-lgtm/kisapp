'use client';

import { useEffect, useMemo, useState } from 'react';
import { Copy, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SearchableUserSelect } from '@/components/settings-modal';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { draftSeedFromOrg, saveHomeroomDraft } from '@/lib/services/yearTransitionService';
import { classHeadcounts } from '@/lib/year-transition/checklist';
import { SCHOOL_GRADES } from '@/lib/year-transition/types';
import type { FacilityLite, HomeroomEditable, OrgDraftDoc, PlacementRow, YearTransitionDraft } from '@/lib/year-transition/types';
import type { OrgStructure, SubjectTeacherGroup, UserProfile } from '@/lib/types';
import { effectiveSubjectGroups, planFacilityTeachers } from '@/lib/year-transition/facilityPlan';
import { SubjectGroupsSection } from './homeroom-draft/SubjectGroupsSection';
import { RoomTeachersSection } from './homeroom-draft/RoomTeachersSection';

type Editable = HomeroomEditable;

type Props = {
  draft: YearTransitionDraft;
  org: Partial<OrgStructure> | null;
  /** 교과전담 기본값 (초안에 교과전담이 없을 때 조직도 초안 값을 보여 줌) */
  orgDraft: OrgDraftDoc | null;
  facilities: FacilityLite[] | null;
  leaving: Set<string>;
  faculty: UserProfile[];
  rows: PlacementRow[];
  userEmail: string;
  onDirtyChange: (dirty: boolean) => void;
};

const lc = (e?: string | null) => (e || '').trim().toLowerCase();
const pick = (d: YearTransitionDraft): Editable => ({
  classCounts: { ...(d.classCounts || {}) },
  homerooms: { ...(d.homerooms || {}) },
  gradeHeads: { ...(d.gradeHeads || {}) },
  subjectGroups: Array.isArray(d.subjectGroups) ? d.subjectGroups.map((g) => ({ ...g, teacherEmails: [...(g.teacherEmails || [])] })) : undefined,
  facilityTeachers: { ...(d.facilityTeachers || {}) },
});

/** 차년도 학년별 학급 수·담임·학년부장 초안 */
export function HomeroomDraftTab({ draft, org, orgDraft, facilities, leaving, faculty, rows, userEmail, onDirtyChange }: Props) {
  const { toast } = useToast();
  const [form, setForm] = useState<Editable>(() => pick(draft));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // 다른 관리자가 저장한 내용 반영 (내가 편집 중이 아닐 때만)
  useEffect(() => {
    if (!dirty) setForm(pick(draft));
  }, [draft, dirty]);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const update = (fn: (prev: Editable) => Editable) => {
    setForm((prev) => fn(prev));
    setDirty(true);
  };

  const headcounts = useMemo(() => classHeadcounts(rows), [rows]);
  const teacherUseCount = useMemo(() => {
    const m = new Map<string, number>();
    SCHOOL_GRADES.forEach((g) => {
      const n = Number(form.classCounts[g] || 0);
      for (let c = 1; c <= n; c++) {
        const em = lc(form.homerooms[`${g}-${c}`]);
        if (em) m.set(em, (m.get(em) || 0) + 1);
      }
    });
    return m;
  }, [form]);

  const options = useMemo(() => faculty.map((u) => ({ name: u.name || u.email, email: u.email })), [faculty]);
  const subjectGroups = useMemo(() => effectiveSubjectGroups(form, orgDraft, org), [form, orgDraft, org]);
  const setSubjectGroups = (groups: SubjectTeacherGroup[]) => update((prev) => ({ ...prev, subjectGroups: groups }));
  const homeroomEmails = useMemo(() => new Set(teacherUseCount.keys()), [teacherUseCount]);

  // 특별실 차년도 담당 (담임·교과전담 초안이 바뀌면 바로 다시 계산)
  const activeFacilities = useMemo(() => (facilities || []).filter((f) => f.isActive), [facilities]);
  const facilityPlan = useMemo(
    () =>
      planFacilityTeachers({
        facilities: activeFacilities,
        homeroom: form,
        currentGroups: org?.subjectTeacherGroups || [],
        nextGroups: subjectGroups,
        leaving,
      }),
    [activeFacilities, form, org, subjectGroups, leaving],
  );
  const rooms = useMemo(() => activeFacilities.filter((f) => f.category !== 'classroom'), [activeFacilities]);
  const assignRoom = (id: string, email: string | null) =>
    update((prev) => {
      const next = { ...(prev.facilityTeachers || {}) };
      if (email === null) delete next[id];
      else next[id] = email;
      return { ...prev, facilityTeachers: next };
    });

  const nameOf = (email?: string) => faculty.find((u) => lc(u.email) === lc(email))?.name || email || '';

  const handleSeedFromOrg = () => {
    const hasAny = Object.keys(form.homerooms).length > 0 || Object.keys(form.classCounts).length > 0;
    if (hasAny && !confirm('지금 입력한 차년도 학급 수·담임·학년부장·교과전담을 올해 조직도 값으로 덮어씁니다. (특별실 직접 지정은 지워집니다) 계속할까요?')) return;
    const seed = draftSeedFromOrg(org);
    update(() => seed);
    toast({ title: '올해 조직도를 불러왔습니다.', description: '차년도에 맞게 고친 뒤 [저장]을 눌러 주세요.' });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveHomeroomDraft(draft.sourceYear, draft.targetYear, form, userEmail);
      setDirty(false);
      toast({ title: '차년도 담임 배정 초안을 저장했습니다.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: '저장 실패', description: e?.message || '다시 시도해 주세요.' });
    } finally {
      setSaving(false);
    }
  };

  const setCount = (g: string, v: string) => {
    const n = Math.max(0, Math.min(20, parseInt(v, 10) || 0));
    update((prev) => ({ ...prev, classCounts: { ...prev.classCounts, [g]: n } }));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600 break-keep">
          학년별 학급 수·담임과 교과전담을 지정하세요. 교실·특별실 차년도 담당은 여기 값으로 자동 배정됩니다. 학생 수는 [학생 진급·반편성] 초안 기준입니다.
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button variant="outline" size="sm" className="h-9 gap-1 text-xs font-bold" onClick={handleSeedFromOrg}>
            <Copy className="w-3.5 h-3.5" /> 올해 조직도 불러오기
          </Button>
          <Button size="sm" className="h-9 gap-1 text-xs font-bold" onClick={handleSave} disabled={!dirty || saving}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? '저장 중' : dirty ? '저장' : '저장됨'}
          </Button>
        </div>
      </div>

      {SCHOOL_GRADES.map((g) => {
        const count = Number(form.classCounts[g] || 0);
        const gradeStudents = Array.from(headcounts.entries())
          .filter(([k]) => k.startsWith(`${g}-`))
          .reduce((s, [, v]) => s + v.total, 0);
        return (
          <section key={g} className="rounded-xl border bg-card overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 bg-slate-100">
              <h3 className="text-sm font-extrabold text-slate-900 whitespace-nowrap">{g}학년</h3>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 whitespace-nowrap">
                학급 수
                <Input
                  type="number"
                  min={0}
                  max={20}
                  value={count || ''}
                  placeholder="0"
                  onChange={(e) => setCount(g, e.target.value)}
                  className="h-8 w-16 text-sm bg-white"
                  aria-label={`${g}학년 학급 수`}
                />
              </label>
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <span className="whitespace-nowrap">학년부장</span>
                <SearchableUserSelect
                  users={faculty.map((u) => ({ name: u.name || u.email, email: u.email }))}
                  value={form.gradeHeads[g] || ''}
                  onSelect={(em) => update((prev) => ({ ...prev, gradeHeads: { ...prev.gradeHeads, [g]: em } }))}
                  allowUnassign
                  unassignLabel="지정 안 함"
                  placeholder="선택"
                  triggerClassName="h-8 w-32 text-xs bg-white"
                />
              </div>
              <span className="text-xs text-slate-600 whitespace-nowrap ml-auto">배정 학생 {gradeStudents}명</span>
            </div>
            {count === 0 ? (
              <p className="px-3 py-3 text-xs text-slate-500">학급 수를 입력하면 학급별 담임 칸이 나타납니다.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 p-2.5">
                {Array.from({ length: count }, (_, i) => {
                  const key = `${g}-${i + 1}`;
                  const em = form.homerooms[key] || '';
                  const dup = em && (teacherUseCount.get(lc(em)) || 0) > 1;
                  const hc = headcounts.get(key);
                  return (
                    <div
                      key={key}
                      className={cn(
                        'flex items-center gap-2 rounded-lg border px-2.5 py-2',
                        !em ? 'border-rose-200 bg-rose-50/40' : dup ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white',
                      )}
                    >
                      <div className="w-14 shrink-0">
                        <div className="text-sm font-extrabold text-slate-900 whitespace-nowrap">{i + 1}반</div>
                        <div className="text-[11px] text-slate-600 whitespace-nowrap">
                          {hc ? `${hc.total}명 (남${hc.male}·여${hc.female})` : '0명'}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <SearchableUserSelect
                          users={faculty.map((u) => ({ name: u.name || u.email, email: u.email }))}
                          value={em}
                          onSelect={(v) => update((prev) => ({ ...prev, homerooms: { ...prev.homerooms, [key]: v } }))}
                          allowUnassign
                          unassignLabel="미배정"
                          placeholder="담임 선택"
                          triggerClassName="h-9 w-full text-xs bg-white"
                        />
                        {dup && <p className="text-[11px] text-amber-800 mt-0.5 break-keep">{nameOf(em)} 선생님이 여러 학급에 배정됨</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}

      <SubjectGroupsSection
        groups={subjectGroups}
        faculty={options}
        nameOf={(em) => nameOf(em)}
        leaving={leaving}
        homeroomEmails={homeroomEmails}
        onChange={setSubjectGroups}
      />
      {facilities && (
        <RoomTeachersSection rooms={rooms} plan={facilityPlan} faculty={options} nameOf={(em) => nameOf(em)} leaving={leaving} onAssign={assignRoom} />
      )}
    </div>
  );
}
