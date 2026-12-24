'use client';

import React, { useEffect, useState } from 'react';
import { Eye, Loader2, Plus, Save, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonRow } from '@/components/ui/button-row';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { newStaffDevId } from '@/lib/services/staffDevelopmentService';
import { saveStaffDevPlanText } from '@/lib/services/staffDevPlanService';
import type { StaffDevKind } from '@/lib/types/staffDevelopment';
import type { StaffDevPlan, StaffDevPlanEvent, StaffDevPlanText } from '@/lib/types/staffDevPlan';
import { KIND_META } from '../constants';
import { Field, errorText } from '../finance/FinanceBits';

type TextKey = 'purpose' | 'policy' | 'operation' | 'expected';
const FIELDS: { key: TextKey; label: string; required?: boolean; rows: number }[] = [
  { key: 'purpose', label: '목적', required: true, rows: 3 },
  { key: 'policy', label: '운영 방침', rows: 3 },
  { key: 'operation', label: '운영 내용', required: true, rows: 5 },
  { key: 'expected', label: '기대 효과', rows: 3 },
];
const EMPTY: Record<TextKey, string> = { purpose: '', policy: '', operation: '', expected: '' };

interface Props {
  kind: StaffDevKind | null;
  plan?: StaffDevPlan;
  schoolYear: number;
  me: { email: string; name: string };
  onOpenChange: (open: boolean) => void;
  onPreview: (kind: StaffDevKind, text: StaffDevPlanText) => void;
  /** 저장을 마친 뒤 기안기로 넘긴다 */
  onReport: (kind: StaffDevKind, text: StaffDevPlanText) => void;
}

/** 구분별 연간 운영 계획 작성 — 운영 현황과 예산은 계획서에 자동으로 들어간다 */
export function PlanDialog({ kind, plan, schoolYear, me, onOpenChange, onPreview, onReport }: Props) {
  const { toast } = useToast();
  const [text, setText] = useState(EMPTY);
  const [events, setEvents] = useState<StaffDevPlanEvent[]>([]);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState<'' | 'save' | 'report'>('');

  // 창을 열 때만 저장된 내용으로 채운다
  useEffect(() => {
    if (!kind) return;
    setText({ purpose: plan?.purpose || '', policy: plan?.policy || '', operation: plan?.operation || '', expected: plan?.expected || '' });
    setEvents(plan?.schedule.length ? plan.schedule : [{ id: newStaffDevId(), period: '', content: '' }]);
    setShowErrors(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const value: StaffDevPlanText = { ...text, schedule: events.filter((e) => e.period.trim() || e.content.trim()) };
  const patchEvent = (id: string, patch: Partial<StaffDevPlanEvent>) => setEvents((l) => l.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const save = async (then: 'save' | 'report') => {
    if (!kind) return;
    if (then === 'report') {
      const missing = FIELDS.find((f) => f.required && !text[f.key].trim());
      if (missing) {
        setShowErrors(true);
        document.getElementById(`sp-${missing.key}`)?.focus();
        return;
      }
    }
    setBusy(then);
    try {
      await saveStaffDevPlanText(schoolYear, kind, value, me);
      if (then === 'report') onReport(kind, value);
      else toast({ title: '운영 계획을 저장했습니다.' });
    } catch (e) {
      toast({ variant: 'destructive', title: '운영 계획을 저장하지 못했습니다', description: errorText(e) });
    } finally {
      setBusy('');
    }
  };

  return (
    <Dialog open={!!kind} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-2xl flex-col overflow-hidden">
        <DialogHeader className="shrink-0">
          <DialogTitle>
            {schoolYear}학년도 {kind ? KIND_META[kind].label : ''} 운영 계획
          </DialogTitle>
          <DialogDescription className="break-keep">
            모임 현황과 예산은 계획서에 자동으로 들어갑니다.
            {plan?.updatedAt ? ` 마지막 저장: ${plan.updatedByName} ${new Date(plan.updatedAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-1 pb-1">
          {FIELDS.map((f) => {
            const err = showErrors && f.required && !text[f.key].trim() ? `결재를 올리려면 ${f.label}을 입력해 주세요.` : '';
            return (
              <Field key={f.key} id={`sp-${f.key}`} label={f.label} required={f.required} error={err}>
                <Textarea id={`sp-${f.key}`} rows={f.rows} className={cn(err && 'border-destructive')} aria-invalid={!!err || undefined} value={text[f.key]} onChange={(e) => setText((t) => ({ ...t, [f.key]: e.target.value }))} />
              </Field>
            );
          })}

          <div className="space-y-1.5">
            <Label>추진 일정</Label>
            {events.map((e, i) => (
              <div key={e.id} className="flex items-center gap-1.5">
                <Input aria-label={`일정 ${i + 1} 시기`} placeholder="예: 3월" className="h-11 w-24 shrink-0 sm:w-32" value={e.period} onChange={(ev) => patchEvent(e.id, { period: ev.target.value })} />
                <Input aria-label={`일정 ${i + 1} 내용`} placeholder="내용" className="h-11 min-w-0 flex-1" value={e.content} onChange={(ev) => patchEvent(e.id, { content: ev.target.value })} />
                <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`일정 ${i + 1} 삭제`} onClick={() => setEvents((l) => l.filter((x) => x.id !== e.id))}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button variant="outline" className="h-11 w-full" onClick={() => setEvents((l) => [...l, { id: newStaffDevId(), period: '', content: '' }])}>
              <Plus className="mr-1.5 h-4 w-4" /> 일정 추가
            </Button>
          </div>
        </div>

        <ButtonRow className="shrink-0 border-t pt-3 [&>button:first-child]:ml-auto">
          <Button variant="outline" disabled={!!busy} onClick={() => onOpenChange(false)}>
            <X className="h-4 w-4" /> 닫기
          </Button>
          <Button variant="outline" disabled={!!busy} onClick={() => kind && onPreview(kind, value)}>
            <Eye className="h-4 w-4" /> 미리보기
          </Button>
          <Button variant="outline" disabled={!!busy} onClick={() => save('save')}>
            {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} 저장
          </Button>
          <Button disabled={!!busy} onClick={() => save('report')}>
            {busy === 'report' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span data-long>결재 올리기</span>
            <span data-short>결재</span>
          </Button>
        </ButtonRow>
      </DialogContent>
    </Dialog>
  );
}
