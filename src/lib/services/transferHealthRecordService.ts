import { doc, getDoc, onSnapshot, updateDoc } from 'firebase/firestore';
import { format, subDays } from 'date-fns';
import { getDb, auth } from '@/lib/firebase';
import type { DepartmentTask, OrgStructure } from '@/lib/types';
import {
  createDepartmentTask,
  uploadTaskSubmissionFile,
  submitDepartmentTaskResponse,
} from '@/lib/services/departmentTaskService';

/**
 * 전출 학생 건강기록부: 보건교사가 올리고 담임이 받는다.
 *
 * - 전출 신청이 들어오면 보건교사(조직도 healthTeachers)에게 '파일 제출형' 업무 요청(department_tasks)을 만든다.
 *   createDepartmentTask 가 메신저 팝업을 보내고, 메신저는 팝업 안에서 바로 파일을 올릴 수 있다.
 *   올리지 않으면 메신저가 켜질 때마다 '미처리 업무'로 다시 띄운다.
 * - 웹앱에서는 TransferHealthRecordUploadWatcher 카드에서 바로 올린다. 어느 쪽에서 올려도 같은 업무 문서에 저장된다.
 * - 보건교사가 여러 명이어도 한 사람이 올리면 끝난 업무로 본다 (status 'completed').
 * - 담임은 체크리스트 '건강기록부' 단계에서 올라온 파일을 받는다 (TransferHealthRecordDownload).
 * - 전출 신청을 취소하면 업무를 마감(closed)해 팝업이 더 뜨지 않게 한다.
 */

const lc = (v: unknown) => String(v || '').trim().toLowerCase();

export interface TransferHealthRecordFile {
  fileUrl: string;
  fileName: string;
  submittedAt: string;
  submitterName: string;
}

/** 업무 문서에서 올라온 건강기록부 파일 (없으면 null) */
export function getHealthRecordFile(task: Partial<DepartmentTask> | null | undefined): TransferHealthRecordFile | null {
  const subs = Object.values(task?.submissions || {}).filter((s) => s?.fileUrl);
  if (subs.length === 0) return null;
  const last = subs.sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')))[0];
  return {
    fileUrl: last.fileUrl!,
    fileName: last.fileName || '건강기록부',
    submittedAt: last.submittedAt || '',
    submitterName: last.submitterName || '',
  };
}

/** 아직 올리지 않은 건강기록부 요청인가 (웹 팝업 표시 조건) */
export function isHealthRecordUploadPending(task: DepartmentTask): boolean {
  return !!task.transferHealthRecord && task.status === 'active' && !getHealthRecordFile(task);
}

async function resolveHealthTeachers(): Promise<{ emails: string[]; names: Record<string, string> }> {
  const snap = await getDoc(doc(getDb(), 'settings', 'orgStructure'));
  const org = (snap.exists() ? snap.data() : {}) as Partial<OrgStructure>;
  const emails = Array.from(new Set((org.healthTeachers || []).map(lc).filter(Boolean)));
  const names: Record<string, string> = {};
  await Promise.all(
    emails.map(async (e) => {
      const u = await getDoc(doc(getDb(), 'users', e)).catch(() => null);
      const d: any = u?.exists() ? u.data() : {};
      names[e] = String(d.name || d.displayName || e.split('@')[0]);
    })
  );
  return { emails, names };
}

/** 마감: 인계 기한(확정일 또는 예정일 3일 전). 이미 지났으면 오늘 */
function healthRecordDeadline(student: Record<string, any>): string {
  const today = format(new Date(), 'yyyy-MM-dd');
  const base = String(student.transferConfirmedDate || student.transferPlannedDate || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(base)) return today;
  const due = format(subDays(new Date(`${base}T00:00:00`), 3), 'yyyy-MM-dd');
  return due < today ? today : due;
}

/**
 * 보건교사에게 건강기록부 업로드를 요청한다. 이미 진행 중인 요청이 있으면 새로 만들지 않는다.
 * 전출 신청 직후 자동으로 부르며, 체크리스트에서 직접 다시 부를 수도 있다.
 */
