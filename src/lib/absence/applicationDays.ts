/**
 * 결석계·체험학습 신청서의 연간 누적 일수 계산 (브라우저·서버 공용 순수 로직)
 * - 담임 화면은 브라우저에서(documentService), 학부모 화면은 서버에서(parentApplicationDays) 같은 규칙으로 센다.
 * - 시작일이 그해인 신청서의 일수를 더하고, 반려·회수된 신청서는 뺀다. '출석인정' 결석은 결석 일수에 넣지 않는다.
 */

export interface ApplicationDaysTarget {
  studentName: string;
  /** '학년-반-번호' (예: '5-1-12') */
  gradeClassNumber: string;
  /** 연도 네 자리 (예: '2026') */
  year: string;
}

type ApplicationDoc = { status?: string; parentFormData?: any };

function isCounted(doc: ApplicationDoc, target: ApplicationDaysTarget, startDate?: string): boolean {
  const form = doc.parentFormData;
  if (form.studentName !== target.studentName || form.gradeClassNumber !== target.gradeClassNumber) return false;
  if (!startDate) return false;
  return startDate.startsWith(target.year) && doc.status !== 'rejected' && doc.status !== 'recalled';
}

/** 체험학습 누적 일수 */
export function sumFieldTripDays(docs: ApplicationDoc[], target: ApplicationDaysTarget): number {
  return docs
    .filter((d) => d.parentFormData?.type === 'field-trip' && isCounted(d, target, d.parentFormData.tripPeriod?.startDate))
    .reduce((acc, d) => acc + (d.parentFormData.tripPeriod?.totalDays || 0), 0);
}

/** 결석 누적 일수 ('출석인정' 제외) */
export function sumAbsenceDays(docs: ApplicationDoc[], target: ApplicationDaysTarget): number {
  return docs
    .filter((d) => d.parentFormData?.type === 'absence'
      && d.parentFormData.absenceType !== '출석인정'
      && isCounted(d, target, d.parentFormData.absencePeriod?.startDate))
    .reduce((acc, d) => acc + (d.parentFormData.absencePeriod?.totalDays || 0), 0);
}
