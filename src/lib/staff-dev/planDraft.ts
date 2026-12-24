/**
 * 연수/자기계발 운영 계획 기안 — 본문 HTML + 붙임(A4 계획서 HTML, 인쇄 버튼 내장)
 * 표준 기안기(/new)로 넘길 `pending_doc_draft` 에 쓴다.
 */
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import { PLAN_LINK_TYPE, planDocId } from '@/lib/services/staffDevPlanService';
import type { StaffDevGroup, StaffDevKind } from '@/lib/types/staffDevelopment';
import type { StaffDevPlanMap, StaffDevPlanScope } from '@/lib/types/staffDevPlan';
import { summarizeKind } from './distribution';

export const PLAN_KINDS: StaffDevKind[] = ['training', 'club', 'research'];
const LABEL: Record<StaffDevPlanScope, string> = { training: '교직원 연수', club: '교직원 동아리', research: '연구회', all: '교직원 연수·동아리·연구회' };
const NO = ['가', '나', '다', '라', '마', '바', '사'];

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const lines = (v: string) => esc(v.trim()).replace(/\r?\n/g, '<br>');

const cell = 'border: 1px solid #000000; padding: 4px 6px; font-size: 12px;';
const head = `${cell} background: #eef3f9; font-weight: 700; text-align: center;`;

