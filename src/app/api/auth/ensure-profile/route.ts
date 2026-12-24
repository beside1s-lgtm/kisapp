import { NextRequest, NextResponse } from 'next/server';
import { EnsureProfileError, ensureUserProfile } from '@/lib/server/ensureUserProfile';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** 로그인 직후 본인 계정의 권한 항목 보정 (화면에서는 규칙상 저장할 수 없는 항목) */
export async function POST(req: NextRequest) {
  try {
    const result = await ensureUserProfile(req.headers.get('authorization'));
    return NextResponse.json({ success: true, ...result }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof EnsureProfileError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status, headers: NO_STORE });
    }
    console.error('[api/auth/ensure-profile] error:', err);
    return NextResponse.json({ success: false, error: '계정 정보를 확인하지 못했습니다.' }, { status: 500, headers: NO_STORE });
  }
}
