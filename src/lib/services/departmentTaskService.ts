import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  deleteDoc, 
  onSnapshot, 
  query, 
  orderBy,
  where,
  writeBatch,
  arrayUnion,
  arrayRemove
} from 'firebase/firestore';
import { notifyMessenger } from '@/lib/services/messengerService';
import { getDb } from '@/lib/firebase';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import type { DepartmentTask, TaskSubmission } from '@/lib/types';
import { syncCompletedTaskToHandoverTimeline } from '@/lib/services/handoverService';

function areAllRecipientsSubmitted(
  task: Partial<DepartmentTask>,
  submissions: Record<string, TaskSubmission>
): boolean {
  const targetEmails = task.targetEmails || [];
  if (targetEmails.length === 0) return false;

  const targetNames = task.targetNames || {};
  const seenGrades = new Set<string>();
  Object.values(targetNames).forEach(name => {
    const m = String(name || '').match(/([1-6])학년/);
    if (m) seenGrades.add(m[1]);
  });

  if (seenGrades.size > 0) {
    return Array.from(seenGrades).every(g =>
      Object.entries(submissions).some(([k, s]) => String(s?.grade) === g || k.endsWith(`_${g}`))
    );
  }

  const uniqueEmails = Array.from(new Set(targetEmails.map(e => e.trim().toLowerCase()).filter(Boolean)));
  if (uniqueEmails.length === 0) return false;
  return uniqueEmails.every(
    em => Boolean(submissions[em]) || Object.values(submissions).some(s => s?.submitterEmail?.toLowerCase() === em)
  );
}

function getTasksCol() {
  return collection(getDb(), 'department_tasks');
}

function cleanUndefined(obj: any): any {
  if (Array.isArray(obj)) return obj.map(cleanUndefined);
  if (obj !== null && typeof obj === 'object') {
    return Object.entries(obj).reduce((acc: any, [key, value]) => {
      if (value !== undefined) {
        acc[key] = cleanUndefined(value);
      }
      return acc;
    }, {});
  }
  return obj;
}

/**
 * 실시간 전체 부서 업무 구독
 */
export function onDepartmentTasksUpdate(callback: (tasks: DepartmentTask[]) => void): () => void {
  const q = query(getTasksCol(), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    if (snap.empty) {
      callback([]);
      return;
    }
    const list = snap.docs.map(d => ({
      id: d.id,
      submissions: {},
      targetEmails: [],
      ...(d.data() as any)
    } as DepartmentTask));
    callback(list);
  }, (err) => {
    console.warn('[DepartmentTaskService] onDepartmentTasksUpdate error:', err);
    callback([]);
  });
}

/**
 * 나에게 할당된 업무만 실시간 구독 (전역 '업무 요청' 팝업용 — 전체 컬렉션을 받지 않도록 array-contains 쿼리 사용)
 */
export function onMyAssignedDepartmentTasksUpdate(
  email: string,
  callback: (tasks: DepartmentTask[]) => void
): () => void {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) {
    callback([]);
    return () => {};
  }
  const q = query(getTasksCol(), where('targetEmails', 'array-contains', normalized));
  return onSnapshot(q, (snap) => {
    const list = snap.docs.map(d => ({
      id: d.id,
      submissions: {},
      targetEmails: [],
      ...(d.data() as any)
    } as DepartmentTask));
    callback(list);
  }, (err) => {
    console.warn('[DepartmentTaskService] onMyAssignedDepartmentTasksUpdate error:', err);
    callback([]);
  });
}

/** 내가 제출(확인)한 업무인지 — 이메일 키 / 학년 키 / submitterEmail 모두 확인 */
export function hasSubmittedDepartmentTask(task: DepartmentTask, email: string): boolean {
  const em = (email || '').trim().toLowerCase();
  if (!em) return false;
  const subs = task.submissions || {};
  if (subs[em]) return true;
  return Object.entries(subs).some(
    ([k, s]) => k.toLowerCase().startsWith(`${em}_`) || s?.submitterEmail?.toLowerCase() === em
  );
}

/**
 * 수신 교사 입장에서 '새 업무 요청'(아직 열어보지 않았고 제출도 안 한 진행 중 업무)인지 판정
 * - 본인이 만든 업무는 제외
 */
