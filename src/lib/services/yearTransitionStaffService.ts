import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { deleteUser, getUserProfileByEmail, saveUserProfile } from '@/lib/services/userService';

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

/**
 * 신임 교원의 시스템 교직원 계정(users) 등록 — 시스템 설정 > 사용자 > 교직원의 [추가]와 같은 형식.
 * 소속 부서는 비워 두어 현재 학년도 조직도·인수인계 제출 대상에는 들어가지 않는다.
 * 이미 로그인했거나 등록된 계정이면 이름·직책과 교직원 표식만 채운다.
 */
export async function saveNewTeacherAccount(targetYear: number, t: Pick<NewTeacher, 'name' | 'role' | 'email'>) {
  const email = normEmail(t.email);
  const existing = await getUserProfileByEmail(email, true);
  const result = await saveUserProfile('', email, {
    email,
    name: t.name.trim(),
    role: t.role.trim() || '교사',
    isFaculty: true,
    isStaff: true,
    isManualFaculty: true,
    ...(existing ? {} : { registrationSource: 'manual_faculty' as const, newTeacherYear: targetYear }),
  });
  // saveUserProfile 은 DB 오류 때도 success: true 와 isFallback 을 돌려주므로 함께 확인한다
  if (!result.success || ('isFallback' in result && result.isFallback)) {
    throw new Error('시스템 교직원 계정을 저장하지 못했습니다.');
  }
}

/**
 * 신임 등록을 삭제할 때 계정도 정리한다.
 * 이 화면에서 만든 계정이고 아직 한 번도 로그인·서명 등록을 하지 않은 경우에만 지운다. 반환: 계정을 지웠는지
 */
export async function removeNewTeacherAccount(targetYear: number, email: string): Promise<boolean> {
  const u = await getUserProfileByEmail(normEmail(email), true);
  if (!u || u.newTeacherYear !== targetYear || u.uid || u.signature) return false;
  const result = await deleteUser(normEmail(email));
  if (!result.success) throw new Error(result.error);
  return true;
}
