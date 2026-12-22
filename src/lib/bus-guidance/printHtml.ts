/** 지도요청서·내부결재 기안문 인쇄 HTML (학교 양식 기준, 각각 A4 1쪽) */
import { koreanDate, koreanPeriod } from './logic';
import type { BusGuidanceDraft } from './types';

export interface ApprovalNames {
  author: string;
  deptHead: string;
  vicePrincipal: string;
  principal: string;
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const lines = (v: string) => esc(v.trim()).replace(/\n/g, '<br />');
const B = 'border: 1px solid #000000;';

const CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; background: #f1f5f9; color: #000; font-family: 'Noto Sans KR', 'Malgun Gothic', sans-serif; }
  .bar { text-align: center; padding: 10px; }
  .bar button { font-size: 14px; padding: 8px 18px; border-radius: 6px; border: 0; background: #2471b2; color: #fff; cursor: pointer; }
  .sheet { width: 210mm; min-height: 297mm; margin: 0 auto 12px; background: #fff; padding: 14mm 17mm; display: flex; flex-direction: column; }
  .slogan { text-align: center; font-size: 15px; }
  .logo { display: flex; justify-content: center; align-items: center; gap: 8px; margin: 8px 0 10px; }
  .logo img { height: 38px; }
  .logo b { display: block; font-size: 17px; line-height: 1.2; } .logo span { font-size: 9px; }
  h1 { font-size: 27px; text-align: center; margin: 0; padding-bottom: 6px; border-bottom: 1.5px solid #000; }
  table { width: 100%; border-collapse: collapse; }
  td, th { font-size: 14px; }
  .form { margin-top: 14px; flex: 1; }
  .form th { background: #d9d9d9; font-weight: 500; text-align: center; white-space: nowrap; }
  .form td, .form th { padding: 9px 8px; line-height: 1.75; }
  .msg p { margin: 0 0 4px; text-indent: 1em; line-height: 1.95; text-align: justify; }
  .sign { width: auto; margin-left: auto; } .sign td { border: none; padding: 3px 6px; font-size: 16px; white-space: nowrap; }
  .dept { text-align: center; font-size: 30px; font-weight: 700; margin-top: 22px; }
  .memo p { word-break: keep-all; margin: 0 0 12px; font-size: 15px; line-height: 1.9; }
  .memo .in { padding-left: 18px; }
  .appr td { font-size: 14px; padding: 6px 8px; vertical-align: middle; }
  table, tr, td, th { page-break-inside: avoid !important; }
  @page { size: A4; margin: 0; }
  @media print { body { background: #fff; } .bar { display: none; } .sheet { margin: 0; height: 297mm; min-height: 0; page-break-after: always; } .sheet:last-child { page-break-after: auto; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
`;

const header = (origin: string) => `
  <div class="slogan">글로네이컬(GloNaCal) 미래 인재를 키우는 행복한 학교</div>
  <div class="logo"><img src="${esc(origin)}/images/kis_symbol.png" alt="" /><div><b>호치민시한국국제학교</b><span>KOREAN INTERNATIONAL SCHOOL HCMC</span></div></div>`;

export function letterSheet(d: BusGuidanceDraft, origin: string): string {
  const num = d.studentNum ? `${esc(d.studentNum)}번` : '';
  const row = (label: string, name: string) =>
    `<tr><td style="text-align:right">${label} :</td><td style="min-width:120px;text-align:center">${esc(name)}</td><td>(인)</td></tr>`;
  return `<div class="sheet">${header(origin)}
  <h1>&lt; 차량 안전 탑승 지도요청서[${d.round}차] &gt;</h1>
  <table class="form" style="${B}">
    <tbody>
      <tr><th colspan="2" style="${B} width:23%">관련 학생</th><td style="${B}">${esc(d.grade)}학년 ${esc(d.classNum)}반 &nbsp;${num} 이름: ${esc(d.studentName)}</td></tr>
      <tr><th rowspan="3" style="${B} width:14%">사건<br />개요</th><th style="${B}">일시</th><td style="${B}">${esc(koreanPeriod(d.incidentStart, d.incidentEnd))}</td></tr>
      <tr><th style="${B}">장소</th><td style="${B}">${esc(d.place)}</td></tr>
      <tr><th style="${B}">내용</th><td style="${B}">${lines(d.details)}</td></tr>
      <tr><td colspan="3" class="msg" style="${B} padding:16px 10px;">${d.message.trim().split(/\n+/).map((p) => `<p>${esc(p.trim())}</p>`).join('')}</td></tr>
      <tr><td colspan="3" style="${B} text-align:center; font-size:17px;">${esc(koreanDate(d.issuedOn))}</td></tr>
      <tr><td colspan="3" style="${B}"><table class="sign"><tbody>${row('학생', d.studentName)}${row('학부모', '')}${row('담임교사', d.homeroomTeacher)}</tbody></table></td></tr>
    </tbody>
  </table>
  <div class="dept">호치민시한국국제학교 자치생활부</div>
</div>`;
}

const memoItems = (d: BusGuidanceDraft): [string, string][] => [
  ['가. 관련 학생', `${esc(d.studentName)}(${esc(d.grade)}-${esc(d.classNum)})`],
  ['나. 사건 일시', esc(koreanPeriod(d.incidentStart, d.incidentEnd))],
  ['다. 장소', esc(d.place)],
  ['라. 내용', lines(d.details)],
];
const RELATED = '1. 관련: 학생 생활지도 규정 제31조 2[학교스쿨버스(통학버스)이용]';
const PURPOSE = '2. 위 호에 의거하여 차량 안전 탑승 지도요청서를 학생 가정에 발송하고 재발 방지에 만전을 기하고자 합니다.';

/** 내부결재 기안문 — 종이 결재용 */
export function memoSheet(d: BusGuidanceDraft, names: ApprovalNames, origin: string): string {
  const slot = (title: string, name: string) =>
    `<td style="border:none; width:25%"><div>${title}</div><div style="height:52px"></div><div style="font-size:15px">${esc(name) || '&nbsp;'}</div></td>`;
  return `<div class="sheet">${header(origin)}
  <table style="margin-top:10px; border-bottom:2px solid #000"><tbody>
    <tr><td style="border:none; width:60px; padding:4px 0">수신</td><td style="border:none">내부결재</td></tr>
    <tr><td style="border:none; padding:4px 0">(경유)</td><td style="border:none"></td></tr>
    <tr><td style="border:none; padding:4px 0 8px">제목</td><td style="border:none; padding:4px 0 8px"><b>차량 안전 탑승 지도요청서 발송</b></td></tr>
  </tbody></table>
  <div class="memo" style="flex:1; padding-top:18px">
    <p>${RELATED}</p><p>${PURPOSE}</p>
    ${memoItems(d).map(([k, v]) => `<p class="in">${k} : ${v}</p>`).join('')}
    <p style="margin-top:28px">붙임&nbsp; 1. 차량 안전 탑승 지도요청서 1부. &nbsp;끝.</p>
  </div>
  <div style="text-align:center; font-size:25px; font-weight:700; margin:14px 0">호치민시한국국제학교장</div>
  <table class="appr" style="border-top:2px solid #000; text-align:center"><tbody><tr>
    ${slot('담당', names.author)}${slot('자치생활 부장', names.deptHead)}${slot('교감', names.vicePrincipal)}${slot('교장', names.principal)}
  </tr></tbody></table>
  <table class="appr" style="border-top:1px solid #000"><tbody>
    <tr><td style="border:none">협조자</td></tr>
    <tr><td style="border:none">시행 &nbsp;KISH-초등- &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;( ${esc(d.issuedOn.replace(/-/g, '. '))}. ) &nbsp;&nbsp;&nbsp;접수 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)</td></tr>
  </tbody></table>
</div>`;
}

export const wrapHtml = (title: string, sheets: string[]) => `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8" /><title>${esc(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&display=swap" rel="stylesheet" />
<style>${CSS}</style></head>
<body><div class="bar"><button onclick="window.print()">PDF 다운로드 / 인쇄하기</button></div>${sheets.join('')}</body></html>`;

export const letterTitle = (d: BusGuidanceDraft) => `차량 안전 탑승 지도요청서_${d.round}차(${d.grade}-${d.classNum} ${d.studentName})`;

/** 독립 팝업 창에서 인쇄. 팝업이 막혔으면 false */
export function openPrint(title: string, sheets: string[]): boolean {
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.write(wrapHtml(title, sheets));
  win.document.close();
  let done = false;
  const print = () => {
    if (done || win.closed) return;
    done = true;
    win.focus();
    win.print();
  };
  // 로고·글꼴이 뜬 뒤 인쇄 (외부 글꼴이 늦으면 4초 뒤 그대로 인쇄)
  win.addEventListener('load', () => setTimeout(print, 200));
  setTimeout(print, 4000);
  return true;
}

/** 표준 기안기(/new)로 넘길 초안 */
export function buildDraftForApproval(d: BusGuidanceDraft, origin: string) {
  const P = 'line-height: 1.8; margin-bottom: 8px; font-size: 13px;';
  const html = wrapHtml(letterTitle(d), [letterSheet(d, origin)]);
  return {
    title: '차량 안전 탑승 지도요청서 발송',
    content: [
      `<p style="${P}">${RELATED}</p>`,
      `<p style="${P}">${PURPOSE}</p>`,
      ...memoItems(d).map(([k, v]) => `<p style="${P} margin-left: 16px;">${k} : ${v}</p>`),
      `<p style="${P} margin-top: 20px;">붙임&nbsp; 1. 차량 안전 탑승 지도요청서 1부. &nbsp;끝.</p>`,
    ].join('\n'),
    attachments: [{ name: `붙임1. ${letterTitle(d)}.html`, size: html.length * 2, data: 'data:text/html;charset=utf-8,' + encodeURIComponent(html) }],
    handoverCategory: '스쿨버스',
  };
}
