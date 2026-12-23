import { getAdminAuth, getAdminDb } from '@/lib/server/firebaseAdmin';
import { sumAbsenceDays, sumFieldTripDays, type ApplicationDaysTarget } from '@/lib/absence/applicationDays';
import { normalizeEmail, normalizeStudentName } from '@/lib/students/masterStudentKey';

/**
 * 학부모 화면의 연간 누적 체험학습·결석 일수 (Admin SDK, 서버 전용)
 * - 누적 일수에는 담임이 대리작성한 신청서와 다른 보호자 계정이 낸 신청서도 들어가는데,
 *   학부모는 본인이 낸 문서만 읽을 수 있다. 그래서 문서는 서버가 읽고 화면에는 합계만 돌려준다.
 * - 계정에 등록된 자녀는 그 자녀의 모든 신청서로, 그 밖의 이름은 본인이 낸 신청서만으로 센다.
 */

export class ParentApplicationDaysError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface ParentCaller {
  email: string;
  profile: Record<string, any>;
}

/** 요청자 확인: Bearer 토큰 → 학교 계정 → users/{email} 프로필. 개발 서버에서만 우회 로그인 프로필 허용 */
async function resolveParentCaller(authorizationHeader: string | null, devProfile?: any): Promise<ParentCaller> {
  const token = authorizationHeader?.startsWith('Bearer ') ? authorizationHeader.slice(7).trim() : '';
  if (!token) {
    if (process.env.NODE_ENV === 'development' && devProfile && typeof devProfile === 'object') {
      return { email: normalizeEmail(devProfile.email), profile: devProfile };
    }
    throw new ParentApplicationDaysError(401, '로그인이 필요합니다. 다시 로그인한 뒤 시도해 주세요.');
  }

  let email = '';
  let verified = false;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    email = normalizeEmail(decoded.email);
    verified = decoded.email_verified === true || decoded.firebase?.sign_in_provider === 'custom';
  } catch {
    throw new ParentApplicationDaysError(401, '로그인 정보가 만료되었습니다. 다시 로그인해 주세요.');
  }
  // users 문서는 누구나 만들 수 있으므로 문서가 있는지만 보지 않고 학교 계정인지 확인한다 (approvals 규칙의 schoolEmail과 같은 기준)
  if (!verified || !/^[^@]+@kshcm\.net$/.test(email)) {
    throw new ParentApplicationDaysError(403, '학교 계정으로 로그인한 뒤 이용해 주세요.');
  }

  const snap = await getAdminDb().collection('users').doc(email).get();
  if (!snap.exists) throw new ParentApplicationDaysError(403, '등록된 계정만 이용할 수 있습니다.');
  return { email, profile: snap.data() || {} };
}

/** 계정에 등록된 자녀(대표 자녀, 형제·자매)의 이름인지 */
function isRegisteredChild(profile: Record<string, any>, studentName: string): boolean {
  const target = normalizeStudentName(studentName);
  const siblings: any[] = Array.isArray(profile.linkedStudents) ? profile.linkedStudents : [];
  return [profile.studentName, ...siblings.map((s) => s?.nameKo)].some((name) => normalizeStudentName(name) === target);
}

export async function getParentApplicationDays(
  authorizationHeader: string | null,
  input: { studentName?: unknown; gradeClassNumber?: unknown; year?: unknown },
  devProfile?: any
): Promise<{ fieldTripDays: number; absenceDays: number }> {
  const caller = await resolveParentCaller(authorizationHeader, devProfile);

  const target: ApplicationDaysTarget = {
    studentName: String(input?.studentName || ''),
    gradeClassNumber: String(input?.gradeClassNumber || ''),
    year: String(input?.year || ''),
  };
  if (!normalizeStudentName(target.studentName) || !target.gradeClassNumber || !/^\d{4}$/.test(target.year)) {
    throw new ParentApplicationDaysError(400, '학생 이름, 학년-반-번호, 연도를 확인해 주세요.');
  }

  const parentDocs = getAdminDb().collection('approvals').where('docType', '==', 'parent');
  const scoped = isRegisteredChild(caller.profile, target.studentName)
    ? parentDocs.where('parentFormData.studentName', '==', target.studentName)
    : parentDocs.where('requesterEmail', '==', caller.email);

  // 첨부(사진·PDF)까지 읽지 않도록 계산에 쓰는 필드만 가져온다
  const snap = await scoped
    .select(
      'status', 'parentFormData.type', 'parentFormData.studentName', 'parentFormData.gradeClassNumber',
      'parentFormData.absenceType', 'parentFormData.tripPeriod', 'parentFormData.absencePeriod'
    )
    .get();
  const docs = snap.docs.map((d) => d.data());
  return { fieldTripDays: sumFieldTripDays(docs, target), absenceDays: sumAbsenceDays(docs, target) };
}
