import { collection, doc, getDoc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { historyRecordsOf, mergeHistory } from '@/lib/student-council/logic';
import { councilTermId, type CouncilHistoryRecord, type CouncilMember, type CouncilTerm } from '@/lib/student-council/types';

/**
 * 학생 자치 — 학기별 전교어린이회 구성
 * 저장: student_council/{학년도}_{학기} (firestore.rules — 교직원 계정만)
 * 저장할 때 바뀐 학생의 통합 학생 계정(master_students.councilHistory)에도 그 학기 이력을 다시 쓴다.
 */
const COLLECTION = 'student_council';
const MASTER = 'master_students';

const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'number' && !Number.isFinite(x) ? null : x)));

/** 모든 학기 구성 구독 (학기당 문서 1개라 양이 적다) */
export function onStudentCouncilTermsUpdate(callback: (terms: CouncilTerm[]) => void, onError?: (err: unknown) => void) {
  return onSnapshot(
    collection(getDb(), COLLECTION),
    (snap) => {
      const terms = snap.docs
        .map((d) => d.data() as CouncilTerm)
        .filter((t) => Number.isFinite(t.academicYear) && (t.semester === 1 || t.semester === 2))
        .map((t) => ({ ...t, members: Array.isArray(t.members) ? t.members : [] }))
        .sort((a, b) => b.academicYear - a.academicYear || b.semester - a.semester);
      callback(terms);
    },
    (err) => {
      console.error('[studentCouncilService] subscribe error:', err);
      onError?.(err);
      callback([]);
    }
  );
}

export interface SaveCouncilResult {
  syncedStudents: number;
  /** 통합 학생 계정 문서가 없어 이력을 못 쓴 학생 */
  missingStudents: string[];
}

/**
 * 학기 구성 저장 + 통합 학생 계정 이력 동기화
 * previousMembers: 저장 전 구성 (빠진 학생의 이력도 지우기 위해)
 */
export async function saveCouncilTerm(
  term: Omit<CouncilTerm, 'updatedAt'>,
  previousMembers: CouncilMember[],
  updatedBy: { email: string; name?: string }
): Promise<SaveCouncilResult> {
  const db = getDb();
  const now = new Date().toISOString();
  const members = term.members.map((m) => ({
    studentId: m.studentId,
    name: m.name,
    grade: String(m.grade),
    classNum: String(m.classNum),
    studentNum: m.studentNum ?? null,
    role: m.role,
  }));

  await setDoc(
    doc(db, COLLECTION, councilTermId(term.academicYear, term.semester)),
    clean({
      academicYear: term.academicYear,
      semester: term.semester,
      members,
      electedOn: term.electedOn || null,
      note: term.note || null,
      updatedAt: now,
      updatedBy: updatedBy.email,
      updatedByName: updatedBy.name || null,
    })
  );

  // 이력 동기화 — 이번 학기에 들어 있었거나 새로 들어온 학생만
  const ids = Array.from(new Set([...previousMembers, ...members].map((m) => m.studentId).filter(Boolean)));
  const missingStudents: string[] = [];
  let syncedStudents = 0;
  const snaps = await Promise.all(ids.map((id) => getDoc(doc(db, MASTER, id))));
  let batch = writeBatch(db);
  let ops = 0;
  for (let i = 0; i < ids.length; i++) {
    const snap = snaps[i];
    if (!snap.exists()) {
      missingStudents.push(ids[i]);
      continue;
    }
    const existing = (snap.data().councilHistory || []) as CouncilHistoryRecord[];
    const next = mergeHistory(existing, term, historyRecordsOf({ ...term, members }, ids[i]));
    if (JSON.stringify(existing) === JSON.stringify(next)) continue;
    batch.update(snap.ref, { councilHistory: clean(next), updatedAt: now });
    syncedStudents++;
    if (++ops >= 400) {
      await batch.commit();
      batch = writeBatch(db);
      ops = 0;
    }
  }
  if (ops > 0) await batch.commit();
  return { syncedStudents, missingStudents };
}
