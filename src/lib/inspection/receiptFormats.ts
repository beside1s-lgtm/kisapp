/**
 * 검수조서 영수증 자동 작성 — 형식별 전용 규칙
 * - 쇼핑몰 주문 상세 화면 캡처 (Order Details · Order Total · 상품 xN)
 * - 베트남 전자 부가세 계산서 (HÓA ĐƠN GIÁ TRỊ GIA TĂNG / VAT INVOICE)
 * 해당 형식이 아니면 null을 돌려주고, 일반 영수증 규칙(receiptParse)이 처리한다.
 */
import type { ParsedReceipt, ParsedReceiptItem } from './receiptParse';

const pad = (n: number) => String(n).padStart(2, '0');
const letters = (s: string) => (s.match(/[A-Za-zÀ-ỹ가-힣]/g) || []).length;

/** "1.252.800" 처럼 천 단위 점(또는 쉼표)이 있는 금액만 (OCR이 đ를 8로 읽어 붙여도 앞부분만 쓴다) */
function moneyTokens(line: string): { value: number; index: number; end: number }[] {
  const out: { value: number; index: number; end: number }[] = [];
  const re = /\d{1,3}(?:[.,]\d{3})+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push({ value: Number(m[0].replace(/[.,]/g, '')), index: m.index, end: m.index + m[0].length });
  return out;
}

/** 글자가 붙어 읽힌 "343.99898695.7008" 같은 줄에서 가능한 모든 금액 후보 */
function moneyCandidates(line: string): number[] {
  const out = new Set<number>();
  for (let i = 0; i < line.length; i++) {
    if (!/\d/.test(line[i])) continue;
    const m = line.slice(i).match(/^\d{1,3}(?:\.\d{3})+/);
    if (m) out.add(Number(m[0].replace(/\./g, '')));
  }
  return [...out];
}

