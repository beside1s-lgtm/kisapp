'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { PlusCircle, Trash2 } from 'lucide-react';
import type { UseFormRegister, UseFormWatch, UseFormSetValue, FieldArrayWithId, FieldErrors } from 'react-hook-form';
import type { DutyFormValues } from '@/app/(app)/teacher/duty/page';
import { useTranslation } from '@/hooks/use-translation';

export function StudyAbroadPlanSection({
  register,
  errors,
  watch,
  setValue,
  fields,
  append,
  remove,
}: {
  register: UseFormRegister<DutyFormValues>;
  errors: FieldErrors<DutyFormValues>;
  watch: UseFormWatch<DutyFormValues>;
  setValue: UseFormSetValue<DutyFormValues>;
  fields: FieldArrayWithId<DutyFormValues, 'studyAbroadPlan.schedules', 'id'>[];
  append: (item: any) => void;
  remove: (index: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-6 pt-6 border-t-2 border-primary/20 animate-in slide-in-from-top-4 duration-500">
      <div className="bg-primary/5 p-4 rounded-xl border border-primary/20">
        <h3 className="text-lg font-bold text-primary flex items-center gap-2">
          {t('c.teacher_duty.StudyAbroadPlanSection.1')}
        </h3>
        <p className="text-xs text-muted-foreground mt-1">
          {t('c.teacher_duty.StudyAbroadPlanSection.2')}
        </p>
      </div>

      {/* 기본 인적 사항 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <Label className="font-bold text-sm">{t('ui.header.affiliation')}</Label>
          <Input {...register('studyAbroadPlan.affiliation')} className="h-12" placeholder={t('c.teacher_duty.StudyAbroadPlanSection.3')} />
          {errors.studyAbroadPlan?.affiliation && (
            <p className="text-xs text-destructive">{errors.studyAbroadPlan.affiliation.message}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label className="font-bold text-sm">{t('c.teacher_duty.StudyAbroadPlanSection.4')}</Label>
          <Input {...register('studyAbroadPlan.position')} className="h-12" placeholder={t('c.teacher_duty.StudyAbroadPlanSection.5')} />
          {errors.studyAbroadPlan?.position && (
            <p className="text-xs text-destructive">{errors.studyAbroadPlan.position.message}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label className="font-bold text-sm">{t('c.profile_modal.17')}</Label>
          <Input {...register('studyAbroadPlan.name')} className="h-12" placeholder={t('student.name_placeholder')} />
          {errors.studyAbroadPlan?.name && (
            <p className="text-xs text-destructive">{errors.studyAbroadPlan.name.message}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label className="font-bold text-sm">{t('c.teacher_duty.StudyAbroadPlanSection.6')}</Label>
          <Input {...register('studyAbroadPlan.subject')} className="h-12" placeholder={t('c.teacher_duty.StudyAbroadPlanSection.7')} />
          {errors.studyAbroadPlan?.subject && (
            <p className="text-xs text-destructive">{errors.studyAbroadPlan.subject.message}</p>
          )}
        </div>
      </div>

      {/* 기간 정보 (자동 연동 & 노출) */}
      <div className="space-y-2">
        <Label className="font-bold text-sm">{t('c.teacher_duty.StudyAbroadPlanSection.8')}</Label>
        <div className="p-4 bg-muted/30 border rounded-lg h-12 flex items-center text-sm font-semibold text-gray-700">
          {(() => {
            const sDate = watch('startDate');
            const eDate = watch('endDate');
            const tDays = watch('totalDays');
            return sDate && eDate
              ? t('c.teacher_duty.StudyAbroadPlanSection.9', { sDate: sDate.replace(/-/g, '.'), eDate: eDate.replace(/-/g, '.'), v: tDays || 0 })
              : t('c.teacher_duty.StudyAbroadPlanSection.10');
          })()}
        </div>
      </div>

      {/* 연수 구분 */}
      <div className="space-y-3">
        <Label className="font-bold text-sm">{t('c.teacher_duty.StudyAbroadPlanSection.11')}</Label>
        <RadioGroup
          value={watch('studyAbroadPlan.category')}
          onValueChange={(val) => setValue('studyAbroadPlan.category', val)}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {[
            '교직단체가 주관하는 연수',
            '해외 교육기관의 초청',
            '개인의 학습자료 수집',
            '기타'
          ].map((cat) => (
            <div key={cat} className="flex items-center space-x-2 border p-3 rounded-lg hover:bg-muted/30 transition-colors">
              <RadioGroupItem value={cat} id={`cat-${cat}`} />
              <Label htmlFor={`cat-${cat}`} className="cursor-pointer text-sm font-medium w-full">{t(`ui.abroad_cat.${cat}`, { defaultValue: cat })}</Label>
            </div>
          ))}
        </RadioGroup>
        {watch('studyAbroadPlan.category') === '기타' && (
          <div className="pt-2 animate-in slide-in-from-top-2 duration-300">
            <Label className="font-bold text-xs text-muted-foreground">{t('c.teacher_duty.StudyAbroadPlanSection.15')}</Label>
            <Input {...register('studyAbroadPlan.categoryEtcDetail')} placeholder={t('c.teacher_duty.StudyAbroadPlanSection.16')} className="h-10 mt-1" />
          </div>
        )}
        {errors.studyAbroadPlan?.category && (
          <p className="text-xs text-destructive">{errors.studyAbroadPlan.category.message}</p>
        )}
      </div>

      {/* 목적(배경) */}
      <div className="space-y-2">
        <Label className="font-bold text-sm">{t('c.teacher_duty.StudyAbroadPlanSection.17')}</Label>
        <Textarea
          {...register('studyAbroadPlan.purpose')}
          placeholder={t('c.teacher_duty.StudyAbroadPlanSection.18')}
          className="min-h-[100px] text-sm"
        />
        {errors.studyAbroadPlan?.purpose && (
          <p className="text-xs text-destructive">{errors.studyAbroadPlan.purpose.message}</p>
        )}
      </div>

      {/* 연수 세부 일정 */}
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <Label className="font-bold text-sm">{t('c.teacher_duty.StudyAbroadPlanSection.19')}</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => append({ date: '', departure: '', destination: '', institution: '', content: '', note: '' })}
            className="text-primary hover:text-primary-foreground hover:bg-primary"
          >
            <PlusCircle className="mr-1.5 h-4 w-4" /> {' '}{t('c.teacher_duty.StudyAbroadPlanSection.20')}
          </Button>
        </div>
        {errors.studyAbroadPlan?.schedules && (
          <p className="text-xs text-destructive">{t('c.teacher_duty.StudyAbroadPlanSection.21')}</p>
        )}

        <div className="border rounded-lg overflow-x-auto bg-white shadow-sm">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b text-muted-foreground font-semibold text-xs">
                <th className="p-3 text-left min-w-[90px]">{t('c.teacher_duty.StudyAbroadPlanSection.22')}</th>
                <th className="p-3 text-left min-w-[100px]">{t('c.teacher_duty.StudyAbroadPlanSection.23')}</th>
                <th className="p-3 text-left min-w-[100px]">{t('c.teacher_duty.StudyAbroadPlanSection.24')}</th>
                <th className="p-3 text-left min-w-[150px]">{t('c.teacher_duty.StudyAbroadPlanSection.25')}</th>
                <th className="p-3 text-left min-w-[200px]">{t('c.teacher_duty.StudyAbroadPlanSection.26')}</th>
                <th className="p-3 text-left min-w-[100px]">{t('teacher_afterschool.th_remarks')}</th>
                <th className="p-3 text-center w-12"></th>
              </tr>
            </thead>
            <tbody>
              {fields.map((field, index) => (
                <tr key={field.id} className="border-b last:border-0 hover:bg-muted/10">
                  <td className="p-2">
                    <Input {...register(`studyAbroadPlan.schedules.${index}.date` as const)} placeholder={t('c.teacher_duty.StudyAbroadPlanSection.27')} className="h-9 text-xs" />
                  </td>
                  <td className="p-2">
                    <Input {...register(`studyAbroadPlan.schedules.${index}.departure` as const)} placeholder={t('c.teacher_duty.StudyAbroadPlanSection.28')} className="h-9 text-xs" />
                  </td>
                  <td className="p-2">
                    <Input {...register(`studyAbroadPlan.schedules.${index}.destination` as const)} placeholder={t('c.teacher_duty.StudyAbroadPlanSection.29')} className="h-9 text-xs" />
                  </td>
                  <td className="p-2">
                    <Input {...register(`studyAbroadPlan.schedules.${index}.institution` as const)} placeholder={t('c.teacher_duty.StudyAbroadPlanSection.30')} className="h-9 text-xs" />
                  </td>
                  <td className="p-2">
                    <Input {...register(`studyAbroadPlan.schedules.${index}.content` as const)} placeholder={t('c.teacher_duty.StudyAbroadPlanSection.31')} className="h-9 text-xs" />
                  </td>
                  <td className="p-2">
                    <Input {...register(`studyAbroadPlan.schedules.${index}.note` as const)} className="h-9 text-xs" />
                  </td>
                  <td className="p-2 text-center">
                    {fields.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => remove(index)}
                        className="h-8 w-8 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 연수 효과 */}
      <div className="space-y-2">
        <Label className="font-bold text-sm">{t('c.teacher_duty.StudyAbroadPlanSection.32')}</Label>
        <Textarea
          {...register('studyAbroadPlan.effects')}
          placeholder={t('c.teacher_duty.StudyAbroadPlanSection.33')}
          className="min-h-[100px] text-sm"
        />
        {errors.studyAbroadPlan?.effects && (
          <p className="text-xs text-destructive">{errors.studyAbroadPlan.effects.message}</p>
        )}
      </div>
    </div>
  );
}
