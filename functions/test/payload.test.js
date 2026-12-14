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

// ── 기기별 알림 설정 ──
import { devicePayload, inQuietHours, pushKind } from '../payload.js';

test('알림 종류 분류', () => {
  assert.equal(pushKind({ source: 'approval_pending' }), 'work');
  assert.equal(pushKind({ source: 'department_task' }), 'work');
  assert.equal(pushKind({ type: 'note' }), 'note');
  assert.equal(pushKind({ type: 'notice' }), 'note');
  assert.equal(pushKind({ type: 'survey' }), 'survey');
  assert.equal(pushKind({ type: 'popup', source: 'calendar' }), 'other');
  assert.equal(inboxPayload('n1', { type: 'note', title: 't' }).kind, 'note');
  assert.equal(chatPayload('r', { type: 'dm', lastMessage: msg() }, '').kind, 'chat');
});

test('설정 없는 기기(예전 등록)는 모두 받고, 끈 종류·전체 끄기는 보내지 않음', () => {
  const p = chatPayload('r', { type: 'dm', lastMessage: msg() }, '');
  assert.equal(devicePayload(p, {}, NOW).body, '안녕하세요');
  assert.equal(devicePayload(p, { prefs: { chat: false } }, NOW), null);
  assert.equal(devicePayload(p, { prefs: { on: false } }, NOW), null);
  assert.notEqual(devicePayload(p, { prefs: { note: false } }, NOW), null);
});

test('미리 보기 끄기·조용히 받기', () => {
  const p = inboxPayload('a', { type: 'popup', source: 'approval_pending', title: '출장 신청', fromName: '김교사', body: '확인 부탁' });
  const d = devicePayload(p, { prefs: { preview: false, silent: true } }, NOW);
  assert.equal(d.title, 'KIS 메신저');
  assert.equal(d.body, '새 결재·업무 요청이 있습니다.');
  assert.equal(d.silent, true);
  assert.equal(d.nav.id, 'a');
});

test('방해 금지 시간 (기기 시간대 기준, 자정 넘김 포함)', () => {
  const at = (h, m = 0) => Date.UTC(2026, 11, 14, h - 7, m); // UTC+7 현지 시각
  const q = { quiet: true, qs: '22:00', qe: '07:00' };
  assert.equal(inQuietHours(q, 420, at(23)), true);
  assert.equal(inQuietHours(q, 420, at(6, 59)), true);
  assert.equal(inQuietHours(q, 420, at(7)), false);
  assert.equal(inQuietHours(q, 420, at(12)), false);
  assert.equal(inQuietHours({ quiet: true, qs: '12:00', qe: '13:00' }, 420, at(12, 30)), true);
  assert.equal(inQuietHours({ ...q, quiet: false }, 420, at(23)), false);
  const p = chatPayload('r', { type: 'dm', lastMessage: msg() }, '');
  assert.equal(devicePayload(p, { prefs: q, tzOffset: 420 }, at(23)).silent, true);
  assert.equal(devicePayload(p, { prefs: q, tzOffset: 420 }, at(9)).silent, false);
});
