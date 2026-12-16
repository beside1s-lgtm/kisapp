'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { CheckCircle2, Clock, Download, FileSpreadsheet, Loader2, Paperclip, Upload, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import type { DepartmentTask } from '@/lib/types';
import {
  getHealthRecordFile,
  refreshTransferHealthRecordInfo,
  transferHealthTypeLabel,
  transferStudentLabel,
  uploadTransferHealthRecord,
} from '@/lib/services/transferHealthRecordService';
import { openFileInNewTab } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';
import i18n from '@/lib/i18n';

const MAX_BYTES = 50 * 1024 * 1024;
/** 건강기록부는 엑셀로 받는다 (스캔본 PDF도 허용) */
const ACCEPT = '.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/pdf';

type Filter = 'pending' | 'all';

const fmtAt = (iso?: string) => {
  try {
    return iso ? format(parseISO(iso), i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.1')) : '';
  } catch {
    return '';
  }
};

/**
 * 보건 관리 > 전출생 건강기록부
 * 담임이 전출을 신청하면 업로드 요청이 여기에 쌓인다. 엑셀 파일을 올리면 담임 전출 체크리스트에서 바로 내려받는다.
 * 메신저 팝업에서 올려도 같은 요청에 저장되어 여기서도 '제출 완료'로 바뀐다.
 */
export function TransferHealthRecordTab({ tasks }: { tasks: DepartmentTask[] }) {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [filter, setFilter] = useState<Filter>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const refreshed = useRef<Set<string>>(new Set());

  const myEmail = (profile?.email || user?.email || '').trim().toLowerCase();
  const myName = profile?.name || user?.displayName || myEmail;

  // 예전 요청(학생 정보 부족)은 한 번씩 지금 학생 정보로 보강 — 메신저 팝업 안내문도 함께 바뀐다
  useEffect(() => {
    tasks.forEach((t) => {
      if (t.status === 'active' && (t.transferHealthRecord?.infoVersion || 0) < 2 && !refreshed.current.has(t.id)) {
        refreshed.current.add(t.id);
        refreshTransferHealthRecordInfo(t);
      }
    });
  }, [tasks]);

  const isPending = (t: DepartmentTask) => t.status === 'active' && !getHealthRecordFile(t);
  const pendingCount = tasks.filter(isPending).length;
  const shown = useMemo(
    () =>
      (filter === 'pending' ? tasks.filter(isPending) : tasks).slice().sort((a, b) => {
        const pa = isPending(a) ? 0 : 1;
        const pb = isPending(b) ? 0 : 1;
        return pa - pb || String(a.deadline || '9999').localeCompare(String(b.deadline || '9999'));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, filter]
  );

  const upload = async (t: DepartmentTask, file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast({ variant: 'destructive', title: i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.2'), description: i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.3') });
      return;
    }
    setBusyId(t.id);
    const res = await uploadTransferHealthRecord(t.id, file, { email: myEmail, name: myName });
    setBusyId(null);
    if (inputs.current[t.id]) inputs.current[t.id]!.value = '';
    if (!res.success) {
      toast({ variant: 'destructive', title: i18n.t('c.document_form.97'), description: res.error || i18n.t('p.teacher.inspection.9') });
      return;
    }
    toast({
      title: i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.4'),
      description: i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.5', { v: transferStudentLabel(t.transferHealthRecord) }),
    });
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-black text-slate-900">{t('p.teacher.health.11')}</h2>
          <p className="mt-1 text-sm text-slate-600 break-keep">
            {t('c.health.transfer_health_record.TransferHealthRecordTab.6')}{' '} <b>{t('c.health.transfer_health_record.TransferHealthRecordTab.8')}</b>{t('c.health.transfer_health_record.TransferHealthRecordTab.7')}
          </p>
        </div>
        <div role="radiogroup" aria-label={t('c.health.transfer_health_record.TransferHealthRecordTab.9')} className="flex shrink-0 gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              ['pending', t('c.health.transfer_health_record.TransferHealthRecordTab.10', { pendingCount })],
              ['all', t('c.health.transfer_health_record.TransferHealthRecordTab.11', { length: tasks.length })],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={filter === v}
              onClick={() => setFilter(v)}
              className={`h-10 rounded-lg px-4 text-sm font-bold transition-colors ${
                filter === v ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 py-14 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
          <p className="mt-2 text-sm font-semibold text-slate-600">
            {filter === 'pending' ? t('c.health.transfer_health_record.TransferHealthRecordTab.12') : t('c.health.transfer_health_record.TransferHealthRecordTab.13')}
          </p>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {shown.map((t) => {
            const info = t.transferHealthRecord;
            const file = getHealthRecordFile(t);
            const closed = t.status === 'closed';
            const pending = isPending(t);
            const busy = busyId === t.id;
            const overdue = pending && t.deadline && t.deadline < format(new Date(), 'yyyy-MM-dd');
            return (
              <li
                key={t.id}
                className={`rounded-xl border p-4 ${pending ? 'border-[#B01E23]/30 bg-red-50/30' : 'border-slate-200 bg-white'}`}
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {closed ? (
                        <Badge variant="outline" className="whitespace-nowrap border-slate-300 bg-slate-100 text-slate-600">
                          <XCircle className="mr-1 h-3 w-3" /> {' '}{i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.14')}
                        </Badge>
                      ) : file ? (
                        <Badge variant="outline" className="whitespace-nowrap border-emerald-300 bg-emerald-50 text-emerald-800">
                          <CheckCircle2 className="mr-1 h-3 w-3" /> {' '}{i18n.t('p.parents.apply.51')}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="whitespace-nowrap border-red-300 bg-red-100 text-[#B01E23]">
                          <Clock className="mr-1 h-3 w-3" /> {' '}{i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.15')}
                        </Badge>
                      )}
                      <span className="text-base font-black text-slate-900">{transferStudentLabel(info)}</span>
                      <Badge variant="outline" className="whitespace-nowrap border-slate-300 text-slate-700">
                        {transferHealthTypeLabel(info?.transferType)}
                      </Badge>
                    </div>
                    <dl className="grid grid-cols-1 gap-x-5 gap-y-0.5 text-xs text-slate-600 sm:grid-cols-2 xl:grid-cols-4">
                      <div className="flex gap-1">
                        <dt className="font-semibold text-slate-500">{i18n.t('c.teacher.homeroom.seating.TransferRequestDialog.8')}</dt>
                        <dd className="text-slate-800">{info?.transferDate || i18n.t('c.pe.TournamentManagement.11')}</dd>
                      </div>
                      <div className="flex min-w-0 gap-1">
                        <dt className="shrink-0 font-semibold text-slate-500">{i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.16')}</dt>
                        <dd className="truncate text-slate-800">{info?.destination || i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.17')}</dd>
                      </div>
                      <div className="flex gap-1">
                        <dt className="font-semibold text-slate-500">{i18n.t('ui.role.담임')}</dt>
                        <dd className="text-slate-800">{info?.homeroomName || t.creatorName || '-'}</dd>
                      </div>
                      <div className="flex gap-1">
                        <dt className="font-semibold text-slate-500">{i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.18')}</dt>
                        <dd className={overdue ? 'font-bold text-[#B01E23]' : 'text-slate-800'}>
                          {t.deadline || '-'}
                          {overdue ? i18n.t('c.teacher.homeroom.transfer.TransferChecklistDialog.16') : ''}
                        </dd>
                      </div>
                    </dl>
                    {file && (
                      <p className="text-xs text-slate-600">
                        <Paperclip className="mr-1 inline h-3 w-3" />
                        {file.fileName} · {file.submitterName} · {fmtAt(file.submittedAt)}
                      </p>
                    )}
                  </div>

                  {!closed && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <input
                        ref={(el) => {
                          inputs.current[t.id] = el;
                        }}
                        type="file"
                        accept={ACCEPT}
                        className="hidden"
                        aria-label={i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.19', { v: info?.studentName || '' })}
                        onChange={(e) => upload(t, e.target.files?.[0])}
                      />
                      {file && (
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-11 gap-1.5 font-semibold"
                          onClick={() => openFileInNewTab(file.fileUrl, file.fileName)}
                        >
                          <Download className="h-4 w-4" /> {' '}{i18n.t('c.document_form.DriveFilingHandoverCard.7')}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant={file ? 'outline' : 'default'}
                        className="h-11 gap-1.5 font-bold"
                        disabled={busy}
                        onClick={() => inputs.current[t.id]?.click()}
                      >
                        {busy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : file ? (
                          <Upload className="h-4 w-4" />
                        ) : (
                          <FileSpreadsheet className="h-4 w-4" />
                        )}
                        {busy ? i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.20') : file ? i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.21') : i18n.t('c.health.transfer_health_record.TransferHealthRecordTab.22')}
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
