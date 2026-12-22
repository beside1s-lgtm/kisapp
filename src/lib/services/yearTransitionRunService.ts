import { collection, deleteField, doc, getDoc, getDocs, onSnapshot, runTransaction, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { getAllMasterStudents, batchPromoteStudents } from '@/lib/services/masterStudentService';
import { saveTeacherApplySettings } from '@/lib/services/settingsService';
import { shiftAcademicCalendarToYear } from '@/lib/services/academicCalendarService';
import { invalidateSchoolFacilitiesCache } from '@/lib/services/safetyService';
import { getPlacementDraft, toFacilityLite } from '@/lib/services/yearTransitionService';
import { getRoomLayout } from '@/lib/services/roomLayoutService';
import { FIXTURE_TEMPLATE_PREFIX, getFixtureScopeKey } from '@/lib/services/fixtureHandoverService';
import { classKeysOf } from '@/lib/year-transition/checklist';
import { classLabel, currentClassKeys, fixtureMoves, overlayRooms, planRooms, roomFloor } from '@/lib/year-transition/roomLayout';
import { cleanForFirestore } from '@/lib/year-transition/orgDraft';
import { buildAdvancements, buildFacilityPatches, buildFinalOrg } from '@/lib/year-transition/transitionPlan';
import { effectiveSubjectGroups } from '@/lib/year-transition/facilityPlan';
import { RUN_STEPS } from '@/lib/year-transition/types';
import type {
  OrgDraftDoc,
  StudentPlacement,
  RunStepId,
  RunStepState,
  TransitionRunDoc,
  YearTransitionDraft,
} from '@/lib/year-transition/types';
import type { AcademicCalendarConfig } from '@/lib/types';

/**
 * [학년도 전환] 실행·복원 (실제 데이터를 바꾸는 유일한 곳)
 *
 *  settings/year_transition_{차년도}_run               : 실행 기록 (단계별 상태, 실패 시 이어서 실행)
 *  settings/year_transition_{차년도}_snapshot          : 전환 직전 조직도·학사일정·방과후 설정·시설 (복원용)
 *  settings/year_transition_{차년도}_snapshot_fixtures : 전환 직전 학급별 비품 목록 (복원용)
 *  settings/year_transition_{차년도}_snapshot_students : 전환 직전 학생 학년·반·번호 (복원용)
 *
 * 순서: 보관 → 조직도 → 시설 → 학생 → 학사일정(시스템 학년도)
 * 학년도는 맨 마지막에 바꾸므로, 중간에 실패해도 시스템은 지난 학년도 상태로 남고 [이어서 실행]할 수 있다.
 */

const runDocId = (y: number) => `year_transition_${y}_run`;
const snapDocId = (y: number) => `year_transition_${y}_snapshot`;
const snapStudentsDocId = (y: number) => `year_transition_${y}_snapshot_students`;
const snapFixturesDocId = (y: number) => `year_transition_${y}_snapshot_fixtures`;
const fixtureRef = (classKey: string) => {
  const [g, c] = classKey.split('-');
  return settingsRef(`${FIXTURE_TEMPLATE_PREFIX}${getFixtureScopeKey('CLASSROOM', g, c)}`);
};
const settingsRef = (id: string) => doc(getDb(), 'settings', id);
const lc = (e?: string | null) => (e || '').trim().toLowerCase();
const now = () => new Date().toISOString();

/** 이 시간 동안 진행 기록이 없으면 실행이 중단된 것으로 보고 이어서 실행 허용 */
const STALE_MS = 10 * 60 * 1000;

const NEXT_YEAR_FIELDS = [
  'nextYear',
  'nextYearName',
  'nextYearFullName',
  'nextYearGrade',
  'nextYearClassNum',
  'nextYearLocation',
  'nextYearTeacherName',
  'nextYearTeacherEmail',
];

function freshSteps(): Record<RunStepId, RunStepState> {
  return Object.fromEntries(RUN_STEPS.map((s) => [s.id, { status: 'pending' }])) as Record<RunStepId, RunStepState>;
}

export function onTransitionRunUpdate(targetYear: number, cb: (run: TransitionRunDoc | null) => void) {
  return onSnapshot(
    settingsRef(runDocId(targetYear)),
    (snap) => cb(snap.exists() ? (snap.data() as TransitionRunDoc) : null),
    (err) => {
      console.error('[yearTransitionRun] 실행 기록 구독 실패:', err);
      cb(null);
    },
  );
}

export async function hasTransitionSnapshot(targetYear: number): Promise<boolean> {
  const snap = await getDoc(settingsRef(snapDocId(targetYear)));
  return snap.exists();
}

export type RunInput = {
  sourceYear: number;
  targetYear: number;
  homeroom: YearTransitionDraft;
  orgDraft: OrgDraftDoc | null;
  userEmail: string;
  nameOf: (email: string) => string;
  /** 화면 진행 표시용 (학생 단계 세부 진행률 포함) */
  onProgress?: (msg: string) => void;
};

/** 실행 전 점검: 시스템 학년도가 전환 전 학년도인지, 학사 일정이 있는지 */
async function preflight(sourceYear: number, targetYear: number) {
  const cfg = (await getDoc(settingsRef('docConfig'))).data() as any;
  const year = Number(cfg?.academicCalendar?.year);
  if (!cfg?.academicCalendar) {
    throw new Error('학사 일정이 설정되어 있지 않습니다. 설정 > 학사 일정 관리에서 먼저 저장해 주세요.');
  }
  if (year !== sourceYear && year !== targetYear) {
    throw new Error(`시스템 학년도(${year})가 ${sourceYear}학년도가 아닙니다. 페이지를 새로고침한 뒤 다시 확인해 주세요.`);
  }
}

/** 실행 권한 확보 (동시에 두 명이 실행하지 못하게) */
async function claimRun(sourceYear: number, targetYear: number, by: string): Promise<TransitionRunDoc> {
  return runTransaction(getDb(), async (tx) => {
    const ref = settingsRef(runDocId(targetYear));
    const snap = await tx.get(ref);
    const prev = snap.exists() ? (snap.data() as TransitionRunDoc) : null;
    if (prev?.status === 'completed') throw new Error(`${targetYear}학년도 전환은 이미 완료되었습니다.`);
    // 되돌리기가 중간에 멈춘 상태에서 다시 전환하면 '완료' 표시된 단계를 건너뛰어 일부만 반영되므로 막는다
    if (prev?.status === 'restore_failed') throw new Error('전환 되돌리기가 끝나지 않았습니다. [다시 되돌리기]를 먼저 마쳐 주세요.');
    if (prev && (prev.status === 'running' || prev.status === 'restoring')) {
      const beat = new Date(prev.heartbeatAt || prev.startedAt).getTime();
      if (Date.now() - beat < STALE_MS) {
        throw new Error(`${prev.startedBy} 님이 ${prev.status === 'running' ? '전환' : '복원'}을 실행 중입니다. 잠시 후 다시 확인해 주세요.`);
      }
    }
    // 실패·중단된 실행은 완료된 단계를 건너뛰고 이어서, 복원된 실행은 처음부터 다시
    const resume = prev && prev.status !== 'restored' ? prev : null;
    const next: TransitionRunDoc = {
      sourceYear,
      targetYear,
      status: 'running',
      steps: resume ? { ...freshSteps(), ...resume.steps } : freshSteps(),
      startedAt: resume?.startedAt || now(),
      startedBy: lc(by),
      heartbeatAt: now(),
    };
    tx.set(ref, cleanForFirestore(next));
    return next;
  });
}

async function setStep(targetYear: number, step: RunStepId, state: RunStepState) {
  await updateDoc(settingsRef(runDocId(targetYear)), cleanForFirestore({
    [`steps.${step}`]: state,
    heartbeatAt: now(),
  }));
}

// ─── 각 단계 ────────────────────────────────────────────────

/** 저장된 학생 진급·반편성 초안 (화면 상태가 아니라 저장본 기준으로 실행 — 이어서 실행해도 같은 결과) */
async function savedPlacements(targetYear: number): Promise<StudentPlacement[]> {
  const draft = await getPlacementDraft(targetYear);
  return Object.values(draft.placements || {});
}

async function stepSnapshot(input: RunInput): Promise<string> {
  const { targetYear, sourceYear } = input;
  const rows = await savedPlacements(targetYear);
  const [orgSnap, cfgSnap, asSnap, facSnap, students] = await Promise.all([
    getDoc(settingsRef('orgStructure')),
    getDoc(settingsRef('docConfig')),
    getDoc(settingsRef('afterschoolTeacherApplySettings')),
    getDocs(collection(getDb(), 'safety_school_facilities')),
    getAllMasterStudents(),
  ]);
  const cfg = (cfgSnap.data() || {}) as any;
  // 원본 그대로 보관 (JSON 변환 시 Timestamp 등이 바뀌므로 정리 함수를 거치지 않음 — 원본에는 undefined가 없다)
  await setDoc(settingsRef(snapDocId(targetYear)), {
    takenAt: now(),
    sourceYear: input.sourceYear,
    targetYear,
    org: orgSnap.exists() ? orgSnap.data() : null,
    docConfig: {
      academicCalendar: cfg.academicCalendar ?? null,
      academicCalendarArchive: cfg.academicCalendarArchive ?? null,
      academicYearAppliedAt: cfg.academicYearAppliedAt ?? null,
      annualSchoolDays: cfg.annualSchoolDays ?? null,
    },
    afterschoolSettings: asSnap.exists() ? asSnap.data() : null,
    facilities: facSnap.docs.map((d) => ({ id: d.id, data: d.data() })),
  });

  // 학급별 비품 목록 (교실이 바뀌면 전환 때 함께 옮긴다)
  const classKeys = new Set([
    ...currentClassKeys(facSnap.docs.map((d) => toFacilityLite(d.id, d.data()))),
    ...classKeysOf(input.homeroom),
  ]);
  const fixtures = await Promise.all(Array.from(classKeys).map(async (k) => [k, (await getDoc(fixtureRef(k))).data() ?? null] as const));
  await setDoc(settingsRef(snapFixturesDocId(targetYear)), { takenAt: now(), targetYear, templates: Object.fromEntries(fixtures) });

  // 이번 전환에서 바뀌는 학생의 현재 학년·반·번호
  const targets = new Set(rows.map((r) => lc(r.studentEmail)).filter(Boolean));
  const list = students
    .filter((s) => targets.has(lc(s.studentEmail)))
    .map((s) => ({
      studentEmail: lc(s.studentEmail),
      name: s.name || '',
      grade: String(s.grade || ''),
      classNum: String(s.classNum || ''),
      studentNum: String(s.studentNum || ''),
      // 전환 전에 이미 이 학년도 학적 이력이 있었는지 (복원 때 전환이 새로 만든 기록만 지우기 위함)
      hadArchive: (s.academicHistory || []).some((h: any) => Number(h.academicYear) === sourceYear),
    }));
  await setDoc(settingsRef(snapStudentsDocId(targetYear)), { takenAt: now(), targetYear, students: list });
  return `조직도·학사일정·시설 ${facSnap.size}곳·학생 ${list.length}명 보관`;
}

async function stepOrg(input: RunInput): Promise<string> {
  const cur = (await getDoc(settingsRef('orgStructure'))).data() || {};
  const finalOrg = buildFinalOrg(cur as any, input.orgDraft, input.homeroom);
  // 병합(merge)하면 지난 학년도 담임 칸이 남으므로 문서 전체를 교체한다
  await setDoc(settingsRef('orgStructure'), finalOrg);
  return `담임 ${Object.keys(finalOrg.homerooms || {}).length}개 학급 · 부서 ${(finalOrg.departments || []).length}개${input.orgDraft ? '' : ' (조직도 초안 없음 → 올해 조직도 유지)'}`;
}

async function stepFacilities(input: RunInput): Promise<string> {
  // 조직도 단계가 먼저 끝나 orgStructure 는 이미 차년도 값일 수 있으므로, 올해 교과전담·떠나는 교원은 보관본에서 읽는다
  // 시설도 보관본 기준으로 계산한다 — 이 단계가 다시 실행돼도 교실이 두 번 옮겨지지 않는다
  const { targetYear } = input;
  const [liveSnap, snap, fixSnap, layout] = await Promise.all([
    getDocs(collection(getDb(), 'safety_school_facilities')),
    getDoc(settingsRef(snapDocId(targetYear))),
    getDoc(settingsRef(snapFixturesDocId(targetYear))),
    getRoomLayout(targetYear),
  ]);
  if (!snap.exists()) throw new Error('전환 전 보관본이 없습니다.');
  const prevOrg = ((snap.data() as any).org || {}) as any;
  const live = new Set(liveSnap.docs.map((d) => d.id));
  const before = (((snap.data() as any).facilities || []) as { id: string; data: any }[])
    .filter((f) => live.has(f.id))
    .sort((a, b) => Number(a.data.order || 0) - Number(b.data.order || 0))
    .map((f) => toFacilityLite(f.id, f.data));
  const nextClasses = classKeysOf(input.homeroom);
  const rooms = layout && nextClasses.length ? planRooms(before, layout, nextClasses) : null;
  const facilities = overlayRooms(before, rooms);
  const patches = buildFacilityPatches(facilities, input.homeroom, input.nameOf, {
    currentGroups: prevOrg.subjectTeacherGroups || [],
    nextGroups: effectiveSubjectGroups(input.homeroom, input.orgDraft, prevOrg),
    leaving: new Set(((prevOrg.returningTeacherEmails || []) as string[]).map((e) => String(e || '').trim().toLowerCase()).filter(Boolean)),
  });
  const db = getDb();
  const facRef = (id: string) => doc(db, 'safety_school_facilities', id);
  const orderOf = (key: string) => Number(key.split('-')[0]) * 100 + Number(key.split('-')[1]);
  const clear = Object.fromEntries(NEXT_YEAR_FIELDS.map((k) => [k, deleteField()]));
  const stamp = { targetYear, updatedAt: now() };
  const ops: ((batch: ReturnType<typeof writeBatch>) => void)[] = patches.map(
    (p) => (batch) => {
      const to = rooms?.assign.get(p.id);
      batch.update(facRef(p.id), {
        ...cleanForFirestore(p.patch),
        // 시설 목록은 학년·반 순서로 정렬되므로 순서도 새 학급에 맞춘다
        ...(to ? { order: orderOf(to.key) } : {}),
        ...clear,
        ...stamp,
      });
    },
  );

  let moved = 0;
  if (rooms && layout) {
    // 학급으로 쓰지 않게 된 방: 배치도에 있는 방이면 새 쓰임으로, 자리를 모르면 사용 중지
    const byId = new Map(before.map((f) => [f.id, f]));
    rooms.retire.forEach((id) => {
      const f = byId.get(id)!;
      const roomId = Object.keys(layout.current).find((r) => layout.current[r] === `${f.grade}-${f.classNum}`);
      const use = roomId ? layout.next[roomId] || '빈 교실' : '';
      const nobody = { assignedTeacherEmail: '', assignedTeacherName: '', teacherEmail: '', teacherName: '' };
      ops.push((batch) =>
        batch.update(facRef(id), {
          ...(roomId
            ? { category: 'special', name: use, fullName: `${use} (${roomFloor(roomId)})`, location: roomFloor(roomId), grade: deleteField(), classNum: deleteField() }
            : { isActive: false }),
          ...nobody,
          ...clear,
          ...stamp,
        }),
      );
    });
    // 올해 학급이 아니던 방에 들어가는 학급
    rooms.create.forEach(({ key, roomId }) => {
      const [g, c] = key.split('-').map(Number);
      const email = lc(input.homeroom.homerooms?.[key]);
      const name = email ? input.nameOf(email) : '';
      ops.push((batch) =>
        batch.set(facRef(`fac_room_${roomId}_${targetYear}`), {
          name: `${c}반`,
          fullName: classLabel(key),
          category: 'classroom',
          grade: g,
          classNum: c,
          location: roomFloor(roomId),
          assignedTeacherEmail: email,
          assignedTeacherName: name,
          teacherEmail: email,
          teacherName: name,
          assignedTeacherRole: '담임',
          order: orderOf(key),
          isActive: true,
          createdAt: now(),
          createdByTransition: targetYear,
          ...stamp,
        }),
      );
    });
    // 비품 목록은 교실 자리를 따라간다
    const moves = fixtureMoves(before, rooms);
    if (moves.length && !fixSnap.exists()) throw new Error('비품 목록 보관본이 없습니다.');
    const templates = ((fixSnap.data() as any)?.templates || {}) as Record<string, any>;
    moves.forEach(({ from, to }) => {
      const tpl = from ? templates[from] : null;
      const [g, c] = to.split('-');
      const scopeKey = getFixtureScopeKey('CLASSROOM', g, c);
      if (tpl) {
        moved += 1;
        ops.push((batch) => batch.set(fixtureRef(to), { ...tpl, id: scopeKey, scopeKey, grade: g, classNum: c, movedByTransition: targetYear }));
      } else if (templates[to]) {
        ops.push((batch) => batch.delete(fixtureRef(to)));
      }
    });
  }

  if (ops.length === 0) return '바꿀 시설 없음';
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    ops.slice(i, i + 400).forEach((op) => op(batch));
    await batch.commit();
  }
  invalidateSchoolFacilitiesCache();
  return [
    `시설 ${patches.length}곳 반영`,
    rooms ? `새 교실 ${rooms.create.length}곳 · 학급으로 안 쓰는 방 ${rooms.retire.length}곳 · 비품 목록 ${moved}건 이동` : '교실 배치 저장본 없음(올해 교실 유지)',
  ].join(' · ');
}

