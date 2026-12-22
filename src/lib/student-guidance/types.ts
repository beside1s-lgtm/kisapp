/**
 * 학생 생활지도 (학생 안전지도 관리 > 3. 학생 생활지도)
 * - 예방교육 계획: student_guidance_plans/{학년도}
 * - 선도위원회 위원: student_guidance_committees/{학년도}, 회의: student_guidance_meetings/{id}
 * - 사안·조치: student_guidance_cases/{id} (학생 1명당 1건)
 */

export type Semester = 1 | 2;

/** 예방교육 대상 — 학생·교직원·학부모 각각 학기별 1회 이상 */
export type PreventionAudience = 'student' | 'staff' | 'parent';

export interface PreventionItem {
  id: string;
  semester: Semester;
  audience: PreventionAudience;
  title: string;
  /** 세부 대상 (예: 1~6학년) */
  target: string;
  /** 시기 (예: 3월) */
  period: string;
  hours: number;
  method: string;
  leader: string;
  /** 실시일 — 있으면 실시 완료 */
  doneOn?: string;
  participants?: number | null;
  resultNote?: string;
}

export interface PreventionPlanDoc {
  items?: Record<string, PreventionItem>;
}

export type CommitteeRole = '위원장' | '위원' | '간사';

export interface CommitteeMember {
  name: string;
  email: string;
  role: CommitteeRole;
}

export type CaseKind = 'discipline' | 'violence' | 'authority';

export type HearingStatus = '' | 'attended' | 'written' | 'declined';

export interface GuidanceCase {
  id: string;
  academicYear: number;
  /** 같은 사건으로 함께 등록한 학생들의 묶음 */
  incidentId: string;
  studentId: string;
  studentName: string;
  grade: string;
  classNum: string;
  studentNum: string;
  kind: CaseKind;
  incidentDate: string;
  place: string;
  /** 사안 내용 */
  details: string;
  /** 사실 확인·면담 기록 */
  investigation?: string;
  /** 보호자에게 알린 날 */
  guardianNotifiedOn?: string;
  /** 회부한 선도위원회 회의 */
  meetingId?: string;
  /** 학생·보호자 의견 진술 */
  hearing?: HearingStatus;
  hearingNote?: string;
  /** 조치 (MEASURES 의 key) */
  measure?: string;
  measureDetail?: string;
  decidedOn?: string;
  /** 출석정지 일수 */
  suspensionDays?: number | null;
  startOn?: string;
  endOn?: string;
  /** 조치 결정 통지일 */
  noticeOn?: string;
  closedOn?: string;
  closingNote?: string;
  /** 잘못 등록해 취소한 건 — 삭제하지 않고 남긴다 */
  cancelledOn?: string;
  cancelReason?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export type NewCaseInput = Pick<GuidanceCase, 'kind' | 'incidentDate' | 'place' | 'details'>;

/** 등록 뒤 바꿀 수 있는 칸 (학생·등록자는 바꾸지 않는다) */
export type CasePatch = Partial<
  Omit<
    GuidanceCase,
    'id' | 'incidentId' | 'studentId' | 'studentName' | 'grade' | 'classNum' | 'studentNum' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt' | 'updatedBy'
  >
>;

export interface GuidanceMeeting {
  id: string;
  academicYear: number;
  round: number;
  date: string;
  time: string;
  place: string;
  agenda: string;
  /** 참석 위원 이름 */
  attendees: string[];
  minutes: string;
  status: 'planned' | 'held' | 'cancelled';
  /** 위원에게 소집 알림을 보낸 시각 */
  noticeSentAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export type MeetingInput = Pick<GuidanceMeeting, 'round' | 'date' | 'time' | 'place' | 'agenda' | 'attendees' | 'minutes' | 'status'>;

export interface GuidanceStudent {
  id: string;
  name: string;
  grade: string;
  classNum: string;
  studentNum: string;
}
