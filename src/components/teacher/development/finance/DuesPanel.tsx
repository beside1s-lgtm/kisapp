'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { format } from 'date-fns';
import { HandCoins, NotebookPen, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import {
  addNewMembersToDues,
  computeDuesTotals,
  createStaffDevDuesRound,
  deleteStaffDevDuesEntry,
  deleteStaffDevDuesRound,
  saveStaffDevDuesEntry,
  sendStaffDevDuesMessage,
  setStaffDevDuesStatus,
  updateStaffDevDuesRound,
} from '@/lib/services/staffDevFinanceService';
import type { StaffDevGroup } from '@/lib/types/staffDevelopment';
import type { StaffDevDuesEntry, StaffDevDuesRound } from '@/lib/types/staffDevFinance';
import { KIND_META, canManageGroup } from '../constants';
import { DuesPayDialog } from './DuesPayDialog';
import { DuesRoundCard } from './DuesRoundCard';
import { DuesRoundFormDialog } from './DuesRoundFormDialog';
import { ConfirmDialog, MoneyStats, PanelState, PhotoLinks, errorText, type FinanceConfirm } from './FinanceBits';
import { SpendFormDialog } from './SpendFormDialog';
import { useDues } from './useFinance';

/** 회비 — 납부 현황·사용 내역·잔액 (활동비와 별도, 검수조서 없음) */
export function DuesPanel({ group, me }: { group: StaffDevGroup; me: { email: string; name: string; isAdmin?: boolean } }) {
  const { toast } = useToast();
  const { rounds, entries, loading, error } = useDues(group.id);
  const [roundForm, setRoundForm] = useState<{ editing: StaffDevDuesRound | null } | null>(null);
  const [entryForm, setEntryForm] = useState<{ editing: StaffDevDuesEntry | null } | null>(null);
  const [confirm, setConfirm] = useState<FinanceConfirm>(null);
  const [busy, setBusy] = useState(false);
  const [payId, setPayId] = useState<string | null>(null);

  // 메신저의 [입금하기]로 들어오면 그 회비의 입금 창을 한 번 연다
  const params = useSearchParams();
  const linkedPayId = params.get('id') === group.id ? params.get('pay') : null;
  const isTestLink = params.get('test') === '1'; // [나에게 시험 보내기]로 받은 팝업
  const payOpened = useRef(false);
  useEffect(() => {
    if (!linkedPayId || loading || payOpened.current) return;
    payOpened.current = true;
    const r = rounds.find((x) => x.id === linkedPayId);
    if (r?.payQr && (isTestLink || r.payers.some((p) => p.email === me.email && p.status === 'unpaid'))) setPayId(r.id);
  }, [linkedPayId, isTestLink, loading, rounds, me.email]);

  const canManage = canManageGroup(group, me.email, me.isAdmin);
  const kindLabel = KIND_META[group.kind].label;
  const totals = computeDuesTotals(rounds, entries);
  const fail = (e: unknown, title = '처리하지 못했습니다') => toast({ variant: 'destructive', title, description: errorText(e) });

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await confirm.run();
      setConfirm(null);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const askMessage = (round: StaffDevDuesRound, kind: 'notice' | 'remind') => {
    const n = round.payers.filter((p) => p.status === 'unpaid' && p.email !== me.email).length;
    setConfirm({
      title: kind === 'notice' ? '납부 알림을 보낼까요?' : '미납 회원에게 독촉할까요?',
      description: `'${round.title}'을(를) 아직 내지 않은 ${n}명에게 KIS 메신저 팝업을 보냅니다.`,
      actionLabel: kind === 'notice' ? '알림 보내기' : '독촉 보내기',
      run: async () => {
        const sent = await sendStaffDevDuesMessage(group, round, kind, me, kindLabel);
        toast({ title: sent > 0 ? `${sent}명에게 보냈습니다.` : '보낼 미납 회원이 없습니다.' });
      },
    });
  };

  const sendTest = async (round: StaffDevDuesRound) => {
    try {
      await sendStaffDevDuesMessage(group, round, 'test', me, kindLabel);
      toast({ title: '나에게 시험 알림을 보냈습니다.', description: '회원에게는 보내지 않았습니다. KIS 메신저를 확인해 주세요.' });
    } catch (e) {
      fail(e, '시험 알림을 보내지 못했습니다');
    }
  };

  if (loading || error) return <PanelState loading={loading} error={error} />;

  return (
    <div className="space-y-4">
      {totals.map((t) => (
        <MoneyStats
          key={t.currency}
          items={[
            { label: t.income > 0 ? '걷은 회비 + 기타 수입' : '걷은 회비', value: formatMoney(t.collected + t.income, t.currency) },
            { label: '사용액', value: formatMoney(t.spent, t.currency) },
            { label: '남은 회비', value: formatMoney(t.balance, t.currency), danger: t.balance < 0 },
          ]}
        />
      ))}

      {canManage && (
        <div className="flex flex-wrap gap-2">
          <Button className="h-11" onClick={() => setRoundForm({ editing: null })}>
            <HandCoins className="mr-1.5 h-4 w-4" /> 회비 걷기
          </Button>
          <Button variant="outline" className="h-11" onClick={() => setEntryForm({ editing: null })}>
            <NotebookPen className="mr-1.5 h-4 w-4" /> 사용·수입 기록
          </Button>
        </div>
      )}

      <section className="space-y-2">
        <h3 className="text-sm font-bold text-slate-900">납부 현황</h3>
        {rounds.length === 0 ? (
          <p className="rounded-lg border border-dashed py-6 text-center text-sm text-slate-600">걷은 회비가 없습니다.</p>
        ) : (
          rounds.map((r) => (
            <DuesRoundCard
              key={r.id}
              round={r}
              group={group}
              canManage={canManage}
              myEmail={me.email}
              onStatus={(email, status) =>
                setStaffDevDuesStatus(group.id, r.id, email, status, format(new Date(), 'yyyy-MM-dd')).catch((e) => {
                  fail(e);
                })
              }
              onPay={r.payQr ? () => setPayId(r.id) : undefined}
              onTest={() => sendTest(r)}
              onNotice={() => askMessage(r, 'notice')}
              onRemind={() => askMessage(r, 'remind')}
              onAddMembers={() => addNewMembersToDues(group, r.id).then(() => { toast({ title: '새 회원을 납부 대상에 추가했습니다.' }); }).catch((e) => fail(e))}
              onEdit={() => setRoundForm({ editing: r })}
              onDelete={() =>
                setConfirm({ title: '회비를 삭제할까요?', description: `'${r.title}'의 납부 명단이 삭제됩니다.`, actionLabel: '삭제', danger: true, run: () => deleteStaffDevDuesRound(group.id, r.id) })
              }
            />
          ))
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-bold text-slate-900">사용 내역</h3>
        {entries.length === 0 ? (
          <p className="rounded-lg border border-dashed py-6 text-center text-sm text-slate-600">사용한 내역이 없습니다.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {entries.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="break-keep text-sm font-semibold text-slate-900">{e.title}</p>
                  <p className="text-xs text-slate-600">{[e.date, e.vendor, e.createdByName].filter(Boolean).join(' · ')}</p>
                  {e.memo && <p className="mt-0.5 whitespace-pre-wrap break-keep text-xs text-slate-700">{e.memo}</p>}
                  <PhotoLinks photos={e.photos} />
                </div>
                <div className="shrink-0 text-right">
                  <p className={cn('whitespace-nowrap text-sm font-black tabular-nums', e.type === 'income' ? 'text-primary' : 'text-slate-900')}>
                    {e.type === 'income' ? '+' : '-'}{formatMoney(e.amount, e.currency)}
                  </p>
                  {canManage && (
                    <div className="flex justify-end">
                      <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`${e.title} 수정`} onClick={() => setEntryForm({ editing: e })}><Pencil className="h-4 w-4" /></Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 text-slate-600 hover:text-destructive"
                        aria-label={`${e.title} 삭제`}
                        onClick={() => setConfirm({ title: '기록을 삭제할까요?', description: `'${e.title}' 기록이 삭제되고 잔액이 다시 계산됩니다.`, actionLabel: '삭제', danger: true, run: () => deleteStaffDevDuesEntry(group.id, e.id) })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <DuesPayDialog round={rounds.find((r) => r.id === payId) || null} onClose={() => setPayId(null)} />
      <DuesRoundFormDialog
        open={!!roundForm}
        onOpenChange={(o) => !o && setRoundForm(null)}
        editing={roundForm?.editing || null}
        memberCount={group.members.length}
        lastRound={rounds[0]}
        onSubmit={async (input, notify) => {
          if (roundForm?.editing) {
            await updateStaffDevDuesRound(group.id, roundForm.editing.id, input);
            toast({ title: '회비를 수정했습니다.' });
            return;
          }
          const round = await createStaffDevDuesRound(group, input, me);
          if (!notify) {
            toast({ title: '회비를 만들었습니다.' });
            return;
          }
          // 회비는 이미 저장됐으므로 발송 실패는 따로 알린다
          try {
            const sent = await sendStaffDevDuesMessage(group, round, 'notice', me, kindLabel);
            toast({ title: '회비를 만들었습니다.', description: sent > 0 ? `${sent}명에게 납부 알림을 보냈습니다.` : '알림을 받을 다른 회원이 없습니다.' });
          } catch (e) {
            fail(e, '회비는 만들었지만 알림을 보내지 못했습니다');
          }
        }}
      />
      <SpendFormDialog
        open={!!entryForm}
        onOpenChange={(o) => !o && setEntryForm(null)}
        mode="dues"
        currency={rounds[0]?.currency || entries[0]?.currency || 'VND'}
        editing={entryForm?.editing || null}
        onSubmit={async (v) => {
          await saveStaffDevDuesEntry(
            group.id,
            { type: v.type, date: v.date, title: v.title, vendor: v.type === 'income' ? '' : v.vendor, amount: v.amount, currency: v.currency, photos: v.photos, memo: v.memo },
            me,
            entryForm?.editing?.id
          );
          toast({ title: '회비 장부에 기록했습니다.' });
        }}
      />
      <ConfirmDialog confirm={confirm} busy={busy} onClose={() => setConfirm(null)} onRun={runConfirm} />
    </div>
  );
}