async function stepStudents(input: RunInput): Promise<string> {
  const { list, noEmail } = buildAdvancements(await savedPlacements(input.targetYear));
  let lastBeat = Date.now();
  const count = await batchPromoteStudents(list, {
    archiveYear: input.sourceYear,
    onProgress: (phase, done, total) => {
      input.onProgress?.(`${phase === 'students' ? '학생 학적 갱신 준비' : '학부모 자녀 정보 반영'} ${done}/${total}`);
      if (Date.now() - lastBeat > 20000) {
        lastBeat = Date.now();
        updateDoc(settingsRef(runDocId(input.targetYear)), { heartbeatAt: now() }).catch(() => {});
      }
    },
  });
  return `학생 ${count}명 반영${noEmail.length ? ` · 계정 이메일 없는 ${noEmail.length}명 제외` : ''}`;
}

async function stepCalendar(input: RunInput): Promise<string> {
  const { sourceYear, targetYear } = input;
  const ref = settingsRef('docConfig');
  const cfg = ((await getDoc(ref)).data() || {}) as any;
  const cal: AcademicCalendarConfig | undefined = cfg.academicCalendar;
  if (!cal) throw new Error('학사 일정이 없습니다.');
  let nextCal: AcademicCalendarConfig = cal;
  if (Number(cal.year) !== targetYear) {
    // 설정 > 학사 일정 관리 [학년도 적용]과 같은 규칙: 보관된 학사일정이 있으면 불러오고, 없으면 1년 옮긴 초안
    const archived: AcademicCalendarConfig | undefined = cfg.academicCalendarArchive?.[String(targetYear)];
    nextCal = archived ? { ...archived, year: targetYear } : shiftAcademicCalendarToYear(cal, targetYear);
    await updateDoc(ref, cleanForFirestore({
      annualSchoolDays: nextCal.annualSchoolDays ?? cfg.annualSchoolDays ?? null,
      academicCalendar: nextCal,
      [`academicCalendarArchive.${sourceYear}`]: cal,
      academicYearAppliedAt: now(),
    }));
  }
  const sem1 = nextCal.semesters?.sem1;
  const res = await saveTeacherApplySettings({
    year: String(targetYear),
    semester: '1학기',
    ...(sem1?.startDate ? { operatingStartDate: sem1.startDate } : {}),
    ...(sem1?.endDate ? { operatingEndDate: sem1.endDate } : {}),
  });
  if (!res.success) throw new Error(`방과후 학년도 변경 실패: ${res.error}`);
  return `${targetYear}학년도 적용 (학사일정은 1년 옮긴 초안 — 설정에서 실제 날짜로 고쳐 주세요)`;
}

