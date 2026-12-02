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
      toast({ title: '항목 선택', description: '수정할 항목을 하나 이상 선택해 주세요.', variant: 'destructive' });
      return;
    }
    if (students.length === 0) {
      toast({ title: '대상 없음', description: '현재 필터에 해당하는 학생이 없습니다.', variant: 'destructive' });
      return;
    }
    const XLSX = await import('xlsx');
    const wb = buildBulkEditWorkbook(XLSX, students, fields, destinationNames, filterLabel);
    const fieldStr = BULK_EDIT_FIELDS.filter(f => fields.includes(f.key)).map(f => f.label.replace(/\(.*?\)/g, '').replace(/\s+/g, '')).join('_');
    const safeLabel = filterLabel.replace(/[\\/:*?"<>|·\s]+/g, '_');
    XLSX.writeFile(wb, `학생정보_일괄수정_${safeLabel}_${fieldStr}_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast({ title: '템플릿 다운로드', description: `${students.length}명의 현재 값이 담긴 수정 템플릿을 내려받았습니다.` });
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
      toast({ title: '파일 해석 오류', description: (err as Error)?.message || '엑셀 파일을 읽지 못했습니다.', variant: 'destructive' });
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
        title: res.failed.length ? '일부 저장 실패' : '일괄 수정 완료',
        description: `${res.updated}명 저장${res.failed.length ? `, ${res.failed.length}명 실패` : ''}`,
        variant: res.failed.length ? 'destructive' : undefined,
      });
    } catch (err) {
      console.error(err);
      toast({ title: '저장 오류', description: (err as Error)?.message || '일괄 수정 중 오류가 발생했습니다.', variant: 'destructive' });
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
        <PencilLine className="mr-1.5 h-3.5 w-3.5" /> 선택 항목 일괄 수정
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className={cn('max-h-[90vh] flex flex-col p-0 gap-0 rounded-2xl overflow-hidden', wide ? 'max-w-[92vw] w-full lg:max-w-5xl' : 'max-w-lg')}>
          <DialogHeader className="px-6 pt-5 pb-3 border-b border-slate-100 shrink-0">
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <PencilLine className="h-4 w-4 text-violet-600" /> 선택 항목 일괄 수정
              {stage !== 'setup' && preview && (
                <span className="text-xs font-normal text-slate-500 flex items-center gap-1">
                  <FileSpreadsheet className="w-3.5 h-3.5" /> {preview.fileName}
                </span>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {stage === 'setup' && <>대상: <strong className="text-slate-700">{filterLabel}</strong> ({students.length}명). 고를 항목만 엑셀로 고쳐 올리면 그 항목만 저장하고 다른 정보는 건드리지 않습니다.</>}
              {stage === 'preview' && '아직 저장되지 않았습니다. 변경 내용을 확인한 뒤 [적용]을 눌러야 저장됩니다.'}
              {stage === 'applying' && '저장 중입니다. 창을 닫지 마세요.'}
              {stage === 'done' && '저장이 끝났습니다.'}
            </DialogDescription>
          </DialogHeader>

          {stage === 'setup' && (
            <div className="space-y-4 px-6 py-4 overflow-auto">
              <div className="p-3.5 bg-violet-50 border border-violet-200 rounded-xl space-y-2.5">
                <p className="text-xs font-bold text-violet-900">1단계: 수정할 항목 선택 후 템플릿 다운로드</p>
                <div className="grid grid-cols-2 gap-2">
                  {BULK_EDIT_FIELDS.map(f => (
                    <label key={f.key} className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-white border border-violet-100 rounded-lg px-2.5 py-2 cursor-pointer hover:bg-violet-50/60">
                      <Checkbox checked={fields.includes(f.key)} onCheckedChange={v => toggleField(f.key, v === true)} />
                      {f.label}
                    </label>
                  ))}
                </div>
                <p className="text-[11px] text-violet-800 leading-relaxed">
                  템플릿에는 학생 확인용 열(계정 이메일·학년·반·번호·이름, 수정 불가)과 고른 항목 열이 현재 값으로 채워져 있습니다.
                </p>
                <Button type="button" size="sm" onClick={handleDownloadTemplate} disabled={fields.length === 0 || students.length === 0}
                  className="w-full h-8 text-xs font-bold bg-violet-600 hover:bg-violet-700 text-white">
                  <Download className="w-3.5 h-3.5 mr-1.5" /> 수정 템플릿 (.xlsx) 다운로드 — {students.length}명
                </Button>
              </div>

              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1 text-[11px] text-amber-900 leading-relaxed">
                <p className="font-bold text-xs">작성 규칙</p>
                <p>• 학생은 <strong>계정 이메일</strong>로만 찾습니다. 학년·반·번호·이름 열은 고쳐도 반영되지 않습니다.</p>
                <p>• <strong>빈 칸 = 변경 없음</strong>입니다. 값을 지우려면 하이픈 한 개(<span className="font-mono bg-amber-100 px-1 rounded">{CLEAR_TOKEN}</span>)를 입력하세요. (성별은 지울 수 없음)</p>
                <p>• 성별은 <strong>남</strong> 또는 <strong>여</strong>로 입력합니다. <strong>B</strong>(남)·<strong>G</strong>(여)도 인식합니다. 목적지는 등록된 스쿨버스 목적지 이름이어야 합니다.</p>
                <p>• 잘못된 값이 있는 학생은 그 학생 전체가 적용에서 빠집니다.</p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" /> 2단계: 고친 파일 업로드 → 미리보기
                </p>
                <Input type="file" ref={fileInputRef} onChange={handleFile} accept=".xlsx, .xls" disabled={parsing}
                  className="text-xs h-9 cursor-pointer" />
                {parsing && <p className="text-xs text-violet-600 font-medium animate-pulse">파일을 확인하는 중...</p>}
              </div>
            </div>
          )}

          {(stage === 'preview' || stage === 'applying') && preview && (
            <div className="flex-1 min-h-0 overflow-auto px-6 py-4 space-y-4">
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="outline" className="bg-slate-50">엑셀 {preview.totalRows}행</Badge>
                <Badge variant="outline" className="bg-slate-50">학생 확인 {preview.matchedRows}명</Badge>
                <Badge className="bg-violet-600 text-white">변경 {preview.changed.length}명 · {preview.changeCount}건</Badge>
                <Badge variant="outline" className="bg-slate-50 text-slate-600">변경 없음 {preview.unchangedRows}명</Badge>
                <Badge variant="outline" className={cn(errors.length ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-50 text-slate-500')}>오류(제외) {errors.length}건</Badge>
                {warnings.length > 0 && <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">확인 필요 {warnings.length}건</Badge>}
                <span className="text-slate-500 self-center">수정 항목: {BULK_EDIT_FIELDS.filter(f => preview.fields.includes(f.key)).map(f => f.label).join(', ')}</span>
              </div>

              {errors.length > 0 && (
                <div className="border border-rose-200 rounded-xl overflow-hidden">
                  <p className="text-xs font-bold text-rose-800 bg-rose-50 px-3 py-2 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" /> 오류 목록 — 아래 학생은 저장하지 않습니다
                  </p>
                  <Table>
                    <TableHeader>
                      <TableRow className="text-xs">
                        <TableHead className="w-14 whitespace-nowrap">엑셀 행</TableHead>
                        <TableHead className="whitespace-nowrap">계정 이메일</TableHead>
                        <TableHead className="whitespace-nowrap">이름</TableHead>
                        <TableHead>사유</TableHead>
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
                  <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> 확인 필요 (적용에는 포함)</p>
                  {warnings.map((w, idx) => (
                    <p key={idx} className="text-[11px] text-amber-900">{w.rowNumber}행: {w.message}</p>
                  ))}
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <p className="text-xs font-bold text-slate-800 bg-slate-50 px-3 py-2">변경 미리보기 (학생별 이전 값 → 새 값)</p>
                {preview.changed.length === 0 ? (
                  <p className="text-xs text-slate-500 px-3 py-6 text-center">바뀌는 값이 없습니다.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="text-xs">
                        <TableHead className="w-14 whitespace-nowrap">엑셀 행</TableHead>
                        <TableHead className="whitespace-nowrap">학년/반/번호</TableHead>
                        <TableHead className="whitespace-nowrap">이름</TableHead>
                        <TableHead className="whitespace-nowrap">계정 이메일</TableHead>
                        <TableHead>변경 내용</TableHead>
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
                                  <span className="text-slate-500 line-through">{ch.before || '(없음)'}</span>
                                  <ArrowRight className="w-3 h-3 text-slate-400" />
                                  <span className={cn('font-bold', ch.clear ? 'text-rose-600' : 'text-violet-700')}>{ch.clear ? '(지움)' : ch.after}</span>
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
                <CheckCheck className="w-4 h-4" /> {result.updated}명의 선택 항목을 저장했습니다.
              </p>
              {result.failed.length > 0 && (
                <div className="border border-rose-200 rounded-xl p-3 bg-rose-50 space-y-1">
                  <p className="text-xs font-bold text-rose-800">저장 실패 {result.failed.length}명 (다시 업로드해 재시도할 수 있습니다)</p>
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
                <span className="text-xs text-slate-600 whitespace-nowrap">{progress.done} / {progress.total}명</span>
              </div>
            )}
            {stage === 'preview' && (
              <>
                <Button variant="outline" size="sm" onClick={reset}>다른 파일 올리기</Button>
                <Button size="sm" onClick={handleApply} disabled={!preview || preview.changed.length === 0}
                  className="bg-violet-600 hover:bg-violet-700 text-white font-bold">
                  {preview && preview.changed.length > 0 ? `${preview.changed.length}명 · ${preview.changeCount}건 적용` : '적용할 변경 없음'}
                </Button>
              </>
            )}
            {stage === 'done' && <Button size="sm" onClick={() => handleOpenChange(false)}>닫기</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
