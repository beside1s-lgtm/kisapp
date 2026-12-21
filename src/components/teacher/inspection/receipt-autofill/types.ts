import type { ParsedReceiptItem } from '@/lib/inspection/receiptParse';

export interface ReceiptDraftItem extends ParsedReceiptItem {
  id: string;
  /** 검수조서에 넣을지 */
  include: boolean;
}

/** 자동 작성 미리보기의 영수증 1장 */
export interface ReceiptDraft {
  id: string;
  file: File;
  previewUrl: string;
  hash: string;
  status: 'reading' | 'done' | 'failed';
  error?: string;
  rawText: string;
  vendorName: string;
  date: string;
  items: ReceiptDraftItem[];
  total: number;
  tax: number;
  taxId: string;
  /** 읽어 낸 형식: 일반 영수증 / 쇼핑몰 주문 화면 / 전자 부가세 계산서 */
  kind?: 'receipt' | 'order' | 'invoice';
  /** 중복 의심 사유 (같은 사진 / 같은 납품처·날짜·합계) */
  duplicateOf?: string;
  /** 반영하지 않음 */
  skip: boolean;
}

/** 검수조서에 반영할 결과 */
export interface ReceiptAutofillResult {
  receipts: ReceiptDraft[];
  /** 모든 영수증이 '품목 + 부가세 = 합계'로 맞을 때 추정한 세율(%) */
  taxRate?: number;
}
