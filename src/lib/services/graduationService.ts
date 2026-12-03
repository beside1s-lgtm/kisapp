import {
  doc,
  onSnapshot,
  setDoc,
  getDoc,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type GraduationStatus = 'pending' | 'ready' | 'hold';

export interface GraduationStudentRecord {
  studentId: string;
  status: GraduationStatus;
  awardNote?: string;
  memo?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface GraduationTaskItem {
  id: string;
  title: string;
  category: '학적/명부' | '졸업장/시상' | '졸업앨범' | '행사/식순' | '기타';
  assignee?: string;
  dueDate?: string;
  completed: boolean;
  createdAt: string;
  createdBy?: string;
}

interface GraduationYearDoc {
  students?: Record<string, GraduationStudentRecord>;
  tasks?: GraduationTaskItem[];
  updatedAt?: string;
}

export const DEFAULT_GRADUATION_TASKS: Omit<GraduationTaskItem, 'id' | 'createdAt' | 'createdBy'>[] = [
  { title: '6학년 졸업 대상자 명부 및 영문 성명 최종 확인', category: '학적/명부', completed: false },
  { title: '졸업생 증명사진(2cm 규격) 등록 및 누락 확인', category: '학적/명부', completed: false },
  { title: '졸업장 대장 번호 부여 및 수상자 명단 확정', category: '졸업장/시상', completed: false },
  { title: '졸업앨범 촬영 및 교정본 최종 검수', category: '졸업앨범', completed: false },
  { title: '졸업식 식순 확정 및 역할 분담표 공유', category: '행사/식순', completed: false },
  { title: '중학교 진학/전출 예정 학생 학적 이관 준비', category: '학적/명부', completed: false },
];

function getGraduationDocRef(academicYear: number) {
  return doc(db, 'settings', `graduation_${academicYear}`);
}

export function onGraduationRecordsUpdate(
  academicYear: number,
  callback: (map: Record<string, GraduationStudentRecord>) => void
) {
  const docRef = getGraduationDocRef(academicYear);
  return onSnapshot(
    docRef,
    (snap) => {
      const data = snap.exists() ? (snap.data() as GraduationYearDoc) : {};
      callback(data.students || {});
    },
    (err) => {
      console.error('[graduationService] onGraduationRecordsUpdate error:', err);
      callback({});
    }
  );
}

export async function saveGraduationStudentRecord(
  academicYear: number,
  studentId: string,
  patch: Partial<GraduationStudentRecord>,
  updatedBy?: string
) {
  const docRef = getGraduationDocRef(academicYear);
  const snap = await getDoc(docRef);
  const current = snap.exists() ? (snap.data() as GraduationYearDoc) : {};
  const existing = current.students?.[studentId] || { studentId, status: 'pending' as GraduationStatus };
  const nextStudents: Record<string, GraduationStudentRecord> = {
    ...(current.students || {}),
    [studentId]: {
      ...existing,
      ...patch,
      studentId,
      updatedAt: new Date().toISOString(),
      ...(updatedBy ? { updatedBy } : {}),
    },
  };
  await setDoc(docRef, { students: nextStudents, updatedAt: new Date().toISOString() }, { merge: true });
}

export async function batchUpdateGraduationStatus(
  academicYear: number,
  studentIds: string[],
  status: GraduationStatus,
  updatedBy?: string
) {
  if (studentIds.length === 0) return;
  const docRef = getGraduationDocRef(academicYear);
  const snap = await getDoc(docRef);
  const current = snap.exists() ? (snap.data() as GraduationYearDoc) : {};
  const nextStudents: Record<string, GraduationStudentRecord> = { ...(current.students || {}) };
  const now = new Date().toISOString();

  studentIds.forEach((sid) => {
    const existing = nextStudents[sid] || { studentId: sid, status: 'pending' as GraduationStatus };
    nextStudents[sid] = {
      ...existing,
      studentId: sid,
      status,
      updatedAt: now,
      ...(updatedBy ? { updatedBy } : {}),
    };
  });

  await setDoc(docRef, { students: nextStudents, updatedAt: now }, { merge: true });
}

export function onGraduationTasksUpdate(
  academicYear: number,
  callback: (tasks: GraduationTaskItem[]) => void
) {
  const docRef = getGraduationDocRef(academicYear);
  return onSnapshot(
    docRef,
    (snap) => {
      const data = snap.exists() ? (snap.data() as GraduationYearDoc) : {};
      const list = [...(data.tasks || [])].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
      callback(list);
    },
    (err) => {
      console.error('[graduationService] onGraduationTasksUpdate error:', err);
      callback([]);
    }
  );
}

export async function addGraduationTask(
  academicYear: number,
  task: Omit<GraduationTaskItem, 'id' | 'createdAt'>
) {
  const docRef = getGraduationDocRef(academicYear);
  const snap = await getDoc(docRef);
  const current = snap.exists() ? (snap.data() as GraduationYearDoc) : {};
  const newTask: GraduationTaskItem = {
    ...task,
    id: `gtask_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  await setDoc(
    docRef,
    { tasks: [...(current.tasks || []), newTask], updatedAt: new Date().toISOString() },
    { merge: true }
  );
}

export async function toggleGraduationTask(
  academicYear: number,
  taskId: string,
  completed: boolean
) {
  const docRef = getGraduationDocRef(academicYear);
  const snap = await getDoc(docRef);
  const current = snap.exists() ? (snap.data() as GraduationYearDoc) : {};
  const nextTasks = (current.tasks || []).map((t) =>
    t.id === taskId ? { ...t, completed } : t
  );
  await setDoc(docRef, { tasks: nextTasks, updatedAt: new Date().toISOString() }, { merge: true });
}

export async function deleteGraduationTask(academicYear: number, taskId: string) {
  const docRef = getGraduationDocRef(academicYear);
  const snap = await getDoc(docRef);
  const current = snap.exists() ? (snap.data() as GraduationYearDoc) : {};
  const nextTasks = (current.tasks || []).filter((t) => t.id !== taskId);
  await setDoc(docRef, { tasks: nextTasks, updatedAt: new Date().toISOString() }, { merge: true });
}

export async function seedDefaultGraduationTasks(academicYear: number, createdBy?: string) {
  const docRef = getGraduationDocRef(academicYear);
  const snap = await getDoc(docRef);
  const current = snap.exists() ? (snap.data() as GraduationYearDoc) : {};
  const baseTime = Date.now();
  const seeded: GraduationTaskItem[] = DEFAULT_GRADUATION_TASKS.map((item, idx) => ({
    ...item,
    id: `gtask_${baseTime}_${idx}`,
    createdAt: new Date(baseTime + idx).toISOString(),
    ...(createdBy ? { createdBy } : {}),
  }));
  await setDoc(
    docRef,
    { tasks: [...(current.tasks || []), ...seeded], updatedAt: new Date().toISOString() },
    { merge: true }
  );
}
