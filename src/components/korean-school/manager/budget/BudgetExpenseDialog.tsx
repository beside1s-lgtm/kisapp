'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Paperclip, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { todayYmd } from '@/lib/korean-school/format';
import type { KoreanSchoolBudgetExpense, KoreanSchoolBudgetPlan, KoreanSchoolClass } from '@/lib/types/koreanSchool';
import { MoneyInput } from '../../shared/MoneyInput';

type ExpenseInput = Pick<KoreanSchoolBudgetExpense, 'categoryId' | 'classId' | 'date' | 'title' | 'amount' | 'memo'>;

/** 집행 내역 기록 창 (항목·학급·날짜·내용·금액·증빙 파일) */
export function BudgetExpenseDialog({ open, onOpenChange, plan, classes, onSave }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: KoreanSchoolBudgetPlan;
  classes: KoreanSchoolClass[];
  onSave: (input: ExpenseInput, file: File | null) => Promise<void>;
}) {
  const [form, setForm] = useState<ExpenseInput>({ categoryId: '', classId: null, date: todayYmd(), title: '', amount: 0, memo: '' });
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setForm({ categoryId: plan.categories[0]?.id || '', classId: null, date: todayYmd(), title: '', amount: 0, memo: '' });
    setFile(null);
    setErrors({});
  }, [open, plan.categories]);

  const cat = plan.categories.find((c) => c.id === form.categoryId);
  const needsClass = cat?.kind === 'per_class';

  const submit = async () => {
    const found: Record<string, string> = {};
    if (!form.categoryId) found.category = '예산 항목을 골라 주세요.';
    if (needsClass && !form.classId) found.class = '학급별 항목은 사용한 학급을 골라 주세요.';
    if (!form.date) found.date = '집행일을 넣어 주세요.';
    if (!form.title.trim()) found.title = '집행 내용을 넣어 주세요.';
    if (!(form.amount > 0)) found.amount = '금액을 넣어 주세요.';
    if (file && file.size > 50 * 1024 * 1024) found.file = '50MB가 넘는 파일은 올릴 수 없습니다.';
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`ks-exp-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      await onSave({ ...form, title: form.title.trim(), memo: form.memo?.trim() || '', classId: needsClass ? form.classId : form.classId || null }, file);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  const err = (k: string) => errors[k] && <p className="text-[11px] font-bold text-destructive break-keep">{errors[k]}</p>;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!busy) onOpenChange(v); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>집행 내역 기록</DialogTitle>
          <DialogDescription className="break-keep">강사비·협의회비처럼 담당자가 직접 집행한 금액을 기록합니다. 담임이 상신한 검수조서 금액은 자동으로 집계됩니다.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1 col-span-2 sm:col-span-1">
            <Label className="text-xs font-bold">예산 항목 <span className="text-destructive">*</span></Label>
            <Select value={form.categoryId} onValueChange={(v) => setForm((f) => ({ ...f, categoryId: v }))}>
              <SelectTrigger id="ks-exp-category" className={`h-10 ${errors.category ? 'border-destructive' : ''}`}><SelectValue placeholder="항목" /></SelectTrigger>
              <SelectContent>{plan.categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
            {err('category')}
          </div>
          <div className="space-y-1 col-span-2 sm:col-span-1">
            <Label className="text-xs font-bold">학급 {needsClass ? <span className="text-destructive">*</span> : <span className="font-normal">(선택)</span>}</Label>
            <Select value={form.classId || 'none'} onValueChange={(v) => setForm((f) => ({ ...f, classId: v === 'none' ? null : v }))}>
              <SelectTrigger id="ks-exp-class" className={`h-10 ${errors.class ? 'border-destructive' : ''}`}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{needsClass ? '학급 고르기' : '전체(공통)'}</SelectItem>
                {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {err('class')}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-exp-date" className="text-xs font-bold">집행일 <span className="text-destructive">*</span></Label>
            <Input id="ks-exp-date" type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} className={`h-10 ${errors.date ? 'border-destructive' : ''}`} />
            {err('date')}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-exp-amount" className="text-xs font-bold">금액(동) <span className="text-destructive">*</span></Label>
            <MoneyInput id="ks-exp-amount" value={form.amount} onChange={(v) => setForm((f) => ({ ...f, amount: v }))} className={`h-10 ${errors.amount ? 'border-destructive' : ''}`} />
            {err('amount')}
          </div>
          <div className="space-y-1 col-span-2">
            <Label htmlFor="ks-exp-title" className="text-xs font-bold">집행 내용 <span className="text-destructive">*</span></Label>
            <Input id="ks-exp-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="예: 3월 강사비 (5명)" className={`h-10 ${errors.title ? 'border-destructive' : ''}`} />
            {err('title')}
          </div>
          <div className="space-y-1 col-span-2">
            <Label htmlFor="ks-exp-memo" className="text-xs font-bold">메모 (선택)</Label>
            <Textarea id="ks-exp-memo" rows={2} value={form.memo || ''} onChange={(e) => setForm((f) => ({ ...f, memo: e.target.value }))} />
          </div>
          <div className="space-y-1 col-span-2">
            <input ref={fileRef} type="file" accept="image/*,application/pdf,.hwp,.hwpx,.xlsx,.xls,.doc,.docx" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            <Button id="ks-exp-file" type="button" variant="outline" size="sm" className="h-10 max-w-full" onClick={() => fileRef.current?.click()}>
              <Paperclip className="w-4 h-4 mr-1.5 shrink-0" /><span className="truncate">{file ? file.name : '증빙 파일 첨부 (선택)'}</span>
            </Button>
            {err('file')}
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>취소</Button>
          <Button onClick={submit} disabled={busy}>{busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}기록</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
