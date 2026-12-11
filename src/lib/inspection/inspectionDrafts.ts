/**
 * 물품 검수조서 임시 저장본 — 이 기기 브라우저(localStorage)에 사용자별 목록으로 보관한다.
 * 사진은 이미 Storage에 올린 주소만 들어 있으므로 다른 기기에서 열어도 사진은 보인다(저장본 자체는 기기별).
 */
import type { InspectionData } from '@/lib/types/inspection';
import { newId } from './inspectionRules';

export interface InspectionDraft {
  id: string;
  savedAt: string; // ISO
  data: InspectionData;
}

const key = (uid: string) => `kis_inspection_drafts:${uid}`;
const LEGACY_KEY = (uid: string) => `kis_inspection_draft:${uid}`;

export function listInspectionDrafts(uid: string): InspectionDraft[] {
  if (!uid || typeof window === 'undefined') return [];
  try {
    const list: InspectionDraft[] = JSON.parse(localStorage.getItem(key(uid)) || '[]');
    // 예전 단일 저장본이 남아 있으면 목록으로 옮긴다
    const legacy = localStorage.getItem(LEGACY_KEY(uid));
    if (legacy) {
      const old = JSON.parse(legacy);
      if (old?.data?.items) list.push({ id: newId(), savedAt: old.savedAt || new Date().toISOString(), data: old.data });
      localStorage.removeItem(LEGACY_KEY(uid));
      localStorage.setItem(key(uid), JSON.stringify(list));
    }
    return list.filter((d) => d?.data?.items).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
}

/** 저장(같은 id가 있으면 덮어쓰기) → 저장본 id 반환 */
export function saveInspectionDraft(uid: string, data: InspectionData, draftId?: string | null): string {
  const list = listInspectionDrafts(uid);
  const id = draftId || newId();
  const entry: InspectionDraft = { id, savedAt: new Date().toISOString(), data };
  const next = [entry, ...list.filter((d) => d.id !== id)];
  localStorage.setItem(key(uid), JSON.stringify(next));
  return id;
}

export function deleteInspectionDraft(uid: string, draftId: string) {
  try {
    const next = listInspectionDrafts(uid).filter((d) => d.id !== draftId);
    localStorage.setItem(key(uid), JSON.stringify(next));
  } catch {}
}
