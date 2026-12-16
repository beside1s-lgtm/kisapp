import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { KS_TERMS_COLLECTION } from '@/lib/korean-school/constants';
import { cleanForFirestore, getWindowState, normalizeName, normalizePhone, withTermDefaults } from '@/lib/korean-school/rules';
import {
  KS_MAX_KS_HISTORY, KS_MAX_PREFERENCES, KS_MOTIVATION_MAX, KS_TEACHING_PLAN_MAX, KS_MAX_TEACHING_CAREER, KS_QUALIFICATION_KINDS, KS_SIGNATURE_MAX_LENGTH,
  derivePreferenceSummary, ksWorkPeriodText, preferenceNeedsSubject,
} from '@/lib/korean-school/instructorApplication';
import type { KoreanSchoolTerm, KsGradePreference, KsInstructorAffiliation, KsPublicTermInfo, KsQualificationKind } from '@/lib/types/koreanSchool';

/**
 * 한글학교 공개 신청 서버 처리 (Admin SDK)
 * - 학부모(수강 신청)·강사 희망자(강사 신청)는 로그인 없이 링크로 접속하므로 Firestore에 직접 쓰지 않고 이 API를 거친다.
 * - 신청 기간은 기기 시계가 아닌 서버 시각으로 판정한다.
 */

export type KsPublicErrorCode = 'BAD_REQUEST' | 'NO_TERM' | 'CLOSED' | 'DUPLICATE';

export class KsPublicError extends Error {
  code: KsPublicErrorCode;
  status: number;
  field?: string;
  constructor(code: KsPublicErrorCode, status: number, message: string, field?: string) {
    super(message);
    this.code = code;
    this.status = status;
    this.field = field;
  }
}

export async function getActiveTermAdmin(): Promise<KoreanSchoolTerm | null> {
  const snap = await getAdminDb().collection(KS_TERMS_COLLECTION).where('active', '==', true).get();
  if (snap.empty) return null;
  const latest = [...snap.docs].sort((a, b) => b.id.localeCompare(a.id))[0];
  return withTermDefaults(latest.id, latest.data() as Partial<KoreanSchoolTerm>);
}

export function toPublicInfo(term: KoreanSchoolTerm, kind: 'student' | 'instructor'): KsPublicTermInfo {
  const openAt = kind === 'student' ? term.applyOpenAt : term.instructorOpenAt;
  const closeAt = kind === 'student' ? term.applyCloseAt : term.instructorCloseAt;
  const now = Date.now();
  return {
    termId: term.id,
    label: term.label,
    courses: term.courses,
    grades: term.grades,
    notice: kind === 'student' ? term.applyNotice : term.instructorNotice,
    openAt,
    closeAt,
    state: getWindowState(openAt, closeAt, now),
    serverNow: now,
    ...(kind === 'instructor' ? { workPeriod: ksWorkPeriodText(term) } : {}),
  };
}

const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

function assertOpen(openAt: string | null, closeAt: string | null) {
  const state = getWindowState(openAt, closeAt, Date.now());
  if (state === 'unset') throw new KsPublicError('CLOSED', 403, '신청 기간이 아직 정해지지 않았습니다.');
  if (state === 'before') throw new KsPublicError('CLOSED', 403, '아직 신청 기간이 아닙니다. 안내된 시작 시각 이후에 다시 접속해 주세요.');
  if (state === 'closed') throw new KsPublicError('CLOSED', 403, '신청 기간이 끝났습니다. 한글학교 담당자에게 문의해 주세요.');
}

