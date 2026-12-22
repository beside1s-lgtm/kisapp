/**
 * 베트남 계좌이체 QR(VietQR, NAPAS 규격) 읽기·만들기와 은행 앱 열기 주소.
 * QR은 기기 안에서 만든다 (계좌 정보를 외부 QR 서비스로 보내지 않음).
 */

/** QR에서 읽은 받는 계좌 */
export interface VietQrAccount {
  bin: string;
  accountNo: string;
  /** 원본 QR의 계좌 정보 칸(38번) 그대로 — 금액만 바꿔 다시 만들 때 쓴다 */
  merchant: string;
}

/** 은행 식별번호(BIN) → [이름, 앱 열기 주소에 쓰는 은행 코드] */
const BANKS: Record<string, [string, string]> = {
  '970415': ['VietinBank', 'icb'],
  '970436': ['Vietcombank', 'vcb'],
  '970418': ['BIDV', 'bidv'],
  '970405': ['Agribank', 'vba'],
  '970448': ['OCB', 'ocb'],
  '970422': ['MBBank', 'mb'],
  '970407': ['Techcombank', 'tcb'],
  '970416': ['ACB', 'acb'],
  '970432': ['VPBank', 'vpb'],
  '970423': ['TPBank', 'tpb'],
  '970403': ['Sacombank', 'stb'],
  '970437': ['HDBank', 'hdb'],
  '970454': ['VietCapitalBank', 'vccb'],
  '970429': ['SCB', 'scb'],
  '970441': ['VIB', 'vib'],
  '970443': ['SHB', 'shb'],
  '970431': ['Eximbank', 'eib'],
  '970426': ['MSB', 'msb'],
  '546034': ['CAKE', 'cake'],
  '546035': ['Ubank', 'ubank'],
  '971005': ['ViettelMoney', 'vtlmoney'],
  '963388': ['Timo', 'timo'],
  '971011': ['VNPTMoney', 'vnptmoney'],
  '970400': ['SaigonBank', 'sgicb'],
  '970409': ['BacABank', 'bab'],
  '970412': ['PVcomBank', 'pvcb'],
  '971133': ['PVcomBank Pay', 'pvdb'],
  '971025': ['MoMo', 'momo'],
  '970414': ['MBV', 'mbv'],
  '970419': ['NCB', 'ncb'],
  '970424': ['신한은행 베트남', 'shbvn'],
  '970425': ['ABBANK', 'abb'],
  '970427': ['VietABank', 'vab'],
  '970428': ['NamABank', 'nab'],
  '970430': ['PGBank', 'pgb'],
  '970433': ['VietBank', 'vietbank'],
  '970438': ['BaoVietBank', 'bvb'],
  '970440': ['SeABank', 'seab'],
  '970446': ['COOPBANK', 'coopbank'],
  '970449': ['LPBank', 'lpb'],
  '970452': ['KienLongBank', 'klb'],
  '668888': ['KBank', 'kbank'],
  '970467': ['하나은행 하노이', 'kebhanahn'],
  '168999': ['CUBHCM', 'cubhcm'],
  '977777': ['MAFC', 'mafc'],
  '963326': ['TNEX', 'tnex'],
  '971101': ['ZaloPay', 'zalopay'],
  '971022': ['BaoKim', 'baokim'],
  '970466': ['하나은행 호치민', 'kebhanahcm'],
  '999888': ['VBSP', 'vbsp'],
  '971032': ['MVAS', 'mvas'],
  '963669': ['ICBC', 'icbc'],
  '963686': ['ESUN', 'esun'],
  '970465': ['BSP', 'bsp'],
  '963688': ['BOCHK', 'bochk'],
  '963668': ['BNP HN', 'bnp hn'],
  '555666': ['BIDC', 'bidc'],
  '963666': ['BNP HCM', 'bnp hcm'],
  '970434': ['IndovinaBank', 'ivb'],
  '970444': ['CBBank', 'cbb'],
  '422589': ['CIMB', 'cimb'],
  '796500': ['DBSBank', 'dbs'],
  '970406': ['Vikki', 'vikki'],
  '970408': ['GPBank', 'gpb'],
  '970442': ['HongLeong', 'hlbvn'],
  '458761': ['HSBC', 'hsbc'],
  '970455': ['IBK기업은행 하노이', 'ibk - hn'],
  '970456': ['IBK기업은행 호치민', 'ibk - hcm'],
  '533948': ['Citibank', 'citibank'],
  '801011': ['농협은행 하노이', 'nhb hn'],
  '970439': ['PublicBank', 'pbvn'],
  '970410': ['StandardChartered', 'scvn'],
  '970458': ['UnitedOverseas', 'uob'],
  '970421': ['VRB', 'vrb'],
  '970457': ['우리은행 베트남', 'wvn'],
  '970462': ['국민은행 하노이', 'kbhn'],
  '970463': ['국민은행 호치민', 'kbhcm'],
};

export const vietBankName = (bin: string) => BANKS[bin]?.[0] || `은행 코드 ${bin}`;

