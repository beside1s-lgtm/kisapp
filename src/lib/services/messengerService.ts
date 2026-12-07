import { collection, doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';

/**
 * KIS 메신저(데스크탑) 팝업 발송.
 * 수신자별 알림함(messenger_inbox/{email}/items)에 항목을 넣으면,
 * 메신저가 실행 중인 PC에서는 즉시, 꺼져 있던 PC에서는 다음 실행 시 우측 하단에 팝업이 뜬다.
 * (웹앱에 접속하지 않아도 수신 가능)
 */
export interface MessengerPopupInput {
  title: string;
  body: string;
  /** 웹앱 내부 경로 (예: '/teacher/handover'). 팝업의 [웹앱에서 열기] 버튼으로 연결된다. */
  link?: string;
  fromEmail?: string;
  fromName?: string;
  /** 발송 출처 구분용 (예: 'handover') */
  source?: string;
}

/**
 * 해당 교사의 KIS 메신저가 지금 실행 중인지 (메신저가 2분마다 messenger_presence 를 갱신, 5분 이내면 실행 중).
 * 실행 중이면 메신저 팝업이 뜨므로 웹앱 브라우저 알림은 생략한다.
 */
export async function isMessengerActive(email: string): Promise<boolean> {
  const key = (email || '').trim().toLowerCase();
  if (!key) return false;
  try {
    const snap = await getDoc(doc(getDb(), 'messenger_presence', key));
    const t = snap.exists() ? snap.data().lastSeen?.toDate?.() : null;
    return !!t && Date.now() - t.getTime() < 5 * 60 * 1000;
  } catch {
    return false;
  }
}

/**
 * 조직도(settings/orgStructure)에서 업무 담당자 이메일 조회.
 * - afterschool: 방과후 담당자(afterschoolManagers) + 이름에 '방과후'가 들어간 부서의 부장
 * - vicePrincipal: 교감 / system: 시스템 담당자 / academicPlanning: 교무기획부 부장(+교무부장)
 * - handover: 교무부장 + 인수인계 담당자
 */
export type OrgRecipientRole = 'afterschool' | 'vicePrincipal' | 'system' | 'academicPlanning' | 'handover';
export async function getOrgRecipients(roles: OrgRecipientRole[]): Promise<string[]> {
  const snap = await getDoc(doc(getDb(), 'settings', 'orgStructure'));
  const o: any = snap.exists() ? snap.data() : {};
  const out: string[] = [];
  const depts: any[] = o.departments || [];
  for (const r of roles) {
    if (r === 'afterschool') {
      out.push(...(o.afterschoolManagers || []), o.afterschoolManager);
      depts.filter((d) => String(d.name || '').includes('방과후')).forEach((d) => out.push(d.headEmail));
    }
    if (r === 'vicePrincipal') out.push(o.vicePrincipal);
    if (r === 'system') out.push(...(o.systemManagers || []));
    if (r === 'handover') out.push(o.academicHead, ...(o.handoverManagers || []));
    if (r === 'academicPlanning') {
      depts.filter((d) => String(d.name || '').includes('교무기획')).forEach((d) => out.push(d.headEmail));
      out.push(o.academicHead);
    }
  }
  // 웹앱 기본값으로 들어가는 운영 계정은 제외 (getOrgStructure 가 보정하는 시스템 계정)
  return Array.from(new Set(out.map((e) => String(e || '').trim().toLowerCase()).filter((e) => e && e !== 'bus@kshcm.net')));
}

/** 방과후 강좌의 강사 이메일 목록 (afterschool_courses/{id}.instructorEmails) */
export async function getCourseInstructorEmails(courseId: string): Promise<string[]> {
  if (!courseId) return [];
  const snap = await getDoc(doc(getDb(), 'afterschool_courses', courseId));
  const m = snap.exists() ? (snap.data() as any).instructorEmails || {} : {};
  return Array.from(new Set(Object.values(m).map((e) => String(e || '').trim().toLowerCase()).filter(Boolean)));
}

/** 발송 실패가 본 업무를 막지 않도록 감싼 버전 */
export function notifyMessenger(
  recipients: string[] | Promise<string[]>,
  input: MessengerPopupInput,
  exclude?: string | null
): void {
  Promise.resolve(recipients)
    .then((list) => {
      const ex = (exclude || '').trim().toLowerCase();
      const to = list.filter((e) => e && e.trim().toLowerCase() !== ex);
      return to.length ? sendMessengerPopup(to, input) : 0;
    })
    .catch((e) => console.warn(`[messenger] ${input.source || ''} 팝업 발송 실패:`, e));
}

/** 메일용 HTML 본문을 팝업용 일반 텍스트로 변환 */
export function htmlToPlainText(html: string): string {
  return String(html || '')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

export async function sendMessengerPopup(toEmails: string[], input: MessengerPopupInput): Promise<number> {
  const db = getDb();
  const list = Array.from(new Set(toEmails.map((e) => (e || '').trim().toLowerCase()).filter(Boolean)));
  for (let i = 0; i < list.length; i += 400) {
    const batch = writeBatch(db);
    for (const email of list.slice(i, i + 400)) {
      batch.set(doc(collection(db, 'messenger_inbox', email, 'items')), {
        type: 'popup',
        title: input.title,
        body: input.body,
        link: input.link || null,
        fromEmail: input.fromEmail || null,
        fromName: input.fromName || 'KIS 웹앱',
        source: input.source || null,
        read: false,
        popped: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }
  return list.length;
}
