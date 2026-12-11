/**
 * 물품 검수조서(검사검수) 서비스
 * - 전자결재 approvals 컬렉션에 docType 'inspection' 문서로 상신한다 (결재선: 교감 1명, 입회자).
 * - 사진·영수증은 축소 압축 후 Firebase Storage(inspection/{uid}/)에 올리고 URL만 저장한다 (Firestore 1MB 한도 방지).
 */
import { collection, doc, getDoc, onSnapshot, query, setDoc, Timestamp, where } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { getDb, storage } from '@/lib/firebase';
import { createDocument } from '@/lib/services/documentService';
import { getOrgStructure } from '@/lib/services/settingsService';
import { getUserProfileByEmail } from '@/lib/services/userService';
import type { ApprovalDoc, ApprovalDocPayload, UserProfile } from '@/lib/types';
import type { InspectionData, InspectionPhoto } from '@/lib/types/inspection';
import { computeInvoice, displayUnitPrice, formatRate, formatVnd, MAX_PHOTO_MB, newId } from '@/lib/inspection/inspectionRules';

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('사진을 열 수 없습니다. JPG·PNG 사진으로 다시 올려 주세요.'));
    };
    img.src = url;
  });
}

/** 긴 변 1600px, JPEG 82%로 축소 (휴대폰 원본 5~10MB → 300~500KB) */
async function compressToJpeg(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('사진 파일만 올릴 수 있습니다.');
  if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
    throw new Error(`${file.name} — ${(file.size / 1024 / 1024).toFixed(0)}MB. 사진 1장은 ${MAX_PHOTO_MB}MB까지 올릴 수 있습니다.`);
  }
  const img = await loadImage(file).catch(() => {
    throw new Error(`${file.name} — 열 수 없는 사진입니다. JPG·PNG로 저장해 다시 올려 주세요.`);
  });
  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('이 브라우저에서는 사진을 처리할 수 없습니다.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('사진 변환에 실패했습니다.'))), 'image/jpeg', JPEG_QUALITY)
  );
}

export async function uploadInspectionImage(
  file: File,
  uid: string,
  kind: 'photo' | 'receipt',
  itemId?: string
): Promise<InspectionPhoto> {
  const blob = await compressToJpeg(file);
  const id = newId();
  const storagePath = `inspection/${uid || 'unknown'}/${kind}_${id}.jpg`;
  const fileRef = ref(storage, storagePath);
  await uploadBytes(fileRef, blob, { contentType: 'image/jpeg' });
  const url = await getDownloadURL(fileRef);
  return { id, url, storagePath, ...(itemId ? { itemId } : {}) };
}

/** 자주 쓰는 입금자(카드종류 + 명의자·계좌) — users/{email}.inspectionPayees 에 보관해 어느 기기에서나 불러온다 */
export interface InspectionPayee {
  method: string;
  holder: string;
}

const payeeKey = (p: InspectionPayee) => p.holder.trim().replace(/\s+/g, ' ').toLowerCase();
export const samePayee = (a: InspectionPayee, b: InspectionPayee) => payeeKey(a) === payeeKey(b);

export async function getInspectionPayees(email: string): Promise<InspectionPayee[]> {
  if (!email) return [];
  const snap = await getDoc(doc(collection(getDb(), 'users'), email.toLowerCase()));
  const list = snap.exists() ? (snap.data() as any).inspectionPayees : null;
  return Array.isArray(list)
    ? list.filter((p: any) => p && typeof p.holder === 'string' && p.holder.trim()).map((p: any) => ({ method: String(p.method || ''), holder: p.holder }))
    : [];
}

export async function saveInspectionPayees(email: string, payees: InspectionPayee[]): Promise<void> {
  if (!email) return;
  const clean = payees.map((p) => ({ method: p.method || '', holder: p.holder.trim() })).filter((p) => p.holder);
  await setDoc(doc(collection(getDb(), 'users'), email.toLowerCase()), { inspectionPayees: clean }, { merge: true });
}

