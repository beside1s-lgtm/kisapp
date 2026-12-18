'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { usePathname, useRouter } from 'next/navigation';
import { HandoverNotice, HandoverDocument } from '@/lib/types/handover';
import {
  getHandoverNotice,
  getHandoversByAuthor,
  getUncheckedHandoversForSuccessor,
  isHandoverAwaitingSuccessorSignature,
  resolveTeacherAssignedDutiesList,
  isSameHandoverDuty,
  isHandoverEditableByAuthor,
  CURRENT_SCHOOL_YEAR
} from '@/lib/services/handoverService';
import { getOrgStructure } from '@/lib/services/settingsService';
import { HandoverPopupModal } from './HandoverPopupModal';
import { SuccessorHandoverPopupModal } from './SuccessorHandoverPopupModal';
import { FixtureSuccessorPopupModal } from './fixture/FixtureSuccessorPopupModal';
import { usePopupSlot } from '@/lib/popupQueue';
import { getUncheckedFixturesForSuccessor } from '@/lib/services/fixtureHandoverService';
import { FixtureHandoverDocument } from '@/lib/types/fixtureHandover';
import { getHandoverLockStatus } from '@/lib/services/handoverLockService';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { getMyFixtureWriteState, type HandoverPendingState } from '@/lib/services/handoverPendingStatusService';
import { getHandoverDeadlineInfo } from '@/lib/handover/handoverDeadline';
import { HandoverPendingStatusDialog } from './popup/HandoverPendingStatusDialog';

/**
 * KIS 메신저(데스크톱)가 연 웹앱 창인지 판별.
 * - 메신저 웹 창은 Electron 이므로 userAgent 에 'Electron/' 이 들어간다 (타이밍과 무관하게 확정 판별)
 * - /messenger-auth 를 거쳐 들어온 창은 sessionStorage 표시도 남긴다
 */
