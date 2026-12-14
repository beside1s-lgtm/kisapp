import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { resolveStaffCaller, StaffAuthError } from '@/lib/server/staffRequestAuth';
import { DEVICES, getOrCreateVapidKeys } from '@/lib/server/messengerPush';

/**
 * KIS 메신저 휴대폰(웹) 알림 기기 등록.
 * - GET: 웹 푸시 공개키 (구독할 때 필요, 로그인 불필요)
 * - POST { deviceId, subscription, platform, pcMute }: 이 기기를 내 알림 기기로 등록 (교직원 로그인)
 * - POST { action: 'test' }: 잠시 뒤 내 알림함에 테스트 알림을 넣는다 → Cloud Functions 가 휴대폰으로 보냄
 * - DELETE { deviceId }: 이 기기 해제 (로그아웃)
 */
export const runtime = 'nodejs';

const DEVICE_ID = /^[a-f0-9]{32}$/;
const fail = (status: number, error: string) => NextResponse.json({ success: false, error }, { status });

export async function GET() {
  try {
    const { publicKey } = await getOrCreateVapidKeys();
    return NextResponse.json({ success: true, publicKey }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[messenger/push] 키 오류:', err);
    return fail(500, '알림 서버 키를 준비하지 못했습니다.');
  }
}

export async function POST(req: Request) {
  try {
    const caller = await resolveStaffCaller(req.headers);
    if (caller.isDevBypass) return fail(400, '개발용 우회 로그인으로는 알림을 등록할 수 없습니다.');
    const body = await req.json().catch(() => ({}));

    if (body?.action === 'test') {
      // 앱을 닫고 기다릴 시간을 준 뒤 알림함에 넣는다 (화면에 떠 있으면 휴대폰 알림 대신 화면 알림 카드로 보임)
      await new Promise((r) => setTimeout(r, 5000));
      await getAdminDb().collection('messenger_inbox').doc(caller.email).collection('items').add({
        type: 'popup',
        source: 'push_test',
        title: '휴대폰 알림 테스트',
        body: '휴대폰 알림이 정상적으로 도착했습니다. 이 알림은 삭제해도 됩니다.',
        fromName: 'KIS 메신저',
        read: false,
        popped: true, // PC 메신저에는 팝업으로 띄우지 않음
        createdAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ success: true });
    }

    const deviceId = String(body?.deviceId || '');
    const sub = body?.subscription || {};
    const endpoint = String(sub.endpoint || '');
    const p256dh = String(sub.keys?.p256dh || '');
    const auth = String(sub.keys?.auth || '');
    if (!DEVICE_ID.test(deviceId)) return fail(400, '기기 정보가 올바르지 않습니다.');
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1024 || !p256dh || p256dh.length > 200 || !auth || auth.length > 100) {
      return fail(400, '알림 구독 정보가 올바르지 않습니다.');
    }
    const platform = ['ios', 'android', 'web'].includes(body?.platform) ? body.platform : 'web';
    await getAdminDb().collection(DEVICES).doc(deviceId).set({
      email: caller.email,
      endpoint,
      keys: { p256dh, auth },
      platform,
      pcMute: body?.pcMute === true,
      ua: String(req.headers.get('user-agent') || '').slice(0, 200),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof StaffAuthError) return fail(err.status, err.message);
    console.error('[messenger/push] 등록 오류:', err);
    return fail(500, '알림 기기를 등록하지 못했습니다.');
  }
}

export async function DELETE(req: Request) {
  try {
    const caller = await resolveStaffCaller(req.headers);
    const body = await req.json().catch(() => ({}));
    const deviceId = String(body?.deviceId || '');
    if (!DEVICE_ID.test(deviceId)) return fail(400, '기기 정보가 올바르지 않습니다.');
    const ref = getAdminDb().collection(DEVICES).doc(deviceId);
    const snap = await ref.get();
    if (snap.exists && snap.data()?.email === caller.email) await ref.delete();
    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof StaffAuthError) return fail(err.status, err.message);
    console.error('[messenger/push] 해제 오류:', err);
    return fail(500, '알림 기기를 해제하지 못했습니다.');
  }
}
