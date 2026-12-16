'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { addKoreanSchoolAwards } from '@/lib/services/koreanSchoolClassService';
import type { KoreanSchoolClass, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';

const QUICK_TITLES = ['우수상', '모범상', '노력상', '봉사상', '향상상'];

/** 수상자 직접 입력 */
export function AwardDialog({ term, classes, students, open, onOpenChange }: {
  term: KoreanSchoolTerm;
  classes: KoreanSchoolClass[];
  students: KoreanSchoolStudent[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [studentId, setStudentId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ title?: string; student?: string }>({});
  const [saving, setSaving] = useState(false);
  const classById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const options = useMemo(() => students
    .filter((s) => s.status === 'enrolled' && s.classId && classById.has(s.classId))
    .map((s) => ({ value: s.id, label: `${classById.get(s.classId!)!.name} ${s.number ?? ''} ${s.name}`.replace(/\s+/g, ' ') }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ko')), [students, classById]);

  useEffect(() => {
    if (!open) return;
    setTitle(''); setStudentId(null); setNote(''); setErrors({});
  }, [open]);

  const save = async () => {
    const next: typeof errors = {};
    if (!title.trim()) next.title = '상 이름을 입력해 주세요.';
    if (!studentId) next.student = '수상 학생을 골라 주세요.';
    setErrors(next);
    if (next.title) { document.getElementById('ks-award-title')?.focus(); return; }
    if (next.student) return;
    const s = students.find((x) => x.id === studentId)!;
    const cls = s.classId ? classById.get(s.classId) : undefined;
    setSaving(true);
    try {
      await addKoreanSchoolAwards(term.id, [{ title: title.trim(), kind: 'manual', studentId: s.id, studentName: s.name, classId: cls?.id, className: cls?.name, note: note.trim() }]);
      toast({ title: `${s.name} 학생 ${title.trim()}을(를) 등록했습니다` });
      onOpenChange(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: '등록하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>수상자 입력</DialogTitle>
          <DialogDescription>개근상 외의 상을 학생별로 등록합니다.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="ks-award-title" className="text-xs font-bold">상 이름<span className="text-destructive ml-0.5">*</span></Label>
            <Input id="ks-award-title" value={title} onChange={(e) => setTitle(e.target.value)} className={errors.title ? 'border-destructive' : ''} />
            <div className="flex flex-wrap gap-1 pt-0.5">
              {QUICK_TITLES.map((t) => (
                <button key={t} type="button" onClick={() => setTitle(t)} className={`px-2 py-1 rounded-full border text-[11px] font-bold ${title === t ? 'bg-primary text-white border-primary' : 'bg-white text-slate-700 border-slate-300'}`}>{t}</button>
              ))}
            </div>
            {errors.title && <p className="text-xs font-bold text-destructive">{errors.title}</p>}
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">수상 학생<span className="text-destructive ml-0.5">*</span></Label>
            <Combobox options={options} value={studentId} onSelect={setStudentId} placeholder="학급·이름으로 찾기" modal />
            {errors.student && <p className="text-xs font-bold text-destructive">{errors.student}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-award-note" className="text-xs font-bold">공적 내용</Label>
            <Input id="ks-award-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="예: 학기 중 한글 쓰기 실력이 크게 향상됨" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>취소</Button>
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}등록</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
