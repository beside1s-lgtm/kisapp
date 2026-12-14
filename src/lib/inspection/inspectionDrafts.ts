/**
 * 물품 검수조서 임시 저장본 — 서버(Firestore `inspection_drafts/{email}/items/{id}`)에 사용자별로 보관한다.
 * 어느 기기·브라우저에서 열어도 같은 목록이 보인다. 본인만 읽고 쓸 수 있다(firestore.rules).
 *
 * 예전 방식(이 기기 브라우저 localStorage)에 남은 저장본은 목록을 열 때 서버로 옮긴다.
 * 서버 저장이 실패하면(네트워크·권한) 이 기기에 임시로 보관하고, 다음 목록 조회 때 다시 서버로 옮긴다.
 */
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import type { InspectionData } from '@/lib/types/inspection';
import { newId } from './inspectionRules';

export interface InspectionDraft {
  id: string;
  savedAt: string; // ISO
  data: InspectionData;
}

const itemsCol = (email: string) => collection(getDb(), 'inspection_drafts', email.trim().toLowerCase(), 'items');

// ── 이 기기 보관분 (예전 저장본·서버 저장 실패분) ──
const localKey = (uid: string) => `kis_inspection_drafts:${uid}`;
const LEGACY_KEY = (uid: string) => `kis_inspection_draft:${uid}`;

function readLocal(uid: string): InspectionDraft[] {
  if (!uid || typeof window === 'undefined') return [];
  try {
    const list: InspectionDraft[] = JSON.parse(localStorage.getItem(localKey(uid)) || '[]');
    const legacy = localStorage.getItem(LEGACY_KEY(uid));
    if (legacy) {
      const old = JSON.parse(legacy);
      if (old?.data?.items) list.push({ id: newId(), savedAt: old.savedAt || new Date().toISOString(), data: old.data });
    }
    return list.filter((d) => d?.data?.items);
  } catch {
    return [];
  }
}

function writeLocal(uid: string, list: InspectionDraft[]) {
  if (!uid || typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LEGACY_KEY(uid));
    if (list.length > 0) localStorage.setItem(localKey(uid), JSON.stringify(list));
    else localStorage.removeItem(localKey(uid));
  } catch {}
}

/** Firestore는 undefined를 받지 않는다 — JSON 왕복으로 제거 */
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

async function putServer(email: string, draft: InspectionDraft) {
  await setDoc(doc(itemsCol(email), draft.id), clean({ savedAt: draft.savedAt, data: draft.data }));
}

/** 내 임시 저장본 목록 (최근 저장 순). 이 기기에 남은 저장본이 있으면 서버로 옮긴 뒤 함께 보여 준다. */
export async function listInspectionDrafts(email: string, uid: string): Promise<InspectionDraft[]> {
  if (!email) return [];
  const local = readLocal(uid);
  const stillLocal: InspectionDraft[] = [];
  for (const d of local) {
    try {
      await putServer(email, d);
    } catch {
      stillLocal.push(d);
    }
  }
  if (local.length > 0) writeLocal(uid, stillLocal);

  let server: InspectionDraft[] = [];
  try {
    const snap = await getDocs(itemsCol(email));
    server = snap.docs
      .map((s) => ({ id: s.id, savedAt: String(s.data().savedAt || ''), data: s.data().data as InspectionData }))
      .filter((d) => d.data?.items);
  } catch (e) {
    console.error('[inspectionDrafts] 서버 목록 조회 실패 — 이 기기 보관분만 표시:', e);
  }
  const ids = new Set(server.map((d) => d.id));
  return [...server, ...stillLocal.filter((d) => !ids.has(d.id))].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/**
 * 저장(같은 id가 있으면 덮어쓰기) → 저장본 id와 저장 위치 반환.
 * 서버 저장이 실패하면 이 기기에 보관한다(where: 'local').
 */
export async function saveInspectionDraft(
  email: string,
  uid: string,
  data: InspectionData,
  draftId?: string | null
): Promise<{ id: string; where: 'server' | 'local' }> {
  const draft: InspectionDraft = { id: draftId || newId(), savedAt: new Date().toISOString(), data };
  try {
    await putServer(email, draft);
    // 같은 저장본이 이 기기에 남아 있으면 정리
    const local = readLocal(uid);
    if (local.some((d) => d.id === draft.id)) writeLocal(uid, local.filter((d) => d.id !== draft.id));
    return { id: draft.id, where: 'server' };
  } catch (e) {
    console.error('[inspectionDrafts] 서버 저장 실패 — 이 기기에 보관:', e);
    const local = readLocal(uid).filter((d) => d.id !== draft.id);
    writeLocal(uid, [draft, ...local]);
    return { id: draft.id, where: 'local' };
  }
}

export async function deleteInspectionDraft(email: string, uid: string, draftId: string): Promise<void> {
  const local = readLocal(uid);
  if (local.some((d) => d.id === draftId)) writeLocal(uid, local.filter((d) => d.id !== draftId));
  if (email) await deleteDoc(doc(itemsCol(email), draftId));
}
