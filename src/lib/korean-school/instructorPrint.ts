import { ksGradeLabel } from './constants';
import { KS_QUALIFICATION_KINDS, KS_SCHOOL_NAME, birthDateText, preferenceNeedsSubject } from './instructorApplication';
import { openPrintWindow } from './printing';
import type { KoreanSchoolInstructor } from '@/lib/types/koreanSchool';

/**
 * 한글학교 교사 지원서 출력 (학교 양식: 지원서 1쪽 + 자기소개서 1쪽)
 * 신청자 완료 화면과 담당자 강사 명단에서 함께 쓴다.
 */

export type KsApplicationPrintData = Pick<KoreanSchoolInstructor, 'name' | 'email' | 'phone' | 'affiliation'> &
  Partial<Pick<KoreanSchoolInstructor, 'nameEn' | 'birthDate' | 'affiliationDetail' | 'qualifications' | 'teachingYears' | 'teachingCareer' | 'preferences' | 'ksHistory' | 'desiredCourse' | 'desiredGrades' | 'career' | 'motivation' | 'teachingPlan' | 'signature' | 'submittedAt'>>;

export interface KsApplicationPrintContext {
  termLabel: string;
  workPeriod: string;
  courses: string[];
}

const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nl = (v: unknown) => esc(v).replace(/\n/g, '<br>');
const B = 'border:1px solid #000000;border-collapse:collapse;';
const TD = `${B}padding:5px 6px;font-size:12px;vertical-align:middle;`;
const TH = `${TD}background:#eef2f7;font-weight:700;text-align:center;`;
const T = `width:100%;${B}margin-top:6px;table-layout:fixed;`;
const QUAL_HEAD: Record<string, string> = {
  teacher: '한국 및 거주국<br>정교사자격증',
  korean_teacher: '한국어교원<br>자격증',
  korean_course: '한국어교원<br>양성과정 수료',
  certification: '교사인증제<br>이수',
};
const box = (on: boolean) => (on ? '■' : '□');
const spaced = (name: string) => (/^[가-힣]{2,4}$/.test(name) ? name.split('').join(' ') : name);

function dateKo(iso: string | undefined): string {
  const d = iso ? new Date(iso) : new Date();
  const v = Number.isNaN(d.getTime()) ? new Date() : d;
  return `${v.getFullYear()}년 ${v.getMonth() + 1}월 ${v.getDate()}일`;
}

