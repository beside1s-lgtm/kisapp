/**
 * 졸업사정 결과 보고 기안 — 본문 HTML + 붙임(시상 대상자 명단 HTML, 인쇄 버튼 내장)
 * 표준 기안기(/new)로 넘길 `pending_doc_draft` 에 쓴다.
 */

export interface ReportStudent {
  id: string;
  classNum: string;
  studentNum: string;
  name: string;
  gradeRank: number;
  total: number;
}

export interface ReportInput {
  academicYear: number;
  meetingDate?: string;
  awards: { awardName: string; studentId: string; gradeRank: number; designated: boolean }[];
  specialties: { studentId: string; category: string; note?: string }[];
  perfectAttendance: string[];
  students: Map<string, ReportStudent>;
  graduateCount: number;
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const num = (v: string) => parseInt(v, 10) || 0;
const byClass = (a?: ReportStudent, b?: ReportStudent) => num(a?.classNum || '') - num(b?.classNum || '') || num(a?.studentNum || '') - num(b?.studentNum || '');
const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

const P = 'line-height: 1.8; margin-bottom: 4px; font-size: 13px;';
const cell = 'border: 1px solid #000000; padding: 4px 6px; font-size: 12px;';
const head = `${cell} background: #eef3f9; font-weight: 700; text-align: center; white-space: nowrap;`;

function table(headers: string[], rows: string[][]) {
  return `<table style="width: 100%; border-collapse: collapse; border: 1px solid #000000; margin: 6px 0 14px;">
<thead><tr>${headers.map((h) => `<th style="${head}">${esc(h)}</th>`).join('')}</tr></thead>
<tbody>${
    rows.length
      ? rows.map((r) => `<tr>${r.map((c, i) => `<td style="${cell}${i === r.length - 1 && headers.length > 4 ? '' : ' text-align: center; white-space: nowrap;'}">${c}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${headers.length}" style="${cell} text-align: center; color: #666;">해당 없음</td></tr>`
  }</tbody></table>`;
}

export function buildAwardReport(input: ReportInput) {
  const y = input.academicYear;
  const s = (id: string) => input.students.get(id);
  const specialtyCounts: Record<string, number> = {};
  input.specialties.forEach((x) => (specialtyCounts[x.category] = (specialtyCounts[x.category] || 0) + 1));
  const specialtySummary = Object.entries(specialtyCounts)
    .map(([k, v]) => `${k} ${v}명`)
    .join(', ');

  const title = `${y}학년도 초등 졸업생 시상 대상자 선정 결과 보고`;
  const content = `
<p style="${P} margin-bottom: 8px;">1. 관련: ${y}학년도 초등 졸업사정위원회 시상 규정</p>
<p style="${P} margin-bottom: 8px;">2. ${y}학년도 초등 졸업생 시상 대상자를 졸업사정위원회 심의를 거쳐 다음과 같이 선정하였기에 보고합니다.</p>
<p style="${P} margin-left: 16px;">가. &nbsp;학교장상(KIS대상) 및 대외상: ${input.awards.length}명 (선정 기초 자료 순위 및 위원회 지정)</p>
<p style="${P} margin-left: 16px;">나. &nbsp;학교장상(특기상): ${input.specialties.length}명 / 졸업 대상 ${input.graduateCount}명${specialtySummary ? ` (${esc(specialtySummary)})` : ''}</p>
<p style="${P} margin-left: 16px;">다. &nbsp;6년 개근상: ${input.perfectAttendance.length}명</p>
${input.meetingDate ? `<p style="${P} margin-left: 16px;">라. &nbsp;졸업사정위원회 심의일: ${esc(input.meetingDate)}</p>` : ''}
<p style="${P} margin-left: 16px; color: #b01e23;">※ 졸업사정위원회 내부 협의 결과는 비공개를 원칙으로 함(규정 제2조 7항).</p>
<table style="width: 100%; border-collapse: collapse; border: none; margin-top: 24px; line-height: 1.8; font-size: 13px;">
  <tbody><tr>
    <td style="vertical-align: top; width: 36px; border: none; padding: 0 8px 3px 0; white-space: nowrap;">붙임</td>
    <td style="vertical-align: top; border: none; padding: 0 0 3px 0; word-break: keep-all;">${y}학년도 초등 졸업생 시상 대상자 명단 1부. &nbsp;&nbsp;끝.</td>
  </tr></tbody>
</table>`.trim();

  const awardRows = input.awards.map((a) => {
    const st = s(a.studentId);
    return [
      esc(a.awardName),
      st ? `6-${esc(st.classNum)}` : '-',
      st ? esc(st.studentNum) : '-',
      st ? esc(st.name) : '-',
      a.gradeRank ? String(a.gradeRank) : '-',
      st ? fmt(st.total) : '-',
      a.designated ? '위원회 지정' : '순위',
    ];
  });
  const specialtyRows = [...input.specialties]
    .sort((a, b) => byClass(s(a.studentId), s(b.studentId)))
    .map((x) => {
      const st = s(x.studentId);
      return [st ? `6-${esc(st.classNum)}` : '-', st ? esc(st.studentNum) : '-', st ? esc(st.name) : '-', esc(x.category), esc(x.note || '')];
    });
  const attendanceRows = [...input.perfectAttendance]
    .sort((a, b) => byClass(s(a), s(b)))
    .map((id) => {
      const st = s(id);
      return [st ? `6-${esc(st.classNum)}` : '-', st ? esc(st.studentNum) : '-', st ? esc(st.name) : '-'];
    });

  const attachmentHtml = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8" />
<title>${esc(title)} - 명단</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700&display=swap" rel="stylesheet" />
<style>
  body { font-family: 'Noto Sans KR', sans-serif; color: #222; margin: 0; background: #f1f5f9; }
  .sheet { width: 210mm; min-height: 275mm; margin: 12px auto; background: #fff; padding: 14mm 14mm; box-sizing: border-box; }
  h1 { font-size: 18px; text-align: center; margin: 0 0 4px; }
  .sub { text-align: center; font-size: 11px; color: #b01e23; margin-bottom: 14px; }
  h2 { font-size: 14px; margin: 14px 0 2px; color: #2471b2; }
  .bar { text-align: center; padding: 10px; }
  .bar button { font-size: 14px; padding: 8px 18px; border-radius: 6px; border: 0; background: #2471b2; color: #fff; cursor: pointer; }
  table, tr, td, th { page-break-inside: avoid !important; }
  @media print { body { background: #fff; } .bar { display: none; } .sheet { margin: 0; width: auto; padding: 0; } @page { size: A4; margin: 12mm; } }
</style></head>
<body>
<div class="bar"><button onclick="window.print()">PDF 다운로드 / 인쇄하기</button></div>
<div class="sheet">
  <h1>${esc(title.replace(' 선정 결과 보고', ''))} 명단</h1>
  <div class="sub">졸업사정위원회 내부 자료 — 비공개</div>
  <h2>1. 학교장상(KIS대상) 및 대외상</h2>
  ${table(['상', '반', '번호', '이름', '학년 순위', '총점', '선정'], awardRows)}
  <h2>2. 학교장상(특기상)</h2>
  ${table(['반', '번호', '이름', '부문', '특기 사항'], specialtyRows)}
  <h2>3. 6년 개근상</h2>
  ${table(['반', '번호', '이름'], attendanceRows)}
</div>
</body></html>`;

  const attachments = [
    {
      name: `붙임. ${y}학년도 초등 졸업생 시상 대상자 명단.html`,
      size: attachmentHtml.length * 2,
      data: 'data:text/html;charset=utf-8,' + encodeURIComponent(attachmentHtml),
    },
  ];
  return { title, content, attachments };
}
