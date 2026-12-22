import type { BusGuidanceDraft, BusGuidanceRequest } from './types';

/** 3월 시작 학년도 */
export const academicYearOf = (date: string) => {
  const [y, m] = date.split('-').map(Number);
  return m >= 3 ? y : y - 1;
};

/** 학교스쿨버스 이용 규정의 차수별 조치 */
export function roundAction(round: number): string {
  if (round <= 1) return '반성문 및 지도요청서 가정 발송 / 학부모 소환 및 지도요청서 작성';
  if (round === 2) return '학부모 소환 및 2차 지도요청서 발송 / 1주일 통학버스 탑승 제한';
  if (round === 3) return '학부모 소환 및 3차 지도요청서 발송 / 1개월 통학버스 탑승 제한';
  return '통학버스 탑승 제한 (전출 및 졸업까지)';
}

/** 다음 차수 = 취소하지 않은 문서 중 가장 높은 차수 + 1 */
export const nextRound = (list: Pick<BusGuidanceRequest, 'round' | 'status'>[]) =>
  list.filter((r) => r.status === 'issued').reduce((m, r) => Math.max(m, r.round), 0) + 1;

export const koreanDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return y && m && day ? `${y}년 ${m}월 ${day}일` : '';
};

export function koreanPeriod(start: string, end: string): string {
  if (!end || end === start) return koreanDate(start);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${koreanDate(start)} ~ ${sameYear ? koreanDate(end).replace(/^\d+년 /, '') : koreanDate(end)}`;
}

/** 학교 양식의 기본 안내문 — 화면에서 사안에 맞게 고칠 수 있다 */
export function defaultMessage(s: { studentName: string; grade: string; classNum: string }): string {
  const who = `${s.grade}학년 ${s.classNum}반 ${s.studentName}`;
  return [
    '학교에서는 학생들의 안전한 통학버스 운행을 위해 통학버스 운행에 방해가 되거나 위험한 행동을 하지 않도록 지속적으로 지도하고 있습니다.',
    `${who} 학생은 통학 차량 내에서 버스 안내 도우미, 차량 지도 교사, 담임 교사가 여러 차례에 걸쳐 주의를 주었음에도 불구하고 유사한 행동을 반복하고 있습니다.`,
    `이동 중인 통학 차량에서 ${s.studentName} 학생이 보인 행동은 편안하고 안전해야 할 통학버스 환경을 저해하고 다른 학생들에게 불편함과 부정적인 영향을 줄 수 있는 행동입니다.`,
    '또한 학생들의 안전을 위한 차량 안전 도우미의 안내와 차량 지도 교사의 지도를 따르지 않았기에, 학생 생활지도 규정 제31조 제2항에 의거하여 다음과 같이 차량 안전 탑승 지도 요청서를 가정으로 발송합니다.',
    '학부모님께서는 자녀가 안전한 통학버스 운행에 방해가 되는 위험한 행동을 다시 하지 않도록 가정에서도 적극적으로 지도해 주시기를 정중히 요청드립니다.',
  ].join('\n');
}

export type DraftErrors = Partial<Record<keyof BusGuidanceDraft, string>>;

export function validateDraft(d: BusGuidanceDraft): DraftErrors {
  const e: DraftErrors = {};
  if (!Number.isInteger(d.round) || d.round < 1) e.round = '차수를 1 이상의 숫자로 입력해 주세요.';
  if (!d.incidentStart) e.incidentStart = '사건 시작일을 선택해 주세요.';
  if (d.incidentEnd && d.incidentStart && d.incidentEnd < d.incidentStart) e.incidentEnd = '종료일은 시작일보다 빠를 수 없습니다.';
  if (!d.place.trim()) e.place = '장소를 입력해 주세요.';
  if (!d.details.trim()) e.details = '언제, 어떤 행동을 했는지 입력해 주세요.';
  if (!d.message.trim()) e.message = '가정에 보낼 안내문을 입력해 주세요.';
  if (!d.issuedOn) e.issuedOn = '발행일을 선택해 주세요.';
  return e;
}

/** 졸업사정 '통학버스 서면경고' 횟수 — 학생별 · 발급 당시 학년별 유효한 지도요청서 수 */
export function issuedCountByStudent(list: BusGuidanceRequest[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  list.forEach((r) => {
    if (r.status !== 'issued' || !r.studentId) return;
    const byGrade = (out[r.studentId] ||= {});
    byGrade[r.grade] = (byGrade[r.grade] || 0) + 1;
  });
  return out;
}
