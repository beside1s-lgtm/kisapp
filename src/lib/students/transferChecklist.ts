import { addDays, format, parseISO } from 'date-fns';
import type { TransferType } from '@/lib/services/studentTransferService';

/**
 * 담임 전출 처리 체크리스트 (전출 및 면제 안내 2026, 교무기획부).
 * 완료 여부는 master_students.transferChecklist.{key} 에 저장한다.
 */
export interface TransferChecklistItem {
  key: string;
  title: string;
  detail: string;
  /** 제목에서 붉은색으로 강조할 부분 */
  emphasis?: string;
  /** 이 유형에서만 표시 (없으면 모든 유형) */
  onlyFor?: TransferType[];
}

/** 단계 기한 종류 — formDue: 예정일 7일 전(원서), handoverDue: 확정일(없으면 예정일) 3일 전(인계) */
export type TransferStepDue = 'formDue' | 'handoverDue';

export interface TransferChecklistGroup {
  title: string;
  /** 이 단계에서 무엇을 하는지 한 줄 안내 */
  guide: string;
  /** 단계 기한 */
  due?: TransferStepDue;
  /** 전출한 뒤에 하는 단계 ([준비 완료] 조건에서 제외) */
  afterTransfer?: boolean;
  items: TransferChecklistItem[];
}

export const TRANSFER_CHECKLIST: TransferChecklistGroup[] = [
  {
    title: '원서',
    guide: '학부모와 함께 원서를 쓰고, 행정실·도서실 확인을 받아 오게 합니다.',
    due: 'formDue',
    items: [
      {
        key: 'notice',
        title: '학부모에게 처리 조건 안내',
        detail: '미납 도서·수업료 미납이 있으면 전출 처리가 되지 않음을 알린다. 방학 중에는 처리가 어려우니 방학 전에 알려 달라고 안내한다.',
      },
      {
        key: 'form',
        title: '학부모와 전출/면제 원서 작성',
        detail: '전출 7일 전까지 학부모가 학교에 방문해 담임과 함께 작성한다.',
      },
      {
        key: 'formSign',
        title: '원서 담임란 결재',
        detail: '담임 확인란에 결재한다. 전출확정일은 기입하지 않는다.',
      },
      {
        key: 'formClearance',
        title: '행정실·도서실 확인 받은 원서 받기',
        detail: '학부모가 행정실(수업료)·도서실(미납 도서)을 거쳐 확인을 받아 오면 원서를 받는다.',
      },
    ],
  },
  {
    title: '생활기록부',
    guide: '전출하는 날까지 출석을 입력하고, 모든 내용을 마친 뒤 출력합니다.',
    due: 'handoverDue',
    items: [
      {
        key: 'recordInput',
        title: '생활기록부 모든 내용 입력',
        detail: '인적사항·출결·창체 등. 출석은 전출하는 날까지 입력한다. 해외 간 전출은 전출일과 전입일 차이 3일까지 인정(수업일수에서 제외)하고, 넘으면 미인정 결석 처리한다.',
      },
      {
        key: 'recordSubjects',
        title: '교과학습발달상황 입력',
        detail: '성적 중간통지 이후 전출이면 모든 교과를 입력한다. 영어·베트남어 등은 교과 담당 교사에게 입력을 요청한다.',
      },
      {
        key: 'recordPrint',
        title: '생활기록부 단면 출력',
        detail: '학부모 신청 부수 +1부를 출력한다. (예: 2부 신청 → 3부)',
      },
    ],
  },
  {
    title: '건강기록부',
    guide: '보건교사가 출력한 건강기록부(학부모 신청 부수 +1부)를 보건실에서 받아 오고, 5·6학년은 PAPS 기록을 함께 챙깁니다.',
    due: 'handoverDue',
    items: [
      {
        key: 'healthRecord',
        title: '보건실에서 건강기록부 출력물 받기',
        detail: '전출 신청과 함께 보건교사에게 출력 요청이 갔다. 개인정보 보호를 위해 파일은 주고받지 않는다. 보건교사가 학부모 신청 부수 +1부를 출력하고 [출력 완료]를 누르면 메신저 알림이 오니, 보건실에 가서 출력물을 받아 온다. 본교는 보건 부분 NEIS를 사용하지 않는다. 5·6학년은 PAPS(학생건강체력평가) 기록도 아래에서 엑셀로 받아 함께 인계한다. 기록이 모자라면 체육 담당에게 확인 요청이 자동으로 간다. (1~4학년은 PAPS 기록을 보내지 않는다)',
      },
    ],
  },
  {
    title: '인계·안내',
    guide: '출력한 종이 서류를 학적 담당자에게 직접 넘기고 학부모에게 마지막 안내를 합니다. 끝나면 아래 [준비 완료 보내기]를 누릅니다.',
    due: 'handoverDue',
    items: [
      {
        key: 'handover',
        title: '학적 담당자에게 원서·생기부·건기부 종이로 출력해 인계',
        emphasis: '종이로 출력',
        detail: '확정일 3일 전까지 원서·생활기록부·건강기록부를 담임이 직접 출력해 종이 문서로 한 번에 제출한다. 파일(메신저·메일)로 보내지 않는다.',
      },
      {
        key: 'neisGuide',
        title: '학부모에게 NEIS 송부 요청·건강기록부 제출 안내',
        detail: '전입 학교에 "호치민시한국국제학교로 나이스(NEIS) 송부 요청을 해 주세요"라고 말하도록 안내한다. 건강기록부는 학부모가 전입 학교에 직접 제출한다.',
        onlyFor: ['transfer'],
      },
    ],
  },
  {
    title: '전출 후',
    guide: '전출한 뒤 NEIS에 학적이 남아 있지 않은지 확인합니다.',
    afterTransfer: true,
    items: [
      {
        key: 'neisCheck',
        title: 'NEIS 학적 남아 있는지 확인',
        detail: '전출 후 수시로 생활기록부를 확인해 학적이 남아 있으면 학적 담당자에게 알린다. 전출일로부터 90일이 지나도 송부 요청이 없으면 [면제] 처리된다.',
        onlyFor: ['transfer'],
      },
    ],
  },
];

