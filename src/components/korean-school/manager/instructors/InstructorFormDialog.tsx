'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { KS_AFFILIATION_LABELS } from '@/lib/korean-school/constants';
import { addKoreanSchoolInstructor } from '@/lib/services/koreanSchoolService';
import type { KoreanSchoolTerm, KsInstructorAffiliation } from '@/lib/types/koreanSchool';

/** 담당자가 강사를 직접 추가 (신청서 없이 선발 상태로 등록) */
export function InstructorFormDialog({ term, open, onOpenChange }: { term: KoreanSchoolTerm; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [affiliation, setAffiliation] = useState<KsInstructorAffiliation>('elementary');
  const [desiredCourse, setDesiredCourse] = useState('');
  const [needsSystemAccess, setNeedsSystemAccess] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(''); setEmail(''); setPhone(''); setAffiliation('elementary'); setDesiredCourse(''); setNeedsSystemAccess(false); setErrors({});
  }, [open]);

  const save = async () => {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = '이름을 입력해 주세요.';
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email.trim())) next.email = '올바른 이메일을 입력해 주세요.';
    setErrors(next);
    if (Object.keys(next).length) {
      document.getElementById(next.name ? 'ks-if-name' : 'ks-if-email')?.focus();
      return;
    }
    setSaving(true);
    try {
      await addKoreanSchoolInstructor(term.id, {
        name: name.trim(), email: email.trim(), phone: phone.trim(), affiliation,
        desiredCourse, needsSystemAccess: affiliation !== 'elementary' && needsSystemAccess,
      });
      toast({ title: `${name.trim()} 선생님을 강사로 추가했습니다` });
      onOpenChange(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: '추가하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  const req = <span className="text-destructive ml-0.5" aria-label="필수">*</span>;
  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>강사 직접 추가</DialogTitle>
          <DialogDescription>신청서 없이 선발된 강사를 등록합니다.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="ks-if-name" className="text-xs font-bold">이름{req}</Label>
            <Input id="ks-if-name" value={name} onChange={(e) => setName(e.target.value)} className={errors.name ? 'border-destructive' : ''} />
            {errors.name && <p className="text-xs font-bold text-destructive">{errors.name}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-if-email" className="text-xs font-bold">이메일{req}</Label>
            <Input id="ks-if-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={errors.email ? 'border-destructive' : ''} placeholder="학교 계정이면 @kshcm.net" />
            {errors.email && <p className="text-xs font-bold text-destructive">{errors.email}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="ks-if-phone" className="text-xs font-bold">전화번호</Label>
              <Input id="ks-if-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">희망 강좌</Label>
              <Select value={desiredCourse || 'none'} onValueChange={(v) => setDesiredCourse(v === 'none' ? '' : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">정하지 않음</SelectItem>
                  {term.courses.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">소속</Label>
            <Select value={affiliation} onValueChange={(v) => setAffiliation(v as KsInstructorAffiliation)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(KS_AFFILIATION_LABELS) as KsInstructorAffiliation[]).map((a) => <SelectItem key={a} value={a}>{KS_AFFILIATION_LABELS[a]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {affiliation !== 'elementary' && (
            <label className="flex items-start gap-2 text-sm cursor-pointer">
              <Checkbox checked={needsSystemAccess} onCheckedChange={(v) => setNeedsSystemAccess(v === true)} className="mt-0.5" />
              <span className="break-keep">시스템 접근 권한 필요 (한글학교 담임 기능만)</span>
            </label>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>취소</Button>
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}추가</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
