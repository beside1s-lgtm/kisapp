/**
 * 물품 검수조서 출력물 생성 (화면 미리보기 · 독립 팝업 인쇄 공용 단일 원천)
 * 1쪽 물품 검수 조서(서식 2) / 2쪽 영수증 등 지출 증빙서(서식 1, 사진 3장째부터 2장씩 쪽 추가) / 끝 쪽 검수 사진(사진이 있을 때만)
 * - 표 테두리는 인쇄·PDF 변환 시 유실되지 않도록 모두 인라인 스타일로 넣는다.
 * - 검수자·입회자 서명 이미지는 "(서명)" 위에 도장처럼 겹쳐 찍는다.
 */
import type { ApprovalDoc } from '@/lib/types';
import type { InspectionData } from '@/lib/types/inspection';
import {
  computeTotals,
  formatKoreanDate,
  formatVnd,
  photoGridLayout,
  spacedName,
  computeInvoice,
  displayUnitPrice,
  formatRate,
} from './inspectionRules';

export interface InspectionPrintInput {
  data: InspectionData;
  inspectorName: string;
  inspectorSignature?: string;
  witnessName: string;
  witnessSignature?: string; // 교감 결재(승인) 후에만 채워진다
}

/** 결재 문서 → 출력 입력값 (교감 서명은 승인 완료된 경우에만) */
export function inspectionPrintInputFromDoc(doc: ApprovalDoc): InspectionPrintInput | null {
  const data = doc.inspectionData;
  if (!data) return null;
  const witness = doc.approvers?.[0];
  const witnessApproved = witness?.status === 'approved';
  return {
    data,
    inspectorName: doc.requesterName,
    inspectorSignature: doc.requesterSignature || '',
    witnessName: (witnessApproved ? witness?.approverName : '') || witness?.name || data.witnessName,
    witnessSignature: witnessApproved ? witness?.signature || '' : '',
  };
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 이미지 src 허용: https / blob / data:image 만 */
const safeSrc = (src: string | undefined) => {
  const s = String(src || '');
  return /^(https:|blob:|data:image\/)/i.test(s) ? esc(s) : '';
};

const B = 'border:1px solid #000000;';
const TABLE = `width:100%;border-collapse:collapse;table-layout:fixed;${B}`;
const TH = `${B}background:#f2f2f2;font-weight:700;text-align:center;padding:1.2mm 1mm;white-space:nowrap;`;
const TD = `${B}padding:1.2mm 1.5mm;height:8mm;word-break:keep-all;overflow-wrap:anywhere;`;

const SHEET_PAD_MM = 18;
const SHEET_INNER_H = 297 - 1 - SHEET_PAD_MM * 2; // 인쇄 시 빈 쪽이 생기지 않도록 1mm 여유

export const INSPECTION_SHEET_CSS = `
.insp-sheet { width:210mm; min-height:296mm; box-sizing:border-box; padding:${SHEET_PAD_MM}mm; background:#fff; color:#000;
  font-family:'Noto Sans KR','Malgun Gothic','맑은 고딕',sans-serif; font-size:11pt; line-height:1.45; display:flex; flex-direction:column;
  -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.insp-sheet.insp-fixed { height:296mm; overflow:hidden; }
.insp-sheet * { box-sizing:border-box; }
.insp-title { text-align:center; font-size:22pt; font-weight:800; letter-spacing:0.6em; text-indent:0.6em; margin:6mm 0 10mm; }
.insp-fields { font-size:12pt; line-height:2.1; padding-left:2mm; }
.insp-fields b { font-weight:600; display:inline-block; min-width:24mm; }
.insp-subtitle { text-align:center; font-size:14pt; font-weight:700; letter-spacing:0.5em; text-indent:0.5em; margin:7mm 0 3mm; }
.insp-bottom { margin-top:auto; padding-top:8mm; }
.insp-statement { text-align:center; font-size:13pt; }
.insp-date { text-align:center; font-size:13pt; margin-top:5mm; }
.insp-signs { margin:11mm auto 2mm; width:150mm; display:flex; flex-direction:column; gap:5mm; font-size:12pt; }
.insp-sign-row { display:flex; align-items:center; white-space:nowrap; }
.insp-sign-row .r { width:22mm; font-weight:700; }
.insp-sign-row .p { width:40mm; }
.insp-sign-row .n { flex:1; }
.insp-sign-slot { position:relative; display:inline-flex; align-items:center; justify-content:center; width:24mm; height:13mm; }
.insp-sign-slot img { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); max-height:17mm; max-width:34mm; object-fit:contain; mix-blend-mode:multiply; }
.insp-head { display:flex; align-items:baseline; justify-content:center; gap:4mm; padding:3mm 0; border-bottom:1px solid #000; }
.insp-head .t { font-size:18pt; font-weight:800; letter-spacing:0.5em; text-indent:0.5em; }
.insp-head .note { font-size:10pt; color:#B01E23; }
.insp-guide { color:#9a9a9a; font-size:11pt; }
.insp-cell-img { display:block; margin:0 auto; max-width:100%; object-fit:contain; }
.insp-caption { text-align:center; font-size:9.5pt; height:6mm; line-height:6mm; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
`;

function signRow(role: string, position: string, name: string, signature?: string) {
  const src = safeSrc(signature);
  return `<div class="insp-sign-row">
    <span class="r">${esc(role)}</span>
    <span class="p">직책 - ${esc(position)}</span>
    <span class="n">성명 :&nbsp;&nbsp;${esc(spacedName(name))}&nbsp;&nbsp;
      <span class="insp-sign-slot">(서명)${src ? `<img src="${src}" alt="서명" />` : ''}</span>
    </span>
  </div>`;
}

function inspectionReportPage(input: InspectionPrintInput): string {
  const { data } = input;
  const totals = computeTotals(data.items);
  const inv = computeInvoice(data);
  const vendorNames = data.vendors.map((v) => v.name.trim()).filter(Boolean).join(', ');
  const deliveryDates = Array.from(new Set(data.vendors.map((v) => v.deliveryDate).filter(Boolean)))
    .sort()
    .map(formatKoreanDate)
    .join(', ');

  const MIN_ROWS = 5;
  const itemRows = data.items
    .map(
      (it) => `<tr>
      <td style="${TD}">${esc(it.name)}</td>
      <td style="${TD}">${esc(it.model)}</td>
      <td style="${TD}text-align:center;">${esc(it.unit)}</td>
      <td style="${TD}text-align:center;">${esc(formatVnd(it.contractQty))}</td>
      <td style="${TD}text-align:center;">${esc(formatVnd(it.inspectedQty))}</td>
      <td style="${TD}text-align:right;">${esc(formatVnd(displayUnitPrice(it)))}</td>
      <td style="${TD}text-align:right;">${esc(formatVnd(it.amount))}</td>
    </tr>`
    )
    .join('');
  // 품목 칸은 5줄 고정 — 남는 칸의 첫 줄에 '이하 여백', 나머지는 빈 줄 (검수조서가 1장을 넘지 않도록)
  const blankCount = Math.max(0, MIN_ROWS - data.items.length);
  const blankRows = Array.from({ length: blankCount })
    .map((_, i) =>
      i === 0
        ? `<tr><td colspan="7" style="${TD}text-align:center;color:#000;letter-spacing:0.3em;">이하 여백</td></tr>`
        : `<tr>${Array.from({ length: 7 }).map(() => `<td style="${TD}"></td>`).join('')}</tr>`
    )
    .join('');

  return `<div class="insp-sheet">
    <div class="insp-title">물품검수조서</div>
    <div class="insp-fields">
      <div><b>1. 사업명</b> : ${esc(data.projectName)}</div>
      <div><b>2. 납품처</b> : ${esc(vendorNames)}</div>
      <div><b>3. 납 품 일</b> : ${esc(deliveryDates)}</div>
      <div><b>4. 검 수 일</b> : ${esc(formatKoreanDate(data.inspectionDate))}</div>
    </div>
    <div class="insp-subtitle">검수내역</div>
    <table style="${TABLE}">
      <colgroup><col style="width:25%" /><col style="width:15%" /><col style="width:7%" /><col style="width:10%" /><col style="width:10%" /><col style="width:15%" /><col style="width:18%" /></colgroup>
      <thead><tr>
        <th style="${TH}">품 명</th><th style="${TH}">모델명</th><th style="${TH}">단위</th>
        <th style="${TH}">계약 수량</th><th style="${TH}">검수 수량</th><th style="${TH}">단가</th><th style="${TH}">금액</th>
      </tr></thead>
      <tbody>
        ${itemRows}${blankRows}
        <tr>
          <td colspan="3" style="${TD}text-align:center;font-weight:700;letter-spacing:1em;text-indent:1em;">계</td>
          <td style="${TD}text-align:center;font-weight:700;">${esc(formatVnd(totals.contractQty))}</td>
          <td style="${TD}text-align:center;font-weight:700;">${esc(formatVnd(totals.inspectedQty))}</td>
          <td style="${TD}"></td>
          <td style="${TD}text-align:right;font-weight:700;">${esc(formatVnd(totals.amount))}</td>
        </tr>${
          inv.taxEnabled
            ? `<tr>
          <td colspan="6" style="${TD}text-align:center;font-weight:700;">세금 (${esc(formatRate(inv.rate))}%)</td>
          <td style="${TD}text-align:right;font-weight:700;">${esc(formatVnd(inv.tax))}</td>
        </tr>
        <tr>
          <td colspan="6" style="${TD}text-align:center;font-weight:700;">최종 금액 (세금 포함)</td>
          <td style="${TD}text-align:right;font-weight:700;">${esc(formatVnd(inv.grand))}</td>
        </tr>`
            : ''
        }
      </tbody>
    </table>
    <div class="insp-bottom">
      <div class="insp-statement">위와 같이 검수 하였습니다.</div>
      <div class="insp-date">${esc(formatKoreanDate(data.inspectionDate))}</div>
      <div class="insp-signs">
        ${signRow('검수자', data.inspectorPosition || '교사', input.inspectorName, input.inspectorSignature)}
        ${signRow('입회자', data.witnessPosition || '교감', input.witnessName, input.witnessSignature)}
      </div>
    </div>
  </div>`;
}

/** 영수증 사진은 한 쪽에 최대 2장 — 작게 줄어 안 보이는 일이 없도록 */
const RECEIPTS_PER_PAGE = 2;

/** 사진 1~2장을 나란히 담는 칸 (높이 h mm) */
function receiptPhotoArea(photos: { url: string }[], h: number): string {
  const cols = Math.max(1, photos.length);
  const cellH = h - 6;
  const cells = photos
    .map(
      (p) => `<div style="height:${cellH}mm;display:flex;align-items:center;justify-content:center;padding:1.5mm;">
          <img class="insp-cell-img" src="${safeSrc(p.url)}" style="max-height:${cellH - 3}mm;" alt="영수증" /></div>`
    )
    .join('');
  return `<div style="height:${h}mm;padding:3mm 2mm;display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));align-content:start;">${cells}</div>`;
}

/** 영수증 쪽: 첫 쪽(결제 표 + 사진 2장) + 사진이 남으면 2장씩 이어지는 쪽 */
function receiptPages(input: InspectionPrintInput): string[] {
  const { data } = input;
  const payments = data.payments;
  const payTotal = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  // 명의자 칸은 이름·계좌 등 여러 줄 가능 — 줄 수만큼 행 높이 계산
  const rowLines = payments.map((p) => Math.max(1, String(p.holder || '').split('\n').length));
  const tableH = 9 + rowLines.reduce((s, n) => s + Math.max(9, 5 * n + 3), 0) + 9;
  const titleH = 16;
  const noteH = 7;
  const areaH = SHEET_INNER_H - titleH - noteH - tableH - 4;

  let area = `<div style="height:${areaH}mm;display:flex;align-items:center;justify-content:center;">
    <span class="insp-guide">(영수증 부착)</span></div>`;
  const photos = data.receiptMode === 'photo' ? data.receiptPhotos.filter((p) => safeSrc(p.url)) : [];
  if (photos.length > 0) area = receiptPhotoArea(photos.slice(0, RECEIPTS_PER_PAGE), areaH);

  const payRows = payments
    .map(
      (p) => `<tr>
      <td style="${TD}text-align:center;font-size:11pt;">${esc(p.method)}</td>
      <td style="${TD}text-align:center;font-size:11pt;white-space:pre-line;line-height:1.3;">${esc(p.holder)}</td>
      <td style="${TD}text-align:center;font-size:11pt;">${esc(formatVnd(p.amount))}</td>
    </tr>`
    )
    .join('');

  const title = (suffix = '') =>
    `<div style="height:${titleH}mm;display:flex;align-items:center;justify-content:center;font-size:20pt;font-weight:800;letter-spacing:0.6em;text-indent:0.6em;">영수증${suffix}</div>`;

  // 3장째부터는 2장씩 이어지는 쪽 (결제 표 없이 사진만 크게)
  const more: string[] = [];
  for (let i = RECEIPTS_PER_PAGE; i < photos.length; i += RECEIPTS_PER_PAGE) {
    const pageNo = i / RECEIPTS_PER_PAGE + 1;
    more.push(`<div class="insp-sheet insp-fixed">
    <div style="${B}display:flex;flex-direction:column;height:${SHEET_INNER_H}mm;padding:0 3mm;">
      ${title(`<span style="font-size:12pt;font-weight:600;letter-spacing:0;margin-left:2mm;">(${pageNo})</span>`)}
      ${receiptPhotoArea(photos.slice(i, i + RECEIPTS_PER_PAGE), SHEET_INNER_H - titleH)}
    </div>
  </div>`);
  }

  const first = `<div class="insp-sheet insp-fixed">
    <div style="${B}display:flex;flex-direction:column;height:${SHEET_INNER_H}mm;padding:0 3mm;">
      ${title()}
      <div style="height:${noteH}mm;font-size:10.5pt;">※ 품의서 출력 후 함께 제출</div>
      <table style="${TABLE}">
        <colgroup><col style="width:28%" /><col style="width:47%" /><col style="width:25%" /></colgroup>
        <thead><tr><th style="${TH}font-size:11pt;">카드종류</th><th style="${TH}font-size:11pt;">카드 명의자(입금자)</th><th style="${TH}font-size:11pt;">사용액</th></tr></thead>
        <tbody>
          ${payRows}
          <tr>
            <td colspan="2" style="${TD}text-align:center;font-size:11pt;">계</td>
            <td style="${TD}text-align:center;font-size:11pt;">${esc(formatVnd(payTotal))}</td>
          </tr>
        </tbody>
      </table>
      ${area}
    </div>
  </div>`;
  return [first, ...more];
}

function photoPage(input: InspectionPrintInput): string {
  const { data } = input;
  const photos = data.photos.filter((p) => safeSrc(p.url));
  const itemName = (id?: string) => data.items.find((it) => it.id === id)?.name || '';
  const { cols, rows } = photoGridLayout(photos.length);
  const titleH = 16;
  const gridH = SHEET_INNER_H - titleH;
  const cellH = gridH / rows;
  const imgH = cellH - 6 - 4; // 캡션 6mm, 여백

  const cells: string[] = [];
  for (let r = 0; r < rows; r++) {
    const tds: string[] = [];
    for (let c = 0; c < cols; c++) {
      const p = photos[r * cols + c];
      tds.push(
        p
          ? `<td style="${B}height:${cellH}mm;padding:1.5mm;vertical-align:middle;">
              <div style="height:${imgH}mm;display:flex;align-items:center;justify-content:center;">
                <img class="insp-cell-img" src="${safeSrc(p.url)}" style="max-height:${imgH}mm;" alt="검수 사진" />
              </div>
              <div class="insp-caption">${esc(itemName(p.itemId))}</div>
            </td>`
          : `<td style="${B}height:${cellH}mm;"></td>`
      );
    }
    cells.push(`<tr>${tds.join('')}</tr>`);
  }

  return `<div class="insp-sheet insp-fixed">
    <div style="height:${titleH}mm;display:flex;align-items:center;justify-content:space-between;">
      <span style="font-size:16pt;font-weight:800;letter-spacing:0.3em;">검수사진</span>
      <span style="font-size:10pt;">사업명 : ${esc(data.projectName)}</span>
    </div>
    <table style="${TABLE}">${cells.join('')}</table>
  </div>`;
}

/** 출력할 쪽(HTML) 목록: 검수조서 → 영수증 → 검수 사진(있을 때만) */
export function buildInspectionPages(input: InspectionPrintInput): string[] {
  const pages = [inspectionReportPage(input), ...receiptPages(input)];
  if (input.data.photos.some((p) => safeSrc(p.url))) pages.push(photoPage(input));
  return pages;
}

export function inspectionPrintTitle(data: InspectionData): string {
  const name = (data.projectName || '물품').replace(/[\\/:*?"<>|]/g, '').trim();
  return `검수조서_${name}_${data.inspectionDate || ''}`.replace(/_+$/, '');
}

/**
 * 독립 팝업 창에 전체 쪽을 넣고 이미지 로딩이 끝나면 인쇄 대화상자를 띄운다.
 * 팝업 <title>이 PDF 저장 파일명이 된다. 팝업이 막히면 false.
 */
export function printInspection(input: InspectionPrintInput): boolean {
  const pages = buildInspectionPages(input);
  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${esc(inspectionPrintTitle(input.data))}</title>
<style>
@page { size: A4 portrait; margin: 0; }
html, body { margin: 0; padding: 0; background: #ffffff; }
${INSPECTION_SHEET_CSS}
.insp-sheet { margin: 0 auto; page-break-after: always; break-after: page; }
.insp-sheet:last-child { page-break-after: auto; break-after: auto; }
table, tr, td, th { page-break-inside: avoid !important; }
</style>
</head>
<body>
${pages.join('\n')}
<script>
window.addEventListener('load', function () { setTimeout(function () { window.focus(); window.print(); }, 300); });
</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=1100');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
