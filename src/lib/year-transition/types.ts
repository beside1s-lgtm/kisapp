/**
 * 학년도 전환 준비 (차년도 초안) 데이터 모델
 *
 * 차년도 준비 작업은 현재 학년도 데이터(settings/orgStructure, master_students 등)를 건드리지 않고
 * 별도 초안 문서에만 저장한다. 실제 반영은 [학년도 전환] 실행 시에만 일어난다.
 *
 *  - settings/year_transition_{차년도}            : 학급 수·담임·학년부장 초안 + 진행 상태
 *  - settings/year_transition_{차년도}_placements : 학생 진급·반편성 초안
 */

/** 차년도 학년 값: 1~6학년, 졸업(6학년 → 졸업), 전출(학교를 떠나는 학생) */
export type TransitionGrade = '1' | '2' | '3' | '4' | '5' | '6' | '졸업' | '전출';

export const TRANSITION_GRADES: TransitionGrade[] = ['1', '2', '3', '4', '5', '6', '졸업', '전출'];
export const SCHOOL_GRADES = ['1', '2', '3', '4', '5', '6'] as const;

/** 학생 1명의 차년도 배치 초안 */
export type StudentPlacement = {
  studentId: string;
  studentEmail: string;
  name: string;
  /** 초안 작성 시점의 현재 학년·반·번호 (참고용) */
  fromGrade: string;
  fromClass: string;
  fromNum: string;
  /** 차년도 학년·반·번호 (반·번호가 빈 문자열이면 미배정) */
  toGrade: TransitionGrade;
  toClass: string;
  toNum: string;
};

export type YearTransitionStatus = 'draft' | 'completed';

/** 학급 수·담임·학년부장 초안 + 진행 상태 */
export type YearTransitionDraft = {
  sourceYear: number;
  targetYear: number;
  status: YearTransitionStatus;
  /** 차년도 학년별 학급 수 ("1" -> 4) */
  classCounts: { [grade: string]: number };
  /** 차년도 담임 ("1-1" -> email) */
  homerooms: { [gradeClass: string]: string };
  /** 차년도 학년부장 ("1" -> email) */
  gradeHeads: { [grade: string]: string };
  /**
   * 차년도 교과전담 (없으면 조직도 초안 → 올해 조직도의 교과전담을 그대로 씀).
   * 전환 시 조직도 subjectTeacherGroups 로 들어간다.
   */
  subjectGroups?: import('@/lib/types').SubjectTeacherGroup[];
  /** 시설별 차년도 담당 직접 지정 (시설 id -> email, '' = 지정 안 함). 자동 계산보다 우선 */
  facilityTeachers?: { [facilityId: string]: string };
  updatedAt?: string;
  updatedBy?: string;
};

/** [학급·담임] 탭에서 편집·저장하는 값 */
export type HomeroomEditable = Pick<YearTransitionDraft, 'classCounts' | 'homerooms' | 'gradeHeads' | 'subjectGroups' | 'facilityTeachers'>;

export type PlacementDraft = {
  targetYear: number;
  placements: { [studentId: string]: StudentPlacement };
  updatedAt?: string;
  updatedBy?: string;
};

/** 화면에서 쓰는 학생 행 (현재 학생 + 초안 병합 결과) */
export type PlacementRow = StudentPlacement & {
  gender?: string;
  /** 초안에 저장된 적이 없는 학생 (기본 진급안으로 표시 중) */
  isUnsaved: boolean;
};

/**
 * 차년도 조직도 초안 (settings/year_transition_{차년도}_org)
 * 담임(homerooms)·학년부장(gradeHeads)은 [학급·담임] 초안에서 따로 관리하므로 여기서는 쓰지 않는다.
 */
export type OrgDraftDoc = {
  targetYear: number;
  org: Partial<import('@/lib/types').OrgStructure>;
  /** 초안 시작 방식 (예전에 저장된 초안에는 'successor'가 남아 있을 수 있음 — 지금은 항상 'current') */
  seededFrom?: 'current' | 'successor';
  updatedAt?: string;
  updatedBy?: string;
};

/** 조직도의 기본 업무 담당 칸 (배열형) */
export const BUILTIN_DUTY_FIELDS = [
  { key: 'afterschoolManagers', label: '방과후학교' },
  { key: 'busManagers', label: '스쿨버스' },
  { key: 'systemManagers', label: '시스템설정' },
  { key: 'peTeachers', label: '학교체육' },
  { key: 'healthTeachers', label: '보건교사' },
  { key: 'safetyManagers', label: '안전지도' },
  { key: 'specialTeachers', label: '특수교사' },
  { key: 'librarianTeachers', label: '사서교사' },
  { key: 'handoverManagers', label: '인수인계' },
  { key: 'graduationManagers', label: '졸업' },
] as const;

export type BuiltinDutyKey = (typeof BUILTIN_DUTY_FIELDS)[number]['key'];

/** 차년도 업무분장표 (인수인계 > 차년도 업무분장표, settings/handover_next_year_roster_{올해 학년도}) 요약용 */
export type RosterRoleLite = {
  id: string;
  name: string;
  dept?: string;
  assigneeEmail: string;
  assigneeName: string;
};

/** 시설·학급 차년도 매핑 요약용 */
export type FacilityLite = {
  id: string;
  /** 짧은 이름 (예: '1반') */
  name?: string;
  fullName: string;
  category: string;
  isActive: boolean;
  grade?: number;
  classNum?: number;
  teacherName?: string;
  teacherEmail?: string;
  nextYearName?: string;
  nextYearGrade?: number;
  nextYearClassNum?: number;
  nextYearTeacherName?: string;
  nextYearTeacherEmail?: string;
  nextYearLocation?: string;
};

/** [학년도 전환] 실행 단계 */
export const RUN_STEPS = [
  { id: 'snapshot', label: '현재 상태 보관 (복원용)' },
  { id: 'org', label: '조직도·담임·학년부장 반영' },
  { id: 'facilities', label: '시설·학급 담당 반영' },
  { id: 'students', label: '학생 진급·반편성 반영' },
  { id: 'calendar', label: '시스템 학년도·학사일정·방과후 학년도 전환' },
] as const;

export type RunStepId = (typeof RUN_STEPS)[number]['id'];
export type RunStepStatus = 'pending' | 'running' | 'done' | 'failed';

export type RunStepState = { status: RunStepStatus; at?: string; detail?: string; error?: string };

/** 실행 기록 (settings/year_transition_{차년도}_run) */
export type TransitionRunDoc = {
  sourceYear: number;
  targetYear: number;
  status: 'running' | 'failed' | 'completed' | 'restoring' | 'restore_failed' | 'restored';
  steps: Record<RunStepId, RunStepState>;
  startedAt: string;
  startedBy: string;
  heartbeatAt?: string;
  completedAt?: string;
  restoreSteps?: Record<string, RunStepState>;
  restoredAt?: string;
  restoredBy?: string;
  lastError?: string;
};

export type ChecklistLevel = 'ok' | 'warn' | 'error' | 'pending';

export type ChecklistItem = {
  id: string;
  group: string;
  label: string;
  level: ChecklistLevel;
  detail?: string;
  /** 문제 항목 예시 (최대 몇 개만) */
  samples?: string[];
  /** 해결할 탭 */
  tab?: string;
};
