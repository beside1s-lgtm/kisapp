/**
 * 물품 검수조서 순수 규칙 (UI·Firestore 의존 없음)
 * - 행정3실 「예산 집행 안내」: 물품 품목당 구매 금액 2백만동 이상이면 검수 사진 첨부
 * - 예산 집행은 베트남 동화(VND)로만 지급 → 금액은 정수(동)
 */
import type {
  InspectionData,
  InspectionItem,
  InspectionPayment,
  InspectionVendor,
} from '@/lib/types/inspection';

/** 품목 금액(합계)이 이 금액 이상이면 검수 사진 필수 */
export const PHOTO_REQUIRED_AMOUNT = 2_000_000;
/** 검수 사진은 한 장(A4 1쪽)에 모아 출력 — 최대 장수 */
export const MAX_INSPECTION_PHOTOS = 12;
/** 영수증 사진 최대 장수 (영수증 서식 1쪽) */
export const MAX_RECEIPT_PHOTOS = 6;
/** 사진 1장 최대 용량(MB) — 올린 뒤 자동으로 줄여 저장 */
export const MAX_PHOTO_MB = 20;
export const PHOTO_LIMIT_HINT = `사진 1장 ${MAX_PHOTO_MB}MB까지 (JPG·PNG, 자동으로 줄여 올림)`;

export const PAYMENT_METHODS = ['학교카드', '개인카드(현금 등)'] as const;
export const UNIT_SUGGESTIONS = ['개', 'EA', 'SET', '박스', '권', '대', 'ream', '세트', '장', '팩'];

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function emptyVendor(deliveryDate = ''): InspectionVendor {
  return { id: newId(), name: '', deliveryDate };
}

export function emptyItem(): InspectionItem {
  return { id: newId(), name: '', model: '', unit: '개', contractQty: 1, inspectedQty: 1, unitPrice: 0, amount: 0 };
}

export function emptyPayment(holder = '', amount = 0): InspectionPayment {
  return { id: newId(), method: PAYMENT_METHODS[1], holder, amount };
}

/** 1234567 → "1,234,567" */
export function formatVnd(n: number | undefined | null): string {
  const v = Number(n);
  if (!Number.isFinite(v) || v === 0) return v === 0 ? '0' : '';
  return Math.round(v).toLocaleString('en-US');
}

/** "1,234,567동" 같은 입력 → 1234567 (숫자 외 문자 제거, NaN 방지) */
export function parseAmount(raw: string): number {
  const digits = String(raw ?? '').replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const v = Number(digits);
  return Number.isFinite(v) ? v : 0;
}

export function parseQty(raw: string): number {
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '');
  const v = Number(cleaned);
  return Number.isFinite(v) && v >= 0 ? v : 0;
}

/** 세율 입력 "8", "5.5%" → 8, 5.5 (0~100) */
export function parseRate(raw: string): number {
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '');
  const v = Number(cleaned);
  return Number.isFinite(v) && v >= 0 ? Math.min(v, 100) : 0;
}

/** 품목 금액 = 단가 × 계약 수량 (동 단위 반올림) */
export function itemAmount(unitPrice: number | undefined, qty: number | undefined): number {
  const v = (Number(unitPrice) || 0) * (Number(qty) || 0);
  return Number.isFinite(v) ? Math.round(v) : 0;
}

/** 화면에 보일 단가 — 예전 문서(단가 없음)는 금액 ÷ 수량으로 보여 준다 */
export function displayUnitPrice(item: Pick<InspectionItem, 'unitPrice' | 'amount' | 'contractQty'>): number {
  if (item.unitPrice !== undefined && item.unitPrice !== null) return Number(item.unitPrice) || 0;
  const q = Number(item.contractQty) || 0;
  return q > 0 ? Math.round((Number(item.amount) || 0) / q) : 0;
}

/** 공급가액(품목 합계) · 세금 · 최종 금액 */
export function computeInvoice(data: Pick<InspectionData, 'items' | 'taxEnabled' | 'taxRate'>) {
  const supply = computeTotals(data.items || []).amount;
  const rate = data.taxEnabled ? Number(data.taxRate) || 0 : 0;
  const tax = rate > 0 ? Math.round((supply * rate) / 100) : 0;
  return { supply, taxEnabled: !!data.taxEnabled && rate > 0, rate, tax, grand: supply + tax };
}

/** 8 → "8", 5.5 → "5.5" */
export function formatRate(rate: number | undefined): string {
  const v = Number(rate) || 0;
  return String(Math.round(v * 100) / 100);
}

/**
 * 영수증 사용액 자동 맞춤 — 사용액 합계는 항상 검수 최종 금액(세금 포함)과 같아야 한다.
 * 결제 1건: 최종 금액 그대로. 여러 건: 마지막 결제 = 최종 금액 − 앞 결제들 합.
 */
export function syncPaymentAmounts(payments: InspectionPayment[], grand: number): InspectionPayment[] {
  if (payments.length === 0) return payments;
  const others = payments.slice(0, -1).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const lastAmount = Math.max(0, grand - others);
  const last = payments[payments.length - 1];
  if (last.amount === lastAmount) return payments;
  return [...payments.slice(0, -1), { ...last, amount: lastAmount }];
}

export function requiresPhoto(item: Pick<InspectionItem, 'amount'>): boolean {
  return Number(item.amount) >= PHOTO_REQUIRED_AMOUNT;
}

