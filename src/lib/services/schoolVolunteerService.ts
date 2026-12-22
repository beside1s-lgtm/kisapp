import { FieldPath, collection, deleteField, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, getDb } from '@/lib/firebase';
import { getKisbusDb } from '@/lib/kisbus/firebase';
import { getDocConfig } from '@/lib/services/settingsService';
import { findMasterStudentId, getMasterStudentIndex } from '@/lib/students/masterStudentResolver';
import {
  BUS_HOURS,
  BUS_PROGRAM_ID,
  DEFAULT_PROGRAMS,
  conductorTerm,
  rosterId,
  type RosterEntry,
  type SchoolProgram,
  type SchoolRoster,
} from '@/lib/volunteer/schoolRoster';

/**
 * 교내 고정 봉사 명단
 * 저장: school_volunteer/{학년도}_{학기}_{활동}, 활동 목록은 school_volunteer/programs
 * (firestore.rules — 강사를 뺀 교직원이 읽고, 봉사활동 담당자·관리자가 고침. 버스 차장 명단은 버스 화면에서 자동 등록)
 */
const COLLECTION = 'school_volunteer';
const rosterRef = (id: string) => doc(getDb(), COLLECTION, id);
const rostersQuery = () => query(collection(getDb(), COLLECTION), where('academicYear', '>', 0));
const stamp = () => ({ updatedAt: new Date().toISOString(), updatedBy: auth.currentUser?.email || '' });
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const toRoster = (id: string, data: any): SchoolRoster => ({ ...data, id, students: data.students || {} });

/** 전체 학년도 명단 (학기·활동마다 문서 1개라 양이 적다) */
export async function loadSchoolRosters(): Promise<SchoolRoster[]> {
  const snap = await getDocs(rostersQuery());
  return snap.docs.map((d) => toRoster(d.id, d.data()));
}

export function onSchoolRostersUpdate(cb: (rosters: SchoolRoster[]) => void, onError?: (err: unknown) => void) {
  return onSnapshot(
    rostersQuery(),
    (snap) => cb(snap.docs.map((d) => toRoster(d.id, d.data()))),
    (err) => {
      console.error('[schoolVolunteerService] subscribe error:', err);
      onError?.(err);
    }
  );
}

export async function loadPrograms(): Promise<SchoolProgram[]> {
  const snap = await getDoc(rosterRef('programs'));
  const list = snap.data()?.programs as SchoolProgram[] | undefined;
  return list?.length ? list : DEFAULT_PROGRAMS;
}

export const savePrograms = (programs: SchoolProgram[]) =>
  setDoc(rosterRef('programs'), { programs: programs.map((p) => ({ id: p.id, name: p.name, hidden: !!p.hidden })), ...stamp() });

/** 활동 정보(시간·기간) 저장 + 학생 추가. 이미 있는 학생의 다른 값은 그대로 둔다 (hours를 넘기면 그 학생의 시간도 바꾼다) */
export async function saveRoster(meta: Omit<SchoolRoster, 'id' | 'students' | 'updatedAt' | 'updatedBy'>, add: RosterEntry[] = []): Promise<void> {
  const students = Object.fromEntries(
    add.map((e) => [e.studentId, { studentId: e.studentId, name: e.name, grade: e.grade, classNum: e.classNum, studentNum: e.studentNum ?? null, ...(e.hours !== undefined ? { hours: e.hours } : {}) }])
  );
  await setDoc(
    rosterRef(rosterId(meta.academicYear, meta.semester, meta.programId)),
    {
      academicYear: meta.academicYear,
      semester: meta.semester,
      programId: meta.programId,
      programName: meta.programName,
      hours: meta.hours,
      startDate: meta.startDate,
      endDate: meta.endDate,
      ...(add.length ? { students } : {}),
      ...stamp(),
    },
    { merge: true }
  );
}

export async function setEntryHours(roster: string, studentId: string, hours: number | null): Promise<void> {
  const s = stamp();
  await updateDoc(rosterRef(roster), new FieldPath('students', studentId, 'hours'), hours, 'updatedAt', s.updatedAt, 'updatedBy', s.updatedBy);
}

export async function removeEntry(roster: string, studentId: string): Promise<void> {
  const s = stamp();
  await updateDoc(rosterRef(roster), new FieldPath('students', studentId), deleteField(), 'updatedAt', s.updatedAt, 'updatedBy', s.updatedBy);
}

// ── 스쿨버스 차장 자동 등록 ─────────────────────────────────

/** 버스 시스템의 차장(조장) 1명 */
export interface ConductorRef {
  busId: string;
  /** 버스 시스템의 학생 문서 ID */
  busStudentId: string;
  name: string;
  startDate: string;
}