/** "길이 붙은 칸" 나열(EMV TLV)을 읽는다. 형식이 깨진 곳에서 멈춘다. */
function readFields(s: string): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  while (i + 4 <= s.length) {
    const head = s.slice(i, i + 4);
    if (!/^\d{4}$/.test(head)) break;
    const len = Number(head.slice(2));
    const value = s.slice(i + 4, i + 4 + len);
    if (value.length < len) break;
    out.set(head.slice(0, 2), value);
    i += 4 + len;
  }
  return out;
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

/** CRC-16/CCITT-FALSE */
export function crc16(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** VietQR 계좌이체 QR이면 계좌를 돌려주고, 다른 QR이면 null */
export function parseVietQr(text: string): VietQrAccount | null {
  const merchant = readFields(text.trim()).get('38');
  if (!merchant) return null;
  const m = readFields(merchant);
  if (m.get('00')?.toUpperCase() !== 'A000000727') return null;
  const to = readFields(m.get('01') || '');
  const bin = to.get('00') || '';
  const accountNo = to.get('01') || '';
  // 카드번호로 받는 QR(QRIBFTTC)은 계좌번호가 아니므로 다루지 않는다
  if (!/^\d{6}$/.test(bin) || !/^[A-Za-z0-9]{1,19}$/.test(accountNo) || (m.get('02') || 'QRIBFTTA') !== 'QRIBFTTA') return null;
  return { bin, accountNo, merchant };
}

/** 이체 내용: 은행 앱이 받는 영문·숫자·빈칸만, 최대 25자 */
const cleanMemo = (s: string) => s.replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, 25);

/** 금액(동)과 이체 내용이 들어간 QR 문자열 */
export function buildVietQr(account: Pick<VietQrAccount, 'merchant'>, amountVnd: number, memo: string): string {
  const note = cleanMemo(memo);
  const body = [
    field('00', '01'),
    field('01', '12'),
    field('38', account.merchant),
    field('53', '704'),
    field('54', String(Math.round(amountVnd))),
    field('58', 'VN'),
    note ? field('62', field('08', note)) : '',
    '6304',
  ].join('');
  return body + crc16(body);
}

export interface BankApp {
  id: string;
  name: string;
  /** 앱을 열 때 계좌·금액까지 채워 주는 은행 (vietqr.io 앱 목록, 2026-12-22 기준) */
  autofill?: boolean;
}

export const DEFAULT_BANK_APP = 'shbvn';
export const BANK_APPS: BankApp[] = [
  { id: 'shbvn', name: '신한은행 베트남 (SOL)' },
  { id: 'wvn', name: '우리은행 베트남 (WON)' },
  { id: 'mb', name: 'MB Bank', autofill: true },
  { id: 'icb', name: 'VietinBank iPay', autofill: true },
  { id: 'bidv', name: 'BIDV SmartBanking', autofill: true },
  { id: 'ocb', name: 'OCB OMNI', autofill: true },
  { id: 'acb', name: 'ACB ONE', autofill: true },
  { id: 'vcb', name: 'VCB Digibank' },
  { id: 'vba', name: 'Agribank Plus' },
  { id: 'tcb', name: 'Techcombank Mobile' },
  { id: 'vpb', name: 'VPBank NEO' },
  { id: 'cake', name: 'CAKE - Ngân hàng số' },
  { id: 'tpb', name: 'TPBank Mobile' },
  { id: 'lpb', name: 'LPBank' },
  { id: 'timo', name: 'Timo - Ngân hàng số by BVBank' },
  { id: 'vib-2', name: 'MyVIB' },
  { id: 'hdb', name: 'HDBank' },
  { id: 'shb', name: 'SHB SAHA' },
  { id: 'seab', name: 'SeAMobile' },
  { id: 'scb', name: 'SCB Mobile Banking' },
  { id: 'nab', name: 'Nam A Bank Open Banking' },
  { id: 'abb', name: 'ABBank' },
  { id: 'eib', name: 'Eximbank EDigi' },
  { id: 'coopbank', name: 'Co-opBank Mobile Banking' },
  { id: 'pvcb', name: 'PVConnect' },
  { id: 'klb', name: 'KienlongBank Plus' },
  { id: 'bvb', name: 'BAOVIET Smart' },
  { id: 'vab', name: 'Vietbank Digital Plus' },
  { id: 'ncb', name: 'NCB iziMobile' },
  { id: 'mbv', name: 'MBV Bank' },
  { id: 'pbvn', name: 'PB engage VN' },
  { id: 'sgicb', name: 'SAIGONBANK Smart Banking' },
  { id: 'cimb', name: 'Octo by CIMB Vietnam' },
];

/**
 * 은행 앱을 여는 주소 (vietqr.io 무료 연결 서비스).
 * 금액을 채워 주는 은행에만 계좌·금액을 넘기고, 나머지는 앱만 연다.
 */
export function bankAppLink(app: BankApp, to: Pick<VietQrAccount, 'bin' | 'accountNo'>, amountVnd: number, memo: string): { url: string; filled: boolean } {
  const q = new URLSearchParams({ app: app.id });
  const code = BANKS[to.bin]?.[1];
  const filled = !!app.autofill && !!code;
  if (filled) {
    q.set('ba', `${to.accountNo}@${code}`);
    q.set('am', String(Math.round(amountVnd)));
    q.set('tn', cleanMemo(memo));
  }
  return { url: `https://dl.vietqr.io/pay?${q}`, filled };
}
