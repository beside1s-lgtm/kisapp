import { collection, doc, getDoc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { format, subDays } from 'date-fns';
import { getDb, auth } from '@/lib/firebase';
import type { DepartmentTask, OrgStructure } from '@/lib/types';
import {
  createDepartmentTask,
  uploadTaskSubmissionFile,
  submitDepartmentTaskResponse,
} from '@/lib/services/departmentTaskService';
import { sendMessengerPopup } from '@/lib/services/messengerService';

/**
 * 전출 학생 건강기록부: 보건교사가 출력하고 담임이 보건실에서 받아 간다.
 *
 * - 개인정보 보호 방침에 따라 건강기록부 파일은 시스템에 올리지 않는다.
 *   보건교사가 학부모 신청 부수 +1부를 출력한 뒤 [출력 완료]를 누르면 담임에게 메신저 팝업이 간다.
 * - 전출 신청이 들어오면 보건교사(조직도 healthTeachers)에게 '완료 체크형'(simple_check) 업무 요청을 만든다.
 *   메신저 팝업의 [출력 완료]로도 처리할 수 있다. 처리 전에는 메신저가 켜질 때마다 '미처리 업무'로 다시 띄운다.
 * - 웹앱에서는 TransferHealthRecordUploadWatcher 카드나 보건 관리 [전출생 건강기록부] 탭에서 처리한다.
 * - 보건교사가 여러 명이어도 한 사람이 처리하면 끝난 업무로 본다 (status 'completed').
 * - 담임은 체크리스트 '건강기록부' 단계에서 출력 완료 여부를 본다 (TransferHealthRecordDownload).
 * - 예전에 파일로 올린 건(file_submission)도 '준비됨'으로 보고 파일을 그대로 내려받을 수 있다.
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

export interface TransferHealthRecordPrinted {
  printedAt: string;
  printerName: string;
}

/** 보건교사가 출력 완료를 알린 기록 (파일 없이 제출된 응답). 예전 파일 업로드 건은 getHealthRecordFile 로 본다. */
export function getHealthRecordPrinted(task: Partial<DepartmentTask> | null | undefined): TransferHealthRecordPrinted | null {
  const subs = Object.values(task?.submissions || {}).filter((s) => s && !s.fileUrl && s.submittedAt);
  if (subs.length === 0) return null;
  const last = subs.sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')))[0];
  return { printedAt: last.submittedAt || '', printerName: last.submitterName || '' };
}

/** 보건교사 쪽 처리(출력 완료 또는 예전 파일 업로드)가 끝났는가 */
export function isHealthRecordReady(task: Partial<DepartmentTask> | null | undefined): boolean {
  return !!getHealthRecordPrinted(task) || !!getHealthRecordFile(task);
}

/** 아직 출력 완료하지 않은 건강기록부 요청인가 (웹 팝업 표시 조건) */
export function isHealthRecordUploadPending(task: DepartmentTask): boolean {
  return !!task.transferHealthRecord && task.status === 'active' && !isHealthRecordReady(task);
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

/** 3: 파일 업로드 → 출력 완료 방식으로 안내문·제목 변경 */
export const TRANSFER_HEALTH_INFO_VERSION = 3;
const INFO_VERSION = TRANSFER_HEALTH_INFO_VERSION;

/** 업무 제목 (메신저 팝업·업무 목록) */
function buildTransferTitle(info: TransferHealthRecordInfo): string {
  const [g, c] = String(info.gradeClass || '').split('-');
  const classLabel = g && c ? `${g}-${c} ` : '';
  return `전출자 건강기록부를 출력해 주세요: ${classLabel}${info.studentName}`;
}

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
    '이 학생의 건강기록부를 학부모 신청 부수 +1부 출력해 주세요. (개인정보 보호를 위해 파일은 올리지 않습니다)',
    '출력했으면 메신저 이 팝업이나 웹앱 [보건 관리 > 전출생 건강기록부]에서 [출력 완료]를 눌러 주세요.',
    '누르면 담임에게 알림이 가고, 담임이 보건실에 와서 출력물을 받아 갑니다.',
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
      title: buildTransferTitle(info),
      description: buildTransferDescription(info),
      creatorEmail: byEmail,
      creatorName: byName,
      creatorDept: classLabel ? `${classLabel.trim()} 담임` : '담임',
      targetType: 'custom',
      targetEmails: emails,
      targetNames: names,
      taskType: 'simple_check',
      deadline: healthRecordDeadline(s),
      status: 'active',
      category: 'general',
      transferHealthRecord: info,
    } as any);
    if (!res.success || !res.id) return { success: false, error: res.error || '출력 요청을 만들지 못했습니다.' };

    await updateDoc(ref, { transferHealthRecordTaskId: res.id });
    return { success: true, taskId: res.id, created: true };
  } catch (e: any) {
    return { success: false, error: e?.message || '건강기록부 출력 요청 중 오류가 발생했습니다.' };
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

/**
 * 보건교사(웹앱): 건강기록부를 출력했다고 알린다. 한 사람이 처리하면 끝난 업무로 보고,
 * 담임에게 '보건실에서 출력물을 받아 가세요' 메신저 팝업을 보낸다 (팝업 실패는 처리 결과에 영향 없음).
 */
export async function markTransferHealthRecordPrinted(
  task: DepartmentTask,
  by: { email: string; name: string }
): Promise<{ success: boolean; error?: string }> {
  const email = lc(by.email);
  if (!task?.id || !email) return { success: false, error: '로그인 정보가 없습니다.' };
  const nowIso = new Date().toISOString();
  const sub = await submitDepartmentTaskResponse(task.id, {
    submitterEmail: email,
    submitterName: by.name || email,
    submittedAt: nowIso,
    status: 'submitted',
    note: '출력 완료',
  });
  if (!sub.success) return sub;
  try {
    await updateDoc(doc(getDb(), 'department_tasks', task.id), { status: 'completed', completedAt: nowIso });
  } catch {}
  notifyHomeroomPrinted(task, by.name || email, email);
  return { success: true };
}

/** 담임에게: 건강기록부 출력 완료 → 보건실에서 받아 가기 (메신저 팝업) */
function notifyHomeroomPrinted(task: DepartmentTask, printerName: string, fromEmail: string): void {
  const to = lc(task.creatorEmail);
  if (!to) return;
  const label = transferStudentLabel(task.transferHealthRecord) || task.transferHealthRecord?.studentName || '';
  sendMessengerPopup([to], {
    title: `건강기록부 출력 완료: ${label}`,
    body: `${printerName} 선생님이 ${label} 학생의 건강기록부를 출력했습니다. 보건실에 가서 출력물을 받아 오세요. 받은 뒤 전출 체크리스트의 [보건실에서 건강기록부 출력물 받기]를 체크해 주세요.`,
    link: '/teacher/homeroom?transfer=checklist',
    fromEmail,
    fromName: printerName,
    source: 'transfer_health_record_printed',
  }).catch((e) => console.warn('[transferHealthRecordService] 담임 알림 실패:', e));
}

/** (예전 방식) 보건교사(웹앱): 건강기록부 파일을 올린다. 한 사람이 올리면 끝난 업무로 처리한다. */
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

/**
 * 전학 처리(최종 확정)가 끝난 요청 표시: 보건 관리 [전출생 건강기록부] 목록에서 빠진다.
 * 아직 출력 전이던 요청은 마감(closed)도 함께 한다 (실패해도 전학 처리는 유지).
 */
export async function markTransferHealthRecordFinalized(taskId?: string | null): Promise<void> {
  if (!taskId) return;
  try {
    const ref = doc(getDb(), 'department_tasks', taskId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const nowIso = new Date().toISOString();
    const updates: Record<string, any> = { transferFinalizedAt: nowIso, updatedAt: nowIso };
    if ((snap.data() as DepartmentTask).status === 'active') updates.status = 'closed';
    await updateDoc(ref, updates);
  } catch (e) {
    console.warn('[transferHealthRecordService] 전학 처리 완료 표시 실패:', e);
  }
}

/** 전학 처리가 끝나 목록에서 뺄 요청인가 */
export const isTransferFinalized = (task: Partial<DepartmentTask> | null | undefined) => !!(task as any)?.transferFinalizedAt;

/**
 * 이 기능 전에 전학 처리된 요청 보정: 학생 계정이 파기(전학 처리)되어 없으면 완료 표시를 채운다.
 * 전출 취소는 계정이 남으므로 해당하지 않는다. 세션마다 요청당 한 번만 확인한다.
 */
const finalizeChecked = new Set<string>();
function backfillTransferFinalized(tasks: DepartmentTask[]): void {
  tasks.forEach((t) => {
    const masterId = t.transferHealthRecord?.masterId;
    if (!masterId || isTransferFinalized(t) || finalizeChecked.has(t.id)) return;
    finalizeChecked.add(t.id);
    getDoc(doc(getDb(), 'master_students', masterId))
      .then((s) => {
        if (!s.exists()) return markTransferHealthRecordFinalized(t.id);
      })
      .catch(() => {});
  });
}

/** 담임 체크리스트: 출력 요청 업무를 실시간으로 본다 */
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

/** 보건 관리 [전출생 건강기록부]: 전출생 건강기록부 요청 (최근 순, 예전 파일 제출형 포함, 전학 처리 끝난 건 제외) */
export function onTransferHealthRecordTasks(callback: (tasks: DepartmentTask[]) => void): () => void {
  const q = query(collection(getDb(), 'department_tasks'), where('taskType', 'in', ['simple_check', 'file_submission']));
  return onSnapshot(
    q,
    (snap) => {
      const all = snap.docs
        .map((d) => ({ id: d.id, submissions: {}, ...(d.data() as any) }) as DepartmentTask)
        .filter((t) => !!t.transferHealthRecord);
      backfillTransferFinalized(all);
      const list = all
        .filter((t) => !isTransferFinalized(t))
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
      title: buildTransferTitle(info),
      description: buildTransferDescription(info),
      updatedAt: new Date().toISOString(),
    });
  } catch (e) {
    console.warn('[transferHealthRecordService] 전출자 정보 보강 실패:', e);
  }
}
