import { KS_AFFILIATION_LABELS, ksGradeLabel } from './constants';
import { normalizeName, normalizePhone } from './rules';
import type {
  KoreanSchoolInstructor,
  KoreanSchoolStudent,
  KoreanSchoolTerm,
  KsGender,
  KsInstructorAffiliation,
} from '@/lib/types/koreanSchool';

/**
 * 한글학교 명단 엑셀 일괄 등록: 템플릿 만들기 · 파일 읽기 · 행 검사
 * - 첫 시트의 첫 줄을 제목 줄로 읽는다. 제목의 '*'와 띄어쓰기는 무시한다.
 * - 오류가 있는 행은 등록하지 않고 행 번호와 이유를 알려 준다.
 */

export interface KsImportIssue {
  row: number; // 엑셀 행 번호 (제목 줄 = 1)
  name: string;
  message: string;
}

export interface KsImportResult<T> {
  items: (T & { row: number })[];
  errors: KsImportIssue[];
  skipped: KsImportIssue[]; // 이미 있는 학생 등 건너뛴 행
}

export type KsStudentImportItem = Pick<KoreanSchoolStudent, 'course' | 'grade' | 'name' | 'nameEn' | 'gender' | 'phone' | 'address' | 'parentName' | 'busUse' | 'memo'>;
export type KsInstructorImportItem = Pick<KoreanSchoolInstructor, 'name' | 'email' | 'phone' | 'affiliation' | 'affiliationDetail' | 'desiredCourse' | 'desiredGrades' | 'career' | 'needsSystemAccess'>;

const STUDENT_HEADERS = ['강좌*', '학년*', '이름*', '성별*', '보호자 전화번호*', '주소*', '영문 이름', '보호자 이름', '스쿨버스(O/X)', '전달 사항'];
const INSTRUCTOR_HEADERS = ['이름*', '이메일*', '전화번호*', '소속*', '소속 상세', '희망 강좌', '희망 학년', '관련 경력', '시스템 접근 필요(O/X)'];
const AFFILIATION_INPUTS: Record<KsInstructorAffiliation, string> = { elementary: '본교 초등', secondary: '본교 중등', external: '외부' };

const key = (h: string) => String(h || '').replace(/[*\s]/g, '').replace(/\(.*\)/, '');

async function writeTemplate(fileName: string, headers: string[], guide: string[][], widths: number[]) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([headers]);
  sheet['!cols'] = widths.map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, sheet, '명단');
  const help = XLSX.utils.aoa_to_sheet(guide);
  help['!cols'] = [{ wch: 22 }, { wch: 70 }];
  XLSX.utils.book_append_sheet(wb, help, '작성 안내');
  XLSX.writeFile(wb, fileName);
}

/** 학생 명단 템플릿 */
export function downloadStudentTemplate(term: KoreanSchoolTerm) {
  return writeTemplate(`${term.label}_한글학교_학생명단_템플릿.xlsx`.replace(/\s+/g, '_'), STUDENT_HEADERS, [
    ['항목', '적는 법'],
    ['공통', "'명단' 시트 2번째 줄부터 학생 1명당 1줄씩 적습니다. 제목 줄은 지우거나 바꾸지 마세요. * 표시는 필수입니다."],
    ['강좌*', term.courses.join(' / ')],
    ['학년*', `${term.grades.map((g) => ksGradeLabel(g)).join(' / ')} (숫자만 적어도 됩니다. 예: 3)`],
    ['성별*', '남 / 여'],
    ['보호자 전화번호*', '090-123-4567처럼 하이픈(-)을 넣어 주세요. 숫자만 적으면 엑셀이 맨 앞 0을 지울 수 있습니다.'],
    ['주소*', '아파트 이름과 동·호수까지 (스쿨버스 정류장을 정할 때 씁니다)'],
    ['스쿨버스(O/X)', '토요일 스쿨버스를 타면 O, 아니면 비워 둡니다.'],
    ['예시', '한글반 | 3 | 홍길동 | 남 | 090-123-4567 | 선라이즈 시티 V3-1201 | Hong Gildong | 홍판서 | O | 알레르기 없음'],
  ], [10, 8, 12, 6, 18, 36, 16, 12, 14, 24]);
}

