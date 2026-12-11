'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { isApprovalActivityPath, setApprovalActivity } from '@/lib/services/messengerService';

const BEAT_MS = 60 * 1000; // 결재 중 표시 갱신 주기
const IDLE_MS = 2 * 60 * 1000; // 이만큼 손대지 않으면 결재 중이 아닌 것으로 본다

/**
 * '결재 중' 표시: 결재 화면(결재함·문서 보기·방과후 증빙 결재)을 보면서 실제로 조작(클릭·키 입력·스크롤)하는 동안
 * 1분마다 messenger_prefs/{email}.approvingAt 을 갱신한다. KIS 메신저는 이 표시가 살아 있는 동안
 * 결재·업무 알림 팝업을 띄우지 않고 모아 두었다가 결재가 끝나면 묶음 팝업 하나로 띄운다.
 * - 결재 화면을 띄워 두기만 하고 2분 넘게 손대지 않으면 갱신을 멈춘다 (화면을 종일 열어 둬도 알림이 막히지 않게)
 * - 결재 화면을 벗어나면 바로 해제한다 (결재함 ↔ 문서 보기 이동은 한 번의 결재로 이어서 본다)
 */
export function useApprovalActivityBeacon(email?: string | null) {
  const pathname = usePathname();
  const key = (email || '').trim().toLowerCase();
  const active = !!key && isApprovalActivityPath(pathname);

  useEffect(() => {
    if (!active) return;
    let lastInput = Date.now(); // 결재 화면에 들어온 것 자체를 조작으로 본다
    let lastSent = 0;
    let marked = false;
    const beat = () => {
      const now = Date.now();
      if (document.visibilityState !== 'visible' || now - lastInput > IDLE_MS) return;
      if (now - lastSent < BEAT_MS - 1000) return;
      lastSent = now;
      marked = true;
      setApprovalActivity(key, true).catch(() => {});
    };
    const onInput = () => {
      lastInput = Date.now();
      beat();
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    beat();
    const timer = setInterval(beat, BEAT_MS);
    events.forEach((ev) => window.addEventListener(ev, onInput, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', beat);
    return () => {
      clearInterval(timer);
      events.forEach((ev) => window.removeEventListener(ev, onInput, true));
      document.removeEventListener('visibilitychange', beat);
      if (marked) setApprovalActivity(key, false).catch(() => {});
    };
  }, [active, key]);
}
