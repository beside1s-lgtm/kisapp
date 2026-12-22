/**
 * 연수/자기계발 모임의 활동비 사용(영수증·검수조서)과 회비(납부·장부·알림) 서비스
 * - 활동비 사용은 배정 총액에서 차감한다. 반려·회수·삭제된 검수조서로만 등록된 건은 차감하지 않는다.
 * - 회비는 활동비와 별도 하위 컬렉션에 두며 회원과 운영자만 읽는다.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import QRCode from 'qrcode';
import { buildVietQr, vietBankName } from '@/lib/payment/vietqr';
import { sendMessengerPopup } from '@/lib/services/messengerService';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import { newStaffDevId, stripUndefined } from '@/lib/services/staffDevelopmentService';
import type { StaffDevCurrency, StaffDevGroup } from '@/lib/types/staffDevelopment';
import type {
  StaffDevDuesEntry,
  StaffDevDuesPayer,
  StaffDevDuesRound,
  StaffDevDuesStatus,
  StaffDevExpense,
  StaffDevInspectionLink,
} from '@/lib/types/staffDevFinance';

type Actor = { email: string; name: string };
type SubCol = 'budget_expenses' | 'dues_rounds' | 'dues_entries';
const sub = (groupId: string, name: SubCol) => collection(getDb(), 'staff_development', groupId, name);

function subscribe<T>(groupId: string, name: SubCol, sort: (a: T, b: T) => number, onData: (rows: T[]) => void, onError: () => void) {
  return onSnapshot(
    sub(groupId, name),
    (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T).sort(sort)),
    (e) => {
      console.error(`[staffDevFinance] ${name} subscribe failed`, e);
      onError();
    }
  );
}

const byDate = (a: { date: string; createdAt: number }, b: { date: string; createdAt: number }) =>
  b.date.localeCompare(a.date) || b.createdAt - a.createdAt;

/** 모임 삭제 전 확인 — 돈 기록이 있으면 삭제하지 않는다 (하위 문서는 모임을 지워도 남아 볼 수 없게 됨) */
export async function hasStaffDevFinance(groupId: string): Promise<boolean> {
  const snaps = await Promise.all(
    (['budget_expenses', 'dues_rounds', 'dues_entries'] as SubCol[]).map((n) => getDocs(query(sub(groupId, n), limit(1))))
  );
  return snaps.some((s) => !s.empty);
}

// ─── 활동비 사용 ─────────────────────────────────────────

/** 검수조서 결재 상태. deleted: 결재 문서가 삭제됨 */
export type InspectionStatusMap = Record<string, string>;
const VOID_STATUSES = ['rejected', 'recalled', 'deleted'];

export const isVoidInspection = (e: StaffDevExpense, statuses: InspectionStatusMap) =>
  !!e.inspection && VOID_STATUSES.includes(statuses[e.inspection.docId] || '');

/** 차감 여부: 영수증이 있는 건은 항상, 검수조서로만 등록한 건은 반려·회수·삭제가 아닐 때 */
export const isDeducted = (e: StaffDevExpense, statuses: InspectionStatusMap) =>
  e.origin === 'receipt' || !isVoidInspection(e, statuses);

export const sumExpenses = (rows: StaffDevExpense[], statuses: InspectionStatusMap) =>
  rows.reduce((s, e) => (isDeducted(e, statuses) ? s + (Number(e.amount) || 0) : s), 0);

export const subscribeStaffDevExpenses = (groupId: string, onData: (rows: StaffDevExpense[]) => void, onError: () => void) =>
  subscribe<StaffDevExpense>(groupId, 'budget_expenses', byDate, onData, onError);

export function subscribeInspectionStatus(docId: string, onData: (status: string) => void): () => void {
  return onSnapshot(
    doc(getDb(), 'approvals', docId),
    (s) => onData(s.exists() ? String(s.data().status || 'pending') : 'deleted'),
    (e) => console.warn('[staffDevFinance] approval status failed', e)
  );
}

