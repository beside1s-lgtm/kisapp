import { doc, getDoc, updateDoc, serverTimestamp, deleteField } from 'firebase/firestore';
import { getDb, auth } from '@/lib/firebase';
import { sendMessengerPopup } from '@/lib/services/messengerService';
import {
  lc,
  resolveManagersOrSystem,
  TRANSFER_TYPE_LABEL,
  type TransferType,
} from '@/lib/services/studentTransferService';
import { getTransferChecklist, getTransferReadyProgress } from '@/lib/students/transferChecklist';

/**
 * 담임 전출 처리 체크리스트 저장과 [준비 완료] 보고.
 * - 항목은 master_students.transferChecklist.{key} 에 저장한다.
 * - 전출 전 단계를 모두 마치면 담임이 [준비 완료 보내기]로 학적 담당자에게 알린다 (transferReadyAt).
 * - 준비 완료 뒤 항목을 해제하면 준비 완료 표시는 지워진다 (다시 보내야 함).
 */

const classLabelOf = (gradeClass: string) => (gradeClass ? `${gradeClass.replace('-', '학년 ')}반 ` : '');

export async function updateTransferChecklistItem(
  masterId: string,
  key: string,
  checked: boolean,
  _byEmail?: string
): Promise<{ success: boolean; error?: string }> {
  if (!masterId || !/^[A-Za-z0-9_]+$/.test(key)) return { success: false, error: '잘못된 체크리스트 항목입니다.' };
  try {
    const ref = doc(getDb(), 'master_students', masterId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { success: false, error: '학생 계정이 없습니다.' };
    if (snap.data().transferPending !== true) return { success: false, error: '전출 신청된 학생이 아닙니다.' };
    await updateDoc(ref, {
      [`transferChecklist.${key}`]: checked,
      transferChecklistUpdatedAt: serverTimestamp(),
      // 준비 완료 뒤 항목을 해제하면 준비 완료 표시를 지운다
      ...(checked ? {} : { transferReadyAt: deleteField(), transferReadyBy: deleteField(), transferReadyByName: deleteField() }),
    });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || '체크리스트 저장 중 오류가 발생했습니다.' };
  }
}

/**
 * 담임: 전출 준비 완료를 학적 담당자에게 보낸다.
 * 전출 전 단계 항목이 모두 체크되어 있어야 한다. 메신저 발송 실패는 준비 완료 기록에 영향 없음.
 */
export async function sendTransferReadyReport(
  masterId: string,
  byEmailInput?: string
): Promise<{ success: boolean; error?: string; notified: number }> {
  if (!masterId) return { success: false, error: '학생 계정을 찾지 못했습니다.', notified: 0 };
  const db = getDb();
  const byEmail = lc(byEmailInput || auth.currentUser?.email);
  const byName = auth.currentUser?.displayName || byEmail || '담임';

  let data: Record<string, any>;
  try {
    const ref = doc(db, 'master_students', masterId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { success: false, error: '학생 계정이 없습니다.', notified: 0 };
    data = snap.data();
    if (data.transferPending !== true) return { success: false, error: '전출 신청된 학생이 아닙니다.', notified: 0 };
    const type = (data.transferType || 'transfer') as TransferType;
    const progress = getTransferReadyProgress(type, data.transferChecklist);
    if (!progress.ready) {
      return { success: false, error: `아직 끝나지 않은 항목이 있습니다 (${progress.done}/${progress.total}).`, notified: 0 };
    }
    await updateDoc(ref, {
      transferReadyAt: serverTimestamp(),
      transferReadyBy: byEmail || null,
      transferReadyByName: byName,
    });
  } catch (e: any) {
    return { success: false, error: e?.message || '준비 완료 저장 중 오류가 발생했습니다.', notified: 0 };
  }

  let notified = 0;
  try {
    const type = (data.transferType || 'transfer') as TransferType;
    const typeLabel = TRANSFER_TYPE_LABEL[type];
    const studentName = String(data.nameKo || data.name || '');
    const done = getTransferChecklist(type)
      .filter((g) => !g.afterTransfer)
      .map((g) => g.title)
      .join('·');
    const dates = [
      data.transferPlannedDate ? `예정일 ${data.transferPlannedDate}` : '',
      data.transferConfirmedDate ? `확정일 ${data.transferConfirmedDate}` : '확정일 미기입',
    ]
      .filter(Boolean)
      .join(', ');
    const recipients = (await resolveManagersOrSystem(db)).filter((e) => e && e !== byEmail);
    if (recipients.length > 0) {
      notified = await sendMessengerPopup(recipients, {
        title: `${typeLabel} 준비 완료: ${classLabelOf(String(data.transferGradeClass || ''))}${studentName}`,
        body: `${byName} 선생님이 ${studentName} 학생의 ${typeLabel} 처리 체크리스트(${done})를 모두 마치고 서류를 인계했습니다. (${dates}) 서류를 확인한 뒤 [전학 처리]로 확정해 주세요.`,
        link: `/teacher/student-records?student=${encodeURIComponent(masterId)}`,
        fromEmail: byEmail || undefined,
        fromName: byName,
        source: 'student_transfer_ready',
      });
    }
  } catch (e) {
    console.warn('[transferChecklistService] 준비 완료 메신저 발송 실패 (기록은 유지):', e);
  }
  return { success: true, notified };
}

/** 학적 담당자 체크리스트 항목 저장 (master_students.transferManagerChecklist.{key}) */
export async function updateTransferManagerChecklistItem(
  masterId: string,
  key: string,
  checked: boolean
): Promise<{ success: boolean; error?: string }> {
  if (!masterId || !/^[A-Za-z0-9_]+$/.test(key)) return { success: false, error: '잘못된 체크리스트 항목입니다.' };
  try {
    await updateDoc(doc(getDb(), 'master_students', masterId), {
      [`transferManagerChecklist.${key}`]: checked,
      transferManagerChecklistUpdatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || '체크리스트 저장 중 오류가 발생했습니다.' };
  }
}
