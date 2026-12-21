import { deleteField, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type {
  AssessmentRules,
  AssessmentYearDoc,
  AwardDef,
  SpecialtyAward,
  StudentAssessmentInput,
} from '@/lib/graduation/assessment/types';

/**
 * 졸업사정 기초 자료 저장소 — `graduation_assessments/{학년도}`
 * 행동발달 감점(학교폭력 처분 등)이 들어가는 비공개 자료라 공개 읽기인 settings 가 아닌 별도 컬렉션에 두고,
 * firestore.rules `isGraduationCommittee()`로 졸업사정위원회 위원(교감·교무부장·6학년 부장·6학년 담임·교장)과 관리자만 읽고 쓴다.
 * 학생 입력값은 `scores.{studentId}` 맵에 칸 단위로 merge 저장해 여러 담임이 동시에 입력해도 서로 덮어쓰지 않는다.
 */
const refOf = (academicYear: number) => doc(db, 'graduation_assessments', String(academicYear));

/** Firestore 비호환 값(undefined, NaN) 제거 */
function clean<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => (typeof v === 'number' && !Number.isFinite(v) ? null : v === undefined ? null : clean(v))) as T;
  }
  if (value && typeof value === 'object' && value.constructor === Object) {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v === undefined) return;
      if (typeof v === 'number' && !Number.isFinite(v)) return;
      out[k] = clean(v);
    });
    return out as T;
  }
  return value;
}

export function onGraduationAssessmentUpdate(academicYear: number, callback: (data: AssessmentYearDoc) => void) {
  return onSnapshot(
    refOf(academicYear),
    (snap) => callback(snap.exists() ? (snap.data() as AssessmentYearDoc) : {}),
    (err) => {
      console.error('[graduationAssessmentService] subscribe error:', err);
      callback({});
    }
  );
}

/** 학생 1명의 입력값 일부 저장 (주어진 필드만 merge) */
export async function saveStudentAssessmentInput(
  academicYear: number,
  studentId: string,
  patch: Partial<StudentAssessmentInput>,
  updatedBy?: string
) {
  if (!studentId) throw new Error('학생 ID가 없습니다.');
  const now = new Date().toISOString();
  await setDoc(
    refOf(academicYear),
    clean({
      scores: { [studentId]: { ...patch, updatedAt: now, ...(updatedBy ? { updatedBy } : {}) } },
      updatedAt: now,
    }),
    { merge: true }
  );
}

/** 규정(배점표) 저장 — rules 필드는 통째로 바꾼다 (mergeFields: 지운 레벨 대응 등 맵 키도 사라지게) */
export async function saveAssessmentRules(academicYear: number, rules: AssessmentRules, updatedBy?: string) {
  const now = new Date().toISOString();
  await setDoc(
    refOf(academicYear),
    { rules: clean(rules), updatedAt: now, updatedBy: updatedBy || '' },
    { mergeFields: ['rules', 'updatedAt', 'updatedBy'] }
  );
}

/** 여러 학생 입력값을 한 번에 저장 (시스템 자료 일괄 반영) */
export async function saveManyStudentInputs(
  academicYear: number,
  patches: Record<string, Partial<StudentAssessmentInput>>,
  updatedBy?: string
) {
  const ids = Object.keys(patches);
  if (ids.length === 0) return;
  const now = new Date().toISOString();
  const scores: Record<string, Partial<StudentAssessmentInput>> = {};
  ids.forEach((id) => {
    scores[id] = { ...patches[id], updatedAt: now, ...(updatedBy ? { updatedBy } : {}) };
  });
  await setDoc(refOf(academicYear), clean({ scores, updatedAt: now }), { merge: true });
}

/** 시상 목록(KIS대상·대외상 순서·인원·지정 수상자) — 배열은 통째로 바꾼다 */
export async function saveAwardList(academicYear: number, awards: AwardDef[], updatedBy?: string) {
  const now = new Date().toISOString();
  await setDoc(refOf(academicYear), clean({ awards, updatedAt: now, ...(updatedBy ? { updatedBy } : {}) }), { merge: true });
}

/** 학생 1명 특기상 저장 (부문을 비우면 삭제) */
export async function saveSpecialty(academicYear: number, studentId: string, value: SpecialtyAward | null, updatedBy?: string) {
  const now = new Date().toISOString();
  const entry = value?.category ? clean({ ...value, updatedAt: now, ...(updatedBy ? { updatedBy } : {}) }) : deleteField();
  // set+merge 는 문서가 아직 없어도 되고, 중첩 맵 안의 deleteField 도 받는다
  await setDoc(refOf(academicYear), { specialties: { [studentId]: entry }, updatedAt: now }, { merge: true });
}

/** 6년 개근상 체크 */
export async function savePerfectAttendance(academicYear: number, studentId: string, on: boolean, updatedBy?: string) {
  const now = new Date().toISOString();
  await setDoc(
    refOf(academicYear),
    { perfectAttendance: { [studentId]: on ? true : deleteField() }, updatedAt: now, ...(updatedBy ? { updatedBy } : {}) },
    { merge: true }
  );
}

/** 시상 확정·결과 보고 기안 기록 */
export async function saveAwardsMeta(
  academicYear: number,
  patch: Pick<AssessmentYearDoc, 'awardsStatus' | 'awardsConfirmedAt' | 'awardsConfirmedBy' | 'reportDraftedAt'>,
  updatedBy?: string
) {
  const now = new Date().toISOString();
  await setDoc(refOf(academicYear), clean({ ...patch, updatedAt: now, ...(updatedBy ? { updatedBy } : {}) }), { merge: true });
}

/** 위원회 기록·마감일·규정 확정 상태 저장 */
export async function saveAssessmentMeta(
  academicYear: number,
  patch: Pick<AssessmentYearDoc, 'rulesStatus' | 'confirmedAt' | 'confirmedBy' | 'meetingDate' | 'meetingNote' | 'deadline'>,
  updatedBy?: string
) {
  const now = new Date().toISOString();
  await setDoc(refOf(academicYear), clean({ ...patch, updatedAt: now, ...(updatedBy ? { updatedBy } : {}) }), { merge: true });
}
