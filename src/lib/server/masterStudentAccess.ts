import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { SchoolApiError, type SchoolCaller } from '@/lib/server/schoolAccountCaller';
import {
  buildMasterStudentIndex, normalizeEmail, normalizeStudentName, resolveMasterStudentId,
  type MasterStudentIndex, type StudentHint,
} from '@/lib/students/masterStudentKey';
import { buildEnrollmentProfilePatch, buildParentProfilePatch, diffRegistryFields } from '@/lib/students/studentProfileSync';

/**
 * 통합학생계정(master_students)을 직접 읽을 수 없는 계정(학부모·학생·비로그인 공유 출석부)을 위한 서버 처리.
 * 학생 명단은 서버만 읽고, 화면에는 필요한 값만 돌려준다.
 */

const CACHE_TTL_MS = 60_000;
let cache: { at: number; index: MasterStudentIndex } | null = null;

export async function getServerMasterStudentIndex(): Promise<MasterStudentIndex> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.index;
  const snap = await getAdminDb().collection('master_students')
    .select('name', 'nameKo', 'nameEn', 'grade', 'classNum', 'studentNum', 'studentEmail')
    .get();
  const index = buildMasterStudentIndex(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
  cache = { at: Date.now(), index };
  return index;
}

const text = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);

function cleanHint(raw: any): StudentHint {
  return {
    masterStudentId: text(raw?.masterStudentId),
    email: text(raw?.email),
    name: text(raw?.name),
    grade: text(raw?.grade, 20),
    classNum: text(raw?.classNum, 20),
    studentNum: text(raw?.studentNum, 20),
  };
}

const MAX_HINTS = 100;

/** 단서마다 통합학생 ID를 찾는다 (특정하지 못하면 '') */
export async function resolveStudentHints(hints: unknown): Promise<string[]> {
  if (!Array.isArray(hints) || hints.length > MAX_HINTS) throw new SchoolApiError(400, '학생 정보를 확인해 주세요.');
  if (!hints.length) return [];
  const index = await getServerMasterStudentIndex();
  return hints.map((h) => resolveMasterStudentId(cleanHint(h), index).id || '');
}

/** 계정에 등록된 자녀(대표 자녀, 형제·자매)의 통합학생 ID. 프로필에 적힌 ID는 믿지 않고 이름·학년·반으로 다시 찾는다 */
export function registeredChildIds(profile: Record<string, any>, index: MasterStudentIndex): Set<string> {
  const siblings: any[] = Array.isArray(profile.linkedStudents) ? profile.linkedStudents : [];
  const hints: StudentHint[] = [
    { name: profile.studentName, grade: profile.studentGrade, classNum: profile.studentClass, studentNum: profile.studentNumber },
    ...siblings.map((s) => ({ name: s?.nameKo, grade: s?.grade, classNum: s?.studentClass, studentNum: s?.studentNumber })),
  ];
  return new Set(hints.map((h) => resolveMasterStudentId(h, index).id || '').filter(Boolean));
}

/** 학부모 화면에서 바꿀 수 있는 항목만 추린다 (이름·학년·반은 학교에서만 고친다) */
function cleanProfilePatch(raw: any): Record<string, string> {
  const patch: Record<string, string> = {};
  for (const key of ['address', 'contact', 'studentNum', 'nameEn'] as const) {
    if (typeof raw?.[key] === 'string' || typeof raw?.[key] === 'number') patch[key] = text(raw[key]);
  }
  if (raw?.gender === 'Male' || raw?.gender === 'Female') patch.gender = raw.gender;
  for (const key of ['address', 'studentNum', 'nameEn']) if (patch[key] === '') delete patch[key];
  return patch;
}

/**
 * 학부모가 스쿨버스 신청·프로필 설정에서 적은 자녀 정보를 통합학생계정에 반영한다.
 * 화면의 updateMasterStudent와 같은 순서로 이력을 남기고 방과후 수강·학부모 자녀 정보·학생 계정에 내려보낸다.
 */
