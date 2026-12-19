import { collection, doc, getDoc, onSnapshot, query, runTransaction, where } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import type { OrgStructure } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { sendMessengerPopup } from '@/lib/services/messengerService';
import { getLevelGroups, getLevelSubjects, gradeKey, levelSubjectLabel } from '@/lib/services/levelGroupService';

/**
 * 전출자 교과 평가 입력 요청 (담임 전출 체크리스트 '교과학습발달상황 입력' 단계)
 *
 * - 학기 중간 전출이면 교과 평가가 아직 없을 수 있다. 담임이 [교과 평가 요청]을 누르면
 *   그 학생을 가르친 교과 담당 교사에게 '전출자 평가 입력 요청' 팝업(메신저·웹 카드)이 간다.
 * - 대상 교사: 조직도 [학년 교과 담당](gradeSubjects) + [수준별 수업 그룹]에서 그 학생이 속한 영어·베트남어 등 설정된 과목의 그룹 담당.
 *   (수준별 그룹 담당 교사는 이 학생 그룹을 가르칠 때만 포함)
 * - 교사는 [입력하러 가기](NEIS)로 입력한 뒤 [입력 완료]를 누른다. 메신저·웹 어디서 눌러도 같은 학생 문서에 기록되고,
 *   pendingEmails 에서 빠져 같은 팝업이 다시 뜨지 않는다. 담임에게 완료 알림이 간다.
 * - 상태는 master_students.transferEvalRequest 에 남는다 (전학 처리로 계정이 지워지면 함께 사라진다).
 */

export const NEIS_URL = 'https://oke.neis.go.kr/jsp/main.jsp';

export type TransferEvalRequest = NonNullable<MasterStudent['transferEvalRequest']>;
export type EvalTeacher = { email: string; name: string; subjects: string[] };

const lc = (v: unknown) => String(v || '').trim().toLowerCase();