export function isDepartmentTaskUnreadFor(task: DepartmentTask, email: string): boolean {
  const em = (email || '').trim().toLowerCase();
  if (!em) return false;
  if (!(task.targetEmails || []).some(e => e?.toLowerCase() === em)) return false;
  if (task.creatorEmail?.toLowerCase() === em) return false;
  if (task.status && task.status !== 'active') return false;
  if (task.readBy?.[em]) return false;
  return !hasSubmittedDepartmentTask(task, em);
}

/** 수신 교사가 업무를 열어봄 → readBy[email] 기록 (NEW 배지·팝업 해제) */
export async function markDepartmentTaskRead(taskId: string, email: string): Promise<void> {
  const em = (email || '').trim().toLowerCase();
  if (!taskId || !em) return;
  try {
    await setDoc(
      doc(getTasksCol(), taskId),
      { readBy: { [em]: new Date().toISOString() } },
      { merge: true }
    );
  } catch (error) {
    console.warn('[DepartmentTaskService] markDepartmentTaskRead error:', error);
  }
}

function escapeHtml(v: string): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 수신 교사에게 업무 요청 이메일 알림 발송 (Trigger Email Extension: 'mail' 컬렉션)
 * - 메일 본문의 버튼은 /inbox?task=<id> 로 이동하여 해당 업무 제출 창을 바로 연다.
 */
export async function sendDepartmentTaskEmailNotifications(
  task: Pick<DepartmentTask, 'id' | 'title' | 'description' | 'creatorName' | 'creatorDept' | 'creatorEmail' | 'deadline' | 'targetEmails' | 'taskType'>,
  baseUrl: string
): Promise<{ sent: number; failed: number }> {
  const origin = (baseUrl || '').replace(/\/+$/, '');
  const link = `${origin}/inbox?task=${encodeURIComponent(task.id)}`;
  const creator = (task.creatorEmail || '').toLowerCase();
  const recipients = Array.from(
    new Set((task.targetEmails || []).map(e => (e || '').trim().toLowerCase()).filter(Boolean))
  ).filter(e => e !== creator);

  const isDraft = task.taskType === 'html_draft';
  const subject = `[KIS 업무 요청] ${task.title}`;
  const desc = (task.description || '').trim();
  const html = `
    <div style="font-family: sans-serif; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px; max-width: 600px;">
      <h2 style="color: #0e6eb8; margin-top: 0;">새 업무 요청이 도착했습니다</h2>
      <p><strong>요청자:</strong> ${escapeHtml(task.creatorName || '')} (${escapeHtml(task.creatorDept || '')})</p>
      <p><strong>업무 제목:</strong> ${escapeHtml(task.title)}</p>
      <p><strong>제출 마감:</strong> ${escapeHtml(task.deadline || '미지정')}</p>
      ${isDraft ? '<p style="color:#0b5a97;"><strong>※ 기안문 연동 업무:</strong> 입력하신 내용은 요청자가 기안문 [붙임] 표로 취합하여 결재 상신합니다.</p>' : ''}
      ${desc ? `<div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; white-space:pre-wrap;">${escapeHtml(desc)}</div>` : ''}
      <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
      <a href="${link}"
         style="display: inline-block; background-color: #0e6eb8; color: white; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-weight: bold;">
         업무 확인 및 제출하러 가기
      </a>
      <p style="font-size: 12px; color: #94a3b8; margin-top: 16px;">버튼이 열리지 않으면 아래 주소를 복사하여 접속하세요.<br/>${escapeHtml(link)}</p>
    </div>
  `;

  const mailCol = collection(getDb(), 'mail');
  const results = await Promise.allSettled(
    recipients.map(to => setDoc(doc(mailCol), { to, message: { subject, html } }))
  );
  const failed = results.filter(r => r.status === 'rejected').length;
  if (failed > 0) console.warn(`[DepartmentTaskService] 업무 요청 메일 ${failed}건 큐 등록 실패`);
  const sent = results.length - failed;
  if (sent > 0) {
    try {
      await setDoc(doc(getTasksCol(), task.id), { emailNotifiedAt: new Date().toISOString() }, { merge: true });
    } catch {}
  }
  return { sent, failed };
}

/**
 * 새 부서/학년/그룹 업무 생성
 */
export async function createDepartmentTask(
  payload: Omit<DepartmentTask, 'id' | 'createdAt' | 'updatedAt' | 'submissions'>
): Promise<{ success: boolean; id?: string; error?: string }> {
  try {
    const taskId = `dept_task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const docRef = doc(getTasksCol(), taskId);
    const now = new Date().toISOString();

    const taskData: DepartmentTask = {
      ...payload,
      id: taskId,
      submissions: {},
      createdAt: now,
      updatedAt: now
    };

    await setDoc(docRef, cleanUndefined(taskData));

    // KIS 메신저: 받는 교사에게 업무 요청 팝업 (업무를 만드는 모든 화면에 공통 적용)
    // 확인·체크·의견 작성형은 메신저 팝업에서 바로 제출된다 (/inbox?task= 링크로 업무를 찾음)
    const descLine = String(taskData.description || '').trim();
    notifyMessenger(
      (taskData.targetEmails || []).map(e => (e || '').trim().toLowerCase()),
      {
        title: `[업무 요청] ${taskData.title}`,
        body: [
          `요청자: ${taskData.creatorName || '교직원'}${taskData.creatorDept ? ` (${taskData.creatorDept})` : ''}`,
          `마감: ${taskData.deadline || '미지정'}`,
          descLine,
        ].filter(Boolean).join('\n'),
        link: `/inbox?task=${encodeURIComponent(taskId)}`,
        fromEmail: taskData.creatorEmail,
        fromName: taskData.creatorName || '교직원',
        source: 'department_task',
      },
      taskData.creatorEmail
    );
    return { success: true, id: taskId };
  } catch (error: any) {
    console.error('[DepartmentTaskService] createDepartmentTask error:', error);
    return { success: false, error: error.message || '업무 생성에 실패했습니다.' };
  }
}