function table(headers: { label: string; width?: string; align?: 'left' | 'right' | 'center' }[], rows: string[][], empty: string) {
  return `<table style="width: 100%; border-collapse: collapse; border: 1px solid #000000; margin: 4px 0 10px;">
<thead><tr>${headers.map((h) => `<th style="${head}${h.width ? ` width: ${h.width};` : ''}">${h.label}</th>`).join('')}</tr></thead>
<tbody>${
    rows.length
      ? rows.map((r) => `<tr>${r.map((c, i) => `<td style="${cell} text-align: ${headers[i].align || 'center'};">${c}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${headers.length}" style="${cell} text-align: center;">${empty}</td></tr>`
  }</tbody></table>`;
}

function section(kind: StaffDevKind, groups: StaffDevGroup[], plans: StaffDevPlanMap): string {
  const plan = plans[kind];
  const s = summarizeKind(groups, kind, plan, {});
  const list = groups.filter((g) => g.kind === kind).sort((a, b) => a.createdAt - b.createdAt);
  const parts: [string, string][] = [];
  if (plan?.purpose.trim()) parts.push(['목적', `<p>${lines(plan.purpose)}</p>`]);
  if (plan?.policy.trim()) parts.push(['운영 방침', `<p>${lines(plan.policy)}</p>`]);
  if (plan?.operation.trim()) parts.push(['운영 내용', `<p>${lines(plan.operation)}</p>`]);
  parts.push([
    `운영 현황 (${s.groups}개, 참여 ${s.people}명)`,
    table(
      [{ label: '이름', align: 'left' }, { label: '분류', width: '14%' }, { label: '운영자', width: '12%' }, { label: '회원', width: '9%' }, { label: '기간·일정', width: '25%' }, { label: '배정 예산', width: '17%', align: 'right' }],
      list.map((g) => [
        esc(g.title),
        esc(g.category),
        esc(g.leaderName),
        `${g.members.length}명`,
        [g.startDate || g.endDate ? `${esc(g.startDate)} ~ ${esc(g.endDate)}` : '', esc(g.schedule)].filter(Boolean).join('<br>') || '-',
        g.budget ? formatMoney(g.budget.totalAmount, g.budget.currency) : '-',
      ]),
      '등록된 모임이 없습니다.'
    ),
  ]);
  const events = (plan?.schedule || []).filter((e) => e.period.trim() || e.content.trim());
  if (events.length) {
    parts.push(['추진 일정', table([{ label: '시기', width: '22%' }, { label: '내용', align: 'left' }], events.map((e) => [esc(e.period), lines(e.content)]), '')]);
  }
  if (s.budgetTotal > 0 || s.allocated > 0) {
    const total = s.budgetTotal || s.allocated;
    parts.push([
      '예산',
      table(
        [{ label: '예산 총액', align: 'right' }, { label: '모임별 배정', align: 'right' }, { label: '미배정', align: 'right' }],
        [[total, s.allocated, total - s.allocated].map((n) => formatMoney(n, s.currency))],
        ''
      ) + (s.otherCurrency ? `<p class="note">※ 다른 통화로 배정한 ${s.otherCurrency}개 모임은 합계에서 제외</p>` : ''),
    ]);
  }
  if (plan?.expected.trim()) parts.push(['기대 효과', `<p>${lines(plan.expected)}</p>`]);
  return parts.map(([t, body], i) => `<h3>${NO[i]}. ${t}</h3>${body}`).join('\n');
}

export function buildPlanDraft(scope: StaffDevPlanScope, schoolYear: number, groups: StaffDevGroup[], plans: StaffDevPlanMap) {
  const kinds = scope === 'all' ? PLAN_KINDS : [scope];
  const title = `${schoolYear}학년도 ${LABEL[scope]} 운영 계획`;
  const P = 'line-height: 1.8; margin-bottom: 4px; font-size: 13px;';
  const summary = kinds.map((k, i) => {
    const s = summarizeKind(groups, k, plans[k], {});
    const total = s.budgetTotal || s.allocated;
    return `<p style="${P} margin-left: 16px;">${NO[i]}. &nbsp;${LABEL[k]}: ${s.groups}개, 참여 ${s.people}명${total ? `, 예산 ${formatMoney(total, s.currency)}` : ''}</p>`;
  });
  const content = `
<p style="${P} margin-bottom: 8px;">1. ${esc(title)}을 다음과 같이 수립하여 시행하고자 합니다.</p>
${summary.join('\n')}
<p style="${P} margin: 8px 0;">2. 세부 내용은 붙임 계획서와 같습니다.</p>
<table style="width: 100%; border-collapse: collapse; border: none; margin-top: 24px; line-height: 1.8; font-size: 13px;">
  <tbody><tr>
    <td style="vertical-align: top; width: 36px; border: none; padding: 0 8px 3px 0; white-space: nowrap;">붙임</td>
    <td style="vertical-align: top; border: none; padding: 0 0 3px 0; word-break: keep-all;">${esc(title)} 1부. &nbsp;&nbsp;끝.</td>
  </tr></tbody>
</table>`.trim();

  const planHtml = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700&display=swap" rel="stylesheet" />
<style>
  body { font-family: 'Noto Sans KR', sans-serif; color: #222; margin: 0; background: #f1f5f9; word-break: keep-all; }
  .sheet { width: 210mm; min-height: 275mm; margin: 12px auto; background: #fff; padding: 14mm; box-sizing: border-box; }
  h1 { font-size: 20px; text-align: center; margin: 0 0 14px; padding-bottom: 10px; border-bottom: 2px solid #2471b2; }
  h2 { font-size: 15px; margin: 18px 0 4px; color: #2471b2; }
  h3 { font-size: 13px; margin: 10px 0 2px; page-break-after: avoid; }
  p { font-size: 12.5px; line-height: 1.7; margin: 0 0 4px 12px; }
  .note { font-size: 11px; }
  .bar { text-align: center; padding: 10px; }
  .bar button { font-size: 14px; min-height: 44px; padding: 8px 18px; border-radius: 6px; border: 0; background: #2471b2; color: #fff; cursor: pointer; }
  table, tr, td, th { page-break-inside: avoid !important; }
  @media print { body { background: #fff; } .bar { display: none; } .sheet { margin: 0; width: auto; min-height: 0; padding: 0; } @page { size: A4; margin: 14mm; } }
</style></head>
<body>
<div class="bar"><button onclick="window.print()">PDF 다운로드 / 인쇄하기</button></div>
<div class="sheet">
  <h1>${esc(title)}</h1>
  ${kinds.map((k, i) => (scope === 'all' ? `<h2>${i + 1}. ${LABEL[k]}</h2>\n` : '') + section(k, groups, plans)).join('\n')}
</div>
</body></html>`;

  return {
    planHtml,
    draft: {
      title,
      content,
      attachments: [{ name: `붙임. ${title}.html`, size: new Blob([planHtml]).size, data: 'data:text/html;charset=utf-8,' + encodeURIComponent(planHtml) }],
      handoverCategory: '연수/수업나눔',
      linkedSource: { type: PLAN_LINK_TYPE, id: planDocId(schoolYear, scope), stage: 'plan' },
    },
  };
}
