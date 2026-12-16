import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { invalidateUsersCache } from '@/lib/services/userService';
import {
  KOREAN_SCHOOL_INSTRUCTOR_ROLE,
  KOREAN_SCHOOL_PATH,
  KS_TERMS_COLLECTION,
} from '@/lib/korean-school/constants';
import { buildDefaultTerm, cleanForFirestore, normalizePhone, termIdOf, withTermDefaults } from '@/lib/korean-school/rules';
import type {
  KoreanSchoolClass,
  KoreanSchoolInstructor,
  KoreanSchoolStudent,
  KoreanSchoolTerm,
} from '@/lib/types/koreanSchool';

/**
 * 한글학교 기본 데이터 서비스: 학기 · 수강 신청 학생 · 강사 신청 · 학급
 * (출석부·앨범·자료·평가·수상은 koreanSchoolClassService)
 */

const nowIso = () => new Date().toISOString();
const termRef = (termId: string) => doc(getDb(), KS_TERMS_COLLECTION, termId);
const subCol = (termId: string, name: string) => collection(getDb(), KS_TERMS_COLLECTION, termId, name);

type Unsub = () => void;

function listen<T>(termId: string | null | undefined, name: string, cb: (rows: T[]) => void, map: (id: string, data: any) => T): Unsub {
  if (!termId) {
    cb([]);
    return () => {};
  }
  return onSnapshot(
    subCol(termId, name),
    (snap) => cb(snap.docs.map((d) => map(d.id, d.data()))),
    (err) => {
      console.warn(`[koreanSchool] ${name} 구독 실패:`, err);
      cb([]);
    },
  );
}

// ─── 학기 ───────────────────────────────────────────────

export function onKoreanSchoolTermsUpdate(cb: (terms: KoreanSchoolTerm[]) => void, onError?: (err: Error) => void): Unsub {
  return onSnapshot(
    collection(getDb(), KS_TERMS_COLLECTION),
    (snap) => cb(snap.docs.map((d) => withTermDefaults(d.id, d.data())).sort((a, b) => b.id.localeCompare(a.id))),
    (err) => {
      console.warn('[koreanSchool] 학기 구독 실패:', err);
      onError?.(err);
      cb([]);
    },
  );
}

/** 새 학기 만들기 (이전 학기의 강좌·학년·평가 영역·안내문을 이어받을 수 있음) */
export async function createKoreanSchoolTerm(year: number, semester: number, copyFrom?: KoreanSchoolTerm | null, makeActive = false): Promise<string> {
  const id = termIdOf(year, semester);
  const exists = await getDoc(termRef(id));
  if (exists.exists()) throw new Error(`${year}학년도 ${semester}학기는 이미 있습니다.`);
  const base = buildDefaultTerm(year, semester);
  if (copyFrom) {
    base.courses = [...copyFrom.courses];
    base.grades = [...copyFrom.grades];
    base.evaluationAreas = { ...copyFrom.evaluationAreas };
    base.classWeekday = copyFrom.classWeekday;
    base.classTime = copyFrom.classTime;
    base.applyNotice = copyFrom.applyNotice;
    base.instructorNotice = copyFrom.instructorNotice;
  }
  const now = nowIso();
  await setDoc(termRef(id), cleanForFirestore({ ...base, active: makeActive, createdAt: now, updatedAt: now }));
  return id;
}

/** 학기 설정 저장 (지정한 필드만 통째로 교체) */
export async function updateKoreanSchoolTerm(termId: string, patch: Partial<KoreanSchoolTerm>): Promise<void> {
  const { id: _omit, ...rest } = patch;
  await updateDoc(termRef(termId), cleanForFirestore({ ...rest, updatedAt: nowIso() }) as Record<string, any>);
}

/** 현재 운영 학기 지정 (신청 링크·담임 화면이 이 학기를 기준으로 동작) */
export async function setActiveKoreanSchoolTerm(termId: string, allTermIds: string[]): Promise<void> {
  const batch = writeBatch(getDb());
  const now = nowIso();
  allTermIds.forEach((id) => batch.update(termRef(id), { active: id === termId, updatedAt: now }));
  await batch.commit();
}

