/**
 * 교원 서비스 > 연수/자기계발
 * 교직원 연수 · 교직원 동아리 · 연구회를 하나의 모델(StaffDevGroup)로 관리한다.
 * Firestore: staff_development/{groupId}
 */

export type StaffDevKind = 'training' | 'club' | 'research';

/** recruiting: 모집중, active: 운영중, closed: 종료 */
export type StaffDevStatus = 'recruiting' | 'active' | 'closed';

export interface StaffDevMember {
  email: string;
  name: string;
  /** 소속 부서 (선택) */
  dept?: string;
  /** leader: 운영자(회장/강사/대표), member: 일반 참여자 */
  role: 'leader' | 'member';
  joinedAt: number;
}

/** 활동 기록(연수 차시 · 동아리 모임 · 연구회 협의회) */
export interface StaffDevActivity {
  id: string;
  /** yyyy-MM-dd */
  date: string;
  title: string;
  content?: string;
  /** 인정 시간(연수 이수 시간 / 활동 시간) */
  hours: number;
  /** 참석자 이메일 */
  attendees: string[];
  createdBy: string;
  createdAt: number;
}

/**
 * 활동비 배정 (연수/자기계발 담당자만 입력)
 * - per_member: 1인당 금액 × 인원 (인원 = 현재 회원 수 또는 정회원 수 등 직접 입력)
 * - lump_sum: 총 운영비 한 번에 배정
 */
export type StaffDevBudgetMode = 'per_member' | 'lump_sum';
export type StaffDevCurrency = 'VND' | 'KRW';

export interface StaffDevBudget {
  mode: StaffDevBudgetMode;
  currency: StaffDevCurrency;
  /** per_member: 1인당 금액 */
  perMemberAmount?: number;
  /** per_member: 인원 산정 기준 — members(배정 시점 회원 수) / manual(정회원 수 등 직접 입력) */
  headcountBasis?: 'members' | 'manual';
  /** per_member: 산정 인원 */
  headcount?: number;
  /** 배정 총액 (per_member면 1인당 × 인원) */
  totalAmount: number;
  note?: string;
  allocatedBy: string;
  allocatedByName: string;
  allocatedAt: number;
}

export interface StaffDevGroup {
  id: string;
  kind: StaffDevKind;
  /** 학년도 (3월 시작) */
  schoolYear: number;
  title: string;
  /** 세부 분류: 연수(직무연수/자율연수/원격연수…), 동아리(운동/문화…), 연구회(교과/수업…) */
  category: string;
  description: string;
  status: StaffDevStatus;
  /** 운영자 */
  leaderEmail: string;
  leaderName: string;
  /** 강사 · 연수기관 (연수 전용, 선택) */
  instructor?: string;
  location?: string;
  /** 정기 일정 안내 (예: 매주 수요일 15:30) */
  schedule?: string;
  /** yyyy-MM-dd */
  startDate?: string;
  endDate?: string;
  /** 정원 (0 = 제한 없음) */
  capacity: number;
  /** 연수 이수 기준 시간 (연수 전용, 0 = 미지정) */
  requiredHours: number;
  members: StaffDevMember[];
  /** 규칙 · 조회용 이메일 목록 (members와 동기) */
  memberEmails: string[];
  activities: StaffDevActivity[];
  /** 담당자가 배정한 활동비 (없으면 미배정) */
  budget?: StaffDevBudget | null;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export type StaffDevGroupInput = Pick<
  StaffDevGroup,
  | 'kind'
  | 'schoolYear'
  | 'title'
  | 'category'
  | 'description'
  | 'status'
  | 'instructor'
  | 'location'
  | 'schedule'
  | 'startDate'
  | 'endDate'
  | 'capacity'
  | 'requiredHours'
>;
