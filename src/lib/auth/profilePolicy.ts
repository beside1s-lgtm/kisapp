import type { UserProfile } from '@/lib/types';

/**
 * 계정 종류 판정과 로그인 때의 권한 보정 기준 (화면과 서버가 함께 쓰는 순수 함수).
 * Firestore 규칙(users)은 본인이 자기 권한 항목을 바꾸는 것을 막으므로, 보정한 값의 저장은 서버만 한다.
 */
export const SUPER_ADMIN_EMAIL = 'beside1s@kshcm.net';
export const BUS_ACCOUNT_EMAIL = 'bus@kshcm.net';

const lc = (v?: string | null) => String(v || '').trim().toLowerCase();

/** 학번·입학년도로 시작하는 학생·학부모 계정 모양 */
export function isStudentPatternEmail(email?: string | null): boolean {
  const clean = lc(email);
  if (!clean || clean === SUPER_ADMIN_EMAIL || clean === BUS_ACCOUNT_EMAIL || clean.startsWith('teacher') || clean.startsWith('admin')) return false;
  return /^\d{2,8}[a-z0-9._-]*@kshcm\.net$/.test(clean) || clean.startsWith('s20') || clean.startsWith('student');
}

/**
 * 주어진 사용자가 교직원인지 여부를 일관성 있게 판별
 * - 슈퍼 관리자 / 스쿨버스 관리자: 무조건 교직원
 * - isFaculty === true 또는 isStaff === true 또는 isManualFaculty === true: 무조건 교직원
 * - 부서 소속(dept 설정 또는 조직도 부서원): 무조건 교직원
 * - 교직원 전용 직책(교사, 부장, 교감, 교장, 행정실 등): 교직원
 * - 학생/학부모 특화 정보(studentName, parentName, role: '학부모'/'학생'): 학생 계정
 * - 학번 형태(숫자 시작)이면서 위의 교직원 조건이 없는 경우: 학생 계정
 */
export function isFacultyMember(u: UserProfile | null | undefined, deptMemberSet?: Set<string>): boolean {
  if (!u) return false;
  const emailLower = (u.email || '').toLowerCase().trim();
  if (emailLower === SUPER_ADMIN_EMAIL || emailLower === BUS_ACCOUNT_EMAIL) return true;

  // 1. 명시적 교직원 플래그가 있는 경우 최우선 인정
  if (u.isFaculty === true || u.isStaff === true || u.isManualFaculty === true) return true;

  // 2. 부서가 지정되어 있거나 조직도 부서원에 포함된 경우 최우선 인정
  if (u.dept && u.dept.trim() !== '') return true;
  if (deptMemberSet && deptMemberSet.has(emailLower)) return true;

  // 3. 교직원 전용 직책을 가진 경우
  if (u.role && u.role !== '학부모' && u.role !== '학생' && u.role !== 'parent' && u.role !== 'student') {
    return true;
  }

  // 4. 학생/학부모 특화 정보가 있는 경우 학생 계정
  if (u.studentName || u.studentGrade || u.role === '학부모' || u.role === 'student' || u.role === 'parent') {
    return false;
  }

  // 5. 숫자로 시작하는 학번 이메일 패턴(예: 20211234, 2026hong)이면서 교직원 조건이 없으면 학생 계정
  if (/^\d{2,8}[a-zA-Z0-9._-]*@kshcm\.net$/i.test(emailLower)) {
    return false;
  }

  return true;
}

/** 조직도에서 부서원·부서장 이메일(소문자) 모음 */
export function deptMembersOf(org: { departments?: { memberEmails?: string[] | null; headEmail?: string | null }[] } | null | undefined): Set<string> {
  const set = new Set<string>();
  (org?.departments || []).forEach((d) => {
    (d.memberEmails || []).forEach((em) => set.add(lc(em)));
    if (d.headEmail) set.add(lc(d.headEmail));
  });
  return set;
}

export type PrivilegeCorrection = Partial<Pick<UserProfile, 'isAdmin' | 'isFaculty' | 'role' | 'loginRedirectUrl'>>;

/**
 * 로그인한 계정의 권한 항목 중 고쳐야 할 것만 돌려준다 (없으면 빈 객체).
 * @param studentPattern 화면은 개발 모드에서 기준이 조금 다르므로 직접 넘길 수 있다
 */
export function privilegeCorrections(
  profile: UserProfile,
  email: string,
  deptMembers?: Set<string>,
  studentPattern: boolean = isStudentPatternEmail(email),
): PrivilegeCorrection {
  const me = lc(email);
  const fix: PrivilegeCorrection = {};
  // 관리자 권한 강제 보정
  if (me === SUPER_ADMIN_EMAIL && !profile.isAdmin) fix.isAdmin = true;
  // 스쿨버스 전담 계정 로그인 시 이동 경로 기본 보정
  if (me === BUS_ACCOUNT_EMAIL && !profile.loginRedirectUrl) fix.loginRedirectUrl = '/admin/bus';

  if (studentPattern) {
    // 숫자 시작 이메일이라도 교직원 근거(교직원 플래그·부서·교직원 직책·조직도 부서원)가 있으면 교직원으로 인정
    if (isFacultyMember({ ...profile, email: me }, deptMembers)) {
      if (!profile.isFaculty) fix.isFaculty = true;
    } else {
      // 교직원 근거가 없는 학생/학부모 패턴 계정은 학부모/학생으로 취급 (교직원/관리자 권한 원천 차단)
      if (profile.role !== '학부모' && profile.role !== '학생') fix.role = '학부모';
      if (profile.isAdmin) fix.isAdmin = false;
      if (profile.isFaculty) fix.isFaculty = false;
    }
  }
  return fix;
}
