import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { MasterStudent } from '@/lib/types/masterStudent';
import type { MeasurementItem, MeasurementRecord, Student } from '@/lib/pe/types';
import { buildStudentRecordSummary } from '@/components/pe/student-record-lookup/studentRecordSummary';
import { papsSuggestionFromGrades, type PapsSuggestion, type VolunteerEntry } from '@/lib/graduation/assessment/autofill';

/**
 * 졸업사정 2단계 — 시스템 자료 읽기 (쓰기 없음)
 * - 체육 기록 `pe_schools/KISH/records` (학생 ID in 쿼리 30개씩)
 * - 봉사활동 결재 문서 `approvals` (docType == 'volunteer' 단일 조건 → 메모리 필터)
 */
const PE_SCHOOL = 'KISH';
const sid = (s: MasterStudent) => s.studentId || s.id || '';

/** 같은 이름 종목이 여러 개면 활성 > 보관 > 비활성 순으로 하나만 (체육 화면과 같은 기준) */
function dedupeItems(items: MeasurementItem[]) {
  const rank = (i: MeasurementItem) => (!i.isDeactivated && !i.isArchived ? 0 : !i.isDeactivated ? 1 : 2);
  const byName = new Map<string, MeasurementItem>();
  items.forEach((i) => {
    const key = (i.name || '').trim();
    if (!key) return;
    const prev = byName.get(key);
    if (!prev || rank(i) < rank(prev)) byName.set(key, i);
  });
  return Array.from(byName.values());
}

/** 통합 학생 계정 → 체육 학생 (등급 판정용 성별·학년) */
function toPeStudent(s: MasterStudent): Student {
  const g = String(s.gender || '').trim().toLowerCase();
  const isFemale = ['female', '여', '여자', 'f', 'w'].includes(g);
  return {
    id: sid(s),
    school: '호치민시한국국제학교',
    grade: String(s.grade || ''),
    classNum: String(s.classNum || ''),
    studentNum: String(s.studentNum || ''),
    name: s.nameKo || s.name,
    gender: isFemale ? '여' : '남',
    accessCode: '',
    personalCode: '',
    photoUrl: s.photoUrl || '',
    peStudentId: (s as { peStudentId?: string }).peStudentId || '',
  } as Student;
}

/**
 * 6학년 팝스 4종목 등급 → 학생별 '2등급 이상 종목 수' 제안
 * 성별이 미등록인 학생은 등급을 정할 수 없어 제외한다(남학생 기준으로 추측하지 않음).
 */
export async function loadPapsSuggestions(
  students: MasterStudent[],
  academicYear: number,
  events: string[]
): Promise<{ map: Record<string, PapsSuggestion>; noGender: string[] }> {
  const idOwner = new Map<string, string>(); // 기록 studentId → 통합 학생 ID
  students.forEach((s) => {
    const id = sid(s);
    if (!id) return;
    idOwner.set(id, id);
    const pe = (s as { peStudentId?: string }).peStudentId;
    if (pe) idOwner.set(pe, id);
  });
  const allIds = [...idOwner.keys()];
  const chunks: string[][] = [];
  for (let i = 0; i < allIds.length; i += 30) chunks.push(allIds.slice(i, i + 30));

  const [itemSnap, ...recordSnaps] = await Promise.all([
    getDocs(collection(db, 'pe_schools', PE_SCHOOL, 'items')),
    ...chunks.map((c) => getDocs(query(collection(db, 'pe_schools', PE_SCHOOL, 'records'), where('studentId', 'in', c)))),
  ]);
  const items = dedupeItems(itemSnap.docs.map((d) => ({ ...d.data(), id: d.id }) as MeasurementItem));
  const byStudent = new Map<string, MeasurementRecord[]>();
  recordSnaps.forEach((snap) =>
    snap.docs.forEach((d) => {
      const data = d.data() as MeasurementRecord;
      const owner = idOwner.get(String(data.studentId || ''));
      if (!owner) return;
      const list = byStudent.get(owner) || [];
      list.push({ ...data, id: d.id, studentId: owner });
      byStudent.set(owner, list);
    })
  );

  const map: Record<string, PapsSuggestion> = {};
  const noGender: string[] = [];
  students.forEach((s) => {
    const id = sid(s);
    if (!id) return;
    if (!s.gender) {
      noGender.push(id);
      return;
    }
    const summary = buildStudentRecordSummary(toPeStudent(s), byStudent.get(id) || [], items, academicYear);
    map[id] = papsSuggestionFromGrades(
      events.map((event) => ({ event, grade: summary.papsRows.find((r) => r.itemName === event)?.grade ?? null }))
    );
  });
  return { map, noGender };
}

const gradeClassFrom = (v: { grade?: string; classNum?: string; gradeClassNumber?: string }) => {
  if (v.grade && v.classNum) return { grade: String(v.grade), classNum: String(v.classNum) };
  const parts = String(v.gradeClassNumber || '').match(/\d+/g) || [];
  return { grade: String(v.grade || parts[0] || ''), classNum: String(v.classNum || parts[1] || '') };
};

/**
 * 결재 완료된 봉사활동 문서 → 학생 1명 = 1건으로 펼친 목록
 * 결재 완료 = 계획서 승인(approved) + 확인서 제출(reportSubmitted) (규정 제6조: 봉사 보고서 결재 완료)
 * 담당자 일괄 수합 기안 문서(isVolunteerBatch)는 개별 문서와 시간이 겹치므로 뺀다.
 */
export async function loadVolunteerEntries(): Promise<VolunteerEntry[]> {
  const snap = await getDocs(query(collection(db, 'approvals'), where('docType', '==', 'volunteer')));
  const entries: VolunteerEntry[] = [];
  snap.docs.forEach((d) => {
    const doc = d.data() as Record<string, any>;
    if (doc.status !== 'approved' || doc.isVolunteerBatch === true) return;
    const v = (doc.volunteerFormData || doc.parentFormData || {}) as Record<string, any>;
    if (!(doc.reportSubmitted || v.reportSubmitted)) return;
    if (Array.isArray(v.aggregatedDocIds) && v.aggregatedDocIds.length) return;
    const endDate = String(v.period?.endDate || v.period?.startDate || '');
    const hours = Number(v.period?.totalHours) || 0;
    const title = String(doc.title || v.content || '봉사활동');
    const isGroup = v.category === 'group' || String(v.type || '').startsWith('volunteer-group');
    if (isGroup) {
      (v.groupStudents || []).forEach((g: Record<string, any>) => {
        if (!g?.name) return;
        entries.push({ docId: d.id, name: String(g.name), grade: String(g.grade || ''), classNum: String(g.classNum || ''), studentId: g.id ? String(g.id) : undefined, endDate, hours, title });
      });
    } else if (v.studentName) {
      const gc = gradeClassFrom(v);
      entries.push({ docId: d.id, name: String(v.studentName), ...gc, endDate, hours, title });
    }
  });
  return entries;
}
