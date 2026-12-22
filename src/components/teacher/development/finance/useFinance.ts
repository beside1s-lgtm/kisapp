import { useEffect, useMemo, useState } from 'react';
import {
  subscribeInspectionStatus,
  subscribeStaffDevDuesEntries,
  subscribeStaffDevDuesRounds,
  subscribeStaffDevExpenses,
  sumExpenses,
  type InspectionStatusMap,
} from '@/lib/services/staffDevFinanceService';
import type { StaffDevDuesEntry, StaffDevDuesRound, StaffDevExpense } from '@/lib/types/staffDevFinance';

/** 활동비 사용 내역 + 연결된 검수조서 결재 상태 실시간 구독 */
export function useBudgetExpenses(groupId: string | null | undefined) {
  const [state, setState] = useState<{ groupId: string; rows: StaffDevExpense[]; error: boolean } | null>(null);
  const [statuses, setStatuses] = useState<InspectionStatusMap>({});

  useEffect(() => {
    if (!groupId) return;
    return subscribeStaffDevExpenses(
      groupId,
      (rows) => setState({ groupId, rows, error: false }),
      () => setState({ groupId, rows: [], error: true })
    );
  }, [groupId]);

  const current = state && state.groupId === groupId ? state : null;
  const rows = useMemo(() => current?.rows || [], [current]);
  const docKey = Array.from(new Set(rows.map((r) => r.inspection?.docId).filter(Boolean))).sort().join(',');

  useEffect(() => {
    if (!docKey) return;
    const unsubs = docKey.split(',').map((id) => subscribeInspectionStatus(id, (s) => setStatuses((prev) => ({ ...prev, [id]: s }))));
    return () => unsubs.forEach((u) => u());
  }, [docKey]);

  return { rows, statuses, loading: !!groupId && !current, error: !!current?.error, spent: sumExpenses(rows, statuses) };
}

/** 회비 납부·장부 실시간 구독 */
export function useDues(groupId: string) {
  const [rounds, setRounds] = useState<StaffDevDuesRound[] | null>(null);
  const [entries, setEntries] = useState<StaffDevDuesEntry[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    setRounds(null);
    setEntries(null);
    setError(false);
    const onError = () => setError(true);
    const a = subscribeStaffDevDuesRounds(groupId, setRounds, onError);
    const b = subscribeStaffDevDuesEntries(groupId, setEntries, onError);
    return () => {
      a();
      b();
    };
  }, [groupId]);

  return { rounds: rounds || [], entries: entries || [], loading: !error && (!rounds || !entries), error };
}
