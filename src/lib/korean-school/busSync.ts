import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { getKisbusDb } from '@/lib/kisbus/firebase';
import { ksBusGrade } from './constants';
import { cleanForFirestore, normalizeName, normalizePhone, parseYmd } from './rules';
import type { KoreanSchoolClass, KoreanSchoolStudent, KsAttendanceStatus } from '@/lib/types/koreanSchool';

/**
 * 한글학교 ↔ 스쿨버스(kisbusDb) 연동
 * - 한글학교 학생은 토요방과후 학생과 같은 토요일 버스를 타므로 스쿨버스 학생 명단에 학년 앞 'S'를 붙여 등록한다 (예: S3 / 2반).
 * - 주소는 토요일 등·하교 희망 정류장(suggested…)으로 넘기고, 정류장·좌석 배정은 스쿨버스 관리자가 한다.
 * - 동명이인 방지: 이름만으로 찾지 않고, 연동 ID → 한글학교 학생 ID → (S학년 학생 중) 이름 + 전화번호 순서로만 찾는다.
 */

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface KsBusSyncResult {
  created: number;
  updated: number;
  links: { studentId: string; kisbusStudentId: string }[];
  failed: { studentId: string; name: string; error: string }[];
}

export async function syncKoreanSchoolStudentsToKisbus(
  termId: string,
  students: KoreanSchoolStudent[],
  classesById: Record<string, KoreanSchoolClass>,
): Promise<KsBusSyncResult> {
  const kdb = getKisbusDb();
  const snap = await getDocs(collection(kdb, 'students'));
  const busStudents: (Record<string, any> & { id: string })[] = snap.docs.map((d) => ({ ...(d.data() as Record<string, any>), id: d.id }));
  const result: KsBusSyncResult = { created: 0, updated: 0, links: [], failed: [] };

  for (const s of students) {
    const cls = s.classId ? classesById[s.classId] : undefined;
    if (!cls) continue;
    try {
      const phoneKey = normalizePhone(s.phone);
      const existing =
        (s.kisbusStudentId ? busStudents.find((b) => b.id === s.kisbusStudentId) : undefined)
        || busStudents.find((b) => b.koreanSchoolStudentId === s.id)
        || busStudents.find((b) =>
          String(b.grade || '').toUpperCase().startsWith('S')
          && (normalizeName(b.nameKo) === normalizeName(s.name) || normalizeName(b.name) === normalizeName(s.name))
          && phoneKey.length >= 8
          && normalizePhone(b.contact) === phoneKey);

      const payload = cleanForFirestore({
        name: s.name,
        nameKo: s.name,
        nameEn: s.nameEn || s.name,
        contact: s.phone,
        grade: ksBusGrade(s.grade),
        class: cls.classNum,
        ...(s.gender === '남' ? { gender: 'Male' } : s.gender === '여' ? { gender: 'Female' } : {}),
        suggestedSatMorningDestination: s.address || null,
        suggestedSatAfternoonDestination: s.address || null,
        koreanSchoolStudentId: s.id,
        koreanSchoolTermId: termId,
        koreanSchoolCourse: s.course,
      });

      if (existing) {
        await updateDoc(doc(kdb, 'students', existing.id), payload as Record<string, any>);
        result.updated += 1;
        result.links.push({ studentId: s.id, kisbusStudentId: existing.id });
      } else {
        const added = await addDoc(collection(kdb, 'students'), {
          ...payload,
          number: null,
          morningDestinationId: null,
          afternoonDestinationId: null,
          afterSchoolDestinations: {},
          satMorningDestinationId: null,
          satAfternoonDestinationId: null,
          applicationStatus: 'pending',
          createdAt: new Date().toISOString(),
        });
        result.created += 1;
        result.links.push({ studentId: s.id, kisbusStudentId: added.id });
      }
    } catch (err: any) {
      result.failed.push({ studentId: s.id, name: s.name, error: err?.message || String(err) });
    }
  }
  return result;
}

/**
 * 출결을 스쿨버스 승차 기록에 반영 (그날 요일의 노선 중 학생이 좌석에 있는 노선만)
 * 반환값: 갱신한 노선 수
 */
