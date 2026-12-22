import type { OrgStructure, UserProfile } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import type { CaseKind, GuidanceCase, GuidanceStudent, HearingStatus, MeetingInput, PreventionAudience, PreventionItem, Semester } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 3월에 시작하는 학년도 */
export const schoolYearOf = (date: string) => {
  const [y, m] = date.split('-').map(Number);
  return m >= 3 ? y : y - 1;
};

export const koreanDate = (d?: string) => {
  const [y, m, day] = (d || '').split('-').map(Number);
  if (!y || !m || !day) return '';
  return `${y}년 ${m}월 ${day}일(${'일월화수목금토'[new Date(y, m - 1, day).getDay()]})`;
};

export const AUDIENCES: { key: PreventionAudience; label: string }[] = [
  { key: 'student', label: '학생' },
  { key: 'staff', label: '교직원' },
  { key: 'parent', label: '학부모' },
];
export const audienceLabel = (k: PreventionAudience) => AUDIENCES.find((a) => a.key === k)?.label || '';

export const CASE_KINDS: { key: CaseKind; label: string; className: string }[] = [
  { key: 'discipline', label: '생활지도·선도', className: 'bg-sky-100 text-sky-800 border-sky-300' },
  { key: 'violence', label: '학교폭력', className: 'bg-rose-100 text-rose-800 border-rose-300' },
  { key: 'authority', label: '교육활동 침해', className: 'bg-amber-100 text-amber-900 border-amber-300' },
];
export const caseKind = (k: CaseKind) => CASE_KINDS.find((x) => x.key === k) || CASE_KINDS[0];

export const HEARINGS: { key: HearingStatus; label: string }[] = [
  { key: '', label: '아직 없음' },
  { key: 'attended', label: '회의에 나와 진술' },
  { key: 'written', label: '서면으로 제출' },
  { key: 'declined', label: '기회를 주었으나 진술하지 않음' },
];
export const hearingLabel = (k?: HearingStatus) => HEARINGS.find((h) => h.key === (k || ''))!.label;

export interface MeasureDef {
  key: string;
  label: string;
}
const NONE: MeasureDef = { key: 'none', label: '조치 없음' };
const OTHER: MeasureDef = { key: 'other', label: '기타 (직접 입력)' };

/** 초·중등교육법 시행령 제31조의 징계 */
const DISCIPLINE_MEASURES: MeasureDef[] = [
  { key: 'school_service', label: '학교 내의 봉사' },
  { key: 'social_service', label: '사회봉사' },
  { key: 'special_education', label: '특별교육 이수' },
  { key: 'suspension', label: '출석정지' },
  { key: 'expulsion', label: '퇴학 처분' },
];
/** 학교폭력예방법 제17조 제1항 */
const VIOLENCE_MEASURES: MeasureDef[] = [
  { key: 'v1', label: '1호 서면사과' },
  { key: 'v2', label: '2호 접촉·협박·보복행위 금지' },
  { key: 'v3', label: '3호 학교에서의 봉사' },
  { key: 'v4', label: '4호 사회봉사' },
  { key: 'v5', label: '5호 특별교육 이수 또는 심리치료' },
  { key: 'v6', label: '6호 출석정지' },
  { key: 'v7', label: '7호 학급교체' },
  { key: 'v8', label: '8호 전학' },
  { key: 'v9', label: '9호 퇴학 처분' },
];

export const measuresFor = (kind: CaseKind): MeasureDef[] => [NONE, ...(kind === 'violence' ? VIOLENCE_MEASURES : DISCIPLINE_MEASURES), OTHER];

export function measureText(c: Pick<GuidanceCase, 'kind' | 'measure' | 'measureDetail' | 'suspensionDays'>): string {
  if (!c.measure) return '';
  const base = c.measure === 'other' ? c.measureDetail || '기타' : measuresFor(c.kind).find((m) => m.key === c.measure)?.label || c.measure;
  return isSuspension(c.measure) && c.suspensionDays ? `${base} ${c.suspensionDays}일` : base;
}

export const isSuspension = (m?: string) => m === 'suspension' || m === 'v6';
export const isExpulsion = (m?: string) => m === 'expulsion' || m === 'v9';

