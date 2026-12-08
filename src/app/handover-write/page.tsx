'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { WriteWindowStatus } from '@/components/handover/messenger-write/WriteWindowStatus';
import { HandoverWriteTabs } from '@/components/handover/messenger-write/HandoverWriteTabs';
import { FixtureReceiveWriteView } from '@/components/handover/messenger-write/FixtureReceiveWriteView';
import { DutyReceiveWriteView } from '@/components/handover/messenger-write/DutyReceiveWriteView';

/**
 * KIS 메신저 전용 인수인계 작성 창 (/handover-write)
 * - 메신저 팝업 [인수인계서 작성]/[인수 확인하기] → /messenger-auth 자동 로그인 → 이 화면 (포털 사이드바·헤더 없음)
 * - 작성: 상단 탭으로 업무 인수인계서 / 비품 인계서 선택 (?tab=fixture 또는 예전 링크 ?type=fixture 면 비품 탭으로 시작)
 * - type=receive: 업무 인수인계서 인수 확인·서명 / type=fixture-receive: 비품 인계서 인수 확인·서명
 * - 저장·제출 로직은 웹앱 작성기를 그대로 사용한다.
 */
function HandoverWriteInner() {
  const { user, profile, loading } = useAuth();
  const params = useSearchParams();
  const type = params.get('type');
  const tab = params.get('tab');

  if (loading) return <WriteWindowStatus kind="loading" />;
  if (!user || !profile) return <WriteWindowStatus kind="no-auth" />;
  if (type === 'fixture-receive') return <FixtureReceiveWriteView profile={profile} />;
  if (type === 'receive') return <DutyReceiveWriteView profile={profile} />;
  const initialTab = tab === 'fixture' || type === 'fixture' ? 'fixture' : tab === 'duty' ? 'duty' : undefined;
  return <HandoverWriteTabs profile={profile} initialTab={initialTab} />;
}

export default function HandoverWritePage() {
  return (
    <Suspense fallback={<WriteWindowStatus kind="loading" />}>
      <HandoverWriteInner />
    </Suspense>
  );
}
