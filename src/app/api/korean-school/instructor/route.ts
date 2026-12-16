import { NextRequest, NextResponse } from 'next/server';
import { KsPublicError, getActiveTermAdmin, submitInstructorApplication, toPublicInfo } from '@/lib/server/koreanSchoolPublic';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** 한글학교 강사 모집 안내 (현재 운영 학기, 모집 기간 상태) — 로그인 불필요 */
export async function GET() {
  try {
    const term = await getActiveTermAdmin();
    return NextResponse.json({ success: true, term: term ? toPublicInfo(term, 'instructor') : null }, { headers: NO_STORE });
  } catch (err) {
    console.error('[api/korean-school/instructor] GET error:', err);
    return NextResponse.json({ success: false, error: '모집 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 500, headers: NO_STORE });
  }
}

/** 한글학교 강사 신청 접수 — 로그인 불필요 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const result = await submitInstructorApplication(body);
    return NextResponse.json({ success: true, ...result }, { headers: NO_STORE });
  } catch (err: any) {
    if (err instanceof KsPublicError) {
      return NextResponse.json({ success: false, errorCode: err.code, field: err.field, error: err.message }, { status: err.status, headers: NO_STORE });
    }
    console.error('[api/korean-school/instructor] POST error:', err);
    return NextResponse.json({ success: false, errorCode: 'UNKNOWN', error: '신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 500, headers: NO_STORE });
  }
}
