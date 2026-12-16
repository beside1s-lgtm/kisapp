'use client';

import React from 'react';
import { Trash2, X, FileText } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { NextYearDutyRole } from '@/lib/types/handover';
import type { ThisYearDutyCatalogItem } from '@/lib/services/handoverRosterService';
import { normalizeDutyName } from '@/lib/handover/handoverReceivers';
import { SourceDutyPicker } from './SourceDutyPicker';
import { AssigneePicker } from './AssigneePicker';
import { useTranslation } from '@/hooks/use-translation';

export type RosterFieldError = { field: 'name' | 'assignee' | 'sourceDuties'; message: string } | null;

/** 차년도 업무분장표 한 줄: 차년도 업무명 · 담당자 · 넘겨받을 올해 업무 */
export function RosterRoleRow({
  index,
  role,
  catalog,
  facultyOptions,
  receivedDocCount,
  error,
  disabled,
  onChange,
  onRemove,
}: {
  index: number;
  role: NextYearDutyRole;
  catalog: ThisYearDutyCatalogItem[];
  facultyOptions: { value: string; label: string; name: string }[];
  /** 이 자리가 받게 될 제출된 인계서 수 (현재 편집 상태 기준 미리보기) */
  receivedDocCount: number;
  error: RosterFieldError;
  disabled?: boolean;
  onChange: (patch: Partial<NextYearDutyRole>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const toggleDuty = (duty: string) => {
    const key = normalizeDutyName(duty);
    const exists = role.sourceDuties.some(d => normalizeDutyName(d) === key);
    onChange({ sourceDuties: exists ? role.sourceDuties.filter(d => normalizeDutyName(d) !== key) : [...role.sourceDuties, duty] });
  };
  const errId = `roster-row-${index}-error`;

  return (
    <div className={cn('rounded-xl border bg-white p-3 space-y-2', error ? 'border-destructive/60' : 'border-slate-200')}>
      <div className="flex flex-col md:flex-row md:items-start gap-2">
        <div className="md:w-[32%] min-w-0 space-y-1">
          <label htmlFor={`roster-row-${index}-name`} className="text-[10px] font-bold text-slate-500">
            {t('c.handover.next_year_roster.RosterRoleRow.1')}{' '} <span className="text-destructive" aria-hidden>*</span><span className="sr-only">{t('c.document_view.84')}</span>
          </label>
          <Input
            id={`roster-row-${index}-name`}
            value={role.name}
            disabled={disabled}
            onChange={e => onChange({ name: e.target.value })}
            placeholder={t('c.handover.next_year_roster.RosterRoleRow.2')}
            aria-invalid={error?.field === 'name' || undefined}
            aria-describedby={error ? errId : undefined}
            className={cn('h-8 text-xs font-bold', error?.field === 'name' && 'border-destructive')}
          />
        </div>
        <div id={`roster-row-${index}-assignee`} className="md:w-[28%] min-w-0 space-y-1">
          <span className="text-[10px] font-bold text-slate-500">
            {t('p.parents.volunteer.64')}{' '} <span className="text-destructive" aria-hidden>*</span><span className="sr-only">{t('c.document_view.84')}</span>
          </span>
          <AssigneePicker
            options={facultyOptions}
            value={role.assigneeEmail}
            disabled={disabled}
            invalid={error?.field === 'assignee'}
            onSelect={(email, name) => onChange({ assigneeEmail: email, assigneeName: name })}
          />
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold text-slate-500">
              {t('c.handover.next_year_roster.RosterRoleRow.3')}{' '} <span className="text-destructive" aria-hidden>*</span><span className="sr-only">{t('c.document_view.84')}</span>
            </span>
            {receivedDocCount > 0 && (
              <span className="flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 whitespace-nowrap">
                <FileText className="w-3 h-3" />{t('c.handover.next_year_roster.RosterRoleRow.4', { receivedDocCount })}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {role.sourceDuties.map(d => (
              <span key={d} className="inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 break-keep">
                {d}
                {!disabled && (
                  <button type="button" onClick={() => toggleDuty(d)} aria-label={t('c.handover.next_year_roster.RosterRoleRow.5', { d })} className="p-0.5 rounded hover:bg-sky-100">
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
            {!disabled && (
              <SourceDutyPicker
                catalog={catalog}
                selected={role.sourceDuties}
                onToggle={toggleDuty}
                invalid={error?.field === 'sourceDuties'}
                triggerId={`roster-row-${index}-sources`}
              />
            )}
          </div>
        </div>
        {!disabled && (
          <Button
            type="button"
            variant="ghost"
            onClick={onRemove}
            aria-label={`${role.name || t('c.handover.next_year_roster.RosterRoleRow.6')} 삭제`}
            className="h-9 w-9 p-0 shrink-0 self-end md:self-start text-slate-400 hover:text-destructive"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        )}
      </div>
      {error && (
        <p id={errId} role="alert" className="text-[11px] font-bold text-destructive">
          {error.message}
        </p>
      )}
    </div>
  );
}
