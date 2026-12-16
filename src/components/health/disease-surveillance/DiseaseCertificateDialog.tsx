'use client';

import React, { useRef, useState } from 'react';
import { FileCheck, Camera, X, Check, AlertCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { DiseaseRecord } from '@/lib/services/healthService';
import { compressCertificateImage } from '@/lib/imageResize';
import { useTranslation } from '@/hooks/use-translation';

interface DiseaseCertificateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: DiseaseRecord | null;
  onUpdateCertificate: (record: DiseaseRecord, submitted: boolean, newUrl?: string) => Promise<void>;
}

export function DiseaseCertificateDialog({
  open,
  onOpenChange,
  record,
  onUpdateCertificate,
}: DiseaseCertificateDialogProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  if (!record) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);
    try {
      const compressed = await compressCertificateImage(file);
      await onUpdateCertificate(record, true, compressed);
    } catch (err: any) {
      alert(err.message || t('c.health.disease_surveillance.DiseaseCertificateDialog.1'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleStatus = async (submitted: boolean) => {
    setIsProcessing(true);
    try {
      await onUpdateCertificate(record, submitted);
      onOpenChange(false);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <FileCheck className="w-5 h-5 text-indigo-600" />
            {t('c.health.disease_surveillance.DiseaseCertificateDialog.2')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            <span className="font-bold text-slate-800">
              {t('c.health.disease_surveillance.DiseaseCertificateDialog.4', { grade: record.grade, classNum: record.classNum, studentName: record.studentName })}
            </span>
            {t('c.health.disease_surveillance.DiseaseCertificateDialog.3')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {/* 현재 상태 배지 */}
          <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-lg border border-slate-200">
            <span className="text-xs font-semibold text-slate-600">{t('c.health.disease_surveillance.DiseaseCertificateDialog.5')}</span>
            {record.medicalCertificateSubmitted ? (
              <Badge className="bg-sky-600 text-white font-bold text-xs px-2 py-0.5">
                {t('p.parents.apply.51')}
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 font-bold text-xs px-2 py-0.5">
                {t('c.teacher.disease.StaffDiseaseHistory.20')}
              </Badge>
            )}
          </div>

          {/* 소견서 이미지 뷰어 */}
          <div className="border rounded-xl p-2 bg-slate-50/50 flex flex-col items-center justify-center min-h-[180px]">
            {record.medicalCertificateUrl ? (
              <div className="space-y-2 text-center w-full">
                <div className="max-h-[300px] overflow-auto rounded-lg border bg-white p-1">
                  <img
                    src={record.medicalCertificateUrl}
                    alt={t('c.health.disease_surveillance.DiseaseCertificateDialog.6')}
                    className="max-h-[280px] mx-auto object-contain rounded"
                  />
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-7 text-xs gap-1 font-semibold"
                    disabled={isProcessing}
                  >
                    <Camera className="w-3.5 h-3.5 text-indigo-600" />
                    {t('c.health.disease_surveillance.DiseaseCertificateDialog.7')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="text-center py-6 px-4 space-y-2.5">
                <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-slate-700">{t('c.health.disease_surveillance.DiseaseCertificateDialog.8')}</p>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    {t('c.health.disease_surveillance.DiseaseCertificateDialog.9')}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-7 text-xs gap-1 font-semibold bg-white"
                  disabled={isProcessing}
                >
                  <Camera className="w-3.5 h-3.5 text-indigo-600" />
                  {t('c.health.disease_surveillance.DiseaseCertificateDialog.10')}
                </Button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-2 border-t">
          {record.medicalCertificateSubmitted ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessing}
              onClick={() => handleToggleStatus(false)}
              className="w-full sm:w-auto h-8 text-xs text-rose-600 border-rose-300 hover:bg-rose-50 font-bold"
            >
              {t('c.health.disease_surveillance.DiseaseCertificateDialog.11')}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={() => handleToggleStatus(true)}
              className="w-full sm:w-auto h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Check className="w-3.5 h-3.5 mr-1" />
              {t('c.health.disease_surveillance.DiseaseCertificateDialog.12')}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto h-8 text-xs"
          >
            {t('close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
