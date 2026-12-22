/**
 * 학생 자치 — 학기별 전교어린이회 구성
 * 임원 직 키는 졸업사정 공로(OfficerRoleKey)와 같게 맞춰 그대로 횟수로 셀 수 있게 한다.
 */
export type CouncilRole = 'schoolPresident' | 'schoolVice' | 'classPresident' | 'classVice';
export type CouncilSemester = 1 | 2;

export const COUNCIL_ROLES: { key: CouncilRole; label: string; scope: 'school' | 'class'; max: number }[] = [
  { key: 'schoolPresident', label: '전교회장', scope: 'school', max: 1 },
  { key: 'schoolVice', label: '전교부회장', scope: 'school', max: 4 },
  { key: 'classPresident', label: '학급회장', scope: 'class', max: 1 },
  { key: 'classVice', label: '학급부회장', scope: 'class', max: 2 },
];

export const councilRoleLabel = (role: CouncilRole) => COUNCIL_ROLES.find((r) => r.key === role)?.label || role;

/** 임원 1명 — 학년·반은 그 학기 당시 값으로 남긴다 (다음 해 진급 뒤에도 이력이 맞도록) */
export interface CouncilMember {
  studentId: string;
  name: string;
  grade: string;
  classNum: string;
  studentNum?: string | null;
  role: CouncilRole;
}

/** student_council/{학년도}_{학기} */
export interface CouncilTerm {
  academicYear: number;
  semester: CouncilSemester;
  members: CouncilMember[];
  /** 임원 선거일 등 참고 */
  electedOn?: string | null;
  note?: string | null;
  updatedAt?: string;
  updatedBy?: string;
  updatedByName?: string;
}

/** 통합 학생 계정(master_students.councilHistory)에 남기는 이력 1건 */
export interface CouncilHistoryRecord {
  academicYear: number;
  semester: CouncilSemester;
  role: CouncilRole;
  grade: string;
  classNum: string;
}

export const councilTermId = (academicYear: number, semester: CouncilSemester) => `${academicYear}_${semester}`;

/** 전교어린이회 대상 — 초등 1~6학년 */
export const COUNCIL_GRADES = ['1', '2', '3', '4', '5', '6'];
