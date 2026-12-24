import type { Attachment } from '@/lib/types';

/**
 * 결석계·체험학습 신청서 → 담임 출석부·질병대장에 남길 내용 계산 (순수 로직)
 * 화면(homeroomAttendanceSync, documentService)과 서버(parentAbsenceSync)가 함께 쓴다.
 */

/** "6-6-1" / "6학년 6반 1번" / "6-6" → { grade: '6', classNum: '6', studentNum: '1' | '' } */
export function parseGradeClassNumber(raw: string | null | undefined): { grade: string; classNum: string; studentNum: string } {
  const nums = String(raw || '').match(/\d+/g) || [];
  const norm = (v?: string) => (v ? String(Number(v)) : '');
  return { grade: norm(nums[0]), classNum: norm(nums[1]), studentNum: norm(nums[2]) };
}

/** 학년-반 키("6-6"). 학년·반을 알 수 없으면 원문(trim)을 그대로 반환 */
export function normalizeGradeClassKey(raw: string | null | undefined): string {
  const { grade, classNum } = parseGradeClassNumber(raw);
  return grade && classNum ? `${grade}-${classNum}` : String(raw || '').trim();
}

/** 시작일~종료일 사이의 모든 평일(월~금) 날짜 배열을 반환합니다. */
export function getWeekdayDatesInRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
    if (startDate && startDate === endDate) return [startDate];
    return [];
  }
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) { // 일요일(0), 토요일(6) 제외
      const yyyy = cur.getFullYear();
      const mm = String(cur.getMonth() + 1).padStart(2, '0');
      const dd = String(cur.getDate()).padStart(2, '0');
      dates.push(`${yyyy}-${mm}-${dd}`);
    }
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

export interface ApplicationAttendancePlan {
  dates: string[];
  source: 'auto_field_trip' | 'auto_absence';
  reason: string;
  studentName: string;
  gradeClass: string;
  /** 통합학생을 찾을 때 쓰는 학년·반·번호 */
  hint: { grade: string; classNum: string; studentNum: string };
  error?: string;
}

/** 신청서 내용으로 결석 처리할 날짜와 사유를 정한다. 출석부와 무관한 신청서면 null */
export function planApplicationAttendance(pData: any): ApplicationAttendancePlan | null {
  const docType = pData?.type; // 'field-trip' | 'absence'
  if (docType !== 'field-trip' && docType !== 'absence') return null;
  const isTrip = docType === 'field-trip';
  const period = isTrip ? pData.tripPeriod : pData.absencePeriod;
  const startDate = period?.startDate || '';
  const endDate = period?.endDate || '';
  const rawGradeClass = pData.gradeClassNumber || pData.gradeClass || '';
  const plan: ApplicationAttendancePlan = {
    dates: startDate && endDate ? getWeekdayDatesInRange(startDate, endDate) : [],
    source: isTrip ? 'auto_field_trip' : 'auto_absence',
    reason: isTrip
      ? pData.purpose || pData.destination || '교외체험학습'
      : pData.absenceReason || pData.absenceType || '결석',
    studentName: (pData.studentName || '').trim(),
    // 출석부는 학년-반("6-6") 키로 조회하므로 저장도 학년-반으로 맞춘다
    gradeClass: normalizeGradeClassKey(rawGradeClass),
    hint: parseGradeClassNumber(rawGradeClass),
  };
  if (!startDate || !endDate) plan.error = '기간 정보가 누락되었습니다.';
  return plan;
}

/** 결석계에 붙은 증빙으로 질병대장의 제출 표시를 만든다 */
export function buildCertificateFields(attachments: Attachment[]) {
  return {
    medicalCertificateSubmitted: attachments.length > 0,
    medicalCertificateUrl: attachments[0]?.data || '',
    medicalCertificateName: attachments[0]?.name || '',
    attachments,
  };
}

/** 결석계 내용으로 질병대장 기록을 만든다. 질병과 무관한 결석(기타·미인정)이면 null (updatedAt은 저장하는 쪽에서 넣는다) */
export function buildAbsenceDiseaseRecord(docId: string, title: string, form: any, attachments: Attachment[], updatedBy: string) {
  if (form.absenceType === '기타' || form.absenceType === '미인정') return null;
  const isInfectious = form.diseaseCategory === '감염병';
  return {
    docId,
    studentName: form.studentName || title,
    gradeClass: form.gradeClassNumber || '',
    startDate: form.absencePeriod.startDate,
    endDate: form.absencePeriod.endDate,
    totalDays: form.absencePeriod.totalDays,
    absenceType: form.absenceType,
    diseaseCategory: form.diseaseCategory || '단순질병',
    diseaseName: form.diseaseName || form.absenceReason || '병결',
    reason: form.absenceReason,
    ...buildCertificateFields(attachments),
    isInfectious,
    isFoodPoisoning: form.diseaseCategory === '식중독',
    status: isInfectious ? 'SUSPENDED' : 'OBSERVING', // 독감/감염병인 경우 등교중지(SUSPENDED)로 자동 승격
    updatedBy,
  };
}
