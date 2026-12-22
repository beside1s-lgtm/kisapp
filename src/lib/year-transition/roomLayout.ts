import { ASSIGNABLE_ROOMS } from './floorPlan';
import type { ChecklistItem, FacilityLite } from './types';

/**
 * 차년도 교실 배치 계산 (순수 로직)
 * 방 id → 쓰임. 쓰임은 학급("3-1") 또는 방 이름("교사연구"), 빈 문자열이면 빈 교실.
 */
export type RoomUse = { [roomId: string]: string };

/** settings/year_transition_{차년도}_rooms */
export type RoomLayoutDoc = { targetYear: number; current: RoomUse; next: RoomUse; updatedAt?: string; updatedBy?: string };

export const isClassKey = (v?: string | null) => /^[1-6]-\d{1,2}$/.test(v || '');
export const classLabel = (key: string) => {
  const [g, c] = key.split('-');
  return `${g}학년 ${c}반`;
};
const keyOf = (f: Pick<FacilityLite, 'grade' | 'classNum'>) => (f.grade && f.classNum ? `${f.grade}-${f.classNum}` : '');

const isElemClassroom = (f: FacilityLite) => f.isActive && f.category === 'classroom' && isClassKey(keyOf(f));

/** 올해 학급 목록 (시설에 등록된 초등 교실 기준) */
export function currentClassKeys(facilities: FacilityLite[]): string[] {
  return Array.from(new Set(facilities.filter(isElemClassroom).map(keyOf))).sort(compareKeys);
}

export function compareKeys(a: string, b: string) {
  const [g1, c1] = a.split('-').map(Number);
  const [g2, c2] = b.split('-').map(Number);
  return g1 - g2 || c1 - c2;
}

/** 배치도에 적힌 이름을 시작값으로. 그 해에 없는 학급은 빈 교실로 둔다 */
export function defaultRoomUse(classes: string[]): RoomUse {
  const has = new Set(classes);
  const out: RoomUse = {};
  ASSIGNABLE_ROOMS.forEach((r) => {
    const label = (r.label || '').replace(/\n/g, ' ');
    out[r.id] = isClassKey(label) && !has.has(label) ? '' : label;
  });
  return out;
}

export function unplacedClasses(use: RoomUse, classes: string[]): string[] {
  const placed = new Set(Object.values(use));
  return classes.filter((k) => !placed.has(k));
}

/** 그 해에 없는 학급이 놓인 방 */
export function strayRooms(use: RoomUse, classes: string[]): { roomId: string; key: string }[] {
  const has = new Set(classes);
  return Object.entries(use)
    .filter(([, v]) => isClassKey(v) && !has.has(v))
    .map(([roomId, key]) => ({ roomId, key }));
}

/** 방의 쓰임 지정. 학급은 한 방에만 있을 수 있으므로 원래 있던 방은 비운다 */
export function assignRoom(use: RoomUse, roomId: string, value: string): RoomUse {
  const next = { ...use };
  if (isClassKey(value)) {
    Object.keys(next).forEach((id) => {
      if (next[id] === value) next[id] = '';
    });
  }
  next[roomId] = value.trim();
  return next;
}

export function swapRooms(use: RoomUse, a: string, b: string): RoomUse {
  return { ...use, [a]: use[b] || '', [b]: use[a] || '' };
}

/**
 * 두 학년의 자리를 통째로 맞바꾼다. 반 번호 순서대로 짝을 짓고,
 * 반 수가 달라 짝이 없는 학급은 자리 없이 남긴다(왼쪽 목록에서 따로 배치).
 */
export function swapGrades(use: RoomUse, g1: string, g2: string): RoomUse {
  const roomsOf = (g: string) =>
    Object.entries(use)
      .filter(([, v]) => isClassKey(v) && v.startsWith(`${g}-`))
      .sort((x, y) => compareKeys(x[1], y[1]));
  const a = roomsOf(g1);
  const b = roomsOf(g2);
  const next = { ...use };
  [...a, ...b].forEach(([id]) => (next[id] = ''));
  a.forEach(([, key], i) => b[i] && (next[b[i][0]] = key));
  b.forEach(([, key], i) => a[i] && (next[a[i][0]] = key));
  return next;
}

export type RoomPlan = {
  /** 시설 id → 차년도 학급과 방 (방을 알 수 없으면 roomId 없음) */
  assign: Map<string, { key: string; roomId?: string }>;
  /** 올해 학급이 아니던 방에 새로 들어가는 학급 → 전환 때 시설을 새로 만든다 */
  create: { key: string; roomId: string }[];
  /** 차년도에 학급으로 쓰지 않는 시설 */
  retire: string[];
};

