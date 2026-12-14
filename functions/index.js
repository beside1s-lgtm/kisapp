// KIS 메신저 휴대폰 알림 (Cloud Functions, Firestore 트리거)
//   messengerPushRoom  : 대화방에 새 메시지 → 보낸 사람을 뺀 참여자의 휴대폰으로
//   messengerPushInbox : 알림함에 새 항목(쪽지·공지·결재·업무 요청·설문 등) → 받는 사람의 휴대폰으로
// 휴대폰 메신저(/messenger)에서 알림을 허용하면 기기가 messenger_push_devices 에 등록된다.
// 배포: firebase deploy --only functions:messenger-push --project studio-9153973571-7837c
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions, logger } from 'firebase-functions';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/firestore';
import { chatPayload, groupRoomTitle, inboxPayload, roomPushPlan, shouldPushInbox } from './payload.js';
import { pushToUsers } from './send.js';

initializeApp();
// Firestore 위치(asia-southeast1)와 같은 지역
setGlobalOptions({ region: 'asia-southeast1', maxInstances: 10 });

const db = getFirestore();

// 이름 없는 그룹방 제목용 교직원 이름 (함수 인스턴스 안에서 10분 기억)
const names = new Map();
async function loadNames(emails) {
  const now = Date.now();
  const need = emails.filter((e) => !(names.get(e)?.until > now));
  if (need.length) {
    const snaps = await db.getAll(...need.map((e) => db.collection('users').doc(e)));
    snaps.forEach((s) => names.set(s.id, { name: s.data()?.name || '', until: now + 10 * 60 * 1000 }));
  }
  return (e) => names.get(e)?.name || '';
}

export const messengerPushRoom = onDocumentWritten('messenger_rooms/{roomId}', async (event) => {
  const before = event.data?.before?.data();
  const after = event.data?.after?.data();
  const plan = roomPushPlan(before, after);
  if (!plan) return;
  const roomId = event.params.roomId;
  let title = '';
  if (after.type !== 'dm' && !after.name) {
    const nameOf = await loadNames((after.memberEmails || []).slice(0, 4));
    title = groupRoomTitle(after, nameOf);
  }
  const r = await pushToUsers(db, plan.recipients, chatPayload(roomId, after, title), logger);
  if (r.sent) logger.info('대화 알림', { roomId, recipients: plan.recipients.length, ...r });
});

export const messengerPushInbox = onDocumentCreated('messenger_inbox/{email}/items/{itemId}', async (event) => {
  const it = event.data?.data();
  if (!shouldPushInbox(it)) return;
  const { email, itemId } = event.params;
  const r = await pushToUsers(db, [email], inboxPayload(itemId, it), logger);
  if (r.sent) logger.info('알림함 알림', { source: it.source || it.type, ...r });
});
