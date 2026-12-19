import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';

/**
 * 학년도 전환 준비 > 교원 이동 — 신임 교원 명단
 * 저장 위치: settings/year_transition_new_teachers_{targetYear} = { teachers: NewTeacher[], updatedAt, updatedBy }
 * 신임 교원은 현재 학년도 조직도에는 없고, 차년도 학급·담임/조직도 초안에서 배정할 수 있다.
 */
export interface NewTeacher {
  name: string;
  role: string;
  email: string;
  addedAt?: string;
  addedBy?: string;
}

const docId = (targetYear: number) => `year_transition_new_teachers_${targetYear}`;
export const normEmail = (e?: string | null) => (e || '').trim().toLowerCase();
export const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export function onNewTeachersUpdate(targetYear: number, cb: (list: NewTeacher[]) => void) {
  return onSnapshot(
    doc(getDb(), 'settings', docId(targetYear)),
    (snap) => {
      const raw = (snap.exists() ? (snap.data().teachers as NewTeacher[]) : []) || [];
      cb(raw.filter((t) => t && t.email).map((t) => ({ ...t, email: normEmail(t.email) })));
    },
    (err) => {
      console.error('onNewTeachersUpdate error:', err);
      cb([]);
    },
  );
}

export async function saveNewTeachers(targetYear: number, teachers: NewTeacher[], userEmail?: string | null) {
  const clean = teachers.map((t) => ({
    name: (t.name || '').trim(),
    role: (t.role || '').trim(),
    email: normEmail(t.email),
    addedAt: t.addedAt || new Date().toISOString(),
    addedBy: t.addedBy || normEmail(userEmail) || '',
  }));
  await setDoc(
    doc(getDb(), 'settings', docId(targetYear)),
    { teachers: clean, updatedAt: new Date().toISOString(), updatedBy: normEmail(userEmail) || '' },
    { merge: true },
  );
}
