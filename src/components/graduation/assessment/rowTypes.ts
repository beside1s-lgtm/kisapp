import type { MasterStudent } from '@/lib/types/masterStudent';
import type { AssessmentRules, StudentAssessmentInput, StudentAssessmentResult } from '@/lib/graduation/assessment/types';
import type { StudentSourceSuggestion } from './useAssessmentSources';

/** 졸업사정 표 한 줄 (학생 + 입력값 + 계산 결과 + 순위) */
export interface AssessmentRow {
  id: string;
  student: MasterStudent;
  classNum: string;
  studentNum: string;
  input: StudentAssessmentInput;
  result: StudentAssessmentResult;
  gradeRank: number;
  classRank: number;
  /** 전출 신청 학생 — 시상 순위에서 빠지고 차순위가 승계 (규정 제5조 1항 나목 7호) */
  transferring: boolean;
  /** 점수에 쓴 봉사 시간 합계 = 직접 입력(비어 있으면 봉사활동 대장 자동 합계) + 추가 시간 */
  volunteerTotal: number | null;
  /** 스쿨버스에서 발급한 지도요청서 수 (발급 당시 학년 → 건수) — 반영 기간에 든 학년만 서면경고 횟수에 더한다 */
  busNotices: Record<string, number>;
}

/** 입력 표 공용 props */
export interface InputTableProps {
  rows: AssessmentRow[];
  rules: AssessmentRules;
  /** 이 반을 고칠 수 있는가 */
  editable: boolean;
  /** 산정 마감 이후 — 행동발달 감점만 고칠 수 있다 */
  pastDeadline: boolean;
  onSave: (studentId: string, patch: Partial<StudentAssessmentInput>) => Promise<void>;
  /** 시스템 자료 제안값 (2단계 연동) */
  suggestions?: Record<string, StudentSourceSuggestion>;
}
