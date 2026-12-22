import type { ApprovalDoc, VolunteerFormData } from '@/lib/types';

/**
 * 학생 봉사활동 누적 기록 (순수 로직)
 * 승인된 봉사 문서는 학년도가 바뀌어도 지우지 않고, 통합 학생 ID(volunteerStudentIds)로 재학기간 내내 이어서 센다.
 */
export const volunteerDataOf = (d: Partial<ApprovalDoc>) => (d.volunteerFormData || d.parentFormData || {}) as Partial<VolunteerFormData>;

export const isGroupVolunteer = (v: Partial<VolunteerFormData>) => v.category === 'group' || !!v.type?.startsWith('volunteer-group');

/** 인정 시간에 넣는 문서: 계획서 승인 + 확인서 제출 (담당자 일괄 수합 기안문은 개별 문서와 겹쳐 제외) */
export function isCompletedVolunteer(d: Partial<ApprovalDoc>): boolean {
  const v = volunteerDataOf(d);
  if (d.status !== 'approved' || d.isVolunteerBatch || v.aggregatedDocIds?.length) return false;
  return !!(d.reportSubmitted || v.reportSubmitted);
}

/** 문서 1건을 학생별로 펼친 한 줄 */
export interface VolunteerPart {
  docId: string;
  /** 교내 고정 봉사 / 개인 신청 / 단체 신청 */
  kind: 'school' | 'personal' | 'group';
  /** 통합 학생 ID — 학생 계정과 연결하지 못했으면 '' */
  studentId: string;
  name: string;
  /** 활동 당시 학년·반 */
  grade: string;
  classNum: string;
  startDate: string;
  endDate: string;
  hours: number;
  title: string;
}

export function volunteerParts(d: ApprovalDoc): VolunteerPart[] {
  const v = volunteerDataOf(d);
  const common = {
    docId: d.id,
    startDate: String(v.period?.startDate || ''),
    endDate: String(v.period?.endDate || v.period?.startDate || ''),
    hours: Number(v.period?.totalHours) || 0,
    title: String(v.institution || d.title || '봉사활동'),
  };
  if (!isGroupVolunteer(v)) {
    const parts = String(v.gradeClassNumber || '').split('-');
    return [{ ...common, kind: 'personal', studentId: d.volunteerStudentIds?.[0] || '', name: v.studentName || '', grade: v.grade || parts[0] || '', classNum: v.classNum || parts[1] || '' }];
  }
  const linked = new Set(d.volunteerStudentIds || []);
  const seen = new Set<string>();
  return (v.groupStudents || [])
    .filter((s) => s.name?.trim())
    .map((s) => ({ ...common, kind: 'group' as const, studentId: s.id && linked.has(s.id) ? s.id : '', name: s.name, grade: s.grade || '', classNum: s.classNum || '' }))
    .filter((p) => {
      // 같은 학생을 명단에 두 번 적어도 한 번만 센다
      if (!p.studentId) return true;
      if (seen.has(p.studentId)) return false;
      seen.add(p.studentId);
      return true;
    });
}

export interface VolunteerTotal {
  studentId: string;
  name: string;
  hours: number;
  count: number;
  /** 활동 당시 학년 → 시간 */
  byGrade: Record<string, number>;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** 학생 계정과 연결하지 못해 누적에서 빠진 기록 */
export const unlinkedParts = (docs: ApprovalDoc[]) => docs.filter(isCompletedVolunteer).flatMap(volunteerParts).filter((p) => !p.studentId);

/** 학생별 재학기간 누적 시간 */
export function volunteerTotals(parts: VolunteerPart[]): Map<string, VolunteerTotal> {
  const map = new Map<string, VolunteerTotal>();
  parts.filter((p) => p.studentId).forEach((p) => {
    const t = map.get(p.studentId) || { studentId: p.studentId, name: p.name, hours: 0, count: 0, byGrade: {} };
    t.hours = r2(t.hours + p.hours);
    t.count += 1;
    t.byGrade[p.grade || '?'] = r2((t.byGrade[p.grade || '?'] || 0) + p.hours);
    map.set(p.studentId, t);
  });
  return map;
}
