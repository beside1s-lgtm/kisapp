import { collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { KS_TERMS_COLLECTION } from '@/lib/korean-school/constants';
import type { KsInstructorImportItem, KsStudentImportItem } from '@/lib/korean-school/bulkImport';
import { cleanForFirestore, normalizePhone } from '@/lib/korean-school/rules';
import type { KsInstructorStatus, KsStudentStatus } from '@/lib/types/koreanSchool';

/** 한글학교 명단 엑셀 일괄 등록 (담당자 전용) */

const subCol = (termId: string, name: string) => collection(getDb(), KS_TERMS_COLLECTION, termId, name);

/** 학생 일괄 등록 (직접 등록과 같은 형식, 400건씩 나눠 저장) */
export async function bulkAddKoreanSchoolStudents(termId: string, items: KsStudentImportItem[], status: KsStudentStatus): Promise<number> {
  const now = new Date().toISOString();
  for (let i = 0; i < items.length; i += 400) {
    const batch = writeBatch(getDb());
    items.slice(i, i + 400).forEach((it) => {
      const { row: _row, ...data } = it as KsStudentImportItem & { row?: number };
      batch.set(doc(subCol(termId, 'students')), cleanForFirestore({
        ...data,
        phoneKey: normalizePhone(data.phone),
        status,
        source: 'manual',
        classId: null,
        number: null,
        kisbusStudentId: null,
        submittedAt: now,
        updatedAt: now,
      }));
    });
    await batch.commit();
  }
  return items.length;
}

/** 강사 일괄 등록: 문서 ID = 이메일. 이미 있는 강사는 내용만 고치고 선발 상태·권한 기록은 그대로 둔다 */
export async function bulkUpsertKoreanSchoolInstructors(termId: string, items: KsInstructorImportItem[], status: KsInstructorStatus): Promise<{ created: number; updated: number }> {
  const now = new Date().toISOString();
  const existing = new Set((await getDocs(subCol(termId, 'instructors'))).docs.map((d) => d.id));
  let created = 0;
  let updated = 0;
  for (let i = 0; i < items.length; i += 400) {
    const batch = writeBatch(getDb());
    items.slice(i, i + 400).forEach((it) => {
      const { row: _row, ...data } = it as KsInstructorImportItem & { row?: number };
      const isNew = !existing.has(data.email);
      batch.set(doc(subCol(termId, 'instructors'), data.email), cleanForFirestore({
        ...data,
        ...(isNew ? { status, submittedAt: now } : {}),
        updatedAt: now,
      }), { merge: true });
      if (isNew) created += 1;
      else updated += 1;
    });
    await batch.commit();
  }
  return { created, updated };
}
