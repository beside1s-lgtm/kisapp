import { addDoc, collection, doc, getDoc, onSnapshot, query, updateDoc, where, type QueryConstraint } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { academicYearOf } from '@/lib/bus-guidance/logic';
import type { ApprovalNames } from '@/lib/bus-guidance/printHtml';
import type { BusGuidanceDraft, BusGuidanceRequest } from '@/lib/bus-guidance/types';
import type { OrgStructure } from '@/lib/types';

/**
 * 차량 안전 탑승 지도요청서 — bus_guidance_requests (firestore.rules: 강사를 뺀 교직원만)
 * 유효한(issued) 문서 수가 졸업사정 행동발달의 '통학버스 서면경고' 감점 횟수에 더해진다.
 */
const COLLECTION = 'bus_guidance_requests';

function subscribe(filter: QueryConstraint, cb: (list: BusGuidanceRequest[]) => void, onError: () => void) {
  return onSnapshot(
    query(collection(getDb(), COLLECTION), filter),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ ...(d.data() as BusGuidanceRequest), id: d.id }))
          .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn) || b.round - a.round)
      ),
    (err) => {
      console.error('[busGuidanceService] subscribe error:', err);
      onError();
    }
  );
}

export const onStudentGuidanceUpdate = (studentId: string, cb: (list: BusGuidanceRequest[]) => void, onError: () => void) =>
  subscribe(where('studentId', '==', studentId), cb, onError);

/** 그 학년도까지 발급된 문서 전체 — 반영할 학년은 졸업사정 배점표에서 정한다 */
export const onGuidanceUntilYearUpdate = (academicYear: number, cb: (list: BusGuidanceRequest[]) => void, onError: () => void) =>
  subscribe(where('academicYear', '<=', academicYear), cb, onError);

const fields = (d: BusGuidanceDraft) => ({
  studentId: d.studentId,
  busStudentId: d.busStudentId,
  studentName: d.studentName,
  grade: d.grade,
  classNum: d.classNum,
  studentNum: d.studentNum,
  academicYear: academicYearOf(d.issuedOn),
  round: d.round,
  busNo: d.busNo,
  incidentStart: d.incidentStart,
  incidentEnd: d.incidentEnd || d.incidentStart,
  place: d.place.trim(),
  details: d.details.trim(),
  message: d.message.trim(),
  issuedOn: d.issuedOn,
  homeroomTeacher: d.homeroomTeacher.trim(),
});

export async function createGuidance(d: BusGuidanceDraft, by: { email: string; name: string }): Promise<string> {
  const now = new Date().toISOString();
  const ref = await addDoc(collection(getDb(), COLLECTION), {
    ...fields(d),
    status: 'issued',
    createdBy: by.email.toLowerCase(),
    createdByName: by.name,
    createdAt: now,
    updatedAt: now,
  });
  return ref.id;
}

export const updateGuidance = (id: string, d: BusGuidanceDraft) =>
  updateDoc(doc(getDb(), COLLECTION, id), { ...fields(d), updatedAt: new Date().toISOString() });

export function cancelGuidance(id: string, email: string) {
  const now = new Date().toISOString();
  return updateDoc(doc(getDb(), COLLECTION, id), { status: 'cancelled', cancelledBy: email.toLowerCase(), cancelledAt: now, updatedAt: now });
}

/** 조직도에서 담임과 결재자 이름 (계정 이름 → 조직도에 직접 적은 이름 → 빈칸) */
export async function loadGuidanceNames(grade: string, classNum: string): Promise<Omit<ApprovalNames, 'author'> & { homeroom: string }> {
  const snap = await getDoc(doc(getDb(), 'settings', 'orgStructure'));
  const org = (snap.data() || {}) as Partial<OrgStructure>;
  const nameOf = async (email?: string, fallback = '') => {
    if (!email) return fallback;
    const u = await getDoc(doc(getDb(), 'users', email)).catch(() => null);
    return (u?.data()?.name as string) || fallback;
  };
  const dept = org.departments?.find((x) => /자치|생활/.test(x.name || ''));
  const [homeroom, deptHead, vicePrincipal, principal] = await Promise.all([
    nameOf(org.homerooms?.[`${grade}-${classNum}`]),
    nameOf(dept?.headEmail || undefined, dept?.headName || ''),
    nameOf(org.vicePrincipal, org.vicePrincipalName),
    nameOf(org.principal, org.principalName),
  ]);
  return { homeroom, deptHead, vicePrincipal, principal };
}
