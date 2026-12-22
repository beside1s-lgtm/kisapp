import type { MasterStudent } from '@/lib/types/masterStudent';
import { COUNCIL_GRADES } from '@/lib/student-council/types';

export interface CouncilCandidate {
  id: string;
  name: string;
  grade: string;
  classNum: string;
  studentNum: string;
}

const num = (v: unknown) => String(v ?? '').replace(/[^0-9]/g, '');
const isActive = (s: MasterStudent) => !['deleted', 'withdrawn', 'graduated', 'transferred'].includes(String(s.status || '').toLowerCase());

/**
 * 그 학년도의 초등 1~6학년 학생 (지난 학년도는 학적 이력의 당시 학년·반, 이력이 없으면 제외)
 */
export function councilCandidates(students: MasterStudent[], academicYear: number, currentYear: number): CouncilCandidate[] {
  const out: CouncilCandidate[] = [];
  students.forEach((s) => {
    const id = s.studentId || s.id || '';
    if (!id || !s.name) return;
    let grade = num(s.grade);
    let classNum = num(s.classNum);
    let studentNum = num(s.studentNum);
    if (academicYear !== currentYear) {
      const h = (s.academicHistory || []).find((x) => x.academicYear === academicYear);
      if (!h) return;
      grade = num(h.grade);
      classNum = num(h.classNum);
      studentNum = num(h.studentNum);
    } else if (!isActive(s)) {
      return;
    }
    if (!COUNCIL_GRADES.includes(grade) || !classNum) return;
    out.push({ id, name: s.name, grade, classNum, studentNum });
  });
  return out.sort(
    (a, b) => +a.grade - +b.grade || +a.classNum - +b.classNum || (+a.studentNum || 999) - (+b.studentNum || 999) || a.name.localeCompare(b.name, 'ko')
  );
}

export const candidateLabel = (c: Pick<CouncilCandidate, 'grade' | 'classNum' | 'studentNum' | 'name'>) =>
  `${c.grade}-${c.classNum}${c.studentNum ? ` ${c.studentNum}번` : ''} ${c.name}`;
