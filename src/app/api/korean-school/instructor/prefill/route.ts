import { NextRequest, NextResponse } from 'next/server';
import { loadInstructorPrefill } from '@/lib/server/koreanSchoolPrefill';
import { StaffAuthError, resolveStaffCaller } from '@/lib/server/staffRequestAuth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** 한글학교 강사 신청서 불러오기 — 로그인한 앱 사용자 본인의 정보·이전 지원서만 */
export async function GET(req: NextRequest) {
  try {
    const caller = await resolveStaffCaller(req.headers);
    if (caller.isDevBypass) {
      return NextResponse.json({ success: false, error: '개발용 모의 로그인에서는 불러올 수 없습니다.' }, { status: 400, headers: NO_STORE });
    }
    const prefill = await loadInstructorPrefill(caller.email, caller.profile);
    return NextResponse.json({ success: true, prefill }, { headers: NO_STORE });
  } catch (err: any) {
    if (err instanceof StaffAuthError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status, headers: NO_STORE });
    }
    console.error('[api/korean-school/instructor/prefill] error:', err);
    return NextResponse.json({ success: false, error: '정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 500, headers: NO_STORE });
  }
}
