'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { UserProfile } from '@/lib/types';
import { HandoverPopupModal } from '@/components/handover/HandoverPopupModal';
import type { HandoverDocument, HandoverNotice } from '@/lib/types/handover';
import {
  getHandoverNotice,
  getHandoversByAuthor,
  resolveTeacherAssignedDutiesList,
  isSameHandoverDuty,
  isHandoverEditableByAuthor,
  CURRENT_SCHOOL_YEAR,
} from '@/lib/services/handoverService';
import { getOrgStructure } from '@/lib/services/settingsService';
import { getHandoverLockStatus } from '@/lib/services/handoverLockService';
import { WriteWindowStatus } from './WriteWindowStatus';
import { useTranslation } from '@/hooks/use-translation';

/**
 * 메신저 작성 전용 창 — 업무 인수인계서 (/handover-write)
 * 웹앱 간이 작성기(HandoverPopupModal)를 그대로 띄우며, 담당 업무 판정은 HandoverPopupWatcher 와 같은 기준.
 */
type ViewState =
  | { kind: 'loading' | 'locked' | 'done' | 'closed' | 'not-required' }
  | { kind: 'error'; message: string }
  | { kind: 'edit'; notice: HandoverNotice; doc: HandoverDocument | null; duty: string | null; remaining: string[] };

const DEFAULT_NOTICE = (year: number): HandoverNotice => ({
  active: true,
  year,
  title: `[학년 말 인수인계] ${year}학년도 업무 인수인계서 작성`,
  message: '담당 업무의 시기별 처리 내용과 유의사항을 정리해 제출해 주세요.',
  requestedByEmail: '',
  requestedByName: '',
  requestedAt: '',
});

export function DutyHandoverWriteView({ profile, embedded = false, onChanged }: { profile: UserProfile; embedded?: boolean; onChanged?: () => void }) {
  const { t } = useTranslation();
  const [view, setView] = useState<ViewState>({ kind: 'loading' });
  const [editKey, setEditKey] = useState(0);
  const email = profile.email;

  const resolve = useCallback(async () => {
    setView({ kind: 'loading' });
    try {
      const n = await getHandoverNotice().catch(() => null);
      const year = n?.year || CURRENT_SCHOOL_YEAR;
      const lock = await getHandoverLockStatus(year).catch(() => null);
      if (lock?.isLocked) {
        setView({ kind: 'locked' });
        return;
      }
      const notice = n ? { ...n, year } : DEFAULT_NOTICE(year);
      const [myDocs, org] = await Promise.all([
        getHandoversByAuthor(email, year),
        getOrgStructure().catch(() => null),
      ]);
      const assigned = resolveTeacherAssignedDutiesList(email, org, profile.dept);
      const editable = myDocs.find(d => isHandoverEditableByAuthor(d.status)) || null;
      const submittedDuties = myDocs
        .filter(d => !isHandoverEditableByAuthor(d.status))
        .flatMap(d => [d.primaryDuty, ...(d.subDuties || [])]);
      const remaining = assigned.filter(duty => !submittedDuties.some(sd => isSameHandoverDuty(sd, duty)));

      if (editable) {
        setView({ kind: 'edit', notice, doc: editable, duty: editable.primaryDuty || remaining[0] || null, remaining });
      } else if (remaining.length > 0) {
        setView({ kind: 'edit', notice, doc: null, duty: remaining[0] || assigned[0] || null, remaining });
      } else if (assigned.length === 0 && myDocs.length === 0) {
        // 업무 담당 설정에 배정된 업무가 없으면 업무 인수인계서 작성 대상이 아니다
        setView({ kind: 'not-required' });
      } else {
        setView({ kind: 'done' });
      }
      setEditKey(k => k + 1);
    } catch (e: any) {
      setView({ kind: 'error', message: e?.message || String(e) });
    }
  }, [email, profile.dept]);

  useEffect(() => {
    resolve();
  }, [resolve]);

  if (view.kind === 'error') return <WriteWindowStatus kind="error" errorMessage={view.message} onReopen={resolve} />;
  if (view.kind === 'done') {
    return (
      <WriteWindowStatus
        kind="done"
        doneTitle={t('c.handover.messenger_write.DutyHandoverWriteView.3')}
        doneDesc={embedded ? t('c.handover.messenger_write.DutyHandoverWriteView.4') : undefined}
      />
    );
  }
  if (view.kind === 'not-required') {
    return (
      <WriteWindowStatus
        kind="done"
        doneTitle="업무 인수인계서 작성 대상이 아닙니다"
        doneDesc="업무 담당 설정에 배정된 업무가 없습니다. 담당 업무가 있다면 교무부장(인수인계 담당자)에게 업무 배정을 요청해 주세요."
      />
    );
  }
  if (view.kind !== 'edit') return <WriteWindowStatus kind={view.kind} onReopen={resolve} />;

  return (
    // 작성 창(embedded)은 팝업 자체가 스크롤하므로 바깥 페이지 높이를 늘리지 않는다 (창 세로 스크롤바 이중 표시 방지)
    <div className={embedded ? 'w-full' : 'min-h-screen w-full bg-slate-50'}>
      <HandoverPopupModal
        key={`${editKey}_${view.doc?.id || view.duty || 'new'}`}
        open
        onOpenChange={(open) => { if (!open) setView({ kind: 'closed' }); }}
        notice={view.notice}
        currentUserProfile={profile}
        initialDoc={view.doc}
        defaultDuty={view.duty}
        remainingDuties={view.remaining}
        onSubmittedSuccess={() => { onChanged?.(); resolve(); }}
        embedded={embedded}
      />
    </div>
  );
}
