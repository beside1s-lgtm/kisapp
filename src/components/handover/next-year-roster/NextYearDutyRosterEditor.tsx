'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Layers, Plus, Save, Loader2, ListPlus, AlertTriangle, Info } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { OrgStructure, UserProfile } from '@/lib/types';
import type { HandoverDocument, NextYearDutyRole } from '@/lib/types/handover';
import {
  getNextYearRoster,
  saveNextYearRoster,
  sanitizeRosterRoles,
  validateRosterRoles,
  buildThisYearDutyCatalog,
} from '@/lib/services/handoverRosterService';
import { getAssignedDutiesForTeacher, isHandoverEditableByAuthor, isHandoverInAcademicHeadQueue } from '@/lib/services/handoverService';
import { normalizeDutyName, resolveReceiversFromRoster } from '@/lib/handover/handoverReceivers';
import { onNewTeachersUpdate, type NewTeacher } from '@/lib/services/yearTransitionStaffService';
import { RosterRoleRow, type RosterFieldError } from './RosterRoleRow';
import { useTranslation } from '@/hooks/use-translation';

/**
 * 교무부장 총괄 관리 — 차년도 업무분장표
 * 차년도 업무(자리)마다 담당자 1명과 넘겨받을 올해 업무를 지정한다.
 * 인계자는 자기 업무 인계서만 쓰고, 인계서는 이 분장표에 따라 업무를 넘겨받는 담당자에게 자동으로 간다.
 */
const newRole = (patch?: Partial<NextYearDutyRole>): NextYearDutyRole => ({
  id: `role_${Math.random().toString(36).slice(2, 10)}`,
  name: '',
  dept: '',
  assigneeEmail: '',
  assigneeName: '',
  sourceDuties: [],
  ...patch,
});