/** 학부모 수강 신청 접수 */
export async function submitStudentApplication(body: any): Promise<{ id: string; termLabel: string }> {
  if (body?.website) throw new KsPublicError('BAD_REQUEST', 400, '잘못된 요청입니다.');
  const term = await getActiveTermAdmin();
  if (!term) throw new KsPublicError('NO_TERM', 404, '현재 진행 중인 한글학교 수강 신청이 없습니다.');
  assertOpen(term.applyOpenAt, term.applyCloseAt);

  const course = text(body?.course, 30);
  if (!term.courses.includes(course)) throw new KsPublicError('BAD_REQUEST', 400, '신청 강좌를 선택해 주세요.', 'course');
  const grade = text(body?.grade, 10);
  if (!term.grades.includes(grade)) throw new KsPublicError('BAD_REQUEST', 400, '학년을 선택해 주세요.', 'grade');
  const name = text(body?.name, 40);
  if (name.length < 2) throw new KsPublicError('BAD_REQUEST', 400, '학생 이름을 2글자 이상 입력해 주세요.', 'name');
  const phone = text(body?.phone, 30);
  const phoneKey = normalizePhone(phone);
  if (phoneKey.replace('+', '').length < 8) throw new KsPublicError('BAD_REQUEST', 400, '연락받을 전화번호를 숫자 8자리 이상 입력해 주세요.', 'phone');
  const address = text(body?.address, 200);
  if (address.length < 2) throw new KsPublicError('BAD_REQUEST', 400, '주소를 입력해 주세요.', 'address');
  const gender = body?.gender === '남' || body?.gender === '여' ? body.gender : '';
  if (!gender) throw new KsPublicError('BAD_REQUEST', 400, '성별을 선택해 주세요.', 'gender');
  if (body?.privacyAgreed !== true) throw new KsPublicError('BAD_REQUEST', 400, '개인정보 수집·이용에 동의해 주세요.', 'privacyAgreed');

  const db = getAdminDb();
  const col = db.collection(KS_TERMS_COLLECTION).doc(term.id).collection('students');
  const dupSnap = await col.where('phoneKey', '==', phoneKey).get();
  const duplicate = dupSnap.docs.some((d) => {
    const x = d.data();
    return x.status !== 'cancelled' && x.course === course && normalizeName(x.name) === normalizeName(name);
  });
  if (duplicate) {
    throw new KsPublicError('DUPLICATE', 409, `${name} 학생은 이미 ${course}에 신청되어 있습니다. 내용을 바꾸려면 한글학교 담당자에게 연락해 주세요.`);
  }

  const now = new Date().toISOString();
  const ref = await col.add(cleanForFirestore({
    course,
    grade,
    name,
    nameEn: text(body?.nameEn, 60),
    gender,
    phone,
    phoneKey,
    address,
    parentName: text(body?.parentName, 40),
    busUse: body?.busUse === true,
    memo: text(body?.memo, 500),
    status: 'applied',
    source: 'public_form',
    classId: null,
    number: null,
    kisbusStudentId: null,
    submittedAt: now,
    updatedAt: now,
  }));
  return { id: ref.id, termLabel: term.label };
}

const AFFILIATIONS: KsInstructorAffiliation[] = ['elementary', 'secondary', 'external'];