/** 저장된 배치를 시설 변경으로 바꾼다. 시설은 '방'으로 보고, 그 방을 쓰는 학급만 바뀐다. */
export function planRooms(facilities: FacilityLite[], layout: Pick<RoomLayoutDoc, 'current' | 'next'>, nextClasses: string[]): RoomPlan {
  const byKey = new Map<string, FacilityLite>();
  facilities.filter(isElemClassroom).forEach((f) => {
    if (!byKey.has(keyOf(f))) byKey.set(keyOf(f), f);
  });
  const roomOfNext = new Map<string, string>();
  Object.entries(layout.next).forEach(([roomId, v]) => {
    if (isClassKey(v) && !roomOfNext.has(v)) roomOfNext.set(v, roomId);
  });
  const placedNow = new Set(Object.values(layout.current).filter(isClassKey));

  const assign: RoomPlan['assign'] = new Map();
  const create: RoomPlan['create'] = [];
  const waiting: string[] = [];
  // 1) 올해 그 방을 쓰던 학급의 시설을 이어받는다
  nextClasses.forEach((key) => {
    const roomId = roomOfNext.get(key);
    const now = roomId ? layout.current[roomId] : '';
    const f = isClassKey(now) ? byKey.get(now) : undefined;
    if (roomId && f && !assign.has(f.id)) assign.set(f.id, { key, roomId });
    else waiting.push(key);
  });
  // 2) 올해 자리를 모르는 학급이거나 내년 자리가 아직 없으면 같은 이름의 시설을 유지, 아니면 새 시설
  waiting.forEach((key) => {
    const roomId = roomOfNext.get(key);
    const same = byKey.get(key);
    if (same && !assign.has(same.id) && (!roomId || !placedNow.has(key))) assign.set(same.id, { key, roomId });
    else if (roomId) create.push({ key, roomId });
  });
  const retire = facilities.filter((f) => isElemClassroom(f) && !assign.has(f.id)).map((f) => f.id);
  return { assign, create, retire };
}

/** 배치를 시설 목록에 덧씌운다 (차년도 학년·반이 채워지고, 학급으로 안 쓰는 방은 빠진다) */
export function overlayRooms(facilities: FacilityLite[], plan: RoomPlan | null): FacilityLite[] {
  if (!plan) return facilities;
  const retired = new Set(plan.retire);
  return facilities
    .filter((f) => !retired.has(f.id))
    .map((f) => {
      const a = plan.assign.get(f.id);
      if (!a) return f;
      const [g, c] = a.key.split('-').map(Number);
      return {
        ...f,
        nextYearGrade: g,
        nextYearClassNum: c,
        nextYearName: a.key === keyOf(f) ? '' : classLabel(a.key),
        nextYearLocation: a.roomId ? roomFloor(a.roomId) : f.nextYearLocation,
      };
    });
}

export const roomFloor = (roomId: string) => {
  const r = ASSIGNABLE_ROOMS.find((x) => x.id === roomId);
  return r ? `본관 ${r.floorLabel}` : '';
};

/** 점검표: 차년도 교실 배치 */
export function roomChecklistItem(layout: RoomLayoutDoc | null, loaded: boolean, nextClasses: string[]): ChecklistItem {
  const base = { id: 'rooms', group: '교실 배치', label: '차년도 교실 배치', tab: 'rooms' };
  if (!loaded) return { ...base, level: 'pending', detail: '불러오는 중' };
  if (!layout) return { ...base, level: 'warn', detail: '저장된 배치가 없습니다. 이대로 전환하면 모든 학급이 올해 교실을 그대로 씁니다.' };
  const missing = unplacedClasses(layout.next, nextClasses);
  const stray = strayRooms(layout.next, nextClasses).map((s) => s.key);
  const used = Object.values(layout.next).filter(isClassKey);
  const dup = Array.from(new Set(used.filter((k, i) => used.indexOf(k) !== i)));
  if (!missing.length && !stray.length && !dup.length) return { ...base, level: 'ok', detail: `${nextClasses.length}개 학급 교실 지정 완료` };
  return {
    ...base,
    level: 'error',
    detail: [
      missing.length ? `교실 없는 학급 ${missing.length}개` : '',
      dup.length ? `두 교실에 겹친 학급 ${dup.length}개` : '',
      stray.length ? `차년도에 없는 학급이 놓인 교실 ${stray.length}곳` : '',
    ].filter(Boolean).join(' · '),
    samples: [...missing.map((k) => `${classLabel(k)} (교실 없음)`), ...dup.map((k) => `${classLabel(k)} (겹침)`), ...stray.map((k) => `${classLabel(k)} (없는 학급)`)].slice(0, 6),
  };
}

/**
 * 비품 목록(학급별 저장본)이 방을 따라가도록 하는 이동표.
 * from 이 null 이면 그 학급이 들어간 방의 비품 목록이 없으므로 예전 목록을 비운다.
 */
export function fixtureMoves(facilities: FacilityLite[], plan: RoomPlan): { from: string | null; to: string }[] {
  const byId = new Map(facilities.map((f) => [f.id, f]));
  const moves: { from: string | null; to: string }[] = [];
  plan.assign.forEach(({ key }, id) => {
    const from = keyOf(byId.get(id)!);
    if (from !== key) moves.push({ from, to: key });
  });
  plan.create.forEach(({ key }) => moves.push({ from: null, to: key }));
  // 비품이 다른 학급으로 옮겨 갔는데 내년에는 없는 학급: 같은 목록이 두 벌 남지 않게 비운다
  const targets = new Set(moves.map((m) => m.to));
  moves.slice().forEach((m) => {
    if (m.from && !targets.has(m.from)) moves.push({ from: null, to: m.from });
  });
  return moves;
}
