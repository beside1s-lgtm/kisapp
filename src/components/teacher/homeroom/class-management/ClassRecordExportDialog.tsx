'use client';

import React, { useState } from 'react';
import { Download, ShieldAlert } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useTranslation } from '@/hooks/use-translation';

export type ClassRecordExportOptions = { includePhotos: boolean; includeCounsel: boolean };

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  classLabel: string;
  academicYear: number;
  exporting: boolean;
  onExport: (opts: ClassRecordExportOptions) => void;
}

/** 학급 기록 내보내기(보관용) — 포함 항목 선택 + 개인정보 안내 */
export function ClassRecordExportDialog({ open, onOpenChange, classLabel, academicYear, exporting, onExport }: Props) {
  const { t } = useTranslation();
  const [includePhotos, setIncludePhotos] = useState(true);
  const [includeCounsel, setIncludeCounsel] = useState(true);

  return (
    <Dialog open={open} onOpenChange={(v) => !exporting && onOpenChange(v)}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-black">{t('c.teacher.homeroom.class_management.ClassRecordExportDialog.1')}</DialogTitle>
          <DialogDescription>
            {t('c.teacher.homeroom.class_management.ClassRecordExportDialog.2', { academicYear, classLabel })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
            <Checkbox checked={includePhotos} onCheckedChange={(v) => setIncludePhotos(v === true)} className="mt-0.5" />
            <span>
              <span className="block text-sm font-bold text-slate-800">{t('c.teacher.homeroom.class_management.ClassRecordExportDialog.3')}</span>
              <span className="block text-xs text-slate-500">{t('c.teacher.homeroom.class_management.ClassRecordExportDialog.4')}</span>
            </span>
          </label>
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
            <Checkbox checked={includeCounsel} onCheckedChange={(v) => setIncludeCounsel(v === true)} className="mt-0.5" />
            <span>
              <span className="block text-sm font-bold text-slate-800">{t('c.teacher.homeroom.class_management.ClassRecordExportDialog.5')}</span>
              <span className="block text-xs text-slate-500">{t('c.teacher.homeroom.class_management.ClassRecordExportDialog.6')}</span>
            </span>
          </label>
        </div>

        <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 leading-relaxed">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <p>
            {t('c.teacher.homeroom.class_management.ClassRecordExportDialog.7')}{includePhotos ? t('c.teacher.homeroom.class_management.ClassRecordExportDialog.9') : ''}
            {includeCounsel ? t('c.teacher.homeroom.class_management.ClassRecordExportDialog.10') : ''}{t('c.teacher.homeroom.class_management.ClassRecordExportDialog.8')}
          </p>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={exporting}>
            {t('cancel')}
          </Button>
          <Button onClick={() => onExport({ includePhotos, includeCounsel })} disabled={exporting} className="gap-1 font-bold">
            <Download className="w-4 h-4" />
            {exporting ? t('c.teacher.homeroom.ClassManagementTab.51') : t('c.teacher.homeroom.class_management.ClassRecordExportDialog.11')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
