'use client';

import React, { useState } from 'react';
import { CalendarDays, Clock, Loader2, MapPin, Pencil, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  deleteStaffDevActivity,
  deleteStaffDevGroup,
  inviteStaffDevMembers,
  joinStaffDevGroup,
  removeStaffDevMember,
  saveStaffDevActivity,
} from '@/lib/services/staffDevelopmentService';
import { hasStaffDevFinance } from '@/lib/services/staffDevFinanceService';
import type { StaffDevActivity, StaffDevGroup } from '@/lib/types/staffDevelopment';
import { ActivitiesPanel } from './ActivitiesPanel';
import { BudgetSummary } from './BudgetSummary';
import { BudgetUsePanel } from './finance/BudgetUsePanel';
import { DuesPanel } from './finance/DuesPanel';
import { ActivityFormDialog } from './ActivityFormDialog';
import { InviteMembersDialog } from './InviteMembersDialog';
import { MembersPanel } from './MembersPanel';
import { KIND_META, STATUS_META, canManageGroup, formatPeriod } from './constants';

interface Props {
  group: StaffDevGroup | null;
  onOpenChange: (open: boolean) => void;
  me: { email: string; name: string; dept?: string; isAdmin?: boolean };
  onEdit: (group: StaffDevGroup) => void;
  /** 연수/자기계발 담당자 또는 관리자 — 활동비 배정 가능 */
  canAllocate: boolean;
  onAllocate: (group: StaffDevGroup) => void;
  /** 처음 열 탭 (메신저 바로가기 ?panel=dues) */
  initialPanel?: string | null;
}

type Confirm = { title: string; description: string; actionLabel: string; run: () => Promise<void> } | null;

