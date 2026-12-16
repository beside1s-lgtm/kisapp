import { KS_WEEKDAY_LABELS, ksGradeLabel } from './constants';
import { generateTermClassDates, parseYmd } from './rules';
import type { KoreanSchoolTerm, KsGradePreference, KsQualificationKind } from '@/lib/types/koreanSchool';

/** 한글학교 강사 지원서 (학교 양식: 지원서 + 자기소개서) 공용 규칙 */

export const KS_SCHOOL_NAME = '호치민시토요한글학교';

export const KS_QUALIFICATION_LABELS: Record<KsQualificationKind, string> = {
  teacher: '한국 및 거주국 정교사자격증',
  korean_teacher: '한국어교원자격증',
  korean_course: '한국어교원 양성과정 수료',
  certification: '교사인증제 이수',
};
export const KS_QUALIFICATION_KINDS = Object.keys(KS_QUALIFICATION_LABELS) as KsQualificationKind[];

export const KS_MAX_PREFERENCES = 3;
export const KS_MAX_TEACHING_CAREER = 6;
export const KS_MAX_KS_HISTORY = 8;
export const KS_SIGNATURE_MAX_LENGTH = 200_000;
/** 자기소개서 글자 수 한도: 지원서 2장 안에 읽을 만한 글자 크기(약 9.5px 이상)로 들어가는 분량 */
export const KS_MOTIVATION_MAX = 800;
export const KS_TEACHING_PLAN_MAX = 1200;

/** 4~8학년만 과목(강좌)을 고른다 */
export function preferenceNeedsSubject(grade: string): boolean {
  const n = Number(grade);
  return Number.isInteger(n) && n >= 4 && n <= 8;
}

export function preferenceLabel(p: KsGradePreference): string {
  if (!p.grade) return '';
  return `${ksGradeLabel(p.grade)}${p.subject ? `(${p.subject})` : ''}`;
}

/** 예전 필드(희망 강좌·희망 학년)와 맞추기: 명단 표·엑셀이 그대로 쓰도록 */
export function derivePreferenceSummary(prefs: KsGradePreference[], courses: string[]): { desiredCourse: string; desiredGrades: string } {
  const valid = prefs.filter((p) => p.grade);
  const firstSubject = valid.find((p) => p.subject && courses.includes(p.subject))?.subject || '';
  return { desiredCourse: firstSubject, desiredGrades: valid.map(preferenceLabel).join(', ') };
}

const dotDate = (d: Date, withYear: boolean) => `${withYear ? `${d.getFullYear()}. ` : ''}${d.getMonth() + 1}. ${d.getDate()}.(${KS_WEEKDAY_LABELS[d.getDay()]})`;

/** 근무 기간 문구: 학기 운영 기간과 수업 주 수 (예: 2027. 3. 13.(토)~6. 26.(토) 14주) */
export function ksWorkPeriodText(term: Pick<KoreanSchoolTerm, 'operationStart' | 'operationEnd' | 'classWeekday' | 'holidays'>): string {
  const dates = generateTermClassDates(term);
  const first = parseYmd(dates[0] || term.operationStart);
  const last = parseYmd(dates[dates.length - 1] || term.operationEnd);
  if (!first || !last) return '';
  const sameYear = first.getFullYear() === last.getFullYear();
  return `${dotDate(first, true)}~${dotDate(last, !sameYear)}${dates.length ? ` ${dates.length}주` : ''}`;
}

/** 생년월일 표기 (1983-12-15 → 1983.12.15.) */
export function birthDateText(v: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  return m ? `${m[1]}.${m[2]}.${m[3]}.` : v || '';
}
