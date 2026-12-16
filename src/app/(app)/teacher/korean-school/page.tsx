'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { GraduationCap, Loader2, Settings2 } from 'lucide-react';
import { MainLayout } from '@/components/layout/main-layout';
import { HomeroomView } from '@/components/korean-school/homeroom/HomeroomView';
import { ManagerView } from '@/components/korean-school/manager/ManagerView';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { useKoreanSchoolTerms } from '@/hooks/use-korean-school';
import { checkKoreanSchoolAccessPermission } from '@/lib/services/permissionService';
import { getOrgStructure } from '@/lib/services/settingsService';
import type { OrgStructure } from '@/lib/types';

const CONTENT_CLASS = 'px-1.5 sm:px-3 pb-1.5 sm:pb-3 pt-0 font-body flex flex-col';

/**
 * 한글학교 (유초등과 분리된 별도 조직)
 * - 담당자 화면: 수강 신청 · 강사 모집 · 반 편성 · 연간계획 · 평가·수상 (방과후 담당자 화면 구성)
 * - 담임 화면: 출석부 · 학급 앨범 · 수업 자료 · 운영계획 · 평가·통지표 (담임 업무 화면 구성)
 * - 메신저 바로가기: ?view=homeroom&classId=…&tab=plan|evaluation
 */
function KoreanSchoolContent() {
  const { user, profile } = useAuth();
  const searchParams = useSearchParams();
  const [org, setOrg] = useState<Partial<OrgStructure> | null>(null);
  const [orgLoading, setOrgLoading] = useState(true);
  const { terms, loading: termsLoading, error: termsError } = useKoreanSchoolTerms(!!user);
  const [termId, setTermId] = useState<string | null>(null);
  const [view, setView] = useState<'manager' | 'homeroom' | null>(null);

  useEffect(() => {
    getOrgStructure()
      .then((data) => setOrg(data || null))
      .catch(() => setOrg(null))
      .finally(() => setOrgLoading(false));
  }, []);

  const email = (user?.email || '').toLowerCase();
  const isManager = useMemo(() => checkKoreanSchoolAccessPermission(email, profile, org), [email, profile, org]);
  const me = useMemo(() => ({ email, name: profile?.name || user?.displayName || email }), [email, profile?.name, user?.displayName]);

  useEffect(() => {
    if (orgLoading || view) return;
    setView(isManager && searchParams.get('view') !== 'homeroom' ? 'manager' : 'homeroom');
  }, [orgLoading, isManager, searchParams, view]);

  useEffect(() => {
    if (termId && terms.some((t) => t.id === termId)) return;
    setTermId(terms.find((t) => t.active)?.id || terms[0]?.id || null);
  }, [terms, termId]);

  const activeTerm = terms.find((t) => t.active) || null;
  const selectedTerm = terms.find((t) => t.id === termId) || null;

  const toggle = isManager ? (
    <Button size="sm" variant="outline" className="h-8 text-xs shrink-0" onClick={() => setView(view === 'manager' ? 'homeroom' : 'manager')}>
      {view === 'manager' ? <><GraduationCap className="w-3.5 h-3.5 mr-1" />담임 화면</> : <><Settings2 className="w-3.5 h-3.5 mr-1" />담당자 화면</>}
    </Button>
  ) : null;

  const title = view === 'manager' ? '한글학교 관리' : '한글학교 학급';

  if (orgLoading || termsLoading || !view) {
    return (
      <MainLayout title="한글학교" contentClassName={CONTENT_CLASS}>
        <div className="flex h-[50vh] items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      </MainLayout>
    );
  }

  return (
    <MainLayout title={title} contentClassName={CONTENT_CLASS}>
      <div className="w-full max-w-7xl mx-auto overflow-x-hidden pb-24 sm:pb-8">
        {termsError && (
          <p className="mt-2 text-xs font-bold text-destructive bg-rose-50 border border-rose-200 rounded-lg p-2 break-keep">
            한글학교 자료를 불러오지 못했습니다. 데이터 접근 규칙이 아직 반영되지 않았을 수 있습니다. ({termsError})
          </p>
        )}
        {view === 'manager' ? (
          <ManagerView terms={terms} termId={termId} onSelectTerm={setTermId} me={me} headerExtra={toggle} />
        ) : (
          <HomeroomView
            key={(isManager ? selectedTerm : activeTerm)?.id || 'none'}
            term={isManager ? selectedTerm : activeTerm}
            me={me}
            canSeeAll={isManager}
            initialClassId={searchParams.get('classId')}
            initialTab={searchParams.get('tab')}
            headerExtra={toggle}
          />
        )}
      </div>
    </MainLayout>
  );
}

export default function KoreanSchoolPage() {
  return (
    <Suspense fallback={null}>
      <KoreanSchoolContent />
    </Suspense>
  );
}