export function computeTotals(items: InspectionItem[]) {
  return items.reduce(
    (acc, it) => {
      acc.contractQty += Number(it.contractQty) || 0;
      acc.inspectedQty += Number(it.inspectedQty) || 0;
      acc.amount += Number(it.amount) || 0;
      return acc;
    },
    { contractQty: 0, inspectedQty: 0, amount: 0 }
  );
}

/** "2026-12-04" → "2026년 12월 4일" */
export function formatKoreanDate(ymd: string | undefined | null): string {
  const m = String(ymd || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '';
  return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`;
}

/** 서식처럼 한글 이름 글자 사이를 띄운다: "강지욱" → "강 지 욱" */
export function spacedName(name: string | undefined | null): string {
  const n = String(name || '').trim();
  if (/^[가-힣]{2,4}$/.test(n)) return n.split('').join(' ');
  return n;
}

/** 사진 장수에 맞춰 A4 1쪽 격자(열·행)를 정한다 */
export function photoGridLayout(count: number): { cols: number; rows: number } {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 1, rows: 2 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 2, rows: 3 };
  if (count <= 9) return { cols: 3, rows: 3 };
  return { cols: 3, rows: Math.ceil(count / 3) };
}

/** 영수증 사진 배치 (영수증은 대개 세로형) */
export function receiptGridLayout(count: number): { cols: number; rows: number } {
  // 휴대폰 주문내역 캡처(세로형)는 한 줄에 나란히 — 4장까지 1줄, 5~6장은 3열 2줄
  if (count <= 4) return { cols: Math.max(1, count), rows: 1 };
  return { cols: 3, rows: 2 };
}

export type InspectionErrors = Record<string, string>;

/**
 * 제출 전 검증. 오류 키는 입력칸 id(`insp-${key}`)와 1:1로 맞춰 첫 오류 칸으로 포커스를 옮긴다.
 * 순서가 화면 위→아래 순서가 되도록 삽입한다.
 */
export function validateInspection(
  data: InspectionData,
  ctx: { hasSignature: boolean; hasWitness: boolean }
): InspectionErrors {
  const errors: InspectionErrors = {};

  if (!data.projectName.trim()) errors.projectName = '사업명을 입력해 주세요.';

  data.vendors.forEach((v) => {
    if (!v.name.trim()) errors[`vendor-${v.id}-name`] = '납품처를 입력해 주세요.';
    if (!v.deliveryDate) errors[`vendor-${v.id}-date`] = '납품일을 선택해 주세요.';
  });

  if (!data.inspectionDate) {
    errors.inspectionDate = '검수일을 선택해 주세요.';
  } else {
    const lastDelivery = data.vendors
      .map((v) => v.deliveryDate)
      .filter(Boolean)
      .sort()
      .pop();
    if (lastDelivery && data.inspectionDate < lastDelivery) {
      errors.inspectionDate = `검수일은 납품일(${lastDelivery}) 이후여야 합니다.`;
    }
  }

  if (data.items.length === 0) errors.items = '품목을 1개 이상 입력해 주세요.';
  data.items.forEach((it) => {
    if (!it.name.trim()) errors[`item-${it.id}-name`] = '품명을 입력해 주세요.';
    if (!(Number(it.contractQty) > 0)) errors[`item-${it.id}-qty`] = '계약 수량을 입력해 주세요.';
    if (!(Number(it.amount) > 0)) errors[`item-${it.id}-price`] = '단가를 입력해 주세요.';
    if (requiresPhoto(it) && !data.photos.some((p) => p.itemId === it.id)) {
      errors[`item-${it.id}-photo`] = '200만동 이상 품목은 검수 사진이 필요합니다.';
    }
  });

  if (data.taxEnabled && !(Number(data.taxRate) > 0)) errors.taxRate = '적용 세율(%)을 입력해 주세요.';

  if (data.receiptMode === 'photo' && data.receiptPhotos.length === 0) {
    errors.receiptPhotos = '영수증 사진을 올리거나 [빈칸]을 선택해 주세요.';
  }
  const grand = computeInvoice(data).grand;
  const paySum = data.payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  data.payments.forEach((p, i) => {
    const isLast = i === data.payments.length - 1;
    if (!p.holder.trim()) errors[`payment-${p.id}-holder`] = '명의자(입금자)를 입력해 주세요.';
    if (!(Number(p.amount) > 0)) {
      errors[`payment-${p.id}-amount`] =
        isLast && data.payments.length > 1 ? '앞 결제 사용액 합이 최종 금액보다 크거나 같습니다.' : '사용액을 입력해 주세요.';
    }
  });
  if (data.payments.length > 0 && paySum !== grand && !Object.keys(errors).some((k) => k.startsWith('payment-'))) {
    const last = data.payments[data.payments.length - 1];
    errors[`payment-${last.id}-amount`] = `사용액 합계가 최종 금액(${formatVnd(grand)}동)과 다릅니다.`;
  }

  if (!ctx.hasWitness) errors.witness = '조직도에 교감이 지정되어 있지 않습니다. 시스템 설정 담당자에게 문의해 주세요.';
  if (!ctx.hasSignature) errors.signature = '내 서명이 등록되어 있지 않습니다. 서명을 먼저 등록해 주세요.';

  return errors;
}
