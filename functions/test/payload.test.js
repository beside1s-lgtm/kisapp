// 휴대폰 알림 내용 규칙 검사: cd functions && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatPayload, clip, groupRoomTitle, inboxPayload, roomPushPlan, shouldPushInbox, toMs } from '../payload.js';

const NOW = Date.parse('2026-12-14T03:00:00Z');
const ts = (ms) => ({ toMillis: () => ms });
const msg = (over = {}) => ({ text: '안녕하세요', senderEmail: 'a@kshcm.net', senderName: '김교사', at: ts(NOW - 1000), ...over });

test('새 메시지: 보낸 사람을 뺀 참여자에게', () => {
  const after = { type: 'group', memberEmails: ['a@kshcm.net', 'b@kshcm.net', 'c@kshcm.net', 'b@kshcm.net'], lastMessage: msg() };
  assert.deepEqual(roomPushPlan(undefined, after, NOW).recipients, ['b@kshcm.net', 'c@kshcm.net']);
});

test('읽음 표시만 바뀌면 보내지 않음', () => {
  const lm = msg();
  const before = { memberEmails: ['a@kshcm.net', 'b@kshcm.net'], lastMessage: { ...lm, at: ts(NOW - 1000) } };
  const after = { ...before, lastRead: { 'b@kshcm,net': ts(NOW) } };
  assert.equal(roomPushPlan(before, after, NOW), null);
});

test('오래된 메시지·삭제된 방·보낸 사람 없음은 보내지 않음', () => {
  assert.equal(roomPushPlan(undefined, { memberEmails: ['a@kshcm.net', 'b@kshcm.net'], lastMessage: msg({ at: ts(NOW - 11 * 60 * 1000) }) }, NOW), null);
  assert.equal(roomPushPlan({ lastMessage: msg() }, undefined, NOW), null);
  assert.equal(roomPushPlan(undefined, { memberEmails: ['a@kshcm.net', 'b@kshcm.net'], lastMessage: { text: 'x', system: true, at: ts(NOW) } }, NOW), null);
  assert.equal(roomPushPlan(undefined, { memberEmails: ['a@kshcm.net'], lastMessage: msg() }, NOW), null);
});

test('1:1 대화 알림: 보낸 사람 이름이 제목', () => {
  const p = chatPayload('r1', { type: 'dm', lastMessage: msg({ text: '  내일   회의\n있나요? ' }) }, '');
  assert.equal(p.title, '김교사');
  assert.equal(p.body, '내일 회의 있나요?');
  assert.equal(p.tag, 'chat-r1');
  assert.deepEqual(p.nav, { type: 'chat', roomId: 'r1' });
});

test('그룹 대화 알림: 방 이름이 제목, 내용 앞에 보낸 사람', () => {
  const p = chatPayload('r2', { type: 'group', name: '3학년 협의회', lastMessage: msg() }, '');
  assert.equal(p.title, '3학년 협의회');
  assert.equal(p.body, '김교사: 안녕하세요');
  const sys = chatPayload('r2', { type: 'group', name: '3학년', lastMessage: msg({ system: true, text: '김교사님이 이교사님을 초대했습니다.' }) }, '');
  assert.equal(sys.body, '김교사님이 이교사님을 초대했습니다.');
});

test('이름 없는 그룹방 제목: 참여자 이름, 많으면 외 N명', () => {
  const nameOf = (e) => ({ 'a@kshcm.net': '김교사', 'b@kshcm.net': '이교사' })[e] || '';
  assert.equal(groupRoomTitle({ memberEmails: ['a@kshcm.net', 'b@kshcm.net'] }, nameOf), '김교사, 이교사');
  assert.equal(groupRoomTitle({ memberEmails: ['a@kshcm.net', 'b@kshcm.net', 'c@kshcm.net', 'd@kshcm.net', 'e@kshcm.net', 'f@kshcm.net'] }, nameOf), '김교사, 이교사, c, d 외 2명');
  assert.equal(groupRoomTitle({ name: '방', memberEmails: [] }, nameOf), '방');
  assert.equal(groupRoomTitle({ memberEmails: [] }, nameOf), '그룹 대화');
});

test('알림함 알림: 종류 표시·보낸 사람·바로가기 경로', () => {
  const p = inboxPayload('i1', { type: 'popup', source: 'approval_pending', title: '출장 신청', body: '제목: 출장 신청', fromName: '전자결재', link: '/inbox', createdAt: ts(NOW) });
  assert.equal(p.title, '[결재 요청] 출장 신청');
  assert.equal(p.body, '전자결재: 제목: 출장 신청');
  assert.deepEqual(p.nav, { type: 'popup', id: 'i1', link: '/inbox' });
  const n = inboxPayload('i2', { type: 'note', title: '회의 안내', body: '3시', fromName: '박교사', attachments: [{}], link: 'https://evil.example' });
  assert.equal(n.title, '[쪽지] 📎 회의 안내');
  assert.equal(n.nav.link, null);
  assert.equal(inboxPayload('i3', { type: 'popup', source: 'department_task', title: 'x' }).title, '[업무 요청] x');
});

test('알림함: 읽은 항목·오래된 항목은 보내지 않음', () => {
  assert.equal(shouldPushInbox({ read: true, createdAt: ts(NOW) }, NOW), false);
  assert.equal(shouldPushInbox({ read: false, createdAt: ts(NOW - 20 * 60 * 1000) }, NOW), false);
  assert.equal(shouldPushInbox({ read: false, createdAt: ts(NOW - 1000) }, NOW), true);
  assert.equal(shouldPushInbox({ read: false }, NOW), true); // 서버 시각이 아직 안 들어간 경우
  assert.equal(shouldPushInbox(undefined, NOW), false);
});

test('보조 함수', () => {
  assert.equal(clip('가나다라마', 4), '가나다…');
  assert.equal(toMs({ _seconds: 2 }), 2000);
  assert.equal(toMs('2026-01-01T00:00:00Z'), Date.parse('2026-01-01T00:00:00Z'));
  assert.equal(toMs(null), 0);
});
