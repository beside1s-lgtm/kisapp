import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { onMasterStudentsUpdate } from '@/lib/services/masterStudentService';
import { getDb } from '@/lib/firebase';
import type { OrgStructure, UserProfile } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';

/**
 * 수준별 수업 그룹 (교육활동 > 수준별 수업 그룹)
 *
 * 학생 그룹은 1차로 학년-반(통합 학생 계정), 2차로 수준별 영어·베트남어 그룹으로 나눈다.
 * 그룹마다 담당 교사를 지정해 두면 전출자 교과 평가 요청 등에서 "이 학생을 실제로 가르친 교사"를 찾을 수 있다.
 * 저장 위치: settings/levelGroups { groups: LevelGroup[] } (문서 하나 — 학년·과목별 그룹 수가 적다)
 */

/** 수준별 수업 과목 키 — 기본 영어·베트남어, [과목 설정]에서 다른 교과를 추가할 수 있다 */
export type LevelSubject = string;
export type LevelSubjectDef = { key: LevelSubject; label: string };

export const DEFAULT_LEVEL_SUBJECTS: LevelSubjectDef[] = [
  { key: 'english', label: '영어' },
  { key: 'vietnamese', label: '베트남어' },
];
/** @deprecated 기본 과목 — 설정된 과목은 onLevelGroupsDoc 의 subjects 를 쓴다 */
export const LEVEL_SUBJECTS = DEFAULT_LEVEL_SUBJECTS;

export const levelSubjectLabel = (s: LevelSubject, subjects: LevelSubjectDef[] = DEFAULT_LEVEL_SUBJECTS) =>
  subjects.find((x) => x.key === s)?.label || DEFAULT_LEVEL_SUBJECTS.find((x) => x.key === s)?.label || s;

const readSubjects = (data: any): LevelSubjectDef[] => {
  const list = (data?.subjects || []) as LevelSubjectDef[];
  return list.length ? list.filter((x) => x?.key && x?.label) : DEFAULT_LEVEL_SUBJECTS;
};

export interface LevelGroup {
  id: string;
  subject: LevelSubject;
  grade: string; // "5"
  name: string; // "A반(상)"
  teacherEmails: string[];
  studentIds: string[]; // 통합 학생 계정 id
  order: number;
}

const REF = () => doc(getDb(), 'settings', 'levelGroups');
const lc = (v: unknown) => String(v || '').trim().toLowerCase();
export const gradeKey = (g: unknown) => String(parseInt(String(g ?? '').replace(/[^0-9]/g, ''), 10) || '');

export function onLevelGroups(callback: (groups: LevelGroup[]) => void): () => void {
  return onSnapshot(
    REF(),
    (snap) => callback(((snap.exists() ? snap.data().groups : []) || []) as LevelGroup[]),
    () => callback([])
  );
}

export async function getLevelGroups(): Promise<LevelGroup[]> {
  const snap = await getDoc(REF());
  return ((snap.exists() ? snap.data().groups : []) || []) as LevelGroup[];
}

export async function getLevelSubjects(): Promise<LevelSubjectDef[]> {
  const snap = await getDoc(REF());
  return readSubjects(snap.exists() ? snap.data() : null);
}

/** 그룹과 과목 목록을 함께 구독 */
export function onLevelGroupsDoc(callback: (groups: LevelGroup[], subjects: LevelSubjectDef[]) => void): () => void {
  return onSnapshot(
    REF(),
    (snap) => {
      const d = snap.exists() ? snap.data() : null;
      callback(((d?.groups || []) as LevelGroup[]), readSubjects(d));
    },
    () => callback([], DEFAULT_LEVEL_SUBJECTS)
  );
}

export async function saveLevelSubjects(subjects: LevelSubjectDef[]): Promise<void> {
  const clean = subjects
    .map((x) => ({ key: String(x.key).trim(), label: String(x.label || '').trim() }))
    .filter((x) => x.key && x.label);
  await setDoc(REF(), { subjects: clean, updatedAt: new Date().toISOString() }, { merge: true });
}

export const newLevelSubjectKey = () => `sub_${Date.now().toString(36)}`;

export async function saveLevelGroups(groups: LevelGroup[]): Promise<void> {
  const clean = groups.map((g) => ({
    id: g.id,
    subject: g.subject,
    grade: gradeKey(g.grade),
    name: String(g.name || '').trim() || '그룹',
    teacherEmails: Array.from(new Set((g.teacherEmails || []).map(lc).filter(Boolean))),
    studentIds: Array.from(new Set((g.studentIds || []).filter(Boolean))),
    order: Number.isFinite(g.order) ? g.order : 0,
  }));
  await setDoc(REF(), { groups: clean, updatedAt: new Date().toISOString() }, { merge: true });
}

/** 한 학년 재학생 실시간 구독 — 통합 학생 계정 서비스(마스터·users·스쿨버스 병합)를 학년 필터로 재사용 */
export function onGradeStudents(grade: string, callback: (list: MasterStudent[]) => void): () => void {
  const g = gradeKey(grade);
  if (!g) {
    callback([]);
    return () => {};
  }
  return onMasterStudentsUpdate((all) => {
    const list = (all || [])
      .filter((s) => gradeKey(s.grade) === g)
      .sort(
        (a, b) =>
          (parseInt(String(a.classNum), 10) || 0) - (parseInt(String(b.classNum), 10) || 0) ||
          (parseInt(String(a.studentNum), 10) || 0) - (parseInt(String(b.studentNum), 10) || 0)
      );
    callback(list);
  }, { grade: g });
}

/** 편집 권한: 관리자·시스템 담당·교무부장·학년부장·학년 교과 담당·교과전담 교사 */
export function canEditLevelGroups(email: string | null | undefined, profile: Partial<UserProfile> | null | undefined, org: Partial<OrgStructure> | null | undefined): boolean {
  const me = lc(email);
  if (!me) return false;
  if ((profile as any)?.isAdmin) return true;
  if (!org) return false;
  if ((org.systemManagers || []).some((e) => lc(e) === me)) return true;
  if (lc(org.academicHead) === me) return true;
  if (Object.values(org.gradeHeads || {}).some((e) => lc(e) === me)) return true;
  if (Object.values(org.gradeSubjects || {}).some((list) => (list || []).some((e) => lc(e) === me))) return true;
  if ((org.subjectTeacherGroups || []).some((g) => (g.teacherEmails || []).some((e) => lc(e) === me))) return true;
  return false;
}

export const newLevelGroupId = () => `lg_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