export async function syncKsAttendanceToKisbus(date: string, changes: { kisbusStudentId: string; status: KsAttendanceStatus }[]): Promise<number> {
  const day = parseYmd(date);
  if (!day || !changes.length) return 0;
  const kdb = getKisbusDb();
  const routesSnap = await getDocs(query(collection(kdb, 'routes'), where('dayOfWeek', '==', DAY_NAMES[day.getDay()])));
  let touched = 0;

  for (const rDoc of routesSnap.docs) {
    const route = rDoc.data() as { type?: string; seating?: { studentId: string | null }[] };
    const seated = new Set((route.seating || []).map((seat) => seat.studentId).filter(Boolean) as string[]);
    const mine = changes.filter((c) => seated.has(c.kisbusStudentId));
    if (!mine.length) continue;

    const isReturnTrip = route.type === 'Afternoon' || route.type === 'AfterSchool';
    const notBoarding = mine.filter((c) => c.status === 'absent' || (c.status === 'early' && isReturnTrip)).map((c) => c.kisbusStudentId);
    const restore = mine.filter((c) => !notBoarding.includes(c.kisbusStudentId)).map((c) => c.kisbusStudentId);
    const attendanceRef = doc(kdb, 'routes', rDoc.id, 'attendance', date);

    if (notBoarding.length) {
      await setDoc(attendanceRef, {
        notBoarding: arrayUnion(...notBoarding),
        boarded: arrayRemove(...notBoarding),
        disembarked: arrayRemove(...notBoarding),
      }, { merge: true });
    }
    if (restore.length) {
      await setDoc(attendanceRef, { notBoarding: arrayRemove(...restore) }, { merge: true });
    }
    touched += 1;
  }
  return touched;
}

export interface KsBusRemoveResult {
  removedStudentIds: string[]; // 스쿨버스 명단에서 뺀 한글학교 학생 ID
  seatsFreed: number;
  skipped: { studentId: string; name: string; reason: string }[];
}

/**
 * 학기 종료: 이 학기에 스쿨버스로 보낸 한글학교 학생을 스쿨버스 명단에서 빼고 좌석을 비운다.
 * - 'S' 학년이 아닌 문서, 다음 학기에서 다시 연결한 문서는 건드리지 않는다.
 * - 지난 승차 기록(attendance)은 그대로 둔다. 다른 학생의 좌석은 바꾸지 않는다.
 */
export async function removeKoreanSchoolStudentsFromKisbus(termId: string, students: KoreanSchoolStudent[]): Promise<KsBusRemoveResult> {
  const kdb = getKisbusDb();
  const result: KsBusRemoveResult = { removedStudentIds: [], seatsFreed: 0, skipped: [] };
  const removedBusIds = new Set<string>();

  for (const s of students) {
    if (!s.kisbusStudentId) continue;
    try {
      const ref = doc(kdb, 'students', s.kisbusStudentId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() as Record<string, any>;
        if (!String(data.grade || '').toUpperCase().startsWith('S')) {
          result.skipped.push({ studentId: s.id, name: s.name, reason: 'S학년 학생이 아님' });
          continue;
        }
        if (data.koreanSchoolTermId && data.koreanSchoolTermId !== termId) {
          result.skipped.push({ studentId: s.id, name: s.name, reason: '다른 학기에서 다시 연결됨' });
          continue;
        }
        await deleteDoc(ref);
      }
      removedBusIds.add(s.kisbusStudentId);
      result.removedStudentIds.push(s.id);
    } catch (err: any) {
      result.skipped.push({ studentId: s.id, name: s.name, reason: err?.message || String(err) });
    }
  }

  if (removedBusIds.size) {
    const routesSnap = await getDocs(collection(kdb, 'routes'));
    for (const rDoc of routesSnap.docs) {
      const seating = ((rDoc.data() as { seating?: Record<string, any>[] }).seating) || [];
      let changed = false;
      const next = seating.map((seat) => {
        if (!seat.studentId || !removedBusIds.has(seat.studentId)) return seat;
        changed = true;
        result.seatsFreed += 1;
        return { seatNumber: seat.seatNumber, studentId: null, studentName: null, studentEmail: null, grade: null, class: null, stopId: null };
      });
      if (changed) await updateDoc(rDoc.ref, { seating: next });
    }
  }
  return result;
}
