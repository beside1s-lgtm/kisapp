import { NextRequest, NextResponse } from 'next/server';
import { ParentApplicationDaysError, getParentApplicationDays } from '@/lib/server/parentApplicationDays';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** 학부모 화면의 자녀 연간 누적 체험학습·결석 일수 (학생 이름이 주소에 남지 않도록 POST로 받는다) */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const days = await getParentApplicationDays(req.headers.get('authorization'), body, body?.devProfile);
    return NextResponse.json({ success: true, ...days }, { headers: NO_STORE });
  } catch (err: any) {
    if (err instanceof ParentApplicationDaysError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status, headers: NO_STORE });
    }
    console.error('[api/parents/application-days] error:', err);
    return NextResponse.json({ success: false, error: '누적 일수를 불러오지 못했습니다.' }, { status: 500, headers: NO_STORE });
  }
}
