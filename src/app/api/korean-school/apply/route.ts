import { NextRequest, NextResponse } from 'next/server';
import { KsPublicError, getActiveTermAdmin, submitStudentApplication, toPublicInfo } from '@/lib/server/koreanSchoolPublic';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** 한글학교 수강 신청 안내 (현재 운영 학기, 신청 기간 상태) — 로그인 불필요 */
export async function GET() {
  try {
    const term = await getActiveTermAdmin();
    return NextResponse.json({ success: true, term: term ? toPublicInfo(term, 'student') : null }, { headers: NO_STORE });
  } catch (err) {
    console.error('[api/korean-school/apply] GET error:', err);
    return NextResponse.json({ success: false, error: '신청 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 500, headers: NO_STORE });
  }
}

/** 한글학교 수강 신청 접수 — 로그인 불필요, 서버 시각 기준 기간 판정 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const result = await submitStudentApplication(body);
    return NextResponse.json({ success: true, ...result }, { headers: NO_STORE });
  } catch (err: any) {
    if (err instanceof KsPublicError) {
      return NextResponse.json({ success: false, errorCode: err.code, field: err.field, error: err.message }, { status: err.status, headers: NO_STORE });
    }
    console.error('[api/korean-school/apply] POST error:', err);
    return NextResponse.json({ success: false, errorCode: 'UNKNOWN', error: '신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 500, headers: NO_STORE });
  }
}