function dmy(text: string): string {
  const m = text.match(/\b(\d{1,2})[-./](\d{1,2})[-./](20\d{2})\b/);
  if (!m) return '';
  const d = +m[1];
  const mo = +m[2];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${m[3]}-${pad(mo)}-${pad(d)}` : '';
}

/* ───────────── 쇼핑몰 주문 상세 화면 ───────────── */

const ORDER_SCREEN = /order\s*(total|details)|chi\s*ti[ếe]t\s*[đd][ơo]n\s*h[àa]ng/i;
const ORDER_TOTAL = /order\s*total|th[àa]nh\s*ti[ềe]n\s*:|t[ổo]ng\s*(ti[ềe]n|thanh\s*to[áa]n)/i;
const DELIVERED = /giao\s*h[àa]ng\s*th[àa]nh\s*c[ôo]ng|delivered|[đd][ãa]\s*giao/i;

/** 앞쪽 썸네일·배지 잡음 ("Ai 뿐 1 bag…", "2e „1 bag…" → "1 bag…"). "(1 sheet"처럼 숫자로 시작하는 품명은 남긴다 */
function cleanName(s: string): string {
  const tokens = s.replace(/[©®`'’‘“”„"›>|]+/g, ' ').trim().split(/\s+/);
  while (tokens.length > 1 && tokens[0].length <= 2 && !/^\(?\d+$/.test(tokens[0])) tokens.shift();
  return tokens.join(' ').replace(/\s{2,}/g, ' ').trim();
}

/** 판매자명: 기호만 지우고 한 글자 잡음만 뺀다 ("KB Industry"의 KB는 남긴다) */
function cleanShop(s: string): string {
  const tokens = s.replace(/[©®`'’‘“”„"›>|]+/g, ' ').trim().split(/\s+/);
  while (tokens.length > 1 && tokens[0].length === 1) tokens.shift();
  while (tokens.length > 1 && tokens[tokens.length - 1].length === 1) tokens.pop();
  return tokens.join(' ').replace(/^(y[êe]u\s*th[íi]ch|mall|preferred)\s*/i, '').trim();
}

/** 세금계산서 장식 테두리가 줄 앞뒤에 남긴 잡음 ("N", "Ñ", "Ầ", "\\", "님") 제거 */
function stripBorder(line: string): string {
  const tokens = line.trim().split(/\s+/);
  const noise = (t: string) => t.length <= 2 && !/\d/.test(t) && !t.includes(')');
  while (tokens.length > 1 && noise(tokens[0])) tokens.shift();
  while (tokens.length > 1 && noise(tokens[tokens.length - 1])) tokens.pop();
  return tokens.join(' ');
}

export function parseOrderScreenshot(lines: string[]): ParsedReceipt | null {
  if (!lines.some((l) => ORDER_SCREEN.test(l))) return null;
  const totalIdx = lines.findIndex((l) => ORDER_TOTAL.test(l) && moneyTokens(l).length > 0);
  const totalTokens = totalIdx >= 0 ? moneyTokens(lines[totalIdx]) : [];
  const total = totalTokens.length ? totalTokens[totalTokens.length - 1].value : 0;
  const end = totalIdx >= 0 ? totalIdx : lines.length;

  // 배송 완료일 = 납품일 (보상 안내 문구의 날짜는 쓰지 않는다)
  let date = '';
  const dIdx = lines.findIndex((l) => DELIVERED.test(l));
  if (dIdx >= 0) date = dmy(`${lines[dIdx]} ${lines[dIdx + 1] || ''} ${lines[dIdx + 2] || ''}`);
  if (!date) date = lines.filter((l) => !/attempt|voucher|b[ồo]i\s*th[ưu][ờo]ng/i.test(l)).map(dmy).find(Boolean) || '';

  // 판매자: 배송지 주소 줄("... more") 바로 다음 줄
  let shopIdx = -1;
  for (let i = 0; i < end; i++) if (/(more|th[êe]m)\s*$/i.test(lines[i])) shopIdx = i + 1;
  const vendorName = shopIdx >= 0 && shopIdx < end ? cleanShop(lines[shopIdx]) : '';

  // 상품: 수량 "xN" 줄마다 1개. 품명은 그 앞 글자 줄, 가격은 뒤쪽 줄의 금액 후보 중 '가격 × 수량 ≈ 결제액'에 가장 가까운 값
  const items: ParsedReceiptItem[] = [];
  const start = shopIdx >= 0 ? shopIdx + 1 : 0;
  const qtyIdx: number[] = [];
  for (let i = start; i < end; i++) if (/\bx\s?\d{1,3}\s*$/i.test(lines[i])) qtyIdx.push(i);
  qtyIdx.forEach((k, n) => {
    const qty = Number(lines[k].match(/x\s?(\d{1,3})\s*$/i)![1]) || 1;
    const nameLine = k - 1 >= start && letters(lines[k - 1]) >= 3 && n === 0 ? lines[k - 1] : lines[k].replace(/\bx\s?\d{1,3}\s*$/i, '');
    const blockEnd = qtyIdx[n + 1] !== undefined ? qtyIdx[n + 1] - 1 : end;
    const cands = lines.slice(k, blockEnd).flatMap(moneyCandidates).filter((c) => c >= 1000);
    let unitPrice = 0;
    if (cands.length) {
      const target = total && qtyIdx.length === 1 ? total : 0;
      unitPrice = target
        ? cands.reduce((best, c) => (Math.abs((c * qty) / target - 1) < Math.abs((best * qty) / target - 1) ? c : best), cands[0])
        : cands[cands.length - 1];
    } else if (total && qtyIdx.length === 1) {
      unitPrice = Math.round(total / qty);
    }
    items.push({ name: cleanName(nameLine).slice(0, 80), qty, unitPrice, amount: unitPrice * qty });
  });

  return { vendorName, date, items, total, tax: 0, taxId: '', kind: 'order' };
}

/* ───────────── 베트남 전자 부가세 계산서 ───────────── */

const VAT_INVOICE = /h[óo]a\s*[đd][ơo]n\s*gi[áa]\s*tr[ịi]|vat\s*invoice|\(description\)|\(unit\s*price\)/i;
const TABLE_HEAD = /\(description\)|t[êe]n\s*h[àa]ng\s*h[óo]a|\(unit\s*price\)/i;
const TABLE_END = /t[ổoéeô]ng\s*h[ợo]p|t[ổoéeô]ng\s*c[ộo]ng|c[ộo]ng\s*ti[ềe]n\s*h[àa]ng|ti[ềe]n\s*(kh[ôo]ng\s*)?ch[ịi]u\s*thu[ếe]/i;
const GRAND = /t[ổoéeô]ng\s*c[ộo]ng|c[ộo]ng\s*ti[ềe]n\s*thanh\s*to[áa]n|t[ổoéeô]ng\s*ti[ềe]n\s*thanh\s*to[áa]n/i;

/** 품목 줄: [순번] 품명 [단위] [수량] 단가 금액 | 세율% 세액 */
function invoiceRow(line: string): { name: string; qty: number; unitPrice: number; amount: number } | null {
  const rate = line.match(/\d{1,2}\s*%/);
  const before = rate ? line.slice(0, rate.index) : line;
  const money = moneyTokens(before).filter((t) => t.value >= 100);
  if (money.length === 0) return null;
  const amount = money[money.length - 1].value;
  const priceTok = money.length >= 2 ? money[money.length - 2] : null;
  const head = before.slice(0, (priceTok || money[money.length - 1]).index);
  const qm = head.match(/(\d{1,5}(?:[.,]\d{1,2})?)\s*[|]?\s*$/);
  let qty = qm ? Number(qm[1].replace(',', '.')) : 0;
  let unitPrice = priceTok ? priceTok.value : 0;
  if (!qty && unitPrice) qty = Math.round(amount / unitPrice) || 1;
  if (!unitPrice && qty) unitPrice = Math.round(amount / qty);
  if (!qty) qty = 1;
  if (!unitPrice) unitPrice = amount;
  let name = qm ? head.slice(0, qm.index) : head;
  name = name
    .replace(/^\s*[|[\]]?\s*\d{1,3}\s*[|.)]?\s+/, '') // 순번
    .replace(/\s+[A-Za-zÀ-ỹ]{1,8}\s*[|]?\s*$/, (u) => (letters(name) - letters(u) >= 3 ? '' : u)) // 단위(Chiếc·Cái·Hộp…)
    .replace(/[|]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { name, qty, unitPrice, amount };
}

export function parseVatInvoice(rawLines: string[]): ParsedReceipt | null {
  if (!rawLines.some((l) => VAT_INVOICE.test(l))) return null;
  const lines = rawLines.map(stripBorder).filter(Boolean);

  const sellerLine = lines.find((l) => /[đd][ơo]n\s*v[ịi]\s*b[áa]n|\(seller\)\s*:|t[êe]n\s*ng[ưu][ờo]i\s*b[áa]n/i.test(l)) || '';
  const vendorName = sellerLine.includes(':') ? sellerLine.slice(sellerLine.indexOf(':') + 1).replace(/[|]+/g, ' ').trim().slice(0, 80) : '';
  const sellerIdx = lines.indexOf(sellerLine);
  const mstLine = sellerIdx >= 0 ? lines.slice(sellerIdx + 1, sellerIdx + 3).find((l) => /mst|tax\s*code/i.test(l)) : undefined;
  const taxId = mstLine ? (mstLine.match(/\d[\d\s-]{8,15}\d/)?.[0] || '').replace(/\D/g, '') : '';

  let date = '';
  for (const l of lines) {
    const m = l.match(/ng[àa]y\s*(?:\(day\))?\s*(\d{1,2})\s*th[áa]ng\s*(?:\(month\))?\s*(\d{1,2})\s*n[ăa]m\s*(?:\(year\))?\s*(20\d{2})/i);
    if (m) {
      date = `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
      break;
    }
  }
  if (!date) date = lines.map(dmy).find(Boolean) || '';

  const headIdx = lines.findIndex((l) => TABLE_HEAD.test(l));
  let endIdx = lines.findIndex((l, i) => i > headIdx && TABLE_END.test(l));
  if (endIdx < 0) endIdx = lines.length;
  const items: ParsedReceiptItem[] = [];
  let prefix: string[] = [];
  for (let i = headIdx + 1; i < endIdx; i++) {
    const line = lines[i];
    if (/^[\d\s|=x×()[\].,-]+$/i.test(line) || /\((no|unit|quantity|amount|tax)/i.test(line)) continue; // 열 번호·머리글 둘째 줄
    const row = invoiceRow(line);
    if (row) {
      const name = [...prefix, row.name].join(' ').replace(/\s{2,}/g, ' ').trim();
      items.push({ ...row, name: name.slice(0, 120) });
      prefix = [];
      continue;
    }
    // 품명 줄은 모음이 든 4글자 이상 단어가 있어야 한다 (테두리·워터마크 잡음 줄 "xmMw. TT" 제외)
    if (!(line.match(/[A-Za-zÀ-ỹ]{4,}/g) || []).some((w) => /[aeiouyà-ỹ]/i.test(w))) continue;
    const text = line.replace(/[|\\]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    // 소문자·숫자로 시작하거나 앞 품명의 괄호가 안 닫혔으면 앞 품목의 이어지는 줄, 아니면 다음 품목의 앞부분
    const last = items[items.length - 1];
    const continues = last && prefix.length === 0 && (/^[a-zà-ỹ0-9(]/.test(text) || (last.name.split('(').length > last.name.split(')').length));
    if (continues) last.name = `${last.name} ${text}`.slice(0, 120);
    else prefix.push(text);
  }

  let total = 0;
  let tax = 0;
  const grandLine = [...lines].reverse().find((l) => GRAND.test(l) && moneyTokens(l).length > 0);
  if (grandLine) {
    const v = moneyTokens(grandLine.slice(grandLine.search(GRAND))).map((t) => t.value);
    if (v.length >= 3) {
      tax = v[v.length - 2];
      total = v[v.length - 1];
    } else if (v.length === 2) {
      total = v[1];
      tax = v[1] - v[0] > 0 ? v[1] - v[0] : 0;
    } else total = v[0] || 0;
  }
  if (!total) {
    // '총계' 줄이 워터마크에 깨졌을 때: 세율별 줄 'Tiền chịu thuế suất 8%: 세전 세액 합계'에서 읽는다
    const rateLine = [...lines].reverse().find((l) => {
      const m = l.match(/thu[ếe]\s*su[ấa]t\s*\d+\s*%\s*:?(.*)$/i);
      if (!m) return false;
      const v = moneyTokens(m[1]).map((t) => t.value);
      return v.length >= 3 && v[v.length - 1] > 0;
    });
    if (rateLine) {
      const v = moneyTokens(rateLine.replace(/^.*?thu[ếe]\s*su[ấa]t\s*\d+\s*%\s*:?/i, '')).map((t) => t.value);
      tax = v[v.length - 2];
      total = v[v.length - 1];
    }
  }

  return { vendorName, date, items, total, tax, taxId, kind: 'invoice' };
}
