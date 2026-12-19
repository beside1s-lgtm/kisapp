import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { MasterStudent } from '@/lib/types/masterStudent';
import type { MeasurementItem, MeasurementRecord, Student } from '@/lib/pe/types';
import { buildStudentRecordSummary, type StudentRecordSummary } from '@/components/pe/student-record-lookup/studentRecordSummary';
import { PAPS_REQUIRED_FACTORS } from '@/lib/services/transferPapsService';
import { exportStudentRecordXlsx } from '@/components/pe/student-record-lookup/exportStudentRecordXlsx';

/** 체육 페이지와 같은 학교 키 */
const PE_SCHOOL = 'KISH';

/** 같은 이름 종목이 여러 개면 활성 > 보관 > 비활성 순으로 하나만 (peService 와 같은 기준) */
const dedupeItems = (items: MeasurementItem[]) => {
  const rank = (i: MeasurementItem) => (!i.isDeactivated && !i.isArchived ? 0 : !i.isDeactivated ? 1 : 2);
  const byName = new Map<string, MeasurementItem>();
  items.forEach((i) => {
    const key = (i.name || '').trim();
    if (!key) return;
    const prev = byName.get(key);
    if (!prev || rank(i) < rank(prev)) byName.set(key, i);
  });
  return Array.from(byName.values());
};

/** 통합 학생 계정 → 체육 학생 (teacher/pe 페이지의 매핑과 같음) */
const toPeStudent = (s: MasterStudent, masterId: string): Student => {
  const g = String(s.gender || '').trim().toLowerCase();
  const isFemale = ['female', '여', '여자', 'f', 'w'].includes(g);
  return {
    id: masterId,
    school: '호치민시한국국제학교',
    grade: String(s.grade || ''),
    classNum: String(s.classNum || ''),
    studentNum: String(s.studentNum || ''),
    name: s.nameKo || s.name,
    gender: isFemale ? '여' : '남',
    accessCode: '',
    personalCode: '',
    photoUrl: s.photoUrl || '',
    peStudentId: (s as any).peStudentId || '',
  } as Student;
};

export type TransferPapsCheck = {
  peStudent: Student;
  summary: StudentRecordSummary;
  /** 기록이 하나도 없는 체력요인 (PAPS_REQUIRED_FACTORS 기준) */
  missingFactors: string[];
};

/**
 * 전출 학생 PAPS 기록을 읽어 5대 체력요인별로 기록이 있는지 판정한다.
 * 요인마다 해당 종목 기록이 하나라도 있으면 된다 (예: 순발력 = 50m 달리기 또는 제자리 멀리뛰기).
 * 전교 기록을 다 읽지 않고 이 학생의 기록만 읽는다 (studentId 단일 필드 in 쿼리).
 */
export async function checkTransferPaps(student: MasterStudent): Promise<TransferPapsCheck> {
  const masterId = student.studentId || student.id || '';
  if (!masterId) throw new Error('학생 계정을 찾지 못했습니다.');
  const peStudentId = String((student as any).peStudentId || '');
  const ids = Array.from(new Set([masterId, peStudentId].filter(Boolean)));

  const [itemSnap, recordSnap] = await Promise.all([
    getDocs(collection(db, 'pe_schools', PE_SCHOOL, 'items')),
    getDocs(query(collection(db, 'pe_schools', PE_SCHOOL, 'records'), where('studentId', 'in', ids))),
  ]);
  const items = dedupeItems(itemSnap.docs.map((d) => ({ ...d.data(), id: d.id }) as MeasurementItem));
  // 예전 체육 학생 ID로 저장된 기록도 통합 학생 ID로 맞춘다
  const records = recordSnap.docs.map((d) => ({ ...d.data(), id: d.id, studentId: masterId }) as MeasurementRecord);

  const peStudent = toPeStudent(student, masterId);
  const summary = buildStudentRecordSummary(peStudent, records, items, 'all');
  const have = new Set(summary.papsRows.map((r) => r.factor));
  const missingFactors = PAPS_REQUIRED_FACTORS.filter((f) => !have.has(f));
  return { peStudent, summary, missingFactors };
}

/**
 * 전출 학생 PAPS 기록을 체육 [학생 기록 조회]의 [PAPS 기록 추출]과 같은 엑셀 파일로 내려받는다.
 * @returns false = PAPS 기록이 없어 파일을 만들지 않음
 */
export async function downloadTransferPapsXlsx(student: MasterStudent, checked?: TransferPapsCheck): Promise<boolean> {
  const { peStudent, summary } = checked || (await checkTransferPaps(student));
  if (summary.papsRows.length === 0) return false;

  await exportStudentRecordXlsx({
    student: peStudent,
    summary,
    mode: 'paps',
    schoolName: PE_SCHOOL,
    periodLabel: '전체 기간',
    academicYear: null,
  });
  return true;
}