/**
 * 업무 파일 업로드 (Firebase Storage)
 */
export async function uploadTaskSubmissionFile(
  taskId: string, 
  email: string, 
  file: File
): Promise<{ success: boolean; fileUrl?: string; fileName?: string; error?: string }> {
  try {
    const storage = getStorage(getDb().app, 'gs://studio-9153973571-7837c.firebasestorage.app');
    const safeEmail = email.replace(/[^a-zA-Z0-9]/g, '_');
    const fileRef = ref(storage, `department_tasks/${taskId}/${safeEmail}_${Date.now()}_${file.name}`);
    await uploadBytes(fileRef, file);
    const downloadUrl = await getDownloadURL(fileRef);
    return {
      success: true,
      fileUrl: downloadUrl,
      fileName: file.name
    };
  } catch (error: any) {
    console.error('[DepartmentTaskService] uploadTaskSubmissionFile error:', error);
    return { success: false, error: error.message || '파일 업로드에 실패했습니다.' };
  }
}

/**
 * 업무 제출 (부서원/수신자 액션)
 */
export async function submitDepartmentTaskResponse(
  taskId: string,
  submission: TaskSubmission
): Promise<{ success: boolean; error?: string }> {
  try {
    const docRef = doc(getTasksCol(), taskId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      return { success: false, error: '존재하지 않는 업무입니다.' };
    }
    const data = snap.data() as DepartmentTask;
    const emailKey = submission.submitterEmail.toLowerCase();
    // 학년이 지정된 경우 학년별 키로도 고유 저장 지원
    const submissionKey = submission.grade ? `${emailKey}_${submission.grade}` : emailKey;

    const updatedSubmissions = {
      ...(data.submissions || {}),
      [submissionKey]: submission,
      // 하위 호환성을 위해 기본 이메일 키도 유지
      [emailKey]: submission,
    };

    const nowIso = new Date().toISOString();
    const shouldAutoComplete =
      data.category !== 'routine' &&
      data.status !== 'closed' &&
      areAllRecipientsSubmitted(data, updatedSubmissions);

    const updates: Partial<DepartmentTask> = {
      submissions: updatedSubmissions,
      updatedAt: nowIso,
      ...(shouldAutoComplete
        ? {
            status: 'completed' as const,
            completedAt: data.completedAt || nowIso,
          }
        : {}),
    };

    await setDoc(docRef, cleanUndefined(updates), { merge: true });

    if (shouldAutoComplete && data.addToHandover) {
      try {
        await syncCompletedTaskToHandoverTimeline(taskId, {
          ...data,
          ...updates,
          id: taskId,
        });
      } catch (hcErr) {
        console.warn('[DepartmentTaskService] 완료 업무 타임라인 자동 연동 경고:', hcErr);
      }
    }

    return { success: true };
  } catch (error: any) {
    console.error('[DepartmentTaskService] submitDepartmentTaskResponse error:', error);
    return { success: false, error: error.message || '제출 처리에 실패했습니다.' };
  }
}

