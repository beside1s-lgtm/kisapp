import type {
  KsAttendanceStatus,
  KsInstructorAffiliation,
  KsInstructorStatus,
  KsStudentStatus,
} from '@/lib/types/koreanSchool';

/** 한글학교 화면 경로 (교직원 포털) */
export const KOREAN_SCHOOL_PATH = '/teacher/korean-school';
/** 공개 신청 화면 경로 (로그인 없이 접속) */
export const KOREAN_SCHOOL_APPLY_PATH = '/korean-school/apply';
export const KOREAN_SCHOOL_INSTRUCTOR_APPLY_PATH = '/korean-school/instructor';

/** 본교 계정이 없는(외부·중등) 한글학교 강사 계정의 직책 — 한글학교 화면만 이용 */
export const KOREAN_SCHOOL_INSTRUCTOR_ROLE = '한글학교강사';

export const KS_TERMS_COLLECTION = 'korean_school_terms';

export const DEFAULT_KS_COURSES = ['한글반', '역사반'];
export const DEFAULT_KS_GRADES = ['K', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
export const DEFAULT_KS_EVAL_AREAS: Record<string, string[]> = {
  한글반: ['듣기', '말하기', '읽기', '쓰기'],
  역사반: ['역사 이해', '탐구 활동', '수업 참여'],
};
export const KS_ACHIEVEMENT_LEVELS = ['매우 잘함', '잘함', '보통', '노력 요함'];
export const KS_DIAGNOSTIC_LEVELS = ['상', '중', '하'];
/** 반 편성 참고용 학업 수준 (교직원 전용) */
export const KS_PLACEMENT_LEVELS = ['상', '중', '하'] as const;
export const KS_PERFECT_ATTENDANCE_TITLE = '개근상';

export const KS_ATTENDANCE_LABELS: Record<KsAttendanceStatus, string> = {
  present: '출석',
  absent: '결석',
  late: '지각',
  early: '조퇴',
};

export const KS_ATTENDANCE_STYLES: Record<KsAttendanceStatus, string> = {
  present: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  absent: 'bg-rose-50 text-rose-800 border-rose-300',
  late: 'bg-amber-50 text-amber-900 border-amber-300',
  early: 'bg-sky-50 text-sky-800 border-sky-300',
};

export const KS_STUDENT_STATUS_LABELS: Record<KsStudentStatus, string> = {
  applied: '신청',
  enrolled: '확정',
  cancelled: '취소',
};

export const KS_INSTRUCTOR_STATUS_LABELS: Record<KsInstructorStatus, string> = {
  applied: '신청',
  approved: '선발',
  rejected: '미선발',
};

export const KS_AFFILIATION_LABELS: Record<KsInstructorAffiliation, string> = {
  elementary: '본교 유초등 교사',
  secondary: '본교 중등 교사',
  external: '본교 재직 교사 아님',
};

export const KS_WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

/** 학년 표시: 숫자는 'n학년', 그 밖의 값(K 등)은 그대로 */
export function ksGradeLabel(grade: string): string {
  const g = String(grade || '').trim();
  if (!g) return '-';
  if (/^\d+$/.test(g)) return `${g}학년`;
  if (g.toUpperCase() === 'K') return '유치(K)';
  return g;
}

/** 스쿨버스 앱 학년 값: 한글학교 학생은 학년 앞에 S를 붙여 토요방과후 학생과 구분 (예: S3, SK) */
export function ksBusGrade(grade: string): string {
  return `S${String(grade || '').trim().toUpperCase()}`;
}

export function ksClassName(course: string, grade: string, classNum: string): string {
  return `${course} ${ksGradeLabel(grade)} ${classNum}반`;
}
