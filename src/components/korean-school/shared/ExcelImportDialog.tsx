'use client';

import { useRef, useState } from 'react';
import { AlertCircle, Download, FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { KsImportResult } from '@/lib/korean-school/bulkImport';

export interface ExcelImportColumn<T> {
  label: string;
  value: (item: T) => string;
}

/**
 * 엑셀 일괄 등록 창: ① 템플릿 받기 ② 파일 고르기 → 미리 보기(정상·오류·건너뜀) ③ 등록
 * 오류 행은 등록하지 않는다.
 */
export function ExcelImportDialog<T>({ open, onOpenChange, title, description, onTemplate, parse, columns, statusOptions, onSubmit }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onTemplate: () => Promise<void> | void;
  parse: (file: File) => Promise<KsImportResult<T>>;
  columns: ExcelImportColumn<T & { row: number }>[];
  statusOptions: { value: string; label: string }[];
  onSubmit: (items: (T & { row: number })[], status: string) => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<KsImportResult<T> | null>(null);
  const [status, setStatus] = useState(statusOptions[0]?.value || '');
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setFileName('');
    setResult(null);
    setError('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setReading(true);
    setError('');
    try {
      const r = await parse(file);
      setResult(r);
      if (!r.items.length && !r.errors.length && !r.skipped.length) setError('명단 시트에서 읽을 행이 없습니다. 템플릿의 제목 줄 아래 2번째 줄부터 적어 주세요.');
    } catch (err: any) {
      setResult(null);
      setError(`파일을 읽지 못했습니다. 엑셀(.xlsx) 파일인지 확인해 주세요. (${err?.message || String(err)})`);
    } finally {
      setReading(false);
    }
  };

  const submit = async () => {
    if (!result?.items.length) return;
    setSaving(true);
    try {
      await onSubmit(result.items, status);
      reset();
      onOpenChange(false);
    } catch (err: any) {
      setError(`등록하지 못했습니다: ${err?.message || String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const issues = [...(result?.errors || []).map((e) => ({ ...e, kind: '오류' })), ...(result?.skipped || []).map((e) => ({ ...e, kind: '건너뜀' }))].sort((a, b) => a.row - b.row);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (saving) return; if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="break-keep">{description}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="outline" className="h-11 justify-start" onClick={() => onTemplate()}>
            <Download className="w-4 h-4 mr-2" />① 템플릿 받기
          </Button>
          <Button variant="outline" className="h-11 justify-start" onClick={() => inputRef.current?.click()} disabled={reading || saving}>
            {reading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}② 작성한 파일 고르기
          </Button>
          <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        </div>
        {fileName && <p className="flex items-center gap-1.5 text-xs text-slate-700"><FileSpreadsheet className="w-3.5 h-3.5" />{fileName}</p>}
        {error && <p className="flex items-start gap-1.5 text-xs font-bold text-destructive"><AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{error}</p>}

        {result && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-3 text-sm">
              <span>등록할 행 <b className="text-emerald-700">{result.items.length}</b></span>
              <span>오류 <b className={result.errors.length ? 'text-destructive' : ''}>{result.errors.length}</b></span>
              <span>건너뜀 <b>{result.skipped.length}</b></span>
            </div>
            {issues.length > 0 && (
              <ul className="rounded-lg border border-rose-200 bg-rose-50 p-2 space-y-0.5 text-xs">
                {issues.map((e) => (
                  <li key={`${e.kind}${e.row}`} className="break-keep">
                    <b className={e.kind === '오류' ? 'text-destructive' : 'text-slate-700'}>{e.row}행 {e.kind}</b> {e.name && `(${e.name})`} — {e.message}
                  </li>
                ))}
              </ul>
            )}
            {result.items.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-64">
                <table className="w-full min-w-[560px] text-xs" style={{ borderCollapse: 'collapse' }}>
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="px-2 py-1.5 text-left whitespace-nowrap">행</th>
                      {columns.map((c) => <th key={c.label} className="px-2 py-1.5 text-left whitespace-nowrap">{c.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.map((it) => (
                      <tr key={it.row} className="border-t border-slate-200">
                        <td className="px-2 py-1 text-slate-500">{it.row}</td>
                        {columns.map((c) => <td key={c.label} className="px-2 py-1 whitespace-nowrap">{c.value(it)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {result.items.length > 0 && statusOptions.length > 1 && (
              <div className="flex items-center gap-2">
                <Label className="text-sm shrink-0">등록 상태</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className="h-9 w-auto min-w-[160px] text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>{statusOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => { reset(); onOpenChange(false); }} disabled={saving}>취소</Button>
          <Button onClick={submit} disabled={saving || !result?.items.length}>
            {saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}{result?.items.length || 0}명 등록
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
