import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import type { TransferType } from '@/lib/services/studentTransferService';

/**
 * 전출 후 확인 (체크리스트의 '전출 후' 단계, 예: NEIS 학적 남아 있는지 확인).
 *
 * 학적 담당자의 [전학 처리]는 통합 학생 계정을 파기하므로, 그 직전에 담임이 볼 최소 정보만
 * student_transfer_followups/{masterId} 에 남긴다. 담임 업무 상단 [전출 후 확인]에서 확인을 마치면 done=true.
 */

const COL = 'student_transfer_followups';

export interface TransferFollowup {
  id: string;
  masterId: string;
  studentName: string;
  grade: string;
  classNum: string;
  transferType: TransferType;
  /** 전출일 (확정일, 없으면 예정일) */
  transferDate: string;
  destination?: string | null;
  requestedBy?: string | null;
  completedAt?: any;
  completedBy?: string | null;
  done: boolean;
  doneAt?: any;
  doneBy?: string | null;
}

export async function createTransferFollowup(
  input: Omit<TransferFollowup, 'id' | 'done' | 'completedAt' | 'doneAt' | 'doneBy'>
): Promise<void> {
  const clean = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
  await setDoc(doc(getDb(), COL, input.masterId), {
    ...clean,
    done: false,
    completedAt: serverTimestamp(),
  });
}

/** 아직 확인하지 않은 전출 후 확인 목록 (학급 필터는 화면에서) */
export function onPendingTransferFollowups(callback: (list: TransferFollowup[]) => void): () => void {
  return onSnapshot(
    query(collection(getDb(), COL), where('done', '==', false)),
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as TransferFollowup)),
    (err) => {
      console.warn('[transferFollowupService] 구독 실패:', err);
      callback([]);
    }
  );
}

export async function completeTransferFollowup(id: string, byEmail?: string | null): Promise<{ success: boolean; error?: string }> {
  try {
    await updateDoc(doc(getDb(), COL, id), {
      done: true,
      doneAt: serverTimestamp(),
      doneBy: (byEmail || '').trim().toLowerCase() || null,
    });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || '저장하지 못했습니다.' };
  }
}
