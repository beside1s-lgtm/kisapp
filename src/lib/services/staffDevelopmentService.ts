/**
 * 교원 서비스 > 연수/자기계발 서비스
 * - staff_development/{groupId} 에 연수 · 동아리 · 연구회를 저장한다.
 * - 학년도 단일 조건 쿼리 후 메모리 정렬 (복합 인덱스 불필요).
 * - 참여/탈퇴는 트랜잭션으로 정원 초과와 동시 수정 충돌을 막는다.
 */
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { sendMessengerPopup } from '@/lib/services/messengerService';
import type {
  StaffDevActivity,
  StaffDevGroup,
  StaffDevGroupInput,
  StaffDevMember,
} from '@/lib/types/staffDevelopment';

const COL = 'staff_development';

/** Firestore 비호환 값(undefined, NaN) 제거 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => stripUndefined(v)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v === undefined) return;
      if (typeof v === 'number' && Number.isNaN(v)) return;
      out[k] = stripUndefined(v);
    });
    return out as T;
  }
  return value;
}

export function newStaffDevId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** 3월 시작 학년도 */
export function currentSchoolYear(date = new Date()): number {
  return date.getMonth() + 1 >= 3 ? date.getFullYear() : date.getFullYear() - 1;
}

function normalize(id: string, data: Record<string, any>): StaffDevGroup {
  const members: StaffDevMember[] = Array.isArray(data.members) ? data.members : [];
  return {
    id,
    kind: data.kind || 'training',
    schoolYear: Number(data.schoolYear) || currentSchoolYear(),
    title: data.title || '',
    category: data.category || '',
    description: data.description || '',
    status: data.status || 'recruiting',
    leaderEmail: data.leaderEmail || '',
    leaderName: data.leaderName || '',
    instructor: data.instructor || '',
    location: data.location || '',
    schedule: data.schedule || '',
    startDate: data.startDate || '',
    endDate: data.endDate || '',
    capacity: Number(data.capacity) || 0,
    requiredHours: Number(data.requiredHours) || 0,
    members,
    memberEmails: Array.isArray(data.memberEmails) ? data.memberEmails : members.map((m) => m.email),
    activities: Array.isArray(data.activities) ? data.activities : [],
    budget: data.budget && typeof data.budget === 'object' ? (data.budget as StaffDevGroup['budget']) : null,
    createdBy: data.createdBy || '',
    createdAt: Number(data.createdAt) || 0,
    updatedAt: Number(data.updatedAt) || 0,
  };
}

export function subscribeStaffDevGroups(
  schoolYear: number,
  onData: (groups: StaffDevGroup[]) => void,
  onError?: (e: unknown) => void
): () => void {
  const q = query(collection(getDb(), COL), where('schoolYear', '==', schoolYear));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => normalize(d.id, d.data()));
      list.sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (e) => {
      console.error('[staffDevelopment] subscribe failed', e);
      onError?.(e);
    }
  );
}

export async function createStaffDevGroup(
  input: StaffDevGroupInput,
  leader: { email: string; name: string; dept?: string },
  /** 만든 사람 (엑셀 일괄 등록에서 운영자를 다른 교직원으로 지정한 경우). 비우면 운영자 */
  createdByEmail?: string
): Promise<string> {
  const id = newStaffDevId();
  const now = Date.now();
  const email = leader.email.toLowerCase();
  const leaderMember: StaffDevMember = { email, name: leader.name, dept: leader.dept, role: 'leader', joinedAt: now };
  const group: Omit<StaffDevGroup, 'id'> = {
    ...input,
    leaderEmail: email,
    leaderName: leader.name,
    members: [leaderMember],
    memberEmails: [email],
    activities: [],
    createdBy: (createdByEmail || email).toLowerCase(),
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(doc(getDb(), COL, id), stripUndefined(group));
  return id;
}

export async function updateStaffDevGroup(id: string, input: StaffDevGroupInput): Promise<void> {
  await updateDoc(doc(getDb(), COL, id), stripUndefined({ ...input, updatedAt: Date.now() }));
}

export async function deleteStaffDevGroup(id: string): Promise<void> {
  await deleteDoc(doc(getDb(), COL, id));
}

/** 본인 참여 신청 — 정원 · 모집 상태 검증 */
export async function joinStaffDevGroup(id: string, me: { email: string; name: string; dept?: string }): Promise<void> {
  const ref = doc(getDb(), COL, id);
  const email = me.email.toLowerCase();
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('삭제된 모임입니다.');
    const g = normalize(snap.id, snap.data());
    if (g.memberEmails.includes(email)) return;
    if (g.status !== 'recruiting') throw new Error('지금은 모집 기간이 아닙니다. 운영자에게 문의해 주세요.');
    if (g.capacity > 0 && g.members.length >= g.capacity) throw new Error(`정원(${g.capacity}명)이 모두 찼습니다.`);
    const members = [...g.members, { email, name: me.name, dept: me.dept, role: 'member' as const, joinedAt: Date.now() }];
    tx.update(ref, stripUndefined({ members, memberEmails: members.map((m) => m.email), updatedAt: Date.now() }));
  });
}

