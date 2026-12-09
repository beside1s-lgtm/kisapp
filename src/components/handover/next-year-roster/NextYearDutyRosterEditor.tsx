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
import { RosterRoleRow, type RosterFieldError } from './RosterRoleRow';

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
  const { toast } = useToast();
  const [roles, setRoles] = useState<NextYearDutyRole[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<number, RosterFieldError>>({});
  const [savedMeta, setSavedMeta] = useState<{ at?: string; by?: string } | null>(null);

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
    () => buildThisYearDutyCatalog(faculty, (email) => getAssignedDutiesForTeacher(email, org), documents, isSubmitted),
    [faculty, org, documents]
  );
  const facultyOptions = useMemo(
    () =>
      faculty
        .map(f => ({ value: f.email.trim().toLowerCase(), name: f.name || f.email, label: `${f.name || f.email}${f.dept ? ` (${f.dept})` : ''}` }))
        .sort((a, b) => a.name.localeCompare(b.name, 'ko')),
    [faculty]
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
    toast({ description: `올해 업무 ${preview.unmappedDuties.length}개를 추가했습니다. 담당자를 지정하고, 합치거나 나눌 업무는 줄을 정리해 주세요.` });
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
      toast({ variant: 'destructive', description: `${problems.length}개 줄을 확인해 주세요. ${problems[0].message}` });
      return;
    }
    setSaving(true);
    try {
      const result = await saveNextYearRoster(year, clean, currentUserProfile);
      toast({
        title: '차년도 업무분장표 저장 완료',
        description:
          result.routedCount > 0
            ? `제출된 인계서 ${result.routedCount}건의 인수자를 새 분장표에 맞게 연결했습니다. 새로 연결된 인수자에게 인수 확인 팝업이 발송됩니다.`
            : '인수자가 바뀐 제출 인계서는 없습니다. 앞으로 제출되는 인계서는 이 분장표에 따라 자동으로 연결됩니다.',
      });
      await load();
      onSaved?.();
    } catch (e: any) {
      console.error('[NextYearDutyRosterEditor] save error:', e);
      toast({ variant: 'destructive', description: `저장하지 못했습니다: ${e?.message || e}` });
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
            {year + 1}학년도 업무분장표 (인계서 받을 담당자)
          </CardTitle>
          <p className="text-[11px] text-slate-500 break-keep">
            차년도 업무마다 담당자 1명과 넘겨받을 올해 업무를 지정하세요. 인계자는 자기 업무 인계서만 제출하고, 인계서는 그 업무를 넘겨받는 담당자에게 자동으로 갑니다.
            업무를 합치려면 한 줄에 올해 업무를 여러 개, 나누려면 같은 올해 업무를 여러 줄에 넣으세요.
          </p>
          {savedMeta?.at && (
            <p className="text-[10px] text-slate-400">마지막 저장: {savedMeta.at.slice(0, 16).replace('T', ' ')} · {savedMeta.by || '-'}</p>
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
            올해 업무로 채우기{preview.unmappedDuties.length > 0 ? ` (${preview.unmappedDuties.length})` : ''}
          </Button>
          <Button type="button" variant="outline" onClick={() => addRoles([newRole()])} disabled={disabled} className="h-9 text-xs font-bold gap-1 border-slate-300">
            <Plus className="w-3.5 h-3.5" />줄 추가
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={disabled || !dirty}
            className="h-9 text-xs font-bold gap-1 bg-[#0E6EB8] hover:bg-[#1f5e94] text-white"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? '저장 중…' : '저장 및 인계서 연결'}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-4 space-y-3">
        {isLocked && (
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2">
            <Info className="w-3.5 h-3.5" />인수인계가 잠겨 있어 분장표를 수정할 수 없습니다.
          </div>
        )}
        {(preview.orphanDocs.length > 0 || preview.unmappedDuties.length > 0) && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 space-y-1 text-[11px] text-amber-900">
            {preview.orphanDocs.length > 0 && (
              <div className="flex items-start gap-1.5 font-bold">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span className="break-keep">
                  받을 담당자가 없는 제출 인계서 {preview.orphanDocs.length}건:{' '}
                  {preview.orphanDocs.map(d => `${d.primaryDuty}(${d.authorName})`).join(', ')}
                </span>
              </div>
            )}
            {preview.unmappedDuties.length > 0 && (
              <div className="break-keep">
                분장표에 넣지 않은 올해 업무 {preview.unmappedDuties.length}개: {preview.unmappedDuties.slice(0, 12).map(c => c.duty).join(', ')}
                {preview.unmappedDuties.length > 12 ? ` 외 ${preview.unmappedDuties.length - 12}개` : ''}
              </div>
            )}
          </div>
        )}
        {dirty && <p className="text-[11px] font-bold text-[#0E6EB8]">저장하지 않은 변경이 있습니다.</p>}

        {roles === null ? (
          <div className="flex items-center justify-center py-10 text-xs text-slate-400 gap-1.5">
            <Loader2 className="w-4 h-4 animate-spin" />분장표를 불러오는 중…
          </div>
        ) : roles.length === 0 ? (
          <div className="text-center py-10 text-xs text-slate-500 space-y-1">
            <p className="font-bold">아직 만든 차년도 업무분장표가 없습니다.</p>
            <p>[올해 업무로 채우기]로 올해 업무를 불러온 뒤 담당자를 지정하거나, [줄 추가]로 직접 만드세요.</p>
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
