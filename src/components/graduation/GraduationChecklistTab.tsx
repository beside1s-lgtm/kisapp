'use client';

import React, { useState } from 'react';
import { Plus, Trash2, Sparkles, Calendar } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  addGraduationTask,
  toggleGraduationTask,
  deleteGraduationTask,
  seedDefaultGraduationTasks,
  type GraduationTaskItem,
} from '@/lib/services/graduationService';
import { cn } from '@/lib/utils';

interface GraduationChecklistTabProps {
  academicYear: number;
  tasks: GraduationTaskItem[];
  userEmail?: string;
}

const CATEGORIES: GraduationTaskItem['category'][] = [
  '학적/명부',
  '졸업장/시상',
  '졸업앨범',
  '행사/식순',
  '기타',
];

export const GraduationChecklistTab: React.FC<GraduationChecklistTabProps> = ({
  academicYear,
  tasks,
  userEmail,
}) => {
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GraduationTaskItem['category']>('학적/명부');
  const [assignee, setAssignee] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setIsSubmitting(true);
    try {
      await addGraduationTask(academicYear, {
        title: title.trim(),
        category,
        assignee: assignee.trim() || undefined,
        dueDate: dueDate || undefined,
        completed: false,
        createdBy: userEmail,
      });
      setTitle('');
      setAssignee('');
      setDueDate('');
      toast({ title: '체크리스트 추가 완료' });
    } catch (err) {
      console.error(err);
      toast({ variant: 'destructive', title: '추가 실패' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSeedDefaults = async () => {
    setIsSubmitting(true);
    try {
      await seedDefaultGraduationTasks(academicYear, userEmail);
      toast({ title: '기본 졸업 체크리스트 생성 완료' });
    } catch (err) {
      console.error(err);
      toast({ variant: 'destructive', title: '생성 실패' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* 새 항목 추가 폼 */}
      <form
        onSubmit={handleAdd}
        className="flex flex-wrap items-center gap-2 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs"
      >
        <Select value={category} onValueChange={(v) => setCategory(v as GraduationTaskItem['category'])}>
          <SelectTrigger className="h-8 w-[110px] text-xs font-bold bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((cat) => (
              <SelectItem key={cat} value={cat} className="text-xs font-medium">
                {cat}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="졸업 준비 업무 내용을 입력하세요..."
          className="h-8 flex-1 min-w-[200px] text-xs"
        />

        <Input
          value={assignee}
          onChange={(e) => setAssignee(e.target.value)}
          placeholder="담당자 (선택)"
          className="h-8 w-28 text-xs"
        />

        <Input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="h-8 w-36 text-xs"
          title="마감일 (선택)"
        />

        <Button
          type="submit"
          size="sm"
          disabled={isSubmitting || !title.trim()}
          className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>추가</span>
        </Button>
      </form>

      {/* 체크리스트 목록 */}
      <Card className="rounded-xl border-slate-200 shadow-2xs bg-white">
        <CardContent className="p-3 sm:p-4 space-y-2">
          {tasks.length > 0 ? (
            tasks.map((task) => (
              <div
                key={task.id}
                className={cn(
                  'flex items-center gap-3 p-2.5 rounded-lg border transition-colors',
                  task.completed ? 'bg-slate-50/80 border-slate-200/70' : 'bg-white border-slate-200 hover:bg-slate-50/50'
                )}
              >
                <Checkbox
                  checked={task.completed}
                  onCheckedChange={(checked) => toggleGraduationTask(academicYear, task.id, !!checked)}
                />
                <Badge variant="outline" className="text-[10px] font-bold px-1.5 py-0 bg-indigo-50 text-indigo-700 border-indigo-200 shrink-0">
                  {task.category}
                </Badge>
                <span
                  className={cn(
                    'flex-1 text-xs font-semibold',
                    task.completed ? 'line-through text-slate-400' : 'text-slate-800'
                  )}
                >
                  {task.title}
                </span>
                {task.assignee && (
                  <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded shrink-0">
                    {task.assignee}
                  </span>
                )}
                {task.dueDate && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 shrink-0">
                    <Calendar className="w-3 h-3" />
                    {task.dueDate}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => deleteGraduationTask(academicYear, task.id)}
                  className="text-slate-400 hover:text-destructive p-1 cursor-pointer shrink-0"
                  title="삭제"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          ) : (
            <div className="py-10 text-center space-y-3">
              <p className="text-xs text-muted-foreground">
                등록된 졸업 준비 체크리스트가 없습니다.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSeedDefaults}
                disabled={isSubmitting}
                className="h-8 text-xs font-bold gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>기본 졸업 준비 체크리스트 불러오기</span>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