/**
 * 개별 제출 내역 삭제/초기화 (중복이나 잘못된 제출 취소)
 */
export async function deleteDepartmentTaskSubmission(
  taskId: string,
  submissionKey: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const docRef = doc(getTasksCol(), taskId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      return { success: false, error: '존재하지 않는 업무입니다.' };
    }
    const data = snap.data() as DepartmentTask;
    const updatedSubmissions = { ...(data.submissions || {}) };
    const lowerKey = submissionKey.toLowerCase().trim();

    // 1. 키 직접 매칭 삭제
    delete updatedSubmissions[lowerKey];

    // 2. 이메일 및 학년 연관 키 모두 탐색하여 삭제
    Object.keys(updatedSubmissions).forEach(k => {
      const sub = updatedSubmissions[k];
      if (
        k.toLowerCase() === lowerKey ||
        k.toLowerCase().startsWith(`${lowerKey}_`) ||
        k.toLowerCase().endsWith(`_${lowerKey}`) ||
        (sub && sub.submitterEmail?.toLowerCase() === lowerKey) ||
        (sub && String(sub.grade) === lowerKey)
      ) {
        delete updatedSubmissions[k];
      }
    });

    await setDoc(docRef, cleanUndefined({
      submissions: updatedSubmissions,
      updatedAt: new Date().toISOString()
    }), { merge: true });

    return { success: true };
  } catch (error: any) {
    console.error('[DepartmentTaskService] deleteDepartmentTaskSubmission error:', error);
    return { success: false, error: error.message || '제출 내역 삭제에 실패했습니다.' };
  }
}

/**
 * 개별 제출 내역 수정 (관리자 / 작성자 수정)
 */
export async function updateDepartmentTaskSubmission(
  taskId: string,
  submissionKey: string,
  updatedData: Partial<TaskSubmission>
): Promise<{ success: boolean; error?: string }> {
  try {
    const docRef = doc(getTasksCol(), taskId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      return { success: false, error: '존재하지 않는 업무입니다.' };
    }
    const data = snap.data() as DepartmentTask;
    const updatedSubmissions = { ...(data.submissions || {}) };
    const lowerKey = submissionKey.toLowerCase().trim();

    const existing = updatedSubmissions[lowerKey] || Object.values(updatedSubmissions).find(
      s => s.submitterEmail?.toLowerCase() === lowerKey || String(s.grade) === lowerKey
    ) || {
      submitterEmail: lowerKey,
      submitterName: '교직원',
      submittedAt: new Date().toISOString(),
      status: 'submitted'
    };

    const mergedSubmission: TaskSubmission = {
      ...existing,
      ...updatedData,
      submittedAt: new Date().toISOString(),
    };

    updatedSubmissions[lowerKey] = mergedSubmission;
    if (mergedSubmission.grade) {
      const emailOnly = mergedSubmission.submitterEmail.toLowerCase();
      updatedSubmissions[`${emailOnly}_${mergedSubmission.grade}`] = mergedSubmission;
      updatedSubmissions[emailOnly] = mergedSubmission;
    }

    await setDoc(docRef, cleanUndefined({
      submissions: updatedSubmissions,
      updatedAt: new Date().toISOString()
    }), { merge: true });

    return { success: true };
  } catch (error: any) {
    console.error('[DepartmentTaskService] updateDepartmentTaskSubmission error:', error);
    return { success: false, error: error.message || '제출 내역 수정에 실패했습니다.' };
  }
}

