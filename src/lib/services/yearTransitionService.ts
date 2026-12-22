import { collection, doc, getDoc, getDocs, setDoc, onSnapshot } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import type { OrgStructure } from '@/lib/types';
import type {
  FacilityLite,
  HomeroomEditable,
  OrgDraftDoc,
  PlacementDraft,
  RosterRoleLite,
  StudentPlacement,
  YearTransitionDraft,
} from '@/lib/year-transition/types';
import { SCHOOL_GRADES } from '@/lib/year-transition/types';
import { cleanForFirestore } from '@/lib/year-transition/orgDraft';

/**
 * 학년도 전환 준비 초안 저장소 (현재 학년도 데이터는 읽기만 하고 절대 쓰지 않는다)
 *  - settings/year_transition_{차년도}            : 학급 수·담임·학년부장 + 진행 상태
 *  - settings/year_transition_{차년도}_placements : 학생 진급·반편성 초안
 *  - settings/year_transition_{차년도}_org        : 조직도(리더십·부서·업무 담당·교과전담) 초안
 * 업무분장표·시설 차년도 매핑은 기존 저장소를 읽기만 한다.
 */

const draftDocId = (targetYear: number) => `year_transition_${targetYear}`;
const placementDocId = (targetYear: number) => `year_transition_${targetYear}_placements`;
const lc = (e?: string | null) => (e || '').trim().toLowerCase();

export function emptyTransitionDraft(sourceYear: number, targetYear: number): YearTransitionDraft {
  return { sourceYear, targetYear, status: 'draft', classCounts: {}, homerooms: {}, gradeHeads: {} };
}

function normalizeDraft(data: any, sourceYear: number, targetYear: number): YearTransitionDraft {
  return {
    ...emptyTransitionDraft(sourceYear, targetYear),
    ...data,
    sourceYear: Number(data?.sourceYear) || sourceYear,
    targetYear,
    classCounts: data?.classCounts || {},
    homerooms: data?.homerooms || {},
    gradeHeads: data?.gradeHeads || {},
    subjectGroups: Array.isArray(data?.subjectGroups) ? data.subjectGroups : undefined,
    facilityTeachers: data?.facilityTeachers || {},
  };
}

/** 학급·담임 초안 실시간 구독 (여러 관리자가 동시에 볼 때 화면 동기화) */
export function onTransitionDraftUpdate(
  sourceYear: number,
  targetYear: number,
  callback: (draft: YearTransitionDraft, exists: boolean) => void,
) {
  return onSnapshot(
    doc(getDb(), 'settings', draftDocId(targetYear)),
    (snap) => callback(normalizeDraft(snap.exists() ? snap.data() : {}, sourceYear, targetYear), snap.exists()),
    (err) => {
      console.error('[yearTransition] 초안 구독 실패:', err);
      callback(emptyTransitionDraft(sourceYear, targetYear), false);
    },
  );
}

