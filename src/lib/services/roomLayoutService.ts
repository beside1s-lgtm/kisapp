import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { getUsersDirectory } from '@/lib/services/userService';
import { classKeysOf } from '@/lib/year-transition/checklist';
import { ASSIGNABLE_ROOMS } from '@/lib/year-transition/floorPlan';
import { planRooms, type RoomLayoutDoc, type RoomUse } from '@/lib/year-transition/roomLayout';
import { toFacilityLite } from '@/lib/services/yearTransitionService';
import type { SchoolFacility } from '@/lib/safety/types';

/**
 * 차년도 교실 배치 저장소: settings/year_transition_{차년도}_rooms = { current, next }
 * 전환 뒤 다음 해 준비를 시작하면 지난 배치의 next 가 올해 배치(current)의 시작값이 된다.
 */
const layoutRef = (targetYear: number) => doc(getDb(), 'settings', `year_transition_${targetYear}_rooms`);
const lc = (e?: string | null) => (e || '').trim().toLowerCase();

function cleanUse(use?: RoomUse): RoomUse {
  const out: RoomUse = {};
  ASSIGNABLE_ROOMS.forEach((r) => {
    out[r.id] = String(use?.[r.id] ?? '').trim();
  });
  return out;
}

const parse = (targetYear: number, data: any): RoomLayoutDoc => ({
  targetYear,
  current: cleanUse(data.current),
  next: cleanUse(data.next),
  updatedAt: data.updatedAt,
  updatedBy: data.updatedBy,
});

/** 읽기에 실패하면 예외를 던진다 ('배치 없음'으로 잘못 처리해 전환하지 않도록) */
export async function getRoomLayout(targetYear: number): Promise<RoomLayoutDoc | null> {
  const snap = await getDoc(layoutRef(targetYear));
  return snap.exists() ? parse(targetYear, snap.data()) : null;
}

export function onRoomLayoutUpdate(targetYear: number, cb: (layout: RoomLayoutDoc | null) => void, onError?: () => void) {
  return onSnapshot(
    layoutRef(targetYear),
    (snap) => cb(snap.exists() ? parse(targetYear, snap.data()) : null),
    (err) => {
      console.error('[roomLayout] 교실 배치 구독 실패:', err);
      onError?.();
    },
  );
}

export async function saveRoomLayout(targetYear: number, current: RoomUse, next: RoomUse, userEmail: string) {
  await setDoc(layoutRef(targetYear), {
    targetYear,
    current: cleanUse(current),
    next: cleanUse(next),
    updatedAt: new Date().toISOString(),
    updatedBy: lc(userEmail),
  });
}

/**
 * 비품 인계서용: 저장된 교실 배치와 담임 초안으로 교실마다 차년도 학급·담임(인수자)을 채운다.
 * 배치를 저장하지 않았거나 읽지 못하면 받은 목록을 그대로 돌려준다.
 */
export async function withNextYearRooms(facilities: SchoolFacility[], sourceYear: number): Promise<SchoolFacility[]> {
  try {
    const targetYear = sourceYear + 1;
    const layout = await getRoomLayout(targetYear);
    if (!layout) return facilities;
    const [draftSnap, users] = await Promise.all([getDoc(doc(getDb(), 'settings', `year_transition_${targetYear}`)), getUsersDirectory()]);
    const draft = (draftSnap.data() || {}) as any;
    // 전환이 끝났으면 시설이 이미 새 학년도 값이므로 다시 적용하지 않는다
    if (draft.status === 'completed') return facilities;
    const homerooms: { [k: string]: string } = draft.homerooms || {};
    const classes = classKeysOf({ classCounts: draft.classCounts || {} });
    if (classes.length === 0) return facilities;
    const plan = planRooms(facilities.map((f) => toFacilityLite(f.id, f)), layout, classes);
    return facilities.map((f) => {
      const a = plan.assign.get(f.id);
      if (!a) return f;
      const [g, c] = a.key.split('-').map(Number);
      const email = lc(homerooms[a.key]);
      const name = email ? users.find((u) => lc(u.email) === email)?.name || '' : '';
      return {
        ...f,
        nextYearGrade: g,
        nextYearClassNum: c,
        ...(email ? { nextYearTeacherEmail: email, nextYearTeacherName: name } : {}),
      };
    });
  } catch (e) {
    console.warn('[roomLayout] 차년도 교실 배치 연결 실패:', e);
    return facilities;
  }
}
