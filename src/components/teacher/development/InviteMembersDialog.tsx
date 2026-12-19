'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { getUsersDirectory, isFacultyMember } from '@/lib/services/userService';
import type { StaffDevGroup } from '@/lib/types/staffDevelopment';

interface Invitee {
  email: string;
  name: string;
  dept?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: StaffDevGroup;
  onInvite: (invitees: Invitee[]) => Promise<void>;
}

export function InviteMembersDialog({ open, onOpenChange, group, onInvite }: Props) {
  const [staff, setStaff] = useState<Invitee[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelected(new Set());
    setKeyword('');
    setLoading(true);
    getUsersDirectory()
      .then((users) => {
        const list = users
          .filter((u) => isFacultyMember(u) && u.email && u.role !== '강사')
          .map((u) => ({ email: u.email.toLowerCase(), name: u.name || u.email, dept: (u as any).dept || '' }))
          .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
        setStaff(list);
      })
      .catch((e) => console.error('[InviteMembersDialog] directory load failed', e))
      .finally(() => setLoading(false));
  }, [open]);

  const candidates = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    return staff.filter(
      (s) =>
        !group.memberEmails.includes(s.email) &&
        (!k || s.name.toLowerCase().includes(k) || (s.dept || '').toLowerCase().includes(k) || s.email.includes(k))
    );
  }, [staff, keyword, group.memberEmails]);

  const remaining = group.capacity > 0 ? Math.max(0, group.capacity - group.members.length) : null;
  const overCapacity = remaining !== null && selected.size > remaining;

  const toggle = (email: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });

  const submit = async () => {
    setSaving(true);
    try {
      await onInvite(staff.filter((s) => selected.has(s.email)));
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="flex max-h-[85vh] w-[calc(100vw-1.5rem)] max-w-lg flex-col">
        <DialogHeader>
          <DialogTitle>회원 추가</DialogTitle>
          <DialogDescription className="break-keep">
            선택한 선생님을 바로 회원으로 등록하고 KIS 메신저로 알림을 보냅니다.
            {remaining !== null && ` 남은 자리: ${remaining}명`}
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input
            className="h-11 pl-9"
            placeholder="이름 · 부서 검색"
            aria-label="교직원 검색"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-lg border">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-sm text-slate-600">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> 교직원 명단을 불러오는 중…
            </div>
          ) : candidates.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-600">추가할 수 있는 교직원이 없습니다.</p>
          ) : (
            <ul className="divide-y">
              {candidates.map((s) => (
                <li key={s.email}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-accent">
                    <Checkbox checked={selected.has(s.email)} onCheckedChange={() => toggle(s.email)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">{s.name}</span>
                      {s.dept && <span className="block truncate text-xs text-slate-600">{s.dept}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        {overCapacity && (
          <p className="text-xs font-medium text-destructive">정원을 넘습니다. {remaining}명까지만 선택해 주세요.</p>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)} disabled={saving}>
            취소
          </Button>
          <Button className="h-11" onClick={submit} disabled={saving || selected.size === 0 || overCapacity}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {saving ? '추가 중…' : `${selected.size}명 추가`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
