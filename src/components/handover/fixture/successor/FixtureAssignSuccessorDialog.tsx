'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { UserProfile } from '@/lib/types';
import type { FixtureHandoverDocument } from '@/lib/types/fixtureHandover';
import { getFixtureRoomLabel } from '@/lib/services/fixtureSuccessorClaimService';
import { getUsersDirectory, isFacultyMember } from '@/lib/services/userService';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { Loader2, Search, UserCheck } from 'lucide-react';

interface FixtureAssignSuccessorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: FixtureHandoverDocument | null;
  onConfirm: (successor: { email: string; name: string }, nextYearSpaceNote: string) => Promise<void>;
}

/** 인수인계 관리자: 비품 인계서 인수자 지정·변경 */
export function FixtureAssignSuccessorDialog({ open, onOpenChange, document, onConfirm }: FixtureAssignSuccessorDialogProps) {
  const [faculty, setFaculty] = useState<UserProfile[]>([]);
  const [keyword, setKeyword] = useState('');
  const [picked, setPicked] = useState<{ email: string; name: string } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setKeyword('');
    setPicked(null);
    setError('');
    setNote(document?.nextYearSpaceNote || '');
    getUsersDirectory()
      .then((users) => {
        const list = users
          .filter((u) => u.email && isFacultyMember(u) && !(u as any).studentNumber && !(u as any).hashedPin)
          .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
        setFaculty(list);
      })
      .catch(() => setFaculty([]));
  }, [open, document?.id, document?.nextYearSpaceNote]);

  const authorEmail = (document?.authorEmail || '').trim().toLowerCase();
  const filtered = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    return faculty
      .filter((u) => (u.email || '').trim().toLowerCase() !== authorEmail)
      .filter((u) => !k || (u.name || '').toLowerCase().includes(k) || (u.email || '').toLowerCase().includes(k) || (u.dept || '').toLowerCase().includes(k))
      .slice(0, 50);
  }, [faculty, keyword, authorEmail]);

  if (!document) return null;
  const room = getFixtureRoomLabel(document);

  const submit = async () => {
    if (!picked) {
      setError('인수할 교사를 목록에서 선택해 주세요.');
      return;
    }
    setBusy(true);
    try {
      await onConfirm(picked, note);
      onOpenChange(false);
    } catch {
      // 실패 시 창을 열어 둔다 (오류 안내는 호출부 토스트)
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">{room} 인수자 지정</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            작성자: {document.authorName}
            {document.successorName ? ` · 현재 인수자: ${document.successorName}` : ' · 현재 인수자 미정'}
            <br />
            지정한 교사에게 메신저로 인수 확인 요청이 갑니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="fixture-assign-search" className="text-xs font-bold text-slate-700">
            인수자 <span className="text-destructive" aria-hidden>*</span>
            <span className="sr-only">(필수)</span>
          </Label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              id="fixture-assign-search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="이름·부서·이메일 검색"
              className={cn('h-9 text-sm pl-8', error && !picked && 'border-destructive')}
            />
          </div>
          <div className="max-h-56 overflow-y-auto overscroll-contain rounded-md border border-slate-200 divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <p className="p-3 text-xs text-slate-400 text-center">검색 결과가 없습니다.</p>
            ) : (
              filtered.map((u) => {
                const email = (u.email || '').trim().toLowerCase();
                const active = picked?.email === email;
                return (
                  <button
                    key={email}
                    type="button"
                    onClick={() => {
                      setPicked({ email, name: u.name || email });
                      setError('');
                    }}
                    className={cn(
                      'w-full min-h-[44px] px-3 py-2 text-left flex items-center justify-between gap-2 text-sm hover:bg-slate-50',
                      active && 'bg-blue-50'
                    )}
                    aria-pressed={active}
                  >
                    <span className="font-semibold text-slate-900 truncate">{u.name || email}</span>
                    <span className="text-[11px] text-slate-500 truncate">{u.dept || email}</span>
                  </button>
                );
              })
            )}
          </div>
          {error && !picked && <p className="text-[11px] text-destructive">{error}</p>}
          {picked && <p className="text-[11px] text-[#0E6EB8] font-semibold">선택: {picked.name}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="fixture-assign-note" className="text-xs font-bold text-slate-700">
            차년도 사용 공간 (선택)
          </Label>
          <Input
            id="fixture-assign-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="예: 3학년 2반 → 4학년 1반 교실로 이동"
            className="h-9 text-sm"
            maxLength={100}
          />
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            취소
          </Button>
          <Button type="button" onClick={submit} disabled={busy} className="gap-1.5">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
            <span>인수자 지정</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
