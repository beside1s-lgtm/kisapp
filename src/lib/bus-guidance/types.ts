/** 차량 안전 탑승 지도요청서 (학생 생활지도 규정 제31조 제2항) */
export interface BusGuidanceRequest {
  id: string;
  /** 통합 학생 계정 문서 ID (master_students) — 졸업사정 감점이 이 값으로 연결된다 */
  studentId: string;
  /** 스쿨버스 학생 문서 ID */
  busStudentId: string;
  studentName: string;
  /** 작성 당시 학년·반·번호 */
  grade: string;
  classNum: string;
  studentNum: string;
  /** 발행일 기준 학년도 (3월 시작) */
  academicYear: number;
  /** 1차·2차 … */
  round: number;
  busNo: string;
  incidentStart: string; // yyyy-MM-dd
  incidentEnd: string; // 하루면 시작일과 같다
  place: string;
  /** 사건 내용 */
  details: string;
  /** 가정에 보내는 안내문 */
  message: string;
  issuedOn: string; // yyyy-MM-dd
  homeroomTeacher: string;
  /** cancelled: 잘못 작성해 취소한 문서 — 감점에서 빠진다 */
  status: 'issued' | 'cancelled';
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  cancelledBy?: string;
  cancelledAt?: string;
}

export type BusGuidanceDraft = Omit<
  BusGuidanceRequest,
  'id' | 'academicYear' | 'status' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt' | 'cancelledBy' | 'cancelledAt'
>;
