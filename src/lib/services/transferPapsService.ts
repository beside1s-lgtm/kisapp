import { collection, doc, getDoc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import type { OrgStructure } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { sendMessengerPopup } from '@/lib/services/messengerService';

/**
 * 전출 학생 PAPS 기록 확인 요청 (5·6학년만 PAPS 기록을 함께 보낸다).
 *
 * - 담임 전출 체크리스트가 PAPS 기록을 확인해, 5대 체력요인(순발력·근력/근지구력·유연성·심폐지구력·BMI) 중
 *   기록이 하나도 없는 요인이 있으면 해당 학년 체육 담당에게 확인 요청을 보낸다 (메신저 팝업).
 * - 요청 상태는 학생 문서(master_students.transferPapsRequest)에 남는다. 전학 처리로 계정이 지워지면 함께 사라진다.
 * - 체육 담당은 [입력 완료] 또는 [PAPS 측정 미실시]로 답한다 (웹 카드 TransferPapsRequestWatcher · 메신저 팝업).
 *   답하면 담임에게 메신저 팝업이 간다.
 */

export const PAPS_REQUIRED_FACTORS = ['순발력', '근력/근지구력', '유연성', '심폐지구력', '체질량지수(BMI)'] as const;

export type TransferPapsRequest = NonNullable<MasterStudent['transferPapsRequest']>;
export type TransferPapsStatus = TransferPapsRequest['status'];

const lc = (v: unknown) => String(v || '').trim().toLowerCase();

/** PAPS 기록을 보내는 학년인가 (5·6학년) */
export function isPapsTransferGrade(grade: unknown): boolean {
  const n = parseInt(String(grade ?? '').replace(/[^0-9]/g, ''), 10);
  return n === 5 || n === 6;
}

/** 요인 이름 표시용 (BMI는 키/몸무게로) */
export const papsFactorLabel = (f: string) => (f === '체질량지수(BMI)' ? 'BMI(키/몸무게)' : f);

/** "5학년 2반 35번 임단아" */
export function papsStudentLabel(s: Partial<MasterStudent>): string {
  return [
    s.grade ? `${String(s.grade).replace(/학년$/, '')}학년` : '',
    s.classNum ? `${String(s.classNum).replace(/반$/, '')}반` : '',
    s.studentNum ? `${s.studentNum}번` : '',
    s.nameKo || s.name || '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * 해당 학년 체육 담당 교사:
 * 체육 담당(조직도 peTeachers) + '체육' 교과전담 그룹 중 그 학년 교과 담당(gradeSubjects)인 사람.
 * 학년 담당이 지정되어 있지 않으면 체육 담당 전체에게 보낸다.
 */
export async function resolveGradePeTeachers(grade: unknown): Promise<{ emails: string[]; names: Record<string, string> }> {
  const snap = await getDoc(doc(getDb(), 'settings', 'orgStructure'));
  const org = (snap.exists() ? snap.data() : {}) as Partial<OrgStructure>;
  const pe = new Set<string>([
    ...(org.peTeachers || []).map(lc),
    ...(org.subjectTeacherGroups || []).filter((g) => /체육/.test(g.categoryName || '')).flatMap((g) => (g.teacherEmails || []).map(lc)),
  ]);
  pe.delete('');
  const g = String(parseInt(String(grade ?? '').replace(/[^0-9]/g, ''), 10) || '');
  const gradeSet = new Set((org.gradeSubjects?.[g] || []).map(lc));
  const byGrade = [...pe].filter((e) => gradeSet.has(e));
  const emails = byGrade.length ? byGrade : [...pe];
  const names: Record<string, string> = {};
  await Promise.all(
    emails.map(async (e) => {
      const u = await getDoc(doc(getDb(), 'users', e)).catch(() => null);
      const d: any = u?.exists() ? u.data() : {};
      names[e] = String(d.name || d.displayName || e.split('@')[0]);
    })
  );
  return { emails, names };
}

/** 체육 담당이 바로 그 학생 PAPS 입력창으로 가는 경로 */
export const papsInputLink = (masterId: string) =>
  `/teacher/pe?cat=measurement&sub=input&student=${encodeURIComponent(masterId)}`;

/** 담임 → 체육 담당: PAPS 기록 확인 요청 (학생 문서에 요청 상태를 남기고 메신저 팝업 발송) */
export async function requestTransferPapsCheck(
  student: MasterStudent,
  missingFactors: string[],
  by: { email: string; name?: string | null }
): Promise<{ success: boolean; error?: string; targetNames?: string[] }> {
  const masterId = student.studentId || student.id || '';
  if (!masterId) return { success: false, error: '학생 계정을 찾지 못했습니다.' };
  try {
    const { emails, names } = await resolveGradePeTeachers(student.grade);
    if (emails.length === 0) {
      return { success: false, error: '조직도에 학교 체육 담당이 지정되어 있지 않습니다. 시스템 설정 > 조직도에서 지정해 주세요.' };
    }
    const nowIso = new Date().toISOString();
    const req: TransferPapsRequest = {
      status: 'requested',
      missingFactors,
      targets: emails,
      requestedAt: nowIso,
      requestedBy: lc(by.email),
      requestedByName: by.name || null,
      respondedAt: null,
      responderEmail: null,
      responderName: null,
    };
    await updateDoc(doc(getDb(), 'master_students', masterId), { transferPapsRequest: req });

    const label = papsStudentLabel(student);
    sendMessengerPopup(emails, {
      title: `PAPS 기록 확인 요청: ${label} (전출)`,
      body:
        `${by.name || '담임'} 선생님이 전출 학생 ${label}의 PAPS 기록을 보내려는데 ` +
        `[${missingFactors.map(papsFactorLabel).join(', ')}] 기록이 없습니다. ` +
        `측정 결과를 입력했으면 [입력 완료], 아직 측정하지 않았으면 [PAPS 측정 미실시]로 답해 주세요.`,
      link: papsInputLink(masterId),
      fromEmail: lc(by.email),
      fromName: by.name || '담임',
      source: 'transfer_paps_request',
    }).catch((e) => console.warn('[transferPapsService] 체육 담당 알림 실패:', e));
    return { success: true, targetNames: emails.map((e) => names[e] || e) };
  } catch (e: any) {
    return { success: false, error: e?.message || 'PAPS 기록 확인 요청 중 오류가 발생했습니다.' };
  }
}

/** 체육 담당 → 담임: 입력 완료 / PAPS 측정 미실시 응답 */
export async function respondTransferPapsRequest(
  student: MasterStudent,
  status: Exclude<TransferPapsStatus, 'requested'>,
  by: { email: string; name?: string | null }
): Promise<{ success: boolean; error?: string }> {
  const masterId = student.studentId || student.id || '';
  const cur = student.transferPapsRequest;
  if (!masterId || !cur) return { success: false, error: '확인 요청을 찾지 못했습니다.' };
  try {
    const nowIso = new Date().toISOString();
    await updateDoc(doc(getDb(), 'master_students', masterId), {
      transferPapsRequest: {
        ...cur,
        status,
        respondedAt: nowIso,
        responderEmail: lc(by.email),
        responderName: by.name || null,
      },
    });
    const label = papsStudentLabel(student);
    if (cur.requestedBy) {
      sendMessengerPopup([cur.requestedBy], {
        title: status === 'entered' ? `PAPS 기록 입력 완료: ${label}` : `PAPS 측정 미실시: ${label}`,
        body:
          status === 'entered'
            ? `${by.name || '체육 담당'} 선생님이 ${label}의 PAPS 기록을 입력했습니다. 전출 체크리스트에서 [PAPS 기록 내려받기]로 받으세요.`
            : `${by.name || '체육 담당'} 선생님이 ${label}은(는) 아직 PAPS 측정을 하지 않았다고 답했습니다. 보낼 PAPS 기록이 없으니 건강기록부만 인계하면 됩니다.`,
        link: '/teacher/homeroom?transfer=checklist',
        fromEmail: lc(by.email),
        fromName: by.name || '체육 담당',
        source: 'transfer_paps_response',
      }).catch((e) => console.warn('[transferPapsService] 담임 알림 실패:', e));
    }
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || '응답 저장 중 오류가 발생했습니다.' };
  }
}

/** 학생 문서를 실시간으로 본다 (담임 체크리스트의 요청 상태) */
export function onTransferPapsStudent(masterId: string, callback: (s: MasterStudent | null) => void): () => void {
  return onSnapshot(
    doc(getDb(), 'master_students', masterId),
    (snap) => callback(snap.exists() ? ({ id: snap.id, studentId: snap.id, ...(snap.data() as any) } as MasterStudent) : null),
    () => callback(null)
  );
}

/** 체육 담당: 나에게 온, 아직 답하지 않은 PAPS 확인 요청 */
export function onMyTransferPapsRequests(email: string, callback: (list: MasterStudent[]) => void): () => void {
  const me = lc(email);
  const q = query(collection(getDb(), 'master_students'), where('transferPapsRequest.status', '==', 'requested'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, studentId: d.id, ...(d.data() as any) }) as MasterStudent)
        .filter((s) => (s.transferPapsRequest?.targets || []).some((e) => lc(e) === me));
      callback(list);
    },
    () => callback([])
  );
}
