'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { MasterStudent } from '@/lib/types/masterStudent';
import {
  formatTransferDday,
  getTransferDday,
  isRemovedFromRoster,
  todayYmd,
  TRANSFER_TYPE_LABEL,
} from '@/lib/services/studentTransferService';
import { updateTransferChecklistItem } from '@/lib/services/transferChecklistService';
import {
  getTransferChecklist,
  getTransferReadyProgress,
  getTransferStepDueDates,
} from '@/lib/students/transferChecklist';
import { TransferEvalGuide } from './TransferEvalGuide';
import { TransferReadyPanel } from './TransferReadyPanel';
import { TransferFormDownloadButton } from './TransferFormDownloadButton';
import { TransferPapsDownloadButton } from './TransferPapsDownloadButton';
import { TransferEvalRequestButton } from './TransferEvalRequestButton';
import { TransferHealthRecordDownload } from './TransferHealthRecordDownload';
import { TransferCancelButton } from './TransferCancelButton';
import { useTranslation } from '@/hooks/use-translation';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  students: MasterStudent[];
  userEmail?: string;
}

const keyOf = (s: MasterStudent) => s.studentId || s.id || '';

/**
 * 담임 전출 처리 체크리스트 팝업.
 * 학급의 전출 신청 학생별로 원서 → 생활기록부 → 건강기록부 → 인계 단계를 순서대로 안내하고,
 * 체크는 바로 저장한다. 전출 전 단계를 모두 마치면 [준비 완료 보내기]로 학적 담당자에게 알린다.
 */