/** 학급 수·담임·학년부장 저장 — 세 필드를 통째로 교체 (지운 배정이 남지 않도록 mergeFields 사용) */
export async function saveHomeroomDraft(
  sourceYear: number,
  targetYear: number,
  payload: HomeroomEditable,
  updatedBy: string,
) {
  const classCounts: { [g: string]: number } = {};
  SCHOOL_GRADES.forEach((g) => {
    const n = Math.max(0, Math.min(20, Math.floor(Number(payload.classCounts?.[g]) || 0)));
    if (n > 0) classCounts[g] = n;
  });
  const homerooms: { [k: string]: string } = {};
  Object.entries(payload.homerooms || {}).forEach(([k, em]) => {
    if (lc(em)) homerooms[k] = lc(em);
  });
  const gradeHeads: { [g: string]: string } = {};
  Object.entries(payload.gradeHeads || {}).forEach(([g, em]) => {
    if (lc(em)) gradeHeads[g] = lc(em);
  });
  // 교과전담: 이름 없는 그룹은 빼고 교사 이메일 정리 (undefined 이면 저장 안 함 → 조직도 초안 값 사용)
  const extra: { [k: string]: any } = {};
  if (Array.isArray(payload.subjectGroups)) {
    extra.subjectGroups = payload.subjectGroups
      .map((g) => ({
        id: String(g.id || `subj_${Math.random().toString(36).slice(2, 8)}`),
        categoryName: String(g.categoryName || '').trim(),
        teacherEmails: Array.from(new Set((g.teacherEmails || []).map(lc).filter(Boolean))),
      }))
      .filter((g) => g.categoryName);
  }
  const facilityTeachers: { [id: string]: string } = {};
  Object.entries(payload.facilityTeachers || {}).forEach(([id, em]) => {
    if (id && typeof em === 'string') facilityTeachers[id] = lc(em);
  });
  await setDoc(
    doc(getDb(), 'settings', draftDocId(targetYear)),
    {
      sourceYear,
      targetYear,
      status: 'draft',
      classCounts,
      homerooms,
      gradeHeads,
      ...extra,
      facilityTeachers,
      updatedAt: new Date().toISOString(),
      updatedBy: lc(updatedBy),
    },
    {
      mergeFields: [
        'sourceYear', 'targetYear', 'status', 'classCounts', 'homerooms', 'gradeHeads', 'facilityTeachers', 'updatedAt', 'updatedBy',
        ...(extra.subjectGroups ? ['subjectGroups'] : []),
      ],
    },
  );
}

export async function getPlacementDraft(targetYear: number): Promise<PlacementDraft> {
  const snap = await getDoc(doc(getDb(), 'settings', placementDocId(targetYear)));
  const data = snap.exists() ? (snap.data() as PlacementDraft) : null;
  return { targetYear, placements: data?.placements || {}, updatedAt: data?.updatedAt, updatedBy: data?.updatedBy };
}

/** 학생 진급·반편성 초안 저장 (문서 전체 교체) */
export async function savePlacementDraft(
  targetYear: number,
  placements: { [studentId: string]: StudentPlacement },
  updatedBy: string,
) {
  // Firestore 맵 키에 쓸 수 없는 문자('/', '.')가 들어간 ID는 제외 (학생 ID는 문서 ID라 정상적으로는 없음)
  const clean: { [studentId: string]: StudentPlacement } = {};
  Object.entries(placements).forEach(([id, p]) => {
    if (!id || id.includes('/') || id.startsWith('__')) return;
    clean[id] = {
      studentId: p.studentId || id,
      studentEmail: p.studentEmail || '',
      name: p.name || '',
      fromGrade: p.fromGrade || '',
      fromClass: p.fromClass || '',
      fromNum: p.fromNum || '',
      toGrade: p.toGrade,
      toClass: p.toClass || '',
      toNum: p.toNum || '',
    };
  });
  const updatedAt = new Date().toISOString();
  await setDoc(doc(getDb(), 'settings', placementDocId(targetYear)), {
    targetYear,
    placements: clean,
    updatedAt,
    updatedBy: lc(updatedBy),
  });
  return updatedAt;
}

// ─── 차년도 조직도 초안 ──────────────────────────────────────────
const orgDocId = (targetYear: number) => `year_transition_${targetYear}_org`;

/** 조직도 초안 실시간 구독 (없으면 null) */
export function onOrgDraftUpdate(targetYear: number, callback: (draft: OrgDraftDoc | null) => void) {
  return onSnapshot(
    doc(getDb(), 'settings', orgDocId(targetYear)),
    (snap) => {
      if (!snap.exists()) return callback(null);
      const data = snap.data() as OrgDraftDoc;
      callback({ ...data, targetYear, org: data.org || {} });
    },
    (err) => {
      console.error('[yearTransition] 조직도 초안 구독 실패:', err);
      callback(null);
    },
  );
}

/** 조직도 초안 저장 (문서 전체 교체, 담임·학년부장 필드는 제외) */
export async function saveOrgDraft(
  targetYear: number,
  org: Partial<OrgStructure>,
  updatedBy: string,
  seededFrom?: OrgDraftDoc['seededFrom'],
) {
  const { homerooms: _h, gradeHeads: _g, returningTeacherEmails: _r, ...rest } = org as any;
  const payload: OrgDraftDoc = cleanForFirestore({
    targetYear,
    org: rest,
    ...(seededFrom ? { seededFrom } : {}),
    updatedAt: new Date().toISOString(),
    updatedBy: lc(updatedBy),
  });
  await setDoc(doc(getDb(), 'settings', orgDocId(targetYear)), payload);
}