/** 강사 명단 템플릿 */
export function downloadInstructorTemplate(term: KoreanSchoolTerm) {
  return writeTemplate(`${term.label}_한글학교_강사명단_템플릿.xlsx`.replace(/\s+/g, '_'), INSTRUCTOR_HEADERS, [
    ['항목', '적는 법'],
    ['공통', "'명단' 시트 2번째 줄부터 강사 1명당 1줄씩 적습니다. 제목 줄은 지우거나 바꾸지 마세요. * 표시는 필수입니다."],
    ['이메일*', '로그인에 쓸 계정입니다. 학교 계정(@kshcm.net)이 있으면 그 주소를 적어 주세요. 같은 이메일이 이미 있으면 내용을 고칩니다.'],
    ['소속*', `${Object.values(AFFILIATION_INPUTS).join(' / ')} (${Object.values(KS_AFFILIATION_LABELS).join(' / ')}로 적어도 됩니다)`],
    ['희망 강좌', `${term.courses.join(' / ')} (비우면 상관없음)`],
    ['시스템 접근 필요(O/X)', '본교 계정이 없어 한글학교 담임 화면 권한이 필요하면 O. 본교 초등 교사는 적지 않아도 됩니다.'],
    ['예시', '김선생 | teacher@kshcm.net | 090-123-4567 | 본교 중등 | 국어과 | 한글반 | 3~4학년 | 한글학교 2년 | O'],
  ], [10, 28, 16, 12, 16, 10, 12, 24, 20]);
}

/** 첫 시트를 제목 줄 기준 객체 배열로 읽는다 (행 번호 포함) */
async function readRows(file: File): Promise<{ row: number; values: Record<string, string> }[]> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' });
  const headers = (aoa[0] || []).map((h) => key(String(h)));
  return aoa.slice(1).map((cells, i) => {
    const values: Record<string, string> = {};
    headers.forEach((h, c) => { if (h) values[h] = String(cells[c] ?? '').trim(); });
    return { row: i + 2, values };
  }).filter((r) => Object.values(r.values).some(Boolean));
}

function phoneText(v: string): string {
  const t = v.trim();
  return /^\d{9}$/.test(t) ? `0${t}` : t; // 엑셀이 지운 맨 앞 0 되살리기
}
const yes = (v: string) => /^(o|y|yes|예|네|이용|필요|true|1|v|✓|○)$/i.test(v.trim());

function parseGrade(v: string, grades: string[]): string | null {
  const t = v.trim().replace(/\s+/g, '');
  if (!t) return null;
  const plain = t.replace(/학년$/, '');
  const hit = grades.find((g) => g.toLowerCase() === plain.toLowerCase() || ksGradeLabel(g).replace(/\s+/g, '') === t);
  if (hit) return hit;
  if (/^(유치|유치원|k)$/i.test(plain)) return grades.find((g) => g.toUpperCase() === 'K') || null;
  return null;
}

function parseGender(v: string): KsGender | null {
  const t = v.trim().toLowerCase();
  if (/^(남|남자|남학생|m|male)$/.test(t)) return '남';
  if (/^(여|여자|여학생|f|female)$/.test(t)) return '여';
  return null;
}

function parseAffiliation(v: string): KsInstructorAffiliation | null {
  const t = v.replace(/\s+/g, '');
  if (!t) return null;
  if (/중등/.test(t)) return 'secondary';
  if (/외부|아님|교사아님|일반/.test(t)) return 'external';
  if (/초등|유초등|유치/.test(t)) return 'elementary';
  return null;
}

