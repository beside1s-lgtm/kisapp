import { parseOrderScreenshot, parseVatInvoice } from './receiptFormats';

/**
 * 검수조서 영수증 자동 작성 — OCR 글자에서 납품처·날짜·품목·합계를 뽑는 순수 규칙
 * 베트남(VND) 영수증과 한국어 영수증의 흔한 줄 형식을 다룬다. 확실하지 않은 값은 비워 두고 사람이 고친다.
 */

export interface ParsedReceiptItem {
  name: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface ParsedReceipt {
  vendorName: string;
  /** yyyy-MM-dd, 못 찾으면 '' */
  date: string;
  items: ParsedReceiptItem[];
  /** 영수증에 찍힌 최종 합계 (못 찾으면 0) */
  total: number;
  /** 부가세(VAT) 금액 (못 찾으면 0) */
  tax: number;
  /** 사업자등록번호·MST (중복 확인용, 없으면 '') */
  taxId: string;
  /** 읽어 낸 형식: 일반 영수증 / 쇼핑몰 주문 화면 / 전자 부가세 계산서 */
  kind?: 'receipt' | 'order' | 'invoice';
}

/** 합계·결제·주소 등 품목이 아닌 줄 */
const NON_ITEM =
  /(t[ổo]ng|c[ộo]ng|thanh\s*to[áa]n|ti[ềe]n\s*(m[ặa]t|th[ừu]a|kh[áa]ch)|th[ốo]i|chi[ếe]t\s*kh[ấa]u|gi[ảa]m\s*gi[áa]|vat|thu[ếe]|mst|m[ãa]\s*s[ốo]|[đd]i[ệe]n\s*tho[ạa]i|[đd]t\s*[:：]|tel|fax|hotline|[đd][ịi]a\s*ch[ỉi]|h[óo]a\s*[đd][ơo]n|s[ốo]\s*(hd|h[đd]|phi[ếe]u|ct)|ng[àa]y|gi[ờo]|thu\s*ng[âa]n|nh[âa]n\s*vi[êe]n|b[àa]n\s*s[ốo]|qu[ầa]y|c[ảa]m\s*[ơo]n|total|sub\s*total|amount\s*due|cash|change|card|visa|discount|tax|payment|receipt|invoice|date|time|address|합\s*계|총\s*액|총\s*합|소\s*계|부가세|과세|면세|공급가|받은\s*금액|거스름|현금|카드|결제|승인|할인|사업자|대표|주소|전화|일시|영수증|감사)/i;

const TOTAL_LINE =
  /(t[ổo]ng\s*(c[ộo]ng|ti[ềe]n|thanh\s*to[áa]n)?|thanh\s*to[áa]n|total|amount\s*due|합\s*계|총\s*액|총\s*합|결제\s*금액|받을\s*금액)/i;
const SUBTOTAL_LINE = /(sub\s*total|t[ạa]m\s*t[íi]nh|소\s*계|공급가)/i;
const TAX_LINE = /(vat|thu[ếe]\s*(gtgt)?|부가세|tax)/i;
const CHANGE_LINE = /(th[ốo]i|ti[ềe]n\s*(th[ừu]a|kh[áa]ch)|change|cash|거스름|받은\s*금액|현금)/i;

/** 표 머리글 줄 (Tên hàng / SL / Đơn giá / 품명 / 단가 …) */
const HEADER_LINE =
  /(t[êe]n\s*(h[àa]ng|s[ảa]n\s*ph[ẩa]m|m[ặa]t\s*h[àa]ng)|[đd][ơo]n\s*gi[áa]|th[àa]nh\s*ti[ềe]n|s[ốo]\s*l[ưu][ợo]ng|\bsl\b|\bdvt\b|description|\bqty\b|unit\s*price|품\s*명|상품명|단\s*가|수\s*량)/i;

const pad = (n: number) => String(n).padStart(2, '0');

/** "25.000" / "25,000" / "1.250.000đ" / "25000" → 숫자 토큰 */
function numberTokens(line: string): number[] {
  const out: number[] = [];
  const re = /\d{1,3}(?:[.,]\d{3})+(?![.,]?\d)|\d+(?:[.,]\d{1,2})?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const raw = m[0];
    // 1.000 / 1,000 단위 구분 → 정수, 그 밖의 소수(1.5)는 수량으로 본다
    const v = /^\d{1,3}(?:[.,]\d{3})+$/.test(raw) ? Number(raw.replace(/[.,]/g, '')) : Number(raw.replace(',', '.'));
    if (Number.isFinite(v)) out.push(v);
  }
  return out;
}

