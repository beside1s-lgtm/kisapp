import { collection, deleteField, doc, onSnapshot, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import type {
  CasePatch,
  CommitteeMember,
  GuidanceCase,
  GuidanceMeeting,
  GuidanceStudent,
  MeetingInput,
  NewCaseInput,
  PreventionItem,
} from '@/lib/student-guidance/types';
import { schoolYearOf } from '@/lib/student-guidance/logic';

/**
 * 학생 생활지도 저장소
 * 예방교육 계획은 교직원 계정, 위원회·사안은 firestore.rules isGuidanceAuthorized (관리자·교장·교감·안전지도 담당자)만.
 * 사안과 회의는 지우지 않고 취소로 남긴다.
 */
const PLANS = 'student_guidance_plans';
const COMMITTEES = 'student_guidance_committees';
const MEETINGS = 'student_guidance_meetings';
const CASES = 'student_guidance_cases';

export interface Actor {
  email: string;
  name: string;
}

/** Firestore 비호환 값 제거: undefined 는 빼고 NaN 은 null 로 */
const clean = <T extends object>(v: T): T =>
  Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, typeof x === 'number' && !Number.isFinite(x) ? null : x])) as T;

const stamp = (by: Actor) => ({ updatedAt: new Date().toISOString(), updatedBy: by.email.toLowerCase() });
const failed = (what: string, onError: () => void) => (err: unknown) => {
  console.error(`[studentGuidanceService] ${what} subscribe error:`, err);
  onError();
};

// ── 예방교육 계획 ──
export const onPreventionItemsUpdate = (year: number, cb: (items: PreventionItem[]) => void, onError: () => void) =>
  onSnapshot(doc(getDb(), PLANS, String(year)), (s) => cb(Object.values((s.data()?.items || {}) as Record<string, PreventionItem>)), failed('plan', onError));

export function savePreventionItems(year: number, items: PreventionItem[], by: Actor) {
  const map = Object.fromEntries(items.map((i) => [i.id, clean(i)]));
  return setDoc(doc(getDb(), PLANS, String(year)), { items: map, ...stamp(by) }, { merge: true });
}

export const deletePreventionItem = (year: number, id: string, by: Actor) =>
  setDoc(doc(getDb(), PLANS, String(year)), { items: { [id]: deleteField() }, ...stamp(by) }, { merge: true });

export const newItemId = () => doc(collection(getDb(), PLANS)).id;

// ── 선도위원회 ──
export const onCommitteeUpdate = (year: number, cb: (members: CommitteeMember[]) => void, onError: () => void) =>
  onSnapshot(doc(getDb(), COMMITTEES, String(year)), (s) => cb((s.data()?.members as CommitteeMember[]) || []), failed('committee', onError));

export const saveCommittee = (year: number, members: CommitteeMember[], by: Actor) =>
  setDoc(doc(getDb(), COMMITTEES, String(year)), { members: members.map(clean), ...stamp(by) });

export const onMeetingsUpdate = (year: number, cb: (list: GuidanceMeeting[]) => void, onError: () => void) =>
  onSnapshot(
    query(collection(getDb(), MEETINGS), where('academicYear', '==', year)),
    (snap) =>
      cb(snap.docs.map((d) => ({ ...(d.data() as GuidanceMeeting), id: d.id })).sort((a, b) => b.date.localeCompare(a.date) || b.round - a.round)),
    failed('meetings', onError)
  );

/**
 * 회의 저장 + 안건 사안 연결을 한 번에 처리한다.
 * 회의를 취소하면 연결된 사안은 '접수·조사'로 돌아간다.
 */
export async function saveMeeting(year: number, id: string | null, input: MeetingInput, caseIds: string[], linkedIds: string[], by: Actor): Promise<string> {
  const db = getDb();
  const ref = id ? doc(db, MEETINGS, id) : doc(collection(db, MEETINGS));
  const batch = writeBatch(db);
  const s = stamp(by);
  if (id) batch.update(ref, { ...clean(input), ...s });
  else batch.set(ref, { ...clean(input), academicYear: year, createdBy: s.updatedBy, createdAt: s.updatedAt, ...s });
  const next = input.status === 'cancelled' ? [] : caseIds;
  linkedIds.filter((c) => !next.includes(c)).forEach((c) => batch.update(doc(db, CASES, c), { meetingId: '', ...s }));
  next.filter((c) => !linkedIds.includes(c)).forEach((c) => batch.update(doc(db, CASES, c), { meetingId: ref.id, ...s }));
  await batch.commit();
  return ref.id;
}

export const markMeetingNoticeSent = (id: string, by: Actor) => {
  const s = stamp(by);
  return updateDoc(doc(getDb(), MEETINGS, id), { noticeSentAt: s.updatedAt, ...s });
};

// ── 사안·조치 ──
export const onCasesUpdate = (year: number, cb: (list: GuidanceCase[]) => void, onError: () => void) =>
  onSnapshot(
    query(collection(getDb(), CASES), where('academicYear', '==', year)),
    (snap) =>
      cb(snap.docs.map((d) => ({ ...(d.data() as GuidanceCase), id: d.id })).sort((a, b) => b.incidentDate.localeCompare(a.incidentDate) || b.createdAt.localeCompare(a.createdAt))),
    failed('cases', onError)
  );

/** 한 사건의 관련 학생을 학생마다 1건씩 등록 */
export async function createCases(students: GuidanceStudent[], input: NewCaseInput, by: Actor) {
  const db = getDb();
  const batch = writeBatch(db);
  const s = stamp(by);
  const incidentId = doc(collection(db, CASES)).id;
  students.forEach((st) =>
    batch.set(doc(collection(db, CASES)), {
      ...clean(input),
      academicYear: schoolYearOf(input.incidentDate),
      incidentId,
      studentId: st.id,
      studentName: st.name,
      grade: st.grade,
      classNum: st.classNum,
      studentNum: st.studentNum,
      createdBy: s.updatedBy,
      createdByName: by.name,
      createdAt: s.updatedAt,
      ...s,
    })
  );
  await batch.commit();
}

export const updateCase = (id: string, patch: CasePatch, by: Actor) => updateDoc(doc(getDb(), CASES, id), { ...clean(patch), ...stamp(by) });
