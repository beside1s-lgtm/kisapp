'use client';

import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plane } from 'lucide-react';
import type { HandoverReturningInfo, HandoverServiceYearRow } from '@/lib/types/handover';
import { getServiceSchoolYears, rebuildServiceRows } from '@/lib/handover/returningTeacher';
import { useTranslation } from '@/hooks/use-translation';

interface ReturningTeacherInfoSectionProps {
  value: HandoverReturningInfo;
  onChange: (next: HandoverReturningInfo) => void;
  authorName: string;
  authorEmail: string;
  /** 현재 학년도 행 자동 채움용 */
  currentSchoolYear: number;
  currentDepartment?: string;
  currentDuty?: string;
  disabled?: boolean;
}

/**
 * 귀임 교원 인계서 추가 기재 사항: 한국 주소, 한국 원소속(학교명), 재직기간 현황(학년도별 1행)
 */
export function ReturningTeacherInfoSection({
  value,
  onChange,
  authorName,
  authorEmail,
  currentSchoolYear,
  currentDepartment,
  currentDuty,
  disabled,
}: ReturningTeacherInfoSectionProps) {
  const { t } = useTranslation();
  const years = getServiceSchoolYears(value.serviceStartDate, value.serviceEndDate);

  const updatePeriod = (patch: Partial<Pick<HandoverReturningInfo, 'serviceStartDate' | 'serviceEndDate'>>) => {
    const next = { ...value, ...patch };
    next.serviceYears = rebuildServiceRows(next.serviceStartDate, next.serviceEndDate, value.serviceYears || [], {
      schoolYear: currentSchoolYear,
      department: currentDepartment,
      duty: currentDuty,
    });
    onChange(next);
  };

  const updateRow = (schoolYear: number, patch: Partial<HandoverServiceYearRow>) => {
    onChange({
      ...value,
      serviceYears: (value.serviceYears || []).map(r => (r.schoolYear === schoolYear ? { ...r, ...patch } : r)),
    });
  };

  const cellInput = 'h-8 text-xs bg-white border-slate-300 px-1.5 text-center';

  return (
    <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/50 p-3">
      <div className="flex items-center gap-1.5">
        <Plane className="h-4 w-4 text-sky-700" />
        <span className="text-sm font-extrabold text-sky-900">{t('c.handover.ReturningTeacherInfoSection.1')}</span>
        <span className="text-[11px] text-sky-700">
          {t('c.handover.ReturningTeacherInfoSection.2')}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1">
          <Label className="text-xs font-bold text-slate-700">{t('c.handover.ReturningTeacherInfoSection.3')}</Label>
          <div className="h-9 flex items-center px-2 text-xs rounded-md border border-slate-200 bg-slate-50 text-slate-700">
            {authorName} <span className="ml-1.5 text-slate-500">{authorEmail}</span>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs font-bold text-slate-700">{t('c.handover.ReturningTeacherInfoSection.4')}</Label>
          <Input
            value={value.koreaOriginalSchool}
            onChange={e => onChange({ ...value, koreaOriginalSchool: e.target.value })}
            placeholder={t('c.handover.ReturningTeacherInfoSection.5')}
            className="h-9 text-xs bg-white border-slate-300"
            disabled={disabled}
          />
        </div>
        <div className="flex flex-col gap-1 md:col-span-2">
          <Label className="text-xs font-bold text-slate-700">{t('c.handover.ReturningTeacherInfoSection.6')}</Label>
          <Input
            value={value.koreaAddress}
            onChange={e => onChange({ ...value, koreaAddress: e.target.value })}
            placeholder={t('c.handover.ReturningTeacherInfoSection.7')}
            className="h-9 text-xs bg-white border-slate-300"
            disabled={disabled}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <Label className="text-xs font-bold text-slate-700">{t('c.handover.ReturningTeacherInfoSection.8')}</Label>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Input
            type="date"
            value={value.serviceStartDate}
            onChange={e => updatePeriod({ serviceStartDate: e.target.value })}
            className="h-8 w-40 text-xs bg-white border-slate-300"
            disabled={disabled}
            aria-label={t('c.handover.ReturningTeacherInfoSection.9')}
          />
          <span className="text-slate-500">~</span>
          <Input
            type="date"
            value={value.serviceEndDate}
            onChange={e => updatePeriod({ serviceEndDate: e.target.value })}
            className="h-8 w-40 text-xs bg-white border-slate-300"
            disabled={disabled}
            aria-label={t('c.handover.ReturningTeacherInfoSection.10')}
          />
          <span className="font-bold text-sky-800">{years.length > 0 ? t('c.handover.ReturningTeacherInfoSection.11', { length: years.length }) : ''}</span>
          {years.length === 0 && (
            <span className="text-[11px] text-slate-500">{t('c.handover.ReturningTeacherInfoSection.12')}</span>
          )}
        </div>
      </div>

      {years.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="border border-slate-300 px-1 py-1.5 w-[11%]">{t('p.field_trip_registry.4')}</th>
                <th className="border border-slate-300 px-1 py-1.5 w-[9%]">{t('student.grade')}</th>
                <th className="border border-slate-300 px-1 py-1.5 w-[15%]">{t('c.handover.ReturningTeacherInfoSection.13')}<br />{t('c.handover.ReturningTeacherInfoSection.14')}</th>
                <th className="border border-slate-300 px-1 py-1.5 w-[18%]">{t('c.handover.HandoverViewer.47')}</th>
                <th className="border border-slate-300 px-1 py-1.5">{t('c.handover.HandoverViewer.48')}</th>
                <th className="border border-slate-300 px-1 py-1.5 w-[14%]">{t('teacher_afterschool.th_remarks')}</th>
              </tr>
            </thead>
            <tbody>
              {(value.serviceYears || []).map(row => (
                <tr key={row.schoolYear}>
                  <td className="border border-slate-300 px-1 py-1 text-center font-bold text-slate-700">{row.schoolYear}</td>
                  <td className="border border-slate-300 p-1">
                    <Input value={row.grade} onChange={e => updateRow(row.schoolYear, { grade: e.target.value })} placeholder={t('c.teacher.homeroom.EditHomeroomStudentDialog.10')} className={cellInput} disabled={disabled} />
                  </td>
                  <td className="border border-slate-300 p-1">
                    <Input value={row.homeroom} onChange={e => updateRow(row.schoolYear, { homeroom: e.target.value })} placeholder={t('c.handover.ReturningTeacherInfoSection.15')} className={cellInput} disabled={disabled} />
                  </td>
                  <td className="border border-slate-300 p-1">
                    <Input value={row.department} onChange={e => updateRow(row.schoolYear, { department: e.target.value })} placeholder={t('c.handover.ReturningTeacherInfoSection.16')} className={cellInput} disabled={disabled} />
                  </td>
                  <td className="border border-slate-300 p-1">
                    <Input value={row.duty} onChange={e => updateRow(row.schoolYear, { duty: e.target.value })} placeholder={t('c.handover.ReturningTeacherInfoSection.17')} className={cellInput} disabled={disabled} />
                  </td>
                  <td className="border border-slate-300 p-1">
                    <Input value={row.note} onChange={e => updateRow(row.schoolYear, { note: e.target.value })} className={cellInput} disabled={disabled} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
