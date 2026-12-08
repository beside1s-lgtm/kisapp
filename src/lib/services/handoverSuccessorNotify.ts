import { sendMessengerPopup } from '@/lib/services/messengerService';

/**
 * 인수자 연결 즉시 인수 확인 요청 팝업 (교무부장이 따로 발송하지 않아도 자동)
 * - 업무 인수인계서: 제출 시 인수자가 정해졌거나 [인수자 연결]로 인수자가 지정되는 순간
 * - 비품 인계서: 인수자를 지정해 제출하는 순간
 * 메신저 팝업 [인수 확인하기] → /handover-write 작성 전용 창에서 바로 확인·서명.
 * 웹앱은 HandoverPopupWatcher 가 실시간으로 감지해 인수자 확인 팝업을 띄운다.
 * 인수자가 메신저·웹앱 어느 쪽에서든 확인(successorChecked)하면 이후 팝업은 뜨지 않는다.
 * 발송 실패가 제출·연결 저장을 막지 않도록 모든 오류를 삼킨다.
 */

interface Sender {
  email?: string;
  name?: string;
}

export async function notifyDutySuccessorAssigned(
  successorEmail: string,
  info: { authorName?: string; duty?: string; year?: number },
  sender?: Sender
): Promise<void> {
  const to = (successorEmail || '').trim().toLowerCase();
  if (!to) return;
  try {
    await sendMessengerPopup([to], {
      title: `[인수 확인 요청] ${info.duty || '업무'} 인수인계서`,
      body: `${info.authorName || '전임자'} 선생님의 ${info.year ? `${info.year}학년도 ` : ''}업무 인수인계서가 도착했습니다.\n내용을 확인하고 인수 서명해 주세요. (확인 후에는 [수신 인수인계 목록]에서 언제든 다시 볼 수 있습니다)`,
      link: '/handover-write?type=receive',
      fromEmail: sender?.email || '',
      fromName: sender?.name || info.authorName || '인수인계 알림',
      source: 'handover_successor',
    });
  } catch (e) {
    console.error('[handover] 인수자 자동 알림 실패:', to, e);
  }
}

export async function notifyFixtureSuccessorAssigned(
  successorEmail: string,
  info: { authorName?: string; room?: string; year?: number },
  sender?: Sender
): Promise<void> {
  const to = (successorEmail || '').trim().toLowerCase();
  if (!to) return;
  try {
    await sendMessengerPopup([to], {
      title: `[비품 인수 확인 요청] ${info.room || '학급·특별실'} 비품 인계서`,
      body: `${info.authorName || '전임자'} 선생님의 ${info.room || ''} 비품 인계서가 도착했습니다.\n비품 현황을 확인하고 인수 서명해 주세요. (확인 후에는 [수신 비품 인계서 목록]에서 언제든 다시 볼 수 있습니다)`,
      link: '/handover-write?type=fixture-receive',
      fromEmail: sender?.email || '',
      fromName: sender?.name || info.authorName || '인수인계 알림',
      source: 'fixture_handover_successor',
    });
  } catch (e) {
    console.error('[fixture-handover] 인수자 자동 알림 실패:', to, e);
  }
}
