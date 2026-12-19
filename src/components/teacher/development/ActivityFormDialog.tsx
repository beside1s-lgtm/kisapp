'use client';

import React, { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { newStaffDevId } from '@/lib/services/staffDevelopmentService';
import type { StaffDevActivity, StaffDevGroup } from '@/lib/types/staffDevelopment';
import { KIND_META } from './constants';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: StaffDevGroup;
  editing?: StaffDevActivity | null;
  myEmail: string;
  onSubmit: (activity: StaffDevActivity) => Promise<void>;
}

export function ActivityFormDialog({ open, onOpenChange, group, editing, myEmail, onSubmit }: Props) {
  const label = KIND_META[group.kind].activityLabel;
  const [date, setDate] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [hours, setHours] = useState<number>(1);
  const [attendees, setAttendees] = useState<Set<string>>(new Set());
  const [titleError, setTitleError] = useState('');
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTitleError('');
    if (editing) {
      setDate(editing.date);
      setTitle(editing.title);
      setContent(editing.content || '');
      setHours(editing.hours);
      setAttendees(new Set(editing.attendees));
    } else {
      setDate(format(new Date(), 'yyyy-MM-dd'));
      setTitle(`${group.activities.length + 1}회차 ${label}`);
      setContent('');
      setHours(1);
      setAttendees(new Set(group.memberEmails));
    }
  }, [open, editing, group.activities.length, group.memberEmails, label]);

  const toggle = (email: string) =>
    setAttendees((prev) => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });

  const allChecked = group.members.length > 0 && group.members.every((m) => attendees.has(m.email));

  const submit = async () => {
    if (!title.trim()) {
      setTitleError(`${label} 제목을 입력해 주세요.`);
      titleRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        id: editing?.id || newStaffDevId(),
        date: date || format(new Date(), 'yyyy-MM-dd'),
        title: title.trim(),
        content: content.trim(),
        hours: Math.max(0, Number(hours) || 0),
        attendees: Array.from(attendees),
        createdBy: editing?.createdBy || myEmail,
        createdAt: editing?.createdAt || Date.now(),
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? `${label} 기록 수정` : `${label} 기록 추가`}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="act-date">날짜</Label>
            <Input id="act-date" type="date" className="h-11" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="act-hours">인정 시간</Label>
            <Input
              id="act-hours"
              type="number"
              min={0}
              step={0.5}
              inputMode="decimal"
              className="h-11"
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="act-title">
              제목<span className="ml-0.5 text-destructive" aria-hidden="true">*</span>
              <span className="sr-only">필수</span>
            </Label>
            <Input
              id="act-title"
              ref={titleRef}
              className={cn('h-11', titleError && 'border-destructive')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={!!titleError}
            />
            {titleError && <p className="text-xs font-medium text-destructive">{titleError}</p>}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="act-content">내용</Label>
            <Textarea id="act-content" rows={4} value={content} onChange={(e) => setContent(e.target.value)} />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex items-center justify-between">
              <Label>참석자 ({attendees.size}/{group.members.length})</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-11"
                onClick={() => setAttendees(allChecked ? new Set() : new Set(group.memberEmails))}
              >
                {allChecked ? '전체 해제' : '전체 선택'}
              </Button>
            </div>
            <ul className="grid max-h-56 grid-cols-1 gap-1 overflow-y-auto overscroll-contain rounded-lg border p-1 sm:grid-cols-2">
              {group.members.map((m) => (
                <li key={m.email}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-accent">
                    <Checkbox checked={attendees.has(m.email)} onCheckedChange={() => toggle(m.email)} />
                    <span className="truncate text-sm font-medium">{m.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)} disabled={saving}>
            취소
          </Button>
          <Button className="h-11" onClick={submit} disabled={saving}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {saving ? '저장 중…' : '저장'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