// ─── 연결 데이터 (읽기 전용) ─────────────────────────────────────

/** 인수인계 > 차년도 업무분장표 (settings/handover_next_year_roster_{올해 학년도}) */
export async function getRosterRolesLite(sourceYear: number): Promise<{ exists: boolean; roles: RosterRoleLite[]; updatedAt?: string }> {
  const snap = await getDoc(doc(getDb(), 'settings', `handover_next_year_roster_${sourceYear}`));
  if (!snap.exists()) return { exists: false, roles: [] };
  const data = snap.data() as any;
  const roles: RosterRoleLite[] = (Array.isArray(data.roles) ? data.roles : []).map((r: any) => ({
    id: String(r.id || ''),
    name: String(r.name || '').trim(),
    dept: r.dept ? String(r.dept) : undefined,
    assigneeEmail: lc(r.assigneeEmail),
    assigneeName: String(r.assigneeName || ''),
  }));
  return { exists: true, roles, updatedAt: data.updatedAt };
}

/** 시설 문서 → 요약 */
export function toFacilityLite(id: string, f: any): FacilityLite {
  return {
    id,
    name: String(f.name || ''),
    fullName: String(f.fullName || f.name || ''),
    category: String(f.category || ''),
    isActive: f.isActive !== false,
    grade: f.grade ? Number(f.grade) : undefined,
    classNum: f.classNum ? Number(f.classNum) : undefined,
    teacherName: f.assignedTeacherName || f.teacherName || '',
    teacherEmail: lc(f.assignedTeacherEmail || f.teacherEmail),
    nextYearName: f.nextYearFullName || f.nextYearName || '',
    nextYearGrade: f.nextYearGrade ? Number(f.nextYearGrade) : undefined,
    nextYearClassNum: f.nextYearClassNum ? Number(f.nextYearClassNum) : undefined,
    nextYearTeacherName: f.nextYearTeacherName || '',
    nextYearTeacherEmail: lc(f.nextYearTeacherEmail),
    nextYearLocation: f.nextYearLocation || '',
  };
}

/** 설정 > 조직도 > 시설 및 학급 (safety_school_facilities) — 차년도 매핑 요약 */
export async function getFacilitiesLite(): Promise<FacilityLite[]> {
  const snap = await getDocs(collection(getDb(), 'safety_school_facilities'));
  return snap.docs
    .map((d) => ({ id: d.id, data: d.data() as any }))
    .sort((a, b) => Number(a.data.order || 0) - Number(b.data.order || 0))
    .map((d) => toFacilityLite(d.id, d.data));
}

/** 현재 조직도의 담임·학년부장·학년별 학급 수를 초안 시작값으로 */
export function draftSeedFromOrg(org: Partial<OrgStructure> | null | undefined) {
  const homerooms: { [k: string]: string } = {};
  const classCounts: { [g: string]: number } = {};
  Object.entries(org?.homerooms || {}).forEach(([k, em]) => {
    const [g, c] = k.split('-');
    const cn = parseInt(c, 10);
    if (!(SCHOOL_GRADES as readonly string[]).includes(g) || isNaN(cn)) return;
    if (lc(em)) homerooms[`${g}-${cn}`] = lc(em);
    classCounts[g] = Math.max(classCounts[g] || 0, cn);
  });
  const gradeHeads: { [g: string]: string } = {};
  Object.entries(org?.gradeHeads || {}).forEach(([g, em]) => {
    if (lc(em)) gradeHeads[g] = lc(em);
  });
  const subjectGroups = (org?.subjectTeacherGroups || []).map((g) => ({
    id: g.id,
    categoryName: g.categoryName,
    teacherEmails: (g.teacherEmails || []).map(lc).filter(Boolean),
  }));
  return { homerooms, classCounts, gradeHeads, subjectGroups, facilityTeachers: {} as { [id: string]: string } };
}
