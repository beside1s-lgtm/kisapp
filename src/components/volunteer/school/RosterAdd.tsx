'use client';

import React, { useMemo, useState } from 'react';
import { ClipboardPaste, Loader2, Search, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { matchPastedNames, type RosterCandidate } from '@/lib/volunteer/schoolRoster';

const label = (c: RosterCandidate) => `${c.grade}-${c.classNum}${c.studentNum ? ` ${c.studentNum}번` : ''} ${c.name}`;

/** 명단에 학생 추가 — 이름 검색 또는 여러 명 붙여넣기 */
export function RosterAdd({
  candidates,
  exclude,
  busy,
  isPast,
  onAdd,
  excel,
}: {
  candidates: RosterCandidate[];
  exclude: Set<string>;
  busy: boolean;
  isPast: boolean;
  /** 저장에 성공하면 true */
  onAdd: (list: RosterCandidate[]) => Promise<boolean>;
  /** 엑셀 양식·올리기 버튼 */
  excel?: React.ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [text, setText] = useState('');
  const q = query.replace(/\s+/g, '').toLowerCase();
  const hits = useMemo(
    () => (q ? candidates.filter((c) => !exclude.has(c.id) && `${c.grade}-${c.classNum}${c.name}`.replace(/\s+/g, '').toLowerCase().includes(q)).slice(0, 12) : []),
    [q, candidates, exclude]
  );
  const pasted = useMemo(() => matchPastedNames(text, candidates), [text, candidates]);
  const fresh = pasted.matched.filter((c) => !exclude.has(c.id));

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="추가할 학생 찾기"
            placeholder="학생 이름 또는 6-2로 찾기"
            className="h-11 w-full rounded-md border border-slate-300 bg-white pl-9 pr-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <Button variant="outline" className="h-11" aria-expanded={pasteOpen} onClick={() => setPasteOpen(!pasteOpen)}>
          <ClipboardPaste className="mr-1.5 h-4 w-4" />
          여러 명 붙여넣기
        </Button>
        {excel}
      </div>
      {isPast && <p className="text-xs text-slate-600">지난 학년도 명단도 학생의 지금 학년·반으로 찾습니다. 기록에는 그해 학년으로 남습니다.</p>}

      {q && (
        <div className="flex flex-wrap gap-1.5">
          {hits.length === 0 && <span className="py-2 text-sm text-slate-600">추가할 학생을 찾지 못했습니다.</span>}
          {hits.map((c) => (
            <Button key={c.id} variant="outline" className="h-11 bg-white" disabled={busy} onClick={() => onAdd([c])}>
              <UserPlus className="mr-1.5 h-4 w-4 text-primary" />
              {label(c)}
            </Button>
          ))}
        </div>
      )}

      {pasteOpen && (
        <div className="space-y-2">
          <label className="block space-y-1">
            <span className="block text-xs font-bold text-slate-700">명단 붙여넣기 (한 줄에 한 명: 학년 반 번호 이름)</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder={'6 1 3 홍길동\n5 2 11 김철수'}
              className="w-full rounded-md border border-slate-300 bg-white p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          {pasted.failed.length > 0 && (
            <ul className="space-y-0.5 text-xs font-semibold text-destructive" role="alert">
              {pasted.failed.map((f, i) => (
                <li key={i}>「{f.line}」 {f.reason}</li>
              ))}
            </ul>
          )}
          <Button className="h-11" disabled={busy || fresh.length === 0} onClick={async () => (await onAdd(fresh)) && setText(pasted.failed.map((f) => f.line).join('\n'))}>
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <UserPlus className="mr-1.5 h-4 w-4" />}
            찾은 {fresh.length}명 등록
          </Button>
        </div>
      )}
    </div>
  );
}
