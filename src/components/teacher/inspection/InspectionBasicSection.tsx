'use client';

import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { InspectionData, InspectionVendor } from '@/lib/types/inspection';
import { emptyVendor, type InspectionErrors } from '@/lib/inspection/inspectionRules';
import { errorClass, FieldError } from './InspectionFieldBits';
import { useTranslation } from '@/hooks/use-translation';

const Req = () => {
  const { t } = useTranslation();
  return (
  <span className="text-destructive" aria-hidden="true">
    *<span className="sr-only">{t('c.teacher.inspection.InspectionBasicSection.1')}</span>
  </span>
);
};

/** 1. 사업명 · 납품처/납품일 · 검수일 */
export function InspectionBasicSection({
  data,
  errors,
  onChange,
}: {
  data: InspectionData;
  errors: InspectionErrors;
  onChange: (patch: Partial<InspectionData>) => void;
}) {
  const { t } = useTranslation();
  const updateVendor = (id: string, patch: Partial<InspectionVendor>) =>
    onChange({ vendors: data.vendors.map((v) => (v.id === id ? { ...v, ...patch } : v)) });

  return (
    <section className="space-y-4">
      <div>
        <Label htmlFor="insp-projectName" className="font-bold">
          {t('c.teacher.inspection.InspectionBasicSection.2')}{' '} <Req />
        </Label>
        <Input
          id="insp-projectName"
          value={data.projectName}
          onChange={(e) => onChange({ projectName: e.target.value })}
          aria-invalid={!!errors.projectName || undefined}
          className={`mt-1 h-10 ${errorClass(!!errors.projectName)}`}
        />
        <FieldError message={errors.projectName} />
      </div>

      <div>
        <div className="flex items-center justify-between">
          <Label className="font-bold">
            {t('c.teacher.inspection.InspectionBasicSection.3')}{' '} <Req />
          </Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 gap-1 text-primary font-semibold"
            onClick={() => onChange({ vendors: [...data.vendors, emptyVendor(data.vendors[data.vendors.length - 1]?.deliveryDate || '')] })}
          >
            <Plus className="h-4 w-4" /> {' '}{t('c.teacher.inspection.InspectionBasicSection.4')}
          </Button>
        </div>
        <div className="mt-1 space-y-2">
          {data.vendors.map((v) => {
            const nameErr = errors[`vendor-${v.id}-name`];
            const dateErr = errors[`vendor-${v.id}-date`];
            return (
              <div key={v.id}>
                <div className="flex items-center gap-2">
                  <Input
                    id={`insp-vendor-${v.id}-name`}
                    aria-label={t('c.teacher.inspection.InspectionBasicSection.5')}
                    value={v.name}
                    onChange={(e) => updateVendor(v.id, { name: e.target.value })}
                    aria-invalid={!!nameErr || undefined}
                    className={`h-10 flex-1 min-w-0 ${errorClass(!!nameErr)}`}
                  />
                  <Input
                    id={`insp-vendor-${v.id}-date`}
                    type="date"
                    aria-label={t('c.teacher.inspection.InspectionBasicSection.6')}
                    value={v.deliveryDate}
                    onChange={(e) => updateVendor(v.id, { deliveryDate: e.target.value })}
                    aria-invalid={!!dateErr || undefined}
                    className={`h-10 w-[9.5rem] shrink-0 ${errorClass(!!dateErr)}`}
                  />
                  {data.vendors.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('c.teacher.inspection.InspectionBasicSection.7')}
                      className="h-10 w-10 shrink-0 text-slate-500"
                      onClick={() => onChange({ vendors: data.vendors.filter((x) => x.id !== v.id) })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <FieldError message={nameErr || dateErr} />
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <div>
          <Label htmlFor="insp-inspectionDate" className="font-bold">
            {t('c.teacher.inspection.InspectionBasicSection.8')}{' '} <Req />
          </Label>
          <Input
            id="insp-inspectionDate"
            type="date"
            value={data.inspectionDate}
            onChange={(e) => onChange({ inspectionDate: e.target.value })}
            aria-invalid={!!errors.inspectionDate || undefined}
            className={`mt-1 h-10 ${errorClass(!!errors.inspectionDate)}`}
          />
        </div>
        <div>
          <Label htmlFor="insp-inspectorPosition" className="font-bold">
            {t('c.teacher.inspection.InspectionBasicSection.9')}
          </Label>
          <Input
            id="insp-inspectorPosition"
            value={data.inspectorPosition}
            onChange={(e) => onChange({ inspectorPosition: e.target.value })}
            className="mt-1 h-10"
          />
        </div>
      </div>
      <FieldError message={errors.inspectionDate} />
    </section>
  );
}
