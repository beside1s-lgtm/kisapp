import * as XLSX from 'xlsx';
import type { AssessmentRules, StudentAssessmentInput, StudentAssessmentResult } from './types';
import { OFFICER_ROLES } from './defaultRules';
import { maxScores } from './scoring';

export interface AssessmentExportRow {
  classNum: string;
  studentNum: string;
  name: string;
  input: StudentAssessmentInput;
  result: StudentAssessmentResult;
  gradeRank: number;
  classRank: number;
  transferring?: boolean;
  volunteerTotal?: number | null;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const val = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : '');

/** 기존 순위명부와 같은 3시트(평가영역 35 · 평가 외 65 · 종합 100) 엑셀 */
export function exportAssessmentExcel(rows: AssessmentExportRow[], rules: AssessmentRules, fileName: string) {
  const ev = rules.evaluation;
  const max = maxScores(rules);
  const m = { ev: r2(max.categories.evaluation), non: r2(max.nonEvaluation), total: r2(max.total) };
  const cat = max.categories;
  const classNo = (r: AssessmentExportRow) => `${r.classNum}${String(r.studentNum).padStart(2, '0')}`;

  // 1. 평가영역
  const evalHeader = ['반번호', '이름'];
  ev.subjects.forEach((s) => {
    for (let i = 1; i <= s.itemCounts[0]; i++) evalHeader.push(`${s.label} 1학기-${i}`);
    for (let i = 1; i <= s.itemCounts[1]; i++) evalHeader.push(`${s.label} 2학기-${i}`);
    evalHeader.push(`${s.label} 평균`, `${s.label} 환산(${s.weight})`);
  });
  evalHeader.push('베트남어 레벨', '레벨 점수', '팝스 2등급 이상 종목 수', '팝스 점수', `평가 최종(${m.ev})`);
  const evalRows = rows.map((r) => {
    const line: (string | number)[] = [classNo(r), r.name];
    ev.subjects.forEach((s) => {
      const sc = r.input.subjects?.[s.key];
      for (let i = 0; i < s.itemCounts[0]; i++) line.push(val(sc?.s1?.[i]));
      for (let i = 0; i < s.itemCounts[1]; i++) line.push(val(sc?.s2?.[i]));
      const res = r.result.subjects.find((x) => x.key === s.key);
      line.push(res?.average == null ? '' : r2(res.average), r2(res?.score || 0));
    });
    line.push(r.input.vietLevel || '', r.result.vietLevelPoints, val(r.input.papsHighCount), r.result.papsPoints, r2(r.result.evaluationTotal));
    return line;
  });

  // 2. 평가 외
  const nonHeader = [
    '반번호', '이름', '재학 연수', `재학(${r2(cat.enrollment)})`,
    ...OFFICER_ROLES.map((o) => o.label), `공로(${r2(cat.officer)})`,
    '수상 횟수', `수상(${r2(cat.award)})`, '봉사 시간', `봉사(${r2(cat.volunteer)})`,
    '행동발달', '감점', `행발(${r2(cat.behavior)})`, `평가 외 최종(${m.non})`,
  ];
  const nonRows = rows.map((r) => [
    classNo(r), r.name,
    val(r.input.enrollmentYears), r.result.categories.enrollment,
    ...OFFICER_ROLES.map((o) => val(r.input.officerCounts?.[o.key])), r.result.categories.officer,
    val(r.input.awardCount), r.result.categories.award,
    val(r.volunteerTotal), r.result.categories.volunteer,
    r.input.behaviorGrade || '', r.result.deductionTotal ? -r.result.deductionTotal : '', r.result.categories.behavior,
    r2(r.result.nonEvaluationTotal),
  ]);

  // 3. 종합
  const sumHeader = [
    '학년 순위', '반 순위', '반번호', '이름',
    ...ev.subjects.map((s) => `${s.label}(${s.weight})`), '베트남어 레벨', '팝스', `평가 최종(${m.ev})`,
    `재학(${r2(cat.enrollment)})`, `봉사(${r2(cat.volunteer)})`, `수상(${r2(cat.award)})`, `공로(${r2(cat.officer)})`, `행발(${r2(cat.behavior)})`, `평가 외 최종(${m.non})`, `최종 합계(${m.total})`, '미입력 항목',
  ];
  const sumRows = [...rows]
    .sort((a, b) => (a.transferring ? 1e9 : a.gradeRank) - (b.transferring ? 1e9 : b.gradeRank))
    .map((r) => [
      r.transferring ? '전출 예정(제외)' : r.gradeRank, r.transferring ? '' : r.classRank, classNo(r), r.name,
      ...r.result.subjects.map((s) => r2(s.score)), r.result.vietLevelPoints, r.result.papsPoints, r2(r.result.evaluationTotal),
      r.result.categories.enrollment, r.result.categories.volunteer, r.result.categories.award,
      r.result.categories.officer, r.result.categories.behavior, r2(r.result.nonEvaluationTotal),
      r2(r.result.total), r.result.missing.join(', '),
    ]);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([evalHeader, ...evalRows]), `평가영역(${m.ev})`);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([nonHeader, ...nonRows]), `평가 외(${m.non})`);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([sumHeader, ...sumRows]), `종합(${m.total})`);
  XLSX.writeFile(wb, fileName);
}