export function GroupDetailDialog({ group, onOpenChange, me, onEdit, canAllocate, onAllocate, initialPanel }: Props) {
  const { toast } = useToast();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<StaffDevActivity | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);

  if (!group) return null;
  const meta = KIND_META[group.kind];
  const status = STATUS_META[group.status];
  const canManage = canManageGroup(group, me.email, me.isAdmin);
  const isMember = group.memberEmails.includes(me.email);
  const isLeader = group.leaderEmail === me.email;
  const showBudget = !!group.budget || canAllocate || canManage;
  const showDues = isMember || canManage;
  const tabCount = 2 + (showBudget ? 1 : 0) + (showDues ? 1 : 0);
  const full = group.capacity > 0 && group.members.length >= group.capacity;
  const period = formatPeriod(group);

  const fail = (e: unknown, title = '처리하지 못했습니다') =>
    toast({ variant: 'destructive', title, description: e instanceof Error ? e.message : '잠시 후 다시 시도해 주세요.' });

  const run = async (fn: () => Promise<void>, success: string) => {
    setBusy(true);
    try {
      await fn();
      toast({ title: success });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog open={!!group} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[92vh] w-[calc(100vw-1.5rem)] max-w-3xl flex-col overflow-hidden">
          <DialogHeader className="shrink-0 text-left">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={cn('whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-bold', status.className)}>
                {status.label}
              </span>
              <span className="whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                {meta.label} · {group.category}
              </span>
            </div>
            <DialogTitle className="break-keep pr-6 text-lg">{group.title}</DialogTitle>
            <DialogDescription className="text-slate-600">
              {meta.leaderLabel} {group.leaderName}
              {group.instructor ? ` · 강사/기관 ${group.instructor}` : ''}
              {group.kind === 'training' && group.requiredHours > 0 ? ` · 이수 기준 ${group.requiredHours}시간` : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
            <div className="grid gap-1.5 text-sm text-slate-700 sm:grid-cols-3">
              {group.schedule && (
                <span className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 shrink-0 text-slate-500" /> {group.schedule}
                </span>
              )}
              {period && (
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <CalendarDays className="h-4 w-4 shrink-0 text-slate-500" /> {period}
                </span>
              )}
              {group.location && (
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 shrink-0 text-slate-500" /> {group.location}
                </span>
              )}
            </div>
            {group.description && (
              <p className="whitespace-pre-wrap break-keep rounded-lg bg-slate-50 p-3 text-sm text-slate-800">{group.description}</p>
            )}
            {(group.budget || canAllocate) && (
              <BudgetSummary group={group} canAllocate={canAllocate} onAllocate={() => onAllocate(group)} />
            )}

            <div className="flex flex-wrap gap-2">
              {!isMember && group.status === 'recruiting' && (
                <Button className="h-11" disabled={busy || full} onClick={() => run(() => joinStaffDevGroup(group.id, me), '참여 신청이 완료되었습니다.')}>
                  {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  {full ? '정원 마감' : '참여 신청'}
                </Button>
              )}
              {isMember && !isLeader && (
                <Button
                  variant="outline"
                  className="h-11"
                  disabled={busy}
                  onClick={() =>
                    setConfirm({
                      title: '탈퇴할까요?',
                      description: `'${group.title}'에서 탈퇴합니다. 지금까지의 참석 기록은 활동 기록에 남습니다.`,
                      actionLabel: '탈퇴',
                      run: () => removeStaffDevMember(group.id, me.email),
                    })
                  }
                >
                  탈퇴
                </Button>
              )}
              {canManage && (
                <>
                  <Button variant="outline" className="h-11" onClick={() => onEdit(group)}>
                    <Pencil className="mr-1.5 h-4 w-4" /> 정보 수정
                  </Button>
                  <Button
                    variant="outline"
                    className="h-11 text-destructive hover:text-destructive"
                    onClick={() =>
                      setConfirm({
                        title: `${meta.label}을(를) 삭제할까요?`,
                        description: `'${group.title}'의 회원 명단과 활동 기록이 모두 삭제되며 되돌릴 수 없습니다.`,
                        actionLabel: '삭제',
                        run: async () => {
                          if (await hasStaffDevFinance(group.id)) {
                            throw new Error('활동비 사용이나 회비 기록이 있어 삭제할 수 없습니다. [정보 수정]에서 상태를 종료로 바꿔 주세요.');
                          }
                          await deleteStaffDevGroup(group.id);
                          onOpenChange(false);
                        },
                      })
                    }
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" /> 삭제
                  </Button>
                </>
              )}
            </div>

            <Tabs
              defaultValue={(initialPanel === 'dues' && showDues) || (initialPanel === 'budget' && showBudget) ? initialPanel : 'activities'}
              className="flex flex-col gap-3"
            >
              <TabsList
                className={cn('grid h-11 w-full', tabCount === 4 ? 'grid-cols-4 sm:w-[560px]' : tabCount === 3 ? 'grid-cols-3 sm:w-[440px]' : 'grid-cols-2 sm:w-80')}
              >
                <TabsTrigger value="activities" className="h-9 px-1 font-bold">
                  <span className={cn(tabCount === 4 && 'hidden sm:inline')}>{meta.activityLabel}&nbsp;</span>기록 ({group.activities.length})
                </TabsTrigger>
                <TabsTrigger value="members" className="h-9 px-1 font-bold">
                  회원 ({group.members.length})
                </TabsTrigger>
                {showBudget && (
                  <TabsTrigger value="budget" className="h-9 px-1 font-bold">
                    활동비
                  </TabsTrigger>
                )}
                {showDues && (
                  <TabsTrigger value="dues" className="h-9 px-1 font-bold">
                    회비
                  </TabsTrigger>
                )}
              </TabsList>
              {showBudget && (
                <TabsContent value="budget" className="m-0 data-[state=inactive]:hidden">
                  <BudgetUsePanel group={group} me={me} />
                </TabsContent>
              )}
              {showDues && (
                <TabsContent value="dues" className="m-0 data-[state=inactive]:hidden">
                  <DuesPanel group={group} me={me} />
                </TabsContent>
              )}
              <TabsContent value="activities" className="m-0 data-[state=inactive]:hidden">
                <ActivitiesPanel
                  group={group}
                  canManage={canManage}
                  myEmail={me.email}
                  onAdd={() => {
                    setEditingActivity(null);
                    setActivityOpen(true);
                  }}
                  onEdit={(a) => {
                    setEditingActivity(a);
                    setActivityOpen(true);
                  }}
                  onDelete={(a) =>
                    setConfirm({
                      title: '기록을 삭제할까요?',
                      description: `${a.date} '${a.title}' 기록과 참석 시간이 삭제됩니다.`,
                      actionLabel: '삭제',
                      run: () => deleteStaffDevActivity(group.id, a.id),
                    })
                  }
                />
              </TabsContent>
              <TabsContent value="members" className="m-0 data-[state=inactive]:hidden">
                <MembersPanel
                  group={group}
                  canManage={canManage}
                  onInvite={() => setInviteOpen(true)}
                  onRemove={(email, name) =>
                    setConfirm({
                      title: `${name} 선생님을 제외할까요?`,
                      description: '회원 명단에서 제외합니다. 참석 기록은 활동 기록에 남습니다.',
                      actionLabel: '제외',
                      run: () => removeStaffDevMember(group.id, email),
                    })
                  }
                />
              </TabsContent>
            </Tabs>
          </div>
        </DialogContent>
      </Dialog>

      <InviteMembersDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        group={group}
        onInvite={async (invitees) => {
          try {
            const n = await inviteStaffDevMembers(group, invitees, me, meta.label);
            toast({ title: `${n}명을 회원으로 추가했습니다.`, description: 'KIS 메신저로 알림을 보냈습니다.' });
          } catch (e) {
            fail(e, '회원을 추가하지 못했습니다');
            throw e;
          }
        }}
      />

      <ActivityFormDialog
        open={activityOpen}
        onOpenChange={setActivityOpen}
        group={group}
        editing={editingActivity}
        myEmail={me.email}
        onSubmit={async (activity) => {
          try {
            await saveStaffDevActivity(group.id, activity);
            toast({ title: '기록을 저장했습니다.' });
          } catch (e) {
            fail(e, '기록을 저장하지 못했습니다');
            throw e;
          }
        }}
      />

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && !busy && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription className="break-keep">{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11" disabled={busy}>
              취소
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={busy}
              onClick={async (e) => {
                e.preventDefault();
                if (!confirm) return;
                await run(confirm.run, `${confirm.actionLabel} 완료`);
                setConfirm(null);
              }}
            >
              {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {confirm?.actionLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
