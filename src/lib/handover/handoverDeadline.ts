/**
 * 학년 말 인수인계서 제출 기한 판정 (웹앱 팝업·메신저 작성 창 공용)
 * 메신저 renderer/app.js 의 handoverDeadlineInfo 와 같은 기준: 마감 하루 전(D-1)부터 '임박' → 팝업 깜빡임 경고.
 */
export interface HandoverDeadlineInfo {
  /** 오늘 기준 남은 일수 (0 = 오늘 마감, 음수 = 지남) */
  daysLeft: number;
  /** 'D-3' / '오늘 마감' / '마감 2일 지남' */
  label: string;
  /** D-1·당일·지남 */
  urgent: boolean;
}

const URGENT_DAYS = 1;

export function getHandoverDeadlineInfo(deadline?: string | null, now: Date = new Date()): HandoverDeadlineInfo | null {
  if (!deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return null;
  const [y, m, d] = deadline.split('-').map(Number);
  const due = new Date(y, m - 1, d).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const daysLeft = Math.round((due - today) / 86400000);
  const label = daysLeft > 0 ? `D-${daysLeft}` : daysLeft === 0 ? '오늘 마감' : `마감 ${-daysLeft}일 지남`;
  return { daysLeft, label, urgent: daysLeft <= URGENT_DAYS };
}
