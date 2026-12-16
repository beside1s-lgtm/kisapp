'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import type { OrgStructure, UserProfile } from '@/lib/types';
import type { FixtureHandoverDocument } from '@/lib/types/fixtureHandover';
import { FixtureHandoverEditor } from '@/components/handover/fixture/FixtureHandoverEditor';
import { getFixtureDocuments, getFixtureDocumentById } from '@/lib/services/fixtureHandoverService';
import { CURRENT_SCHOOL_YEAR } from '@/lib/services/handoverService';
import { getOrgStructure } from '@/lib/services/settingsService';
import { getHandoverLockStatus } from '@/lib/services/handoverLockService';
import { WriteWindowStatus } from './WriteWindowStatus';
import { useTranslation } from '@/hooks/use-translation';

/**
 * 메신저 작성 전용 창 — 학급·특별실 비품 인계서 (/handover-write?type=fixture)
 * 웹앱 비품 인계서 편집기(FixtureHandoverEditor)를 그대로 띄운다. 작성 중(임시저장·반려)인 문서가 있으면 이어서 작성.
 */
type ViewState =
  | { kind: 'loading' | 'locked' | 'closed' }
  | { kind: 'done'; submittedCount: number }
  | { kind: 'error'; message: string }
  | { kind: 'edit'; doc: FixtureHandoverDocument | null; org: OrgStructure | null };

const EDITABLE = ['DRAFT', 'REJECTED'];

export function FixtureHandoverWriteView({ profile, embedded = false, onChanged }: { profile: UserProfile; embedded?: boolean; onChanged?: () => void }) {
  const { t } = useTranslation();
  const [view, setView] = useState<ViewState>({ kind: 'loading' });
  const [editKey, setEditKey] = useState(0);
  const email = profile.email;

  const open = useCallback(async (opts?: { forceNew?: boolean }) => {
    setView({ kind: 'loading' });
    try {
      const lock = await getHandoverLockStatus(CURRENT_SCHOOL_YEAR).catch(() => null);
      if (lock?.isLocked) {
        setView({ kind: 'locked' });
        return;
      }
      const [myDocs, org] = await Promise.all([
        getFixtureDocuments(CURRENT_SCHOOL_YEAR, { authorEmail: email }),
        getOrgStructure().catch(() => null),
      ]);
      const editable = opts?.forceNew ? null : myDocs.find(d => !d.status || EDITABLE.includes(d.status)) || null;
      const submittedCount = myDocs.filter(d => d.status && !EDITABLE.includes(d.status)).length;
      if (!editable && submittedCount > 0 && !opts?.forceNew) {
        setView({ kind: 'done', submittedCount });
      } else {
        setView({ kind: 'edit', doc: editable, org: (org as OrgStructure | null) || null });
      }
      setEditKey(k => k + 1);
    } catch (e: any) {
      setView({ kind: 'error', message: e?.message || String(e) });
    }
  }, [email]);

  useEffect(() => {
    open();
  }, [open]);

  if (view.kind === 'error') return <WriteWindowStatus kind="error" errorMessage={view.message} onReopen={() => open()} />;
  if (view.kind === 'done') {
    return (
      <WriteWindowStatus
        kind="done"
        doneTitle={t('c.handover.messenger_write.FixtureHandoverWriteView.1', { submittedCount: view.submittedCount })}
        doneDesc={`담당하는 다른 학급·특별실이 있으면 [다른 비품 인계서 작성]으로 추가할 수 있습니다.${embedded ? t('c.handover.messenger_write.FixtureHandoverWriteView.2') : ''}`}
        onReopen={() => open({ forceNew: true })}
        reopenLabel={t('c.handover.messenger_write.FixtureHandoverWriteView.3')}
      />
    );
  }
  if (view.kind !== 'edit') return <WriteWindowStatus kind={view.kind} onReopen={() => open()} />;

  return (
    <div className="min-h-screen w-full bg-slate-50 overflow-y-auto">
      <div className="max-w-5xl mx-auto p-3 sm:p-5 space-y-3">
        {!embedded && (
          <h1 className="flex items-center gap-1.5 text-sm sm:text-base font-bold text-slate-900">
            <Package className="w-4 h-4 text-[#0E6EB8]" />
            {t('c.handover.messenger_write.FixtureHandoverWriteView.4', { CURRENT_SCHOOL_YEAR })}
          </h1>
        )}
        <FixtureHandoverEditor
          key={`${editKey}_${view.doc?.id || 'new'}`}
          initialDoc={view.doc}
          currentUserProfile={profile}
          org={view.org}
          onSaved={async (docId) => {
            // 제출했으면 완료 화면, 임시저장이면 저장된 문서로 계속 작성
            const saved = await getFixtureDocumentById(docId).catch(() => null);
            onChanged?.();
            if (saved && saved.status && !EDITABLE.includes(saved.status)) {
              open();
            } else if (saved) {
              setView({ kind: 'edit', doc: saved, org: view.org });
            }
          }}
          onCancel={() => setView({ kind: 'closed' })}
        />
      </div>
    </div>
  );
}
