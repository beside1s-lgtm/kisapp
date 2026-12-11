/**
 * 물품 검수조서(검사검수) 데이터 모델
 * - 전자결재 approvals 문서(docType: 'inspection')의 inspectionData 필드로 저장된다.
 * - 결재선: 검수자(기안자 본인) → 입회자(조직도 교감 1명)
 * - 출력: 검수조서 / 영수증 등 지출 증빙서 / 검수 사진(있을 때만) 3장
 */

/** 납품처와 납품일 (여러 곳에서 산 경우 행을 늘린다) */
export interface InspectionVendor {
  id: string;
  name: string;
  deliveryDate: string; // yyyy-MM-dd
}

/** 검수 내역 품목 */
export interface InspectionItem {
  id: string;
  name: string; // 품명
  model?: string; // 모델명·규격
  unit?: string; // 단위
  contractQty: number; // 계약 수량
  inspectedQty: number; // 검수 수량
  unitPrice?: number; // 개당 단가 (VND) — 없으면 예전 문서(금액 직접 입력)
  amount: number; // 금액 = 단가 × 계약 수량 (VND, 정수, 세전)
}

/** 업로드한 사진 (Firebase Storage 다운로드 URL) */
export interface InspectionPhoto {
  id: string;
  url: string;
  storagePath?: string;
  itemId?: string; // 검수 사진: 어느 품목 사진인지
}

/** 영수증 서식 하단 결제 내역 (카드종류 / 카드 명의자(입금자) / 사용액) */
export interface InspectionPayment {
  id: string;
  method: string; // 카드종류 (학교카드 / 개인카드(현금 등))
  holder: string; // 카드 명의자(입금자)
  amount: number; // 사용액 (VND)
}

/** 영수증 첨부 방식: 사진 올리기 / 빈칸(출력 후 직접 붙이기) */
export type InspectionReceiptMode = 'photo' | 'blank';

export interface InspectionData {
  projectName: string; // 사업명
  vendors: InspectionVendor[];
  inspectionDate: string; // 검수일 yyyy-MM-dd
  inspectorPosition: string; // 검수자 직책 (기본: 교사)
  items: InspectionItem[];
  taxEnabled?: boolean; // 세금 적용
  taxRate?: number; // 적용 세율(%) 예: 8
  totalAmount: number; // 최종 금액 (세금 포함)
  photos: InspectionPhoto[]; // 검수 사진
  receiptMode: InspectionReceiptMode;
  receiptPhotos: InspectionPhoto[];
  payments: InspectionPayment[];
  witnessName: string; // 입회자(교감) 성명
  witnessEmail: string;
  witnessPosition: string; // 입회자 직책 (교감)
}