/** 유형에 맞는 그룹·항목만 (빈 그룹 제외) */
export function getTransferChecklist(type?: TransferType | null): TransferChecklistGroup[] {
  const t = type || 'transfer';
  return TRANSFER_CHECKLIST.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.onlyFor || i.onlyFor.includes(t)),
  })).filter((g) => g.items.length > 0);
}

/** 완료 수 / 전체 수 */
export function getTransferChecklistProgress(
  type: TransferType | null | undefined,
  checked: Record<string, boolean> | null | undefined
): { done: number; total: number } {
  const items = getTransferChecklist(type).flatMap((g) => g.items);
  return { done: items.filter((i) => checked?.[i.key] === true).length, total: items.length };
}

/** [준비 완료]에 필요한 항목 (전출 후 단계 제외) 진행 */
export function getTransferReadyProgress(
  type: TransferType | null | undefined,
  checked: Record<string, boolean> | null | undefined
): { done: number; total: number; ready: boolean } {
  const items = getTransferChecklist(type)
    .filter((g) => !g.afterTransfer)
    .flatMap((g) => g.items);
  const done = items.filter((i) => checked?.[i.key] === true).length;
  return { done, total: items.length, ready: items.length > 0 && done === items.length };
}

const shift = (ymd: string | null | undefined, days: number): string => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return '';
  return format(addDays(parseISO(ymd), days), 'yyyy-MM-dd');
};

/** 단계별 기한 (원서: 예정일 7일 전, 인계: 확정일(없으면 예정일) 3일 전) */
export function getTransferStepDueDates(student: {
  transferPlannedDate?: string | null;
  transferConfirmedDate?: string | null;
}): Record<TransferStepDue, string> {
  return {
    formDue: shift(student.transferPlannedDate, -7),
    handoverDue: shift(student.transferConfirmedDate || student.transferPlannedDate, -3),
  };
}
