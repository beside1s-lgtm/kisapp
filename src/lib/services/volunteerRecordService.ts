import { collection, getDocs, query, where } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { findMasterStudentId } from '@/lib/students/masterStudentResolver';
import { isGroupVolunteer } from '@/lib/volunteer/records';
import type { ApprovalDoc, VolunteerFormData, VolunteerStudentItem } from '@/lib/types';

/**
 * 봉사 문서에 적힌 학생을 통합 학생 ID로 연결한다.
 * ID는 진급해도 그대로라서, 학년·반이 바뀌어도 재학기간 전체 시간이 한 학생에게 쌓인다.
 */
export async function linkVolunteerStudents<T extends Partial<VolunteerFormData>>(
  v: T,
  knownId?: string
): Promise<{ data: T; ids: string[]; unresolved: string[] }> {
  if (!isGroupVolunteer(v)) {
    const id = await findMasterStudentId({ masterStudentId: knownId, name: v.studentName, grade: v.grade, classNum: v.classNum, studentNum: v.studentNum });
    return { data: v, ids: id ? [id] : [], unresolved: id ? [] : [v.studentName || ''] };
  }
  const groupStudents = await Promise.all(
    (v.groupStudents || []).map(async (s): Promise<VolunteerStudentItem> => {
      if (!s.name?.trim()) return s;
      const { id: typedId, ...rest } = s;
      const id = await findMasterStudentId({ masterStudentId: typedId, name: s.name, grade: s.grade, classNum: s.classNum, studentNum: s.studentNum });
      return id ? { ...rest, id } : rest;
    })
  );
  const named = groupStudents.filter((s) => s.name?.trim());
  return {
    data: { ...v, groupStudents },
    ids: [...new Set(named.map((s) => s.id || '').filter(Boolean))],
    unresolved: named.filter((s) => !s.id).map((s) => s.name),
  };
}

/** 학생들의 봉사 문서 전체 (학년도 구분 없이, 30명씩 나눠 조회) */
export async function loadVolunteerDocsOf(studentIds: string[]): Promise<ApprovalDoc[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < studentIds.length; i += 30) chunks.push(studentIds.slice(i, i + 30));
  const snaps = await Promise.all(
    chunks.map((c) => getDocs(query(collection(getDb(), 'approvals'), where('volunteerStudentIds', 'array-contains-any', c))))
  );
  const docs = new Map<string, ApprovalDoc>();
  snaps.forEach((snap) => snap.docs.forEach((d) => docs.set(d.id, { ...(d.data() as ApprovalDoc), id: d.id })));
  return [...docs.values()];
}
