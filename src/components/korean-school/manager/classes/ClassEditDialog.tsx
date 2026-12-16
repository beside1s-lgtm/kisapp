'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { ksClassName, ksGradeLabel } from '@/lib/korean-school/constants';
import { notifyHomeroomAssigned, type KsSender } from '@/lib/korean-school/notify';
import { saveKoreanSchoolClass } from '@/lib/services/koreanSchoolService';
import { getUsersDirectory, isFacultyMember } from '@/lib/services/userService';
import type { KoreanSchoolClass, KoreanSchoolInstructor, KoreanSchoolTerm } from '@/lib/types/koreanSchool';

type Person = { email: string; name: string };

/** 학급 만들기·수정 + 담임 배정 (선발 강사 우선, 다른 교직원도 검색해 지정) */
export function ClassEditDialog({ term, open, onOpenChange, cls, classes, instructors, me }: {
  term: KoreanSchoolTerm;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  cls?: KoreanSchoolClass | null;
  classes: KoreanSchoolClass[];
  instructors: KoreanSchoolInstructor[];
  me: KsSender;
}) {
  const { toast } = useToast();
  const [course, setCourse] = useState('');
  const [grade, setGrade] = useState('');
  const [classNum, setClassNum] = useState('1');
  const [room, setRoom] = useState('');
  const [homeroom, setHomeroom] = useState<Person[]>([]);
  const [staff, setStaff] = useState<Person[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSearch('');
    setCourse(cls?.course || term.courses[0] || '');
    setGrade(cls?.grade || '');
    setClassNum(cls?.classNum || '1');
    setRoom(cls?.room || '');
    setHomeroom((cls?.homeroomEmails || []).map((email, i) => ({ email, name: cls?.homeroomNames?.[i] || email })));
    getUsersDirectory()
      .then((users) => setStaff(users.filter((u) => isFacultyMember(u) && u.email).map((u) => ({ email: u.email.toLowerCase(), name: u.name || u.email }))))
      .catch(() => setStaff([]));
  }, [open, cls?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const approved = useMemo(() => instructors.filter((i) => i.status === 'approved').map((i) => ({ email: i.email.toLowerCase(), name: i.name })), [instructors]);
  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return staff.filter((p) => !homeroom.some((h) => h.email === p.email) && (p.name.toLowerCase().includes(q) || p.email.includes(q))).slice(0, 8);
  }, [search, staff, homeroom]);

  const toggle = (p: Person, on: boolean) => setHomeroom((prev) => (on ? [...prev.filter((x) => x.email !== p.email), p] : prev.filter((x) => x.email !== p.email)));

  const save = async () => {
    if (!course || !grade || !classNum.trim()) {
      setError('강좌·학년·반을 모두 정해 주세요.');
      return;
    }
    const dup = classes.find((c) => c.id !== cls?.id && c.course === course && c.grade === grade && c.classNum === classNum.trim());
    if (dup) {
      setError(`${dup.name}이(가) 이미 있습니다.`);
      return;
    }
    setError('');
    setSaving(true);
    try {
      const name = ksClassName(course, grade, classNum.trim());
      const id = await saveKoreanSchoolClass(term.id, {
        ...(cls ? { id: cls.id } : {}),
        course, grade, classNum: classNum.trim(), name, room: room.trim(),
        homeroomEmails: homeroom.map((h) => h.email),
        homeroomNames: homeroom.map((h) => h.name),
      });
      const added = homeroom.map((h) => h.email).filter((e) => !(cls?.homeroomEmails || []).includes(e));
      if (added.length) notifyHomeroomAssigned(added, term.label, name, id, me).catch(() => {});
      toast({ title: cls ? '학급을 고쳤습니다' : '학급을 만들었습니다', description: added.length ? `새 담임 ${added.length}명에게 메신저로 알렸습니다.` : undefined });
      onOpenChange(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{cls ? '학급 수정' : '학급 만들기'}</DialogTitle>
          <DialogDescription>담임으로 정한 선생님은 한글학교 담임 화면에서 이 학급을 관리합니다.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <Label className="text-xs font-bold">강좌<span className="text-destructive ml-0.5">*</span></Label>
            <Select value={course} onValueChange={setCourse}>
              <SelectTrigger><SelectValue placeholder="선택" /></SelectTrigger>
              <SelectContent>{term.courses.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">학년<span className="text-destructive ml-0.5">*</span></Label>
            <Select value={grade} onValueChange={setGrade}>
              <SelectTrigger><SelectValue placeholder="선택" /></SelectTrigger>
              <SelectContent>{term.grades.map((g) => <SelectItem key={g} value={g}>{ksGradeLabel(g)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-ce-num" className="text-xs font-bold">반<span className="text-destructive ml-0.5">*</span></Label>
            <Input id="ks-ce-num" value={classNum} onChange={(e) => setClassNum(e.target.value.slice(0, 4))} />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="ks-ce-room" className="text-xs font-bold">교실</Label>
          <Input id="ks-ce-room" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="예: 3-1 교실" />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-bold">담임 ({homeroom.length}명)</Label>
          <div className="flex flex-wrap gap-1">
            {homeroom.map((h) => (
              <span key={h.email} className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary border border-primary/30 pl-2.5 pr-1 py-0.5 text-xs font-bold">
                {h.name}
                <button type="button" onClick={() => toggle(h, false)} className="p-1 rounded-full hover:bg-primary/20" aria-label={`${h.name} 빼기`}><X className="w-3 h-3" /></button>
              </span>
            ))}
            {!homeroom.length && <span className="text-xs text-slate-500">아직 담임이 없습니다.</span>}
          </div>
          {approved.length > 0 && (
            <div className="rounded-lg border border-slate-200 p-2 space-y-1 max-h-40 overflow-y-auto">
              <div className="text-[11px] font-bold text-slate-600">선발된 강사</div>
              {approved.map((p) => (
                <label key={p.email} className="flex items-center gap-2 text-sm cursor-pointer py-0.5">
                  <Checkbox checked={homeroom.some((h) => h.email === p.email)} onCheckedChange={(v) => toggle(p, v === true)} />
                  <span className="font-bold">{p.name}</span><span className="text-xs text-slate-500 truncate">{p.email}</span>
                </label>
              ))}
            </div>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="다른 교직원 이름·이메일 검색" className="h-8 text-xs pl-7" />
          </div>
          {searchResults.length > 0 && (
            <ul className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {searchResults.map((p) => (
                <li key={p.email}>
                  <button type="button" className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-slate-50" onClick={() => { toggle(p, true); setSearch(''); }}>
                    <span className="font-bold">{p.name}</span> <span className="text-slate-500">{p.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {error && <p className="text-xs font-bold text-destructive" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>취소</Button>
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}저장</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
