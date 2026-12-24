import { auth } from '@/lib/firebase';
import type { StudentHint } from '@/lib/students/masterStudentKey';
import type { HomeroomAttendanceRecord } from '@/lib/services/homeroomAttendanceSync';

/**
 * 학생 명단·담임 출석부·질병대장을 직접 읽거나 쓸 수 없는 화면(학부모, 공유 출석부)이 쓰는 서버 API 호출 모음.
 * 교직원 화면은 지금처럼 Firestore를 직접 쓴다.
 */
async function post(path: string, body: Record<string, any>, needsLogin = true): Promise<any> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (needsLogin) {
    const user = auth.currentUser;
    if (!user) throw new Error('로그인이 필요합니다.');
    headers.Authorization = `Bearer ${await user.getIdToken()}`;
  }
  const res = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store' });
  const data = await res.json().catch(() => null);
  if (!data?.success) throw new Error(data?.error || `서버 응답 오류 (${res.status})`);
  return data;
}

/** 단서마다 통합학생 ID ('' = 특정하지 못함) */
export const resolveStudentIdsOnServer = async (hints: StudentHint[]): Promise<string[]> =>
  (await post('/api/students/resolve', { hints })).ids;

/** 학부모가 적은 자녀 정보를 통합학생계정에 반영. hints는 앞에서부터 처음 특정되는 학생을 쓴다 */
export const updateChildProfileOnServer = async (
  hints: StudentHint[],
  patch: Record<string, any>,
  source: 'bus' | 'parent'
): Promise<{ masterStudentId: string; changed: string[] }> => post('/api/parents/student-profile', { hints, patch, source });

/** 본인이 낸 신청서를 담임 출석부·질병대장에 반영. 버스·방과후 연동에 쓸 출석부 기록을 돌려준다 */
export const syncParentAbsenceOnServer = async (
  docId: string,
  parts: ('attendance' | 'disease' | 'certificate')[]
): Promise<{ records: HomeroomAttendanceRecord[]; masterEmail: string }> => post('/api/parents/absence-sync', { docId, parts });

/** 공유 출석부: 수강 신청 ID별 학생 키와 영문 이름 */
export const fetchSharedCourseRoster = async (
  courseId: string
): Promise<Record<string, { masterStudentId: string; nameEn: string }>> =>
  (await post('/api/afterschool/shared-roster', { courseId }, false)).roster;