function letters(s: string): number {
  return (s.match(/[A-Za-zÀ-ỹ가-힣]/g) || []).length;
}

/** 줄 끝에서 수량·단가·금액으로 쓴 숫자 used개를 떼어 낸 품명 (모델 번호 "HP 680"은 남긴다) */
function nameWithout(line: string, used: number): string {
  let rest = line.replace(/\s*[đ₫]\s*$/i, '');
  for (let i = 0; i < used; i++) {
    rest = rest.replace(/\s*[x×*]?\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?)\s*(đ|₫|vnd|원)?\s*[x×*]?\s*$/i, '');
  }
  return rest
    .replace(/^\s*\d{1,3}[.)]\s+/, '') // 순번 "1. "
    .replace(/[|:;_~]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, b * 0.005);

/** 숫자 묶음에서 수량·단가·금액을 고른다 (앞뒤 순서가 영수증마다 다름) */
function pickQtyPrice(nums: number[]): { qty: number; unitPrice: number; amount: number; used: number } | null {
  const tail = nums.slice(-3);
  if (tail.length === 3) {
    const [a, b, c] = tail;
    if (a > 0 && a <= 999 && near(a * b, c)) return { qty: a, unitPrice: b, amount: c, used: 3 }; // 수량 단가 금액
    if (b > 0 && b <= 999 && near(a * b, c)) return { qty: b, unitPrice: a, amount: c, used: 3 }; // 단가 수량 금액
  }
  if (tail.length >= 2) {
    const [a, b] = tail.slice(-2);
    if (a > 0 && a <= 999 && b >= 1000) {
      if (Number.isInteger(b / a)) return { qty: a, unitPrice: b / a, amount: b, used: 2 }; // 수량 금액
      return { qty: a, unitPrice: b, amount: a * b, used: 2 }; // 수량 × 단가 (금액 줄 없음)
    }
    if (a >= 1000 && near(a, b)) return { qty: 1, unitPrice: a, amount: b, used: 2 }; // 단가 = 금액
  }
  const last = nums[nums.length - 1];
  if (last >= 1000) {
    // 앞의 숫자들이 맞지 않으면 마지막 금액만 쓰고 수량 1 (검증 표시로 사람이 확인)
    const qtyGuess = tail.length === 3 && tail[0] > 0 && tail[0] <= 999 ? tail[0] : 1;
    const unit = tail.length === 3 ? tail[1] : last;
    return { qty: qtyGuess, unitPrice: unit, amount: last, used: tail.length === 3 ? 3 : 1 };
  }
  return null;
}

