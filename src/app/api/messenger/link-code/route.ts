import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { resolveStaffCaller, StaffAuthError } from '@/lib/server/staffRequestAuth';
import { formatLinkCode, hashLinkCode, LINK_CODE_TTL_MS, LINK_CODES, newLinkCode } from '@/lib/server/messengerLinkCode';

/**
 * KIS 메신저 휴대폰 연결 코드 발급 (PC 화면 /messenger-phone 에서 호출).
 * 로그인한 교직원에게 5분 동안 한 번 쓸 수 있는 8자리 코드를 만든다. 이전에 만든 코드는 지운다.
 * 휴대폰은 /api/messenger/link-claim 으로 이 코드를 내고 같은 계정으로 로그인한다.
 */
export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const caller = await resolveStaffCaller(req.headers);
    if (caller.isDevBypass) {
      return NextResponse.json({ success: false, error: '개발용 우회 로그인으로는 휴대폰을 연결할 수 없습니다.' }, { status: 400 });
    }
    const db = getAdminDb();
    const col = db.collection(LINK_CODES);
    const old = await col.where('email', '==', caller.email).get();
    const batch = db.batch();
    old.forEach((d) => batch.delete(d.ref));
    const code = newLinkCode();
    const expiresAt = Date.now() + LINK_CODE_TTL_MS;
    batch.set(col.doc(hashLinkCode(code)), { email: caller.email, expiresAt, createdAt: Date.now() });
    await batch.commit();
    // expiresIn: 남은 시간(ms) — PC 시계가 틀려도 화면 카운트다운이 맞도록
    return NextResponse.json(
      { success: true, code: formatLinkCode(code), expiresAt, expiresIn: LINK_CODE_TTL_MS },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (err instanceof StaffAuthError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error('[messenger/link-code] 오류:', err);
    return NextResponse.json({ success: false, error: '연결 코드를 만들지 못했습니다.' }, { status: 500 });
  }
}