/** 담당자 현황표용 — 모임 1개의 활동비 사용 합계 */
export async function fetchStaffDevSpent(groupId: string): Promise<number> {
  const rows = (await getDocs(sub(groupId, 'budget_expenses'))).docs.map((d) => ({ ...d.data(), id: d.id }) as StaffDevExpense);
  const statuses: InspectionStatusMap = {};
  await Promise.all(
    rows
      .filter((r) => r.origin === 'inspection' && r.inspection)
      .map(async (r) => {
        const s = await getDoc(doc(getDb(), 'approvals', r.inspection!.docId));
        statuses[r.inspection!.docId] = s.exists() ? String(s.data().status || 'pending') : 'deleted';
      })
  );
  return sumExpenses(rows, statuses);
}

export type StaffDevExpenseInput = Pick<StaffDevExpense, 'origin' | 'date' | 'title' | 'vendor' | 'amount' | 'currency' | 'photos' | 'memo' | 'inspection'>;

export async function addStaffDevExpense(groupId: string, input: StaffDevExpenseInput, by: Actor): Promise<void> {
  const now = Date.now();
  await setDoc(
    doc(sub(groupId, 'budget_expenses'), newStaffDevId()),
    stripUndefined({ ...input, createdBy: by.email, createdByName: by.name, createdAt: now, updatedAt: now })
  );
}

export async function updateStaffDevExpense(groupId: string, id: string, patch: Partial<StaffDevExpenseInput>): Promise<void> {
  await updateDoc(doc(sub(groupId, 'budget_expenses'), id), stripUndefined({ ...patch, updatedAt: Date.now() }));
}

/** 이미 등록한 사용 건에 검수조서를 연결한다 — 차감액은 검수조서 금액으로 맞춘다 */
export async function linkStaffDevInspection(groupId: string, expenseId: string, link: StaffDevInspectionLink, amount: number): Promise<void> {
  await updateStaffDevExpense(groupId, expenseId, { inspection: link, amount });
}

export async function deleteStaffDevExpense(groupId: string, id: string): Promise<void> {
  await deleteDoc(doc(sub(groupId, 'budget_expenses'), id));
}

// ─── 회비 ────────────────────────────────────────────────

export const subscribeStaffDevDuesRounds = (groupId: string, onData: (rows: StaffDevDuesRound[]) => void, onError: () => void) =>
  subscribe<StaffDevDuesRound>(groupId, 'dues_rounds', (a, b) => b.createdAt - a.createdAt, onData, onError);

export const subscribeStaffDevDuesEntries = (groupId: string, onData: (rows: StaffDevDuesEntry[]) => void, onError: () => void) =>
  subscribe<StaffDevDuesEntry>(groupId, 'dues_entries', byDate, onData, onError);

export interface DuesTotal {
  currency: StaffDevCurrency;
  collected: number;
  income: number;
  spent: number;
  balance: number;
}

/** 통화별 회비 합계 (동·원을 섞어 더하지 않는다) */
export function computeDuesTotals(rounds: StaffDevDuesRound[], entries: StaffDevDuesEntry[]): DuesTotal[] {
  const map = new Map<StaffDevCurrency, DuesTotal>();
  const at = (currency: StaffDevCurrency) => {
    const t = map.get(currency) || { currency, collected: 0, income: 0, spent: 0, balance: 0 };
    map.set(currency, t);
    return t;
  };
  rounds.forEach((r) => {
    at(r.currency).collected += r.amount * r.payers.filter((p) => p.status === 'paid').length;
  });
  entries.forEach((e) => {
    if (e.type === 'income') at(e.currency).income += e.amount;
    else at(e.currency).spent += e.amount;
  });
  map.forEach((t) => {
    t.balance = t.collected + t.income - t.spent;
  });
  return Array.from(map.values());
}

