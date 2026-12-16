import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { getDb, storage } from '@/lib/firebase';
import { KS_TERMS_COLLECTION } from '@/lib/korean-school/constants';
import { cleanForFirestore } from '@/lib/korean-school/rules';
import { syncKsAttendanceToKisbus } from '@/lib/korean-school/busSync';
import type {
  KoreanSchoolAttendance,
  KoreanSchoolAward,
  KoreanSchoolEvaluation,
  KoreanSchoolPost,
  KoreanSchoolStudent,
  KsAttendanceEntry,
  KsDiagnosticEntry,
  KsFileRef,
  KsFinalEntry,
  KsUploadedFile,
} from '@/lib/types/koreanSchool';

/** 한글학교 학급 운영 서비스: 출석부 · 학급 앨범 · 수업 자료 · 교육과정 운영계획 · 평가 · 수상 */

const nowIso = () => new Date().toISOString();
const subCol = (termId: string, name: string) => collection(getDb(), KS_TERMS_COLLECTION, termId, name);
type Unsub = () => void;

// ─── 출석부 ─────────────────────────────────────────────

/** classId를 주면 그 학급만, 비우면 학기 전체 출석부 */
export function onKoreanSchoolAttendanceUpdate(termId: string | null | undefined, classId: string | null, cb: (rows: KoreanSchoolAttendance[]) => void): Unsub {
  if (!termId) {
    cb([]);
    return () => {};
  }
  const base = subCol(termId, 'attendance');
  const q = classId ? query(base, where('classId', '==', classId)) : base;
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, records: {}, ...d.data() }) as KoreanSchoolAttendance)),
    (err) => {
      console.warn('[koreanSchool] 출석부 구독 실패:', err);
      cb([]);
    },
  );
}

/**
 * 출석부 저장 + 스쿨버스 승차 정보 반영
 * - 결석: 그날 그 학생이 탄 모든 노선 '오늘 안 탐', 조퇴: 하교 노선만, 출석·지각: '오늘 안 탐' 해제
 * - 버스 반영 실패는 출석부 저장을 막지 않는다 (결과만 알려 줌)
 */
export async function saveKoreanSchoolAttendance(params: {
  termId: string;
  classId: string;
  date: string;
  records: Record<string, KsAttendanceEntry>;
  previous?: Record<string, KsAttendanceEntry>;
  students: KoreanSchoolStudent[];
  updatedBy: string;
}): Promise<{ busSynced: number; busError?: string }> {
  const { termId, classId, date, records, previous, students, updatedBy } = params;
  await setDoc(doc(subCol(termId, 'attendance'), `${classId}_${date}`), cleanForFirestore({
    classId,
    date,
    records,
    updatedAt: nowIso(),
    updatedBy,
  }));

  const changes = students
    .filter((s) => s.kisbusStudentId && records[s.id])
    .filter((s) => (previous?.[s.id]?.status || 'present') !== records[s.id].status || !previous)
    .map((s) => ({ kisbusStudentId: s.kisbusStudentId as string, status: records[s.id].status }));
  if (!changes.length) return { busSynced: 0 };
  try {
    const busSynced = await syncKsAttendanceToKisbus(date, changes);
    return { busSynced };
  } catch (err: any) {
    console.warn('[koreanSchool] 스쿨버스 승차 정보 반영 실패:', err);
    return { busSynced: 0, busError: err?.message || String(err) };
  }
}

// ─── 파일 올리기 ────────────────────────────────────────

