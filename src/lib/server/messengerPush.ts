import { generateKeyPairSync } from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/server/firebaseAdmin';

/**
 * KIS 메신저 휴대폰(웹) 알림 — 서버 공용.
 * - VAPID 키: messenger_secrets/webpush (서버 전용 — Firestore 규칙에 없으므로 앱에서는 읽을 수 없음)
 *   처음 필요할 때 만들고, 알림을 보내는 Cloud Functions(functions/ messengerPush*)도 같은 키를 쓴다.
 * - 알림 받을 기기: messenger_push_devices/{deviceId} { email, endpoint, keys, platform, pcMute }
 *   기기마다 문서 하나라서, 같은 휴대폰에서 다른 계정으로 로그인하면 그 계정으로 바뀐다.
 */
export const VAPID_DOC = 'messenger_secrets/webpush';
export const DEVICES = 'messenger_push_devices';

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

const b64url = (buf: Buffer) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/** P-256 키 쌍 → 웹 푸시 형식(공개키 65바이트·개인키 32바이트, base64url) */
function generateVapidKeys(): VapidKeys {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pub = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
  const priv = privateKey.export({ format: 'jwk' }) as { d: string };
  return {
    publicKey: b64url(Buffer.concat([Buffer.from([4]), fromB64url(pub.x), fromB64url(pub.y)])),
    privateKey: priv.d,
  };
}

let cached: VapidKeys | null = null;
export async function getOrCreateVapidKeys(): Promise<VapidKeys> {
  if (cached) return cached;
  const ref = getAdminDb().doc(VAPID_DOC);
  const snap = await ref.get();
  const d = snap.data();
  if (d?.publicKey && d?.privateKey) return (cached = { publicKey: d.publicKey, privateKey: d.privateKey });
  const keys = generateVapidKeys();
  try {
    await ref.create({ ...keys, createdAt: FieldValue.serverTimestamp() });
    return (cached = keys);
  } catch {
    // 동시에 다른 요청이 먼저 만들었으면 그 키를 쓴다
    const again = (await ref.get()).data();
    if (!again?.publicKey) throw new Error('알림 키를 준비하지 못했습니다.');
    return (cached = { publicKey: again.publicKey, privateKey: again.privateKey });
  }
}
