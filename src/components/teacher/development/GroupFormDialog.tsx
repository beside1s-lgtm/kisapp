'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { StaffDevGroup, StaffDevGroupInput, StaffDevKind, StaffDevStatus } from '@/lib/types/staffDevelopment';
import { KIND_META, STATUS_META } from './constants';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: StaffDevKind;
  schoolYear: number;
  /** 수정 대상 (없으면 신규) */
  editing?: StaffDevGroup | null;
  onSubmit: (input: StaffDevGroupInput) => Promise<void>;
}

function emptyInput(kind: StaffDevKind, schoolYear: number): StaffDevGroupInput {
  return {
    kind,
    schoolYear,
    title: '',
    category: KIND_META[kind].categories[0],
    description: '',
    status: 'recruiting',
    instructor: '',
    location: '',
    schedule: '',
    startDate: '',
    endDate: '',
    capacity: 0,
    requiredHours: 0,
  };
}

function Required() {
  return (
    <span className="ml-0.5 text-destructive" aria-hidden="true">
      *<span className="sr-only">필수</span>
    </span>
  );
}

export function GroupFormDialog({ open, onOpenChange, kind, schoolYear, editing, onSubmit }: Props) {
  const [form, setForm] = useState<StaffDevGroupInput>(() => emptyInput(kind, schoolYear));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; endDate?: string }>({});
  const titleRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);
  const effectiveKind = editing?.kind ?? kind;
  const meta = KIND_META[effectiveKind];

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      const { kind: k, schoolYear: y, title, category, description, status, instructor, location, schedule, startDate, endDate, capacity, requiredHours } = editing;
      setForm({ kind: k, schoolYear: y, title, category, description, status, instructor, location, schedule, startDate, endDate, capacity, requiredHours });
    } else {
      setForm(emptyInput(kind, schoolYear));
    }
  }, [open, editing, kind, schoolYear]);

  const set = <K extends keyof StaffDevGroupInput>(key: K, value: StaffDevGroupInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const handleSubmit = async () => {
    const next: typeof errors = {};
    if (!form.title.trim()) next.title = '이름을 입력해 주세요. 예: 2026 에듀테크 활용 자율연수';
    if (form.startDate && form.endDate && form.endDate < form.startDate) next.endDate = '종료일은 시작일과 같거나 그 이후여야 합니다.';
    setErrors(next);
    if (next.title) return titleRef.current?.focus();
    if (next.endDate) return endRef.current?.focus();
    setSaving(true);
    try {
      await onSubmit({
        ...form,
        title: form.title.trim(),
        capacity: Math.max(0, Math.floor(Number(form.capacity) || 0)),
        requiredHours: Math.max(0, Number(form.requiredHours) || 0),
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? `${meta.label} 수정` : `${meta.label} 만들기`}</DialogTitle>
          <DialogDescription className="break-keep">{meta.description}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-1 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="sd-title">
              이름
              <Required />
            </Label>
            <Input
              id="sd-title"
              ref={titleRef}
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              aria-invalid={!!errors.title}
              aria-describedby={errors.title ? 'sd-title-err' : undefined}
              className={cn('h-11', errors.title && 'border-destructive')}
            />
            {errors.title && (
              <p id="sd-title-err" className="text-xs font-medium text-destructive">
                {errors.title}
              </p>
            )}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label>분류</Label>
            <div className="flex flex-wrap gap-1.5">
              {meta.categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => set('category', c)}
                  className={cn(
                    'min-h-11 rounded-lg border px-3 text-sm font-semibold transition-colors whitespace-nowrap',
                    form.category === c ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background hover:bg-accent'
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label>상태</Label>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(STATUS_META) as StaffDevStatus[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => set('status', s)}
                  className={cn(
                    'min-h-11 rounded-lg border text-sm font-semibold transition-colors',
                    form.status === s ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background hover:bg-accent'
                  )}
                >
                  {STATUS_META[s].label}
                </button>
              ))}
            </div>
          </div>

          {effectiveKind === 'training' && (
            <div className="space-y-1.5">
              <Label htmlFor="sd-instructor">강사 · 연수기관</Label>
              <Input id="sd-instructor" className="h-11" value={form.instructor || ''} onChange={(e) => set('instructor', e.target.value)} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="sd-location">장소</Label>
            <Input id="sd-location" className="h-11" value={form.location || ''} onChange={(e) => set('location', e.target.value)} />
          </div>
          <div className={cn('space-y-1.5', effectiveKind === 'training' && 'sm:col-span-2')}>
            <Label htmlFor="sd-schedule">정기 일정</Label>
            <Input
              id="sd-schedule"
              className="h-11"
              value={form.schedule || ''}
              onChange={(e) => set('schedule', e.target.value)}
            />
            <p className="text-xs text-slate-600">예: 매주 수요일 15:30~16:30</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sd-start">시작일</Label>
            <Input
              id="sd-start"
              type="date"
              className="h-11"
              value={form.startDate || ''}
              onChange={(e) => {
                const v = e.target.value;
                setForm((f) => ({ ...f, startDate: v, endDate: f.endDate && v && f.endDate < v ? v : f.endDate }));
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sd-end">종료일</Label>
            <Input
              id="sd-end"
              ref={endRef}
              type="date"
              min={form.startDate || undefined}
              className={cn('h-11', errors.endDate && 'border-destructive')}
              value={form.endDate || ''}
              onChange={(e) => set('endDate', e.target.value)}
              aria-invalid={!!errors.endDate}
            />
            {errors.endDate && <p className="text-xs font-medium text-destructive">{errors.endDate}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sd-capacity">정원 (명)</Label>
            <Input
              id="sd-capacity"
              type="number"
              min={0}
              inputMode="numeric"
              className="h-11"
              value={form.capacity || ''}
              onChange={(e) => set('capacity', Number(e.target.value))}
            />
            <p className="text-xs text-slate-600">비워 두면 인원 제한이 없습니다.</p>
          </div>
          {effectiveKind === 'training' && (
            <div className="space-y-1.5">
              <Label htmlFor="sd-hours">이수 기준 시간</Label>
              <Input
                id="sd-hours"
                type="number"
                min={0}
                step={0.5}
                inputMode="decimal"
                className="h-11"
                value={form.requiredHours || ''}
                onChange={(e) => set('requiredHours', Number(e.target.value))}
              />
              <p className="text-xs text-slate-600">참석 시간이 이 기준 이상이면 이수로 표시됩니다.</p>
            </div>
          )}

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="sd-desc">소개 · 운영 계획</Label>
            <Textarea
              id="sd-desc"
              rows={5}
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)} disabled={saving}>
            취소
          </Button>
          <Button className="h-11" onClick={handleSubmit} disabled={saving}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {saving ? '저장 중…' : editing ? '수정 저장' : '만들기'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