function applicationSheet(a: KsApplicationPrintData, ctx: KsApplicationPrintContext): string {
  const quals = a.qualifications || [];
  const qual = (k: string) => quals.find((q) => q.kind === k);
  const inSchool = a.affiliation === 'elementary' || a.affiliation === 'secondary';
  const careers = a.affiliation === 'external' ? a.teachingCareer || [] : [];
  const careerRows = [0, 1, 2].map((r) => {
    const c1 = careers[r * 2];
    const c2 = careers[r * 2 + 1];
    return `<tr style="height:26px;">${r === 0 ? `<td style="${TD}text-align:center;" rowspan="3">총 ${esc(a.affiliation === 'external' ? a.teachingYears || '' : '')} 년</td>` : ''}
      <td style="${TD}">${esc(c1?.school)}</td><td style="${TD}">${esc(c1?.period)}</td><td style="${TD}">${esc(c2?.school)}</td><td style="${TD}">${esc(c2?.period)}</td></tr>`;
  }).join('');

  const prefs = a.preferences?.length ? a.preferences : a.desiredGrades ? [{ grade: a.desiredGrades, subject: a.desiredCourse }] : [];
  const prefCols = [0, 1, 2].map((i) => {
    const p = prefs[i];
    const grade = p?.grade ? (/^\d+$|^K$/i.test(p.grade) ? ksGradeLabel(p.grade) : p.grade) : '';
    const subjectLine = !p || preferenceNeedsSubject(p.grade) || p.subject
      ? ctx.courses.map((c) => `${c} ${box(p?.subject === c)}`).join('&nbsp;&nbsp;&nbsp;')
      : '<span style="color:#666;">과목 선택 없음</span>';
    return { grade, subjectLine };
  });
  const history = a.ksHistory || [];
  const historyRows = Array.from({ length: Math.max(3, history.length) }, (_, i) => history[i]).map((h) =>
    `<tr style="height:26px;"><td style="${TD}text-align:center;">${esc(h?.year)}</td><td style="${TD}text-align:center;">${esc(h?.semester)}</td><td style="${TD}text-align:center;">${esc(h?.grade)}</td></tr>`).join('');

  const sign = a.signature
    ? `<img src="${esc(a.signature)}" alt="서명" style="height:38px;max-width:120px;object-fit:contain;vertical-align:middle;">`
    : '(서명)';

  return `<div class="sheet ks-fit"><div>
    <h1 style="font-size:20px;">${esc(ctx.termLabel)} ${KS_SCHOOL_NAME} 교사 지원서</h1>
    <div class="section" style="margin-top:12px;">개인 정보</div>
    <table style="${T}">
      <colgroup><col style="width:15%"><col style="width:45%"><col style="width:15%"><col style="width:25%"></colgroup>
      <tr><th style="${TH}">성 명</th><td style="${TD}">(한글) ${esc(spaced(a.name))}&nbsp;&nbsp;&nbsp;(영문) ${esc(a.nameEn)}</td><th style="${TH}">생년월일</th><td style="${TD}">${esc(birthDateText(a.birthDate))}</td></tr>
      <tr><th style="${TH}">휴대전화</th><td style="${TD}">${esc(a.phone)}</td><th style="${TH}">이메일</th><td style="${TD}word-break:break-all;">${esc(a.email)}</td></tr>
    </table>
    <table style="${T}">
      <colgroup><col style="width:21%"><col style="width:21%"><col style="width:21%"><col style="width:21%"><col style="width:16%"></colgroup>
      <tr><th style="${TH}text-align:left;" colspan="5">자격 요건 <span style="font-weight:400;font-size:11px;">* 보유 여부는 자격증 발급기관/발급번호/발급일자로 기재 (보유 자격증 모두 기재)</span></th></tr>
      <tr>${KS_QUALIFICATION_KINDS.map((k) => `<th style="${TH}font-size:11px;word-break:keep-all;line-height:1.35;">${box(!!qual(k))} ${QUAL_HEAD[k]}</th>`).join('')}<th style="${TH}font-size:11px;">${box(!quals.length)} 없음</th></tr>
      <tr style="height:44px;">${KS_QUALIFICATION_KINDS.map((k) => `<td style="${TD}font-size:11px;word-break:keep-all;line-height:1.35;">${esc(qual(k)?.detail)}</td>`).join('')}<td style="${TD}"></td></tr>
    </table>
    <table style="${T}">
      <colgroup><col style="width:15%"><col style="width:35%"><col style="width:20%"><col style="width:30%"></colgroup>
      <tr><th style="${TH}text-align:left;" colspan="4">호치민시한국국제학교 소속 교원</th></tr>
      <tr><th style="${TH}">소속</th><td style="${TD}">${box(a.affiliation === 'elementary')} 초등&nbsp;&nbsp;&nbsp;&nbsp;${box(a.affiliation === 'secondary')} 중등</td><th style="${TH}">현재 직무 (직위)</th><td style="${TD}">${inSchool ? esc(a.affiliationDetail) : ''}</td></tr>
    </table>
    <table style="${T}">
      <colgroup><col style="width:16%"><col style="width:24%"><col style="width:18%"><col style="width:24%"><col style="width:18%"></colgroup>
      <tr><th style="${TH}text-align:left;" colspan="5">외부 교원 <span style="font-weight:400;font-size:11px;">(현재 호치민시한국국제학교 소속 직원은 작성 필요 없음)</span>${a.affiliation === 'external' && a.affiliationDetail ? ` — 현재 직업: ${esc(a.affiliationDetail)}` : ''}</th></tr>
      <tr><th style="${TH}">교직 경력</th><th style="${TH}">학교명</th><th style="${TH}">재직 기간</th><th style="${TH}">학교명</th><th style="${TH}">재직 기간</th></tr>
      ${careerRows}
    </table>
    <div class="section">한글학교 지원 내용</div>
    <table style="${T}">
      <colgroup><col style="width:22%"><col style="width:78%"></colgroup>
      <tr><th style="${TH}">근무 기간</th><td style="${TD}">${esc(ctx.workPeriod)}</td></tr>
    </table>
    <table style="${T}">
      <colgroup><col style="width:22%"><col style="width:26%"><col style="width:26%"><col style="width:26%"></colgroup>
      <tr><th style="${TH}" rowspan="2">담당 희망<br>학년 및 과목</th><th style="${TH}">1지망</th><th style="${TH}">2지망</th><th style="${TH}">3지망</th></tr>
      <tr>${prefCols.map((p) => `<td style="${TD}text-align:center;font-weight:700;">${esc(p.grade)}</td>`).join('')}</tr>
      <tr><th style="${TH}">과목 <span style="font-weight:400;font-size:10px;">(4~8학년)</span></th>${prefCols.map((p) => `<td style="${TD}text-align:center;font-size:11px;">${p.grade ? p.subjectLine : ''}</td>`).join('')}</tr>
      <tr><td style="${TD}font-size:11px;" colspan="4">※ 4~8학년만 과목을 선택합니다. 학교 사정에 따라 희망 학년과 과목에 배정되지 않을 수 있습니다.</td></tr>
    </table>
    <table style="${T}">
      <tr><th style="${TH}" colspan="3">${KS_SCHOOL_NAME} 교육경력 (총 ${history.length} 학기)</th></tr>
      <tr><th style="${TH}">년도</th><th style="${TH}">학기</th><th style="${TH}">담당 학년</th></tr>
      ${historyRows}
    </table>
    ${!a.preferences?.length && a.career ? `<table style="${T}"><tr><th style="${TH}width:22%;">관련 경력</th><td style="${TD}">${nl(a.career)}</td></tr></table>` : ''}
  </div>
  <div style="${B}padding:14px 16px;margin-top:10px;font-size:13px;line-height:1.9;text-align:center;">
    <div>상기 본인은 ${esc(ctx.termLabel)} ${KS_SCHOOL_NAME} 교사로 지원합니다.</div>
    <div style="margin-top:6px;">${dateKo(a.submittedAt)}</div>
    <div style="text-align:right;margin-top:4px;"><span class="sign">신청인 : ${esc(spaced(a.name))}&nbsp;&nbsp;${sign}</span></div>
    <div style="font-weight:800;font-size:15px;margin-top:6px;">${KS_SCHOOL_NAME}장 귀중</div>
    <div style="text-align:left;font-size:11px;margin-top:6px;">※ 첨부 : ${KS_SCHOOL_NAME} 지원 교사 자기소개서 1부.</div>
  </div></div>`;
}