function findDate(lines: string[]): string {
  for (const l of lines) {
    let m = l.match(/(20\d{2})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})/);
    if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
    m = l.match(/\b(\d{1,2})[-./](\d{1,2})[-./](20\d{2}|\d{2})\b/); // 베트남: 일/월/년
    if (m) {
      const y = m[3].length === 2 ? `20${m[3]}` : m[3];
      const d = +m[1];
      const mo = +m[2];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${pad(mo)}-${pad(d)}`;
    }
  }
  return '';
}

function findTaxId(lines: string[]): string {
  for (const l of lines) {
    const m = l.match(/(mst|m[ãa]\s*s[ốo]\s*thu[ếe]|tax\s*code|사업자\s*(등록)?\s*번호)\s*[:：.]?\s*([\d\s-]{9,16})/i);
    if (m) return m[3].replace(/\D/g, '');
  }
  return '';
}

function findVendor(lines: string[]): string {
  for (const l of lines.slice(0, 5)) {
    const t = l.replace(/[|_~=*#]+/g, ' ').trim();
    if (letters(t) < 3) continue;
    if (/(h[óo]a\s*[đd][ơo]n|phi[ếe]u|receipt|invoice|영수증|[đd][ịi]a\s*ch[ỉi]|address|tel|[đd]t\b|mst|주소|전화)/i.test(t)) continue;
    return t.replace(/\s{2,}/g, ' ').slice(0, 60);
  }
  return '';
}

/** 그 줄의 금액 후보 중 가장 큰 값 */
function maxMoney(line: string): number {
  const nums = numberTokens(line).filter((n) => n >= 1000);
  return nums.length ? Math.max(...nums) : 0;
}

export function parseReceiptText(text: string): ParsedReceipt {
  const lines = text
    .split(/\r?\n/)
    // Tesseract는 한글을 글자마다 띄어 읽는 일이 많다 ("다 이 소") → 한글 사이 공백을 붙인다
    .map((l) => l.replace(/\s+/g, ' ').replace(/([가-힣])\s(?=[가-힣])/g, '$1').trim())
    .filter(Boolean);

  // 형식별 전용 규칙 먼저 (주문 화면 캡처 · 전자 부가세 계산서)
  const special = parseVatInvoice(lines) || parseOrderScreenshot(lines);
  if (special) return special;

  let total = 0;
  let tax = 0;
  const items: ParsedReceiptItem[] = [];
  let pendingName = '';

  lines.forEach((line) => {
    if (TOTAL_LINE.test(line) && !SUBTOTAL_LINE.test(line) && !CHANGE_LINE.test(line)) {
      const v = maxMoney(line);
      if (v > total) total = v;
      pendingName = '';
      return;
    }
    if (TAX_LINE.test(line) && !TOTAL_LINE.test(line)) {
      const v = maxMoney(line);
      if (v > 0) tax = v;
      pendingName = '';
      return;
    }
    if (NON_ITEM.test(line) || SUBTOTAL_LINE.test(line) || HEADER_LINE.test(line)) {
      pendingName = '';
      return;
    }

    const nums = numberTokens(line);
    const hasMoney = nums.some((n) => n >= 1000);

    if (!hasMoney) {
      // 품명만 있는 줄 → 다음 줄의 수량·금액과 합친다
      if (letters(line) >= 2) pendingName = pendingName ? `${pendingName} ${line}`.slice(0, 80) : line;
      return;
    }

    const picked = pickQtyPrice(nums);
    if (!picked) return;
    const { used, ...values } = picked;
    const name = nameWithout(line, used);
    const itemName = letters(name) >= 2 ? (pendingName && letters(name) < 4 ? `${pendingName} ${name}` : name) : pendingName;
    pendingName = '';
    if (!itemName) return;
    items.push({ name: itemName.slice(0, 80), ...values });
  });

  return { vendorName: findVendor(lines), date: findDate(lines), items, total, tax, taxId: findTaxId(lines), kind: 'receipt' };
}

/** 품목 금액이 단가 × 수량과 맞는지 */
export function itemMismatch(item: Pick<ParsedReceiptItem, 'qty' | 'unitPrice' | 'amount'>): boolean {
  return Math.round(item.qty * item.unitPrice) !== Math.round(item.amount);
}

export type ReceiptCheck = 'match' | 'match_with_tax' | 'mismatch' | 'no_total';

/** 품목 금액 합 (+부가세) = 영수증 합계 검증 */
export function checkReceiptTotal(items: Pick<ParsedReceiptItem, 'amount'>[], total: number, tax: number): ReceiptCheck {
  if (!total) return 'no_total';
  const sum = items.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  if (near(sum, total)) return 'match';
  if (tax > 0 && near(sum + tax, total)) return 'match_with_tax';
  return 'mismatch';
}

/** 중복 영수증 판별 키 (사업자번호 또는 상호 + 날짜 + 합계) */
export function receiptKey(r: Pick<ParsedReceipt, 'taxId' | 'vendorName' | 'date' | 'total'>): string {
  if (!r.total || !r.date) return '';
  return `${r.taxId || r.vendorName.replace(/\s+/g, '').toLowerCase()}|${r.date}|${r.total}`;
}
