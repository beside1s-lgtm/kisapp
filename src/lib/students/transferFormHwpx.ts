import JSZip from 'jszip';

/**
 * 전출/면제 원서(호치민시한국국제학교 양식, public/forms/transfer-exemption-form.hwpx)에
 * 학생 정보를 채워 한글(HWPX) 파일로 만든다.
 * 채우는 칸: 학년·반, 학생 이름, 성별, 사유 유형 (✔), 전출 연·월·일(예정일), 제출일자(오늘).
 * 주민등록번호·지역/학교명·서류 부수·보호자·전출확정일은 비워 둔다 (확정일은 학적 담당자가 기입).
 */
export const TRANSFER_FORM_URL = '/forms/transfer-exemption-form.hwpx';

export interface TransferFormInput {
  grade?: string | number | null;
  classNum?: string | number | null;
  name?: string | null;
  gender?: string | null;
  /** 신청 유형 → 사유란 (✔) 위치: 전출=1번, 면제=2번, 기타=3번 */
  type?: 'transfer' | 'exemption' | 'other' | null;
  /** 전출 예정일 yyyy-MM-dd */
  plannedDate?: string | null;
  /** 제출일자 yyyy-MM-dd */
  submitDate: string;
}

const esc = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 다양한 성별 표기 → '남' | '여' | '' */
export function normalizeGenderKo(g?: string | null): '남' | '여' | '' {
  const v = String(g || '').trim().toLowerCase();
  if (['male', 'm', '남', '남자', '남학생', '남성'].includes(v)) return '남';
  if (['female', 'f', '여', '여자', '여학생', '여성'].includes(v)) return '여';
  return '';
}

const ymdParts = (ymd?: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
  return m ? { y: m[1], m: String(Number(m[2])), d: String(Number(m[3])) } : null;
};

/** 양식 XML에 값 채우기 (찾지 못한 칸은 건드리지 않는다). 테스트용으로 export */
export function fillTransferFormXml(xml: string, input: TransferFormInput): { xml: string; filled: string[] } {
  let out = xml;
  const filled: string[] = [];
  const swap = (label: string, from: string | RegExp, to: string) => {
    const before = out;
    out = out.replace(from, to);
    if (out !== before) filled.push(label);
  };

  const grade = String(input.grade ?? '').trim();
  const cls = String(input.classNum ?? '').trim();
  if (grade || cls) {
    swap('학년반', '<hp:t>(     )학년 (     )반</hp:t>', `<hp:t>(  ${esc(grade || ' ')}  )학년 (  ${esc(cls || ' ')}  )반</hp:t>`);
  }

  const name = String(input.name || '').trim();
  if (name) {
    // 학생 이름 칸(행 3, 열 1)은 빈 문단: 셀 주소 바로 앞의 빈 run에 글자를 넣는다
    swap(
      '이름',
      /<hp:run charPrIDRef="(\d+)"\/>(<hp:linesegarray>(?:(?!<\/hp:subList>)[\s\S])*<\/hp:linesegarray><\/hp:p><\/hp:subList><hp:cellAddr colAddr="1" rowAddr="3"\/>)/,
      `<hp:run charPrIDRef="$1"><hp:t>${esc(name)}</hp:t></hp:run>$2`
    );
  }

  const gender = normalizeGenderKo(input.gender);
  if (gender) swap('성별', '<hp:t>남, 여</hp:t>', `<hp:t>${gender}</hp:t>`);

  // 사유란: '(       )' 칸이 위에서부터 1. 전출 / 2. 면제 / 3. 기타 순서로 3개 있다
  const typeIndex = input.type ? ({ transfer: 0, exemption: 1, other: 2 } as const)[input.type] : undefined;
  if (typeIndex !== undefined) {
    const blank = '<hp:t>(       )</hp:t>';
    const parts = out.split(blank);
    // 양식이 바뀌어 칸 수가 다르면 엉뚱한 곳에 표시하지 않도록 건너뛴다
    if (parts.length === 4) {
      out = parts.reduce(
        (acc, part, i) => (i === 0 ? part : acc + (i - 1 === typeIndex ? '<hp:t>(   ✔   )</hp:t>' : blank) + part),
        ''
      );
      filled.push('사유');
    }
  }

  const p = ymdParts(input.plannedDate);
  if (p) {
    swap(
      '전출일',
      '(        )년  (       )월  (       )일자로',
      `(  ${p.y}  )년  (  ${p.m}  )월  (  ${p.d}  )일자로`
    );
  }

  const s = ymdParts(input.submitDate);
  if (s) swap('제출일자', '<hp:t>20    년     월     일</hp:t>', `<hp:t>${s.y}년  ${s.m}월  ${s.d}일</hp:t>`);

  // 글자가 바뀐 문단의 줄 배치 정보가 남아 있으면 한글이 겹쳐 그릴 수 있어 지운다 (한글이 열 때 다시 계산)
  out = out.replace(/<hp:linesegarray>[\s\S]*?<\/hp:linesegarray>/g, '');
  return { xml: out, filled };
}

/** 양식을 내려받아 학생 정보를 채운 HWPX Blob을 만든다 */
export async function buildTransferFormHwpx(input: TransferFormInput): Promise<{ blob: Blob; filled: string[] }> {
  const res = await fetch(TRANSFER_FORM_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error('원서 양식 파일을 불러오지 못했습니다.');
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const entry = zip.file('Contents/section0.xml');
  if (!entry) throw new Error('원서 양식 형식이 올바르지 않습니다.');
  const { xml, filled } = fillTransferFormXml(await entry.async('string'), input);
  zip.file('Contents/section0.xml', xml);
  // HWPX 규격: mimetype은 첫 항목이며 압축하지 않는다
  const mimetype = zip.file('mimetype');
  if (mimetype) zip.file('mimetype', await mimetype.async('string'), { compression: 'STORE' });
  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/hwp+zip',
    compression: 'DEFLATE',
  });
  return { blob, filled };
}

/** 파일 이름: 전출면제원서_5학년2반_홍길동.hwpx */
export function transferFormFileName(input: Pick<TransferFormInput, 'grade' | 'classNum' | 'name'>): string {
  const safe = (v: unknown) => String(v ?? '').replace(/[\\/:*?"<>|\s]+/g, '');
  const cls = input.grade ? `_${safe(input.grade)}학년${safe(input.classNum)}반` : '';
  return `전출면제원서${cls}${input.name ? `_${safe(input.name)}` : ''}.hwpx`;
}
