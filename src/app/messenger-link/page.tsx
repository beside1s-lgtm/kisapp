'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';

/**
 * KIS 메신저(데스크탑) 로그인 연결 페이지.
 * 메신저가 ?port=&state= 로 이 페이지를 열면, 로그인한 교직원에게 커스텀 토큰을 발급해
 * http://127.0.0.1:{port}/callback 으로 넘겨준다. (메신저가 자기 PC에서 받는 루프백 주소)
 */
function MessengerLinkInner() {
  const params = useSearchParams();
  const port = Number(params.get('port'));
  const state = params.get('state') || '';
  const { user, profile, loading, googleSignIn } = useAuth();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const validRequest = Number.isInteger(port) && port > 1024 && port < 65536 && /^[a-f0-9]{32}$/.test(state);

  const connect = async () => {
    if (!user) return;
    setBusy(true);
    setMsg('');
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/messenger/token', { method: 'POST', headers: { Authorization: `Bearer ${idToken}` } });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || '토큰 발급 실패');
      window.location.href = `http://127.0.0.1:${port}/callback?state=${state}&token=${encodeURIComponent(json.token)}`;
    } catch (e: any) {
      setMsg(e.message || String(e));
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-sm rounded-xl border bg-white p-6 text-center space-y-4 shadow-sm">
        <h1 className="text-lg font-bold">KIS 메신저 연결</h1>
        {!validRequest ? (
          <p className="text-sm text-red-600">잘못된 접근입니다. KIS 메신저의 [로그인] 버튼으로 다시 시도해 주세요.</p>
        ) : loading ? (
          <p className="text-sm text-muted-foreground">로그인 정보를 확인하는 중…</p>
        ) : !user ? (
          <>
            <p className="text-sm text-muted-foreground">학교 교직원 계정으로 로그인해 주세요.</p>
            <Button className="w-full" onClick={googleSignIn}>Google 계정으로 로그인</Button>
          </>
        ) : (
          <>
            <p className="text-sm">
              <b>{profile?.name || user.email}</b> 선생님 계정으로 데스크탑 메신저를 연결합니다.
            </p>
            <Button className="w-full" disabled={busy} onClick={connect}>{busy ? '연결 중…' : '메신저 연결'}</Button>
          </>
        )}
        {msg && <p className="text-sm text-red-600">{msg}</p>}
      </div>
    </div>
  );
}

export default function MessengerLinkPage() {
  return (
    <Suspense>
      <MessengerLinkInner />
    </Suspense>
  );
}
