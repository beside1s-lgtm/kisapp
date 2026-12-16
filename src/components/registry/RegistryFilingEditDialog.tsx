'use client';

import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { FolderOpen, Loader2 } from 'lucide-react';
import type { ApprovalDoc } from '@/lib/types';
import type { DriveFilingFolderOption } from '@/lib/drive/deptFolderMapping';
import { updateApprovedDocFilingFolder } from '@/lib/services/documentService';
import { useTranslation } from '@/hooks/use-translation';

interface RegistryFilingEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  docItem: ApprovalDoc | null;
  filingOptions: DriveFilingFolderOption[];
  driveEnabled: boolean;
  onSaved: (docId: string, updatedFields: Partial<ApprovalDoc>) => void;
}

/**
 * 이미 결재 완료된 문서의 편철(저장) 폴더를 지정하거나 수정하는 다이얼로그.
 */
export function RegistryFilingEditDialog({
  open,
  onOpenChange,
  docItem,
  filingOptions,
  driveEnabled,
  onSaved,
}: RegistryFilingEditDialogProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [selectedValue, setSelectedValue] = useState<string>('');
  const [alsoArchiveToDrive, setAlsoArchiveToDrive] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !docItem) return;
    const matched = filingOptions.find(
      (opt) =>
        (docItem.driveTargetFolderId && opt.folderId === docItem.driveTargetFolderId) ||
        (docItem.driveTargetFolderLabel && opt.label === docItem.driveTargetFolderLabel) ||
        (docItem.driveTargetDeptName &&
          docItem.driveTargetTaskName &&
          opt.deptName === docItem.driveTargetDeptName &&
          opt.folderName === docItem.driveTargetTaskName)
    );
    setSelectedValue(matched?.value || filingOptions[0]?.value || '');
    setAlsoArchiveToDrive(Boolean(driveEnabled && !docItem.driveFileId));
  }, [open, docItem, filingOptions, driveEnabled]);

  const handleSave = async () => {
    if (!docItem) return;
    const chosen = filingOptions.find((o) => o.value === selectedValue);
    if (!chosen) {
      toast({ variant: 'destructive', description: t('c.registry.RegistryFilingEditDialog.1') });
      return;
    }

    setSaving(true);
    try {
      const res = await updateApprovedDocFilingFolder({
        docData: docItem,
        folderId: chosen.folderId,
        folderUrl: chosen.folderUrl,
        folderLabel: chosen.label,
        deptName: chosen.deptName,
        folderName: chosen.folderName,
        alsoArchiveToDrive: driveEnabled && alsoArchiveToDrive,
      });

      onSaved(docItem.id, res.updatedFields);
      if (res.archiveError) {
        toast({
          variant: 'destructive',
          title: t('c.registry.RegistryFilingEditDialog.2'),
          description: t('c.registry.RegistryFilingEditDialog.3', { label: chosen.label, archiveError: res.archiveError }),
        });
      } else if (res.driveArchived) {
        toast({
          title: t('c.registry.RegistryFilingEditDialog.4'),
          description: t('c.registry.RegistryFilingEditDialog.5', { label: chosen.label }),
        });
      } else {
        toast({
          title: t('c.registry.RegistryFilingEditDialog.6'),
          description: t('c.registry.RegistryFilingEditDialog.7', { label: chosen.label }),
        });
      }
      onOpenChange(false);
    } catch (err: any) {
      console.error('[RegistryFilingEditDialog] save error:', err);
      toast({
        variant: 'destructive',
        title: t('c.registry.RegistryFilingEditDialog.8'),
        description:
          err?.message || t('c.registry.RegistryFilingEditDialog.9'),
      });
    } finally {
      setSaving(false);
    }
  };

  if (!docItem) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
            <FolderOpen className="w-4 h-4 text-indigo-600" />
            <span>{t('c.registry.RegistryFilingEditDialog.10')}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {t('c.registry.RegistryFilingEditDialog.11')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant="outline" className="text-[10.5px] font-mono bg-white">
                {docItem.docNo || t('c.document_list.8')}
              </Badge>
              {docItem.isFaceToFace && (
                <Badge variant="outline" className="text-[10.5px] bg-amber-50 text-amber-800 border-amber-300">
                  {t('p.registry.1')}
                </Badge>
              )}
              <span className="text-[11px] text-slate-500">{t('c.registry.RegistryFilingEditDialog.12', { requesterName: docItem.requesterName })}</span>
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-900 break-words">
              {docItem.title}
            </p>
            <p className="text-[11px] text-slate-500">
              {t('c.registry.RegistryFilingEditDialog.13', { v: ' ' })}
              <span className="font-semibold text-slate-700">
                {docItem.driveTargetFolderLabel ||
                  (docItem.driveTargetDeptName && docItem.driveTargetTaskName
                    ? `${docItem.driveTargetDeptName} > ${docItem.driveTargetTaskName}`
                    : t('c.registry.RegistryFilingEditDialog.14'))}
              </span>
            </p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-slate-800">
              {t('c.registry.RegistryFilingEditDialog.15')}{' '} <span className="text-destructive">*</span>
            </Label>
            {filingOptions.length === 0 ? (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-2.5">
                {t('c.registry.RegistryFilingEditDialog.16')}
              </p>
            ) : (
              <Select value={selectedValue} onValueChange={setSelectedValue}>
                <SelectTrigger className="h-9 text-xs sm:text-sm bg-white">
                  <SelectValue placeholder={t('c.registry.RegistryFilingEditDialog.17')} />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {filingOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs sm:text-sm">
                      {opt.label}
                      {opt.isVirtual ? t('c.registry.RegistryFilingEditDialog.18') : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {driveEnabled && (
            <label className="flex items-start gap-2 text-xs text-slate-700 bg-indigo-50/50 border border-indigo-200/80 rounded-lg p-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alsoArchiveToDrive}
                onChange={(e) => setAlsoArchiveToDrive(e.target.checked)}
                className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                {t('c.registry.RegistryFilingEditDialog.19')}
              </span>
            </label>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="h-8 text-xs"
          >
            {t('cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={saving || filingOptions.length === 0 || !selectedValue}
            className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{t('c.registry.RegistryFilingEditDialog.20')}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
