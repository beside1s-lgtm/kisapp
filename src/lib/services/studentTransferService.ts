import { doc, getDoc, updateDoc, serverTimestamp, deleteField } from 'firebase/firestore';
import { getDb, auth } from '@/lib/firebase';
import type { OrgStructure } from '@/lib/types';
import { getOrgRecipients, sendMessengerPopup } from '@/lib/services/messengerService';

/**
 * 담임 자리배치도 → '전출' 요청.
 *
 * - master_students/{id}.status 를 'transferred' 로 표시해 학급 명단(담임 출석부·자리배치도)에서만 뺀다.
 * - 스쿨버스 좌석 해제·방과후 수강 취소·계정 파기는 하지 않는다.
 *   학적 담당자가 [학생 계정 관리]에서 [전학 처리](purgeMasterStudent)로 확정한다.
 * - 학적 담당자에게 KIS 메신저 팝업으로 처리 요청을 보낸다 (발송 실패는 본 처리에 영향 없음).
 */

const lc = (e?: string | null) => String(e || '').trim().toLowerCase();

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
}

export interface StudentTransferRequestResult {
  success: boolean;
  error?: string;
  /** 메신저 팝업을 받은 담당자 수 (0이면 담당자 미지정 또는 발송 실패) */
  notified: number;
}

export async function requestStudentTransfer(input: StudentTransferRequestInput): Promise<StudentTransferRequestResult> {
  const { masterId, studentName, gradeClass } = input;
  if (!masterId) return { success: false, error: '통합 학생 계정을 찾지 못했습니다.', notified: 0 };

  const db = getDb();
  const requesterEmail = lc(input.requesterEmail || auth.currentUser?.email);
  const requesterName = auth.currentUser?.displayName || requesterEmail || '담임';

  try {
    const ref = doc(db, 'master_students', masterId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { success: false, error: '통합 학생 계정을 찾지 못했습니다.', notified: 0 };
    const prevStatus = String(snap.data().status || '');
    await updateDoc(ref, {
      status: 'transferred',
      transferPrevStatus: prevStatus && prevStatus !== 'transferred' ? prevStatus : (snap.data().transferPrevStatus || 'enrolled'),
      transferRequestedAt: serverTimestamp(),
      transferRequestedBy: requesterEmail || null,
      transferRequestedByName: requesterName,
      transferGradeClass: gradeClass || null,
    });
  } catch (e: any) {
    return { success: false, error: e?.message || '전출 표시 저장 중 오류가 발생했습니다.', notified: 0 };
  }

  // 학적 담당자에게 처리 요청 (실패해도 전출 표시는 유지)
  let notified = 0;
  try {
    const orgSnap = await getDoc(doc(db, 'settings', 'orgStructure'));
    let recipients = resolveTransferManagers(orgSnap.exists() ? (orgSnap.data() as OrgStructure) : null);
    if (recipients.length === 0) recipients = await getOrgRecipients(['system']);
    notified = await sendMessengerPopup(recipients, {
      title: `전출 처리 요청: ${gradeClass ? `${gradeClass.replace('-', '학년 ')}반 ` : ''}${studentName}`,
      body: `${requesterName} 선생님이 ${studentName} 학생을 전출로 표시했습니다. 학급 명단에서는 빠졌습니다. [학생출결/전출] 화면에서 [전학 처리]로 스쿨버스 좌석 해제·방과후 수강 취소·계정 정리를 확정해 주세요.`,
      link: `/teacher/student-records?student=${encodeURIComponent(masterId)}`,
      fromEmail: requesterEmail || undefined,
      fromName: requesterName,
      source: 'student_transfer',
    });
  } catch (e) {
    console.warn('[studentTransferService] 전출 요청 메신저 발송 실패 (전출 표시는 유지):', e);
  }

  return { success: true, notified };
}

/** 전출 요청이 걸린 학생인지 (master_students.status === 'transferred') */
export function isTransferPending(student?: { status?: string | null } | null): boolean {
  return String(student?.status || '') === 'transferred';
}

/**
 * 전출 되돌리기: 전출 표시를 지우고 이전 재학 상태로 돌려 학급 명단에 다시 나타나게 한다.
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
  try {
    const ref = doc(db, 'master_students', masterId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return { success: false, error: '학생 계정이 없습니다. 이미 [전학 처리]로 정리되었을 수 있습니다.' };
    }
    const data = snap.data();
    if (data.status !== 'transferred') return { success: false, error: '전출 표시된 학생이 아닙니다.' };
    requester = lc(data.transferRequestedBy);
    studentName = String(data.nameKo || data.name || '');
    await updateDoc(ref, {
      status: data.transferPrevStatus || 'enrolled',
      transferPrevStatus: deleteField(),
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

  // 요청했던 담임과 학적 담당자에게 취소 알림 (되돌린 본인 제외, 실패해도 되돌리기는 유지)
  (async () => {
    const orgSnap = await getDoc(doc(db, 'settings', 'orgStructure'));
    let managers = resolveTransferManagers(orgSnap.exists() ? (orgSnap.data() as OrgStructure) : null);
    if (managers.length === 0) managers = await getOrgRecipients(['system']);
    const body = `${byName} 선생님이 ${studentName} 학생의 전출 표시를 되돌렸습니다. 학급 명단에 다시 나타나며, 전학 처리는 하지 않아도 됩니다.`;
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
    if (requester) await send([requester], '/teacher/homeroom', ' 자리배치도의 좌석은 다시 지정해 주세요.');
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
      body: `${byName} 선생님이 ${student.name || ''} 학생의 전학 처리를 마쳤습니다. (스쿨버스 좌석 ${result.busSeatsReleased}석 반환, 방과후 ${result.enrollmentsRemoved}건 취소)`,
      link: '/teacher/homeroom',
      fromEmail: byEmail || undefined,
      fromName: byName,
      source: 'student_transfer_done',
    }).catch((e) => console.warn('[studentTransferService] 전출 완료 알림 발송 실패:', e));
  }
  return { success: true, ...result };
}