function isOpenedFromMessenger(): boolean {
  if (typeof window === 'undefined') return false;
  if (/Electron\//i.test(window.navigator.userAgent || '')) return true;
  if (window.location.pathname.startsWith('/messenger-auth')) return true;
  try {
    return sessionStorage.getItem('kis_opened_from_messenger') === '1';
  } catch {
    return false;
  }
}

export function HandoverPopupWatcher() {
  const { user, profile, loading, isParent } = useAuth();
  const pathname = usePathname();

  const [notice, setNotice] = useState<HandoverNotice | null>(null);
  const [userDoc, setUserDoc] = useState<HandoverDocument | null>(null);
  const [targetDuty, setTargetDuty] = useState<string | null>(null);
  const [remainingDuties, setRemainingDuties] = useState<string[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  // 차년도 인수자 수신 확인 모달 상태
  const [successorDocs, setSuccessorDocs] = useState<HandoverDocument[]>([]);
  const [isSuccessorOpen, setIsSuccessorOpen] = useState(false);

  // 차년도 비품 인수자 확인·서명 모달 상태
  const [fixtureDocs, setFixtureDocs] = useState<FixtureHandoverDocument[]>([]);
  const [isFixtureOpen, setIsFixtureOpen] = useState(false);

  // 미제출 인계서 안내 팝업 (업무·비품 현황 + 미제출 인계서로 바로가기)
  const [statusOpen, setStatusOpen] = useState(false);
  const [pending, setPending] = useState<{
    duty: HandoverPendingState | null;
    fixture: HandoverPendingState | null;
    title?: string;
    deadline?: string;
  } | null>(null);
  const pendingDutyRef = useRef<{ doc: HandoverDocument | null; target: string | null; remaining: string[] } | null>(null);
  const router = useRouter();

  const checkedRef = useRef(false);
  // 사용자가 닫은 인수자 팝업은 이번 화면 세션 동안 다시 띄우지 않는다 (닫기 → 재검사 → 재오픈 반복 방지)
  const successorDismissedRef = useRef(false);
  const fixtureDismissedRef = useRef(false);

  const checkPendingHandovers = async (activeNotice?: HandoverNotice | null, continueChain = false) => {
    if (!user?.email || !profile) return false;

    // 0. [인수인계 잠금 확인] 해당 학년도 인수인계가 잠김(마감) 상태인 경우 모든 로그인 팝업 차단
    const lockStatus = await getHandoverLockStatus(CURRENT_SCHOOL_YEAR).catch(() => null);
    if (lockStatus?.isLocked) {
      setIsOpen(false);
      setIsSuccessorOpen(false);
      setIsFixtureOpen(false);
      return false;
    }

    // 1. [최우선] 내가 차년도 인수자로 배정되었으나 아직 미확인한 인계서가 있는지 확인
    const uncheckedHandovers = successorDismissedRef.current
      ? []
      : await getUncheckedHandoversForSuccessor(user.email, CURRENT_SCHOOL_YEAR).catch(() => []);
    if (uncheckedHandovers.length > 0) {
      setSuccessorDocs(uncheckedHandovers);
      setIsSuccessorOpen(true);
      return true;
    }

    // 1-2. 내가 차년도 비품 인수자로 지정되었으나 아직 확인·서명하지 않은 비품 인계서
    const uncheckedFixtures = fixtureDismissedRef.current
      ? []
      : await getUncheckedFixturesForSuccessor(user.email, CURRENT_SCHOOL_YEAR).catch(() => []);
    if (uncheckedFixtures.length > 0) {
      setFixtureDocs(uncheckedFixtures);
      setIsFixtureOpen(true);
      return true;
    }

    // 2. [차선] 전 교원 인수인계 작성 요청 공지 팝업 확인
    // 메신저에서 연 웹앱 창에서는 작성 팝업을 띄우지 않는다 (메신저 팝업 → 학년 말 인수인계 페이지에서 업무 선택 후 작성)
    if (isOpenedFromMessenger()) return false;
    // 작성 요청 팝업은 하루 한 번만 (임시저장 상태 등에서 새로고침·재접속할 때마다 작성 창이 다시 뜨지 않게)
    const dayKey = `kis_handover_write_popup_day_${user.email.trim().toLowerCase()}`;
    const today = new Date().toLocaleDateString('sv-SE');
    try {
      // 방금 제출한 뒤 남은 업무를 이어 쓰는 경우(continueChain)는 막지 않는다
      if (!continueChain && localStorage.getItem(dayKey) === today) return false;
    } catch {
      /* 저장소 사용 불가 시 기존처럼 표시 */
    }
    const markShownToday = () => {
      try {
        localStorage.setItem(dayKey, today);
      } catch {
        /* noop */
      }
    };
    const myEmail = user.email.trim().toLowerCase();
    const [dutyNotice, fixtureWrite] = await Promise.all([
      activeNotice !== undefined ? Promise.resolve(activeNotice) : getHandoverNotice(),
      continueChain ? Promise.resolve(null) : getMyFixtureWriteState(myEmail).catch(() => null),
    ]);

    // ── 업무 인수인계서 ──
    let dutyState: HandoverPendingState | null = null;
    let dutyDraft: { doc: HandoverDocument | null; target: string | null; remaining: string[] } | null = null;
    const n = dutyNotice && dutyNotice.active ? dutyNotice : null;
    // 수신자를 직접 선택해 보냈으면 그 계정만, 아니면 발송 시점의 대상 교원('담당' 등 비대상 제외)만
    const dutyTarget =
      !!n &&
      !(n.recipientEmails?.length && !n.recipientEmails.includes(myEmail)) &&
      !(n.eligibleEmails?.length && !n.eligibleEmails.includes(myEmail));
    if (n && dutyTarget) {
      const year = n.year || CURRENT_SCHOOL_YEAR;
      const [myDocs, org] = await Promise.all([
        getHandoversByAuthor(user.email, year),
        getOrgStructure().catch(() => null),
      ]);
      const assignedDuties = resolveTeacherAssignedDutiesList(user.email, org, profile.dept);
      const editableDoc = myDocs.find(d => isHandoverEditableByAuthor(d.status)) || null;
      const submittedDocs = myDocs.filter(d => !isHandoverEditableByAuthor(d.status));
      const submittedDuties = submittedDocs.flatMap(d => [d.primaryDuty, ...(d.subDuties || [])]);
      const unsubmittedAssigned = assignedDuties.filter(
        duty => !submittedDuties.some(sd => isSameHandoverDuty(sd, duty))
      );

      // 방금 제출한 뒤 남은 업무를 이어 쓰는 흐름: 작성 창을 그대로 이어서 연다
      if (continueChain) {
        if (unsubmittedAssigned.length === 0 && !editableDoc) return false;
        setNotice(n);
        setUserDoc(editableDoc);
        setTargetDuty(editableDoc?.primaryDuty || unsubmittedAssigned[0] || null);
        setRemainingDuties(unsubmittedAssigned);
        setIsOpen(true);
        return true;
      }

      // 업무 인수인계서를 1건이라도 제출했으면 '제출함' (명렬표·메신저와 같은 기준) → 절대 다시 알리지 않음
      // 배정 업무가 없는 교원·강사도 작성 대상이 아니므로 알리지 않음
      if (submittedDocs.length === 0 && (editableDoc || unsubmittedAssigned.length > 0)) {
        dutyState = editableDoc ? (editableDoc.status === 'DRAFT' ? 'draft' : 'rejected') : 'none';
        dutyDraft = {
          doc: editableDoc,
          target: editableDoc?.primaryDuty || unsubmittedAssigned[0] || assignedDuties[0] || null,
          remaining: unsubmittedAssigned,
        };
        setNotice(n);
      }
    }
    if (continueChain) return false;

    // ── 비품 인계서 (이미 제출했으면 null) ──
    const fixtureState = fixtureWrite?.state ?? null;

    if (!dutyState && !fixtureState) {
      setStatusOpen(false);
      return false;
    }
    markShownToday();
    pendingDutyRef.current = dutyDraft;
    setPending({
      duty: dutyState,
      fixture: fixtureState,
      title: n?.title,
      deadline: n?.deadline || fixtureWrite?.deadline,
    });
    setStatusOpen(true);
    return true;
  };

  // 안내 팝업 → [작성하기]: 기존 작성 창(간이 작성기)을 연다
  const openDutyWriter = () => {
    const d = pendingDutyRef.current;
    setStatusOpen(false);
    if (!d) return;
    setUserDoc(d.doc);
    setTargetDuty(d.target);
    setRemainingDuties(d.remaining);
    setIsOpen(true);
  };
  // 안내 팝업 → [비품 인계서로]: 비품 인수인계 페이지로 이동
  const openFixturePage = () => {
    setStatusOpen(false);
    router.push('/teacher/handover?mainTab=fixture');
  };

  useEffect(() => {
    // 미로그인, 로딩 중, 학부모 계정이면 스킵
    if (loading || !user?.email || isParent || !profile) return;

    // 인쇄 페이지, 로그인 화면 또는 이미 인수인계 대시보드 화면에 머물고 있으면 팝업 방어
    if (pathname.includes('/print') || pathname === '/login' || pathname.startsWith('/teacher/handover')) {
      return;
    }

    if (checkedRef.current) return;
    checkedRef.current = true;

    checkPendingHandovers().catch((err) => {
      console.warn('[HandoverPopupWatcher] check error:', err);
    });
  }, [user, profile, loading, isParent, pathname]);

  // 인수자 연결 실시간 감지: 접속 중에 내가 인수자로 연결된 인계서(업무·비품)가 새로 생기면 즉시 인수 확인 팝업.
  // 이미 확인(successorChecked)한 문서는 대상에서 빠지므로 메신저·웹앱 어디서든 한 번 확인하면 다시 뜨지 않는다.
  useEffect(() => {
    if (loading || !user?.email || isParent || !profile) return;
    if (pathname.includes('/print') || pathname === '/login' || pathname.startsWith('/teacher/handover')) return;
    const me = user.email.trim().toLowerCase();
    const db = getDb();
    const seen = { duty: null as Set<string> | null, dutyMulti: null as Set<string> | null, fixture: null as Set<string> | null };
    // 업무 인계서: 인수자가 여럿(분장표 업무 분할)이어도 '내가' 아직 확인하지 않은 문서만
    const awaitingDuty = (d: any) => !d.isFixture && isHandoverAwaitingSuccessorSignature(d, me);
    const awaitingFixture = (d: any) => d.isFixture && !d.successorChecked && d.status === 'SUBMITTED_WAITING_SUCCESSOR';
    const watch = (field: string, key: 'duty' | 'dutyMulti' | 'fixture', pred: (d: any) => boolean, op: '==' | 'array-contains' = '==') =>
      onSnapshot(
        query(collection(db, 'handover_documents'), where(field, op, me)),
        (snap) => {
          const ids = new Set(snap.docs.filter((d) => pred(d.data())).map((d) => d.id));
          const prev = seen[key];
          seen[key] = ids;
          if (!prev) return; // 첫 스냅샷은 접속 시 검사(checkPendingHandovers)가 처리
          const hasNew = Array.from(ids).some((id) => !prev.has(id));
          if (!hasNew) return;
          if (key !== 'fixture') successorDismissedRef.current = false;
          else fixtureDismissedRef.current = false;
          checkPendingHandovers().catch(() => {});
        },
        () => {}
      );
    const unsubs = [
      watch('targetSuccessorEmail', 'duty', awaitingDuty),
      watch('targetSuccessorEmails', 'dutyMulti', awaitingDuty, 'array-contains'),
      watch('successorEmail', 'fixture', awaitingFixture),
    ];
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email, profile, loading, isParent, pathname]);

  // 안전점검 등 다른 자동 팝업과 겹치지 않도록 차례가 올 때만 표시
  const wantsPopup = Boolean(
    (isSuccessorOpen && successorDocs.length > 0) ||
      (isFixtureOpen && fixtureDocs.length > 0) ||
      (notice && isOpen && !isOpenedFromMessenger()) ||
      (statusOpen && !!pending && !isOpenedFromMessenger())
  );
  const canShowPopup = usePopupSlot('handover', wantsPopup);
  if (!canShowPopup) return null;

  return (
    <>
      {/* 1. 후임 인수자 수신 확인 팝업 모달 */}
      {isSuccessorOpen && successorDocs.length > 0 && profile && (
        <SuccessorHandoverPopupModal
          open={isSuccessorOpen}
          onOpenChange={open => {
            setIsSuccessorOpen(open);
            if (!open) {
              successorDismissedRef.current = true;
              // 인수자 확인 팝업이 닫히면 작성 공지 팝업 연쇄 검사
              checkPendingHandovers().catch(() => {});
            }
          }}
          documents={successorDocs}
          currentUserProfile={profile}
          onAllChecked={() => {
            setIsSuccessorOpen(false);
            checkPendingHandovers().catch(() => {});
          }}
        />
      )}

      {/* 1-2. 차년도 비품 인수자 확인·서명 팝업 모달 */}
      {!isSuccessorOpen && isFixtureOpen && fixtureDocs.length > 0 && profile && (
        <FixtureSuccessorPopupModal
          open={isFixtureOpen}
          onOpenChange={open => {
            setIsFixtureOpen(open);
            if (!open) {
              fixtureDismissedRef.current = true;
              setFixtureDocs([]);
              checkPendingHandovers().catch(() => {});
            }
          }}
          documents={fixtureDocs}
          currentUserProfile={profile}
        />
      )}

      {/* 2. 미제출 인계서 안내 (업무·비품 현황, 아직 제출하지 않은 인계서로만 바로가기) */}
      {!isSuccessorOpen && !isFixtureOpen && !isOpen && statusOpen && pending && !isOpenedFromMessenger() && (
        <HandoverPendingStatusDialog
          open={statusOpen}
          onOpenChange={setStatusOpen}
          title={pending.title}
          deadline={pending.deadline}
          deadlineInfo={getHandoverDeadlineInfo(pending.deadline)}
          duty={pending.duty}
          fixture={pending.fixture}
          onOpenDuty={openDutyWriter}
          onOpenFixture={openFixturePage}
        />
      )}

      {/* 3. 업무 인수인계서 간이 작성기 팝업 모달 ([작성하기]로 열림) */}
      {!isSuccessorOpen && !isFixtureOpen && notice && isOpen && !isOpenedFromMessenger() && user?.email && profile && (
        <HandoverPopupModal
          key={userDoc?.id || targetDuty || 'new_popup'}
          open={isOpen}
          onOpenChange={setIsOpen}
          notice={notice}
          currentUserProfile={profile}
          initialDoc={userDoc}
          defaultDuty={targetDuty}
          remainingDuties={remainingDuties}
          onSubmittedSuccess={async () => {
            const hasMore = await checkPendingHandovers(notice, true).catch(() => false);
            if (!hasMore) {
              setIsOpen(false);
            }
          }}
        />
      )}
    </>
  );
}