// ─── 수강 신청 학생 (반별 명단) ─────────────────────────

export function onKoreanSchoolStudentsUpdate(termId: string | null | undefined, cb: (rows: KoreanSchoolStudent[]) => void): Unsub {
  return listen<KoreanSchoolStudent>(termId, 'students', cb, (id, data) => ({ id, ...data }) as KoreanSchoolStudent);
}

/** 담당자 직접 등록(추가 신청·전화 접수) 또는 수정 */
export async function saveKoreanSchoolStudent(termId: string, input: Partial<KoreanSchoolStudent>): Promise<string> {
  const now = nowIso();
  const data = cleanForFirestore({
    ...input,
    ...(input.phone !== undefined ? { phoneKey: normalizePhone(input.phone) } : {}),
    updatedAt: now,
  });
  if (input.id) {
    const { id, ...rest } = data as KoreanSchoolStudent;
    await updateDoc(doc(subCol(termId, 'students'), id), rest as unknown as Record<string, any>);
    return id;
  }
  const ref = await addDoc(subCol(termId, 'students'), {
    status: 'enrolled',
    source: 'manual',
    busUse: false,
    classId: null,
    number: null,
    kisbusStudentId: null,
    submittedAt: now,
    ...data,
  });
  return ref.id;
}

/** 여러 학생 한 번에 수정 (반 배정·번호·상태 변경) */
export async function updateKoreanSchoolStudents(termId: string, updates: { id: string; patch: Partial<KoreanSchoolStudent> }[]): Promise<void> {
  const now = nowIso();
  for (let i = 0; i < updates.length; i += 400) {
    const batch = writeBatch(getDb());
    updates.slice(i, i + 400).forEach(({ id, patch }) => {
      const { id: _omit, ...rest } = patch;
      batch.update(doc(subCol(termId, 'students'), id), cleanForFirestore({ ...rest, updatedAt: now }) as Record<string, any>);
    });
    await batch.commit();
  }
}

// ─── 강사 신청 ──────────────────────────────────────────

export function onKoreanSchoolInstructorsUpdate(termId: string | null | undefined, cb: (rows: KoreanSchoolInstructor[]) => void): Unsub {
  return listen<KoreanSchoolInstructor>(termId, 'instructors', cb, (id, data) => ({ id, ...data }) as KoreanSchoolInstructor);
}

export async function updateKoreanSchoolInstructor(termId: string, id: string, patch: Partial<KoreanSchoolInstructor>): Promise<void> {
  const { id: _omit, ...rest } = patch;
  await updateDoc(doc(subCol(termId, 'instructors'), id), cleanForFirestore({ ...rest, updatedAt: nowIso() }) as Record<string, any>);
}

/** 담당자가 강사를 직접 추가 (신청서 없이 선발) */
export async function addKoreanSchoolInstructor(termId: string, input: Omit<KoreanSchoolInstructor, 'id' | 'submittedAt' | 'status'>): Promise<string> {
  const email = input.email.trim().toLowerCase();
  const now = nowIso();
  await setDoc(doc(subCol(termId, 'instructors'), email), cleanForFirestore({
    ...input,
    email,
    status: 'approved',
    submittedAt: now,
    updatedAt: now,
  }), { merge: true });
  return email;
}

/**
 * 한글학교 담임 기능 접근 권한 부여
 * - 본교 시스템 계정이 없는 강사: users 문서를 '한글학교강사' 직책으로 만들어 한글학교 화면만 쓰게 한다.
 * - 이미 계정이 있는 교직원: 계정은 그대로 두고, 담임 배정만으로 한글학교 담임 화면이 열린다.
 */