/** 입회자(교감) — 조직도에 지정된 1명 */
export async function getInspectionWitness(): Promise<{ email: string; name: string } | null> {
  const org = await getOrgStructure().catch(() => null);
  const email = org?.vicePrincipal?.trim().toLowerCase();
  if (!email) return null;
  let name = org?.vicePrincipalName?.trim() || '';
  if (!name) {
    const p = await getUserProfileByEmail(email).catch(() => null);
    name = p?.name?.trim() || '';
  }
  return { email, name: name || '교감' };
}

const escHtml = (v: unknown) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 결재 목록·메신저 요약용 본문 (출력물은 inspectionData로 따로 그린다) */
function buildContentHtml(data: InspectionData): string {
  const inv = computeInvoice(data);
  const rows = data.items
    .map((it) => `<li>${escHtml(it.name)} (${escHtml(it.contractQty)}${escHtml(it.unit)} × ${formatVnd(displayUnitPrice(it))}동) ${formatVnd(it.amount)}동</li>`)
    .join('');
  const taxLine = inv.taxEnabled
    ? `<p>공급가액: ${formatVnd(inv.supply)}동 · 세금(${formatRate(inv.rate)}%): ${formatVnd(inv.tax)}동</p>`
    : '';
  return `<p>사업명: ${escHtml(data.projectName)}</p><p>납품처: ${escHtml(data.vendors.map((v) => v.name).join(', '))}</p><p>검수일: ${escHtml(data.inspectionDate)}</p><ul>${rows}</ul>${taxLine}<p>${inv.taxEnabled ? '최종 금액' : '합계'}: ${formatVnd(inv.grand)}동</p>`;
}

export async function submitInspection(params: {
  data: InspectionData;
  profile: UserProfile;
  witness: { email: string; name: string };
}) {
  const { data, profile, witness } = params;
  const inspectionData: InspectionData = {
    ...data,
    taxEnabled: !!data.taxEnabled,
    taxRate: data.taxEnabled ? Number(data.taxRate) || 0 : 0,
    totalAmount: computeInvoice(data).grand,
    witnessEmail: witness.email,
    witnessName: witness.name,
    witnessPosition: data.witnessPosition || '교감',
  };
  const payload: ApprovalDocPayload = {
    title: `물품 검수조서 - ${data.projectName.trim()}`,
    content: buildContentHtml(inspectionData),
    docType: 'inspection',
    category: 'general',
    publishStatus: '비공개',
    inspectionData,
    approvers: [
      {
        name: witness.name,
        email: witness.email,
        role: '교감',
        type: 'final',
        status: 'pending',
      },
    ],
  };
  // createDocument는 학부모 서명(parentSignature)을 우선하므로, 검수자 서명은 교직원 서명으로 고정한다
  return createDocument(
    { ...payload, _overrideRequesterSignature: profile.signature || '' } as ApprovalDocPayload,
    profile.uid,
    profile
  );
}

const toIso = (v: any): string | null => {
  if (!v) return null;
  if (v instanceof Timestamp) return v.toDate().toISOString();
  if (typeof v?.toDate === 'function') return v.toDate().toISOString();
  if (typeof v === 'string') return v;
  return null;
};

/** 내가 작성한 검수조서 실시간 구독 (단일 조건 쿼리 후 메모리 필터·정렬 — 복합 인덱스 불필요) */
export function subscribeMyInspectionDocs(
  email: string,
  onChange: (docs: ApprovalDoc[]) => void,
  onError?: (e: Error) => void
): () => void {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    onChange([]);
    return () => {};
  }
  const q = query(collection(getDb(), 'approvals'), where('requesterEmail', '==', normalized));
  return onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs
        .map((d) => {
          const raw = d.data() as any;
          return {
            ...raw,
            id: d.id,
            createdAt: toIso(raw.createdAt),
            completedAt: toIso(raw.completedAt),
            updatedAt: toIso(raw.updatedAt),
          } as ApprovalDoc;
        })
        .filter((d) => d.docType === 'inspection')
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      onChange(docs);
    },
    (err) => onError?.(err)
  );
}