/**
 * 업무 위임 / 다른 교사에게 넘기기 (재할당)
 */
export async function delegateDepartmentTask(
  taskId: string,
  fromEmail: string,
  toEmail: string,
  toName: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const docRef = doc(getTasksCol(), taskId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      return { success: false, error: '존재하지 않는 업무입니다.' };
    }
    const data = snap.data() as DepartmentTask;
    const lowerFrom = fromEmail.toLowerCase();
    const lowerTo = toEmail.toLowerCase();

    // 대상자 목록에서 이전 교사를 새 교사로 교체하거나 추가
    let newTargetEmails = (data.targetEmails || []).map(e => e.toLowerCase() === lowerFrom ? lowerTo : e);
    if (!newTargetEmails.includes(lowerTo)) {
      newTargetEmails.push(lowerTo);
    }
    // 중복 제거
    newTargetEmails = [...new Set(newTargetEmails)];

    const newTargetNames = { ...(data.targetNames || {}) };
    newTargetNames[lowerTo] = toName;

    const newHistory = [
      ...(data.delegatedHistory || []),
      {
        fromEmail: lowerFrom,
        toEmail: lowerTo,
        at: new Date().toISOString(),
        reason: reason || '담당 업무 이관 및 위임',
      }
    ];

    await setDoc(docRef, cleanUndefined({
      targetEmails: newTargetEmails,
      targetNames: newTargetNames,
      delegatedHistory: newHistory,
      updatedAt: new Date().toISOString()
    }), { merge: true });

    return { success: true };
  } catch (error: any) {
    console.error('[DepartmentTaskService] delegateDepartmentTask error:', error);
    return { success: false, error: error.message || '업무 위임 처리에 실패했습니다.' };
  }
}

/**
 * 업무 삭제
 */
export async function deleteDepartmentTask(taskId: string): Promise<void> {
  try {
    const docRef = doc(getTasksCol(), taskId);
    await deleteDoc(docRef);
  } catch (error) {
    console.error('[DepartmentTaskService] deleteDepartmentTask error:', error);
    throw error;
  }
}

/**
 * 요청한 업무의 제목·요청 내용·마감일 수정 (요청자/관리자)
 * - 대상자·업무 종류·제출 내역은 바꾸지 않는다.
 * - 바뀐 항목이 있으면 아직 제출하지 않은 대상자에게 메신저 팝업으로 변경 내용을 알린다.
 */
