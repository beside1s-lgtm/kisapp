import { KS_MAX_PREFERENCES } from '@/lib/korean-school/instructorApplication';
import type { KsGradePreference, KsInstructorPrefill, KsInstructorAffiliation, KsPastTeaching, KsQualificationKind, KsTeachingCareer } from '@/lib/types/koreanSchool';

/** 강사 신청서 입력 상태 (학교 교사 지원서 양식 항목) */
export interface InstructorFormState {
  name: string;
  nameEn: string;
  birthDate: string;
  phone: string;
  email: string;
  affiliation: '' | KsInstructorAffiliation;
  affiliationDetail: string;
  qualifications: Partial<Record<KsQualificationKind, string>>; // 고른 자격 → 발급기관/발급번호/발급일자
  teachingYears: string;
  teachingCareer: KsTeachingCareer[];
  preferences: KsGradePreference[];
  ksHistory: KsPastTeaching[];
  motivation: string;
  teachingPlan: string;
  needsSystemAccess: boolean;
  privacyAgreed: boolean;
}

export const EMPTY_INSTRUCTOR_FORM: InstructorFormState = {
  name: '',
  nameEn: '',
  birthDate: '',
  phone: '',
  email: '',
  affiliation: '',
  affiliationDetail: '',
  qualifications: {},
  teachingYears: '',
  teachingCareer: [{ school: '', period: '' }],
  preferences: Array.from({ length: KS_MAX_PREFERENCES }, () => ({ grade: '', subject: '' })),
  ksHistory: [],
  motivation: '',
  teachingPlan: '',
  needsSystemAccess: false,
  privacyAgreed: false,
};

export type InstructorField =
  | 'name' | 'birthDate' | 'phone' | 'email' | 'affiliation' | 'preferences'
  | 'motivation' | 'teachingPlan' | 'signature' | 'privacyAgreed';

export const INSTRUCTOR_FIELD_ORDER: InstructorField[] = ['name', 'birthDate', 'phone', 'email', 'affiliation', 'preferences', 'motivation', 'teachingPlan', 'signature', 'privacyAgreed'];

export type SetInstructorField = <K extends keyof InstructorFormState>(k: K, v: InstructorFormState[K]) => void;

/** 서버로 보낼 값 (빈 행 정리) */
export function toInstructorPayload(f: InstructorFormState, signature: string) {
  return {
    name: f.name.trim(),
    nameEn: f.nameEn.trim(),
    birthDate: f.birthDate,
    phone: f.phone.trim(),
    email: f.email.trim(),
    affiliation: f.affiliation,
    affiliationDetail: f.affiliationDetail.trim(),
    qualifications: Object.entries(f.qualifications).map(([kind, detail]) => ({ kind, detail: (detail || '').trim() })),
    teachingYears: f.teachingYears.trim(),
    teachingCareer: f.teachingCareer.filter((c) => c.school.trim() || c.period.trim()),
    preferences: f.preferences.filter((p) => p.grade).map((p) => (p.subject ? { grade: p.grade, subject: p.subject } : { grade: p.grade })),
    ksHistory: f.ksHistory.filter((h) => h.year || h.semester || h.grade),
    motivation: f.motivation.trim(),
    teachingPlan: f.teachingPlan.trim(),
    needsSystemAccess: f.needsSystemAccess,
    privacyAgreed: f.privacyAgreed,
    signature,
  };
}

/** 불러온 정보로 입력칸 채우기: 계정 정보 → 이전 지원서 → 한글학교 교육경력 순으로 덮어쓴다 */
export function applyInstructorPrefill(prev: InstructorFormState, p: KsInstructorPrefill, grades: string[], courses: string[]): InstructorFormState {
  const d = p.previous?.data || {};
  const pick = (...vals: (string | undefined)[]) => vals.find((v) => v && v.trim()) || '';
  const prefs = (d.preferences || [])
    .filter((x) => grades.includes(x.grade))
    .map((x) => ({ grade: x.grade, subject: x.subject && courses.includes(x.subject) ? x.subject : '' }));
  const qualifications: InstructorFormState['qualifications'] = {};
  (d.qualifications || []).forEach((q) => { qualifications[q.kind] = q.detail || ''; });
  return {
    ...prev,
    name: pick(d.name, p.profile.name, prev.name),
    nameEn: pick(d.nameEn, prev.nameEn),
    birthDate: pick(d.birthDate, prev.birthDate),
    phone: pick(d.phone, p.profile.phone, prev.phone),
    email: p.email,
    affiliation: (d.affiliation || p.profile.affiliation || prev.affiliation) as InstructorFormState['affiliation'],
    affiliationDetail: pick(d.affiliationDetail, p.profile.affiliationDetail, prev.affiliationDetail),
    qualifications: d.qualifications ? qualifications : prev.qualifications,
    teachingYears: pick(d.teachingYears, prev.teachingYears),
    teachingCareer: d.teachingCareer?.length ? d.teachingCareer : prev.teachingCareer,
    preferences: prefs.length ? Array.from({ length: KS_MAX_PREFERENCES }, (_, i) => prefs[i] || { grade: '', subject: '' }) : prev.preferences,
    ksHistory: p.history.length ? p.history : prev.ksHistory,
    motivation: pick(d.motivation, prev.motivation),
    teachingPlan: pick(d.teachingPlan, prev.teachingPlan),
    needsSystemAccess: d.needsSystemAccess ?? prev.needsSystemAccess,
  };
}
