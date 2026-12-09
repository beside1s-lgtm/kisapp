'use client';

import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Copy, Loader2, RotateCcw, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { applyRosterToOrg, seedOrgDraft } from '@/lib/year-transition/orgDraft';
import type { OrgDraftDoc, RosterRoleLite } from '@/lib/year-transition/types';
import type { OrgStructure, UserProfile } from '@/lib/types';
import { LeadershipSection } from './LeadershipSection';
import { DepartmentsSection } from './DepartmentsSection';
import { DutiesSection } from './DutiesSection';
import { SubjectsSection } from './SubjectsSection';

type Org = Partial<OrgStructure>;
type Section = 'leaders' | 'depts' | 'duties' | 'subjects';

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'leaders', label: '학교 리더십' },
  { key: 'depts', label: '부서' },
  { key: 'duties', label: '업무 담당' },
  { key: 'subjects', label: '교과전담·교과' },
];

type Props = {
  targetYear: number;
  currentOrg: Partial<OrgStructure> | null;
  orgDraft: OrgDraftDoc | null;
  loaded: boolean;
  roster: { exists: boolean; roles: RosterRoleLite[] } | null;
  faculty: UserProfile[];
  nameOf: (email: string) => string;
  onSave: (org: Org, seededFrom?: OrgDraftDoc['seededFrom']) => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
};

const lc = (e?: string | null) => (e || '').trim().toLowerCase();

/** 차년도 조직도 초안 (담임·학년부장은 [학급·담임] 탭에서) */
export function OrgDraftTab({ targetYear, currentOrg, orgDraft, loaded, roster, faculty, nameOf, onSave, onDirtyChange }: Props) {
  const { toast } = useToast();
  const [form, setForm] = useState<Org>(() => orgDraft?.org || {});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [section, setSection] = useState<Section>('leaders');
  /** 저장 전 시작한 초안의 시작 방식 (저장 전까지는 화면에만 있음) */
  const [pendingSeed, setPendingSeed] = useState<OrgDraftDoc['seededFrom'] | null>(null);

  useEffect(() => {
    if (!dirty) setForm(orgDraft?.org || {});
  }, [orgDraft, dirty]);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const options = useMemo(() => faculty.map((u) => ({ name: u.name || u.email, email: lc(u.email) })), [faculty]);
  const leaving = useMemo(() => new Set((currentOrg?.returningTeacherEmails || []).map(lc).filter(Boolean)), [currentOrg]);

  const update = (fn: (prev: Org) => Org) => {
    setForm((prev) => fn(prev));
    setDirty(true);
  };

  const save = async (org: Org, seededFrom?: OrgDraftDoc['seededFrom'], message = '차년도 조직도 초안을 저장했습니다.') => {
    setSaving(true);
    try {
      await onSave(org, seededFrom);
      setDirty(false);
      setPendingSeed(null);
      toast({ title: message });
    } catch (e: any) {
      toast({ variant: 'destructive', title: '저장 실패', description: e?.message || '다시 시도해 주세요.' });
    } finally {
      setSaving(false);
    }
  };

  const startFrom = () => {
    if ((orgDraft || pendingSeed) && !confirm('지금 차년도 조직도 초안을 지우고 올해 조직도로 다시 시작합니다. (저장 전까지는 화면에만 반영) 계속할까요?')) return;
    setForm(seedOrgDraft(currentOrg));
    setDirty(true);
    setPendingSeed('current');
    toast({ title: '올해 조직도를 복사해 초안을 만들었습니다.', description: '[업무 담당]에서 차년도 담당자를 지정한 뒤 [저장]을 누르세요.' });
  };

  const handleApplyRoster = () => {
    const roles = roster?.roles || [];
    if (!roles.length) {
      toast({ variant: 'destructive', title: '업무분장표가 없습니다.', description: '인수인계 > 관리자 보기 > 차년도 업무분장표를 먼저 작성하세요.' });
      return;
    }
    if (!confirm(
      `차년도 업무분장표(${roles.length}개 업무)의 담당자를 조직도 초안에 반영합니다.\n\n` +
      '• 이름이 같은 업무: 담당자를 분장표 담당자로 교체\n' +
      '• 조직도에 없는 업무: 새 업무 직책으로 추가\n\n저장 전까지는 화면에만 반영됩니다. 계속할까요?',
    )) return;
    const res = applyRosterToOrg(form, roles);
    setForm(res.org);
    setDirty(true);
    setSection('duties');
    toast({
      title: `분장표 반영: 기존 업무 ${res.builtinMatched.length + res.customMatched.length}개 교체 · 새 업무 ${res.created.length}개 추가`,
      description: [res.skipped.length ? `담당자 없는 업무 ${res.skipped.length}개 건너뜀` : '', '확인 후 [저장]을 누르세요.'].filter(Boolean).join(' · '),
    });
  };

  if (!loaded) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
      </div>
    );
  }

  if (!orgDraft && !pendingSeed) {
    return (
      <div className="rounded-xl border bg-card p-5 space-y-3 max-w-2xl">
        <h3 className="text-base font-extrabold">{targetYear}학년도 조직도 초안 만들기</h3>
        <p className="text-sm text-slate-700 break-keep">
          올해 조직도를 복사해 차년도 초안을 시작합니다. 초안은 따로 저장되며 올해 조직도는 바뀌지 않습니다.
          담임·학년부장은 [학급·담임] 탭에서 관리합니다.
        </p>
        <Button className="h-11 gap-1.5 font-bold" onClick={startFrom} disabled={saving}>
          <Copy className="w-4 h-4" /> 올해 조직도 복사해서 시작
        </Button>
        <p className="text-xs text-slate-600 break-keep">
          ※ 시작한 뒤 [업무 담당]에서 업무마다 차년도 담당자를 지정하거나, [업무분장표 반영]으로 차년도 업무분장표의 담당자를 한 번에 넣을 수 있습니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar">
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setSection(s.key)}
            className={cn(
              'h-9 px-3 rounded-full text-xs font-bold whitespace-nowrap shrink-0 border',
              section === s.key ? 'bg-primary text-primary-foreground border-primary' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50',
            )}
          >
            {s.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1.5 shrink-0 pl-2">
          <Button variant="outline" size="sm" className="h-9 gap-1 text-xs font-bold" onClick={handleApplyRoster} title="차년도 업무분장표 담당자를 업무 담당에 반영">
            <ClipboardList className="w-3.5 h-3.5" /> 업무분장표 반영
          </Button>
          <Button variant="outline" size="sm" className="h-9 w-9 p-0" onClick={startFrom} title="올해 조직도로 다시 시작" aria-label="올해 조직도로 다시 시작">
            <RotateCcw className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" className="h-9 gap-1 text-xs font-bold" onClick={() => save(form, pendingSeed || undefined)} disabled={!dirty || saving}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? '저장 중' : dirty ? '저장' : '저장됨'}
          </Button>
        </div>
      </div>

      {section === 'leaders' && <LeadershipSection org={form} faculty={options} update={update} />}
      {section === 'depts' && <DepartmentsSection org={form} faculty={options} nameOf={nameOf} leaving={leaving} update={update} />}
      {section === 'duties' && <DutiesSection org={form} faculty={options} nameOf={nameOf} leaving={leaving} update={update} />}
      {section === 'subjects' && <SubjectsSection org={form} faculty={options} nameOf={nameOf} leaving={leaving} update={update} />}

      <p className="text-[11px] text-slate-600 break-keep">
        ※ 노란색 이름은 올해 떠나는 교원입니다. 업무별 권한·부서 소속 설정은 올해 값을 그대로 이어받습니다.
      </p>
    </div>
  );
}