export function TransferChecklistDialog({ open, onOpenChange, students, userEmail }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState('');
  /** 저장 중 낙관적 표시 (studentId:key → 값) */
  const [optimistic, setOptimistic] = useState<Record<string, boolean>>({});
  const [savingKey, setSavingKey] = useState('');

  useEffect(() => {
    if (!open) return;
    if (!students.some((s) => keyOf(s) === selectedId)) setSelectedId(keyOf(students[0] || ({} as MasterStudent)));
  }, [open, students, selectedId]);

  const student = useMemo(() => students.find((s) => keyOf(s) === selectedId) || students[0], [students, selectedId]);
  const sid = student ? keyOf(student) : '';

  const checkedMap = useMemo(() => {
    const base: Record<string, boolean> = { ...(student?.transferChecklist || {}) };
    Object.entries(optimistic).forEach(([k, v]) => {
      const [id, item] = k.split(':');
      if (id === sid) base[item] = v;
    });
    return base;
  }, [student, optimistic, sid]);

  // 서버 값이 따라오면 낙관적 표시를 지운다
  useEffect(() => {
    setOptimistic((prev) => {
      const next = { ...prev };
      let changed = false;
      Object.entries(prev).forEach(([k, v]) => {
        const [id, item] = k.split(':');
        const s = students.find((x) => keyOf(x) === id);
        if (s && (s.transferChecklist?.[item] === true) === v) {
          delete next[k];
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [students]);

  if (!student) return null;

  const type = student.transferType || 'transfer';
  // 전출 후 단계(NEIS 학적 확인)는 학적 담당자가 전학 처리를 마친 뒤 [전출 후 확인]에서 따로 보여 준다
  const groups = getTransferChecklist(type).filter((g) => !g.afterTransfer);
  const dday = getTransferDday(student);
  const removed = isRemovedFromRoster(student);
  const readyProgress = getTransferReadyProgress(type, checkedMap);
  const progress = readyProgress;
  const hasAfterStep = getTransferChecklist(type).some((g) => g.afterTransfer);
  const dueDates = getTransferStepDueDates(student);
  const today = todayYmd();
  const groupDone = (items: { key: string }[]) => items.every((i) => checkedMap[i.key] === true);
  /** 지금 할 단계: 전출 전 단계 중 처음으로 안 끝난 단계 */
  const currentStep = groups.findIndex((g) => !g.afterTransfer && !groupDone(g.items));

  const toggle = async (itemKey: string, next: boolean) => {
    if (savingKey) return;
    const optKey = `${sid}:${itemKey}`;
    setOptimistic((p) => ({ ...p, [optKey]: next }));
    setSavingKey(itemKey);
    try {
      const res = await updateTransferChecklistItem(sid, itemKey, next, userEmail);
      if (!res.success) {
        setOptimistic((p) => {
          const n = { ...p };
          delete n[optKey];
          return n;
        });
        toast({ variant: 'destructive', title: t('c.teacher.homeroom.transfer.TransferChecklistDialog.1'), description: res.error });
      }
    } finally {
      setSavingKey('');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent hideCloseButton className="sm:max-w-xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="text-left">
          <DialogTitle className="text-base">{t('c.teacher.homeroom.transfer.TransferChecklistDialog.2')}</DialogTitle>
          <DialogDescription className="text-xs break-keep">
            {t('c.teacher.homeroom.transfer.TransferChecklistDialog.3')}
          </DialogDescription>
        </DialogHeader>

        {/* 학생 선택 (2명 이상일 때) */}
        {students.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar pb-0.5">
            {students.map((s) => {
              const p = getTransferReadyProgress(s.transferType, s.transferChecklist);
              const active = keyOf(s) === sid;
              return (
                <button
                  key={keyOf(s)}
                  type="button"
                  onClick={() => setSelectedId(keyOf(s))}
                  className={cn(
                    'min-h-11 shrink-0 rounded-lg border px-3 text-sm font-bold whitespace-nowrap transition-colors',
                    active ? 'border-primary bg-primary text-primary-foreground' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  )}
                >
                  {s.name} <span className={cn('text-xs font-semibold', active ? 'opacity-90' : 'text-slate-500')}>{p.done}/{p.total}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* 학생 요약 */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-extrabold text-slate-900">{student.name}</span>
            <span className="text-xs text-slate-500 whitespace-nowrap">
              {t('c.teacher.homeroom.transfer.TransferChecklistDialog.4', { grade: student.grade, classNum: student.classNum })}{student.studentNum ? t('c.teacher.homeroom.transfer.TransferChecklistDialog.5', { studentNum: student.studentNum }) : ''}
            </span>
            <Badge className="text-[11px] px-1.5 py-0 bg-sky-100 text-sky-800 border border-sky-300 hover:bg-sky-100 whitespace-nowrap">
              {TRANSFER_TYPE_LABEL[type]}
            </Badge>
            {dday !== null && (
              <Badge
                className={cn(
                  'text-[11px] px-1.5 py-0 border whitespace-nowrap',
                  dday < 0
                    ? 'bg-slate-200 text-slate-700 border-slate-300 hover:bg-slate-200'
                    : dday <= 3
                      ? 'bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-100'
                      : 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-100'
                )}
              >
                {formatTransferDday(dday)}
              </Badge>
            )}
            {removed && <span className="text-[11px] text-slate-500 whitespace-nowrap">{t('c.teacher.homeroom.transfer.TransferChecklistDialog.6')}</span>}
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
            <dt className="text-slate-500 whitespace-nowrap">{t('c.teacher.homeroom.transfer.TransferChecklistDialog.7')}</dt>
            <dd className="text-slate-800 tabular-nums">{student.transferPlannedDate || '-'}</dd>
            <dt className="text-slate-500 whitespace-nowrap">{t('c.teacher.homeroom.transfer.TransferChecklistDialog.8')}</dt>
            <dd className="text-slate-800 tabular-nums">{student.transferConfirmedDate || t('c.teacher.homeroom.transfer.TransferChecklistDialog.9')}</dd>
            {student.transferDestination && (
              <>
                <dt className="text-slate-500 whitespace-nowrap">{t('c.teacher.homeroom.transfer.TransferChecklistDialog.10')}</dt>
                <dd className="text-slate-800 break-keep">{student.transferDestination}</dd>
              </>
            )}
          </dl>
          <div className="flex items-center gap-2">
            <Progress value={progress.total ? (progress.done / progress.total) * 100 : 0} className="h-2 flex-1 bg-slate-200" />
            <span className="text-xs font-bold text-slate-700 tabular-nums whitespace-nowrap">
              {t('c.teacher.homeroom.transfer.TransferChecklistDialog.11', { done: progress.done, total: progress.total })}
            </span>
          </div>
        </div>

        {/* 단계별 체크리스트 */}
        <ol className="space-y-3">
          {groups.map((g, gi) => {
            const done = groupDone(g.items);
            const isCurrent = gi === currentStep;
            const due = g.due ? dueDates[g.due] : '';
            const overdue = !!due && !done && due < today;
            return (
              <li
                key={g.title}
                className={cn(
                  'rounded-xl border bg-white',
                  isCurrent ? 'border-2 border-primary shadow-sm' : 'border-slate-200',
                  g.afterTransfer && 'bg-slate-50'
                )}
              >
                <div className="flex items-start gap-2 px-3 pt-2.5">
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold',
                      done ? 'bg-emerald-500 text-white' : isCurrent ? 'bg-primary text-primary-foreground' : 'bg-slate-200 text-slate-600'
                    )}
                    aria-hidden
                  >
                    {done ? <CheckCircle2 className="w-4 h-4" /> : gi + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {t('c.teacher.homeroom.transfer.TransferChecklistDialog.12', { v: gi + 1, title: g.title })}
                      </h3>
                      {done ? (
                        <span className="text-[11px] font-bold text-emerald-700 whitespace-nowrap">{t('teacher_page.bus_status_completed')}</span>
                      ) : isCurrent ? (
                        <span className="rounded bg-primary px-1.5 text-[11px] font-bold text-primary-foreground whitespace-nowrap">{t('c.teacher.homeroom.transfer.TransferChecklistDialog.13')}</span>
                      ) : g.afterTransfer ? (
                        <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">{t('c.teacher.homeroom.transfer.TransferChecklistDialog.14')}</span>
                      ) : null}
                      {due && !done && (
                        <span
                          className={cn(
                            'ml-auto flex items-center gap-0.5 text-[11px] font-bold tabular-nums whitespace-nowrap',
                            overdue ? 'text-[#B01E23]' : 'text-slate-500'
                          )}
                        >
                          <Clock className="w-3 h-3" />
                          {t('c.teacher.homeroom.transfer.TransferChecklistDialog.15', { due })}{overdue ? t('c.teacher.homeroom.transfer.TransferChecklistDialog.16') : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 break-keep">{g.guide}</p>
                  </div>
                </div>
                <ul className="mt-1.5 divide-y divide-slate-100 border-t border-slate-100">
                  {g.items.map((item) => {
                    const checked = checkedMap[item.key] === true;
                    const id = `transfer-check-${sid}-${item.key}`;
                    return (
                      <li key={item.key}>
                        <label htmlFor={id} className="flex items-start gap-2.5 p-2.5 min-h-11 cursor-pointer hover:bg-slate-50">
                          <Checkbox
                            id={id}
                            checked={checked}
                            disabled={!!savingKey}
                            onCheckedChange={(v) => toggle(item.key, v === true)}
                            className="mt-0.5 h-5 w-5 shrink-0"
                          />
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                'flex items-center gap-1 text-sm font-bold break-keep',
                                checked ? 'text-slate-400 line-through' : 'text-slate-900'
                              )}
                            >
                              {item.emphasis && item.title.includes(item.emphasis) ? (
                                <span>
                                  {item.title.split(item.emphasis)[0]}
                                  <span className="text-[#B01E23] underline underline-offset-2">{item.emphasis}</span>
                                  {item.title.split(item.emphasis).slice(1).join(item.emphasis)}
                                </span>
                              ) : (
                                item.title
                              )}
                              {savingKey === item.key && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 shrink-0" />}
                            </span>
                            <span className="block text-[11px] text-slate-600 break-keep mt-0.5">{item.detail}</span>
                          </span>
                        </label>
                        {item.key === 'form' && <TransferFormDownloadButton student={student} />}
                        {item.key === 'recordSubjects' && <TransferEvalRequestButton student={student} />}
                        {item.key === 'healthRecord' && (
                          <>
                            <TransferHealthRecordDownload student={student} />
                            <TransferPapsDownloadButton student={student} />
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {/* 마지막 단계(인계)에서 종이 서류를 넘기며 [준비 완료 보내기] */}
                {gi === groups.length - 1 && (
                  <div className="border-t border-slate-100 p-2.5">
                    <TransferReadyPanel
                      student={student}
                      masterId={sid}
                      readyProgress={readyProgress}
                      busy={!!savingKey}
                      userEmail={userEmail}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {hasAfterStep && (
          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 break-keep">
            {groups.length + 1}단계 · 전출 후 확인(NEIS 학적 남아 있는지 확인)은 학적 담당자가 [전학 처리]를 마치면 담임 업무 상단에 [전출 후 확인]으로 나타납니다.
          </p>
        )}

        {/* 평가 기준 참고 */}
        <TransferEvalGuide />

        <DialogFooter className="gap-2 sm:items-center sm:justify-between sm:space-x-0">
          <TransferCancelButton
            student={student}
            masterId={sid}
            userEmail={userEmail}
            onCancelled={() => {
              if (students.length <= 1) onOpenChange(false);
              else setSelectedId('');
            }}
          />
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="min-h-11 sm:min-h-10">
            {t('close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