export function NextYearDutyRosterEditor({
  year,
  org,
  faculty,
  documents,
  currentUserProfile,
  isLocked,
  onSaved,
}: {
  year: number;
  org: Partial<OrgStructure> | null;
  faculty: UserProfile[];
  documents: HandoverDocument[];
  currentUserProfile: UserProfile;
  isLocked: boolean;
  onSaved?: () => void;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [roles, setRoles] = useState<NextYearDutyRole[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<number, RosterFieldError>>({});
  const [savedMeta, setSavedMeta] = useState<{ at?: string; by?: string } | null>(null);

  // 학년도 전환 준비 > 교원 이동에 등록한 신임 교원도 차년도 담당자로 고를 수 있게 한다
  const [newTeachers, setNewTeachers] = useState<NewTeacher[]>([]);
  useEffect(() => onNewTeachersUpdate(year + 1, setNewTeachers), [year]);

  const load = useCallback(async () => {
    const r = await getNextYearRoster(year).catch(() => null);
    setRoles(r?.roles?.length ? r.roles : []);
    setSavedMeta(r ? { at: r.updatedAt, by: r.updatedByName } : null);
    setDirty(false);
    setErrors({});
  }, [year]);

  useEffect(() => {
    load();
  }, [load]);

  const isSubmitted = (d: HandoverDocument) => !isHandoverEditableByAuthor(d.status);
  const catalog = useMemo(
    () => buildThisYearDutyCatalog(faculty, (email) => getAssignedDutiesForTeacher(email, org, { deptFallback: false }), documents, isSubmitted),
    [faculty, org, documents]
  );
  const facultyOptions = useMemo(
    () => {
      const current = faculty.map(f => ({
        value: f.email.trim().toLowerCase(),
        name: f.name || f.email,
        label: `${f.name || f.email}${f.dept ? ` (${f.dept})` : ''}`,
      }));
      const known = new Set(current.map(o => o.value));
      const incoming = newTeachers
        .filter(n => !known.has(n.email))
        .map(n => ({ value: n.email, name: n.name || n.email, label: `${n.name || n.email} (신임)` }));
      return [...current, ...incoming].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    },
    [faculty, newTeachers]
  );

  // 현재 편집 상태 기준 미리보기: 자리별로 받을 제출 인계서 수, 분장표에 없는 올해 업무, 인수자 없는 제출 인계서
  const submittedDocs = useMemo(() => documents.filter(isSubmitted), [documents]);
  const preview = useMemo(() => {
    const list = roles || [];
    const perRole = list.map(role =>
      submittedDocs.filter(d => resolveReceiversFromRoster([d.primaryDuty, ...(d.subDuties || [])], [role]).length > 0).length
    );
    const mappedKeys = new Set(list.flatMap(r => r.sourceDuties.map(normalizeDutyName)));
    const unmappedDuties = catalog.filter(c => !mappedKeys.has(normalizeDutyName(c.duty)));
    const orphanDocs = submittedDocs.filter(
      d => isHandoverInAcademicHeadQueue(d.status) && resolveReceiversFromRoster([d.primaryDuty, ...(d.subDuties || [])], list).length === 0
    );
    return { perRole, unmappedDuties, orphanDocs };
  }, [roles, submittedDocs, catalog]);

  const update = (idx: number, patch: Partial<NextYearDutyRole>) => {
    setRoles(prev => (prev || []).map((r, i) => (i === idx ? { ...r, ...patch } : r)));
    setDirty(true);
    if (errors[idx]) setErrors(prev => ({ ...prev, [idx]: null }));
  };
  const addRoles = (items: NextYearDutyRole[]) => {
    setRoles(prev => [...(prev || []), ...items]);
    setDirty(true);
  };
  const remove = (idx: number) => {
    setRoles(prev => (prev || []).filter((_, i) => i !== idx));
    setErrors({});
    setDirty(true);
  };

  // 분장표에 아직 없는 올해 업무를 1업무 1자리로 채운다 (담당자는 비워 둠)
  const fillFromThisYear = () => {
    if (preview.unmappedDuties.length === 0) return;
    addRoles(preview.unmappedDuties.map(c => newRole({ name: c.duty, sourceDuties: [c.duty] })));
    toast({ description: t('c.handover.next_year_roster.NextYearDutyRosterEditor.1', { length: preview.unmappedDuties.length }) });
  };

  const handleSave = async () => {
    if (!roles) return;
    const clean = sanitizeRosterRoles(roles);
    const problems = validateRosterRoles(clean);
    if (problems.length > 0) {
      // 정리 후 인덱스가 화면 인덱스와 같도록 빈 줄을 먼저 걷어낸다
      setRoles(clean);
      const map: Record<number, RosterFieldError> = {};
      problems.forEach(p => { if (!map[p.index]) map[p.index] = { field: p.field, message: p.message }; });
      setErrors(map);
      const first = problems[0];
      requestAnimationFrame(() => {
        const target =
          first.field === 'name'
            ? document.getElementById(`roster-row-${first.index}-name`)
            : first.field === 'assignee'
              ? document.querySelector<HTMLElement>(`#roster-row-${first.index}-assignee button`)
              : document.getElementById(`roster-row-${first.index}-sources`);
        target?.focus();
        target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
      toast({ variant: 'destructive', description: t('c.handover.next_year_roster.NextYearDutyRosterEditor.2', { length: problems.length, message: problems[0].message }) });
      return;
    }
    setSaving(true);
    try {
      const result = await saveNextYearRoster(year, clean, currentUserProfile);
      toast({
        title: t('c.handover.next_year_roster.NextYearDutyRosterEditor.3'),
        description:
          result.routedCount > 0
            ? t('c.handover.next_year_roster.NextYearDutyRosterEditor.4', { routedCount: result.routedCount })
            : t('c.handover.next_year_roster.NextYearDutyRosterEditor.5'),
      });
      await load();
      onSaved?.();
    } catch (e: any) {
      console.error('[NextYearDutyRosterEditor] save error:', e);
      toast({ variant: 'destructive', description: t('c.handover.next_year_roster.NextYearDutyRosterEditor.6', { v: e?.message || e }) });
    } finally {
      setSaving(false);
    }
  };

  const disabled = isLocked || saving;

  return (
    <Card className="border border-slate-200 rounded-2xl shadow-2xs bg-white">
      <CardHeader className="p-4 pb-3 border-b border-slate-100 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#0E6EB8]" />
            {t('c.handover.next_year_roster.NextYearDutyRosterEditor.7', { v: year + 1 })}
          </CardTitle>
          <p className="text-[11px] text-slate-500 break-keep">
            {t('c.handover.next_year_roster.NextYearDutyRosterEditor.8')}
          </p>
          {savedMeta?.at && (
            <p className="text-[10px] text-slate-400">{t('c.handover.next_year_roster.NextYearDutyRosterEditor.9', { v: savedMeta.at.slice(0, 16).replace('T', ' '), v2: savedMeta.by || '-' })}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={fillFromThisYear}
            disabled={disabled || preview.unmappedDuties.length === 0}
            className="h-9 text-xs font-bold gap-1 border-slate-300"
          >
            <ListPlus className="w-3.5 h-3.5" />
            {t('c.handover.next_year_roster.NextYearDutyRosterEditor.10')}{preview.unmappedDuties.length > 0 ? ` (${preview.unmappedDuties.length})` : ''}
          </Button>
          <Button type="button" variant="outline" onClick={() => addRoles([newRole()])} disabled={disabled} className="h-9 text-xs font-bold gap-1 border-slate-300">
            <Plus className="w-3.5 h-3.5" />{t('c.handover.next_year_roster.NextYearDutyRosterEditor.11')}
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={disabled || !dirty}
            className="h-9 text-xs font-bold gap-1 bg-[#0E6EB8] hover:bg-[#1f5e94] text-white"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? t('c.handover.next_year_roster.NextYearDutyRosterEditor.12') : t('c.handover.next_year_roster.NextYearDutyRosterEditor.13')}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-4 space-y-3">
        {isLocked && (
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2">
            <Info className="w-3.5 h-3.5" />{t('c.handover.next_year_roster.NextYearDutyRosterEditor.14')}
          </div>
        )}
        {(preview.orphanDocs.length > 0 || preview.unmappedDuties.length > 0) && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 space-y-1 text-[11px] text-amber-900">
            {preview.orphanDocs.length > 0 && (
              <div className="flex items-start gap-1.5 font-bold">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span className="break-keep">
                  {t('c.handover.next_year_roster.NextYearDutyRosterEditor.15', { length: preview.orphanDocs.length, v: ' ' })}
                  {preview.orphanDocs.map(d => `${d.primaryDuty}(${d.authorName})`).join(', ')}
                </span>
              </div>
            )}
            {preview.unmappedDuties.length > 0 && (
              <div className="break-keep">
                {t('c.handover.next_year_roster.NextYearDutyRosterEditor.16', { length: preview.unmappedDuties.length })}{' '} {preview.unmappedDuties.slice(0, 12).map(c => c.duty).join(', ')}
                {preview.unmappedDuties.length > 12 ? t('c.handover.next_year_roster.NextYearDutyRosterEditor.17', { v: preview.unmappedDuties.length - 12 }) : ''}
              </div>
            )}
          </div>
        )}
        {dirty && <p className="text-[11px] font-bold text-[#0E6EB8]">{t('c.handover.next_year_roster.NextYearDutyRosterEditor.18')}</p>}

        {roles === null ? (
          <div className="flex items-center justify-center py-10 text-xs text-slate-400 gap-1.5">
            <Loader2 className="w-4 h-4 animate-spin" />{t('c.handover.next_year_roster.NextYearDutyRosterEditor.19')}
          </div>
        ) : roles.length === 0 ? (
          <div className="text-center py-10 text-xs text-slate-500 space-y-1">
            <p className="font-bold">{t('c.handover.next_year_roster.NextYearDutyRosterEditor.20')}</p>
            <p>{t('c.handover.next_year_roster.NextYearDutyRosterEditor.21')}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {roles.map((role, idx) => (
              <RosterRoleRow
                key={role.id}
                index={idx}
                role={role}
                catalog={catalog}
                facultyOptions={facultyOptions}
                receivedDocCount={preview.perRole[idx] || 0}
                error={errors[idx] || null}
                disabled={disabled}
                onChange={(patch) => update(idx, patch)}
                onRemove={() => remove(idx)}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
