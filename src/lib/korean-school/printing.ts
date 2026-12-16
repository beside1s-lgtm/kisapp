import { KS_ATTENDANCE_LABELS, ksGradeLabel } from './constants';
import type { KsAttendanceSummary } from './rules';
import type { KoreanSchoolAward, KoreanSchoolClass, KoreanSchoolStudent, KoreanSchoolTerm, KsDiagnosticEntry, KsFinalEntry } from '@/lib/types/koreanSchool';

/**
 * 한글학교 인쇄물 (독립 팝업 창 인쇄 표준 — window.open 후 그 창에서 print)
 * - 표 테두리는 인라인 스타일로 고정해 PDF 저장 시에도 유지
 * - 창 제목(title)이 PDF 파일 이름이 된다
 */

const esc = (v: unknown) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const CELL = 'border:1px solid #000000;border-collapse:collapse;padding:7px 8px;font-size:13px;';
const TH = `${CELL}background:#f1f5f9;font-weight:700;text-align:center;white-space:nowrap;`;
const TABLE = 'width:100%;border:1px solid #000000;border-collapse:collapse;margin-top:10px;';

const BASE_CSS = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Noto Sans KR', 'Malgun Gothic', sans-serif; color: #111; margin: 0; }
  .sheet { min-height: 270mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; padding: 4mm 2mm; }
  .sheet:last-child { page-break-after: auto; }
  table, tr, td, th { page-break-inside: avoid !important; }
  h1 { font-size: 22px; text-align: center; margin: 4px 0 2px; letter-spacing: 2px; }
  .sub { text-align: center; color: #2471B2; font-weight: 700; font-size: 13px; }
  .section { font-weight: 800; font-size: 14px; margin-top: 16px; }
  .foot { text-align: center; margin-top: 18px; font-size: 14px; }
  .sign { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
  .toolbar { position: sticky; top: 0; background: #fff; padding: 8px; text-align: right; border-bottom: 1px solid #ddd; }
  .toolbar button { padding: 6px 14px; font-weight: 700; cursor: pointer; }
  @media print { .toolbar { display: none; } }
`;

export function openPrintWindow(title: string, bodyHtml: string): boolean {
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.open();
  win.document.write(`<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${BASE_CSS}</style></head><body>
<div class="toolbar"><button onclick="window.print()">PDF 저장 / 인쇄하기</button></div>
${bodyHtml}
<script>window.onload = function () { setTimeout(function () { window.print(); }, 300); };</script>
</body></html>`);
  win.document.close();
  return true;
}

export interface ReportCardInput {
  term: KoreanSchoolTerm;
  cls: KoreanSchoolClass;
  students: KoreanSchoolStudent[];
  summaries: Record<string, KsAttendanceSummary>;
  classDayCount: number;
  diagnostic: Record<string, KsDiagnosticEntry>;
  final: Record<string, KsFinalEntry>;
  areas: string[];
  issueDate: string;
}

/** 통지표 (학생 1명당 A4 1장) */
export function printReportCards(input: ReportCardInput): boolean {
  const { term, cls, students, summaries, classDayCount, diagnostic, final, areas, issueDate } = input;
  const teacher = cls.homeroomNames.filter(Boolean).join(', ') || '';
  const sheets = students.map((s) => {
    const sum = summaries[s.id];
    const fin = final[s.id] || {};
    const diag = diagnostic[s.id] || {};
    const areaRows = areas.length
      ? areas.map((a) => `<tr><th style="${TH}width:30%;">${esc(a)}</th><td style="${CELL}text-align:center;">${esc(fin.areas?.[a] || '')}</td></tr>`).join('')
      : `<tr><td style="${CELL}text-align:center;" colspan="2">평가 영역이 없습니다.</td></tr>`;
    const diagText = [diag.level, diag.score ? `${diag.score}점` : ''].filter(Boolean).join(' / ');
    return `<div class="sheet"><div>
      <h1>학교생활 통지표</h1>
      <div class="sub">${esc(term.label)} 한글학교</div>
      <table style="${TABLE}">
        <tr><th style="${TH}">강좌</th><td style="${CELL}">${esc(cls.course)}</td><th style="${TH}">학년·반</th><td style="${CELL}">${esc(ksGradeLabel(cls.grade))} ${esc(cls.classNum)}반</td></tr>
        <tr><th style="${TH}">번호</th><td style="${CELL}">${esc(s.number ?? '')}</td><th style="${TH}">이름</th><td style="${CELL}font-weight:700;">${esc(s.name)}</td></tr>
      </table>
      <div class="section">1. 출결 상황</div>
      <table style="${TABLE}">
        <tr><th style="${TH}">수업일수</th><th style="${TH}">${KS_ATTENDANCE_LABELS.present}</th><th style="${TH}">${KS_ATTENDANCE_LABELS.absent}</th><th style="${TH}">${KS_ATTENDANCE_LABELS.late}</th><th style="${TH}">${KS_ATTENDANCE_LABELS.early}</th></tr>
        <tr><td style="${CELL}text-align:center;">${classDayCount}일</td><td style="${CELL}text-align:center;">${sum?.present ?? 0}</td><td style="${CELL}text-align:center;">${sum?.absent ?? 0}</td><td style="${CELL}text-align:center;">${sum?.late ?? 0}</td><td style="${CELL}text-align:center;">${sum?.early ?? 0}</td></tr>
      </table>
      <div class="section">2. 학기 초 진단평가</div>
      <table style="${TABLE}"><tr><th style="${TH}width:30%;">결과</th><td style="${CELL}">${esc(diagText || '-')}${diag.memo ? ` · ${esc(diag.memo)}` : ''}</td></tr></table>
      <div class="section">3. 학기 말 평가 결과</div>
      <table style="${TABLE}">${areaRows}</table>
      <div class="section">4. 담임 종합 의견</div>
      <table style="${TABLE}"><tr><td style="${CELL}min-height:120px;height:150px;vertical-align:top;line-height:1.7;white-space:pre-wrap;">${esc(fin.comment || '')}</td></tr></table>
    </div>
    <div class="foot">
      <div>${esc(issueDate)}</div>
      <div style="margin-top:10px;font-weight:800;">호치민시한국국제학교 한글학교</div>
      <div style="margin-top:10px;"><span class="sign">담임 ${esc(teacher)} (인)</span></div>
    </div></div>`;
  }).join('');
  return openPrintWindow(`${term.label}_${cls.name}_통지표`.replace(/\s+/g, '_'), sheets);
}

/** 수상자 명단 */
export function printAwardList(term: KoreanSchoolTerm, awards: KoreanSchoolAward[]): boolean {
  const rows = awards.map((a, i) => `<tr>
    <td style="${CELL}text-align:center;">${i + 1}</td>
    <td style="${CELL}">${esc(a.title)}</td>
    <td style="${CELL}">${esc(a.className || '')}</td>
    <td style="${CELL}font-weight:700;">${esc(a.studentName)}</td>
    <td style="${CELL}">${esc(a.note || '')}</td></tr>`).join('');
  const body = `<div class="sheet"><div>
    <h1>수상자 명단</h1>
    <div class="sub">${esc(term.label)} 한글학교</div>
    <table style="${TABLE}">
      <tr><th style="${TH}width:8%;">연번</th><th style="${TH}">상 이름</th><th style="${TH}">학급</th><th style="${TH}">이름</th><th style="${TH}">비고</th></tr>
      ${rows || `<tr><td style="${CELL}text-align:center;" colspan="5">수상자가 없습니다.</td></tr>`}
    </table></div>
    <div class="foot"><div style="font-weight:800;">호치민시한국국제학교 한글학교</div></div></div>`;
  return openPrintWindow(`${term.label}_한글학교_수상자명단`.replace(/\s+/g, '_'), body);
}