/** 강사 신청 접수 (같은 이메일로 다시 내면 내용을 갱신, 선발 상태는 유지) */
export async function submitInstructorApplication(body: any): Promise<{ id: string; termLabel: string }> {
  if (body?.website) throw new KsPublicError('BAD_REQUEST', 400, '잘못된 요청입니다.');
  const term = await getActiveTermAdmin();
  if (!term) throw new KsPublicError('NO_TERM', 404, '현재 진행 중인 한글학교 강사 모집이 없습니다.');
  assertOpen(term.instructorOpenAt, term.instructorCloseAt);

  const name = text(body?.name, 40);
  if (name.length < 2) throw new KsPublicError('BAD_REQUEST', 400, '이름을 2글자 이상 입력해 주세요.', 'name');
  const email = text(body?.email, 100).toLowerCase();
  if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) throw new KsPublicError('BAD_REQUEST', 400, '올바른 이메일 주소를 입력해 주세요.', 'email');
  const phone = text(body?.phone, 30);
  if (normalizePhone(phone).replace('+', '').length < 8) throw new KsPublicError('BAD_REQUEST', 400, '전화번호를 숫자 8자리 이상 입력해 주세요.', 'phone');
  const affiliation = AFFILIATIONS.includes(body?.affiliation) ? (body.affiliation as KsInstructorAffiliation) : null;
  if (!affiliation) throw new KsPublicError('BAD_REQUEST', 400, '현재 소속을 선택해 주세요.', 'affiliation');
  const birthDate = text(body?.birthDate, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) throw new KsPublicError('BAD_REQUEST', 400, '생년월일을 입력해 주세요.', 'birthDate');
  const list = (v: unknown, max: number): any[] => (Array.isArray(v) ? v.slice(0, max) : []);
  const qualifications = list(body?.qualifications, KS_QUALIFICATION_KINDS.length)
    .filter((q) => KS_QUALIFICATION_KINDS.includes(q?.kind))
    .map((q) => ({ kind: q.kind as KsQualificationKind, detail: text(q.detail, 120) }));
  const preferences: KsGradePreference[] = [];
  for (const p of list(body?.preferences, KS_MAX_PREFERENCES)) {
    const grade = text(p?.grade, 10);
    if (!grade) continue;
    if (!term.grades.includes(grade)) throw new KsPublicError('BAD_REQUEST', 400, '희망 학년을 다시 골라 주세요.', 'preferences');
    const subject = preferenceNeedsSubject(grade) ? text(p?.subject, 30) : '';
    if (preferenceNeedsSubject(grade) && !term.courses.includes(subject)) throw new KsPublicError('BAD_REQUEST', 400, '4~8학년은 희망 과목을 골라 주세요.', 'preferences');
    preferences.push(subject ? { grade, subject } : { grade });
  }
  if (!preferences.length) throw new KsPublicError('BAD_REQUEST', 400, '1지망 학년을 골라 주세요.', 'preferences');
  const teachingCareer = list(body?.teachingCareer, KS_MAX_TEACHING_CAREER)
    .map((c) => ({ school: text(c?.school, 60), period: text(c?.period, 40) }))
    .filter((c) => c.school || c.period);
  const ksHistory = list(body?.ksHistory, KS_MAX_KS_HISTORY)
    .map((h) => ({ year: text(h?.year, 4), semester: text(h?.semester, 2), grade: text(h?.grade, 10) }))
    .filter((h) => h.year || h.semester || h.grade);
  if (String(body?.motivation ?? '').trim().length > KS_MOTIVATION_MAX) throw new KsPublicError('BAD_REQUEST', 400, `지원 동기는 ${KS_MOTIVATION_MAX}자까지 적을 수 있습니다.`, 'motivation');
  if (String(body?.teachingPlan ?? '').trim().length > KS_TEACHING_PLAN_MAX) throw new KsPublicError('BAD_REQUEST', 400, `향후 지도 계획은 ${KS_TEACHING_PLAN_MAX}자까지 적을 수 있습니다.`, 'teachingPlan');
  const motivation = text(body?.motivation, KS_MOTIVATION_MAX);
  if (motivation.length < 10) throw new KsPublicError('BAD_REQUEST', 400, '지원 동기를 10글자 이상 적어 주세요.', 'motivation');
  const teachingPlan = text(body?.teachingPlan, KS_TEACHING_PLAN_MAX);
  if (teachingPlan.length < 10) throw new KsPublicError('BAD_REQUEST', 400, '향후 지도 계획을 10글자 이상 적어 주세요.', 'teachingPlan');
  const signature = String(body?.signature || '');
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(signature) || signature.length > KS_SIGNATURE_MAX_LENGTH) {
    throw new KsPublicError('BAD_REQUEST', 400, '서명란에 서명해 주세요.', 'signature');
  }
  const { desiredCourse, desiredGrades } = derivePreferenceSummary(preferences, term.courses);
  if (body?.privacyAgreed !== true) throw new KsPublicError('BAD_REQUEST', 400, '개인정보 수집·이용에 동의해 주세요.', 'privacyAgreed');

  const ref = getAdminDb().collection(KS_TERMS_COLLECTION).doc(term.id).collection('instructors').doc(email);
  const prev = await ref.get();
  const now = new Date().toISOString();
  const prevStatus = prev.exists ? (prev.data()?.status as string) : '';
  await ref.set(cleanForFirestore({
    name,
    email,
    phone,
    affiliation,
    affiliationDetail: text(body?.affiliationDetail, 100),
    nameEn: text(body?.nameEn, 60),
    birthDate,
    qualifications,
    teachingYears: affiliation === 'external' ? text(body?.teachingYears, 10) : '',
    teachingCareer: affiliation === 'external' ? teachingCareer : [],
    preferences,
    ksHistory,
    desiredCourse,
    desiredGrades,
    motivation,
    teachingPlan,
    signature,
    // 본교 유초등 교사는 이미 시스템 계정이 있으므로 별도 권한 요청이 필요 없다
    needsSystemAccess: affiliation !== 'elementary' && body?.needsSystemAccess === true,
    status: prevStatus === 'approved' ? 'approved' : 'applied',
    submittedAt: prev.exists ? (prev.data()?.submittedAt || now) : now,
    updatedAt: now,
  }), { merge: true });
  return { id: email, termLabel: term.label };
}
