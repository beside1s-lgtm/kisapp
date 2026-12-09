import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import type { UserProfile } from '@/lib/types';
import type { HandoverDocument, NextYearDutyRole, NextYearDutyRoster } from '@/lib/types/handover';
import { normalizeDutyName } from '@/lib/handover/handoverReceivers';

/**
 * 차년도 업무분장표 (학년 말 업무 인수인계의 인수자 결정 기준)
 * settings/handover_next_year_roster_{인계 학년도}
 * - 교무부장이 차년도 업무(자리)마다 담당자 1명과 넘겨받을 올해 업무를 지정한다.
 * - 저장하면 이미 제출된 인계서도 새 분장표 기준으로 인수자가 다시 연결된다 (handoverService.routePendingHandoversToSuccessors).
 */

const rosterDocId = (year: number) => `handover_next_year_roster_${year}`;
const lc = (e?: string | null) => (e || '').trim().toLowerCase();

export async function getNextYearRoster(year: number): Promise<NextYearDutyRoster | null> {
  const snap = await getDoc(doc(getDb(), 'settings', rosterDocId(year)));
  if (!snap.exists()) return null;
  const data = snap.data() as NextYearDutyRoster;
  return { ...data, year, roles: Array.isArray(data.roles) ? data.roles : [] };
}

/** 분장표 행 정리: 빈 행 제거, 이메일 소문자, 올해 업무 중복 제거, undefined 제거 (Firestore 저장 안전) */
export function sanitizeRosterRoles(roles: NextYearDutyRole[]): NextYearDutyRole[] {
  return roles
    .map(r => {
      const seen = new Set<string>();
      const sourceDuties = (r.sourceDuties || [])
        .map(s => (s || '').trim())
        .filter(s => {
          const k = normalizeDutyName(s);
          if (!k || seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      return {
        id: r.id || `role_${Math.random().toString(36).slice(2, 10)}`,
        name: (r.name || '').trim(),
        dept: (r.dept || '').trim(),
        assigneeEmail: lc(r.assigneeEmail),
        assigneeName: (r.assigneeName || '').trim(),
        sourceDuties,
      };
    })
    .filter(r => r.name || r.assigneeEmail || r.sourceDuties.length > 0);
}

/** 저장 전 점검: 업무명·담당자·올해 업무가 빠진 행 */
export function validateRosterRoles(roles: NextYearDutyRole[]): { index: number; field: 'name' | 'assignee' | 'sourceDuties'; message: string }[] {
  const errors: { index: number; field: 'name' | 'assignee' | 'sourceDuties'; message: string }[] = [];
  roles.forEach((r, index) => {
    if (!r.name.trim()) errors.push({ index, field: 'name', message: '차년도 업무명을 입력하세요.' });
    else if (!r.assigneeEmail) errors.push({ index, field: 'assignee', message: '담당자를 선택하세요.' });
    else if (r.sourceDuties.length === 0) errors.push({ index, field: 'sourceDuties', message: '넘겨받을 올해 업무를 1개 이상 고르세요.' });
  });
  return errors;
}

/**
 * 분장표 저장 후 대기 중인 인계서를 새 분장표 기준으로 다시 연결한다.
 * 반환: 다시 연결된 인계서 수와 설명
 */
export async function saveNextYearRoster(
  year: number,
  roles: NextYearDutyRole[],
  editor: UserProfile
): Promise<{ routedCount: number; routedDocs: string[] }> {
  const clean = sanitizeRosterRoles(roles);
  const payload: NextYearDutyRoster = {
    year,
    roles: clean,
    updatedAt: new Date().toISOString(),
    updatedByEmail: lc(editor.email),
    updatedByName: editor.name || '',
  };
  await setDoc(doc(getDb(), 'settings', rosterDocId(year)), payload);
  const { routePendingHandoversToSuccessors } = await import('@/lib/services/handoverService');
  return routePendingHandoversToSuccessors(year);
}

export interface ThisYearDutyCatalogItem {
  /** 올해 업무명 */
  duty: string;
  /** 올해 이 업무를 맡은 교원 (조직도 기준) */
  owners: { email: string; name: string }[];
  /** 이 업무로 제출된 인계서 수 (대표·부가 업무 포함) */
  submittedCount: number;
}

/**
 * 분장표에서 고를 '올해 업무' 목록: 조직도 담당 업무 + 제출·작성된 인계서의 업무명 (직접 입력한 업무명 포함)
 */
export function buildThisYearDutyCatalog(
  faculty: UserProfile[],
  dutiesOf: (email: string) => string[],
  docs: HandoverDocument[],
  isSubmitted: (d: HandoverDocument) => boolean
): ThisYearDutyCatalogItem[] {
  const map = new Map<string, ThisYearDutyCatalogItem>();
  const ensure = (duty: string) => {
    const key = normalizeDutyName(duty);
    if (!key) return null;
    let item = map.get(key);
    if (!item) {
      item = { duty: duty.trim(), owners: [], submittedCount: 0 };
      map.set(key, item);
    }
    return item;
  };
  faculty.forEach(f => {
    const email = lc(f.email);
    dutiesOf(email).forEach(duty => {
      const item = ensure(duty);
      if (item && !item.owners.some(o => o.email === email)) item.owners.push({ email, name: f.name || email });
    });
  });
  docs.forEach(d => {
    const duties = [d.primaryDuty, ...(d.subDuties || [])].filter(Boolean) as string[];
    duties.forEach(duty => {
      const item = ensure(duty);
      if (!item) return;
      const email = lc(d.authorEmail);
      if (email && !item.owners.some(o => o.email === email)) item.owners.push({ email, name: d.authorName || email });
      if (isSubmitted(d)) item.submittedCount += 1;
    });
  });
  return Array.from(map.values()).sort((a, b) => a.duty.localeCompare(b.duty, 'ko'));
}