const STEP_FN: Record<RunStepId, (input: RunInput) => Promise<string>> = {
  snapshot: stepSnapshot,
  org: stepOrg,
  facilities: stepFacilities,
  students: stepStudents,
  calendar: stepCalendar,
};

/** [학년도 전환] 실행. 실패하면 예외를 던지고, 다시 부르면 실패한 단계부터 이어서 실행한다. */
export async function runYearTransition(input: RunInput): Promise<void> {
  const { sourceYear, targetYear, userEmail } = input;
  await preflight(sourceYear, targetYear);
  const run = await claimRun(sourceYear, targetYear, userEmail);
  try {
    for (const s of RUN_STEPS) {
      if (run.steps[s.id]?.status === 'done') continue;
      input.onProgress?.(s.label);
      await setStep(targetYear, s.id, { status: 'running', at: now() });
      try {
        const detail = await STEP_FN[s.id](input);
        await setStep(targetYear, s.id, { status: 'done', at: now(), detail });
      } catch (e: any) {
        await setStep(targetYear, s.id, { status: 'failed', at: now(), error: e?.message || String(e) });
        throw e;
      }
    }
    await updateDoc(settingsRef(`year_transition_${targetYear}`), { status: 'completed', completedAt: now() }).catch(() => {});
    await updateDoc(settingsRef(runDocId(targetYear)), { status: 'completed', completedAt: now(), heartbeatAt: now() });
  } catch (e: any) {
    await updateDoc(settingsRef(runDocId(targetYear)), { status: 'failed', lastError: e?.message || String(e), heartbeatAt: now() }).catch(() => {});
    throw e;
  }
}

