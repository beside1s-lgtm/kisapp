'use client';

import React, { useState } from 'react';
import { format } from 'date-fns';
import { Bell, BellRing, ChevronDown, Loader2, Pencil, QrCode, Send, Trash2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import type { StaffDevGroup } from '@/lib/types/staffDevelopment';
import type { StaffDevDuesRound, StaffDevDuesStatus } from '@/lib/types/staffDevFinance';

const PAYER_STATUS: Record<StaffDevDuesStatus, { label: string; className: string }> = {
  paid: { label: '납부', className: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  unpaid: { label: '미납', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
  exempt: { label: '면제', className: 'border-slate-300 bg-slate-100 text-slate-700' },
};

const Badge = ({ status }: { status: StaffDevDuesStatus }) => (
  <span className={cn('whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-bold', PAYER_STATUS[status].className)}>{PAYER_STATUS[status].label}</span>
);

const when = (ms?: number) => (ms ? format(new Date(ms), 'M/d HH:mm') : '');

/** 회비 걷기 1회 — 회원은 본인 납부 상태, 운영자는 전체 명단과 알림·독촉 */
export function DuesRoundCard({ round, group, canManage, myEmail, onStatus, onPay, onTest, onNotice, onRemind, onAddMembers, onEdit, onDelete }: {
  round: StaffDevDuesRound;
  group: StaffDevGroup;
  canManage: boolean;
  myEmail: string;
  onStatus: (email: string, status: StaffDevDuesStatus) => Promise<void>;
  /** 입금 QR이 등록된 회비만 */
  onPay?: () => void;
  /** 본인에게만 시험 발송 */
  onTest: () => Promise<void>;
  onNotice: () => void;
  onRemind: () => void;
  onAddMembers: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busyEmail, setBusyEmail] = useState('');
  const [testing, setTesting] = useState(false);
  const paid = round.payers.filter((p) => p.status === 'paid').length;
  const unpaid = round.payers.filter((p) => p.status === 'unpaid');
  const target = paid + unpaid.length;
  const mine = round.payers.find((p) => p.email === myEmail);
  const overdue = !!round.dueDate && unpaid.length > 0 && round.dueDate < format(new Date(), 'yyyy-MM-dd');
  const newcomers = group.members.filter((m) => !round.payers.some((p) => p.email === m.email)).length;
  const canMessage = unpaid.some((p) => p.email !== myEmail);

  const change = async (email: string, status: StaffDevDuesStatus) => {
    setBusyEmail(email);
    try {
      await onStatus(email, status);
    } finally {
      setBusyEmail('');
    }
  };

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-keep text-sm font-bold text-slate-900">{round.title}</p>
          <p className="text-xs text-slate-700 tabular-nums">
            1인당 {formatMoney(round.amount, round.currency)}
            {round.dueDate && <span className={cn('inline-block whitespace-nowrap', overdue && 'font-bold text-destructive')}>&nbsp;· 기한 {round.dueDate}{overdue ? ' (지남)' : ''}</span>}
          </p>
          {round.account && <p className="break-all text-xs text-slate-700">납부 방법: {round.account}</p>}
          {round.note && <p className="whitespace-pre-wrap break-keep text-xs text-slate-700">{round.note}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="whitespace-nowrap text-sm font-black tabular-nums text-slate-900">{paid} / {target}명 납부</p>
          <p className="whitespace-nowrap text-xs tabular-nums text-slate-600">{formatMoney(round.amount * paid, round.currency)}</p>
        </div>
      </div>

      {mine && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs text-slate-700">
            내 회비 <Badge status={mine.status} /> {mine.paidAt && `${mine.paidAt} 확인`}
          </p>
          {mine.status === 'unpaid' && onPay && (
            <Button size="sm" className="h-11" onClick={onPay}><QrCode className="mr-1.5 h-4 w-4" /> 입금하기</Button>
          )}
        </div>
      )}

      {canManage && (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="outline" size="sm" className="h-11" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              납부 명단 <ChevronDown className={cn('ml-1 h-4 w-4 transition-transform', open && 'rotate-180')} />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-11"
              disabled={testing}
              onClick={async () => {
                setTesting(true);
                await onTest().finally(() => setTesting(false));
              }}
            >
              {testing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />} 나에게 시험 보내기
            </Button>
            {canMessage && (
              <>
                <Button variant="outline" size="sm" className="h-11" onClick={onNotice}>
                  <Bell className="mr-1.5 h-4 w-4" /> 납부 알림
                </Button>
                <Button variant="destructive" size="sm" className="h-11" onClick={onRemind}>
                  <BellRing className="mr-1.5 h-4 w-4" /> 미납 독촉 ({unpaid.filter((p) => p.email !== myEmail).length}명)
                </Button>
              </>
            )}
            {newcomers > 0 && (
              <Button variant="outline" size="sm" className="h-11" onClick={onAddMembers}>
                <UserPlus className="mr-1.5 h-4 w-4" /> 새 회원 {newcomers}명 추가
              </Button>
            )}
            <span className="ml-auto flex">
              <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`${round.title} 수정`} onClick={onEdit}><Pencil className="h-4 w-4" /></Button>
              {paid === 0 && (
                <Button variant="ghost" size="icon" className="h-11 w-11 text-slate-600 hover:text-destructive" aria-label={`${round.title} 삭제`} onClick={onDelete}><Trash2 className="h-4 w-4" /></Button>
              )}
            </span>
          </div>
          {(round.lastNoticeAt || round.lastRemindAt) && (
            <p className="text-xs text-slate-600">
              {[round.lastNoticeAt && `알림 ${when(round.lastNoticeAt)}`, round.lastRemindAt && `독촉 ${round.remindCount || 1}회, 마지막 ${when(round.lastRemindAt)}`].filter(Boolean).join(' · ')}
            </p>
          )}
          {open && (
            <ul className="divide-y rounded-lg border">
              {round.payers.map((p) => (
                <li key={p.email} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
                    <span className="font-medium text-slate-900">{p.name}</span>
                    <Badge status={p.status} />
                    {p.paidAt && <span className="whitespace-nowrap text-xs text-slate-600">{p.paidAt}</span>}
                    {!group.memberEmails.includes(p.email) && <span className="whitespace-nowrap text-xs text-slate-600">(탈퇴)</span>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {busyEmail === p.email && <Loader2 className="h-4 w-4 animate-spin text-slate-500" />}
                    {p.status === 'unpaid' ? (
                      <>
                        <Button variant="ghost" size="sm" className="h-11 px-2" disabled={!!busyEmail} onClick={() => change(p.email, 'exempt')}>면제</Button>
                        <Button size="sm" className="h-11" disabled={!!busyEmail} onClick={() => change(p.email, 'paid')}>납부 확인</Button>
                      </>
                    ) : (
                      <Button variant="ghost" size="sm" className="h-11" disabled={!!busyEmail} onClick={() => change(p.email, 'unpaid')}>되돌리기</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
