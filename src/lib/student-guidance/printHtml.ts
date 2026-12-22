/** 선도위원회 출석 통지서·조치 결정 통지서·회의록 인쇄 HTML (각각 A4) */
import { caseKind, hearingLabel, koreanDate, measureText, todayStr } from './logic';
import type { CommitteeMember, GuidanceCase, GuidanceMeeting } from './types';

export const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const lines = (v?: string) => esc((v || '').trim()).replace(/\n/g, '<br />');
export const B = 'border: 1px solid #000000;';

const CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; background: #f1f5f9; color: #000; font-family: 'Noto Sans KR', 'Malgun Gothic', sans-serif; }
  .bar { text-align: center; padding: 10px; }
  .bar button { font-size: 14px; padding: 8px 18px; border-radius: 6px; border: 0; background: #2471b2; color: #fff; cursor: pointer; }
  .sheet { width: 210mm; min-height: 275mm; margin: 0 auto 12px; background: #fff; padding: 14mm 17mm; display: flex; flex-direction: column; justify-content: space-between; }
  h1 { font-size: 25px; text-align: center; margin: 0 0 18px; }
  h2 { font-size: 16px; margin: 18px 0 8px; }
  p { font-size: 14px; line-height: 1.8; margin: 0 0 10px; word-break: keep-all; }
  table { width: 100%; border-collapse: collapse; }
  td, th { font-size: 13.5px; line-height: 1.7; padding: 8px; overflow-wrap: anywhere; }
  th { background: #eef2f7; font-weight: 500; text-align: center; white-space: nowrap; }
  tr, td, th { page-break-inside: avoid !important; }
  .foot { text-align: center; margin-top: 24px; }
  .foot .date { font-size: 15px; margin-bottom: 18px; }
  .foot .org { font-size: 23px; font-weight: 700; white-space: nowrap; }
  @page { size: A4; margin: 0; }
  @media print { body { background: #fff; } .bar { display: none; } .sheet { margin: 0; page-break-after: always; } .sheet:last-child { page-break-after: auto; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
`;

export const wrapHtml = (title: string, body: string) => `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8" /><title>${esc(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&display=swap" rel="stylesheet" />
<style>${CSS}</style></head>
<body><div class="bar"><button onclick="window.print()">PDF 다운로드 / 인쇄하기</button></div>${body}</body></html>`;

export const table = (rows: [string, string][]) =>
  `<table style="${B} border-collapse:collapse"><tbody>${rows
    .map(([k, v]) => `<tr><th style="${B} width:24%">${esc(k)}</th><td style="${B}">${v || '&nbsp;'}</td></tr>`)
    .join('')}</tbody></table>`;

export const sheet = (title: string, body: string, foot: string) =>
  `<div class="sheet"><div><h1>${esc(title)}</h1>${body}</div><div class="foot">${foot}</div></div>`;

const schoolFoot = (date: string) => `<div class="date">${esc(koreanDate(date))}</div><div class="org">호치민시한국국제학교장</div>`;
const who = (c: GuidanceCase) => `${esc(c.grade)}학년 ${esc(c.classNum)}반 ${c.studentNum ? `${esc(c.studentNum)}번 ` : ''}${esc(c.studentName)}`;
const fileWho = (c: GuidanceCase) => `${c.grade}-${c.classNum}_${c.studentName}`;

/** 학생·보호자에게 보내는 회의 출석 통지서 */
export function attendanceNotice(c: GuidanceCase, m: GuidanceMeeting) {
  const title = `선도위원회_출석통지서_${fileWho(c)}`;
  const body =
    `<p>아래와 같이 선도위원회를 열어 학생에 대한 지도 방안을 심의합니다. 학생과 보호자께서는 회의에 나와 의견을 말씀하실 수 있습니다.</p>` +
    table([
      ['학생', who(c)],
      ['회의', `${m.academicYear}학년도 제${m.round}회 선도위원회`],
      ['일시', `${esc(koreanDate(m.date))} ${esc(m.time)}`],
      ['장소', esc(m.place)],
      ['사안 발생일', esc(koreanDate(c.incidentDate))],
      ['사안 내용', lines(c.details)],
    ]) +
    `<h2>의견 진술 안내</h2>
    <p>1. 학생과 보호자는 회의에 나와 의견을 진술할 수 있습니다.<br />2. 나오기 어려우면 회의 전까지 아래에 의견을 적어 제출할 수 있습니다.<br />3. 진술이나 서면 제출이 없으면 의견이 없는 것으로 보고 심의할 수 있습니다.</p>
    <table style="${B}"><tbody><tr><th style="${B} width:24%">참석 여부</th><td style="${B}">□ 참석 &nbsp;&nbsp;&nbsp; □ 서면으로 제출 &nbsp;&nbsp;&nbsp; □ 의견 없음</td></tr>
    <tr><th style="${B}">서면 의견</th><td style="${B} height:130px"></td></tr>
    <tr><th style="${B}">확인</th><td style="${B} text-align:right; white-space:nowrap">학생 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(서명) &nbsp;&nbsp;&nbsp; 보호자 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(서명)</td></tr></tbody></table>`;
  return { title, html: wrapHtml(title, sheet('선도위원회 출석 통지서', body, schoolFoot(todayStr()))) };
}

/** 조치 결정 통지서 */
export function decisionNotice(c: GuidanceCase, m?: GuidanceMeeting) {
  const title = `조치결정통지서_${fileWho(c)}`;
  const period = c.startOn ? `${koreanDate(c.startOn)}${c.endOn && c.endOn !== c.startOn ? ` ~ ${koreanDate(c.endOn)}` : ''}` : '';
  const rows: [string, string][] = [
    ['학생', who(c)],
    ['구분', esc(caseKind(c.kind).label)],
    ['사안 발생일', esc(koreanDate(c.incidentDate))],
    ['사안 내용', lines(c.details)],
  ];
  if (m) rows.push(['심의', `${m.academicYear}학년도 제${m.round}회 선도위원회 (${esc(koreanDate(m.date))})`]);
  rows.push(['의견 진술', esc(hearingLabel(c.hearing))], ['결정일', esc(koreanDate(c.decidedOn))], ['조치 사항', `<b>${esc(measureText(c))}</b>`]);
  if (c.measure !== 'other' && c.measureDetail?.trim()) rows.push(['세부 내용', lines(c.measureDetail)]);
  if (period) rows.push(['이행 기간', esc(period)]);
  const body =
    `<p>학생에 대한 조치를 아래와 같이 결정하여 알려 드립니다.</p>${table(rows)}` +
    `<p style="margin-top:16px">결정에 대해 궁금한 점이나 다른 의견이 있으면 학교 생활지도 담당자에게 문의해 주시기 바랍니다. 학생이 이번 일을 돌아보고 성장할 수 있도록 가정에서도 함께 지도해 주시기를 부탁드립니다.</p>`;
  return { title, html: wrapHtml(title, sheet('조치 결정 통지서', body, schoolFoot(c.noticeOn || todayStr()))) };
}

/** 회의록 (학생 이름이 들어가는 내부 보관용) */
export function minutesDoc(m: GuidanceMeeting, cases: GuidanceCase[], members: CommitteeMember[]) {
  const title = `${m.academicYear}학년도_제${m.round}회_선도위원회_회의록`;
  const present = members.filter((x) => m.attendees.includes(x.name));
  const extra = m.attendees.filter((n) => !members.some((x) => x.name === n));
  const signers = [...present.map((x) => [x.role, x.name]), ...extra.map((n) => ['위원', n])];
  const caseRows = cases
    .map((c) => `<tr><td style="${B}">${who(c)}</td><td style="${B}">${lines(c.details)}</td><td style="${B}">${esc(hearingLabel(c.hearing))}</td><td style="${B}">${esc(measureText(c)) || '&nbsp;'}</td></tr>`)
    .join('');
  const body =
    table([
      ['일시', `${esc(koreanDate(m.date))} ${esc(m.time)}`],
      ['장소', esc(m.place)],
      ['참석', `${m.attendees.length}명${members.length ? ` (위원 ${members.length}명)` : ''}`],
      ['안건', lines(m.agenda)],
    ]) +
    (cases.length
      ? `<h2>심의 사안</h2><table style="${B}"><thead><tr><th style="${B}">학생</th><th style="${B}">사안 내용</th><th style="${B}">의견 진술</th><th style="${B}">조치</th></tr></thead><tbody>${caseRows}</tbody></table>`
      : '') +
    `<h2>회의 내용</h2><table style="${B}"><tbody><tr><td style="${B} min-height:180px; height:180px; vertical-align:top">${lines(m.minutes)}</td></tr></tbody></table>` +
    `<h2>참석 위원 확인</h2><table style="${B}"><thead><tr><th style="${B}">구분</th><th style="${B}">성명</th><th style="${B}">서명</th></tr></thead><tbody>${signers
      .map(([r, n]) => `<tr><td style="${B} text-align:center">${esc(r)}</td><td style="${B} text-align:center">${esc(n)}</td><td style="${B}">&nbsp;</td></tr>`)
      .join('')}</tbody></table>`;
  return { title, html: wrapHtml(title, sheet(`${m.academicYear}학년도 제${m.round}회 선도위원회 회의록`, body, '<div class="org">호치민시한국국제학교</div>')) };
}

/** 독립 팝업 창에서 인쇄. 팝업이 막혔으면 false */
export function openPrint({ html }: { html: string }): boolean {
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  let done = false;
  const print = () => {
    if (done || win.closed) return;
    done = true;
    win.focus();
    win.print();
  };
  win.addEventListener('load', () => setTimeout(print, 200));
  setTimeout(print, 4000);
  return true;
}
