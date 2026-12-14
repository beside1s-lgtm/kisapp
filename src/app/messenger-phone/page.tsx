'use client';

import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Loader2, RefreshCw, Smartphone } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';

/**
 * KIS 메신저 휴대폰 연결 (PC 화면).
 * PC 메신저의 [휴대폰 연결] 버튼이나 웹앱에서 연다. 로그인한 교직원에게 5분짜리 1회용 연결 코드와 QR을 보여 주고,
 * 휴대폰의 KIS 메신저(/messenger)에서 그 코드를 입력하면 같은 계정으로 로그인된다.
 */
interface CodeState {
  code: string;
  until: number;
  qr: string;
}

export default function MessengerPhonePage() {
  const { user, profile, loading, googleSignIn } = useAuth();
  const [state, setState] = useState<CodeState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const appUrl = typeof window === 'undefined' ? '' : `${window.location.host}/messenger`;

  const issue = useCallback(async () => {
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/messenger/link-code', { method: 'POST', headers: { Authorization: `Bearer ${idToken}` } });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || '연결 코드를 만들지 못했습니다.');
      const raw = String(json.code).replace('-', '');
      const qr = await QRCode.toDataURL(`${window.location.origin}/messenger/index.html?code=${raw}`, { width: 200, margin: 1 });
      setState({ code: json.code, until: Date.now() + Number(json.expiresIn || 300000), qr });
      setNow(Date.now());
    } catch (e) {
      setState(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [user]);

  useEffect(() => {
    if (user && !state && !busy && !error) issue();
  }, [user, state, busy, error, issue]);

  useEffect(() => {
    if (!state) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [state]);

  const left = state ? Math.max(0, Math.round((state.until - now) / 1000)) : 0;
  const expired = !!state && left === 0;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 px-4 py-8 flex justify-center">
      <div className="w-full max-w-md space-y-4">
        <div className="rounded-xl border bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-primary" aria-hidden />
            <h1 className="text-lg font-bold">휴대폰에서 KIS 메신저 쓰기</h1>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">로그인 정보를 확인하는 중…</p>
          ) : !user ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">학교 교직원 계정으로 로그인하면 휴대폰 연결 코드를 받을 수 있습니다.</p>
              <Button className="w-full h-11" onClick={googleSignIn}>Google 계정으로 로그인</Button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm">
                <b>{profile?.name || user.email}</b> 선생님 계정으로 휴대폰 메신저에 로그인합니다.
              </p>
              {error ? (
                <div className="space-y-3">
                  <p className="text-sm text-destructive" role="alert">{error}</p>
                  <Button variant="outline" className="w-full h-11" onClick={issue} disabled={busy}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} 다시 시도
                  </Button>
                </div>
              ) : !state ? (
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> 연결 코드를 만드는 중…
                </p>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <img
                    src={state.qr}
                    alt="휴대폰 메신저 연결 QR 코드"
                    width={168}
                    height={168}
                    className={`rounded-lg border shrink-0 ${expired ? 'opacity-20' : ''}`}
                  />
                  <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
                    <div className="text-xs font-semibold text-muted-foreground">연결 코드</div>
                    <div
                      className={`font-mono text-3xl font-bold tracking-[0.2em] whitespace-nowrap ${expired ? 'line-through text-muted-foreground' : ''}`}
                      aria-live="polite"
                    >
                      {state.code}
                    </div>
                    <div className={`text-sm ${expired ? 'text-destructive font-semibold' : left <= 60 ? 'text-destructive' : 'text-muted-foreground'}`}>
                      {expired ? '시간이 지났습니다. 새 코드를 받아 주세요.' : `${Math.floor(left / 60)}분 ${String(left % 60).padStart(2, '0')}초 동안, 한 번만 쓸 수 있습니다.`}
                    </div>
                    <Button variant={expired ? 'default' : 'outline'} size="sm" className="h-9" onClick={issue} disabled={busy}>
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} 새 코드 받기
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-white p-6 shadow-sm space-y-3 text-sm leading-relaxed break-keep">
          <h2 className="font-bold">연결 방법</h2>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>휴대폰 카메라로 위 QR 코드를 찍거나, 휴대폰 인터넷 주소창에 <b className="font-mono">{appUrl}</b> 를 입력해 엽니다.</li>
            <li>
              <b>앱으로 설치</b>합니다. 아이폰: 사파리 아래쪽 <b>공유</b> 버튼 → <b>홈 화면에 추가</b>. 안드로이드: 크롬 화면의 <b>[앱 설치]</b> 또는 메뉴(⋮) → <b>앱 설치(홈 화면에 추가)</b>.
            </li>
            <li>홈 화면에 생긴 <b>KIS 메신저</b>를 열고, 위의 <b>연결 코드 8자리</b>를 입력합니다.</li>
            <li>처음 열 때 <b>알림 허용</b>을 눌러야 대화·쪽지·결재 알림이 휴대폰으로 옵니다.</li>
          </ol>
          <p className="text-xs text-muted-foreground">
            아이폰은 iOS 16.4 이상에서, 홈 화면에 추가한 앱으로 열어야 알림을 받을 수 있습니다. 연결 코드는 다른 사람에게 알려 주지 마세요.
          </p>
        </div>
      </div>
    </div>
  );
}
