'use client';

import React, { useMemo, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { CommitteeMember, CommitteeRole } from '@/lib/student-guidance/types';
import { selectClass } from './fields';

const ROLES: CommitteeRole[] = ['위원장', '위원', '간사'];

/** 그 학년도 선도위원회 위원 구성 */
export function CommitteeMembersDialog({
  year,
  members,
  staff,
  onClose,
  onSave,
}: {
  year: number;
  members: CommitteeMember[];
  staff: { name: string; email: string }[];
  onClose: () => void;
  onSave: (members: CommitteeMember[]) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(members);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const results = useMemo(() => {
    const t = q.replace(/\s+/g, '');
    if (!t) return [];
    const taken = new Set(draft.map((m) => m.email));
    return staff.filter((s) => !taken.has(s.email) && s.name.replace(/\s+/g, '').includes(t)).slice(0, 20);
  }, [q, staff, draft]);

  const save = async () => {
    if (draft.length && draft.filter((m) => m.role === '위원장').length !== 1) return setError('위원장을 한 명 정해 주세요.');
    setError('');
    setBusy(true);
    const ok = await onSave([...draft].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role)));
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{year}학년도 선도위원회 위원</DialogTitle>
          <DialogDescription>위원으로 넣어도 사안 기록을 볼 수 있는 권한은 생기지 않습니다.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {draft.map((m) => (
            <li key={m.email} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">{m.name}</span>
              <select
                className={`${selectClass} !w-28 shrink-0`}
                aria-label={`${m.name} 역할`}
                value={m.role}
                onChange={(e) => setDraft((d) => d.map((x) => (x.email === m.email ? { ...x, role: e.target.value as CommitteeRole } : x)))}
              >
                {ROLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <Button variant="ghost" className="h-11 w-11 shrink-0 p-0" aria-label={`${m.name} 빼기`} onClick={() => setDraft((d) => d.filter((x) => x.email !== m.email))}>
                <X />
              </Button>
            </li>
          ))}
          {draft.length === 0 && <li className="text-sm text-slate-600">아직 위원이 없습니다. 아래에서 교직원을 찾아 넣어 주세요.</li>}
        </ul>
        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input className="h-11" style={{ paddingLeft: 36 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="교직원 이름" aria-label="교직원 검색" autoComplete="off" />
          </div>
          {results.length > 0 && (
            <ul className="max-h-48 overflow-y-auto overscroll-contain rounded-lg border border-slate-200">
              {results.map((s) => (
                <li key={s.email}>
                  <button
                    type="button"
                    className="min-h-[44px] w-full px-3 text-left text-sm hover:bg-blue-50"
                    onClick={() => {
                      setDraft((d) => [...d, { ...s, role: d.length ? '위원' : '위원장' }]);
                      setQ('');
                    }}
                  >
                    {s.name} <span className="text-xs text-slate-500">{s.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {q.trim() && results.length === 0 && <p className="text-xs text-slate-600">찾는 교직원이 없습니다.</p>}
          {error && <p className="text-xs font-semibold text-destructive" role="alert">{error}</p>}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-11" disabled={busy} onClick={onClose}>취소</Button>
          <Button className="h-11" disabled={busy} onClick={save}>
            {busy && <Loader2 className="animate-spin" />}
            저장
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
