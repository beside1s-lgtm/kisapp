'use client';

import { useState } from 'react';
import { CalendarPlus, CheckCircle2, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { createKoreanSchoolTerm, setActiveKoreanSchoolTerm } from '@/lib/services/koreanSchoolService';
import type { KoreanSchoolTerm } from '@/lib/types/koreanSchool';

/** 학기 선택 · 새 학기 만들기 · 운영 학기 지정 */
export function TermBar({ terms, termId, onSelect }: {
  terms: KoreanSchoolTerm[];
  termId: string | null;
  onSelect: (id: string) => void;
}) {
  const { toast } = useToast();
  const term = terms.find((t) => t.id === termId) || null;
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [semester, setSemester] = useState('1');
  const [copy, setCopy] = useState(true);
  const [makeActive, setMakeActive] = useState(terms.length === 0);
  const [busy, setBusy] = useState(false);
  const [activating, setActivating] = useState(false);

  const create = async () => {
    const y = parseInt(year, 10);
    if (!y || y < 2020 || y > 2100) {
      toast({ variant: 'destructive', title: '학년도를 확인해 주세요', description: '예: 2027' });
      return;
    }
    setBusy(true);
    try {
      const id = await createKoreanSchoolTerm(y, parseInt(semester, 10), copy ? term : null, false);
      if (makeActive) await setActiveKoreanSchoolTerm(id, [...terms.map((t) => t.id), id]);
      onSelect(id);
      setOpen(false);
      toast({ title: '새 학기를 만들었습니다', description: makeActive ? '운영 학기로 지정되어 신청 링크가 이 학기로 접수됩니다.' : '운영 학기로 지정해야 신청 링크로 접수됩니다.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '학기를 만들지 못했습니다', description: err?.message || String(err) });
    } finally {
      setBusy(false);
    }
  };

  const activate = async () => {
    if (!term) return;
    setActivating(true);
    try {
      await setActiveKoreanSchoolTerm(term.id, terms.map((t) => t.id));
      toast({ title: `${term.label}을(를) 운영 학기로 지정했습니다`, description: '신청 링크와 담임 화면이 이 학기를 기준으로 동작합니다.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '지정하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {terms.length > 0 && (
        <Select value={termId || ''} onValueChange={onSelect}>
          <SelectTrigger className="h-8 w-auto min-w-[150px] text-xs font-bold bg-white">
            <SelectValue placeholder="학기 선택" />
          </SelectTrigger>
          <SelectContent>
            {terms.map((t) => (
              <SelectItem key={t.id} value={t.id} className="text-xs">{t.label}{t.active ? ' · 운영 중' : ''}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {term?.active && (
        <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[11px] font-bold whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 mr-1" />운영 학기
        </Badge>
      )}
      {term && !term.active && (
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={activate} disabled={activating}>
          {activating && <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />}운영 학기로 지정
        </Button>
      )}
      <Button size="sm" variant={terms.length ? 'outline' : 'default'} className="h-8 text-xs" onClick={() => { setMakeActive(terms.length === 0); setOpen(true); }}>
        <CalendarPlus className="w-3.5 h-3.5 mr-1" />새 학기
      </Button>

      <Dialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>새 학기 만들기</DialogTitle>
            <DialogDescription>학기마다 신청 명단·학급·출석부가 따로 관리됩니다.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="ks-term-year">학년도</Label>
              <Input id="ks-term-year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} />
            </div>
            <div className="space-y-1">
              <Label>학기</Label>
              <Select value={semester} onValueChange={setSemester}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1학기</SelectItem>
                  <SelectItem value="2">2학기</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {term && (
            <label className="flex items-start gap-2 text-sm cursor-pointer">
              <Checkbox checked={copy} onCheckedChange={(v) => setCopy(v === true)} className="mt-0.5" />
              <span className="break-keep">{term.label}의 강좌·학년·평가 영역·안내문을 이어받기</span>
            </label>
          )}
          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <Checkbox checked={makeActive} onCheckedChange={(v) => setMakeActive(v === true)} className="mt-0.5" />
            <span className="break-keep">만든 뒤 바로 운영 학기로 지정 (신청 링크가 이 학기로 접수)</span>
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>취소</Button>
            <Button onClick={create} disabled={busy}>
              {busy && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}만들기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
