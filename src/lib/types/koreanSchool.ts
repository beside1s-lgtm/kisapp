/**
 * 한글학교 데이터 모델
 * - 본교 유초등과 분리된 별도 조직으로 운영한다. 학생은 통합학생계정이 없는 외부 신청 학생이다.
 * - Firestore: korean_school_terms/{termId} (학기 설정) + 하위 컬렉션
 *   students · instructors · classes · attendance · posts · evaluations · awards
 */

export type KsAttendanceStatus = 'present' | 'absent' | 'late' | 'early';
export type KsStudentStatus = 'applied' | 'enrolled' | 'cancelled';
export type KsInstructorStatus = 'applied' | 'approved' | 'rejected';
export type KsInstructorAffiliation = 'elementary' | 'secondary' | 'external';
export type KsGender = '남' | '여' | '';
/** 반 편성 참고용 학업 수준 (교직원 전용) */
export type KsLevel = '상' | '중' | '하' | '';

/** 담임·담당자가 남기는 학생 메모 (교직원 전용, 학부모 비공개) */
export interface KsStaffNote {
  id: string;
  text: string;
  authorEmail: string;
  authorName?: string;
  createdAt: string;
}

export interface KsDateItem {
  date: string; // YYYY-MM-DD
  name: string;
}

/** 학기(운영 단위) 설정 문서 */
export interface KoreanSchoolTerm {
  id: string; // 예: 2027-1
  year: number;
  semester: number;
  label: string; // 예: 2027학년도 1학기
  active: boolean; // 현재 운영 학기 (신청 링크·담임 화면 기준)
  // 수강 신청
  courses: string[]; // 예: ['한글반', '역사반']
  grades: string[]; // 예: ['K', '1', ... '9']
  applyOpenAt: string | null; // ISO 시각
  applyCloseAt: string | null;
  applyNotice: string;
  // 강사 신청
  instructorOpenAt: string | null;
  instructorCloseAt: string | null;
  instructorNotice: string;
  // 연간 계획
  operationStart: string | null; // YYYY-MM-DD
  operationEnd: string | null;
  classWeekday: number; // 0(일) ~ 6(토), 기본 토요일
  classTime: string; // 예: 09:00~12:00
  holidays: KsDateItem[];
  events: KsDateItem[];
  // 평가
  evaluationAreas: Record<string, string[]>; // 강좌별 평가 영역
  // 학기 종료 (수료 처리 + 스쿨버스 명단 정리)
  closedAt?: string | null;
  closedBy?: string | null;
  closedByName?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** 수강 신청 학생 (신청서 = 반별 명단의 한 행) */
export interface KoreanSchoolStudent {
  id: string;
  course: string;
  grade: string;
  name: string;
  nameEn?: string;
  gender?: KsGender;
  phone: string;
  phoneKey?: string; // 숫자만 남긴 전화번호 (중복 신청 확인용)
  address: string;
  parentName?: string;
  busUse: boolean;
  memo?: string;
  status: KsStudentStatus;
  source: 'public_form' | 'manual';
  classId?: string | null;
  number?: number | null; // 반 안 번호
  kisbusStudentId?: string | null; // 스쿨버스 학생 문서 ID (S학년)
  kisbusSyncedAt?: string | null;
  kisbusRemovedAt?: string | null; // 학기 종료로 스쿨버스 명단에서 뺀 시각
  // 학기 종료 시 수료 여부 (확정 + 학급 배정 = 수료)
  completed?: boolean | null;
  completedAt?: string | null;
  // 교직원 전용 기록 (학부모 비공개): 반 편성 참고 수준 · 요주의 · 메모
  level?: KsLevel;
  caution?: boolean;
  cautionReason?: string;
  staffNotes?: KsStaffNote[];
  submittedAt: string;
  updatedAt?: string;
}

/** 강사 지원서 자격 요건 (보유 자격 모두, 발급기관/발급번호/발급일자) */
export type KsQualificationKind = 'teacher' | 'korean_teacher' | 'korean_course' | 'certification';
export interface KsQualification {
  kind: KsQualificationKind;
  detail: string;
}
/** 외부 교원 교직 경력 한 줄 */
export interface KsTeachingCareer {
  school: string;
  period: string;
}
/** 담당 희망 학년 (1~3지망, 4~8학년만 과목 선택) */
export interface KsGradePreference {
  grade: string;
  subject?: string;
}
/** 토요한글학교 교육경력 한 줄 */
export interface KsPastTeaching {
  year: string;
  semester: string;
  grade: string;
}

/** 강사 신청 (문서 ID = 이메일 소문자) */
export interface KoreanSchoolInstructor {
  id: string;
  name: string;
  email: string;
  phone: string;
  affiliation: KsInstructorAffiliation;
  affiliationDetail?: string;
  desiredCourse?: string;
  desiredGrades?: string;
  career?: string;
  motivation?: string;
  // 학교 지원서 양식 항목 (공개 신청서에서 받음, 지원서 출력에 씀)
  nameEn?: string;
  birthDate?: string; // YYYY-MM-DD
  qualifications?: KsQualification[]; // 비어 있으면 '없음'
  teachingYears?: string; // 외부 교원 교직 경력 총 년수
  teachingCareer?: KsTeachingCareer[];
  preferences?: KsGradePreference[];
  ksHistory?: KsPastTeaching[];
  teachingPlan?: string; // 자기소개서 2. 향후 지도 계획
  signature?: string; // 신청인 서명 PNG data URL
  needsSystemAccess: boolean; // 본교 시스템 계정이 없어 한글학교 담임 기능 접근 권한이 필요함
  status: KsInstructorStatus;
  accessGrantedAt?: string | null;
  reviewNote?: string;
  submittedAt: string;
  updatedAt?: string;
}

/** 강사 신청서 불러오기 결과 (로그인한 본인: 계정 정보·이전 지원서·한글학교 교육경력) */
export interface KsInstructorPrefill {
  email: string;
  profile: {
    name: string;
    phone: string;
    affiliation: KsInstructorAffiliation | '';
    affiliationDetail: string;
    signature: string;
  };
  previous: {
    termId: string;
    termLabel: string;
    submittedAt: string;
    isCurrentTerm: boolean;
    data: Partial<KoreanSchoolInstructor>;
  } | null;
  history: KsPastTeaching[];
}

export interface KsFileRef {
  name: string;
  url: string;
  path?: string;
  size?: number;
  contentType?: string;
}

export interface KsUploadedFile extends KsFileRef {
  uploadedAt: string;
  uploadedBy: string;
  uploadedByName?: string;
}

/** 학급 */
export interface KoreanSchoolClass {
  id: string;
  course: string;
  grade: string;
  classNum: string;
  name: string;
  homeroomEmails: string[];
  homeroomNames: string[];
  classDates?: string[] | null; // null이면 학기 기본 수업일 사용
  room?: string;
  curriculumPlan?: KsUploadedFile | null; // 교육과정 운영계획
  createdAt?: string;
  updatedAt?: string;
}

export interface KsAttendanceEntry {
  status: KsAttendanceStatus;
  note?: string;
}

/** 학급·날짜별 출석부 (문서 ID = {classId}_{date}) */
export interface KoreanSchoolAttendance {
  id: string;
  classId: string;
  date: string;
  records: Record<string, KsAttendanceEntry>;
  updatedAt?: string;
  updatedBy?: string;
}

/** 학급 앨범 사진·수업 자료 */
export interface KoreanSchoolPost {
  id: string;
  classId: string;
  kind: 'photo' | 'material';
  title: string;
  description?: string;
  link?: string;
  files: KsFileRef[];
  createdAt: string;
  createdBy: string;
  createdByName?: string;
}

export interface KsDiagnosticEntry {
  score?: string;
  level?: string;
  memo?: string;
}

export interface KsFinalEntry {
  areas?: Record<string, string>;
  comment?: string;
}

/** 학급 평가 (문서 ID = classId): 학기 초 진단평가 · 학기 말 평가 결과 · 통지표 의견 */
export interface KoreanSchoolEvaluation {
  id: string;
  diagnostic?: Record<string, KsDiagnosticEntry>;
  final?: Record<string, KsFinalEntry>;
  updatedAt?: string;
}

export interface KoreanSchoolAward {
  id: string;
  title: string;
  kind: 'perfect_attendance' | 'manual';
  studentId: string;
  studentName: string;
  classId?: string;
  className?: string;
  note?: string;
  createdAt: string;
}

/** 공개 신청 화면에 내려주는 학기 정보 (개인정보 없음) */
export interface KsPublicTermInfo {
  termId: string;
  label: string;
  courses: string[];
  grades: string[];
  notice: string;
  openAt: string | null;
  closeAt: string | null;
  state: 'unset' | 'before' | 'open' | 'closed';
  serverNow: number;
  workPeriod?: string; // 강사 근무 기간 안내 (예: 2027. 3. 13.(토)~6. 26.(토) 14주)
}

/** 학급 예산에 연결된 전자 검수조서 (검사검수 → approvals docType 'inspection') */
export interface KsBudgetInspectionLink {
  docId: string;
  docNo?: string;
  title: string;
  totalAmount: number; // VND (세금 포함 최종 금액)
  categoryId?: string; // 예산 항목 (없으면 학급 첫 항목으로 집계)
  submittedAt: string;
  submittedBy: string;
  submittedByName?: string;
}

export type KsBudgetFileKind = 'receipt' | 'inspection';

/**
 * 학급 예산 (문서 ID = classId, korean_school_terms/{termId}/budgets)
 * - 담당자: 예산 할당 · 영수증/검수조서 제출 요청 · 확인
 * - 담임: 영수증 파일 · 검수조서 파일 올리기 또는 검사검수 기능으로 전자 검수조서 상신
 */
export interface KoreanSchoolBudget {
  id: string;
  classId: string;
  amount: number; // 할당 예산 합계 (VND) — 편성 확정 시 allocations 합계로 채워진다
  allocations?: Record<string, number>; // 예산 항목 ID → 학급 배분액 (편성 확정 시)
  studentCount?: number; // 배분 기준 학생 수 (편성 확정 시점)
  purpose?: string; // 용도·안내
  allocatedAt?: string | null;
  allocatedBy?: string | null;
  allocatedByName?: string | null;
  // 제출 요청
  requestedAt?: string | null;
  requestedBy?: string | null;
  requestNote?: string;
  dueDate?: string | null; // YYYY-MM-DD
  // 담임 제출물
  receipts: KsUploadedFile[];
  inspections: KsUploadedFile[];
  inspectionDocs: KsBudgetInspectionLink[];
  submittedAt?: string | null; // 마지막 제출 시각
  // 담당자 확인
  confirmedAt?: string | null;
  confirmedBy?: string | null;
  confirmedByName?: string | null;
  updatedAt?: string;
}

/** 예산 항목 종류: 공통(총액 편성) / 학급별(학생 1인당 단가 × 학급 학생 수로 배분) */
export type KsBudgetCategoryKind = 'common' | 'per_class';

export interface KsBudgetCategory {
  id: string;
  name: string;
  kind: KsBudgetCategoryKind;
  amount: number; // 공통 항목 편성액 (VND)
  perStudent: number; // 학급별 항목 학생 1인당 단가 (VND)
  memo?: string;
}

/** 학기 예산 편성 (korean_school_terms/{termId}/budget_plan/main) */
export interface KoreanSchoolBudgetPlan {
  totalAmount: number; // 예산 총액 (VND)
  categories: KsBudgetCategory[];
  status: 'draft' | 'confirmed';
  studentCounts?: Record<string, number>; // 확정 시점 학급별 학생 수
  confirmedAt?: string | null;
  confirmedBy?: string | null;
  confirmedByName?: string | null;
  updatedAt?: string;
}

/** 예산 집행 내역 (korean_school_terms/{termId}/budget_expenses) — 담당자가 기록 */
export interface KoreanSchoolBudgetExpense {
  id: string;
  categoryId: string;
  classId?: string | null; // 학급별 항목이면 학급
  date: string; // YYYY-MM-DD
  title: string;
  amount: number; // VND
  memo?: string;
  file?: KsUploadedFile | null;
  createdAt: string;
  createdBy: string;
  createdByName?: string;
}