export async function requestTransferHealthRecord(
  masterId: string,
  byEmailInput?: string
): Promise<{ success: boolean; taskId?: string; error?: string; created?: boolean }> {
  if (!masterId) return { success: false, error: '통합 학생 계정을 찾지 못했습니다.' };
  const db = getDb();
  try {
    const ref = doc(db, 'master_students', masterId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { success: false, error: '학생 계정이 없습니다.' };
    const s = snap.data();
    if (s.transferPending !== true) return { success: false, error: '전출 신청된 학생이 아닙니다.' };

    if (s.transferHealthRecordTaskId) {
      const t = await getDoc(doc(db, 'department_tasks', s.transferHealthRecordTaskId));
      if (t.exists() && (t.data() as DepartmentTask).status !== 'closed') {
        return { success: true, taskId: t.id, created: false };
      }
    }

    const { emails, names } = await resolveHealthTeachers();
    if (emails.length === 0) {
      return { success: false, error: '조직도에 보건교사가 지정되어 있지 않습니다. 시스템 설정 > 조직도에서 보건교사를 지정해 주세요.' };
    }

    const byEmail = lc(byEmailInput || auth.currentUser?.email || s.transferRequestedBy);
    const byName = auth.currentUser?.displayName || s.transferRequestedByName || byEmail || '담임';
    const studentName = String(s.nameKo || s.name || '');
    const grade = s.grade ?? s.transferGradeClass?.split('-')[0];
    const classNum = s.classNum ?? s.class ?? s.transferGradeClass?.split('-')[1];
    const classLabel = grade && classNum ? `${grade}-${classNum} ` : '';
    const planned = s.transferConfirmedDate || s.transferPlannedDate || '';

    const res = await createDepartmentTask({
      title: `전출자 건강기록부를 업로드하세요: ${classLabel}${studentName}`,
      description: [
        `${studentName} 학생이 전출 예정입니다${planned ? ` (전출일 ${planned})` : ''}.`,
        '건강기록부 파일(PDF 또는 스캔 사진)을 올려 주세요. 올리면 담임이 전출 체크리스트에서 바로 받습니다.',
      ].join('\n'),
      creatorEmail: byEmail,
      creatorName: byName,
      creatorDept: classLabel ? `${classLabel.trim()} 담임` : '담임',
      targetType: 'custom',
      targetEmails: emails,
      targetNames: names,
      taskType: 'file_submission',
      deadline: healthRecordDeadline(s),
      status: 'active',
      category: 'general',
      transferHealthRecord: { masterId, studentName, gradeClass: s.transferGradeClass || null },
    } as any);
    if (!res.success || !res.id) return { success: false, error: res.error || '업로드 요청을 만들지 못했습니다.' };

    await updateDoc(ref, { transferHealthRecordTaskId: res.id });
    return { success: true, taskId: res.id, created: true };
  } catch (e: any) {
    return { success: false, error: e?.message || '건강기록부 업로드 요청 중 오류가 발생했습니다.' };
  }
}

/** 전출 신청 취소: 업로드 요청을 마감해 팝업이 더 뜨지 않게 한다 (실패해도 취소는 유지) */
export async function closeTransferHealthRecordTask(taskId?: string | null): Promise<void> {
  if (!taskId) return;
  try {
    await updateDoc(doc(getDb(), 'department_tasks', taskId), { status: 'closed', updatedAt: new Date().toISOString() });
  } catch (e) {
    console.warn('[transferHealthRecordService] 업로드 요청 마감 실패:', e);
  }
}

/** 보건교사(웹앱): 건강기록부 파일을 올린다. 한 사람이 올리면 끝난 업무로 처리한다. */
export async function uploadTransferHealthRecord(
  taskId: string,
  file: File,
  by: { email: string; name: string }
): Promise<{ success: boolean; error?: string }> {
  const email = lc(by.email);
  if (!taskId || !email) return { success: false, error: '로그인 정보가 없습니다.' };
  const up = await uploadTaskSubmissionFile(taskId, email, file);
  if (!up.success || !up.fileUrl) return { success: false, error: up.error || '파일을 올리지 못했습니다.' };
  const nowIso = new Date().toISOString();
  const sub = await submitDepartmentTaskResponse(taskId, {
    submitterEmail: email,
    submitterName: by.name || email,
    submittedAt: nowIso,
    status: 'submitted',
    fileUrl: up.fileUrl,
    fileName: up.fileName || file.name,
  });
  if (!sub.success) return sub;
  try {
    await updateDoc(doc(getDb(), 'department_tasks', taskId), { status: 'completed', completedAt: nowIso });
  } catch {}
  return { success: true };
}

/** 담임 체크리스트: 업로드 요청 업무를 실시간으로 본다 */
export function onTransferHealthRecordTask(
  taskId: string,
  callback: (task: DepartmentTask | null) => void
): () => void {
  return onSnapshot(
    doc(getDb(), 'department_tasks', taskId),
    (snap) => callback(snap.exists() ? ({ id: snap.id, ...(snap.data() as any) } as DepartmentTask) : null),
    () => callback(null)
  );
}
