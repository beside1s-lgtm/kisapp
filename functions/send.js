// KIS 메신저 휴대폰 알림 — 등록된 기기로 웹 푸시 보내기
import { sendNotification } from 'web-push';
import { devicePayload, toMs } from './payload.js';

const DEVICES = 'messenger_push_devices';
const VAPID_DOC = 'messenger_secrets/webpush'; // 웹앱 /api/messenger/push 가 처음 필요할 때 만든다
const PC_ON_MS = 5 * 60 * 1000; // PC 메신저가 2분마다 messenger_presence 갱신 → 5분 안이면 실행 중 (웹앱과 같은 기준)

let vapid = null;
async function getVapid(db) {
  if (vapid) return vapid;
  const d = (await db.doc(VAPID_DOC).get()).data();
  if (!d?.publicKey || !d?.privateKey) return null; // 아직 휴대폰을 등록한 사람이 없음
  vapid = { subject: 'https://app.cjwave.kr', publicKey: d.publicKey, privateKey: d.privateKey };
  return vapid;
}

/** 받는 사람들의 알림 기기 목록 (이메일 30명씩 조회) */
export async function devicesOf(db, emails) {
  const list = [];
  for (let i = 0; i < emails.length; i += 30) {
    const snap = await db.collection(DEVICES).where('email', 'in', emails.slice(i, i + 30)).get();
    snap.forEach((d) => list.push({ ref: d.ref, ...d.data() }));
  }
  return list;
}

/** 'PC 메신저를 켜 둔 동안 휴대폰 알림 받지 않기' 를 켠 사람 중 지금 PC 메신저가 켜진 사람 */
async function pcOnline(db, emails, now) {
  const on = new Set();
  if (!emails.length) return on;
  const snaps = await db.getAll(...emails.map((e) => db.collection('messenger_presence').doc(e)));
  snaps.forEach((s) => {
    const t = toMs(s.data()?.lastSeen);
    if (t && now - t < PC_ON_MS) on.add(s.id);
  });
  return on;
}

/** 이메일 목록의 모든 기기로 같은 알림을 보낸다. 사라진 구독(404·410)은 지운다. */
export async function pushToUsers(db, emails, payload, logger) {
  if (!emails.length) return { devices: 0, sent: 0 };
  const devices = (await devicesOf(db, emails)).filter((d) => d.endpoint && d.keys?.p256dh && d.keys?.auth);
  if (!devices.length) return { devices: 0, sent: 0 };
  const keys = await getVapid(db);
  if (!keys) return { devices: devices.length, sent: 0 };
  const now = Date.now();
  const muted = await pcOnline(db, [...new Set(devices.filter((d) => d.pcMute).map((d) => d.email))], now);
  let sent = 0;
  await Promise.all(devices.map(async (d) => {
    if (d.pcMute && muted.has(d.email)) return;
    const dp = devicePayload(payload, d, now); // 기기별 설정: 받을 종류·미리 보기·소리·방해 금지 시간
    if (!dp) return;
    try {
      await sendNotification({ endpoint: d.endpoint, keys: d.keys }, JSON.stringify(dp), {
        vapidDetails: keys,
        TTL: 24 * 3600,
        urgency: 'high',
        timeout: 10000,
      });
      sent++;
    } catch (e) {
      const status = e?.statusCode;
      if (status === 404 || status === 410) {
        await d.ref.delete().catch(() => {}); // 앱 삭제·알림 해제 등으로 없어진 구독
      } else {
        logger.warn('휴대폰 알림 전송 실패', { status, platform: d.platform, host: safeHost(d.endpoint), message: String(e?.body || e?.message || e).slice(0, 300) });
      }
    }
  }));
  return { devices: devices.length, sent };
}

function safeHost(u) {
  try { return new URL(u).host; } catch { return ''; }
}