export async function grantKoreanSchoolAccess(termId: string, instructor: KoreanSchoolInstructor): Promise<{ created: boolean; existingRole?: string }> {
  const email = instructor.email.trim().toLowerCase();
  const userRef = doc(getDb(), 'users', email);
  const snap = await getDoc(userRef);
  let result: { created: boolean; existingRole?: string } = { created: false };
  if (snap.exists()) {
    result = { created: false, existingRole: String(snap.data()?.role || '') };
  } else {
    await setDoc(userRef, cleanForFirestore({
      uid: '',
      email,
      name: instructor.name,
      role: KOREAN_SCHOOL_INSTRUCTOR_ROLE,
      loginRedirectUrl: KOREAN_SCHOOL_PATH,
      phoneNumber: instructor.phone,
      signature: '',
      registrationSource: 'manual_faculty',
      koreanSchoolInstructor: true,
      createdAt: nowIso(),
    }));
    invalidateUsersCache();
    result = { created: true };
  }
  await updateKoreanSchoolInstructor(termId, instructor.id, { accessGrantedAt: nowIso() });
  return result;
}

/** 접근 권한 회수: 한글학교가 만든 '한글학교강사' 계정만 삭제한다 (교직원 계정은 건드리지 않음) */
export async function revokeKoreanSchoolAccess(termId: string, instructor: KoreanSchoolInstructor): Promise<boolean> {
  const email = instructor.email.trim().toLowerCase();
  const userRef = doc(getDb(), 'users', email);
  const snap = await getDoc(userRef);
  let removed = false;
  if (snap.exists() && snap.data()?.role === KOREAN_SCHOOL_INSTRUCTOR_ROLE) {
    await deleteDoc(userRef);
    invalidateUsersCache();
    removed = true;
  }
  await updateKoreanSchoolInstructor(termId, instructor.id, { accessGrantedAt: null });
  return removed;
}

// ─── 학급 ───────────────────────────────────────────────

export function onKoreanSchoolClassesUpdate(termId: string | null | undefined, cb: (rows: KoreanSchoolClass[]) => void): Unsub {
  return listen<KoreanSchoolClass>(termId, 'classes', cb, (id, data) => ({
    id,
    homeroomEmails: [],
    homeroomNames: [],
    ...data,
  }) as KoreanSchoolClass);
}

export async function saveKoreanSchoolClass(termId: string, input: Partial<KoreanSchoolClass>): Promise<string> {
  const now = nowIso();
  const data = cleanForFirestore({
    ...input,
    ...(input.homeroomEmails ? { homeroomEmails: input.homeroomEmails.map((e) => e.trim().toLowerCase()).filter(Boolean) } : {}),
    updatedAt: now,
  });
  if (input.id) {
    const { id, ...rest } = data as KoreanSchoolClass;
    await updateDoc(doc(subCol(termId, 'classes'), id), rest as unknown as Record<string, any>);
    return id;
  }
  const ref = await addDoc(subCol(termId, 'classes'), { homeroomEmails: [], homeroomNames: [], classDates: null, ...data, createdAt: now });
  return ref.id;
}

/** 학급 삭제: 배정된 학생은 미배정으로 되돌린다 */
export async function deleteKoreanSchoolClass(termId: string, classId: string, studentIds: string[]): Promise<void> {
  const batch = writeBatch(getDb());
  const now = nowIso();
  studentIds.forEach((sid) => batch.update(doc(subCol(termId, 'students'), sid), { classId: null, number: null, updatedAt: now }));
  batch.delete(doc(subCol(termId, 'classes'), classId));
  await batch.commit();
}

// ─── 내 한글학교 담임 학급 (사이드바·화면 권한용) ───────

export interface KoreanSchoolMembership {
  termId: string | null;
  classIds: string[];
}

export async function getKoreanSchoolMembership(email: string | null | undefined): Promise<KoreanSchoolMembership> {
  const me = String(email || '').trim().toLowerCase();
  if (!me) return { termId: null, classIds: [] };
  const termSnap = await getDocs(query(collection(getDb(), KS_TERMS_COLLECTION), where('active', '==', true)));
  if (termSnap.empty) return { termId: null, classIds: [] };
  const termId = [...termSnap.docs].sort((a, b) => b.id.localeCompare(a.id))[0].id;
  const classSnap = await getDocs(query(subCol(termId, 'classes'), where('homeroomEmails', 'array-contains', me)));
  return { termId, classIds: classSnap.docs.map((d) => d.id) };
}