export type StaffDevDuesRoundInput = Pick<StaffDevDuesRound, 'title' | 'amount' | 'currency' | 'dueDate' | 'account' | 'payQr' | 'note'>;

export async function createStaffDevDuesRound(group: StaffDevGroup, input: StaffDevDuesRoundInput, by: Actor): Promise<StaffDevDuesRound> {
  const id = newStaffDevId();
  const round: StaffDevDuesRound = {
    ...input,
    id,
    payers: group.members.map((m) => ({ email: m.email, name: m.name, status: 'unpaid' as const })),
    createdBy: by.email,
    createdAt: Date.now(),
  };
  await setDoc(doc(sub(group.id, 'dues_rounds'), id), stripUndefined(round));
  return round;
}

export async function updateStaffDevDuesRound(groupId: string, id: string, input: StaffDevDuesRoundInput): Promise<void> {
  await changeRound(groupId, id, (r) => {
    const paid = r.payers.some((p) => p.status === 'paid');
    if (paid && (r.amount !== input.amount || r.currency !== input.currency)) {
      throw new Error('이미 납부한 회원이 있어 금액을 바꿀 수 없습니다.');
    }
    return { ...input };
  });
}

async function changeRound(groupId: string, id: string, change: (r: StaffDevDuesRound) => Partial<StaffDevDuesRound>): Promise<void> {
  const ref = doc(sub(groupId, 'dues_rounds'), id);
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('삭제된 회비입니다.');
    tx.update(ref, stripUndefined(change({ ...snap.data(), id } as StaffDevDuesRound)));
  });
}

export async function setStaffDevDuesStatus(groupId: string, roundId: string, email: string, status: StaffDevDuesStatus, paidAt: string): Promise<void> {
  await changeRound(groupId, roundId, (r) => ({
    payers: r.payers.map((p): StaffDevDuesPayer =>
      p.email === email ? { email: p.email, name: p.name, status, ...(status === 'paid' ? { paidAt } : {}) } : p
    ),
  }));
}

/** 회비를 만든 뒤 들어온 회원을 납부 대상에 더한다 (탈퇴한 회원의 기록은 남긴다) */
export async function addNewMembersToDues(group: StaffDevGroup, roundId: string): Promise<void> {
  await changeRound(group.id, roundId, (r) => {
    const has = new Set(r.payers.map((p) => p.email));
    return {
      payers: [...r.payers, ...group.members.filter((m) => !has.has(m.email)).map((m) => ({ email: m.email, name: m.name, status: 'unpaid' as const }))],
    };
  });
}

export async function deleteStaffDevDuesRound(groupId: string, id: string): Promise<void> {
  const ref = doc(sub(groupId, 'dues_rounds'), id);
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    if ((snap.data() as StaffDevDuesRound).payers.some((p) => p.status === 'paid')) {
      throw new Error('납부한 회원이 있어 삭제할 수 없습니다. 납부 표시를 먼저 되돌려 주세요.');
    }
    tx.delete(ref);
  });
}

/** 은행 이체 내용에 들어가는 문구 (영문만 가능) */
export const DUES_TRANSFER_MEMO = 'HOI PHI';

export interface DuesPayQr {
  /** 화면에 보여 줄 QR 그림 주소 */
  image: string;
  /** QR 안에 금액이 들어 있는지 */
  amountInQr: boolean;
  accountText: string;
}

/** 회원에게 보여 줄 입금 QR — 베트남 계좌이고 동(VND) 회비면 금액이 든 QR을 새로 만든다 */
export async function makeDuesPayQr(r: Pick<StaffDevDuesRound, 'amount' | 'currency' | 'payQr'>): Promise<DuesPayQr | null> {
  const to = r.payQr?.vietqr;
  if (to && r.currency === 'VND') {
    const image = await QRCode.toDataURL(buildVietQr(to, r.amount, DUES_TRANSFER_MEMO), { width: 480, margin: 3, errorCorrectionLevel: 'M' });
    return { image, amountInQr: true, accountText: `${vietBankName(to.bin)} ${to.accountNo}` };
  }
  return r.payQr?.image ? { image: r.payQr.image.url, amountInQr: false, accountText: '' } : null;
}