/** 탈퇴(본인) 또는 운영자의 회원 제외. 운영자 본인은 제외할 수 없다. */
export async function removeStaffDevMember(id: string, email: string): Promise<void> {
  const ref = doc(getDb(), COL, id);
  const target = email.toLowerCase();
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const g = normalize(snap.id, snap.data());
    if (g.leaderEmail === target) throw new Error('운영자는 탈퇴할 수 없습니다. 운영자를 넘기거나 모임을 삭제해 주세요.');
    const members = g.members.filter((m) => m.email !== target);
    tx.update(ref, { members, memberEmails: members.map((m) => m.email), updatedAt: Date.now() });
  });
}

/** 운영자가 교직원을 회원으로 추가하고 메신저 팝업으로 알린다 */
export async function inviteStaffDevMembers(
  group: StaffDevGroup,
  invitees: { email: string; name: string; dept?: string }[],
  from: { email: string; name: string },
  kindLabel: string
): Promise<number> {
  const ref = doc(getDb(), COL, group.id);
  let added: { email: string; name: string }[] = [];
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('삭제된 모임입니다.');
    const g = normalize(snap.id, snap.data());
    const now = Date.now();
    const fresh = invitees
      .map((i) => ({ ...i, email: i.email.toLowerCase() }))
      .filter((i) => !g.memberEmails.includes(i.email));
    if (g.capacity > 0 && g.members.length + fresh.length > g.capacity) {
      throw new Error(`정원(${g.capacity}명)을 넘습니다. 남은 자리: ${Math.max(0, g.capacity - g.members.length)}명`);
    }
    const members = [
      ...g.members,
      ...fresh.map((i) => ({ email: i.email, name: i.name, dept: i.dept, role: 'member' as const, joinedAt: now })),
    ];
    tx.update(ref, stripUndefined({ members, memberEmails: members.map((m) => m.email), updatedAt: now }));
    added = fresh;
  });

  if (added.length > 0) {
    sendMessengerPopup(
      added.map((a) => a.email),
      {
        title: `[${kindLabel}] ${group.title} 회원 등록`,
        body: `${from.name} 선생님이 '${group.title}' ${kindLabel}에 선생님을 회원으로 등록했습니다.${group.schedule ? `\n일정: ${group.schedule}` : ''}`,
        link: `/teacher/development?id=${group.id}`,
        fromEmail: from.email,
        fromName: from.name,
        source: 'staff_development',
      }
    ).catch((e) => console.warn('[staffDevelopment] messenger popup failed', e));
  }
  return added.length;
}

export async function saveStaffDevActivity(groupId: string, activity: StaffDevActivity): Promise<void> {
  const ref = doc(getDb(), COL, groupId);
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('삭제된 모임입니다.');
    const g = normalize(snap.id, snap.data());
    const exists = g.activities.some((a) => a.id === activity.id);
    const activities = exists
      ? g.activities.map((a) => (a.id === activity.id ? activity : a))
      : [...g.activities, activity];
    activities.sort((a, b) => a.date.localeCompare(b.date));
    tx.update(ref, stripUndefined({ activities, updatedAt: Date.now() }));
  });
}

export async function deleteStaffDevActivity(groupId: string, activityId: string): Promise<void> {
  const ref = doc(getDb(), COL, groupId);
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const g = normalize(snap.id, snap.data());
    tx.update(ref, { activities: g.activities.filter((a) => a.id !== activityId), updatedAt: Date.now() });
  });
}

/** 회원별 참석 시간 합계 */
export function attendedHours(group: StaffDevGroup, email: string): number {
  const e = email.toLowerCase();
  return group.activities.reduce((sum, a) => (a.attendees.includes(e) ? sum + (Number(a.hours) || 0) : sum), 0);
}
