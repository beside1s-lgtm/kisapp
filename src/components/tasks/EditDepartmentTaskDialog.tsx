'use client';

import React, { useEffect, useState } from 'react';
import type { DepartmentTask } from '@/lib/types';
import { updateDepartmentTaskInfo } from '@/lib/services/departmentTaskService';
import { useAuth } from '@/hooks/use-auth';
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
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Loader2, Save } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 요청한 업무 수정 (제목·요청 내용·마감일).
 * 대상자·업무 종류·제출 내역은 바꾸지 않으며, 저장 시 미제출 대상자에게 메신저로 변경 알림이 간다.
 */
interface EditDepartmentTaskDialogProps {
  task: DepartmentTask;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function EditDepartmentTaskDialog({ task, open, onOpenChange }: EditDepartmentTaskDialogProps) {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [errors, setErrors] = useState<{ title?: string; deadline?: string }>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(task.title || '');
      setDescription(task.description || '');
      setDeadline(task.deadline || '');
      setErrors({});
    }
  }, [open, task]);

  const today = todayStr();
  // 기존 마감일이 이미 지난 경우 그대로 두는 것은 허용, 새로 고르는 날짜는 오늘부터
  const minDate = task.deadline && task.deadline < today ? task.deadline : today;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { title?: string; deadline?: string } = {};
    if (!title.trim()) errs.title = '업무 제목을 입력해 주세요.';
    if (!deadline) errs.deadline = '마감일을 선택해 주세요.';
    else if (deadline !== task.deadline && deadline < today) errs.deadline = '마감일은 오늘 이후 날짜로 선택해 주세요.';
    setErrors(errs);
    if (errs.title) { document.getElementById('edit-task-title')?.focus(); return; }
    if (errs.deadline) { document.getElementById('edit-task-deadline')?.focus(); return; }

    setSaving(true);
    const res = await updateDepartmentTaskInfo(
      task.id,
      { title, description, deadline },
      { email: profile?.email || '', name: profile?.name || '' }
    );
    setSaving(false);
    if (!res.success) {
      toast({ variant: 'destructive', title: '수정 실패', description: res.error });
      return;
    }
    toast({
      title: res.changed?.length ? '업무 수정 완료' : '바뀐 내용 없음',
      description: res.changed?.length
        ? `${res.changed.join('·')}을(를) 수정했습니다. 아직 제출하지 않은 대상자에게 메신저로 알렸습니다.`
        : '수정된 항목이 없습니다.',
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-lg p-5 sm:p-6 rounded-2xl">
        <form onSubmit={handleSave} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-base font-black">업무 수정</DialogTitle>
            <DialogDescription className="text-xs">
              제목·요청 내용·마감일을 고칩니다. 대상자와 이미 받은 제출 내역은 그대로 유지됩니다.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1">
            <Label htmlFor="edit-task-title" className="text-xs font-bold">
              업무 제목 <span className="text-destructive" aria-hidden="true">*</span><span className="sr-only">(필수)</span>
            </Label>
            <Input
              id="edit-task-title"
              value={title}
              onChange={(e) => { setTitle(e.target.value); setErrors((p) => ({ ...p, title: undefined })); }}
              aria-invalid={!!errors.title}
              className={cn('h-10 text-sm', errors.title && 'border-destructive')}
            />
            {errors.title && <p className="text-[11px] text-destructive font-medium">{errors.title}</p>}
          </div>

          <div className="space-y-1">
            <Label htmlFor="edit-task-desc" className="text-xs font-bold">요청 내용 (안내)</Label>
            <Textarea
              id="edit-task-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              className="text-sm resize-y"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="edit-task-deadline" className="text-xs font-bold">
              마감일 <span className="text-destructive" aria-hidden="true">*</span><span className="sr-only">(필수)</span>
            </Label>
            <Input
              id="edit-task-deadline"
              type="date"
              min={minDate}
              value={deadline}
              onChange={(e) => { setDeadline(e.target.value); setErrors((p) => ({ ...p, deadline: undefined })); }}
              aria-invalid={!!errors.deadline}
              className={cn('h-10 text-sm w-full sm:w-48', errors.deadline && 'border-destructive')}
            />
            {errors.deadline && <p className="text-[11px] text-destructive font-medium">{errors.deadline}</p>}
          </div>

          <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            저장하면 아직 제출하지 않은 대상자에게 변경 내용이 KIS 메신저 팝업으로 전달됩니다.
          </p>

          <DialogFooter className="border-t pt-3 flex flex-row items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={saving} className="text-xs">
              취소
            </Button>
            <Button type="submit" size="sm" disabled={saving} className="text-xs font-bold flex items-center gap-1">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {saving ? '저장 중...' : '저장'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