// ─── 복원 ───────────────────────────────────────────────────

export const RESTORE_STEPS = [
  { id: 'calendar', label: '시스템 학년도·학사일정·방과후 설정 되돌리기' },
  { id: 'students', label: '학생 학년·반·번호 되돌리기' },
  { id: 'facilities', label: '시설·학급 담당 되돌리기' },
  { id: 'org', label: '조직도 되돌리기' },
] as const;

/**
 * 전환 직전 상태로 복원. 전환 뒤 새로 쌓인 자료(새 학년도 출석·결재 등)는 지우지 않으며,
 * 조직도·시설·학생 학적·학사일정 설정을 보관본으로 되돌린다.
 */
export async function restoreYearTransition(targetYear: number, userEmail: string, onProgress?: (msg: string) => void) {
  const [snap, stuSnap] = await Promise.all([getDoc(settingsRef(snapDocId(targetYear))), getDoc(settingsRef(snapStudentsDocId(targetYear)))]);
  if (!snap.exists()) throw new Error('복원할 보관본이 없습니다.');
  const data = snap.data() as any;

  await runTransaction(getDb(), async (tx) => {
    const ref = settingsRef(runDocId(targetYear));
    const r = await tx.get(ref);
    const run = r.exists() ? (r.data() as TransitionRunDoc) : null;
    if (!run) throw new Error('전환 실행 기록이 없습니다.');
    if (run.status === 'restored') throw new Error('이미 복원되었습니다.');
    if ((run.status === 'running' || run.status === 'restoring') && Date.now() - new Date(run.heartbeatAt || run.startedAt).getTime() < STALE_MS) {
      throw new Error('전환 또는 복원이 실행 중입니다.');
    }
    tx.update(ref, { status: 'restoring', heartbeatAt: now(), restoreSteps: {} });
  });

  const mark = (id: string, state: RunStepState) =>
    updateDoc(settingsRef(runDocId(targetYear)), cleanForFirestore({ [`restoreSteps.${id}`]: state, heartbeatAt: now() }));

  const fns: Record<string, () => Promise<string>> = {
    calendar: async () => {
      const ref = settingsRef('docConfig');
      const cur = ((await getDoc(ref)).data() || {}) as any;
      const s = data.docConfig || {};
      // 보관함: 전환이 넣은 지난 학년도 항목만 원래대로 돌리고, 전환 뒤 고친 새 학년도 학사일정은 남겨 다음 전환 때 다시 불러온다
      // (현재 보관함에서 시작하므로 되돌리기를 여러 번 실행해도 결과가 같다)
      const archive: Record<string, any> = { ...(cur.academicCalendarArchive || {}) };
      const src = String(data.sourceYear);
      if (s.academicCalendarArchive?.[src]) archive[src] = s.academicCalendarArchive[src];
      else delete archive[src];
      if (cur.academicCalendar && Number(cur.academicCalendar.year) === targetYear) archive[String(targetYear)] = cur.academicCalendar;
      // deleteField()는 JSON 정리 함수를 거치면 깨지므로 그대로 전달 (보관본 값에는 undefined가 없음)
      await updateDoc(ref, {
        academicCalendar: s.academicCalendar ?? deleteField(),
        academicCalendarArchive: archive,
        academicYearAppliedAt: s.academicYearAppliedAt ?? deleteField(),
        annualSchoolDays: s.annualSchoolDays ?? deleteField(),
      });
      if (data.afterschoolSettings) await setDoc(settingsRef('afterschoolTeacherApplySettings'), data.afterschoolSettings);
      return `${data.sourceYear}학년도로 되돌림`;
    },
    students: async () => {
      const list = (stuSnap.exists() ? (stuSnap.data() as any).students : []) as any[];
      const dropEmails = new Set(list.filter((s) => !s.hadArchive).map((s) => lc(s.studentEmail)));
      const count = await batchPromoteStudents(
        list.map((s) => ({ studentEmail: s.studentEmail, newGrade: s.grade, newClassNum: s.classNum, newStudentNum: s.studentNum })),
        { skipArchive: true, dropArchiveFor: { year: data.sourceYear, emails: dropEmails }, onProgress: (phase, done, total) => onProgress?.(`${phase === 'students' ? '학생 학적 되돌리기' : '학부모 자녀 정보 반영'} ${done}/${total}`) },
      );
      return `학생 ${count}명 되돌림`;
    },
    facilities: async () => {
      const list = (data.facilities || []) as { id: string; data: any }[];
      const db = getDb();
      for (let i = 0; i < list.length; i += 400) {
        const batch = writeBatch(db);
        list.slice(i, i + 400).forEach((f) => batch.set(doc(db, 'safety_school_facilities', f.id), f.data));
        await batch.commit();
      }
      // 전환이 새로 만든 교실만 지운다
      const keep = new Set(list.map((f) => f.id));
      const cur = await getDocs(collection(db, 'safety_school_facilities'));
      const extra = cur.docs.filter((d) => !keep.has(d.id) && (d.data() as any).createdByTransition === targetYear);
      // 비품 목록: 전환이 옮기거나 비운 것만 되돌리고, 전환 뒤 다른 학급이 고친 목록은 그대로 둔다
      const templates = ((await getDoc(settingsRef(snapFixturesDocId(targetYear)))).data() as any)?.templates || {};
      const batch = writeBatch(db);
      extra.forEach((d) => batch.delete(d.ref));
      await Promise.all(
        Object.entries(templates).map(async ([key, saved]) => {
          const ref = fixtureRef(key);
          const s = await getDoc(ref);
          const byTransition = s.exists() && (s.data() as any).movedByTransition === targetYear;
          if (saved && (!s.exists() || byTransition)) batch.set(ref, saved as any);
          else if (!saved && byTransition) batch.delete(ref);
        }),
      );
      await batch.commit();
      invalidateSchoolFacilitiesCache();
      return `시설 ${list.length}곳 되돌림`;
    },
    org: async () => {
      if (data.org) await setDoc(settingsRef('orgStructure'), data.org);
      return '조직도 되돌림';
    },
  };

  try {
    for (const s of RESTORE_STEPS) {
      onProgress?.(s.label);
      await mark(s.id, { status: 'running', at: now() });
      try {
        const detail = await fns[s.id]();
        await mark(s.id, { status: 'done', at: now(), detail });
      } catch (e: any) {
        await mark(s.id, { status: 'failed', at: now(), error: e?.message || String(e) });
        throw e;
      }
    }
    await updateDoc(settingsRef(`year_transition_${targetYear}`), { status: 'draft' }).catch(() => {});
    await updateDoc(settingsRef(runDocId(targetYear)), { status: 'restored', restoredAt: now(), restoredBy: lc(userEmail), heartbeatAt: now() });
  } catch (e: any) {
    await updateDoc(settingsRef(runDocId(targetYear)), { status: 'restore_failed', lastError: e?.message || String(e), heartbeatAt: now() }).catch(() => {});
    throw e;
  }
}
