'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { BellRing, X, ArrowRight, FileText } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import type { DepartmentTask } from '@/lib/types';
import {
  onMyAssignedDepartmentTasksUpdate,
  isDepartmentTaskUnreadFor,
} from '@/lib/services/departmentTaskService';
import { isApprovalActivityPath } from '@/lib/services/messengerService';

/** 인박스 페이지가 열려 있을 때 특정 업무 제출 창을 바로 열도록 알리는 이벤트 */
export const OPEN_DEPT_TASK_EVENT = 'kis:open-dept-task';

// 닫은 업무 목록은 그날 하루만 유지한다 → 계속 확인하지 않으면 다음 날 다시 알림
const dismissedKey = (email: string) => `kis_dept_task_popup_dismissed_day:${email}`;
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
type Dismissed = { day: string; ids: string[] };

function readDismissed(email: string): Dismissed {
  try {
    const raw = localStorage.getItem(dismissedKey(email));
    const v = raw ? JSON.parse(raw) : null;
    if (v && v.day === todayStr() && Array.isArray(v.ids)) return { day: v.day, ids: v.ids };
  } catch {}
  return { day: todayStr(), ids: [] };
}

/**
 * 할당 대상 교사가 접속하면 오른쪽 하단에 '업무 요청이 있습니다.' 알림 카드를 띄운다.
 * - 아직 열어보지 않았고(readBy 없음) 제출도 하지 않은 진행 중 업무가 대상
 * - 카드는 하나만 띄우고 새 업무가 오면 건수만 올라간다
 * - 닫으면 그날은 같은 업무로 다시 띄우지 않고(새 업무가 오면 다시 표시), 계속 확인하지 않으면 다음 날 다시 띄운다
 * - 결재 화면(결재함·문서 보기 등)에서 작업하는 동안은 띄우지 않는다
 */
export function DepartmentTaskRequestWatcher() {
  const { user, profile, loading, isParent } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [tasks, setTasks] = useState<DepartmentTask[]>([]);
  const [dismissedState, setDismissedState] = useState<Dismissed>({ day: '', ids: [] });
  // 날짜가 바뀌면 닫은 기록은 무효 (화면을 켜 둔 채 하루가 지나도 다시 알림)
  const dismissed = dismissedState.day === todayStr() ? dismissedState.ids : [];

  const myEmail = (profile?.email || user?.email || '').trim().toLowerCase();
  const role = profile?.role || '';
  const isStaff = !!myEmail && !isParent && !['학부모', '학생', '강사'].includes(role);

  useEffect(() => {
    if (loading || !isStaff) return;
    setDismissedState(readDismissed(myEmail));
    const unsub = onMyAssignedDepartmentTasksUpdate(myEmail, setTasks);
    return () => unsub();
  }, [loading, isStaff, myEmail]);

  const unread = useMemo(
    () =>
      tasks
        // 전출 건강기록부 요청은 업로드 카드(TransferHealthRecordUploadWatcher)가 따로 띄운다
        .filter(t => !t.transferHealthRecord && isDepartmentTaskUnreadFor(t, myEmail))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [tasks, myEmail]
  );

  const hasNewToShow = unread.some(t => !dismissed.includes(t.id));

  if (!isStaff || !hasNewToShow) return null;
  if (pathname === '/login' || pathname.includes('/print')) return null;
  // 결재 중에는 띄우지 않는다
  if (isApprovalActivityPath(pathname)) return null;

  const dismissAll = () => {
    const next: Dismissed = { day: todayStr(), ids: Array.from(new Set([...dismissed, ...unread.map(t => t.id)])) };
    setDismissedState(next);
    try {
      localStorage.setItem(dismissedKey(myEmail), JSON.stringify(next));
    } catch {}
  };

  const openTask = (taskId?: string) => {
    dismissAll();
    if (pathname.startsWith('/inbox')) {
      window.dispatchEvent(new CustomEvent(OPEN_DEPT_TASK_EVENT, { detail: { taskId } }));
      return;
    }
    router.push(taskId ? `/inbox?task=${encodeURIComponent(taskId)}` : '/inbox?task=assigned');
  };

  const shown = unread.slice(0, 3);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-3 sm:right-6 bottom-20 sm:bottom-6 z-[70] w-[calc(100vw-1.5rem)] max-w-sm rounded-2xl border border-indigo-200 bg-white shadow-2xl animate-in slide-in-from-bottom-4 fade-in duration-300 print:hidden"
    >
      <div className="flex items-start justify-between gap-2 p-3.5 pb-2">
        <div className="flex items-center gap-2">
          <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <BellRing className="h-4 w-4" />
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-[10px] font-black leading-4 text-center">
              {unread.length}
            </span>
          </span>
          <div>
            <p className="text-sm font-black text-slate-900">업무 요청이 있습니다.</p>
            <p className="text-[11px] text-slate-500">확인하지 않은 업무 {unread.length}건</p>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissAll}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="알림 닫기"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <ul className="px-3.5 space-y-1.5">
        {shown.map(t => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => openTask(t.id)}
              className="w-full text-left rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 hover:border-indigo-300 hover:bg-indigo-50/60 transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-500 text-white">NEW</span>
                {t.taskType === 'html_draft' && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 flex items-center gap-0.5">
                    <FileText className="h-2.5 w-2.5" />기안 연동
                  </span>
                )}
                <span className="text-xs font-bold text-slate-900 truncate">{t.title}</span>
              </div>
              <p className="mt-0.5 text-[10.5px] text-slate-500 truncate">
                {t.creatorDept} · {t.creatorName}
                {t.deadline ? ` · 마감 ${t.deadline}` : ''}
              </p>
            </button>
          </li>
        ))}
        {unread.length > shown.length && (
          <li className="text-[10.5px] text-slate-400 px-1">외 {unread.length - shown.length}건</li>
        )}
      </ul>

      <div className="flex items-center justify-end gap-2 p-3.5 pt-2.5">
        <button
          type="button"
          onClick={dismissAll}
          className="h-8 px-3 text-xs font-bold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
        >
          나중에
        </button>
        <button
          type="button"
          onClick={() => openTask(unread.length === 1 ? unread[0].id : undefined)}
          className="h-8 px-3.5 text-xs font-bold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 flex items-center gap-1"
        >
          업무 확인하기 <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
