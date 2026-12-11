import type { TransferType } from '@/lib/services/studentTransferService';

/**
 * 학적(전출) 담당자 체크리스트 — 「전출 & 면제 업무처리 절차 안내」(교무기획부) 5~7단계와 NEIS 처리 순서를 줄인 것.
 * 체크 값은 master_students.transferManagerChecklist.{key} 에 저장한다.
 */

export interface ManagerChecklistItem {
  key: string;
  title: string;
  detail: string;
  /** 복사해서 NEIS 에 붙여 넣을 문구 */
  copyText?: string;
}

export interface ManagerChecklistGroup {
  title: string;
  items: ManagerChecklistItem[];
  /** 단계 아래 참고 문구 */
  note?: string;
}

/** NEIS 전출 유의사항 문구 */
export const NEIS_TRANSFER_NOTE =
  '1. 보건 부분의 NEIS 미사용으로 학부모님께 드린 건강기록부 자료 및 PAPS 자료를 참고해 주시기 바랍니다. 2. 본교는 학교스포츠클럽을 운영하지 않습니다.';

const fmtDot = (ymd?: string | null) => (ymd && /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? `${ymd.replace(/-/g, '.')}.` : 'YYYY.MM.DD.');

export function getTransferManagerChecklist(
  type: TransferType | null | undefined,
  dates?: { planned?: string | null; confirmed?: string | null }
): ManagerChecklistGroup[] {
  const docs: ManagerChecklistGroup = {
    title: '서류 받기·확인',
    items: [
      {
        key: 'docsReceived',
        title: '담임에게 원서·생활기록부·건강기록부 종이 서류 받기',
        detail: '확정일 3일 전까지 받는다. 담임이 [준비 완료]를 보내면 서류가 갖춰진 것이다.',
      },
      {
        key: 'docsChecked',
        title: '서류와 NEIS 생활기록부 누락 확인',
        detail: '빠진 내용이 있으면 담임에게 수정을 요청한다. 원서의 전출확정일은 담당자가 기입한다(보통 전입일 하루 전).',
      },
      {
        key: 'certificate',
        title: '전학확인서 작성·직인',
        detail: '이상이 없으면 전학확인서를 작성하고 직인을 받는다.',
      },
    ],
  };
  const approval: ManagerChecklistGroup = {
    title: '결재·행정실 이관',
    items: [
      {
        key: 'approval',
        title: '서류를 하나로 철해 결재',
        detail: '원서·생활기록부·건강기록부를 하나로 철한다. 결재 라인: 교무부장 – 교감.',
      },
      {
        key: 'adminHandover',
        title: '행정실 이관',
        detail: '결재받은 원서를 복사해 원서 사본 1부를 초등 행정3실에 전달하고, 학부모 신청 서류·원서 사본·전학확인서를 행정실로 넘긴다. 학부모는 요청일 이후 행정3실에서 받는다(1부당 10,000동).',
      },
    ],
  };

  if ((type || 'transfer') === 'transfer') {
    return [
      docs,
      approval,
      {
        title: 'NEIS 전출 처리',
        items: [
          {
            key: 'neisNote',
            title: '전출 화면에서 학생 선택 → 유의사항 문구 입력',
            detail: '아래 문구를 복사해 붙여 넣는다. (경상남도 교육청 전출은 "학교폭력 가해학생 조치 사항 및 1~3호 미기재사항 없음." 추가)',
            copyText: NEIS_TRANSFER_NOTE,
          },
          {
            key: 'neisSend',
            title: '생활기록부 생성 → 모든 칸 체크 → [전출자료 보내기]',
            detail: `학적변동일자는 원서의 전출확정일${dates?.confirmed ? `(${dates.confirmed})` : ''}이다. 출석은 전출하는 날까지 입력한다. 불일치가 뜨면 담임에게 수정을 요청한 뒤 다시 보낸다.`,
          },
        ],
        note: '전입교에서 "학적반영"이 뜨면 [학적반영] 탭에서 상신(제목: 전출, 결재: 교무부장–교감–교장) 후 학적반영한다. 전출일로부터 90일이 지나도 송부 요청이 없으면 면제 처리한다.',
      },
    ];
  }

  return [
    docs,
    approval,
    {
      title: 'NEIS 면제 처리',
      items: [
        {
          key: 'neisExempt',
          title: '유예/면제 등록 → 승인요청',
          detail: '유예/면제관리 > 유예/면제등록 > 추가 > 학생 찾기 > 면제 > 변동사유(대부분 정당한 해외출국) > 특기사항 입력(아래 문구) > 저장 후 승인요청. 결재: 담당자–교무부장–교감–교장.',
          copyText: `${fmtDot(dates?.confirmed || dates?.planned)} 정당한 해외출국으로 인한 면제`,
        },
        {
          key: 'neisReflect',
          title: '결재 완료 후 [학적반영] 탭에서 학적반영',
          detail: '승인요청 결재가 끝나면 학적반영한다.',
        },
      ],
    },
  ];
}

export function getTransferManagerProgress(
  type: TransferType | null | undefined,
  checked: Record<string, boolean> | null | undefined
): { done: number; total: number } {
  const items = getTransferManagerChecklist(type).flatMap((g) => g.items);
  return { done: items.filter((i) => checked?.[i.key] === true).length, total: items.length };
}
