'use client';

import React, { useState } from 'react';
import { BellRing, FileText, Loader2, Pencil, Plus, Printer, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { meetingDraft, type ApprovalDraft } from '@/lib/student-guidance/drafts';
import { koreanDate, measureText, studentLabel } from '@/lib/student-guidance/logic';
import { minutesDoc } from '@/lib/student-guidance/printHtml';
import type { CommitteeMember, GuidanceCase, GuidanceMeeting, MeetingInput } from '@/lib/student-guidance/types';
import { CommitteeMembersDialog } from './CommitteeMembersDialog';
import { MeetingDialog } from './MeetingDialog';
import { Pill } from './fields';

const STATUS = {
  planned: { label: '예정', className: 'bg-amber-100 text-amber-900 border-amber-300' },
  held: { label: '개최 완료', className: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  cancelled: { label: '취소', className: 'bg-white text-slate-500 border-slate-300' },
} as const;

/** 선도위원회 — 위원 구성, 회의 계획·소집 알림, 회의록 */
export function CommitteePanel({
  year,
  members,
  meetings,
  cases,
  staff,
  onSaveMembers,
  onSaveMeeting,
  onNotify,
  onDraft,
  onPrint,
}: {
  year: number;
  members: CommitteeMember[];
  meetings: GuidanceMeeting[];
  cases: GuidanceCase[];
  staff: { name: string; email: string }[];
  onSaveMembers: (members: CommitteeMember[]) => Promise<boolean>;
  onSaveMeeting: (id: string | null, input: MeetingInput, caseIds: string[], linkedIds: string[]) => Promise<boolean>;
  onNotify: (m: GuidanceMeeting) => Promise<void>;
  onDraft: (draft: ApprovalDraft) => void;
  onPrint: (doc: { html: string }) => void;
}) {
  const [membersOpen, setMembersOpen] = useState(false);
  const [editing, setEditing] = useState<GuidanceMeeting | 'new' | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const nextRound = meetings.filter((m) => m.status !== 'cancelled').reduce((n, m) => Math.max(n, m.round), 0) + 1;

  const notify = async (m: GuidanceMeeting) => {
    setSending(m.id);
    await onNotify(m);
    setSending(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <Users className="h-5 w-5 shrink-0 text-primary" />
        <p className="min-w-0 flex-1 text-sm text-slate-800 break-keep">
          <b>위원 {members.length}명</b>
          {members.length > 0 && <span className="text-slate-600"> · {members.map((m) => `${m.name}(${m.role})`).join(', ')}</span>}
        </p>
        <Button variant="outline" className="h-11 shrink-0" onClick={() => setMembersOpen(true)}>위원 구성</Button>
        <Button className="h-11 shrink-0" onClick={() => setEditing('new')}>
          <Plus /> 회의 만들기
        </Button>
      </div>

      {meetings.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-700 break-keep">{year}학년도 선도위원회 회의가 없습니다.</p>
      ) : (
        <ul className="space-y-3">
          {meetings.map((m) => {
            const linked = cases.filter((c) => c.meetingId === m.id);
            const st = STATUS[m.status];
            return (
              <li key={m.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 sm:text-base">제{m.round}회 선도위원회</h3>
                  <Pill className={st.className}>{st.label}</Pill>
                  <span className="text-sm text-slate-700 break-keep">{koreanDate(m.date)} {m.time} · {m.place}</span>
                </div>
                {linked.length > 0 && (
                  <ul className="space-y-1 text-sm text-slate-700">
                    {linked.map((c) => (
                      <li key={c.id} className="break-keep">
                        {studentLabel(c)} <span className="font-semibold text-slate-900">{measureText(c) || '조치 미정'}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {m.agenda && <p className="whitespace-pre-line text-sm text-slate-600 break-keep">{m.agenda}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" className="h-11" onClick={() => setEditing(m)}>
                    <Pencil /> {m.status === 'planned' ? '수정·회의 기록' : '수정'}
                  </Button>
                  {m.status === 'planned' && (
                    <>
                      <Button variant="outline" className="h-11" onClick={() => onDraft(meetingDraft(m, linked))}>
                        <FileText /> 개최 계획 기안
                      </Button>
                      <Button variant="outline" className="h-11" disabled={!members.length || sending === m.id} onClick={() => notify(m)}>
                        {sending === m.id ? <Loader2 className="animate-spin" /> : <BellRing />} {m.noticeSentAt ? '소집 알림 다시 보내기' : '위원 소집 알림'}
                      </Button>
                    </>
                  )}
                  {m.status === 'held' && (
                    <Button variant="outline" className="h-11" onClick={() => onPrint(minutesDoc(m, linked, members))}>
                      <Printer /> 회의록 출력
                    </Button>
                  )}
                  {m.noticeSentAt && <span className="text-xs text-slate-600">{new Date(m.noticeSentAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })} 알림 보냄</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {membersOpen && <CommitteeMembersDialog year={year} members={members} staff={staff} onClose={() => setMembersOpen(false)} onSave={onSaveMembers} />}
      {editing && (
        <MeetingDialog
          key={editing === 'new' ? 'new' : editing.id}
          meeting={editing === 'new' ? null : editing}
          nextRound={nextRound}
          members={members}
          cases={cases}
          onClose={() => setEditing(null)}
          onSave={onSaveMeeting}
        />
      )}
    </div>
  );
}
