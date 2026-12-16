'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { FileText, Package, CheckCircle2 } from 'lucide-react';
import type { UserProfile } from '@/lib/types';
import { cn } from '@/lib/utils';
import { getHandoversByAuthor, getHandoverNotice, isHandoverEditableByAuthor, CURRENT_SCHOOL_YEAR } from '@/lib/services/handoverService';
import { getHandoverDeadlineInfo } from '@/lib/handover/handoverDeadline';
import { getFixtureDocuments } from '@/lib/services/fixtureHandoverService';
import { DutyHandoverWriteView } from './DutyHandoverWriteView';
import { FixtureHandoverWriteView } from './FixtureHandoverWriteView';
import { useTranslation } from '@/hooks/use-translation';
import i18n from '@/lib/i18n';

/**
 * 메신저 작성 전용 창 — 업무·비품 인수인계서 통합 탭 (/handover-write)
 * 상단 탭으로 [업무 인수인계서] / [비품 인수인계서] 를 골라 작성·제출한다. 각 탭에 제출 여부 표시.
 * 처음 열 때는 ?tab=fixture 이면 비품, 아니면 업무 탭 (업무를 이미 제출했고 비품이 남았으면 비품 탭).
 */
type Tab = 'duty' | 'fixture';
const FIXTURE_EDITABLE = ['DRAFT', 'REJECTED'];

export function HandoverWriteTabs({ profile, initialTab }: { profile: UserProfile; initialTab?: Tab }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab | null>(initialTab || null);
  const [status, setStatus] = useState<{ duty: number; fixture: number } | null>(null);
  const [deadline, setDeadline] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    const [dutyDocs, fixtureDocs] = await Promise.all([
      getHandoversByAuthor(profile.email, CURRENT_SCHOOL_YEAR).catch(() => []),
      getFixtureDocuments(CURRENT_SCHOOL_YEAR, { authorEmail: profile.email }).catch(() => []),
    ]);
    const next = {
      duty: dutyDocs.filter(d => !isHandoverEditableByAuthor(d.status)).length,
      fixture: fixtureDocs.filter(d => d.status && !FIXTURE_EDITABLE.includes(d.status)).length,
    };
    setStatus(next);
    return next;
  }, [profile.email]);

  useEffect(() => {
    getHandoverNotice().then(n => setDeadline(n?.active ? n.deadline || null : null)).catch(() => {});
  }, []);

  useEffect(() => {
    refreshStatus().then((s) => {
      setTab(prev => prev || (s.duty && !s.fixture ? 'fixture' : 'duty'));
    });
  }, [refreshStatus]);

  const deadlineInfo = getHandoverDeadlineInfo(deadline);
  const allSubmitted = !!status && status.duty > 0 && status.fixture > 0;

  const tabs: { key: Tab; label: string; icon: typeof FileText }[] = [
    { key: 'duty', label: t('c.handover.messenger_write.HandoverWriteTabs.1'), icon: FileText },
    { key: 'fixture', label: t('c.handover.messenger_write.HandoverWriteTabs.2'), icon: Package },
  ];

  return (
    <div className="min-h-screen w-full bg-slate-50">
      <div className="fixed top-0 inset-x-0 z-[50] h-14 bg-white border-b border-slate-200 flex items-center gap-2 px-3 sm:px-5">
        <span className="hidden sm:inline text-xs font-bold text-slate-500 whitespace-nowrap shrink-0">
          {t('c.handover.messenger_write.HandoverWriteTabs.3', { CURRENT_SCHOOL_YEAR })}
        </span>
        <div role="tablist" className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
          {tabs.map(t => {
            const submitted = status?.[t.key] || 0;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={cn(
                  'min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors',
                  active ? 'bg-white text-[#0E6EB8] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <t.icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
                {status && (
                  submitted ? (
                    <span className="flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3" />{i18n.t('c.handover.messenger_write.HandoverWriteTabs.4', { submitted })}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-rose-50 text-[#C30D23] border border-rose-200">{i18n.t('c.teacher.disease.StaffDiseaseHistory.20')}</span>
                  )
                )}
              </button>
            );
          })}
        </div>
        {deadlineInfo && !allSubmitted && (
          <span
            role="status"
            className={cn(
              'ml-auto shrink-0 whitespace-nowrap text-[11px] sm:text-xs font-bold px-2 py-1 rounded-lg border',
              deadlineInfo.urgent
                ? 'bg-[#C30D23] text-white border-[#C30D23] animate-pulse'
                : 'bg-slate-50 text-slate-700 border-slate-300'
            )}
          >
            <span className="hidden sm:inline">{t('c.handover.messenger_write.HandoverWriteTabs.5', { deadline })}{' '} </span>{deadlineInfo.label}
          </span>
        )}
      </div>

      <div className="pt-14">
        {tab === 'duty' && <DutyHandoverWriteView key="duty" profile={profile} embedded onChanged={refreshStatus} />}
        {tab === 'fixture' && <FixtureHandoverWriteView key="fixture" profile={profile} embedded onChanged={refreshStatus} />}
      </div>
    </div>
  );
}
