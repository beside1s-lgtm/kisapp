'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { UserProfile } from '@/lib/types';
import type { HandoverDocument } from '@/lib/types/handover';
import { SuccessorHandoverPopupModal } from '@/components/handover/SuccessorHandoverPopupModal';
import { getUncheckedHandoversForSuccessor, CURRENT_SCHOOL_YEAR } from '@/lib/services/handoverService';
import { getHandoverLockStatus } from '@/lib/services/handoverLockService';
import { WriteWindowStatus } from './WriteWindowStatus';
import { useTranslation } from '@/hooks/use-translation';

/**
 * 메신저 작성 전용 창 — 업무 인수인계서 인수 확인·서명 (/handover-write?type=receive)
 * 웹앱 로그인 시 뜨는 인수자 확인 팝업(SuccessorHandoverPopupModal)을 그대로 띄운다.
 */
type ViewState =
  | { kind: 'loading' | 'locked' | 'done' | 'closed' }
  | { kind: 'error'; message: string }
  | { kind: 'edit'; docs: HandoverDocument[] };

export function DutyReceiveWriteView({ profile }: { profile: UserProfile }) {
  const { t } = useTranslation();
  const [view, setView] = useState<ViewState>({ kind: 'loading' });
  const allCheckedRef = useRef(false);
  const email = profile.email;

  const resolve = useCallback(async () => {
    setView({ kind: 'loading' });
    allCheckedRef.current = false;
    try {
      const lock = await getHandoverLockStatus(CURRENT_SCHOOL_YEAR).catch(() => null);
      if (lock?.isLocked) {
        setView({ kind: 'locked' });
        return;
      }
      const docs = await getUncheckedHandoversForSuccessor(email, CURRENT_SCHOOL_YEAR);
      setView(docs.length > 0 ? { kind: 'edit', docs } : { kind: 'done' });
    } catch (e: any) {
      setView({ kind: 'error', message: e?.message || String(e) });
    }
  }, [email]);

  useEffect(() => {
    resolve();
  }, [resolve]);

  if (view.kind === 'error') return <WriteWindowStatus kind="error" errorMessage={view.message} onReopen={resolve} />;
  if (view.kind === 'done') {
    return (
      <WriteWindowStatus
        kind="done"
        doneTitle={t('c.handover.messenger_write.DutyReceiveWriteView.1')}
        doneDesc={t('c.handover.messenger_write.DutyReceiveWriteView.2')}
      />
    );
  }
  if (view.kind !== 'edit') return <WriteWindowStatus kind={view.kind} onReopen={resolve} reopenLabel={t('c.handover.messenger_write.DutyReceiveWriteView.3')} />;

  return (
    <div className="min-h-screen w-full bg-slate-50">
      <SuccessorHandoverPopupModal
        open
        documents={view.docs}
        currentUserProfile={profile}
        onAllChecked={() => { allCheckedRef.current = true; }}
        onOpenChange={(open) => {
          if (!open) setView({ kind: allCheckedRef.current ? 'done' : 'closed' });
        }}
      />
    </div>
  );
}
