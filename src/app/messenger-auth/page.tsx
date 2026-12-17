'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { signInWithCustomToken } from 'firebase/auth';
import { auth } from '@/lib/firebase';

/**
 * KIS 메신저 → 웹앱 바로가기 자동 로그인.
 * 메신저가 /messenger-auth?next=/경로#t=<커스텀토큰>&e=<이메일> 로 연다.
 * 메신저 계정은 웹앱 로그인(+OTP)을 거쳐 연결된 계정이므로, 같은 계정의 OTP 인증을 이어받는다.
 */
function MessengerAuthInner() {
  const router = useRouter();
  const params = useSearchParams();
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

    (async () => {
      try {
        if (token && email && auth.currentUser?.email?.toLowerCase() !== email) {
          try {
            const key = `mfa_verified_${email}`;
            sessionStorage.setItem(key, 'true');
            localStorage.setItem(key, Date.now().toString());
          } catch {}
          await signInWithCustomToken(auth, token);
        }
        router.replace(next);
      } catch (e: any) {
        setMsg('자동 로그인에 실패했습니다: ' + (e?.message || String(e)));
      }
    })();
  }, [params, router]);

  return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">{msg}</div>;
}

export default function MessengerAuthPage() {
  return (
    <Suspense>
      <MessengerAuthInner />
    </Suspense>
  );
}
