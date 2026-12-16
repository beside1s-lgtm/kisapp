'use client';

import { useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, ArrowRight, CheckCheck, Download, FileSpreadsheet, PencilLine, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/kisbus/utils';
import { bulkUpdateMasterStudentFields } from '@/lib/services/masterStudentService';
import type { MasterStudent } from '@/lib/types/masterStudent';
import {
  BULK_EDIT_FIELDS, CLEAR_TOKEN, buildBulkEditWorkbook, parseBulkEditWorkbook,
  type BulkEditField, type BulkEditPreview,
} from './bulkEditStudents';
import { useTranslation } from '@/hooks/use-translation';

export interface BulkEditStudentsDialogProps {
  /** 템플릿에 넣을 학생 (현재 필터 결과) */
  students: MasterStudent[];
  /** 업로드 행을 찾을 학생 (현재 불러온 학년 전체) */
  allStudents: MasterStudent[];
  destinationNames: string[];
  /** 예: "5학년 5반 · 전체 학생" */
  filterLabel: string;
  disabled?: boolean;
}

type Stage = 'setup' | 'preview' | 'applying' | 'done';

/**
 * "선택 항목 일괄 수정" 모달.
 * 1) 수정할 항목 선택 → 현재 필터 학생으로 엑셀 템플릿 다운로드
 * 2) 고친 파일 업로드 → 변경 미리보기(이전 값 → 새 값, 오류 목록)
 * 3) 확인 후 선택 항목만 저장
 */
export function BulkEditStudentsDialog({ students, allStudents, destinationNames, filterLabel, disabled }: BulkEditStudentsDialogProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>('setup');
  const [fields, setFields] = useState<BulkEditField[]>(['gender']);
  const [parsing, setParsing] = useState(false);
  const [preview, setPreview] = useState<BulkEditPreview | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<{ updated: number; failed: { studentEmail: string; name: string; error: string }[] } | null>(null);

  const reset = () => {
    setStage('setup');
    setPreview(null);
    setResult(null);
    setProgress({ done: 0, total: 0 });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && stage === 'applying') return; // 저장 중에는 닫지 않음
    setOpen(next);
    if (!next) reset();
  };

  const toggleField = (key: BulkEditField, checked: boolean) => {
    setFields(prev => {
      const set = new Set(prev);
      if (checked) set.add(key); else set.delete(key);
      return BULK_EDIT_FIELDS.map(f => f.key).filter(k => set.has(k));
    });
  };

  const handleDownloadTemplate = async () => {
    if (fields.length === 0) {
      toast({ title: t('p.teacher.duty.72'), description: t('p.admin.students.BulkEditStudentsDialog.1'), variant: 'destructive' });
      return;
    }
    if (students.length === 0) {
      toast({ title: t('p.admin.students.BulkEditStudentsDialog.2'), description: t('p.admin.students.BulkEditStudentsDialog.3'), variant: 'destructive' });
      return;
    }
    const XLSX = await import('xlsx');
    const wb = buildBulkEditWorkbook(XLSX, students, fields, destinationNames, filterLabel);
    const fieldStr = BULK_EDIT_FIELDS.filter(f => fields.includes(f.key)).map(f => f.label.replace(/\(.*?\)/g, '').replace(/\s+/g, '')).join('_');
    const safeLabel = filterLabel.replace(/[\\/:*?"<>|·\s]+/g, '_');
    XLSX.writeFile(wb, `학생정보_일괄수정_${safeLabel}_${fieldStr}_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast({ title: t('p.admin.students.BulkEditStudentsDialog.5'), description: t('p.admin.students.BulkEditStudentsDialog.6', { length: students.length }) });
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    try {
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const parsed = parseBulkEditWorkbook(XLSX, wb, allStudents, destinationNames, file.name);
      setPreview(parsed);
      setStage('preview');
    } catch (err) {
      console.error(err);
      toast({ title: t('p.admin.students.BulkEditStudentsDialog.7'), description: (err as Error)?.message || t('p.admin.students.BulkEditStudentsDialog.8'), variant: 'destructive' });
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApply = async () => {
    if (!preview || preview.changed.length === 0) return;
    setStage('applying');
    setProgress({ done: 0, total: preview.changed.length });
    try {
      const res = await bulkUpdateMasterStudentFields(
        preview.changed.map(c => ({ student: c.student, patch: c.patch })),
        { onProgress: (done, total) => setProgress({ done, total }) }
      );
      setResult(res);
      setStage('done');
      toast({
        title: res.failed.length ? t('p.admin.students.BulkEditStudentsDialog.9') : t('p.admin.students.BulkEditStudentsDialog.10'),
        description: `${res.updated}명 저장${res.failed.length ? t('p.admin.students.BulkEditStudentsDialog.11', { length: res.failed.length }) : ''}`,
        variant: res.failed.length ? 'destructive' : undefined,
      });
    } catch (err) {
      console.error(err);
      toast({ title: t('c.afterschool.teacher.SignatureRegisterModal.7'), description: (err as Error)?.message || t('p.admin.students.BulkEditStudentsDialog.12'), variant: 'destructive' });
      setStage('preview');
    }
  };

  const errors = preview?.issues.filter(i => i.level === 'error') ?? [];
  const warnings = preview?.issues.filter(i => i.level === 'warning') ?? [];
  const wide = stage !== 'setup';

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="h-8 text-xs px-2.5 font-bold whitespace-nowrap text-violet-700 border-violet-200 hover:bg-violet-50"
      >
        <PencilLine className="mr-1.5 h-3.5 w-3.5" /> {' '}{t('p.admin.students.BulkEditStudentsDialog.13')}
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className={cn('max-h-[90vh] flex flex-col p-0 gap-0 rounded-2xl overflow-hidden', wide ? 'max-w-[92vw] w-full lg:max-w-5xl' : 'max-w-lg')}>
          <DialogHeader className="px-6 pt-5 pb-3 border-b border-slate-100 shrink-0">
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <PencilLine className="h-4 w-4 text-violet-600" /> {' '}{t('p.admin.students.BulkEditStudentsDialog.13')}
              {stage !== 'setup' && preview && (
                <span className="text-xs font-normal text-slate-500 flex items-center gap-1">
                  <FileSpreadsheet className="w-3.5 h-3.5" /> {preview.fileName}
                </span>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {stage === 'setup' && <>{t('c.pe.team_balancer.TeamsTabContent.2')}{' '} <strong className="text-slate-700">{filterLabel}</strong> {' '}{t('p.admin.students.BulkEditStudentsDialog.14', { length: students.length })}</>}
              {stage === 'preview' && t('p.admin.students.BulkEditStudentsDialog.15')}
              {stage === 'applying' && t('p.admin.students.BulkEditStudentsDialog.16')}
              {stage === 'done' && t('p.admin.students.BulkEditStudentsDialog.17')}
            </DialogDescription>
          </DialogHeader>

          {stage === 'setup' && (
            <div className="space-y-4 px-6 py-4 overflow-auto">
              <div className="p-3.5 bg-violet-50 border border-violet-200 rounded-xl space-y-2.5">
                <p className="text-xs font-bold text-violet-900">{t('p.admin.students.BulkEditStudentsDialog.18')}</p>
                <div className="grid grid-cols-2 gap-2">
                  {BULK_EDIT_FIELDS.map(f => (
                    <label key={f.key} className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-white border border-violet-100 rounded-lg px-2.5 py-2 cursor-pointer hover:bg-violet-50/60">
                      <Checkbox checked={fields.includes(f.key)} onCheckedChange={v => toggleField(f.key, v === true)} />
                      {f.label}
                    </label>
                  ))}
                </div>
                <p className="text-[11px] text-violet-800 leading-relaxed">
                  {t('p.admin.students.BulkEditStudentsDialog.19')}
                </p>
                <Button type="button" size="sm" onClick={handleDownloadTemplate} disabled={fields.length === 0 || students.length === 0}
                  className="w-full h-8 text-xs font-bold bg-violet-600 hover:bg-violet-700 text-white">
                  <Download className="w-3.5 h-3.5 mr-1.5" /> {' '}{t('p.admin.students.BulkEditStudentsDialog.20', { length: students.length })}
                </Button>
              </div>

              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1 text-[11px] text-amber-900 leading-relaxed">
                <p className="font-bold text-xs">{t('p.admin.students.BulkEditStudentsDialog.21')}</p>
                <p>{t('p.admin.students.BulkEditStudentsDialog.22')}{' '} <strong>{t('p.admin.students.BulkEditStudentsDialog.24')}</strong>{t('p.admin.students.BulkEditStudentsDialog.23')}</p>
                <p>• <strong>{t('p.admin.students.BulkEditStudentsDialog.27')}</strong>{t('p.admin.students.BulkEditStudentsDialog.25')}<span className="font-mono bg-amber-100 px-1 rounded">{CLEAR_TOKEN}</span>{t('p.admin.students.BulkEditStudentsDialog.26')}</p>
                <p>{t('p.admin.students.BulkEditStudentsDialog.28')}{' '} <strong>남</strong> {' '}{t('p.admin.students.135')}{' '} <strong>여</strong>{t('p.admin.students.BulkEditStudentsDialog.29')}{' '} <strong>B</strong>{t('p.admin.students.BulkEditStudentsDialog.30')}<strong>G</strong>{t('p.admin.students.BulkEditStudentsDialog.31')}</p>
                <p>{t('p.admin.students.BulkEditStudentsDialog.32')}</p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" /> {' '}{t('p.admin.students.BulkEditStudentsDialog.33')}
                </p>
                <Input type="file" ref={fileInputRef} onChange={handleFile} accept=".xlsx, .xls" disabled={parsing}
                  className="text-xs h-9 cursor-pointer" />
                {parsing && <p className="text-xs text-violet-600 font-medium animate-pulse">{t('p.admin.students.BulkEditStudentsDialog.34')}</p>}
              </div>
            </div>
          )}

          {(stage === 'preview' || stage === 'applying') && preview && (
            <div className="flex-1 min-h-0 overflow-auto px-6 py-4 space-y-4">
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="outline" className="bg-slate-50">{t('p.admin.students.BulkEditStudentsDialog.35', { totalRows: preview.totalRows })}</Badge>
                <Badge variant="outline" className="bg-slate-50">{t('p.admin.students.BulkEditStudentsDialog.36', { matchedRows: preview.matchedRows })}</Badge>
                <Badge className="bg-violet-600 text-white">{t('p.admin.students.BulkEditStudentsDialog.37', { length: preview.changed.length, changeCount: preview.changeCount })}</Badge>
                <Badge variant="outline" className="bg-slate-50 text-slate-600">{t('p.admin.students.BulkEditStudentsDialog.38', { unchangedRows: preview.unchangedRows })}</Badge>
                <Badge variant="outline" className={cn(errors.length ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-50 text-slate-500')}>{t('p.admin.students.BulkEditStudentsDialog.39', { length: errors.length })}</Badge>
                {warnings.length > 0 && <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">{t('p.admin.students.BulkEditStudentsDialog.40', { length: warnings.length })}</Badge>}
                <span className="text-slate-500 self-center">{t('p.admin.students.BulkEditStudentsDialog.41')}{' '} {BULK_EDIT_FIELDS.filter(f => preview.fields.includes(f.key)).map(f => f.label).join(', ')}</span>
              </div>

              {errors.length > 0 && (
                <div className="border border-rose-200 rounded-xl overflow-hidden">
                  <p className="text-xs font-bold text-rose-800 bg-rose-50 px-3 py-2 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" /> {' '}{t('p.admin.students.BulkEditStudentsDialog.42')}
                  </p>
                  <Table>
                    <TableHeader>
                      <TableRow className="text-xs">
                        <TableHead className="w-14 whitespace-nowrap">{t('p.admin.students.BulkEditStudentsDialog.43')}</TableHead>
                        <TableHead className="whitespace-nowrap">{t('p.admin.students.BulkEditStudentsDialog.24')}</TableHead>
                        <TableHead className="whitespace-nowrap">{t('student.name')}</TableHead>
                        <TableHead>{t('p.teacher.duty.92')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {errors.map((i, idx) => (
                        <TableRow key={idx} className="text-xs">
                          <TableCell>{i.rowNumber}</TableCell>
                          <TableCell className="font-mono">{i.studentEmail || '-'}</TableCell>
                          <TableCell className="whitespace-nowrap">{i.name || '-'}</TableCell>
                          <TableCell className="text-rose-700">{i.message}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {warnings.length > 0 && (
                <div className="border border-amber-200 rounded-xl px-3 py-2 bg-amber-50/60 space-y-1">
                  <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> {' '}{t('p.admin.students.BulkEditStudentsDialog.44')}</p>
                  {warnings.map((w, idx) => (
                    <p key={idx} className="text-[11px] text-amber-900">{t('p.admin.students.BulkEditStudentsDialog.45', { rowNumber: w.rowNumber, message: w.message })}</p>
                  ))}
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <p className="text-xs font-bold text-slate-800 bg-slate-50 px-3 py-2">{t('p.admin.students.BulkEditStudentsDialog.46')}</p>
                {preview.changed.length === 0 ? (
                  <p className="text-xs text-slate-500 px-3 py-6 text-center">{t('p.admin.students.BulkEditStudentsDialog.47')}</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="text-xs">
                        <TableHead className="w-14 whitespace-nowrap">{t('p.admin.students.BulkEditStudentsDialog.43')}</TableHead>
                        <TableHead className="whitespace-nowrap">{t('c.afterschool.teacher.WaitingManagement.18')}</TableHead>
                        <TableHead className="whitespace-nowrap">{t('student.name')}</TableHead>
                        <TableHead className="whitespace-nowrap">{t('p.admin.students.BulkEditStudentsDialog.24')}</TableHead>
                        <TableHead>{t('p.admin.students.BulkEditStudentsDialog.48')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.changed.map(c => (
                        <TableRow key={c.student.studentEmail} className="text-xs align-top">
                          <TableCell>{c.rowNumber}</TableCell>
                          <TableCell className="whitespace-nowrap">{c.student.grade}-{c.student.classNum}-{c.student.studentNum || '?'}</TableCell>
                          <TableCell className="whitespace-nowrap font-bold">{c.student.name}</TableCell>
                          <TableCell className="font-mono text-slate-600">{c.student.studentEmail}</TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              {c.changes.map(ch => (
                                <div key={ch.field} className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-slate-700 min-w-[80px]">{ch.label}</span>
                                  <span className="text-slate-500 line-through">{ch.before || t('p.admin.students.BulkEditStudentsDialog.49')}</span>
                                  <ArrowRight className="w-3 h-3 text-slate-400" />
                                  <span className={cn('font-bold', ch.clear ? 'text-rose-600' : 'text-violet-700')}>{ch.clear ? t('p.admin.students.BulkEditStudentsDialog.50') : ch.after}</span>
                                </div>
                              ))}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            </div>
          )}

          {stage === 'done' && result && (
            <div className="px-6 py-5 space-y-3 overflow-auto">
              <p className="text-sm font-bold text-emerald-700 flex items-center gap-1.5">
                <CheckCheck className="w-4 h-4" /> {t('p.admin.students.BulkEditStudentsDialog.51', { updated: result.updated })}
              </p>
              {result.failed.length > 0 && (
                <div className="border border-rose-200 rounded-xl p-3 bg-rose-50 space-y-1">
                  <p className="text-xs font-bold text-rose-800">{t('p.admin.students.BulkEditStudentsDialog.52', { length: result.failed.length })}</p>
                  {result.failed.map(f => (
                    <p key={f.studentEmail} className="text-[11px] text-rose-700">{f.name} ({f.studentEmail}): {f.error}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          <DialogFooter className="px-6 py-3 border-t border-slate-100 shrink-0 gap-2 sm:items-center">
            {stage === 'applying' && (
              <div className="flex-1 flex items-center gap-3">
                <Progress value={progress.total ? (progress.done / progress.total) * 100 : 0} className="h-2" />
                <span className="text-xs text-slate-600 whitespace-nowrap">{t('p.admin.students.BulkEditStudentsDialog.53', { done: progress.done, total: progress.total })}</span>
              </div>
            )}
            {stage === 'preview' && (
              <>
                <Button variant="outline" size="sm" onClick={reset}>{t('p.admin.students.BulkEditStudentsDialog.54')}</Button>
                <Button size="sm" onClick={handleApply} disabled={!preview || preview.changed.length === 0}
                  className="bg-violet-600 hover:bg-violet-700 text-white font-bold">
                  {preview && preview.changed.length > 0 ? t('p.admin.students.BulkEditStudentsDialog.55', { length: preview.changed.length, changeCount: preview.changeCount }) : t('p.admin.students.BulkEditStudentsDialog.56')}
                </Button>
              </>
            )}
            {stage === 'done' && <Button size="sm" onClick={() => handleOpenChange(false)}>{t('close')}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
