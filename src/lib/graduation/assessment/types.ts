/**
 * 졸업사정(KIS대상·대외상 선정 기초 자료) 모델
 * 규정: 「초등 졸업사정위원회 시상 규정」 제5조 1항 다목 — 공로 20 · 봉사 15 · 수상 15 · 평가 35 · 재학 연수 5 · 행동발달 10
 * 저장: Firestore `graduation_assessments/{학년도}` (위원회 전용 보안 규칙) (규정 + 위원회 기록 + 학생별 입력값)
 */

/** 임원 직 (3~6학년 본교 전교·학급 임원) */
export type OfficerRoleKey = 'classVice' | 'classPresident' | 'schoolVice' | 'schoolPresident';

/** 교과 평가 과목 */
export type SubjectKey = 'korean' | 'math' | 'english' | 'vietnamese';

export type BehaviorGrade = '상' | '중' | '하';

/** 감점 사유 반영 기간 — 이 학년 때 받은 것만 감점한다 (기본: 6학년만) */
export type DeductionScope = 'grade6' | 'grade56' | 'all';

/** 동점자 우선 평가 항목 (규정 7항 순서) */
export type CategoryKey = 'officer' | 'volunteer' | 'award' | 'enrollment' | 'evaluation' | 'behavior';

export interface SubjectRule {
  key: SubjectKey;
  label: string;
  /** 이 과목 수행평가 반영 점수 (베트남어는 '레벨 내 평가' 부분만) */
  weight: number;
  /** 학기별 수행평가 항목 수 [1학기, 2학기] */
  itemCounts: [number, number];
}

export interface VietLevelRule {
  label: string; // 'A' 등 (학교에서 반 이름으로 바꿔 써도 된다)
  points: number;
}

export interface DeductionRule {
  key: string;
  label: string;
  points: number;
  /** 여러 번 받을 수 있는 감점 (통학버스 서면경고 등) */
  repeatable: boolean;
}

export interface AssessmentRules {
  officer: {
    points: Record<OfficerRoleKey, number>;
    max: number;
  };
  volunteer: {
    /** 'N시간 초과' 경계 (오름차순) — 경계 수 + 1 = 점수 단계 수 */
    overHours: number[];
    points: number[];
    max: number;
    /** 자동 합산 시작 학년 (1 = 재학기간 전체) */
    minGrade?: number;
  };
  /** fromGrade: 상장을 세는 시작 학년 (나이스 기록을 보고 직접 입력하는 기준) */
  award: { perAward: number; max: number; fromGrade: number };
  evaluation: {
    subjects: SubjectRule[];
    /** 수행평가 점수 만점 (3단계 성취도면 3, 백분율이면 100) */
    scaleMax: number;
    /** perSemester: 학기별 평균의 평균(규정 '학기별 각각 반영') / allItems: 전체 항목 평균(기존 엑셀) */
    averaging: 'perSemester' | 'allItems';
    vietLevels: VietLevelRule[];
    /** 수준별 수업 그룹 id → 베트남어 레벨 이름 (자동 연동) */
    vietGroupLevels?: Record<string, string>;
    paps: {
      /** 판정 종목 (체육 기록 종목 이름) */
      events?: string[];
      /** 2등급 이상 종목이 이 수 이상이면 높은 점수 */
      minHighEvents: number;
      high: number;
      low: number;
    };
  };
  enrollment: {
    /** 재학 1년 → index 0 ... 6년 → index 5 */
    pointsByYears: number[];
  };
  behavior: {
    points: Record<BehaviorGrade, number>;
    /** 학급 내 상·중·하 비율 (%) */
    ratio: Record<BehaviorGrade, number>;
    deductions: DeductionRule[];
    deductionScope: DeductionScope;
    min: number;
  };
}

export type RulesStatus = 'draft' | 'confirmed';

export interface SubjectScoresInput {
  s1?: (number | null)[];
  s2?: (number | null)[];
}

/** 학생 1명의 입력값 (계산 결과는 저장하지 않고 화면에서 매번 계산) */
export interface StudentAssessmentInput {
  officerCounts?: Partial<Record<OfficerRoleKey, number | null>>;
  /** 교내 봉사 시간 (봉사활동 대장에서 자동으로 채우거나 직접 입력) */
  volunteerHours?: number | null;
  /** 전입 전 학교 등 시스템 밖 봉사 시간 (NEIS 기준, 직접 입력) */
  volunteerExtraHours?: number | null;
  awardCount?: number | null;
  subjects?: Partial<Record<SubjectKey, SubjectScoresInput>>;
  vietLevel?: string | null;
  /** 팝스 4종목 중 2등급 이상 종목 수 (0~4) */
  papsHighCount?: number | null;
  enrollmentYears?: number | null;
  behaviorGrade?: BehaviorGrade | null;
  /** 감점 항목별 횟수 (6학년 때 받은 것) */
  deductions?: Record<string, number | null>;
  /** 1~5학년 때 받은 감점: 학년 → 항목별 횟수. 배점표의 반영 기간에 든 학년만 계산한다 */
  earlierDeductions?: Record<string, Record<string, number | null>>;
  memo?: string;
  updatedAt?: string;
  updatedBy?: string;
}

/** KIS대상·대외상 (규정 제5조 1항) — 목록 순서 = 시상 순서 */
export interface AwardDef {
  id: string;
  name: string;
  kind: 'kis' | 'external';
  count: number;
  /**
   * 위원회가 수상자를 정한 상 (외부기관 지정·한베가족협회장상 등 특정 학생 대상, 제5조 1항 나목 6·9호)
   * 지정된 학생은 순위 배정에서 빠지고 차순위 학생이 다음 상을 받는다.
   */
  designatedIds?: string[];
  note?: string;
}

/** 학교장상(특기상) — 졸업생 1인 1수상 (제5조 2항) */
export interface SpecialtyAward {
  category: string;
  /** 상장에 쓸 구체적 특기 사항 (선택) */
  note?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type AwardsStatus = 'draft' | 'confirmed';

export interface AssessmentYearDoc {
  rules?: AssessmentRules;
  rulesStatus?: RulesStatus;
  confirmedAt?: string;
  confirmedBy?: string;
  /** 졸업사정위원회 회의 기록 (3월) */
  meetingDate?: string;
  meetingNote?: string;
  /** 산정 마감일 (기본 11월 30일) — 이후에는 행동발달 감점만 고칠 수 있다 */
  deadline?: string;
  scores?: Record<string, StudentAssessmentInput>;
  /** 3단계 — 시상 */
  awards?: AwardDef[];
  specialties?: Record<string, SpecialtyAward>;
  /** 6년 개근상 (NEIS 확인 후 담임 체크) */
  perfectAttendance?: Record<string, boolean>;
  awardsStatus?: AwardsStatus;
  awardsConfirmedAt?: string;
  awardsConfirmedBy?: string;
  /** 결과 보고 기안으로 넘긴 시각 */
  reportDraftedAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SubjectResult {
  key: SubjectKey;
  label: string;
  average: number | null;
  score: number;
}

export interface StudentAssessmentResult {
  categories: Record<CategoryKey, number>;
  subjects: SubjectResult[];
  vietLevelPoints: number;
  papsPoints: number;
  behaviorBase: number;
  deductionTotal: number;
  /** 평가 영역 합계 (35) */
  evaluationTotal: number;
  /** 평가 외 합계 (65) */
  nonEvaluationTotal: number;
  total: number;
  /** 아직 입력되지 않은 항목 이름 */
  missing: string[];
}