/** 학생 명단 파일 검사: 이미 이 학기에 있는 학생(이름+전화+강좌)은 건너뛴다 */
export async function parseStudentFile(file: File, term: KoreanSchoolTerm, existing: KoreanSchoolStudent[]): Promise<KsImportResult<KsStudentImportItem>> {
  const rows = await readRows(file);
  const result: KsImportResult<KsStudentImportItem> = { items: [], errors: [], skipped: [] };
  const seen = new Set(existing.filter((s) => s.status !== 'cancelled').map((s) => `${normalizeName(s.name)}|${s.phoneKey || normalizePhone(s.phone)}|${s.course}`));

  rows.forEach(({ row, values: v }) => {
    const name = v['이름'] || '';
    const problems: string[] = [];
    const course = term.courses.find((c) => c.replace(/\s+/g, '') === (v['강좌'] || '').replace(/\s+/g, ''));
    if (!course) problems.push(`강좌는 ${term.courses.join('/')} 중 하나`);
    const grade = parseGrade(v['학년'] || '', term.grades);
    if (!grade) problems.push('학년을 알 수 없음');
    if (name.replace(/\s+/g, '').length < 2) problems.push('이름 2글자 이상');
    const gender = parseGender(v['성별'] || '');
    if (!gender) problems.push('성별은 남/여');
    const phone = phoneText(v['보호자전화번호'] || v['전화번호'] || '');
    if (normalizePhone(phone).replace(/\D/g, '').length < 8) problems.push('보호자 전화번호 확인');
    const address = v['주소'] || '';
    if (address.length < 2) problems.push('주소 필요');
    if (problems.length) {
      result.errors.push({ row, name, message: problems.join(', ') });
      return;
    }
    const dupKey = `${normalizeName(name)}|${normalizePhone(phone)}|${course}`;
    if (seen.has(dupKey)) {
      result.skipped.push({ row, name, message: '이미 명단에 있음' });
      return;
    }
    seen.add(dupKey);
    result.items.push({
      row, course: course!, grade: grade!, name: name.trim(), nameEn: v['영문이름'] || '', gender: gender!, phone, address,
      parentName: v['보호자이름'] || '', busUse: yes(v['스쿨버스'] || ''), memo: v['전달사항'] || '',
    });
  });
  return result;
}

/** 강사 명단 파일 검사: 이메일이 같으면 기존 강사 정보를 고친다 */
export async function parseInstructorFile(file: File, term: KoreanSchoolTerm): Promise<KsImportResult<KsInstructorImportItem>> {
  const rows = await readRows(file);
  const result: KsImportResult<KsInstructorImportItem> = { items: [], errors: [], skipped: [] };
  const seen = new Set<string>();

  rows.forEach(({ row, values: v }) => {
    const name = (v['이름'] || '').trim();
    const email = (v['이메일'] || '').trim().toLowerCase();
    const problems: string[] = [];
    if (name.length < 2) problems.push('이름 2글자 이상');
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) problems.push('이메일 확인');
    const phone = phoneText(v['전화번호'] || '');
    if (normalizePhone(phone).replace(/\D/g, '').length < 8) problems.push('전화번호 확인');
    const affiliation = parseAffiliation(v['소속'] || '');
    if (!affiliation) problems.push('소속은 본교 초등/본교 중등/외부');
    const desired = (v['희망강좌'] || '').trim();
    const desiredCourse = term.courses.find((c) => c.replace(/\s+/g, '') === desired.replace(/\s+/g, '')) || '';
    if (desired && !desiredCourse && !/상관없|무관/.test(desired)) problems.push(`희망 강좌는 ${term.courses.join('/')}`);
    if (problems.length) {
      result.errors.push({ row, name, message: problems.join(', ') });
      return;
    }
    if (seen.has(email)) {
      result.skipped.push({ row, name, message: '파일 안에 같은 이메일이 또 있음' });
      return;
    }
    seen.add(email);
    result.items.push({
      row, name, email, phone, affiliation: affiliation!, affiliationDetail: v['소속상세'] || '', desiredCourse,
      desiredGrades: v['희망학년'] || '', career: v['관련경력'] || '',
      needsSystemAccess: affiliation !== 'elementary' && yes(v['시스템접근필요'] || ''),
    });
  });
  return result;
}
