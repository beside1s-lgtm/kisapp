import { NextResponse } from 'next/server';
import { getAdminAuth } from '@/lib/server/firebaseAdmin';
import { resolveStaffCaller, StaffAuthError } from '@/lib/server/staffRequestAuth';

/**
 * KIS 메신저(데스크탑) 로그인 연동.
 * 웹앱에 로그인한 교직원의 ID 토큰을 확인하고, 같은 Firebase uid 로 로그인할 수 있는 커스텀 토큰을 발급한다.
 */
export async function POST(req: Request) {
  try {
    const caller = await resolveStaffCaller(req.headers);
    if (caller.isDevBypass) {
      return NextResponse.json({ success: false, error: '개발용 우회 로그인으로는 메신저를 연결할 수 없습니다.' }, { status: 400 });
    }
    const user = await getAdminAuth().getUserByEmail(caller.email);
    const token = await getAdminAuth().createCustomToken(user.uid, { messenger: true });
    return NextResponse.json({ success: true, token, email: caller.email });
  } catch (err) {
    if (err instanceof StaffAuthError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error('[messenger/token] 오류:', err);
    const code = String((err as any)?.code || (err as any)?.errorInfo?.code || 'unknown');
    const detail = String((err as any)?.message || '').slice(0, 300);
    return NextResponse.json(
      {
        success: false,
        error: `메신저 토큰 발급 중 오류가 발생했습니다. (${code})${describeTokenError(code, detail)}`,
        code,
        detail,
      },
      { status: 500 },
    );
  }
}

/** 운영(App Hosting, ADC) 환경에서 자주 나는 커스텀 토큰 발급 실패 원인 안내 */
function describeTokenError(code: string, detail: string): string {
  const text = `${code} ${detail}`;
  if (/SERVICE_DISABLED|iamcredentials|has not been used|is disabled/i.test(text)) {
    return ' - IAM Service Account Credentials API가 꺼져 있습니다. 시스템 관리자에게 문의하세요.';
  }
  if (/signBlob|Permission .*denied|PERMISSION_DENIED|insufficient-permission/i.test(text)) {
    return ' - 서버 실행 계정에 토큰 서명 권한(서비스 계정 토큰 생성자)이 없습니다. 시스템 관리자에게 문의하세요.';
  }
  if (/user-not-found/i.test(text)) {
    return ' - 로그인 계정을 Firebase 인증에서 찾을 수 없습니다.';
  }
  return '';
}