export async function updateChildProfile(
  caller: SchoolCaller,
  input: { hints?: unknown; patch?: unknown; source?: unknown }
): Promise<{ masterStudentId: string; changed: string[] }> {
  const ids = await resolveStudentHints(input.hints);
  const masterId = ids.find(Boolean) || '';
  if (!masterId) throw new SchoolApiError(404, '통합학생계정에서 학생을 한 명으로 찾지 못했습니다.');
  const index = await getServerMasterStudentIndex();
  if (!registeredChildIds(caller.profile, index).has(masterId)) {
    throw new SchoolApiError(403, '계정에 등록된 자녀의 정보만 바꿀 수 있습니다.');
  }

  const patch = cleanProfilePatch(input.patch);
  const db = getAdminDb();
  const ref = db.collection('master_students').doc(masterId);
  const now = new Date().toISOString();
  const { before, changes } = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new SchoolApiError(404, '통합학생계정에서 학생을 찾지 못했습니다.');
    const before = snap.data() || {};
    const changes = diffRegistryFields(before, patch);
    if (changes.length) {
      tx.update(ref, { ...patch, updatedAt: now });
      tx.create(ref.collection('history').doc(), {
        at: now, source: input.source === 'bus' ? 'bus' : 'parent', actor: caller.email, changes,
      });
    }
    return { before, changes };
  });
  if (!changes.length) return { masterStudentId: masterId, changed: [] };

  // 복사본 반영은 실패해도 원본 저장을 유지한다 (updateMasterStudent와 같은 동작)
  await propagateChildProfile(masterId, { ...before, ...patch }, patch)
    .catch((err) => console.warn('[masterStudentAccess] 복사본 반영 실패:', err));
  return { masterStudentId: masterId, changed: changes.map((c) => c.field) };
}

async function propagateChildProfile(masterId: string, master: Record<string, any>, patch: Record<string, string>) {
  const db = getAdminDb();
  const users = db.collection('users');
  const [enrollments, courses, byPrimary, byLinked] = await Promise.all([
    db.collection('afterschool_enrollments').where('masterStudentId', '==', masterId).get(),
    db.collection('afterschool_courses').select().get(),
    users.where('masterStudentId', '==', masterId).get(),
    users.where('linkedMasterStudentIds', 'array-contains', masterId).get(),
  ]);
  const batch = db.batch();
  const live = new Set(courses.docs.map((d) => d.id));
  enrollments.docs.forEach((d) => {
    const next = live.has(String(d.data().courseId || '')) ? buildEnrollmentProfilePatch(d.data(), { ...master, id: masterId }) : null;
    if (next) batch.update(d.ref, next);
  });
  new Map([...byPrimary.docs, ...byLinked.docs].map((d) => [d.id, d])).forEach((d) => {
    const next = buildParentProfilePatch(d.data(), masterId, master);
    if (next) batch.update(d.ref, next);
  });

  // 학생 계정(users/{학생 이메일})의 같은 항목
  const email = normalizeEmail(master.studentEmail);
  if (email.includes('@') && (await users.doc(email).get()).exists) {
    const mine: Record<string, any> = {};
    if (patch.nameEn) mine.nameEn = patch.nameEn;
    if (patch.gender) mine.gender = patch.gender;
    if (patch.address) mine.address = patch.address;
    if (patch.studentNum) Object.assign(mine, { number: patch.studentNum, studentNumber: patch.studentNum });
    if (patch.contact !== undefined) Object.assign(mine, { phone: patch.contact, parentPhone: patch.contact });
    if (Object.keys(mine).length) batch.set(users.doc(email), mine, { merge: true });
  }
  await batch.commit();
}

/**
 * 로그인 없이 여는 공유 출석부(/attendance/share/{강좌})용: 그 강좌 수강생의 영문 이름과 학생 키만 돌려준다.
 * (수강 명단 자체는 이미 화면이 afterschool_enrollments에서 읽는다)
 */
export async function getSharedCourseRoster(courseId: unknown): Promise<Record<string, { masterStudentId: string; nameEn: string }>> {
  const id = text(courseId);
  if (!id) throw new SchoolApiError(400, '강좌를 확인해 주세요.');
  const snap = await getAdminDb().collection('afterschool_enrollments').where('courseId', '==', id).get();
  const enrolled = snap.docs.filter((d) => d.data().status === 'ENROLLED');
  const roster: Record<string, { masterStudentId: string; nameEn: string }> = {};
  if (!enrolled.length) return roster;
  const index = await getServerMasterStudentIndex();
  enrolled.forEach((d) => {
    const e = d.data();
    const direct = index.byId.get(String(e.studentId || ''));
    const masterId = direct && normalizeStudentName(direct.name) === normalizeStudentName(e.name)
      ? direct.id
      : resolveMasterStudentId({
          masterStudentId: e.masterStudentId,
          email: String(e.studentId || '').includes('@') ? e.studentId : e.studentEmail,
          name: e.name, grade: e.grade, classNum: e.classNum, studentNum: e.studentNum,
        }, index).id;
    const m = masterId ? index.byId.get(masterId) : undefined;
    if (m) roster[d.id] = { masterStudentId: m.id, nameEn: text(m.nameEn) || englishNameOf(m.studentEmail) };
  });
  return roster;
}

/** 학생 이메일의 영문 이름 부분 (masterStudentService.extractEnglishNameFromEmail과 같은 규칙) */
const englishNameOf = (email: unknown) =>
  String(email ?? '').trim().split('@')[0].replace(/^\d+/, '').replace(/^[^a-zA-Z]+/, '');
