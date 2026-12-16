import { sendMessengerPopup } from '@/lib/services/messengerService';
import { KOREAN_SCHOOL_INSTRUCTOR_APPLY_PATH, KOREAN_SCHOOL_PATH } from './constants';

/**
 * 한글학교 업무 요청 메신저 팝업 (GEMINI.md 16절)
 * - 발송 실패가 본 업무 저장을 막지 않도록 호출부에서 catch 하거나 여기서 결과만 돌려준다.
 * - link는 받는 사람이 바로 처리하는 화면 (해당 학급·탭으로 열림)
 */

export interface KsSender {
  email: string;
  name?: string;
}

const homeroomLink = (classId: string, tab?: string) =>
  `${KOREAN_SCHOOL_PATH}?view=homeroom&classId=${encodeURIComponent(classId)}${tab ? `&tab=${tab}` : ''}`;

async function safeSend(to: string[], input: Parameters<typeof sendMessengerPopup>[1]): Promise<number> {
  const list = to.filter(Boolean);
  if (!list.length) return 0;
  try {
    return await sendMessengerPopup(list, input);
  } catch (err) {
    console.warn('[koreanSchool] 메신저 팝업 발송 실패:', err);
    return 0;
  }
}

/** 담임 배정 안내 */
export function notifyHomeroomAssigned(to: string[], termLabel: string, className: string, classId: string, from: KsSender) {
  return safeSend(to, {
    title: '한글학교 담임 배정',
    body: `${termLabel} ${className} 담임으로 배정되었습니다. 학급 명단과 출석부를 확인해 주세요.`,
    link: homeroomLink(classId),
    fromEmail: from.email,
    fromName: from.name || '한글학교',
    source: 'korean_school_homeroom',
  });
}

/** 강사 모집 안내 (교직원에게 공개 신청 링크 발송) */
export function notifyInstructorRecruitment(to: string[], termLabel: string, closeText: string, from: KsSender) {
  return safeSend(to, {
    title: '한글학교 강사 모집',
    body: `${termLabel} 한글학교 강사를 모집합니다.${closeText ? ` (마감: ${closeText})` : ''} 희망하시는 선생님은 신청서를 작성해 주세요.`,
    link: KOREAN_SCHOOL_INSTRUCTOR_APPLY_PATH,
    fromEmail: from.email,
    fromName: from.name || '한글학교',
    source: 'korean_school_instructor_recruit',
  });
}

/** 교육과정 운영계획 업로드 요청 */
export function notifyPlanUploadRequest(targets: { classId: string; className: string; emails: string[] }[], termLabel: string, from: KsSender) {
  return Promise.all(targets.map((t) => safeSend(t.emails, {
    title: '한글학교 교육과정 운영계획 제출 요청',
    body: `${termLabel} ${t.className} 수업 일자가 정해졌습니다. 학급 교육과정 운영계획을 올려 주세요.`,
    link: homeroomLink(t.classId, 'plan'),
    fromEmail: from.email,
    fromName: from.name || '한글학교',
    source: 'korean_school_plan_request',
  }))).then((counts) => counts.reduce((a, b) => a + b, 0));
}

/** 평가·통지표 입력 요청 */
export function notifyEvaluationRequest(targets: { classId: string; className: string; emails: string[] }[], termLabel: string, what: string, from: KsSender) {
  return Promise.all(targets.map((t) => safeSend(t.emails, {
    title: `한글학교 ${what} 입력 요청`,
    body: `${termLabel} ${t.className} ${what}을(를) 입력해 주세요.`,
    link: homeroomLink(t.classId, 'evaluation'),
    fromEmail: from.email,
    fromName: from.name || '한글학교',
    source: 'korean_school_evaluation_request',
  }))).then((counts) => counts.reduce((a, b) => a + b, 0));
}

/** 강사 선발 안내 (시스템 계정이 있는 강사에게) */
export function notifyInstructorSelected(to: string[], termLabel: string, from: KsSender) {
  return safeSend(to, {
    title: '한글학교 강사 선발 안내',
    body: `${termLabel} 한글학교 강사로 선발되었습니다. 담임 학급이 배정되면 한글학교 화면에서 확인할 수 있습니다.`,
    link: KOREAN_SCHOOL_PATH,
    fromEmail: from.email,
    fromName: from.name || '한글학교',
    source: 'korean_school_instructor_selected',
  });
}

/** 학급 예산 영수증·검수조서 제출 요청 */
export function notifyBudgetDocsRequest(
  targets: { classId: string; className: string; emails: string[]; amountText?: string }[],
  termLabel: string,
  input: { dueText: string; note: string },
  from: KsSender,
) {
  return Promise.all(targets.map((t) => safeSend(t.emails, {
    title: '한글학교 영수증·검수조서 제출 요청',
    body: `${termLabel} ${t.className} 학급 예산${t.amountText ? `(${t.amountText})` : ''} 사용 영수증과 검수조서를 제출해 주세요.${input.dueText ? ` (기한: ${input.dueText})` : ''}${input.note ? ` ${input.note}` : ''}`,
    link: homeroomLink(t.classId, 'budget'),
    fromEmail: from.email,
    fromName: from.name || '한글학교',
    source: 'korean_school_budget_request',
  }))).then((counts) => counts.reduce((a, b) => a + b, 0));
}
