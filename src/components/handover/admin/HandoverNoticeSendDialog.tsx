'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { BellRing, Send, Loader2, AlertCircle, Search, PenLine, UserCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { UserProfile } from '@/lib/types';
import { getHandoverDeadlineInfo } from '@/lib/handover/handoverDeadline';
import {
  getPendingSuccessorConfirmations,
  sendSuccessorConfirmReminder,
  type PendingSuccessorConfirmation,
} from '@/lib/services/handoverService';
import {
  getFixtureNoticeCandidates,
  triggerCombinedHandoverNotice,
  getPendingFixtureSuccessorConfirmations,
  sendFixtureSuccessorConfirmReminder,
  type FixtureNoticeCandidate,
  type PendingFixtureSuccessorConfirmation,
} from '@/lib/services/fixtureHandoverNoticeService';
import { useTranslation } from '@/hooks/use-translation';
import i18n from '@/lib/i18n';

/**
 * 교무부장 학년 말 인수인계 팝업 발송 (업무 인수인계 HandoverAdminView · 비품 인수인계 FixtureHandoverMainTab 공용)
 * 어느 탭의 [팝업 발송]을 눌러도 같은 창: 업무 인수인계서 + 비품 인계서를 한 번에 요청한다.
 * - 종류: [작성 요청] 둘 중 하나라도 미제출인 교원 / [인수 확인 요청] 업무·비품 인계서를 받고 아직 확인하지 않은 인수자
 * - 수신자: [대상 전체] 또는 [직접 선택] (두 인계서를 모두 제출·확인한 사람은 선택 불가 — 절대 다시 보내지 않음)
 */
type NoticeKind = 'write' | 'successor';
type RecipientMode = 'all' | 'select';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  year: number;
  isLocked: boolean;
  currentUserProfile: UserProfile;
}

interface Candidate {
  email: string;
  name: string;
  sub: string;
  selectable: boolean;
  badge: string;
}

const done = (n: number) => (n > 0 ? i18n.t('c.handover.admin.HandoverNoticeSendDialog.1', { n }) : '미제출');

