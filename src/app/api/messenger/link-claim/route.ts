import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/server/firebaseAdmin';
import { hashLinkCode, isLinkCode, LINK_CODES, normalizeLinkCode } from '@/lib/server/messengerLinkCode';

/**
 * KIS 메신저 휴대폰 로그인: PC에서 받은 연결 코드를 내면 같은 계정의 로그인 토큰을 준다.
 * (로그인 전 화면에서 부르므로 인증 없음 — 코드 자체가 5분·1회용 비밀번호 역할)
 * 코드는 쓰는 즉시 지운다. 틀린 입력이 너무 잦으면 잠시 막는다.
 */
export const runtime = 'nodejs';

const NON_STAFF_ROLES = ['학부모', '학생', 'parent', 'student'];
const WRONG = '연결 코드가 맞지 않거나 시간이 지났습니다. PC에서 새 코드를 받아 다시 입력해 주세요.';

// 서버 인스턴스별 간단한 실패 제한 (IP당 10분에 20회)
const failures = new Map<string, { n: number; until: number }>();
function tooMany(ip: string) {
  const f = failures.get(ip);
  return !!f && f.until > Date.now() && f.n >= 20;
}
function recordFail(ip: string) {
  const now = Date.now();
  const f = failures.get(ip);
  if (!f || f.until < now) failures.set(ip, { n: 1, until: now + 10 * 60 * 1000 });
  else f.n++;
  if (failures.size > 5000) failures.clear();
}

export async function POST(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (tooMany(ip)) {
    return NextResponse.json({ success: false, error: '잘못된 입력이 많아 잠시 막았습니다. 10분 뒤에 다시 시도해 주세요.' }, { status: 429 });
  }
  try {
    const body = await req.json().catch(() => ({}));
    const code = normalizeLinkCode(body?.code);
    if (!isLinkCode(code)) {
      recordFail(ip);
      return NextResponse.json({ success: false, error: WRONG }, { status: 400 });
    }
    const db = getAdminDb();
    const ref = db.collection(LINK_CODES).doc(hashLinkCode(code));
    // 코드는 한 번만: 읽으면서 바로 지운다
    const data = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      tx.delete(ref);
      return snap.data() as { email?: string; expiresAt?: number };
    });
    if (!data?.email || !data.expiresAt || data.expiresAt < Date.now()) {
      recordFail(ip);
      return NextResponse.json({ success: false, error: WRONG }, { status: 400 });
    }
    // 코드를 만든 뒤 교직원에서 빠졌으면 거부 (프로필·인증 계정 조회는 동시에)
    const [profileSnap, user] = await Promise.all([
      db.collection('users').doc(data.email).get(),
      getAdminAuth().getUserByEmail(data.email),
    ]);
    const profile = profileSnap.data();
    if (!profile || (NON_STAFF_ROLES.includes(String(profile.role || '')) && !profile.isAdmin)) {
      return NextResponse.json({ success: false, error: '교직원 계정만 사용할 수 있습니다.' }, { status: 403 });
    }
    const token = await getAdminAuth().createCustomToken(user.uid, { messenger: true });
    return NextResponse.json({ success: true, token, email: data.email }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[messenger/link-claim] 오류:', err);
    return NextResponse.json({ success: false, error: '로그인 처리 중 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.' }, { status: 500 });
  }
}