export function evalStudentLabel(s: Partial<MasterStudent>): string {
  return [
    s.grade ? `${gradeKey(s.grade)}학년` : '',
    s.classNum ? `${String(s.classNum).replace(/반$/, '')}반` : '',
    s.studentNum ? `${s.studentNum}번` : '',
    s.nameKo || s.name || '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** 이 학생을 가르친 교과 담당 교사 후보 */
export async function resolveEvalTeachers(student: MasterStudent, excludeEmail?: string | null): Promise<EvalTeacher[]> {
  const masterId = student.studentId || student.id || '';
  const g = gradeKey(student.grade);
  const [orgSnap, groups, subjects] = await Promise.all([
    getDoc(doc(getDb(), 'settings', 'orgStructure')),
    getLevelGroups().catch(() => []),
    getLevelSubjects().catch(() => undefined),
  ]);
  const org = (orgSnap.exists() ? orgSnap.data() : {}) as Partial<OrgStructure>;

  const subjectsOf = new Map<string, Set<string>>();
  const add = (email: string, subject: string) => {
    const e = lc(email);
    if (!e) return;
    if (!subjectsOf.has(e)) subjectsOf.set(e, new Set());
    subjectsOf.get(e)!.add(subject);
  };
  const groupSubjects = new Map<string, string[]>(); // 교과전담 그룹 이름 (예: 체육전담 → 체육)
  (org.subjectTeacherGroups || []).forEach((grp) =>
    (grp.teacherEmails || []).forEach((e) => groupSubjects.set(lc(e), [...(groupSubjects.get(lc(e)) || []), String(grp.categoryName || '').replace(/전담$/, '')]))
  );

  // 수준별 그룹: 이 학년 그룹 담당 교사는 이 학생이 속한 그룹을 가르칠 때만 대상
  const gradeGroups = groups.filter((x) => x.grade === g);
  const levelTeachers = new Set(gradeGroups.flatMap((x) => x.teacherEmails.map(lc)));
  gradeGroups
    .filter((x) => x.studentIds.includes(masterId))
    .forEach((x) => x.teacherEmails.forEach((e) => add(e, `${levelSubjectLabel(x.subject, subjects)}(${x.name})`)));

  (org.gradeSubjects?.[g] || []).forEach((e) => {
    const em = lc(e);
    if (levelTeachers.has(em) && !subjectsOf.has(em)) return; // 다른 수준별 그룹만 가르치는 교사
    const subs = groupSubjects.get(em);
    if (subs?.length) subs.forEach((s) => add(em, s));
    else add(em, '교과');
  });

  const me = lc(excludeEmail);
  const emails = [...subjectsOf.keys()].filter((e) => e !== me);
  const names: Record<string, string> = {};
  await Promise.all(
    emails.map(async (e) => {
      const u = await getDoc(doc(getDb(), 'users', e)).catch(() => null);
      const d: any = u?.exists() ? u.data() : {};
      names[e] = String(d.name || d.displayName || e.split('@')[0]);
    })
  );
  return emails.map((e) => ({ email: e, name: names[e], subjects: [...subjectsOf.get(e)!] }));
}

/**
 * 담임 → 교과 담당: 평가 입력 요청. 이미 '입력 완료'한 교사는 그대로 두고,
 * 새 교사는 추가, 아직 안 한 교사에게는 다시 알린다.
 */
export async function requestTransferEval(
  student: MasterStudent,
  teachers: EvalTeacher[],
  by: { email: string; name?: string | null }
): Promise<{ success: boolean; error?: string; notified?: number }> {
  const masterId = student.studentId || student.id || '';
  if (!masterId) return { success: false, error: '학생 계정을 찾지 못했습니다.' };
  if (teachers.length === 0) return { success: false, error: '요청할 교사를 선택해 주세요.' };
  const nowIso = new Date().toISOString();
  let notify: string[] = [];
  try {
    await runTransaction(getDb(), async (tx) => {
      const ref = doc(getDb(), 'master_students', masterId);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('학생 계정이 없습니다.');
      const cur = (snap.data().transferEvalRequest || null) as TransferEvalRequest | null;
      const targets = [...(cur?.targets || [])];
      notify = [];
      teachers.forEach((t) => {
        const e = lc(t.email);
        const i = targets.findIndex((x) => lc(x.email) === e);
        if (i < 0) {
          targets.push({ email: e, name: t.name, subjects: t.subjects, status: 'requested', requestedAt: nowIso, doneAt: null });
          notify.push(e);
        } else if (targets[i].status !== 'done') {
          targets[i] = { ...targets[i], requestedAt: nowIso };
          notify.push(e);
        }
      });
      const next: TransferEvalRequest = {
        requestedAt: nowIso,
        requestedBy: lc(by.email),
        requestedByName: by.name || null,
        targets,
        pendingEmails: targets.filter((x) => x.status !== 'done').map((x) => lc(x.email)),
      };
      tx.update(ref, { transferEvalRequest: next });
    });
  } catch (e: any) {
    return { success: false, error: e?.message || '평가 입력 요청 중 오류가 발생했습니다.' };
  }
  if (notify.length) {
    const label = evalStudentLabel(student);
    sendMessengerPopup(notify, {
      title: `전출자 평가 입력 요청: ${label}`,
      body:
        `${by.name || '담임'} 선생님이 전출 학생 ${label}의 교과 평가(교과학습발달상황) 입력을 요청했습니다. ` +
        `[입력하러 가기]로 NEIS에 입력한 뒤 [입력 완료]를 눌러 주세요. 완료하면 담임에게 알림이 갑니다.`,
      link: NEIS_URL,
      fromEmail: lc(by.email),
      fromName: by.name || '담임',
      source: 'transfer_eval_request',
      refId: masterId,
    }).catch((e) => console.warn('[transferEvalService] 교과 담당 알림 실패:', e));
  }
  return { success: true, notified: notify.length };
}

/** 교과 담당 → 담임: 입력 완료 (메신저 팝업에서도 같은 형식으로 기록) */
export async function completeTransferEval(
  masterId: string,
  by: { email: string; name?: string | null }
): Promise<{ success: boolean; error?: string }> {
  const me = lc(by.email);
  let requester = '';
  let label = '';
  try {
    await runTransaction(getDb(), async (tx) => {
      const ref = doc(getDb(), 'master_students', masterId);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('학생 계정이 없습니다 (이미 전학 처리됨).');
      const s = snap.data() as MasterStudent;
      const cur = s.transferEvalRequest;
      if (!cur) throw new Error('평가 입력 요청을 찾지 못했습니다.');
      const nowIso = new Date().toISOString();
      const targets = cur.targets.map((x) => (lc(x.email) === me ? { ...x, status: 'done' as const, doneAt: nowIso } : x));
      tx.update(ref, {
        transferEvalRequest: { ...cur, targets, pendingEmails: (cur.pendingEmails || []).filter((e) => lc(e) !== me) },
      });
      requester = cur.requestedBy;
      label = evalStudentLabel(s);
    });
  } catch (e: any) {
    return { success: false, error: e?.message || '입력 완료 처리 중 오류가 발생했습니다.' };
  }
  if (requester) {
    sendMessengerPopup([requester], {
      title: `전출자 평가 입력 완료: ${label}`,
      body: `${by.name || '교과 담당'} 선생님이 ${label}의 교과 평가를 NEIS에 입력했습니다.`,
      link: '/teacher/homeroom?transfer=checklist',
      fromEmail: me,
      fromName: by.name || '교과 담당',
      source: 'transfer_eval_done',
    }).catch((e) => console.warn('[transferEvalService] 담임 알림 실패:', e));
  }
  return { success: true };
}

/** 교과 담당: 나에게 온, 아직 입력 완료하지 않은 요청 */
export function onMyTransferEvalRequests(email: string, callback: (list: MasterStudent[]) => void): () => void {
  const q = query(collection(getDb(), 'master_students'), where('transferEvalRequest.pendingEmails', 'array-contains', lc(email)));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, studentId: d.id, ...(d.data() as any) }) as MasterStudent)),
    () => callback([])
  );
}
