import { doc, getDoc, updateDoc, serverTimestamp, deleteField } from 'firebase/firestore';
import { getDb, auth } from '@/lib/firebase';
import type { OrgStructure } from '@/lib/types';
import { getOrgRecipients, sendMessengerPopup } from '@/lib/services/messengerService';
import { requestTransferHealthRecord, closeTransferHealthRecordTask } from '@/lib/services/transferHealthRecordService';
import { createTransferFollowup } from '@/lib/services/transferFollowupService';
import { getTransferChecklist } from '@/lib/students/transferChecklist';

/**
 * 담임 자리배치도 → '전출' 신청 (전출 및 면제 안내, 교무기획부).
 *
 * - 담임이 유형(전출/면제/기타)·전출 예정일·가는 학교를 입력한다.
 * - 담임은 담임 업무 상단 [전출 처리 진행] 체크리스트로 원서·생기부·건기부 준비와 인계를 관리하고 (transferChecklist),
 *   다 마치면 [준비 완료 보내기]로 학적 담당자에게 알린다 (transferReadyAt) — transferChecklistService.ts
 * - 신청과 동시에 보건교사에게 건강기록부 업로드를 요청한다 — transferHealthRecordService.ts
 * - 출석은 전출하는 날까지 입력해야 하므로, 학생은 예정일(확정일이 있으면 확정일)까지 학급 명단에 남는다.
 *   그 다음 날부터 담임 출석부·자리배치도 명단에서 빠진다 (isRemovedFromRoster).
 * - 학적 담당자가 확정일을 기입하고 [전학 처리](purgeMasterStudent)로 스쿨버스 좌석 해제·방과후 취소·계정 정리를 확정한다.
 * - 예전 방식으로 status='transferred' 가 된 학생은 그대로 '즉시 명단 제외'로 취급한다 (하위 호환).
 * - 학적 담당자에게 KIS 메신저 팝업으로 처리 요청을 보낸다 (발송 실패는 본 처리에 영향 없음).
 */

export type TransferType = 'transfer' | 'exemption' | 'other';

export const TRANSFER_TYPE_LABEL: Record<TransferType, string> = {
  transfer: '전출',
  exemption: '면제',
  other: '기타',
};

export const TRANSFER_TYPE_HINT: Record<TransferType, string> = {
  transfer: '한국 귀국 또는 재외한국학교로 전학',
  exemption: '베트남·해외·한국의 국제학교로 전학',
  other: '그 밖의 사유',
};

/** 전출 신청 필드를 가진 학생 (master_students 문서) */
export type TransferInfoLike = {
  status?: string | null;
  transferPending?: boolean | null;
  transferPlannedDate?: string | null;
  transferConfirmedDate?: string | null;
};

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, '0');
/** 로컬 기준 오늘 (yyyy-MM-dd) */
export function todayYmd(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 전출 신청(또는 예전 방식 전출 표시)이 걸린 학생인지 */
export function isTransferPending(student?: TransferInfoLike | null): boolean {
  if (!student) return false;
  return String(student.status || '') === 'transferred' || student.transferPending === true;
}

/** 명단에서 빠지는 기준일: 확정일 우선, 없으면 예정일 */
export function getTransferEffectiveDate(student?: TransferInfoLike | null): string {
  return String(student?.transferConfirmedDate || student?.transferPlannedDate || '');
}

/**
 * 학급 명단(담임 출석부·자리배치도)에서 뺄 학생인지.
 * - 예전 방식(status='transferred'): 즉시 제외
 * - 전출 신청: 기준일 당일까지는 명단 유지, 다음 날부터 제외
 */
export function isRemovedFromRoster(student?: TransferInfoLike | null, today = todayYmd()): boolean {
  if (!student) return false;
  if (String(student.status || '') === 'transferred') return true;
  if (student.transferPending !== true) return false;
  const eff = getTransferEffectiveDate(student);
  return !!eff && eff < today;
}

/** 기준일까지 남은 날 (오늘이 기준일이면 0, 지났으면 음수, 날짜 없으면 null) */
export function getTransferDday(student?: TransferInfoLike | null, today = todayYmd()): number | null {
  const eff = getTransferEffectiveDate(student);
  if (!YMD.test(eff)) return null;
  const toUtc = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(eff) - toUtc(today)) / 86400000);
}

