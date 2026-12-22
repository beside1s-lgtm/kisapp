import type { CouncilHistoryRecord } from '@/lib/student-council/types';

export type AcademicHistoryRecord = {
  academicYear: number;        // 학학년도 (예: 2025)
  grade: string;               // 당시 학년 (예: "4")
  classNum: string;            // 당시 반 (예: "4")
  studentNum?: string | null;  // 당시 번호 (예: "2")
  archivedAt: string;          // 아카이빙 일시 (ISO)
};

export type MasterStudent = {
  studentEmail: string;        // 주 식별자 계정 이메일 (예: "2023KANGDONGYUN@kshcm.net")
  studentId: string;           // Firestore 고유 ID (doc ID 또는 UUID)
  id?: string;                 // 고유 ID 별칭 (doc ID 호환)
  studentNumYear?: number;     // 입학년도/학번 (예: 2023)
  name: string;                // 이름
  nameKo?: string | null;
  nameEn?: string | null;
  grade: string;               // 학년 (예: "3")
  classNum: string;            // 반 (예: "2")
  studentNum?: string | null;  // 번호 (예: "5")
  gender?: 'Male' | 'Female'; // 미등록이면 없음 (추측값으로 채우지 않는다)
  contact: string;             // 본인/보호자 연락처
  emergencyContact?: string;   // 비상 연락처
  parentName?: string;         // 학부모 이름
  parentEmail?: string | null; // 보호자 연동 이메일
  address?: string | null;     // 주소
  kisbusNo?: string | null;    // 승차권 번호
  photoUrl?: string | null;    // 학생 사진 URL (가로세로 2cm 최적화 Base64 또는 이미지 URL)
  status?: string;             // 재학 상태 (예: enrolled, active)

  // [전출 신청] 담임 전출 신청 정보 (studentTransferService). 예정일까지는 학급 명단에 남는다.
  transferPending?: boolean;
  transferType?: 'transfer' | 'exemption' | 'other';  // 전출 / 면제 / 기타
  transferPlannedDate?: string | null;    // 전출 예정일 (yyyy-MM-dd, 담임 입력)
  transferConfirmedDate?: string | null;  // 전출 확정일 (yyyy-MM-dd, 학적 담당자 입력)
  transferDestination?: string | null;    // 가는 학교(국가)
  transferReason?: string | null;
  transferChecklist?: Record<string, boolean> | null; // 담임 전출 처리 체크리스트 (항목 키 → 완료 여부)
  transferReadyAt?: any; // 담임이 체크리스트를 마치고 [준비 완료]를 보낸 시각 (항목을 해제하면 지워짐)
  transferReadyBy?: string | null;
  transferReadyByName?: string | null;
  transferManagerChecklist?: Record<string, boolean>; // 학적 담당자 체크리스트 (transferManagerChecklist.ts)
  transferHealthRecordTaskId?: string | null; // 보건교사 건강기록부 출력 요청 업무(department_tasks) id
  /** 전출자 교과 평가 입력 요청 (transferEvalService) — 학생을 가르친 교과 담당 교사별 상태 */
  transferEvalRequest?: {
    requestedAt: string;
    requestedBy: string; // 담임 이메일
    requestedByName?: string | null;
    pendingEmails: string[]; // 아직 '입력 완료'를 누르지 않은 교사 (팝업·카드 표시 조건)
    targets: { email: string; name: string; subjects: string[]; status: 'requested' | 'done'; requestedAt: string; doneAt?: string | null }[];
  } | null;
  /** 5·6학년 전출: PAPS 기록이 모자랄 때 체육 담당에게 보낸 확인 요청 (transferPapsService) */
  transferPapsRequest?: {
    status: 'requested' | 'not_measured' | 'entered';
    missingFactors: string[];
    targets: string[]; // 체육 담당 이메일
    requestedAt: string;
    requestedBy: string; // 담임 이메일
    requestedByName?: string | null;
    respondedAt?: string | null;
    responderEmail?: string | null;
    responderName?: string | null;
  } | null;
  siblingGroupId?: string | null; // 형제·자매 그룹 식별자 (가족 묶음)

  // [학적 이력 아카이브] 과거 학학년도별 학년/반/번호 아카이브 기록
  academicHistory?: AcademicHistoryRecord[];

  // [학생 자치] 학기별 전교어린이회 임원 이력 (studentCouncilService가 학기 구성을 저장할 때 다시 씀)
  councilHistory?: CouncilHistoryRecord[];

  // [서브도메인 1] 방과후 수강 & 청구 요약
  afterschoolSummary?: {
    enrolledCourseIds?: string[];
    enrolledCourseTitles?: string[];
    enrolledCourses?: {
      courseId: string;
      title: string;
      days: string[];
      classroom?: string;
      classTime?: string;
      instructorName?: string;
      kisbusNo?: string;
    }[];
    totalTuition?: number;
    paymentStatus?: 'PAID' | 'UNPAID' | 'PARTIAL';
  };

  // [서브도메인 2] 스쿨버스 탑승 & 노선 지정 요약
  busSummary?: {
    morningDestinationId?: string | null;
    afternoonDestinationId?: string | null;
    afterSchoolDestinations?: Record<string, string | null>;
    satMorningDestinationId?: string | null;
    satAfternoonDestinationId?: string | null;
    assignedBusId?: string | null;
    assignedBusName?: string | null;
    assignedSeatNumber?: number | null;
    regularBusName?: string | null;
    regularBusDays?: string[];
    afterSchoolBuses?: {
      day: string;
      busName: string;
      courseTitle?: string;
    }[];
  };

  // [서브도메인 3] 출결 관리 요약
  attendanceSummary?: {
    totalAbsences?: number;
    totalLates?: number;
    lastAttendanceDate?: string | null;
  };

  // [서브도메인 4] 체험학습 신청 요약
  fieldTripSummary?: {
    activeApplicationsCount?: number;
    approvedCount?: number;
  };

  createdAt?: string;
  updatedAt?: string;
};

export type NewMasterStudent = Omit<MasterStudent, 'studentId'>;
