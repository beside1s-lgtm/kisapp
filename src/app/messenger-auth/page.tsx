'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { signInWithCustomToken } from 'firebase/auth';
import { useAuth } from '@/hooks/use-auth';
import { auth } from '@/lib/firebase';

/**
 * KIS 메신저 → 웹앱 바로가기 자동 로그인.
 * 메신저가 /messenger-auth?next=/경로#t=<커스텀토큰>&e=<이메일> 로 연다.
 * 메신저 계정은 웹앱 로그인(+OTP)을 거쳐 연결된 계정이므로, 같은 계정의 OTP 인증을 이어받는다.
 * 웹앱 로그인은 남아 있고 OTP 확인 기록(7일)만 만료된 경우에도, 메신저 토큰이 유효하면 이어받는다.
 * 토큰이 유효하지 않으면 OTP 확인 기록을 원래대로 되돌린다.
 */
/** OTP 확인 기록을 남기고, 되돌리는 함수를 돌려준다 */
function markOtpVerified(email: string): () => void {
  const key = `mfa_verified_${email}`;
  try {
    const before = [sessionStorage.getItem(key), localStorage.getItem(key)];
    sessionStorage.setItem(key, 'true');
    localStorage.setItem(key, Date.now().toString());
    return () => {
      [sessionStorage, localStorage].forEach((s, i) => {
        const v = before[i];
        if (v === null) s.removeItem(key);
        else s.setItem(key, v);
      });
    };
  } catch {
    return () => {};
  }
}

function MessengerAuthInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const [msg, setMsg] = useState('웹앱에 로그인하는 중…');

  useEffect(() => {
    const rawNext = params.get('next') || '/';
    const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const token = hash.get('t');
    const email = (hash.get('e') || '').trim().toLowerCase();
    // 토큰이 주소창·기록에 남지 않도록 즉시 지운다
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    // 메신저에서 연 웹앱 창 표시: 인수인계서 작성 요청은 메신저 팝업이 이미 알리므로 웹앱 작성 팝업을 띄우지 않는다
    try {
      sessionStorage.setItem('kis_opened_from_messenger', '1');
    } catch {}

    // 로그인은 남아 있지만 OTP 확인이 끝나지 않은 상태 (auth-provider 가 user 를 비워 둔다)
    const otpPending = !!auth.currentUser && !user;

    (async () => {
      try {
        if (token && email && (otpPending || auth.currentUser?.email?.toLowerCase() !== email)) {
          const undo = markOtpVerified(email);
          try {
            const cred = await signInWithCustomToken(auth, token);
            if (cred.user.email?.toLowerCase() !== email) throw new Error('메신저 계정과 일치하지 않습니다.');
          } catch (e) {
            undo();
            throw e;
          }
        }
        // 같은 계정으로 다시 로그인하면 로그인 상태 변경 알림이 오지 않으므로, 새로 열어 OTP 확인 기록을 반영한다
        if (otpPending) window.location.replace(next);
        else router.replace(next);
      } catch (e: any) {
        // 이어받지 못하면 해당 화면에서 평소처럼 OTP를 확인한다
        if (otpPending) {
          window.location.replace(next);
          return;
        }
        setMsg('자동 로그인에 실패했습니다: ' + (e?.message || String(e)));
      }
    })();
    // 처음 한 번만 (주소의 토큰은 읽는 즉시 지운다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">{msg}</div>;
}

export default function MessengerAuthPage() {
  return (
    <Suspense>
      <MessengerAuthInner />
    </Suspense>
  );
}