export function HandoverNoticeSendDialog({ open, onOpenChange, year, isLocked, currentUserProfile }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [kind, setKind] = useState<NoticeKind>('write');
  const [recipientMode, setRecipientMode] = useState<RecipientMode>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState(`[학년 말 인수인계] ${year}학년도 업무·비품 인수인계서 작성 요청`);
  const [message, setMessage] = useState(
    `${year}학년도 학년 말 인수인계를 진행합니다. 담당 업무의 인수인계서와 학급·특별실 비품 인계서를 함께 작성하여 기한 내 제출해 주시기 바랍니다.`
  );
  const [writers, setWriters] = useState<FixtureNoticeCandidate[] | null>(null);
  const [dutySuccessors, setDutySuccessors] = useState<PendingSuccessorConfirmation[] | null>(null);
  const [fixtureSuccessors, setFixtureSuccessors] = useState<PendingFixtureSuccessorConfirmation[] | null>(null);
  // 제출 기한 (선택) — 마감 하루 전부터 받은 사람의 메신저·웹 팝업이 깜빡이며 경고
  const [deadline, setDeadline] = useState('');
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const deadlineInfo = getHandoverDeadlineInfo(deadline);
  const [sending, setSending] = useState(false);
  const [selectError, setSelectError] = useState('');

  // 대상·제출 현황과 인수 확인 대기 인수자 목록은 창을 열 때마다 최신으로
  useEffect(() => {
    if (!open) return;
    setWriters(null);
    setDutySuccessors(null);
    setFixtureSuccessors(null);
    getFixtureNoticeCandidates(year).then(setWriters).catch(() => setWriters([]));
    getPendingSuccessorConfirmations(year).then(setDutySuccessors).catch(() => setDutySuccessors([]));
    getPendingFixtureSuccessorConfirmations(year).then(setFixtureSuccessors).catch(() => setFixtureSuccessors([]));
  }, [open, year]);

  const candidates: Candidate[] = useMemo(() => {
    if (kind === 'write') {
      return (writers || []).map(c => ({
        email: c.email,
        name: c.name,
        sub: [c.dept, c.role].filter(Boolean).join(' · '),
        // 배정 업무가 없는 교원은 업무 인수인계서 대상이 아니다 (비품 인계서만 요청 대상)
        selectable: (c.dutyRequired && !c.dutySubmitted) || !c.submitted,
        badge: t('c.handover.admin.HandoverNoticeSendDialog.4', {
          v: c.dutyRequired ? done(c.dutyCount) : '해당 없음',
          v2: done(c.fixtureCount),
        }),
      }));
    }
    const map = new Map<string, { email: string; name: string; duty: number; fixture: number; items: string[] }>();
    (dutySuccessors || []).forEach(s => {
      const cur = map.get(s.email) || { email: s.email, name: s.name, duty: 0, fixture: 0, items: [] };
      cur.duty += s.count;
      cur.items.push(...s.duties);
      map.set(s.email, cur);
    });
    (fixtureSuccessors || []).forEach(s => {
      const cur = map.get(s.email) || { email: s.email, name: s.name, duty: 0, fixture: 0, items: [] };
      cur.fixture += s.count;
      cur.items.push(...s.rooms);
      map.set(s.email, cur);
    });
    return Array.from(map.values())
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
      .map(s => ({
        email: s.email,
        name: s.name,
        sub: s.items.join(', '),
        selectable: true,
        badge: [s.duty ? t('c.handover.admin.HandoverNoticeSendDialog.5', { duty: s.duty }) : '', s.fixture ? t('c.handover.admin.HandoverNoticeSendDialog.6', { fixture: s.fixture }) : ''].filter(Boolean).join(' · ') + t('c.handover.admin.HandoverNoticeSendDialog.7'),
      }));
  }, [kind, writers, dutySuccessors, fixtureSuccessors]);
  const listLoading = kind === 'write' ? writers === null : dutySuccessors === null || fixtureSuccessors === null;

  const selectableEmails = useMemo(() => candidates.filter(c => c.selectable).map(c => c.email), [candidates]);

  // 종류·수신자 방식을 바꾸면 선택 초기화 (직접 선택은 빈 상태에서 시작)
  useEffect(() => {
    setSelected(new Set());
    setSelectError('');
  }, [kind, recipientMode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(c => `${c.name} ${c.email} ${c.sub}`.toLowerCase().includes(q));
  }, [candidates, search]);

  const toggle = (email: string) => {
    setSelectError('');
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email); else next.add(email);
      return next;
    });
  };

  const allCount = selectableEmails.length;
  const sendCount = recipientMode === 'all' ? allCount : selected.size;

  const handleSend = async () => {
    if (isLocked) return;
    if (recipientMode === 'select' && selected.size === 0) {
      setSelectError(t('c.handover.admin.HandoverNoticeSendDialog.8'));
      document.getElementById('handover-notice-search')?.focus();
      return;
    }
    setSending(true);
    try {
      if (kind === 'write') {
        const res = await triggerCombinedHandoverNotice(
          { title, message, year, deadline, recipientEmails: recipientMode === 'select' ? Array.from(selected) : [] },
          currentUserProfile
        );
        toast({
          title: t('c.handover.admin.HandoverNoticeSendDialog.9'),
          description: `미제출 ${res.messengerSent}명에게 업무·비품 인수인계서 작성 요청을 보냈습니다${res.skippedSubmitted ? t('c.handover.admin.HandoverNoticeSendDialog.10', { skippedSubmitted: res.skippedSubmitted }) : ''}. 받은 교원은 메신저 작성 창에서 탭을 골라 두 인계서를 작성할 수 있습니다.`,
        });
      } else {
        const targets = recipientMode === 'select' ? Array.from(selected) : selectableEmails;
        const [d, f] = await Promise.all([
          sendSuccessorConfirmReminder(targets, currentUserProfile, year),
          sendFixtureSuccessorConfirmReminder(targets, currentUserProfile, year),
        ]);
        toast({
          title: t('c.handover.admin.HandoverNoticeSendDialog.11'),
          description: t('c.handover.admin.HandoverNoticeSendDialog.12', { sent: d.sent, sent2: f.sent }),
        });
      }
      onOpenChange(false);
    } catch (err) {
      console.error('handover notice send error:', err);
      toast({ variant: 'destructive', title: t('c.handover.admin.HandoverNoticeSendDialog.13'), description: t('c.handover.admin.HandoverNoticeSendDialog.14') });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-5 bg-white border border-[#0E6EB8]/30 rounded-2xl shadow-xl max-h-[90vh] flex flex-col">
        <DialogHeader className="space-y-1.5 pb-2 border-b shrink-0">
          <div className="flex items-center gap-1.5">
            <BellRing className="w-4 h-4 text-[#0E6EB8]" />
            <Badge className="bg-[#0E6EB8] text-white font-bold text-xs">{t('p.field_trip_registry.7', { year })}</Badge>
          </div>
          <DialogTitle className="text-sm sm:text-base font-bold text-slate-900">{t('c.handover.admin.HandoverNoticeSendDialog.15')}</DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {t('c.handover.admin.HandoverNoticeSendDialog.16')}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-3 py-2 text-xs pr-1">
          {isLocked && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[#C30D23] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{t('c.handover.admin.HandoverNoticeSendDialog.17')}{' '} <strong>{t('c.handover.admin.HandoverNoticeSendDialog.19')}</strong> {' '}{t('c.handover.admin.HandoverNoticeSendDialog.18')}</span>
            </div>
          )}

          {/* 1. 종류 */}
          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.admin.HandoverNoticeSendDialog.20')}</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {([
                { v: 'write', icon: PenLine, label: t('c.handover.admin.HandoverNoticeSendDialog.21'), desc: t('c.handover.admin.HandoverNoticeSendDialog.22') },
                { v: 'successor', icon: UserCheck, label: t('c.handover.admin.HandoverNoticeSendDialog.23'), desc: t('c.handover.admin.HandoverNoticeSendDialog.24') },
              ] as const).map(o => (
                <button
                  key={o.v}
                  type="button"
                  onClick={() => setKind(o.v)}
                  className={cn(
                    'min-h-[44px] p-2 rounded-xl border text-left transition-colors',
                    kind === o.v ? 'border-[#0E6EB8] bg-[#0E6EB8]/5 ring-1 ring-[#0E6EB8]/30' : 'border-slate-200 hover:bg-slate-50'
                  )}
                >
                  <div className="flex items-center gap-1 font-bold text-slate-800"><o.icon className="w-3.5 h-3.5 text-[#0E6EB8]" />{o.label}</div>
                  <div className="text-[10px] text-slate-500 break-keep">{o.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* 2. 내용 (작성 요청만) */}
          {kind === 'write' && (
            <>
              <div className="space-y-1">
                <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.admin.HandoverNoticeSendDialog.25')}</Label>
                <Input value={title} onChange={e => setTitle(e.target.value)} className="h-8 text-xs bg-white border-slate-300 font-semibold" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.admin.HandoverNoticeSendDialog.26')}</Label>
                <Textarea value={message} onChange={e => setMessage(e.target.value)} rows={3} className="text-xs bg-white resize-none border-slate-300" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="handover-notice-deadline" className="text-[11px] font-bold text-slate-700">{t('c.handover.admin.HandoverNoticeSendDialog.27')}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="handover-notice-deadline"
                    type="date"
                    min={todayStr}
                    value={deadline}
                    onChange={e => setDeadline(e.target.value && e.target.value < todayStr ? todayStr : e.target.value)}
                    className="h-8 text-xs bg-white border-slate-300 w-40 shrink-0"
                  />
                  {deadline && (
                    <button type="button" onClick={() => setDeadline('')} className="h-8 px-2 rounded-md text-slate-500 font-bold hover:bg-slate-100 whitespace-nowrap">
                      {t('c.handover.admin.HandoverNoticeSendDialog.28')}
                    </button>
                  )}
                  {deadlineInfo && (
                    <span className={cn('text-[11px] font-bold whitespace-nowrap', deadlineInfo.urgent ? 'text-[#C30D23]' : 'text-slate-600')}>
                      {deadlineInfo.label}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 break-keep">
                  {t('c.handover.admin.HandoverNoticeSendDialog.29')}
                </p>
              </div>
            </>
          )}

          {/* 3. 수신자 */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-bold text-slate-700">
              {t('c.handover.admin.HandoverNoticeSendDialog.30')}{' '} <span className="text-[#C30D23]" aria-label={t('c.teacher.inspection.InspectionBasicSection.1')}>*</span>
            </Label>
            <div className="flex gap-1.5">
              {([
                { v: 'all', label: kind === 'write' ? t('c.handover.admin.HandoverNoticeSendDialog.31', { allCount }) : t('c.handover.admin.HandoverNoticeSendDialog.32', { allCount }) },
                { v: 'select', label: t('c.handover.admin.HandoverNoticeSendDialog.33') },
              ] as const).map(o => (
                <button
                  key={o.v}
                  type="button"
                  onClick={() => setRecipientMode(o.v)}
                  className={cn(
                    'min-h-[36px] px-3 rounded-lg border font-bold whitespace-nowrap',
                    recipientMode === o.v ? 'border-[#0E6EB8] bg-[#0E6EB8] text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>

            {recipientMode === 'select' && (
              <div className={cn('rounded-xl border bg-slate-50/60 p-2 space-y-1.5', selectError ? 'border-destructive' : 'border-slate-200')}>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                    <Input
                      id="handover-notice-search"
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder={t('c.handover.admin.HandoverNoticeSendDialog.34')}
                      aria-invalid={!!selectError}
                      className="h-8 pl-7 text-xs bg-white border-slate-300"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelectError(''); setSelected(new Set(filtered.filter(c => c.selectable).map(c => c.email))); }}
                    className="h-8 px-2 rounded-md border border-slate-300 bg-white font-bold text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    {search ? t('c.handover.admin.HandoverNoticeSendDialog.35') : t('select_all')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(new Set())}
                    className="h-8 px-2 rounded-md font-bold text-slate-500 hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    {t('c.teacher.homeroom.BusUnassignConfirmDialog.12')}
                  </button>
                </div>
                <div className="max-h-56 overflow-y-auto overscroll-contain space-y-0.5 pr-1">
                  {listLoading ? (
                    <div className="py-4 text-center text-slate-400 flex items-center justify-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" />{t('c.handover.admin.HandoverNoticeSendDialog.36')}</div>
                  ) : filtered.length === 0 ? (
                    <div className="py-4 text-center text-slate-400">
                      {kind === 'successor' ? t('c.handover.admin.HandoverNoticeSendDialog.37') : t('c.user_search.7')}
                    </div>
                  ) : (
                    filtered.map(c => (
                      <label
                        key={c.email}
                        className={cn(
                          'flex items-center gap-2 px-2 min-h-[36px] rounded-lg',
                          c.selectable ? 'cursor-pointer hover:bg-white' : 'opacity-50 cursor-not-allowed'
                        )}
                        title={c.selectable ? c.email : t('c.handover.admin.HandoverNoticeSendDialog.38')}
                      >
                        <input
                          type="checkbox"
                          disabled={!c.selectable}
                          checked={selected.has(c.email)}
                          onChange={() => toggle(c.email)}
                          className="w-4 h-4 accent-[#0E6EB8] shrink-0"
                        />
                        <span className="font-bold text-slate-800 whitespace-nowrap">{c.name}</span>
                        <span className="text-[10px] text-slate-500 truncate flex-1 min-w-0">{c.sub}</span>
                        <span className={cn(
                          'text-[10px] font-bold px-1.5 py-0.5 rounded-md whitespace-nowrap shrink-0',
                          c.selectable ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        )}>
                          {c.badge}
                        </span>
                      </label>
                    ))
                  )}
                </div>
                {selectError ? (
                  <p className="text-[11px] text-[#C30D23] font-semibold">{selectError}</p>
                ) : (
                  <p className="text-[11px] text-slate-500">{t('c.handover.admin.HandoverNoticeSendDialog.39', { size: selected.size })}</p>
                )}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="pt-2 border-t flex justify-end gap-2 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">
            {t('cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSend}
            disabled={sending || isLocked || (recipientMode === 'all' && allCount === 0)}
            className="h-8 text-xs font-bold bg-[#0E6EB8] hover:bg-[#1f5e94] text-white gap-1 disabled:opacity-50"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{kind === 'write' ? t('c.handover.admin.HandoverNoticeSendDialog.21') : t('c.handover.admin.HandoverNoticeSendDialog.23')} {t('c.handover.admin.HandoverNoticeSendDialog.40', { sendCount })}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
