import type { MasterStudent } from '@/lib/types/masterStudent';
import type { AssessmentRules, StudentAssessmentInput, StudentAssessmentResult } from '@/lib/graduation/assessment/types';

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
}
