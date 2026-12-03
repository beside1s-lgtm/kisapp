export type AbsenceTypeKey = '병결' | '미인정' | '기타' | '출석인정';

export interface AbsenceSubGuidance {
  category: string;
  items: { label: string; docs: string }[];
}

export interface AbsenceTypeGuidance {
  label: string;
  summary: string;
  requiresEvidence: boolean;
  evidenceTitle: string;
  evidenceHint: string;
  reasonPlaceholder: string;
  subCategories: AbsenceSubGuidance[];
}

export const ABSENCE_TYPE_GUIDANCE: Record<AbsenceTypeKey, AbsenceTypeGuidance> = {
  미인정: {
    label: '미인정',
    summary: '무단 결석 등 정당한 사유가 없는 결석 (증빙서류 없음)',
    requiresEvidence: false,
    evidenceTitle: '증빙서류 없음',
    evidenceHint: '미인정 결석은 별도의 증빙서류를 첨부하지 않습니다.',
    reasonPlaceholder: '미인정 결석 사유 및 경위를 입력해 주세요.',
    subCategories: [],
  },
  병결: {
    label: '병결',
    summary: '법정 감염병이 아닌 일반 질병·부상으로 인한 결석',
    requiresEvidence: true,
    evidenceTitle: '증빙서류 (소견서·진단서·병원 영수증·약봉투 중 1부)',
    evidenceHint:
      '법정 감염병이 아닌 질병 결석 시 의사 소견서, 진단서, 병원 영수증, 약봉투 중 1부를 첨부해 주세요. (미첨부 시 추후 제출 가능)',
    reasonPlaceholder: '질병명 및 증상을 입력해 주세요.',
    subCategories: [],
  },
  기타: {
    label: '기타결',
    summary: '부모·가족 봉양/가사 조력, 부득이한 집안 사정, 학교장 인정 사유',
    requiresEvidence: true,
    evidenceTitle: '증빙서류 (사유별 객관적 증명 서류 첨부)',
    evidenceHint: '결석계와 함께 아래 사유별 객관적 증빙서류를 첨부해 주세요.',
    reasonPlaceholder: '기타 결석 사유를 자세히 입력해 주세요 (예: 이사, 가족 병간호, 생리통, 공적기관 출석 등)',
    subCategories: [
      {
        category: '1) 부모·가족 봉양 및 가사 조력',
        items: [
          {
            label: '조부모·부모 병간호',
            docs: '가족의 입원확인서 또는 진단서(소견서) + 가족관계증명서(또는 주민등록등본)',
          },
          {
            label: '가족의 위급한 상황',
            docs: '응급실 진료확인서 또는 사고사실확인원 + 가족관계증명서',
          },
        ],
      },
      {
        category: '2) 부득이한 집안 사정',
        items: [
          {
            label: '이사',
            docs: '이사 날짜 명시된 매매(전·월세) 계약서, 이삿짐센터 계약서(영수증), 또는 주소 변경 기재 주민등록등(초)본 중 1부',
          },
          {
            label: '가정 내 긴급 사유 (화재·수해 등)',
            docs: '관할 기관(소방서·주민센터) 발급 화재증명원 또는 피해사실확인서',
          },
        ],
      },
      {
        category: '3) 기타 학교장이 인정하는 사유',
        items: [
          {
            label: '여학생 생리통',
            docs: '학부모 의견서(보호자 확인서) 또는 학교 규정에 따른 진료확인서/처방전',
          },
          {
            label: '공적 기관 출석',
            docs: '법원·경찰서 등 출석요구서, 소환장 또는 출석확인서',
          },
          {
            label: '귀국 및 전학 절차',
            docs: '출입국사실증명서(또는 여권 입국 도장 사본) 및 전학 관련 서류',
          },
        ],
      },
    ],
  },
  출석인정: {
    label: '출석인정',
    summary: '경조사, 법정감염병·예방접종, 천재지변·공적의무, 학교 대표 활동 등',
    requiresEvidence: true,
    evidenceTitle: '증빙서류 (사유별 공문서·진단서·증명서 등 첨부)',
    evidenceHint:
      '※ 교외체험학습은 별도 [교외체험학습 신청서]를 이용해 주세요. 아래 사유별 필수 증빙서류를 첨부해 주세요.',
    reasonPlaceholder: '출석인정 사유를 자세히 입력해 주세요 (예: 외조부모상, 독감 등 법정감염병, 예방접종, 대회 참가 등)',
    subCategories: [
      {
        category: '1) 경조사 (교육부 지침 인정 일수)',
        items: [
          { label: '결혼 (형제·자매·부·모)', docs: '청첩장 + 가족관계증명서(또는 주민등록등본)' },
          { label: '사망 (부모·조부모·외조부모·형제자매 등)', docs: '사망진단서(또는 부고장·장례식장 확인서) + 가족관계증명서' },
          { label: '출산 (형제·자매 및 배우자)', docs: '출생증명서 + 가족관계증명서' },
        ],
      },
      {
        category: '2) 법정감염병 및 예방접종',
        items: [
          {
            label: '법정감염병 (수두·독감·코로나19·유행성이하선염 등)',
            docs: '병명 및 등교중지 권고 기간이 명시된 진단서, 소견서 또는 진료확인서',
          },
          {
            label: '국가 예방접종 및 이상 반응',
            docs: '예방접종증명서 (이상 반응 발생 시 진료확인서 추가)',
          },
        ],
      },
      {
        category: '3) 천재지변 및 공적 의무',
        items: [
          { label: '천재지변 (폭설·폭우·태풍 등)', docs: '학교장 판단 일괄 처리 또는 재난피해사실확인서' },
          { label: '공적 기관 소환 (증인 출석·투표 등)', docs: '해당 기관의 공문서 또는 출석확인서' },
        ],
      },
      {
        category: '4) 학교 대표 활동 및 대회 참가',
        items: [
          { label: '학교장 허가 대회·훈련·교류 행사', docs: '주관 기관의 공문서 및 참가확인서' },
        ],
      },
    ],
  },
};

export function getAbsenceGuidance(absenceType?: string): AbsenceTypeGuidance {
  if (absenceType === '미인정' || absenceType === '기타' || absenceType === '출석인정' || absenceType === '병결') {
    return ABSENCE_TYPE_GUIDANCE[absenceType];
  }
  return ABSENCE_TYPE_GUIDANCE['병결'];
}