export type CaseStage = 'received' | 'referred' | 'decided' | 'executing' | 'closed' | 'cancelled';
export const STAGES: { key: CaseStage; label: string; className: string }[] = [
  { key: 'received', label: '접수·조사', className: 'bg-slate-100 text-slate-800 border-slate-300' },
  { key: 'referred', label: '위원회 회부', className: 'bg-amber-100 text-amber-900 border-amber-300' },
  { key: 'decided', label: '조치 결정', className: 'bg-rose-100 text-rose-800 border-rose-300' },
  { key: 'executing', label: '통지·이행 중', className: 'bg-blue-100 text-blue-800 border-blue-300' },
  { key: 'closed', label: '종결', className: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  { key: 'cancelled', label: '등록 취소', className: 'bg-white text-slate-500 border-slate-300' },
];

/** 진행 단계는 따로 저장하지 않고 입력된 내용으로 정한다 */
export function stageOf(c: GuidanceCase): CaseStage {
  if (c.cancelledOn) return 'cancelled';
  if (c.closedOn) return 'closed';
  if (c.measure) return c.noticeOn ? 'executing' : 'decided';
  return c.meetingId ? 'referred' : 'received';
}
export const stageDef = (s: CaseStage) => STAGES.find((x) => x.key === s)!;

/** 그 학년도에 같은 학생이 받은 다른 출석정지 일수 합 (선도 징계만) */
export const otherSuspensionDays = (cases: GuidanceCase[], c: GuidanceCase) =>
  cases
    .filter((x) => x.id !== c.id && x.studentId === c.studentId && x.academicYear === c.academicYear && x.kind !== 'violence' && !x.cancelledOn && x.measure === 'suspension')
    .reduce((sum, x) => sum + (x.suspensionDays || 0), 0);

export type CaseErrors = Partial<Record<keyof GuidanceCase, string>>;

export function validateCase(c: GuidanceCase, otherDays: number): CaseErrors {
  const e: CaseErrors = {};
  if (!c.incidentDate) e.incidentDate = '사안 발생일을 선택해 주세요.';
  if (!c.details.trim()) e.details = '사안 내용을 입력해 주세요.';
  if (c.measure) {
    if (!c.decidedOn) e.decidedOn = '조치를 결정한 날을 선택해 주세요.';
    if (c.measure === 'other' && !c.measureDetail?.trim()) e.measureDetail = '조치 내용을 입력해 주세요.';
    if (c.measure !== 'none' && !c.hearing) e.hearing = '징계 전에 학생·보호자에게 의견 진술 기회를 주어야 합니다. 진술 방법을 선택해 주세요.';
    if (isSuspension(c.measure)) {
      const days = c.suspensionDays || 0;
      if (!Number.isInteger(days) || days < 1) e.suspensionDays = '출석정지 일수를 1 이상의 숫자로 입력해 주세요.';
      else if (c.measure === 'suspension' && days > 10) e.suspensionDays = '선도 징계의 출석정지는 1회 10일을 넘을 수 없습니다.';
      else if (c.measure === 'suspension' && days + otherDays > 30)
        e.suspensionDays = `출석정지는 한 해 30일을 넘을 수 없습니다. (이미 ${otherDays}일)`;
    }
  }
  if (c.startOn && c.endOn && c.endOn < c.startOn) e.endOn = '이행 종료일은 시작일보다 빠를 수 없습니다.';
  if (c.noticeOn && !c.measure) e.noticeOn = '조치를 먼저 선택해 주세요.';
  if (c.closedOn && !c.measure && !c.closingNote?.trim()) e.closingNote = '조치 없이 종결하는 까닭을 적어 주세요.';
  return e;
}

export type MeetingErrors = Partial<Record<keyof MeetingInput, string>>;
export function validateMeeting(m: MeetingInput): MeetingErrors {
  const e: MeetingErrors = {};
  if (!Number.isInteger(m.round) || m.round < 1) e.round = '회차를 1 이상의 숫자로 입력해 주세요.';
  if (!m.date) e.date = '회의 날짜를 선택해 주세요.';
  if (!m.time) e.time = '회의 시각을 입력해 주세요.';
  if (!m.place.trim()) e.place = '장소를 입력해 주세요.';
  if (m.status === 'held' && !m.minutes.trim()) e.minutes = '개최 완료로 저장하려면 회의 내용을 입력해 주세요.';
  return e;
}

export type ItemErrors = Partial<Record<keyof PreventionItem, string>>;
export function validateItem(i: PreventionItem): ItemErrors {
  const e: ItemErrors = {};
  if (!i.title.trim()) e.title = '교육 이름을 입력해 주세요.';
  if (!i.target.trim()) e.target = '대상을 입력해 주세요.';
  if (!i.period.trim()) e.period = '시기를 입력해 주세요.';
  if (!Number.isFinite(i.hours) || i.hours < 0) e.hours = '시간은 0 이상의 숫자로 입력해 주세요.';
  return e;
}

/** 그 학기 계획에서 빠졌거나 아직 실시하지 않은 대상 */
export function audienceCoverage(items: PreventionItem[], semester: Semester) {
  return AUDIENCES.map((a) => {
    const list = items.filter((i) => i.semester === semester && i.audience === a.key);
    return { ...a, planned: list.length, done: list.filter((i) => i.doneOn).length };
  });
}

const monthOf = (p: string) => {
  const m = Number(p.match(/\d+/)?.[0]);
  return m ? (m < 3 ? m + 12 : m) : 99;
};
export const sortItems = (items: PreventionItem[]) =>
  [...items].sort((a, b) => a.semester - b.semester || monthOf(a.period) - monthOf(b.period) || a.title.localeCompare(b.title, 'ko'));

const base = (semester: Semester, audience: PreventionAudience, title: string, target: string, period: string, hours: number, method: string, leader: string) => ({
  semester, audience, title, target, period, hours, method, leader,
});
/** 처음 만들 때 불러오는 기본 계획 — 학교 사정에 맞게 고쳐 쓴다 */
export const DEFAULT_ITEMS: Omit<PreventionItem, 'id'>[] = [
  base(1, 'student', '학교폭력 예방교육', '1~6학년', '3월', 1, '학급별 교육 (학교폭력의 뜻, 신고 방법)', '담임교사'),
  base(1, 'student', '어울림 프로그램', '1~6학년', '4~6월', 4, '교과·창의적 체험활동 연계 (공감, 의사소통, 갈등 해결)', '담임교사'),
  base(1, 'student', '학교폭력 예방 캠페인', '1~6학년', '5월', 1, '등굣길 캠페인, 표어·포스터 활동', '생활지도 담당'),
  base(1, 'staff', '교직원 학교폭력 예방 연수', '전 교직원', '3월', 1, '사안 처리 절차와 초기 대응 연수', '생활지도 담당'),
  base(1, 'parent', '학부모 학교폭력 예방교육', '전체 학부모', '3월', 1, '학부모총회 교육 및 가정통신문', '생활지도 담당'),
  base(2, 'student', '학교폭력 예방교육', '1~6학년', '9월', 1, '학급별 교육 (사이버폭력 예방 포함)', '담임교사'),
  base(2, 'student', '어울림 프로그램', '1~6학년', '9~11월', 4, '교과·창의적 체험활동 연계 (감정 조절, 학교폭력 인식·대처)', '담임교사'),
  base(2, 'student', '학교폭력 예방 캠페인', '1~6학년', '10월', 1, '친구 사랑 주간 운영', '생활지도 담당'),
  base(2, 'staff', '교직원 학교폭력 예방 연수', '전 교직원', '9월', 1, '사례 중심 연수', '생활지도 담당'),
  base(2, 'parent', '학부모 학교폭력 예방교육', '전체 학부모', '9월', 1, '가정통신문 및 온라인 자료 안내', '생활지도 담당'),
];

const digits = (v: unknown) => String(v ?? '').replace(/[^0-9]/g, '');
const INACTIVE = ['deleted', 'withdrawn', 'graduated', 'transferred'];
export function guidanceStudents(list: MasterStudent[]): GuidanceStudent[] {
  return list
    .filter((s) => (s.studentId || s.id) && s.name && !INACTIVE.includes(String(s.status || '').toLowerCase()))
    .map((s) => ({ id: s.studentId || s.id || '', name: s.name, grade: digits(s.grade), classNum: digits(s.classNum), studentNum: digits(s.studentNum) }))
    .filter((s) => s.grade && s.classNum)
    .sort((a, b) => +a.grade - +b.grade || +a.classNum - +b.classNum || (+a.studentNum || 999) - (+b.studentNum || 999));
}

export const studentLabel = (s: { grade: string; classNum: string; studentNum: string } & ({ name: string } | { studentName: string })) =>
  `${s.grade}-${s.classNum}${s.studentNum ? ` ${s.studentNum}번` : ''} ${'name' in s ? s.name : s.studentName}`;

/** 결재 문서용 이름 가림 (홍길동 → 홍○○) */
export const maskName = (name: string) => {
  const n = name.trim();
  return n ? n[0] + '○'.repeat(Math.max(1, Math.min(n.length - 1, 3))) : '';
};

/**
 * 사안·위원회 기록 열람 권한 — firestore.rules `isGuidanceAuthorized()` 와 같은 기준
 * (관리자, 교장, 교감, 조직도의 안전지도 담당자). 이 화면에 들어올 수 있는 사람보다 좁다.
 */
export function canUseGuidanceRecords(email?: string | null, profile?: UserProfile | null, org?: Partial<OrgStructure> | null) {
  const me = (email || '').trim().toLowerCase();
  if (!me) return false;
  if (profile?.isAdmin) return true;
  return [org?.principal, org?.vicePrincipal, ...(org?.safetyManagers || [])].some((e) => (e || '').toLowerCase() === me);
}
