/** 표준 기안기(/new)로 넘길 초안. 결재 문서는 여러 사람이 보므로 선도위원회 기안에는 학생 이름을 가리고 사안 내용을 넣지 않는다. */
import { audienceLabel, caseKind, koreanDate, maskName, sortItems } from './logic';
import { B, esc, lines, sheet, wrapHtml } from './printHtml';
import type { GuidanceCase, GuidanceMeeting, PreventionItem, Semester } from './types';

export interface ApprovalDraft {
  title: string;
  content: string;
  attachments: { name: string; size: number; data: string }[];
  handoverCategory: string;
}

const P = 'line-height: 1.8; margin-bottom: 8px; font-size: 13px;';
const p = (t: string, indent = 0) => `<p style="${P}${indent ? ` margin-left: ${indent}px;` : ''}">${t}</p>`;
const htmlFile = (name: string, html: string) => ({ name: `${name}.html`, size: html.length * 2, data: 'data:text/html;charset=utf-8,' + encodeURIComponent(html) });
const CATEGORY = '학생 안전지도 관리';

const grid = (heads: string[], rows: string[][]) =>
  `<table style="${B} border-collapse:collapse"><thead><tr>${heads.map((h) => `<th style="${B}">${h}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td style="${B}">${c || '&nbsp;'}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;

const ofSemester = (items: PreventionItem[], s: Semester) => sortItems(items.filter((i) => i.semester === s));

export function preventionPlanDraft(year: number, semester: Semester, items: PreventionItem[]): ApprovalDraft {
  const list = ofSemester(items, semester);
  const name = `${year}학년도 ${semester}학기 학교폭력 예방교육 운영 계획`;
  const html = wrapHtml(
    name,
    sheet(
      name,
      `<h2>1. 목적</h2><p>학교폭력의 뜻과 대처 방법을 알고, 서로 존중하는 학교 문화를 만든다.</p>
       <h2>2. 방침</h2><p>가. 학생·교직원·학부모를 대상으로 학기마다 1회 이상 교육한다.<br />나. 교과와 창의적 체험활동 시간을 활용해 어울림 프로그램을 운영한다.<br />다. 실시 결과를 기록하고 다음 계획에 반영한다.</p>
       <h2>3. 세부 계획</h2>` +
        grid(
          ['시기', '교육 이름', '대상', '시간', '방법 및 내용', '담당'],
          list.map((i) => [esc(i.period), esc(i.title), `${audienceLabel(i.audience)}<br />${esc(i.target)}`, String(i.hours), lines(i.method), esc(i.leader)])
        ) +
        `<h2>4. 기대 효과</h2><p>학교폭력을 미리 막고, 문제가 생겼을 때 빠르게 알리고 도울 수 있다.</p>`,
      '<div class="org">호치민시한국국제학교</div>'
    )
  );
  return {
    title: `${name} 수립`,
    content: [
      p('1. 관련: 학교폭력예방 및 대책에 관한 법률 제15조(학교폭력 예방교육 등)'),
      p(`2. ${year}학년도 ${semester}학기 학교폭력 예방교육을 다음과 같이 운영하고자 합니다.`),
      ...list.map((i, n) => p(`${'가나다라마바사아자차카타파하'[n] || '-'}. ${esc(i.title)}: ${esc(i.period)}, ${esc(i.target)}, ${i.hours}시간`, 16)),
      p(`붙임&nbsp; 1. ${name} 1부. &nbsp;끝.`),
    ].join('\n'),
    attachments: [htmlFile(`붙임1. ${name}`, html)],
    handoverCategory: CATEGORY,
  };
}

export function preventionResultDraft(year: number, semester: Semester, items: PreventionItem[]): ApprovalDraft {
  const list = ofSemester(items, semester).filter((i) => i.doneOn);
  const name = `${year}학년도 ${semester}학기 학교폭력 예방교육 실시 결과`;
  const html = wrapHtml(
    name,
    sheet(
      name,
      grid(
        ['실시일', '교육 이름', '대상', '시간', '참여 인원', '결과'],
        list.map((i) => [esc(koreanDate(i.doneOn)), esc(i.title), `${audienceLabel(i.audience)}<br />${esc(i.target)}`, String(i.hours), i.participants ? `${i.participants}명` : '', lines(i.resultNote)])
      ),
      '<div class="org">호치민시한국국제학교</div>'
    )
  );
  return {
    title: `${name} 보고`,
    content: [
      p(`1. 관련: ${year}학년도 ${semester}학기 학교폭력 예방교육 운영 계획`),
      p(`2. ${year}학년도 ${semester}학기 학교폭력 예방교육 실시 결과를 다음과 같이 보고합니다.`),
      p(`가. 실시한 교육: ${list.length}건`, 16),
      p(`나. 교육 시간: 모두 ${list.reduce((s, i) => s + (i.hours || 0), 0)}시간`, 16),
      p(`붙임&nbsp; 1. ${name} 1부. &nbsp;끝.`),
    ].join('\n'),
    attachments: [htmlFile(`붙임1. ${name}`, html)],
    handoverCategory: CATEGORY,
  };
}

export function meetingDraft(m: GuidanceMeeting, cases: GuidanceCase[]): ApprovalDraft {
  return {
    title: `${m.academicYear}학년도 제${m.round}회 선도위원회 개최 계획`,
    content: [
      p('1. 관련: 학생 생활지도 규정'),
      p('2. 다음과 같이 선도위원회를 개최하고자 합니다.'),
      p(`가. 일시: ${esc(koreanDate(m.date))} ${esc(m.time)}`, 16),
      p(`나. 장소: ${esc(m.place)}`, 16),
      p(`다. 참석: 선도위원회 위원, 해당 학생 및 보호자`, 16),
      p(`라. 안건: ${cases.length ? `학생 생활지도 사안 심의 ${cases.length}건` : '학생 생활지도 협의'}`, 16),
      ...cases.map((c) => p(`- ${esc(c.grade)}학년 ${esc(maskName(c.studentName))} (${esc(caseKind(c.kind).label)})`, 32)),
      p('끝.'),
    ].join('\n'),
    attachments: [],
    handoverCategory: CATEGORY,
  };
}