function introSheet(a: KsApplicationPrintData): string {
  const part = (title: string, body: string | undefined) => `
    <div class="section" style="margin-top:14px;">${title}</div>
    <div class="ks-text" style="${B}padding:12px 14px;margin-top:6px;font-size:13px;line-height:1.75;flex:1 1 auto;min-height:60mm;white-space:normal;word-break:keep-all;">${nl(body)}</div>`;
  return `<div class="sheet ks-fit" style="justify-content:flex-start;">
    <h1 style="font-size:20px;">${KS_SCHOOL_NAME} 지원 교사 자기소개서</h1>
    <div style="text-align:right;font-size:13px;margin-top:6px;">성명 : ${esc(spaced(a.name))}</div>
    <div style="display:flex;flex-direction:column;flex:1;">
      ${part('1. 지원 동기', a.motivation)}
      ${part('2. 향후 지도 계획', a.teachingPlan)}
    </div>
  </div>`;
}

/**
 * 한 사람 = A4 정확히 2장: 쪽 높이를 고정하고, 내용이 넘치면 자기소개서 글자를 줄이고(최소 9px)
 * 그래도 넘치면 쪽 전체를 비율대로 줄인다. 인쇄 창의 자동 인쇄보다 먼저 실행된다.
 */
const FIT_STYLE = `<style>
  .sheet.ks-fit { height: 270mm; min-height: 0; overflow: hidden; }
  .sheet.ks-fit > * { flex-shrink: 0; }
</style>`;
const FIT_SCRIPT = `<script>(function () {
  document.querySelectorAll('.sheet.ks-fit').forEach(function (sheet) {
    var over = function () { return sheet.scrollHeight > sheet.clientHeight + 1; };
    var texts = sheet.querySelectorAll('.ks-text');
    var size = 13;
    while (over() && texts.length && size > 9) {
      size -= 0.5;
      texts.forEach(function (t) { t.style.fontSize = size + 'px'; t.style.lineHeight = size < 11 ? '1.55' : '1.7'; });
    }
    if (over()) {
      var ratio = Math.max(0.5, (sheet.clientHeight / sheet.scrollHeight) * 0.97);
      Array.prototype.forEach.call(sheet.children, function (c) { c.style.zoom = String(ratio); });
    }
  });
})();</script>`;

/** 지원서 출력 (여러 명이면 한 창에 이어서) */
export function printInstructorApplications(list: KsApplicationPrintData[], ctx: KsApplicationPrintContext): boolean {
  if (!list.length) return false;
  const body = FIT_STYLE + list.map((a) => applicationSheet(a, ctx) + introSheet(a)).join('') + FIT_SCRIPT;
  const who = list.length === 1 ? list[0].name : `${list.length}명`;
  return openPrintWindow(`${ctx.termLabel}_한글학교_교사지원서_${who}`.replace(/\s+/g, '_'), body);
}
