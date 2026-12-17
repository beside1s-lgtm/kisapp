import { doc, getDoc, runTransaction } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';

/**
 * 학년 말 업무 인수인계서 작성 대상 제외 명단 (교무부장·인수인계 관리자가 지정)
 * - 원어민 교사, 베트남어 강사처럼 업무 담당은 있어도 인계서를 쓰지 않는 교원을 학년도별로 제외한다.
 * - 저장 위치: settings/handover_exclusions_{year} { entries: HandoverExclusion[] }
 * - 제외된 교원은 제출 현황 명렬표·작성 요청 팝업(웹·메신저)·통합 작성 요청의 업무 인계서 대상에서 빠진다.
 *   (비품 인계서 대상에는 영향 없음)
 */

export interface HandoverExclusion {
  email: string;
  name: string;
  reason: string;
  byName: string;
  byEmail: string;
  at: string;
}

const lc = (e?: string | null) => (e || '').trim().toLowerCase();
const exclusionRef = (year: number) => doc(getDb(), 'settings', `handover_exclusions_${year}`);

export async function getHandoverExclusions(year: number): Promise<HandoverExclusion[]> {
  try {
    const snap = await getDoc(exclusionRef(year));
    const entries = (snap.exists() ? (snap.data().entries as HandoverExclusion[]) : []) || [];
    return entries.filter(e => lc(e.email)).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
  } catch (e) {
    console.warn('[handoverExclusion] 제외 명단 조회 실패:', e);
    return [];
  }
}

export async function getHandoverExcludedEmailSet(year: number): Promise<Set<string>> {
  const list = await getHandoverExclusions(year);
  return new Set(list.map(e => lc(e.email)));
}

export async function excludeFromHandover(
  year: number,
  target: { email: string; name: string },
  reason: string,
  actor: { email: string; name: string }
): Promise<void> {
  const email = lc(target.email);
  if (!email) throw new Error('제외할 교원을 확인할 수 없습니다.');
  const entry: HandoverExclusion = {
    email,
    name: target.name || email,
    reason: reason.trim() || '작성 대상 아님',
    byName: actor.name || '',
    byEmail: lc(actor.email),
    at: new Date().toISOString(),
  };
  await runTransaction(getDb(), async tx => {
    const snap = await tx.get(exclusionRef(year));
    const prev = ((snap.exists() ? snap.data().entries : []) || []) as HandoverExclusion[];
    const next = [...prev.filter(e => lc(e.email) !== email), entry];
    tx.set(exclusionRef(year), { year, entries: next, updatedAt: entry.at }, { merge: true });
  });
}

export async function includeInHandover(year: number, email: string): Promise<void> {
  const key = lc(email);
  await runTransaction(getDb(), async tx => {
    const snap = await tx.get(exclusionRef(year));
    if (!snap.exists()) return;
    const prev = (snap.data().entries || []) as HandoverExclusion[];
    tx.set(
      exclusionRef(year),
      { entries: prev.filter(e => lc(e.email) !== key), updatedAt: new Date().toISOString() },
      { merge: true }
    );
  });
}
