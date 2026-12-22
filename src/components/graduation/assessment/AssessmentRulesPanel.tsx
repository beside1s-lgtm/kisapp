'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, LockOpen, Save, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import type { CommitteeMember } from '@/lib/graduation/assessment/permission';
import type { AssessmentRules, AssessmentYearDoc } from '@/lib/graduation/assessment/types';
import { AssessmentRulesEditor } from './AssessmentRulesEditor';

/** [규정·위원회] — 위원 명단, 회의 기록, 산정 마감일, 규정 확정 + 배점표 */
export function AssessmentRulesPanel({
  data,
  rules,
  committee,
  vietGroups,
  nameOf,
  canManage,
  defaultDeadline,
  onSaveRules,
  onSaveMeta,
  onConfirm,
  onUnlock,
}: {
  data: AssessmentYearDoc;
  rules: AssessmentRules;
  committee: CommitteeMember[];
  vietGroups: { id: string; name: string; studentIds: string[] }[];
  nameOf: (email: string) => string;
  canManage: boolean;
  defaultDeadline: string;
  onSaveRules: (rules: AssessmentRules) => Promise<void>;
  onSaveMeta: (patch: Pick<AssessmentYearDoc, 'meetingDate' | 'meetingNote' | 'deadline'>) => Promise<void>;
  onConfirm: () => Promise<void>;
  onUnlock: () => Promise<void>;
}) {
  const confirmed = data.rulesStatus === 'confirmed';
  const [meetingDate, setMeetingDate] = useState(data.meetingDate || '');
  const [meetingNote, setMeetingNote] = useState(data.meetingNote || '');
  const [deadline, setDeadline] = useState(data.deadline || defaultDeadline);
  const [busy, setBusy] = useState<'' | 'meta' | 'confirm' | 'unlock'>('');

  // 같은 사람이 직책(간사 등)과 담임 위원을 겸하면 한 칸으로 합쳐 표시: 「간사 박진성 (6-1)」
  const committeeChips = useMemo(() => {
    const chips: { role: CommitteeMember['role']; email: string; classNums: string[] }[] = [];
    committee.forEach((m) => {
      const same = chips.find((c) => c.email === m.email);
      if (same && m.role === '위원') {
        if (m.classNum) same.classNums.push(m.classNum);
        return;
      }
      chips.push({ role: m.role, email: m.email, classNums: m.classNum ? [m.classNum] : [] });
    });
    return chips;
  }, [committee]);

  useEffect(() => setMeetingDate(data.meetingDate || ''), [data.meetingDate]);
  useEffect(() => setMeetingNote(data.meetingNote || ''), [data.meetingNote]);
  useEffect(() => setDeadline(data.deadline || defaultDeadline), [data.deadline, defaultDeadline]);

  const run = async (key: typeof busy, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy('');
    }
  };

  const metaDirty =
    meetingDate !== (data.meetingDate || '') ||
    meetingNote !== (data.meetingNote || '') ||
    deadline !== (data.deadline || defaultDeadline);

  return (
    <div className="space-y-3">
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary shrink-0" />
            <h3 className="text-base font-bold text-slate-900">졸업사정위원회</h3>
            {confirmed ? (
              <Badge className="bg-primary text-white text-[11px] whitespace-nowrap">규정 확정</Badge>
            ) : (
              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 text-[11px] whitespace-nowrap">
                규정 협의 중
              </Badge>
            )}
          </div>
          {canManage &&
            (confirmed ? (
              <Button variant="outline" className="h-11" disabled={busy !== ''} onClick={() => run('unlock', onUnlock)}>
                {busy === 'unlock' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <LockOpen className="w-4 h-4 mr-1.5" />}
                확정 풀기
              </Button>
            ) : (
              <Button className="h-11" disabled={busy !== ''} onClick={() => run('confirm', onConfirm)}>
                {busy === 'confirm' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-1.5" />}
                위원회 의결 — 규정 확정
              </Button>
            ))}
        </div>
        {confirmed && data.confirmedAt && (
          <p className="text-xs text-slate-600">
            {data.confirmedAt.slice(0, 10)} 확정 ({nameOf(data.confirmedBy || '')}) — 11월 순위표는 이 배점표로 계산합니다.
          </p>
        )}

        <div className="flex flex-wrap gap-1.5">
          {committee.length === 0 && (
            <span className="text-xs text-slate-500">조직도에 교감·교무부장·6학년 부장·6학년 담임을 지정하면 위원이 자동으로 표시됩니다.</span>
          )}
          {committeeChips.map((m) => (
            <span
              key={`${m.role}-${m.email}`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs whitespace-nowrap"
            >
              <b className="text-slate-800">{m.role}</b>
              <span className="text-slate-700">
                {nameOf(m.email)}
                {m.classNums.length ? ` (${m.classNums.map((c) => `6-${c}`).join(', ')})` : ''}
              </span>
            </span>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-[auto_auto_1fr] sm:items-start">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            회의 일자
            <input
              type="date"
              value={meetingDate}
              disabled={!canManage}
              onChange={(e) => setMeetingDate(e.target.value)}
              className="h-11 rounded-md border border-slate-300 bg-white px-2 text-sm disabled:bg-slate-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            산정 마감일
            <input
              type="date"
              value={deadline}
              disabled={!canManage}
              onChange={(e) => setDeadline(e.target.value)}
              className="h-11 rounded-md border border-slate-300 bg-white px-2 text-sm disabled:bg-slate-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            회의 결과 기록 (비공개)
            <Textarea
              value={meetingNote}
              disabled={!canManage}
              onChange={(e) => setMeetingNote(e.target.value)}
              placeholder="예: 규정 원안 의결, 베트남어 레벨 점수 조정 등"
              className="min-h-[44px] text-sm"
            />
          </label>
        </div>
        {canManage && (
          <div className="flex justify-end">
            <Button
              variant="outline"
              className="h-11"
              disabled={!metaDirty || busy !== '' || !deadline}
              onClick={() => run('meta', () => onSaveMeta({ meetingDate, meetingNote, deadline }))}
            >
              {busy === 'meta' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}
              회의 기록·마감일 저장
            </Button>
          </div>
        )}
      </section>

      <AssessmentRulesEditor rules={rules} vietGroups={vietGroups} locked={confirmed || !canManage} onSave={onSaveRules} />
    </div>
  );
}
