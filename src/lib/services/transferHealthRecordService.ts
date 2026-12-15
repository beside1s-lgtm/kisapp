import { collection, doc, getDoc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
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

export type TransferHealthRecordInfo = NonNullable<DepartmentTask['transferHealthRecord']>;

const TYPE_LABEL: Record<string, string> = { transfer: '전출(전학)', exemption: '면제(정원외 관리)', other: '기타' };
export const transferHealthTypeLabel = (t?: string | null) => (t && TYPE_LABEL[t]) || '전출';

/** "5학년 2반 3번 임단아" */
export function transferStudentLabel(info: Partial<TransferHealthRecordInfo> | null | undefined): string {
  if (!info) return '';
  const [g, c] = String(info.gradeClass || '').split('-');
  const parts = [g ? `${g}학년` : '', c ? `${c}반` : '', info.studentNum ? `${info.studentNum}번` : '', info.studentName || ''];
  return parts.filter(Boolean).join(' ');
}

const INFO_VERSION = 2;

/** 교직원 이름: users/{email}.name (계정 표시 이름의 '초등교사' 같은 앞말 없이) */
async function resolveUserName(email: string, fallback?: string | null): Promise<string | null> {
  const e = lc(email);
  if (e) {
    const u = await getDoc(doc(getDb(), 'users', e)).catch(() => null);
    const name = u?.exists() ? String((u.data() as any).name || '').trim() : '';
    if (name) return name;
  }
  return fallback || null;
}

/** 통합 학생 문서 → 업무 요청에 남길 전출자 정보 (학생 계정이 전출 처리로 지워져도 남는다) */
function buildTransferInfo(masterId: string, s: Record<string, any>, homeroomName?: string): TransferHealthRecordInfo {
  const grade = s.grade ?? String(s.transferGradeClass || '').split('-')[0];
  const classNum = s.classNum ?? s.class ?? String(s.transferGradeClass || '').split('-')[1];
  const gradeClass = s.transferGradeClass || (grade && classNum ? `${grade}-${classNum}` : null);
  return {
    masterId,
    studentName: String(s.nameKo || s.name || ''),
    gradeClass: gradeClass || null,
    studentNum: String(s.studentNum ?? s.number ?? '').trim() || null,
    transferType: s.transferType || 'transfer',
    transferDate: s.transferConfirmedDate || s.transferPlannedDate || null,
    destination: String(s.transferDestination || '').trim() || null,
    homeroomName: homeroomName || s.transferRequestedByName || null,
    infoVersion: INFO_VERSION,
  };
}

/** 메신저 팝업·웹앱에 그대로 보이는 안내문 */
function buildTransferDescription(info: TransferHealthRecordInfo): string {
  return [
    '[전출 학생]',
    `· 학생: ${transferStudentLabel(info)}`,
    `· 구분: ${transferHealthTypeLabel(info.transferType)}`,
    `· 전출 예정일: ${info.transferDate || '미정'}`,
    `· 가는 곳: ${info.destination || '미기재'}`,
    `· 담임: ${info.homeroomName || '-'}`,
    '',
    '이 학생의 건강기록부를 엑셀 파일로 올려 주세요.',
    '메신저 이 팝업에서 바로 올리거나, 웹앱 [보건 관리 > 전출생 건강기록부]에서 올릴 수 있습니다.',
    '올리면 담임이 전출 체크리스트에서 내려받아 출력합니다.',
  ].join('\n');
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
    const info = buildTransferInfo(masterId, s, (await resolveUserName(s.transferRequestedBy || byEmail, byName)) || byName);
    const [g, c] = String(info.gradeClass || '').split('-');
    const classLabel = g && c ? `${g}-${c} ` : '';

    const res = await createDepartmentTask({
      title: `전출자 건강기록부를 업로드하세요: ${classLabel}${info.studentName}`,
      description: buildTransferDescription(info),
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
      transferHealthRecord: info,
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

/** 보건 관리 [전출생 건강기록부]: 전출생 건강기록부 업로드 요청 전체 (최근 순) */
export function onTransferHealthRecordTasks(callback: (tasks: DepartmentTask[]) => void): () => void {
  const q = query(collection(getDb(), 'department_tasks'), where('taskType', '==', 'file_submission'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, submissions: {}, ...(d.data() as any) }) as DepartmentTask)
        .filter((t) => !!t.transferHealthRecord)
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      callback(list);
    },
    () => callback([])
  );
}

/**
 * 예전에 만든 요청(학생 정보가 이름·학년반뿐)을 지금 학생 정보로 채운다.
 * 진행 중이고 학생 계정이 남아 있을 때만. 메신저 팝업도 이 안내문을 그대로 보여 준다.
 */
export async function refreshTransferHealthRecordInfo(task: DepartmentTask): Promise<void> {
  const cur = task.transferHealthRecord;
  if (!cur?.masterId || task.status !== 'active' || (cur.infoVersion || 0) >= INFO_VERSION) return;
  try {
    const snap = await getDoc(doc(getDb(), 'master_students', cur.masterId));
    if (!snap.exists() || snap.data().transferPending !== true) return;
    const s = snap.data();
    const homeroom = await resolveUserName(s.transferRequestedBy || task.creatorEmail, cur.homeroomName || task.creatorName);
    const info = buildTransferInfo(cur.masterId, s, homeroom || undefined);
    await updateDoc(doc(getDb(), 'department_tasks', task.id), {
      transferHealthRecord: info,
      description: buildTransferDescription(info),
      updatedAt: new Date().toISOString(),
    });
  } catch (e) {
    console.warn('[transferHealthRecordService] 전출자 정보 보강 실패:', e);
  }
}
