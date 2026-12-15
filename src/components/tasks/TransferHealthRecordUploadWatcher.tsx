'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HeartPulse, Loader2, Paperclip, Upload } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import type { DepartmentTask } from '@/lib/types';
import { onMyAssignedDepartmentTasksUpdate } from '@/lib/services/departmentTaskService';
import {
  isHealthRecordUploadPending,
  transferHealthTypeLabel,
  transferStudentLabel,
  uploadTransferHealthRecord,
} from '@/lib/services/transferHealthRecordService';

const MAX_BYTES = 50 * 1024 * 1024;
const laterKey = (email: string) => `kis_transfer_health_later:${email}`;

/**
 * 보건교사: 전출 학생 건강기록부 업로드 요청 카드 (화면 왼쪽 아래).
 * - 올리지 않은 요청이 있으면 접속할 때마다 뜬다. [나중에]는 이번 브라우저 세션 동안만 숨긴다.
 * - 카드에서 바로 파일을 올리면 끝난다. 메신저 팝업에서 올려도 같은 업무 문서가 바뀌어 이 카드는 사라진다.
 */
export function TransferHealthRecordUploadWatcher() {
  const { user, profile, loading, isParent } = useAuth();
  const { toast } = useToast();
  const [tasks, setTasks] = useState<DepartmentTask[]>([]);
  const [later, setLater] = useState(false);
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const myEmail = (profile?.email || user?.email || '').trim().toLowerCase();
  const myName = profile?.name || user?.displayName || myEmail;
  const enabled = !loading && !!myEmail && !isParent;

  useEffect(() => {
    if (!enabled) return;
    try { setLater(sessionStorage.getItem(laterKey(myEmail)) === '1'); } catch {}
    return onMyAssignedDepartmentTasksUpdate(myEmail, setTasks);
  }, [enabled, myEmail]);

  const pending = useMemo(
    () => tasks.filter(isHealthRecordUploadPending).sort((a, b) => (a.deadline || '').localeCompare(b.deadline || '')),
    [tasks]
  );

  if (!enabled || later || pending.length === 0) return null;

  const pick = (id: string, f: File | null) => {
    if (f && f.size > MAX_BYTES) {
      toast({ variant: 'destructive', title: '파일이 너무 큽니다', description: '50MB 이하 파일을 올려 주세요.' });
      return;
    }
    setFiles((prev) => ({ ...prev, [id]: f }));
  };

  const upload = async (t: DepartmentTask) => {
    const f = files[t.id];
    if (!f || busyId) return;
    setBusyId(t.id);
    const res = await uploadTransferHealthRecord(t.id, f, { email: myEmail, name: myName });
    setBusyId(null);
    if (!res.success) {
      toast({ variant: 'destructive', title: '업로드 실패', description: res.error || '잠시 후 다시 시도해 주세요.' });
      return;
    }
    toast({ title: '건강기록부를 올렸습니다', description: `${t.transferHealthRecord?.studentName || ''} 학생 담임이 전출 체크리스트에서 받을 수 있습니다.` });
  };

  const postpone = () => {
    setLater(true);
    try { sessionStorage.setItem(laterKey(myEmail), '1'); } catch {}
  };

  return (
    <div
      role="dialog"
      aria-label="전출자 건강기록부 업로드"
      className="fixed left-3 sm:left-6 bottom-20 sm:bottom-6 z-[70] w-[calc(100vw-1.5rem)] max-w-sm rounded-2xl border-2 border-[#B01E23]/40 bg-white shadow-2xl animate-in slide-in-from-bottom-4 fade-in duration-300 print:hidden"
    >
      <div className="flex items-center gap-2 p-3.5 pb-2">
        <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#B01E23] text-white">
          <HeartPulse className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-black text-slate-900 break-keep">전출자 건강기록부를 업로드하세요</p>
          <p className="text-[11px] text-slate-600 break-keep">건강기록부 엑셀 파일을 올리면 담임이 전출 체크리스트에서 바로 받습니다.</p>
        </div>
      </div>

      <ul className="px-3.5 space-y-2 max-h-[50vh] overflow-y-auto overscroll-contain">
        {pending.map((t) => {
          const info = t.transferHealthRecord;
          const f = files[t.id];
          const busy = busyId === t.id;
          return (
            <li key={t.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <p className="text-xs font-bold text-slate-900 break-keep">{transferStudentLabel(info) || t.title}</p>
              <p className="text-[11px] text-slate-600 break-keep">
                {transferHealthTypeLabel(info?.transferType)} · 전출 예정일 {info?.transferDate || '미정'}
                {info?.destination ? ` · ${info.destination}` : ''}
              </p>
              <p className="text-[11px] text-slate-600">
                담임 {info?.homeroomName || t.creatorName}{t.deadline ? ` · 기한 ${t.deadline}` : ''}
              </p>
              <input
                ref={(el) => { inputs.current[t.id] = el; }}
                type="file"
                accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/pdf"
                className="hidden"
                onChange={(e) => pick(t.id, e.target.files?.[0] || null)}
              />
              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => inputs.current[t.id]?.click()}
                  disabled={busy}
                  className="flex-1 min-w-0 min-h-11 sm:min-h-9 flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-left text-[11px] text-slate-700 hover:bg-slate-50"
                >
                  <Paperclip className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{f ? f.name : '건강기록부 엑셀 파일 선택'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => upload(t)}
                  disabled={!f || busy}
                  className="shrink-0 min-h-11 sm:min-h-9 flex items-center gap-1 rounded-lg bg-[#2471B2] px-3 text-xs font-bold text-white hover:bg-[#1d5d93] disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  {busy ? '올리는 중' : '업로드'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between gap-2 p-3.5 pt-2.5">
        <p className="text-[10.5px] text-slate-500 break-keep">메신저 팝업이나 보건 관리 [전출생 건강기록부]에서도 올릴 수 있습니다.</p>
        <button
          type="button"
          onClick={postpone}
          className="min-h-11 sm:min-h-8 px-3 text-xs font-bold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
        >
          나중에
        </button>
      </div>
    </div>
  );
}
