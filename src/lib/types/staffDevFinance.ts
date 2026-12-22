/**
 * 연수/자기계발 모임의 돈 관리 모델
 * - 활동비(학교 예산): staff_development/{groupId}/budget_expenses — 배정 총액(StaffDevGroup.budget)에서 차감
 * - 회비(회원 납부금): staff_development/{groupId}/dues_rounds · dues_entries — 활동비와 완전히 분리
 */
import type { InspectionPhoto } from '@/lib/types/inspection';
import type { StaffDevCurrency } from '@/lib/types/staffDevelopment';

/** 연결된 전자결재 검수조서 */
export interface StaffDevInspectionLink {
  docId: string;
  docNo?: string;
  /** 검수조서 최종 금액 (동) */
  amountVnd: number;
  /** 원화 활동비일 때 적용한 환율 (1원 = n동) */
  rate?: number;
}

/** 활동비 사용 1건 — 영수증과 검수조서를 한 건으로 묶어 두 번 차감되지 않게 한다 */
export interface StaffDevExpense {
  id: string;
  /** receipt: 영수증으로 등록, inspection: 검수조서로 바로 등록 */
  origin: 'receipt' | 'inspection';
  /** yyyy-MM-dd */
  date: string;
  title: string;
  vendor?: string;
  /** 차감액 (활동비 통화) */
  amount: number;
  currency: StaffDevCurrency;
  photos: InspectionPhoto[];
  memo?: string;
  inspection?: StaffDevInspectionLink | null;
  createdBy: string;
  createdByName: string;
  createdAt: number;
  updatedAt: number;
}

export type StaffDevDuesStatus = 'unpaid' | 'paid' | 'exempt';

export interface StaffDevDuesPayer {
  email: string;
  name: string;
  status: StaffDevDuesStatus;
  /** 납부 확인일 yyyy-MM-dd */
  paidAt?: string;
}

/** 회비 통장 QR */
export interface StaffDevPayQr {
  /** 베트남 계좌이체 QR에서 읽은 계좌 — 금액이 든 QR을 만들 수 있다 */
  vietqr?: { bin: string; accountNo: string; merchant: string };
  /** 그 밖의 QR — 올린 사진을 그대로 보여 준다 */
  image?: InspectionPhoto;
}

/** 회비 걷기 1회 (예: 2학기 회비) */
export interface StaffDevDuesRound {
  id: string;
  title: string;
  /** 1인당 회비 */
  amount: number;
  currency: StaffDevCurrency;
  dueDate?: string;
  /** 입금 계좌·납부 방법 */
  account?: string;
  payQr?: StaffDevPayQr | null;
  note?: string;
  payers: StaffDevDuesPayer[];
  createdBy: string;
  createdAt: number;
  lastNoticeAt?: number;
  lastRemindAt?: number;
  remindCount?: number;
}

/** 회비 장부 — 사용(expense)과 회비 외 수입(income: 이월금·찬조금 등) */
export interface StaffDevDuesEntry {
  id: string;
  type: 'expense' | 'income';
  date: string;
  title: string;
  vendor?: string;
  amount: number;
  currency: StaffDevCurrency;
  photos: InspectionPhoto[];
  memo?: string;
  createdBy: string;
  createdByName: string;
  createdAt: number;
  updatedAt: number;
}
