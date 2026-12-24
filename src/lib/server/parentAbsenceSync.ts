import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { SchoolApiError, type SchoolCaller } from '@/lib/server/schoolAccountCaller';
import { getServerMasterStudentIndex } from '@/lib/server/masterStudentAccess';
import { normalizeEmail, normalizeStudentName, resolveMasterStudentId } from '@/lib/students/masterStudentKey';
import { buildAbsenceDiseaseRecord, buildCertificateFields, planApplicationAttendance } from '@/lib/absence/attendanceSyncPlan';

/**
 * 학부모가 낸 신청서를 담임 출석부(homeroom_daily_attendance)와 질병대장(health_disease_surveillance)에 반영한다 (서버 전용).
 * 학부모는 두 자료를 읽거나 쓸 수 없으므로 서버가 저장된 신청서를 다시 읽어 그 내용으로만 기록한다.
 */

/** 신청서 하나로 고칠 수 있는 최대 평일 수 (한 학년도) */
const MAX_DATES = 262;

export type AbsenceSyncPart = 'attendance' | 'disease' | 'certificate';

export async function syncParentAbsence(caller: SchoolCaller, input: { docId?: unknown; parts?: unknown }) {
  const docId = String(input.docId || '').trim();
  const parts: unknown[] = Array.isArray(input.parts) ? input.parts : [];
  if (!docId || docId.includes('/')) throw new SchoolApiError(400, '신청서를 확인해 주세요.');

  const db = getAdminDb();
  const snap = await db.collection('approvals').doc(docId).get();
  const saved = snap.data();
  const isMine = saved && (saved.requesterId === caller.uid || normalizeEmail(saved.requesterEmail) === caller.email);
  const form = saved?.parentFormData;
  if (!saved || !isMine || !form) throw new SchoolApiError(404, '본인이 낸 신청서를 찾을 수 없습니다.');

  const attachments: any[] = Array.isArray(form.attachments) ? form.attachments : Array.isArray(saved.attachments) ? saved.attachments : [];
  const batch = db.batch();
  const diseaseRef = db.collection('health_disease_surveillance').doc(`doc_${docId}`);
  if (parts.includes('disease') && form.type === 'absence' && form.absencePeriod) {
    const record = buildAbsenceDiseaseRecord(docId, saved.title || '', form, attachments, caller.email);
    if (record) batch.set(diseaseRef, { ...stripUndefined(record), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  } else if (parts.includes('certificate') && form.type === 'absence') {
    batch.set(diseaseRef, { ...buildCertificateFields(attachments), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }

  const records: Record<string, any>[] = [];
  let masterEmail = '';
  const plan = parts.includes('attendance') ? planApplicationAttendance(form) : null;
  if (plan) {
    if (plan.error) throw new SchoolApiError(400, plan.error);
    if (!plan.studentName) throw new SchoolApiError(400, '학생 이름이 없는 신청서입니다.');
    if (plan.dates.length > MAX_DATES) throw new SchoolApiError(400, '신청 기간이 너무 깁니다.');
    const index = await getServerMasterStudentIndex();
    // 신청서에 적힌 학생 키는 이름이 같은 학생일 때만 쓴다 (남의 자녀 출석부에 기록되지 않도록)
    const keyed = index.byId.get(String(form.masterStudentId || ''));
    const masterStudentId = keyed && normalizeStudentName(keyed.name) === normalizeStudentName(plan.studentName)
      ? keyed.id
      : resolveMasterStudentId({ name: plan.studentName, ...plan.hint }, index).id || '';
    masterEmail = normalizeEmail(masterStudentId ? index.byId.get(masterStudentId)?.studentEmail : '');
    const studentId = masterStudentId || plan.studentName.replace(/\//g, '_');
    const updatedAt = new Date().toISOString();
    for (const date of plan.dates) {
      const id = `${date}_${studentId}`;
      const record = {
        id, date, studentId, ...(masterStudentId ? { masterStudentId } : {}),
        studentName: plan.studentName, gradeClass: plan.gradeClass,
        status: 'ABSENT', source: plan.source, reason: plan.reason,
        updatedAt, updatedBy: caller.email,
      };
      records.push(record);
      batch.set(db.collection('homeroom_daily_attendance').doc(id), record, { merge: true });
    }
  }
  await batch.commit();
  return { records, masterEmail };
}

const stripUndefined = (o: Record<string, any>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
