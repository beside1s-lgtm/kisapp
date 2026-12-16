import { arrayUnion, collection, doc, getDoc, getDocs, updateDoc } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { KS_TERMS_COLLECTION } from '@/lib/korean-school/constants';
import { removeKoreanSchoolStudentsFromKisbus, type KsBusRemoveResult } from '@/lib/korean-school/busSync';
import { cleanForFirestore, normalizeName, normalizePhone } from '@/lib/korean-school/rules';
import { updateKoreanSchoolStudents, updateKoreanSchoolTerm } from '@/lib/services/koreanSchoolService';
import type {
  KoreanSchoolClass,
  KoreanSchoolStudent,
  KoreanSchoolTerm,
  KsLevel,
  KsStaffNote,
  KsStudentStatus,
} from '@/lib/types/koreanSchool';

/**
 * 한글학교 학생 기록 (교직원 전용 — 학부모 화면·공개 API에는 절대 내보내지 않는다)
 * - 학기 종료: 수료 처리 + 스쿨버스 명단 정리
 * - 반 편성 참고 수준 · 요주의 · 메모
 * - 지난 학기 수료 이력 조회 (이름 + 보호자 전화번호로 같은 학생을 찾는다)
 */

const nowIso = () => new Date().toISOString();
const studentRef = (termId: string, studentId: string) => doc(getDb(), KS_TERMS_COLLECTION, termId, 'students', studentId);

export interface KsActor {
  email: string;
  name?: string;
}

// ─── 학기 종료 ──────────────────────────────────────────

export interface KsTermClosePreview {
  completed: KoreanSchoolStudent[]; // 확정 + 학급 배정
  notCompleted: KoreanSchoolStudent[]; // 확정했지만 학급 미배정
  busLinked: KoreanSchoolStudent[]; // 스쿨버스 명단에 보낸 학생
}

export function previewTermClose(students: KoreanSchoolStudent[], classes: KoreanSchoolClass[]): KsTermClosePreview {
  const classIds = new Set(classes.map((c) => c.id));
  const enrolled = students.filter((s) => s.status === 'enrolled');
  return {
    completed: enrolled.filter((s) => s.classId && classIds.has(s.classId)),
    notCompleted: enrolled.filter((s) => !s.classId || !classIds.has(s.classId)),
    busLinked: students.filter((s) => !!s.kisbusStudentId),
  };
}

/** 학기 종료: 스쿨버스 명단에서 빼고, 수료 여부를 기록하고, 학기를 종료 상태로 바꾼다 */
export async function closeKoreanSchoolTerm(
  term: KoreanSchoolTerm,
  students: KoreanSchoolStudent[],
  classes: KoreanSchoolClass[],
  by: KsActor,
): Promise<{ completed: number; notCompleted: number; bus: KsBusRemoveResult }> {
  const preview = previewTermClose(students, classes);
  const bus = await removeKoreanSchoolStudentsFromKisbus(term.id, preview.busLinked);
  const now = nowIso();
  const removed = new Set(bus.removedStudentIds);
  const completedIds = new Set(preview.completed.map((s) => s.id));

  const updates = students
    .filter((s) => s.status === 'enrolled' || removed.has(s.id))
    .map((s) => ({
      id: s.id,
      patch: {
        ...(s.status === 'enrolled' ? { completed: completedIds.has(s.id), completedAt: now } : {}),
        ...(removed.has(s.id) ? { kisbusStudentId: null, kisbusRemovedAt: now } : {}),
      } as Partial<KoreanSchoolStudent>,
    }));
  if (updates.length) await updateKoreanSchoolStudents(term.id, updates);
  await updateKoreanSchoolTerm(term.id, { closedAt: now, closedBy: by.email, closedByName: by.name || null });
  return { completed: preview.completed.length, notCompleted: preview.notCompleted.length, bus };
}

/** 학기 종료 취소 (스쿨버스 명단은 되살리지 않는다 — 필요하면 [스쿨버스로 보내기]를 다시 누른다) */
export async function reopenKoreanSchoolTerm(termId: string): Promise<void> {
  await updateKoreanSchoolTerm(termId, { closedAt: null, closedBy: null, closedByName: null });
}

// ─── 반 편성 참고 수준 · 요주의 · 메모 ──────────────────

