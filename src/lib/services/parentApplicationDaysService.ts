'use client';

import { auth } from '@/lib/firebase';

/**
 * 자녀의 연간 누적 체험학습·결석 일수 조회 (학부모 화면 전용)
 * - 학부모는 다른 사람이 낸 신청서를 읽을 수 없으므로 서버가 합계만 계산해 준다.
 * - 실패하면 0일로 처리한다 (documentService의 기존 조회와 같은 동작).
 * - 담임 화면은 documentService의 getStudentFieldTripDays / getStudentAbsenceDays를 그대로 쓴다.
 */
export async function fetchParentApplicationDays(
  studentName: string,
  gradeClassNumber: string,
  year: string,
  profile?: any
): Promise<{ fieldTripDays: number; absenceDays: number }> {
  const none = { fieldTripDays: 0, absenceDays: 0 };
  if (!studentName || !gradeClassNumber || !year) return none;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const body: Record<string, any> = { studentName, gradeClassNumber, year };
    const user = auth.currentUser;
    if (user) {
      headers.Authorization = `Bearer ${await user.getIdToken()}`;
    } else if (process.env.NODE_ENV === 'development' && profile) {
      body.devProfile = profile; // 로컬 개발 서버의 우회 로그인(Firebase 로그인 없음) 전용
    }
    const res = await fetch('/api/parents/application-days', { method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store' });
    const data = await res.json().catch(() => null);
    if (!data?.success) throw new Error(data?.error || `서버 응답 오류 (${res.status})`);
    return { fieldTripDays: data.fieldTripDays || 0, absenceDays: data.absenceDays || 0 };
  } catch (error) {
    console.error('[ParentApplicationDays] 누적 일수 조회 오류:', error);
    return none;
  }
}