/** 'D-3' / 'D-day' / 'D+2' */
export function formatTransferDday(dday: number | null): string {
  if (dday === null) return '';
  if (dday === 0) return 'D-day';
  return dday > 0 ? `D-${dday}` : `D+${-dday}`;
}

export const lc = (e?: string | null) => String(e || '').trim().toLowerCase();

/** 업무명이 '학생출결 및 학적' 담당 업무인지 (방과후 출결 제외) */
function isStudentRecordDuty(name?: string | null): boolean {
  const n = String(name || '').replace(/\s+/g, '');
  if (!n) return false;
  if (n.includes('학적') || n.includes('학생출결')) return true;
  return n.includes('출결') && !n.includes('방과후');
}

/**
 * 학적 담당자(전출 처리 담당) 이메일 목록.
 * permissionService.checkHomeroomAccessPermission 의 '학생출결 담당자' 판정과 같은 기준
 * (커스텀 직책 student_admin 권한·업무명, 부서 세부 업무, 부서별 부원 업무).
 */
export function resolveTransferManagers(org?: Partial<OrgStructure> | null): string[] {
  if (!org) return [];
  const out: string[] = [];
  (org.customDutyRoles || []).forEach((role) => {
    if (role.permissions?.features?.includes('student_admin') || isStudentRecordDuty(role.roleName)) {
      out.push(...(role.teacherEmails || []));
    }
  });
  (org.departments || []).forEach((dept) => {
    (dept.tasks || []).forEach((t) => {
      if (isStudentRecordDuty(t.taskName)) out.push(...(t.assignedEmails || []));
    });
  });
  Object.values(org.deptMemberDuties || {}).forEach((members) => {
    Object.entries(members || {}).forEach(([email, duties]) => {
      if ((duties || []).some(isStudentRecordDuty)) out.push(email);
    });
  });
  return Array.from(new Set(out.map(lc).filter((e) => e && e !== 'bus@kshcm.net')));
}

export interface StudentTransferRequestInput {
  /** master_students 문서 ID */
  masterId: string;
  studentName: string;
  /** 예: '3-2' */
  gradeClass: string;
  requesterEmail?: string;
  type: TransferType;
  /** 전출 예정일 (yyyy-MM-dd) */
  plannedDate: string;
  /** 가는 학교(국가) */
  destination?: string;
  reason?: string;
}

export interface StudentTransferRequestResult {
  success: boolean;
  error?: string;
  /** 메신저 팝업을 받은 담당자 수 (0이면 담당자 미지정 또는 발송 실패) */
  notified: number;
}

/** 학적 담당자 (없으면 시스템 관리자) */
export async function resolveManagersOrSystem(db: ReturnType<typeof getDb>): Promise<string[]> {
  const orgSnap = await getDoc(doc(db, 'settings', 'orgStructure'));
  const managers = resolveTransferManagers(orgSnap.exists() ? (orgSnap.data() as OrgStructure) : null);
  return managers.length > 0 ? managers : getOrgRecipients(['system']);
}