export async function updateKoreanSchoolStudentFlags(
  termId: string,
  studentId: string,
  flags: { level?: KsLevel; caution?: boolean; cautionReason?: string },
): Promise<void> {
  await updateDoc(studentRef(termId, studentId), cleanForFirestore({ ...flags, updatedAt: nowIso() }) as Record<string, any>);
}

export async function addKoreanSchoolStaffNote(termId: string, studentId: string, text: string, by: KsActor): Promise<void> {
  const note: KsStaffNote = cleanForFirestore({
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    text: text.trim(),
    authorEmail: by.email.toLowerCase(),
    authorName: by.name || '',
    createdAt: nowIso(),
  });
  await updateDoc(studentRef(termId, studentId), { staffNotes: arrayUnion(note), updatedAt: nowIso() });
}

export async function deleteKoreanSchoolStaffNote(termId: string, studentId: string, noteId: string): Promise<void> {
  const ref = studentRef(termId, studentId);
  const snap = await getDoc(ref);
  const notes = ((snap.data()?.staffNotes as KsStaffNote[] | undefined) || []).filter((n) => n.id !== noteId);
  await updateDoc(ref, { staffNotes: notes, updatedAt: nowIso() });
}

// ─── 지난 학기 이력 ─────────────────────────────────────

export interface KsHistoryEntry {
  termId: string;
  termLabel: string;
  termClosed: boolean;
  studentId: string;
  course: string;
  grade: string;
  className: string;
  status: KsStudentStatus;
  completed: boolean | null;
  level: KsLevel;
  caution: boolean;
  cautionReason: string;
  notes: KsStaffNote[];
}

/** 같은 학생 판별 키: 이름 + 보호자 전화번호 (이름만으로는 묶지 않는다) */
export function ksPersonKey(s: { name: string; phone?: string; phoneKey?: string }): string {
  const phone = s.phoneKey || normalizePhone(s.phone || '');
  return phone ? `${normalizeName(s.name)}|${phone}` : '';
}

/** 지정한 학기를 뺀 모든 학기의 학생 기록 (사람별, 최근 학기 먼저) */
export async function loadKoreanSchoolHistory(excludeTermId: string | null): Promise<Map<string, KsHistoryEntry[]>> {
  const db = getDb();
  const termSnap = await getDocs(collection(db, KS_TERMS_COLLECTION));
  const terms = termSnap.docs.filter((d) => d.id !== excludeTermId);
  const perTerm = await Promise.all(terms.map(async (t) => {
    const [stuSnap, clsSnap] = await Promise.all([
      getDocs(collection(db, KS_TERMS_COLLECTION, t.id, 'students')),
      getDocs(collection(db, KS_TERMS_COLLECTION, t.id, 'classes')),
    ]);
    const classNames = new Map(clsSnap.docs.map((c) => [c.id, String(c.data().name || '')]));
    const tData = t.data();
    return stuSnap.docs.map((d) => {
      const s = d.data() as KoreanSchoolStudent;
      return {
        key: ksPersonKey(s),
        entry: {
          termId: t.id,
          termLabel: String(tData.label || t.id),
          termClosed: !!tData.closedAt,
          studentId: d.id,
          course: s.course,
          grade: s.grade,
          className: s.classId ? classNames.get(s.classId) || '' : '',
          status: s.status,
          completed: typeof s.completed === 'boolean' ? s.completed : null,
          level: s.level || '',
          caution: !!s.caution,
          cautionReason: s.cautionReason || '',
          notes: s.staffNotes || [],
        } satisfies KsHistoryEntry,
      };
    });
  }));

  const map = new Map<string, KsHistoryEntry[]>();
  perTerm.flat().forEach(({ key, entry }) => {
    if (!key) return;
    if (entry.status === 'applied' && !entry.notes.length && !entry.caution) return; // 신청만 하고 끝난 기록은 생략
    map.set(key, [...(map.get(key) || []), entry]);
  });
  map.forEach((list) => list.sort((a, b) => b.termId.localeCompare(a.termId)));
  return map;
}

/** 이력 요약: 수료 횟수 · 최근 수료 · 지난 요주의 */
export function summarizeHistory(entries: KsHistoryEntry[] | undefined) {
  const list = entries || [];
  const completed = list.filter((e) => e.completed === true);
  return {
    completedCount: completed.length,
    lastCompleted: completed[0] || null,
    pastCaution: list.find((e) => e.caution) || null,
    pastNoteCount: list.reduce((n, e) => n + e.notes.length, 0),
  };
}