export async function updateDepartmentTaskInfo(
  taskId: string,
  changes: { title: string; description: string; deadline: string },
  editor: { email: string; name: string }
): Promise<{ success: boolean; changed?: string[]; error?: string }> {
  try {
    const docRef = doc(getTasksCol(), taskId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return { success: false, error: '존재하지 않는 업무입니다.' };
    const prev = snap.data() as DepartmentTask;

    const title = (changes.title || '').trim();
    const description = (changes.description || '').trim();
    const deadline = (changes.deadline || '').trim();
    if (!title) return { success: false, error: '업무 제목을 입력해 주세요.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return { success: false, error: '마감일을 선택해 주세요.' };

    const changed: string[] = [];
    if (title !== (prev.title || '')) changed.push('제목');
    if (description !== (prev.description || '').trim()) changed.push('요청 내용');
    if (deadline !== (prev.deadline || '')) changed.push('마감일');
    if (changed.length === 0) return { success: true, changed };

    await setDoc(docRef, cleanUndefined({ title, description, deadline, updatedAt: new Date().toISOString() }), { merge: true });

    // 아직 제출하지 않은 대상자에게만 변경 알림 (KIS 메신저 팝업, GEMINI.md 16절)
    const subs = prev.submissions || {};
    const submitted = (email: string) =>
      !!subs[email] || Object.values(subs).some(s => (s?.submitterEmail || '').toLowerCase() === email);
    const pendingTargets = [...new Set((prev.targetEmails || []).map(e => (e || '').trim().toLowerCase()))]
      .filter(e => e && !submitted(e));
    if (pendingTargets.length > 0 && prev.status !== 'closed') {
      const lines = [
        `요청자: ${prev.creatorName || editor.name || '교직원'}${prev.creatorDept ? ` (${prev.creatorDept})` : ''}`,
        changed.includes('마감일') ? `마감일 변경: ${prev.deadline || '미지정'} → ${deadline}` : `마감: ${deadline}`,
        changed.includes('제목') ? `제목 변경: ${prev.title} → ${title}` : '',
        changed.includes('요청 내용') ? `요청 내용이 수정되었습니다.\n${description}` : '',
      ].filter(Boolean);
      notifyMessenger(
        pendingTargets,
        {
          title: `[업무 변경] ${title}`,
          body: lines.join('\n'),
          link: `/inbox?task=${encodeURIComponent(taskId)}`,
          fromEmail: editor.email,
          fromName: editor.name || '교직원',
          source: 'department_task_update',
        },
        editor.email
      );
    }
    return { success: true, changed };
  } catch (error: any) {
    console.error('[DepartmentTaskService] updateDepartmentTaskInfo error:', error);
    return { success: false, error: error.message || '업무 수정에 실패했습니다.' };
  }
}

/**
 * 완료한 업무를 '내 목록에서만' 숨기기/다시 표시 (데이터·다른 사람 화면은 그대로)
 * hiddenBy 배열에 본인 이메일을 넣고 뺀다.
 */
export async function setDepartmentTasksHidden(
  taskIds: string[],
  email: string,
  hidden: boolean
): Promise<{ success: boolean; error?: string }> {
  try {
    const me = (email || '').trim().toLowerCase();
    if (!me || taskIds.length === 0) return { success: true };
    // 배치 한도(500) 안에서 나눠 처리
    for (let i = 0; i < taskIds.length; i += 400) {
      const batch = writeBatch(getDb());
      taskIds.slice(i, i + 400).forEach(id => {
        batch.set(doc(getTasksCol(), id), { hiddenBy: hidden ? arrayUnion(me) : arrayRemove(me) }, { merge: true });
      });
      await batch.commit();
    }
    return { success: true };
  } catch (error: any) {
    console.error('[DepartmentTaskService] setDepartmentTasksHidden error:', error);
    return { success: false, error: error.message || '목록 정리에 실패했습니다.' };
  }
}

/**
 * 업무 상태 변경 (마감/완료/재활성화)
 */
export async function updateDepartmentTaskStatus(
  taskId: string, 
  status: 'active' | 'completed' | 'closed',
  // 요청자 확인 처리 (선택, 기존 호출과 호환): 완료/마감 시 확인자 기록 → 요청 업무 '완료' 목록으로 이동
  opts?: { confirmedBy?: string }
): Promise<void> {
  try {
    const docRef = doc(getTasksCol(), taskId);
    const snap = await getDoc(docRef);
    const prevData = snap.exists() ? (snap.data() as DepartmentTask) : null;
    const nowIso = new Date().toISOString();

    const updates: Record<string, any> = {
      status,
      updatedAt: nowIso,
    };
    if (status === 'completed') {
      updates.completedAt = nowIso;
    }
    if ((status === 'completed' || status === 'closed') && opts?.confirmedBy) {
      updates.requesterConfirmedAt = nowIso;
      updates.requesterConfirmedBy = opts.confirmedBy.trim().toLowerCase();
    }
    if (status === 'active') {
      // 업무 재개: 다시 '진행 중' 목록으로
      updates.requesterConfirmedAt = null;
      updates.requesterConfirmedBy = null;
    }

    await setDoc(docRef, updates, { merge: true });

    // 완료(completed)뿐 아니라 요청자가 [마감](closed) 처리해 업무를 종료한 경우에도 인수인계 타임라인에 반영
    if ((status === 'completed' || status === 'closed') && prevData?.addToHandover) {
      try {
        await syncCompletedTaskToHandoverTimeline(taskId, {
          ...prevData,
          id: taskId,
          status,
          completedAt: prevData.completedAt || nowIso,
        });
      } catch (hcErr) {
        console.warn('[DepartmentTaskService] 완료 상태 타임라인 자동 연동 경고:', hcErr);
      }
    }
  } catch (error) {
    console.error('[DepartmentTaskService] updateDepartmentTaskStatus error:', error);
    throw error;
  }
}