export interface ConductorSyncResult {
  added: number;
  /** 통합 학생 계정과 연결하지 못한 차장 */
  unresolved: string[];
}

async function resolveConductor(c: ConductorRef) {
  const [snap, bus, index] = await Promise.all([
    getDoc(doc(getKisbusDb(), 'students', c.busStudentId)),
    getDoc(doc(getKisbusDb(), 'buses', c.busId)),
    getMasterStudentIndex(),
  ]);
  const s = (snap.data() || {}) as any;
  const id = await findMasterStudentId({
    masterStudentId: s.masterStudentId,
    email: s.studentEmail,
    name: s.nameKo || s.name,
    grade: s.grade,
    classNum: s.class,
    studentNum: s.studentNum || s.number,
  });
  const m = index.byId.get(id);
  return { ref: c, id, name: m?.name || s.nameKo || s.name || c.name, grade: String(m?.grade || s.grade || ''), classNum: String(m?.classNum || s.class || ''), studentNum: String(m?.studentNum || '') || null, busName: String(bus.data()?.name || '') };
}

/**
 * 차장 명단이 바뀔 때 그 학기 봉사 명단에 반영한다. (두 버스의 차장이어도 한 학기에 한 번만 인정)
 * 버스 쪽은 해제하면 기록을 지우므로, 여기 명단이 학기별 봉사 시간의 근거로 남는다.
 */
export async function syncConductors(before: ConductorRef[], after: ConductorRef[], today = localToday()): Promise<ConductorSyncResult> {
  const cfg = await getDocConfig();
  const term = conductorTerm(cfg.academicCalendar, today);
  if (!term) return { added: 0, unresolved: [] };
  const key = (c: ConductorRef) => `${c.busId}|${c.busStudentId}`;
  const afterKeys = new Set(after.map(key));
  const ref = rosterRef(rosterId(term.year, term.semester, BUS_PROGRAM_ID));
  const snap = await getDoc(ref);
  const saved = (snap.data()?.students || {}) as Record<string, RosterEntry>;
  const active = new Set(Object.values(saved).filter((e) => !e.releasedAt).map((e) => e.busStudentId));
  const [now, gone] = await Promise.all([
    Promise.all(after.filter((c) => c.startDate >= term.since && !active.has(c.busStudentId)).map(resolveConductor)),
    Promise.all(before.filter((c) => !afterKeys.has(key(c))).map(resolveConductor)),
  ]);
  const changes: Record<string, Partial<RosterEntry>> = {};
  let added = 0;

  gone.forEach((g) => {
    const e = saved[g.id];
    if (g.id && e && !e.releasedAt && e.busId === g.ref.busId) changes[g.id] = { releasedAt: today };
  });
  now.forEach((n) => {
    if (!n.id) return;
    const e = saved[n.id];
    if (!e) added += 1;
    changes[n.id] = {
      studentId: n.id,
      name: n.name,
      grade: n.grade,
      classNum: n.classNum,
      studentNum: n.studentNum,
      busId: n.ref.busId,
      busStudentId: n.ref.busStudentId,
      busName: n.busName,
      from: n.ref.startDate,
      releasedAt: null,
    };
  });

  if (Object.keys(changes).length) {
    const meta = snap.exists()
      ? {}
      : { academicYear: term.year, semester: term.semester, programId: BUS_PROGRAM_ID, programName: DEFAULT_PROGRAMS[0].name, hours: BUS_HOURS, startDate: term.startDate, endDate: term.endDate };
    await setDoc(ref, { ...meta, students: changes, ...stamp() }, { merge: true });
  }
  return { added, unresolved: now.filter((n) => !n.id).map((n) => `${n.name}${n.busName ? ` (${n.busName})` : ''}`) };
}

/** 지금 버스 시스템에 등록된 차장 전원을 이번 학기 명단에 맞춘다 (자동 등록 이전에 등록된 차장 포함) */
export async function syncAllConductors(): Promise<ConductorSyncResult> {
  const buses = await getDocs(collection(getKisbusDb(), 'buses'));
  const lists = await Promise.all(
    buses.docs
      .filter((b) => b.data().isActive !== false)
      .map(async (b) => {
        const recs = await getDocs(collection(getKisbusDb(), `busLeaders/${b.id}/records`));
        return conductorRefs(b.id, recs.docs.map((d) => d.data() as any));
      })
  );
  return syncConductors([], lists.flat());
}

export const conductorRefs = (busId: string, records: { studentId?: string; name?: string; startDate?: string; endDate?: string | null }[]): ConductorRef[] =>
  records.filter((r) => r.studentId && !r.endDate).map((r) => ({ busId, busStudentId: r.studentId!, name: r.name || '', startDate: r.startDate || '' }));