/**
 * 미납 회원에게 메신저 팝업을 보낸다 (notice: 납부 안내, remind: 독촉).
 * 발송 실패는 그대로 던져 화면에 알린다. 보낸 사람 본인은 제외한다.
 * test: 납부 안내와 같은 팝업을 보낸 사람 본인에게만 보내고, 발송 기록은 남기지 않는다.
 */
export async function sendStaffDevDuesMessage(
  group: StaffDevGroup,
  round: StaffDevDuesRound,
  kind: 'notice' | 'remind' | 'test',
  by: Actor,
  kindLabel: string
): Promise<number> {
  // 화면이 오래됐을 수 있으므로 최신 납부 상태로 대상을 정한다
  const ref = doc(sub(group.id, 'dues_rounds'), round.id);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('삭제된 회비입니다.');
  const r = { ...snap.data(), id: round.id } as StaffDevDuesRound;
  const isTest = kind === 'test';
  const to = isTest ? [by.email] : r.payers.filter((p) => p.status === 'unpaid' && p.email !== by.email).map((p) => p.email);
  if (to.length === 0) return 0;

  const qr = await makeDuesPayQr(r);
  const lines = [
    kind !== 'remind'
      ? `'${group.title}' 회비 납부를 안내드립니다.`
      : `'${group.title}' 회비가 아직 납부 확인되지 않았습니다. 확인 부탁드립니다.`,
    `${r.title}: ${formatMoney(r.amount, r.currency)}`,
    r.dueDate ? `납부 기한: ${r.dueDate}` : '',
    r.account ? `납부 방법: ${r.account}` : '',
    r.note || '',
  ].filter(Boolean);
  const sent = await sendMessengerPopup(to, {
    title: `${isTest ? '[시험] ' : ''}[${kindLabel}] ${group.title} ${kind === 'remind' ? '회비 미납 안내' : '회비 납부 안내'}`,
    body: lines.join('\n'),
    link: `/teacher/development?id=${group.id}&panel=dues${qr ? `&pay=${r.id}${isTest ? '&test=1' : ''}` : ''}`,
    refId: `${group.id}/${r.id}`,
    ...(qr ? { pay: { image: qr.image, amount: formatMoney(r.amount, r.currency), account: qr.accountText || r.account || '', amountInQr: qr.amountInQr } } : {}),
    fromEmail: by.email,
    fromName: by.name,
    source: kind === 'remind' ? 'staff_development_dues_remind' : 'staff_development_dues',
  });
  if (isTest) return sent;
  await updateDoc(
    ref,
    kind === 'notice' ? { lastNoticeAt: Date.now() } : { lastRemindAt: Date.now(), remindCount: (r.remindCount || 0) + 1 }
  ).catch((e) => console.warn('[staffDevFinance] 발송 시각 기록 실패', e));
  return sent;
}

export type StaffDevDuesEntryInput = Pick<StaffDevDuesEntry, 'type' | 'date' | 'title' | 'vendor' | 'amount' | 'currency' | 'photos' | 'memo'>;

export async function saveStaffDevDuesEntry(groupId: string, input: StaffDevDuesEntryInput, by: Actor, id?: string): Promise<void> {
  const now = Date.now();
  if (id) {
    await updateDoc(doc(sub(groupId, 'dues_entries'), id), stripUndefined({ ...input, updatedAt: now }));
    return;
  }
  await setDoc(
    doc(sub(groupId, 'dues_entries'), newStaffDevId()),
    stripUndefined({ ...input, createdBy: by.email, createdByName: by.name, createdAt: now, updatedAt: now })
  );
}

export async function deleteStaffDevDuesEntry(groupId: string, id: string): Promise<void> {
  await deleteDoc(doc(sub(groupId, 'dues_entries'), id));
}