export async function uploadKoreanSchoolFile(termId: string, folder: string, file: File | Blob, fileName: string): Promise<KsFileRef> {
  const safeName = fileName.replace(/[\\/#?%*:|"<>]/g, '_').slice(-80);
  const path = `korean_school/${termId}/${folder}/${Date.now()}_${safeName}`;
  const fileRef = storageRef(storage, path);
  const contentType = (file as File).type || 'application/octet-stream';
  await uploadBytes(fileRef, file, { contentType });
  const url = await getDownloadURL(fileRef);
  return { name: fileName, url, path, size: file.size, contentType };
}

async function removeStoredFiles(files: KsFileRef[]) {
  await Promise.all(files.filter((f) => f.path).map((f) => deleteObject(storageRef(storage, f.path as string)).catch(() => {})));
}

// ─── 학급 앨범·수업 자료 ────────────────────────────────

export function onKoreanSchoolPostsUpdate(termId: string | null | undefined, classId: string | null, cb: (rows: KoreanSchoolPost[]) => void): Unsub {
  if (!termId || !classId) {
    cb([]);
    return () => {};
  }
  return onSnapshot(
    query(subCol(termId, 'posts'), where('classId', '==', classId)),
    (snap) => cb(snap.docs
      .map((d) => ({ id: d.id, files: [], ...d.data() }) as unknown as KoreanSchoolPost)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
    (err) => {
      console.warn('[koreanSchool] 게시물 구독 실패:', err);
      cb([]);
    },
  );
}

export async function addKoreanSchoolPost(termId: string, post: Omit<KoreanSchoolPost, 'id' | 'createdAt'>): Promise<string> {
  const ref = await addDoc(subCol(termId, 'posts'), cleanForFirestore({ ...post, createdAt: nowIso() }));
  return ref.id;
}

export async function deleteKoreanSchoolPost(termId: string, post: KoreanSchoolPost): Promise<void> {
  await deleteDoc(doc(subCol(termId, 'posts'), post.id));
  await removeStoredFiles(post.files || []);
}

// ─── 교육과정 운영계획 ─────────────────────────────────

export async function saveKoreanSchoolCurriculumPlan(termId: string, classId: string, file: File, uploader: { email: string; name?: string }, previous?: KsUploadedFile | null): Promise<KsUploadedFile> {
  const stored = await uploadKoreanSchoolFile(termId, `${classId}/plan`, file, file.name);
  const plan: KsUploadedFile = { ...stored, uploadedAt: nowIso(), uploadedBy: uploader.email, uploadedByName: uploader.name || '' };
  await updateDoc(doc(subCol(termId, 'classes'), classId), cleanForFirestore({ curriculumPlan: plan, updatedAt: nowIso() }) as Record<string, any>);
  if (previous?.path && previous.path !== plan.path) await removeStoredFiles([previous]);
  return plan;
}

// ─── 평가 (진단평가 · 평가 결과 · 통지표 의견) ─────────

export function onKoreanSchoolEvaluationsUpdate(termId: string | null | undefined, cb: (rows: KoreanSchoolEvaluation[]) => void): Unsub {
  if (!termId) {
    cb([]);
    return () => {};
  }
  return onSnapshot(
    subCol(termId, 'evaluations'),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as KoreanSchoolEvaluation)),
    (err) => {
      console.warn('[koreanSchool] 평가 구독 실패:', err);
      cb([]);
    },
  );
}

/** 학급 평가 저장: kind별 학생 기록을 통째로 교체 (다른 kind는 유지) */
export async function saveKoreanSchoolEvaluation(
  termId: string,
  classId: string,
  kind: 'diagnostic' | 'final',
  entries: Record<string, KsDiagnosticEntry | KsFinalEntry>,
): Promise<void> {
  const ref = doc(subCol(termId, 'evaluations'), classId);
  await setDoc(ref, { updatedAt: nowIso() }, { merge: true });
  await updateDoc(ref, { [kind]: cleanForFirestore(entries), updatedAt: nowIso() });
}

// ─── 수상 ───────────────────────────────────────────────

export function onKoreanSchoolAwardsUpdate(termId: string | null | undefined, cb: (rows: KoreanSchoolAward[]) => void): Unsub {
  if (!termId) {
    cb([]);
    return () => {};
  }
  return onSnapshot(
    subCol(termId, 'awards'),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as KoreanSchoolAward)),
    (err) => {
      console.warn('[koreanSchool] 수상 구독 실패:', err);
      cb([]);
    },
  );
}

export async function addKoreanSchoolAwards(termId: string, awards: Omit<KoreanSchoolAward, 'id' | 'createdAt'>[]): Promise<void> {
  const now = nowIso();
  for (let i = 0; i < awards.length; i += 400) {
    const batch = writeBatch(getDb());
    awards.slice(i, i + 400).forEach((a) => batch.set(doc(subCol(termId, 'awards')), cleanForFirestore({ ...a, createdAt: now })));
    await batch.commit();
  }
}

export async function deleteKoreanSchoolAwards(termId: string, awardIds: string[]): Promise<void> {
  for (let i = 0; i < awardIds.length; i += 400) {
    const batch = writeBatch(getDb());
    awardIds.slice(i, i + 400).forEach((id) => batch.delete(doc(subCol(termId, 'awards'), id)));
    await batch.commit();
  }
}
