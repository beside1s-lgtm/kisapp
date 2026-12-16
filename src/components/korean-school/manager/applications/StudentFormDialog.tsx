'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { KS_STUDENT_STATUS_LABELS, ksGradeLabel } from '@/lib/korean-school/constants';
import { normalizePhone } from '@/lib/korean-school/rules';
import { saveKoreanSchoolStudent } from '@/lib/services/koreanSchoolService';
import type { KoreanSchoolStudent, KoreanSchoolTerm, KsStudentStatus } from '@/lib/types/koreanSchool';

type Form = {
  course: string; grade: string; name: string; nameEn: string; gender: string;
  phone: string; address: string; parentName: string; busUse: boolean; memo: string; status: KsStudentStatus;
};

const REQUIRED: (keyof Form)[] = ['course', 'grade', 'name', 'gender', 'phone', 'address'];

/** 담당자 학생 직접 등록·수정 (전화 접수, 추가 신청) */
export function StudentFormDialog({ term, open, onOpenChange, student }: {
  term: KoreanSchoolTerm;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  student?: KoreanSchoolStudent | null;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState<Form>(() => emptyForm(term));
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [saving, setSaving] = useState(false);
  const refs = useRef<Partial<Record<keyof Form, HTMLElement | null>>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(student ? {
      course: student.course, grade: student.grade, name: student.name, nameEn: student.nameEn || '',
      gender: student.gender || '', phone: student.phone, address: student.address, parentName: student.parentName || '',
      busUse: !!student.busUse, memo: student.memo || '', status: student.status,
    } : emptyForm(term));
  }, [open, student?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((p) => ({ ...p, [k]: v }));

  const save = async () => {
    const next: Partial<Record<keyof Form, string>> = {};
    REQUIRED.forEach((k) => { if (!String(form[k] || '').trim()) next[k] = '필수 입력 항목입니다.'; });
    if (form.phone && normalizePhone(form.phone).replace('+', '').length < 8) next.phone = '숫자 8자리 이상 입력해 주세요.';
    setErrors(next);
    const first = REQUIRED.find((k) => next[k]);
    if (first) {
      refs.current[first]?.focus();
      return;
    }
    setSaving(true);
    try {
      await saveKoreanSchoolStudent(term.id, {
        ...(student ? { id: student.id } : {}),
        course: form.course, grade: form.grade, name: form.name.trim(), nameEn: form.nameEn.trim(),
        gender: form.gender as KoreanSchoolStudent['gender'], phone: form.phone.trim(), address: form.address.trim(),
        parentName: form.parentName.trim(), busUse: form.busUse, memo: form.memo.trim(), status: form.status,
        ...(form.status === 'cancelled' ? { classId: null, number: null } : {}),
      });
      toast({ title: student ? '학생 정보를 고쳤습니다' : '학생을 등록했습니다' });
      onOpenChange(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  const req = <span className="text-destructive ml-0.5" aria-label="필수">*</span>;
  const err = (k: keyof Form) => errors[k] && <p className="text-xs font-bold text-destructive mt-0.5">{errors[k]}</p>;

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{student ? '학생 정보 수정' : '학생 직접 등록'}</DialogTitle>
          <DialogDescription>{student ? '신청 내용을 고칩니다.' : '전화·방문 접수 학생을 명단에 추가합니다. 등록 즉시 확정 상태가 됩니다.'}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs font-bold">신청 강좌{req}</Label>
            <Select value={form.course} onValueChange={(v) => set('course', v)}>
              <SelectTrigger ref={(el) => { refs.current.course = el; }} className={errors.course ? 'border-destructive' : ''}><SelectValue placeholder="선택" /></SelectTrigger>
              <SelectContent>{term.courses.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
            {err('course')}
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">학년{req}</Label>
            <Select value={form.grade} onValueChange={(v) => set('grade', v)}>
              <SelectTrigger ref={(el) => { refs.current.grade = el; }} className={errors.grade ? 'border-destructive' : ''}><SelectValue placeholder="선택" /></SelectTrigger>
              <SelectContent>{term.grades.map((g) => <SelectItem key={g} value={g}>{ksGradeLabel(g)}</SelectItem>)}</SelectContent>
            </Select>
            {err('grade')}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-sf-name" className="text-xs font-bold">이름{req}</Label>
            <Input id="ks-sf-name" ref={(el) => { refs.current.name = el; }} value={form.name} onChange={(e) => set('name', e.target.value)} className={errors.name ? 'border-destructive' : ''} />
            {err('name')}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-sf-nameen" className="text-xs font-bold">영문 이름</Label>
            <Input id="ks-sf-nameen" value={form.nameEn} onChange={(e) => set('nameEn', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">성별{req}</Label>
            <Select value={form.gender} onValueChange={(v) => set('gender', v)}>
              <SelectTrigger ref={(el) => { refs.current.gender = el; }} className={errors.gender ? 'border-destructive' : ''}><SelectValue placeholder="선택" /></SelectTrigger>
              <SelectContent><SelectItem value="남">남</SelectItem><SelectItem value="여">여</SelectItem></SelectContent>
            </Select>
            {err('gender')}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-sf-phone" className="text-xs font-bold">전화번호{req}</Label>
            <Input id="ks-sf-phone" ref={(el) => { refs.current.phone = el; }} inputMode="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} className={errors.phone ? 'border-destructive' : ''} />
            {err('phone')}
          </div>
          <div className="space-y-1 col-span-2">
            <Label htmlFor="ks-sf-address" className="text-xs font-bold">주소{req}</Label>
            <Input id="ks-sf-address" ref={(el) => { refs.current.address = el; }} value={form.address} onChange={(e) => set('address', e.target.value)} className={errors.address ? 'border-destructive' : ''} />
            {err('address')}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-sf-parent" className="text-xs font-bold">보호자 이름</Label>
            <Input id="ks-sf-parent" value={form.parentName} onChange={(e) => set('parentName', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">상태</Label>
            <Select value={form.status} onValueChange={(v) => set('status', v as KsStudentStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(KS_STUDENT_STATUS_LABELS) as KsStudentStatus[]).map((s) => <SelectItem key={s} value={s}>{KS_STUDENT_STATUS_LABELS[s]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <label className="col-span-2 flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox checked={form.busUse} onCheckedChange={(v) => set('busUse', v === true)} />
            스쿨버스 이용
          </label>
          <div className="space-y-1 col-span-2">
            <Label htmlFor="ks-sf-memo" className="text-xs font-bold">메모</Label>
            <Textarea id="ks-sf-memo" value={form.memo} onChange={(e) => set('memo', e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>취소</Button>
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}저장</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function emptyForm(term: KoreanSchoolTerm): Form {
  return { course: term.courses[0] || '', grade: '', name: '', nameEn: '', gender: '', phone: '', address: '', parentName: '', busUse: false, memo: '', status: 'enrolled' };
}
