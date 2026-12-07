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
    return NextResponse.json({ success: false, error: '메신저 토큰 발급 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