export async function requestStudentTransfer(input: StudentTransferRequestInput): Promise<StudentTransferRequestResult> {
  const { masterId, studentName, gradeClass } = input;
  if (!masterId) return { success: false, error: '통합 학생 계정을 찾지 못했습니다.', notified: 0 };
  if (!YMD.test(String(input.plannedDate || ''))) {
    return { success: false, error: '전출 예정일을 입력해 주세요.', notified: 0 };
  }
  const type: TransferType = input.type in TRANSFER_TYPE_LABEL ? input.type : 'transfer';
  const typeLabel = TRANSFER_TYPE_LABEL[type];
  const destination = String(input.destination || '').trim();
  const reason = String(input.reason || '').trim();

  const db = getDb();
  const requesterEmail = lc(input.requesterEmail || auth.currentUser?.email);
  const requesterName = auth.currentUser?.displayName || requesterEmail || '담임';
  let isEdit = false;

  try {
    const ref = doc(db, 'master_students', masterId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { success: false, error: '통합 학생 계정을 찾지 못했습니다.', notified: 0 };
    isEdit = snap.data().transferPending === true;
    // 수정일 때 학적 담당자가 기입한 확정일은 그대로 둔다.
    // 재학 상태(status)는 바꾸지 않는다: 예정일까지 학급 명단에 남아 출석을 입력할 수 있어야 한다.
    await updateDoc(ref, {
      transferPending: true,
      transferType: type,
      transferPlannedDate: input.plannedDate,
      transferDestination: destination || null,
      transferReason: reason || null,
      transferRequestedAt: serverTimestamp(),
      transferRequestedBy: requesterEmail || null,
      transferRequestedByName: requesterName,
      transferGradeClass: gradeClass || null,
    });
  } catch (e: any) {
    return { success: false, error: e?.message || '전출 신청 저장 중 오류가 발생했습니다.', notified: 0 };
  }

  // 보건교사에게 건강기록부 업로드 요청 (이미 진행 중이면 그대로, 실패해도 신청은 유지)
  requestTransferHealthRecord(masterId, requesterEmail)
    .then((r) => { if (!r.success) console.warn('[studentTransferService] 건강기록부 업로드 요청 실패:', r.error); })
    .catch((e) => console.warn('[studentTransferService] 건강기록부 업로드 요청 실패:', e));

  // 학적 담당자에게 처리 요청 (실패해도 신청은 유지)
  let notified = 0;
  try {
    const recipients = await resolveManagersOrSystem(db);
    const classLabel = gradeClass ? `${gradeClass.replace('-', '학년 ')}반 ` : '';
    notified = await sendMessengerPopup(recipients, {
      title: `${typeLabel} 신청${isEdit ? ' 변경' : ''}: ${classLabel}${studentName} (예정일 ${input.plannedDate})`,
      body: `${requesterName} 선생님이 ${studentName} 학생의 ${typeLabel}을 신청했습니다.${destination ? ` 가는 학교: ${destination}.` : ''} 학생은 예정일까지 학급 명단에 남습니다. [학생출결/전출] 화면에서 확정일을 기입해 주세요. 담임이 원서·생활기록부·건강기록부를 준비해 확정일 3일 전까지 인계하면 [전학 처리]로 확정합니다.`,
      link: `/teacher/student-records?student=${encodeURIComponent(masterId)}`,
      fromEmail: requesterEmail || undefined,
      fromName: requesterName,
      source: 'student_transfer',
    });
  } catch (e) {
    console.warn('[studentTransferService] 전출 신청 메신저 발송 실패 (신청은 유지):', e);
  }

  return { success: true, notified };
}

/**
 * 학적 담당자: 전출 확정일 기입·변경 (null이면 지움).
 * 확정일 다음 날부터 학급 명단에서 빠지며, 신청한 담임에게 알린다 (발송 실패는 본 처리에 영향 없음).
 */
export async function setTransferConfirmedDate(
  masterId: string,
  confirmedDate: string | null,
  byEmailInput?: string
): Promise<{ success: boolean; error?: string }> {
  if (!masterId) return { success: false, error: '통합 학생 계정을 찾지 못했습니다.' };
  if (confirmedDate && !YMD.test(confirmedDate)) {
    return { success: false, error: '확정일 형식이 올바르지 않습니다.' };
  }
  const db = getDb();
  const byEmail = lc(byEmailInput || auth.currentUser?.email);
  const byName = auth.currentUser?.displayName || byEmail || '담당자';
  let requester = '';
  let studentName = '';
  try {
    const ref = doc(db, 'master_students', masterId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { success: false, error: '학생 계정이 없습니다.' };
    const data = snap.data();
    if (data.transferPending !== true) return { success: false, error: '전출 신청된 학생이 아닙니다.' };
    requester = lc(data.transferRequestedBy);
    studentName = String(data.nameKo || data.name || '');
    await updateDoc(ref, {
      transferConfirmedDate: confirmedDate || null,
      transferConfirmedBy: confirmedDate ? byEmail || null : null,
      transferConfirmedAt: serverTimestamp(),
    });
  } catch (e: any) {
    return { success: false, error: e?.message || '확정일 저장 중 오류가 발생했습니다.' };
  }

  if (requester && requester !== byEmail) {
    sendMessengerPopup([requester], {
      title: confirmedDate ? `전출 확정일 안내: ${studentName} (${confirmedDate})` : `전출 확정일 취소: ${studentName}`,
      body: confirmedDate
        ? `${byName} 선생님이 ${studentName} 학생의 전출 확정일을 ${confirmedDate}로 정했습니다. 출석은 확정일까지 입력하고, 원서·생활기록부·건강기록부는 확정일 3일 전까지 담당자에게 인계해 주세요.`
        : `${byName} 선생님이 ${studentName} 학생의 전출 확정일을 지웠습니다. 예정일 기준으로 다시 관리됩니다.`,
      link: '/teacher/homeroom',
      fromEmail: byEmail || undefined,
      fromName: byName,
      source: 'student_transfer_date',
    }).catch((e) => console.warn('[studentTransferService] 확정일 알림 발송 실패:', e));
  }
  return { success: true };
}

/**
 * 전출 되돌리기: 전출 신청(또는 예전 방식 전출 표시)을 지워 학급 명단에 계속 남게 한다.
 * 요청했던 담임에게는 메신저 팝업으로 알린다 (발송 실패는 본 처리에 영향 없음).
 * 이미 [전학 처리](purge)로 계정이 파기된 학생은 되돌릴 수 없다.
 */
export async function cancelStudentTransfer(
  masterId: string,
  cancelledByEmail?: string
): Promise<{ success: boolean; error?: string }> {
  if (!masterId) return { success: false, error: '통합 학생 계정을 찾지 못했습니다.' };
  const db = getDb();
  const byEmail = lc(cancelledByEmail || auth.currentUser?.email);
  const byName = auth.currentUser?.displayName || byEmail || '담당자';

  let requester = '';
  let studentName = '';
  let healthTaskId: string | null = null;
  try {
    const ref = doc(db, 'master_students', masterId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return { success: false, error: '학생 계정이 없습니다. 이미 [전학 처리]로 정리되었을 수 있습니다.' };
    }
    const data = snap.data();
    if (!isTransferPending(data)) return { success: false, error: '전출 신청된 학생이 아닙니다.' };
    requester = lc(data.transferRequestedBy);
    studentName = String(data.nameKo || data.name || '');
    healthTaskId = data.transferHealthRecordTaskId || null;
    await updateDoc(ref, {
      // 예전 방식(status='transferred')만 이전 재학 상태로 돌린다. 전출 신청은 status 를 바꾸지 않았다.
      ...(data.status === 'transferred' ? { status: data.transferPrevStatus || 'enrolled' } : {}),
      transferPrevStatus: deleteField(),
      transferPending: deleteField(),
      transferType: deleteField(),
      transferPlannedDate: deleteField(),
      transferConfirmedDate: deleteField(),
      transferConfirmedBy: deleteField(),
      transferConfirmedAt: deleteField(),
      transferDestination: deleteField(),
      transferReason: deleteField(),
      transferChecklist: deleteField(),
      transferChecklistUpdatedAt: deleteField(),
      transferManagerChecklist: deleteField(),
      transferManagerChecklistUpdatedAt: deleteField(),
      transferReadyAt: deleteField(),
      transferReadyBy: deleteField(),
      transferReadyByName: deleteField(),
      transferHealthRecordTaskId: deleteField(),
      transferRequestedAt: deleteField(),
      transferRequestedBy: deleteField(),
      transferRequestedByName: deleteField(),
      transferGradeClass: deleteField(),
      transferCancelledAt: serverTimestamp(),
      transferCancelledBy: byEmail || null,
    });
  } catch (e: any) {
    return { success: false, error: e?.message || '전출 되돌리기 중 오류가 발생했습니다.' };
  }

  // 보건교사 건강기록부 업로드 요청 마감 (팝업이 더 뜨지 않게)
  closeTransferHealthRecordTask(healthTaskId);

  // 요청했던 담임과 학적 담당자에게 취소 알림 (되돌린 본인 제외, 실패해도 되돌리기는 유지)
  (async () => {
    const managers = await resolveManagersOrSystem(db);
    const body = `${byName} 선생님이 ${studentName} 학생의 전출 신청을 취소했습니다. 학급 명단에 그대로 남으며, 전학 처리는 하지 않아도 됩니다.`;
    const send = (to: string[], link: string, extra = '') => {
      const list = to.filter((e) => e && e !== byEmail);
      return list.length === 0
        ? Promise.resolve(0)
        : sendMessengerPopup(list, {
            title: `전출 취소: ${studentName}`,
            body: body + extra,
            link,
            fromEmail: byEmail || undefined,
            fromName: byName,
            source: 'student_transfer_cancel',
          });
    };
    await send(managers.filter((e) => e !== requester), `/teacher/student-records?student=${encodeURIComponent(masterId)}`);
    if (requester) await send([requester], '/teacher/homeroom', ' 명단에서 이미 빠졌던 경우 자리배치도 좌석을 다시 지정해 주세요.');
  })().catch((e) => console.warn('[studentTransferService] 전출 취소 알림 발송 실패:', e));

  return { success: true };
}

/**
 * 전출 확정(전학 처리): purgeMasterStudent 로 스쿨버스 좌석 해제·방과후 수강 전수 취소·계정 파기.
 * 요청했던 담임에게 완료 알림을 보낸다 (발송 실패는 본 처리에 영향 없음).
 */
export async function confirmStudentTransfer(
  student: { id?: string; studentId?: string; studentEmail?: string; name?: string; grade?: string; classNum?: string; transferRequestedBy?: string },
  confirmedByEmail?: string
): Promise<{ success: boolean; error?: string; busSeatsReleased?: number; enrollmentsRemoved?: number }> {
  const key = student.studentId || student.id || '';
  if (!key) return { success: false, error: '학생 식별 정보가 없습니다.' };
  const byEmail = lc(confirmedByEmail || auth.currentUser?.email);
  const byName = auth.currentUser?.displayName || byEmail || '담당자';
  const requester = lc(student.transferRequestedBy);

  // 계정을 파기하기 전에: ① 담임의 '전출 후 확인' 기록을 남기고 ② 아직 올리지 않은 건강기록부 요청은 마감한다
  let hasFollowup = false;
  try {
    const ms = await getDoc(doc(getDb(), 'master_students', key));
    const m: any = ms.exists() ? ms.data() : {};
    const type: TransferType = m.transferType in TRANSFER_TYPE_LABEL ? m.transferType : 'transfer';
    if (ms.exists() && getTransferChecklist(type).some((g) => g.afterTransfer)) {
      try {
        await createTransferFollowup({
          masterId: key,
          studentName: String(m.nameKo || m.name || student.name || ''),
          grade: String(m.grade ?? student.grade ?? ''),
          classNum: String(m.classNum ?? student.classNum ?? ''),
          transferType: type,
          transferDate: String(m.transferConfirmedDate || m.transferPlannedDate || ''),
          destination: m.transferDestination || null,
          requestedBy: lc(m.transferRequestedBy) || null,
          completedBy: byEmail || null,
        });
        hasFollowup = true;
      } catch (e) {
        console.warn('[studentTransferService] 전출 후 확인 기록 실패 (전학 처리는 계속):', e);
      }
    }
    const taskId = m.transferHealthRecordTaskId;
    if (taskId) {
      const t = await getDoc(doc(getDb(), 'department_tasks', taskId));
      if (t.exists() && t.data().status === 'active') await closeTransferHealthRecordTask(taskId);
    }
  } catch (e) {
    console.warn('[studentTransferService] 건강기록부 요청 정리 실패 (전학 처리는 계속):', e);
  }

  let result: { busSeatsReleased: number; enrollmentsRemoved: number };
  try {
    const { purgeMasterStudent } = await import('@/lib/services/masterStudentService');
    result = await purgeMasterStudent(key, {
      studentEmail: student.studentEmail,
      name: student.name,
      grade: student.grade,
      classNum: student.classNum,
    });
  } catch (e: any) {
    return { success: false, error: e?.message || '전학 처리 중 오류가 발생했습니다.' };
  }

  if (requester && requester !== byEmail) {
    sendMessengerPopup([requester], {
      title: `전출 처리 완료: ${student.name || ''}`,
      body: `${byName} 선생님이 ${student.name || ''} 학생의 전학 처리를 마쳤습니다. (스쿨버스 좌석 ${result.busSeatsReleased}석 반환, 방과후 ${result.enrollmentsRemoved}건 취소)${hasFollowup ? ' 담임 업무 상단 [전출 후 확인]에서 NEIS 학적이 남아 있는지 수시로 확인해 주세요.' : ''}`,
      link: '/teacher/homeroom',
      fromEmail: byEmail || undefined,
      fromName: byName,
      source: 'student_transfer_done',
    }).catch((e) => console.warn('[studentTransferService] 전출 완료 알림 발송 실패:', e));
  }
  return { success: true, ...result };
}
