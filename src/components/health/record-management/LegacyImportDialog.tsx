'use client';

import { useState, useRef, useMemo } from 'react';
import type { Student } from '@/lib/pe/types';
import { bulkSaveHealthStudentRecords } from '@/lib/services/healthService';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { UploadCloud, FileSpreadsheet, CheckCircle2, AlertTriangle, XCircle, MinusCircle, Loader2, Trash2 } from 'lucide-react';
import {
  parseLegacyHealthExcelFile,
  matchLegacyStudent,
  buildMergedHealthRecord,
  diffHealthRecord,
  type LegacyImportItem,
} from './parseLegacyHealthExcel';
import { useTranslation } from '@/hooks/use-translation';

interface LegacyImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  students: Student[];
  onImported: () => void;
}

export function LegacyImportDialog({
  open,
  onOpenChange,
  students,
  onImported,
}: LegacyImportDialogProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<LegacyImportItem[]>([]);
  const [mergeMode, setMergeMode] = useState<'fill_empty' | 'overwrite'>('fill_empty');
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const studentById = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const sortedStudents = useMemo(() => {
    return [...students].sort((a, b) => {
      const gDiff = parseInt(a.grade || '0') - parseInt(b.grade || '0');
      if (gDiff !== 0) return gDiff;
      const cDiff = parseInt(a.classNum || '0') - parseInt(b.classNum || '0');
      if (cDiff !== 0) return cDiff;
      return a.name.localeCompare(b.name, 'ko');
    });
  }, [students]);

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) =>
      /\.(xlsx|xls)$/i.test(f.name)
    );
    if (files.length === 0) {
      toast({
        variant: 'destructive',
        title: t('c.health.record_management.LegacyImportDialog.1'),
        description: t('c.health.record_management.LegacyImportDialog.2'),
      });
      return;
    }

    setIsParsing(true);
    try {
      const parsedList = await Promise.all(files.map((f) => parseLegacyHealthExcelFile(f)));
      const newItems: LegacyImportItem[] = parsedList.map((parsed, idx) => {
        const match = matchLegacyStudent(parsed, students);
        let shouldSelect = match.status === 'matched';
        if (shouldSelect && match.matchedStudentId) {
          const existing = studentById.get(match.matchedStudentId);
          if (existing) {
            const merged = buildMergedHealthRecord(existing, parsed, mergeMode);
            shouldSelect = diffHealthRecord(existing, merged).hasChanges;
          }
        }
        return {
          id: `${Date.now()}-${idx}-${parsed.fileName}`,
          parsed,
          matchStatus: match.status,
          matchedStudentId: match.matchedStudentId,
          candidateStudentIds: match.candidateStudentIds,
          selected: shouldSelect,
        };
      });

      setItems((prev) => [...prev, ...newItems]);
      toast({
        title: t('c.health.record_management.LegacyImportDialog.3', { length: newItems.length }),
        description: t('c.health.record_management.LegacyImportDialog.4'),
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: t('admin.file_parse_error'),
        description: e?.message || t('c.health.record_management.LegacyImportDialog.5'),
      });
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleStudentChange = (itemId: string, newStudentId: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        return {
          ...it,
          matchedStudentId: newStudentId,
          matchStatus: newStudentId ? 'matched' : 'unmatched',
          selected: Boolean(newStudentId),
        };
      })
    );
  };

  const handleToggleSelect = (itemId: string, checked: boolean) => {
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, selected: checked } : it))
    );
  };

  // 각 항목별 병합 결과 및 실제 변경 여부(Diff) 실시간 계산
  const evaluationsById = useMemo(() => {
    const map = new Map<
      string,
      { merged: Partial<Student>; hasChanges: boolean; changedLabels: string[] }
    >();
    items.forEach((it) => {
      if (!it.matchedStudentId) return;
      const existing = studentById.get(it.matchedStudentId);
      if (!existing) return;
      const merged = buildMergedHealthRecord(existing, it.parsed, mergeMode);
      const diff = diffHealthRecord(existing, merged);
      map.set(it.id, {
        merged,
        hasChanges: diff.hasChanges,
        changedLabels: diff.changedLabels,
      });
    });
    return map;
  }, [items, studentById, mergeMode]);

  const stats = useMemo(() => {
    const total = items.length;
    let changedMatched = 0;
    let unchangedSkipped = 0;
    let readyToImport = 0;

    items.forEach((i) => {
      if (i.matchStatus === 'matched' && i.matchedStudentId) {
        const ev = evaluationsById.get(i.id);
        if (ev?.hasChanges) {
          changedMatched++;
          if (i.selected) readyToImport++;
        } else {
          unchangedSkipped++;
        }
      }
    });

    const ambiguous = items.filter((i) => i.matchStatus === 'ambiguous').length;
    const failed = items.filter(
      (i) => i.matchStatus === 'unmatched' || i.matchStatus === 'error'
    ).length;
    return { total, changedMatched, unchangedSkipped, ambiguous, failed, readyToImport };
  }, [items, evaluationsById]);

  const handleExecuteImport = async () => {
    const matchedItems = items.filter((i) => i.matchedStudentId);
    let skippedUnchangedCount = 0;

    const payload: { studentId: string; data: Partial<Student> }[] = [];
    matchedItems.forEach((item) => {
      const ev = evaluationsById.get(item.id);
      if (!ev) return;
      if (!ev.hasChanges) {
        skippedUnchangedCount++;
        return;
      }
      if (item.selected) {
        payload.push({
          studentId: item.matchedStudentId,
          data: ev.merged,
        });
      }
    });

    if (payload.length === 0) {
      if (skippedUnchangedCount > 0) {
        toast({
          title: t('c.health.record_management.LegacyImportDialog.6'),
          description: t('c.health.record_management.LegacyImportDialog.7', { skippedUnchangedCount }),
        });
      }
      return;
    }

    setIsSaving(true);
    try {
      const savedCount = await bulkSaveHealthStudentRecords(payload);
      const skipMsg =
        skippedUnchangedCount > 0
          ? t('c.health.record_management.LegacyImportDialog.8', { skippedUnchangedCount })
          : '';
      toast({
        title: t('c.health.record_management.LegacyImportDialog.9'),
        description: t('c.health.record_management.LegacyImportDialog.10', { savedCount, skipMsg }),
      });
      setItems([]);
      onImported();
      onOpenChange(false);
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: t('c.pe.RecordInput.6'),
        description: e?.message || t('c.health.record_management.LegacyImportDialog.11'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !isSaving && onOpenChange(v)}>
      <DialogContent className="max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileSpreadsheet className="w-5 h-5 text-primary" />
            {t('c.health.record_management.LegacyImportDialog.12')}
          </DialogTitle>
          <DialogDescription>
            {t('c.health.record_management.LegacyImportDialog.13')}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-hidden">
          {/* 드래그 앤 드롭 업로드 존 */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-primary bg-primary/5'
                : 'border-muted-foreground/25 hover:border-primary/60 hover:bg-muted/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              multiple
              className="hidden"
              onChange={(e) => e.target.files && processFiles(e.target.files)}
            />
            <div className="flex flex-col items-center gap-1.5">
              {isParsing ? (
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
              ) : (
                <UploadCloud className="w-8 h-8 text-primary/80" />
              )}
              <p className="text-sm font-semibold">
                {isParsing
                  ? t('c.health.record_management.LegacyImportDialog.14')
                  : t('c.health.record_management.LegacyImportDialog.15')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('c.health.record_management.LegacyImportDialog.16')}
              </p>
            </div>
          </div>

          {/* 옵션 및 요약 바 */}
          {items.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/30 px-3 py-2.5 rounded-lg border">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="outline">{t('c.health.record_management.LegacyImportDialog.17', { total: stats.total })}</Badge>
                <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                  {t('c.health.record_management.LegacyImportDialog.18', { changedMatched: stats.changedMatched })}
                </Badge>
                {stats.unchangedSkipped > 0 && (
                  <Badge variant="secondary" className="text-slate-600">
                    {t('c.health.record_management.LegacyImportDialog.19', { unchangedSkipped: stats.unchangedSkipped })}
                  </Badge>
                )}
                {stats.ambiguous > 0 && (
                  <Badge className="bg-amber-500 text-white hover:bg-amber-500">
                    {t('c.health.record_management.LegacyImportDialog.20', { ambiguous: stats.ambiguous })}
                  </Badge>
                )}
                {stats.failed > 0 && (
                  <Badge variant="destructive">{t('c.health.record_management.LegacyImportDialog.21', { failed: stats.failed })}</Badge>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Label className="text-xs font-semibold whitespace-nowrap">{t('c.health.record_management.LegacyImportDialog.22')}</Label>
                <Select
                  value={mergeMode}
                  onValueChange={(v) => setMergeMode(v as 'fill_empty' | 'overwrite')}
                >
                  <SelectTrigger className="h-8 text-xs w-[210px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fill_empty">{t('c.health.record_management.LegacyImportDialog.23')}</SelectItem>
                    <SelectItem value="overwrite">{t('c.health.record_management.LegacyImportDialog.24')}</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs text-muted-foreground"
                  onClick={() => setItems([])}
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" /> {' '}{t('c.health.record_management.LegacyImportDialog.25')}
                </Button>
              </div>
            </div>
          )}

          {/* 검수 테이블 */}
          {items.length > 0 && (
            <div className="flex-1 min-h-0 overflow-y-auto border rounded-lg">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead className="w-10 text-center">{t('c.document_form.159')}</TableHead>
                    <TableHead className="w-24 text-center">{t('teacher_page.status')}</TableHead>
                    <TableHead>{t('c.health.record_management.LegacyImportDialog.26')}</TableHead>
                    <TableHead>{t('c.health.record_management.LegacyImportDialog.27')}</TableHead>
                    <TableHead className="w-[240px]">{t('c.health.record_management.LegacyImportDialog.28')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const { parsed } = item;
                    const ev = evaluationsById.get(item.id);
                    const isUnchanged =
                      item.matchStatus === 'matched' &&
                      Boolean(item.matchedStudentId) &&
                      ev !== undefined &&
                      !ev.hasChanges;

                    const candidateList =
                      item.candidateStudentIds.length > 0
                        ? sortedStudents.filter((s) =>
                            item.candidateStudentIds.includes(s.id)
                          )
                        : sortedStudents;

                    return (
                      <TableRow
                        key={item.id}
                        className={isUnchanged ? 'bg-muted/20 opacity-70' : undefined}
                      >
                        <TableCell className="text-center">
                          <Checkbox
                            checked={!isUnchanged && item.selected}
                            disabled={!item.matchedStudentId || isUnchanged}
                            onCheckedChange={(c) =>
                              handleToggleSelect(item.id, Boolean(c))
                            }
                          />
                        </TableCell>
                        <TableCell className="text-center">
                          {item.matchStatus === 'matched' && !isUnchanged && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" /> {' '}{t('c.health.record_management.LegacyImportDialog.29')}
                            </span>
                          )}
                          {isUnchanged && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 whitespace-nowrap">
                              <MinusCircle className="w-3.5 h-3.5" /> {' '}{t('c.health.record_management.LegacyImportDialog.30')}
                            </span>
                          )}
                          {item.matchStatus === 'ambiguous' && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 whitespace-nowrap">
                              <AlertTriangle className="w-3.5 h-3.5" /> {' '}{t('c.health.record_management.LegacyImportDialog.31')}
                            </span>
                          )}
                          {(item.matchStatus === 'unmatched' ||
                            item.matchStatus === 'error') && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive whitespace-nowrap">
                              <XCircle className="w-3.5 h-3.5" />
                              {item.matchStatus === 'error' ? t('error') : t('c.health.record_management.LegacyImportDialog.32')}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-semibold">
                            {parsed.name || t('c.health.record_management.LegacyImportDialog.33')}{' '}
                            {parsed.gender && `(${parsed.gender})`}
                            {parsed.grade &&
                              t('c.health.record_management.LegacyImportDialog.34', { grade: parsed.grade, classNum: parsed.classNum, studentNum: parsed.studentNum })}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[240px]">
                            {parsed.fileName}
                          </div>
                          {parsed.parseError && (
                            <div className="text-[11px] text-destructive">
                              {parsed.parseError}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {isUnchanged ? (
                              <span className="text-[11px] text-muted-foreground">
                                {t('c.health.record_management.LegacyImportDialog.35')}
                              </span>
                            ) : ev?.changedLabels && ev.changedLabels.length > 0 ? (
                              ev.changedLabels.map((lbl) => (
                                <Badge
                                  key={lbl}
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 border-emerald-300 bg-emerald-50 text-emerald-800"
                                >
                                  {t('c.health.record_management.LegacyImportDialog.36', { lbl })}
                                </Badge>
                              ))
                            ) : (
                              parsed.summaryTags.map((tag) => (
                                <Badge
                                  key={tag}
                                  variant="secondary"
                                  className="text-[10px] px-1.5 py-0"
                                >
                                  {tag}
                                </Badge>
                              ))
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={item.matchedStudentId}
                            onValueChange={(v) => handleStudentChange(item.id, v)}
                            disabled={item.matchStatus === 'error'}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue placeholder={t('c.health.record_management.LegacyImportDialog.37')} />
                            </SelectTrigger>
                            <SelectContent className="max-h-60">
                              {candidateList.map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                  {t('c.health.HealthRecordManagement.95', { grade: s.grade, classNum: s.classNum, studentNum: s.studentNum, name: s.name, gender: s.gender })}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t">
          <div className="text-xs text-muted-foreground">
            {items.length > 0 && stats.readyToImport === 0 && stats.unchangedSkipped > 0
              ? t('c.health.record_management.LegacyImportDialog.38', { unchangedSkipped: stats.unchangedSkipped })
              : stats.unchangedSkipped > 0
              ? t('c.health.record_management.LegacyImportDialog.39', { unchangedSkipped: stats.unchangedSkipped })
              : ''}
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              {t('close')}
            </Button>
            <Button
              onClick={handleExecuteImport}
              disabled={isSaving || stats.readyToImport === 0}
            >
              {isSaving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              {t('c.health.record_management.LegacyImportDialog.40', { readyToImport: stats.readyToImport })}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
