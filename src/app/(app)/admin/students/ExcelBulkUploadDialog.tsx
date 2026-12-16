'use client';

import type { RefObject } from 'react';
import { Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { useTranslation } from '@/hooks/use-translation';

/**
 * "엑셀 일괄 등록" 모달 (양식 다운로드 + 업로드 트리거).
 *
 * admin/students/page.tsx의 (제어되지 않은) Dialog 블록을 그대로
 * 옮긴 것으로, 실제 파싱/미리보기 로직은 전부 부모(page.tsx)에 남아
 * 있고 이 컴포넌트는 순수하게 마크업만 담당한다 (동작 변경 없음).
 */
export interface ExcelBulkUploadDialogProps {
  isLoading: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onDownloadTemplate: () => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function ExcelBulkUploadDialog({
  isLoading,
  fileInputRef,
  onDownloadTemplate,
  onFileUpload,
}: ExcelBulkUploadDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={isLoading}
          className="h-8 text-xs px-2.5 font-bold whitespace-nowrap"
        >
          <Upload className="mr-1.5 h-3.5 w-3.5" />
          {isLoading ? t('p.admin.students.ExcelBulkUploadDialog.1') : t('afterschool.teacher.upload_excel')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <Upload className="h-4 w-4 text-indigo-600" /> {' '}{t('p.admin.students.ExcelBulkUploadDialog.2')}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {t('p.admin.students.ExcelBulkUploadDialog.3')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {/* Step 1: 양식 다운로드 */}
          <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-xl space-y-2">
            <p className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> {' '}{t('p.admin.students.ExcelBulkUploadDialog.4')}
            </p>
            <p className="text-[11px] text-indigo-700 leading-relaxed">
              <strong>{t('p.admin.students.ExcelBulkUploadDialog.7')}</strong> {' '}{t('p.admin.students.ExcelBulkUploadDialog.5')}{' '} <span className="font-mono bg-indigo-100 px-1 rounded">2023kangdongyun@kshcm.net</span> {' '}{t('p.admin.students.ExcelBulkUploadDialog.6')}
            </p>
            <Button
              type="button"
              size="sm"
              onClick={onDownloadTemplate}
              className="w-full h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" /> {' '}{t('p.admin.students.ExcelBulkUploadDialog.8')}
            </Button>
          </div>

          {/* Step 2: 파일 업로드 */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> {' '}{t('p.admin.students.ExcelBulkUploadDialog.9')}
            </p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {t('p.admin.students.ExcelBulkUploadDialog.10')}
            </p>
            <Input
              type="file"
              ref={fileInputRef}
              onChange={onFileUpload}
              accept=".xlsx, .xls"
              disabled={isLoading}
              className="text-xs h-9 cursor-pointer"
            />
            {isLoading && (
              <p className="text-xs text-indigo-600 font-medium animate-pulse">
                {t('p.admin.students.ExcelBulkUploadDialog.11')}
              </p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
