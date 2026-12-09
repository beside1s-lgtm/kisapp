'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  hasTransitionSnapshot,
  onTransitionRunUpdate,
  restoreYearTransition,
  runYearTransition,
  type RunInput,
} from '@/lib/services/yearTransitionRunService';
import type { TransitionRunDoc } from '@/lib/year-transition/types';

/**
 * 학년도 전환 실행·복원 상태
 *  - nextRun : 지금 준비 중인 차년도로의 전환 기록 (실행 중·실패·복원됨)
 *  - lastRun : 현재 학년도로 넘어온 지난 전환 기록 (완료 → 복원 가능)
 */
export function useYearTransitionRun(sourceYear: number | null, targetYear: number | null, userEmail: string) {
  const [nextRun, setNextRun] = useState<TransitionRunDoc | null>(null);
  const [lastRun, setLastRun] = useState<TransitionRunDoc | null>(null);
  const [lastHasSnapshot, setLastHasSnapshot] = useState(false);
  const [busy, setBusy] = useState<'run' | 'restore' | null>(null);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!targetYear) return;
    return onTransitionRunUpdate(targetYear, setNextRun);
  }, [targetYear]);

  useEffect(() => {
    if (!sourceYear) return;
    const unsub = onTransitionRunUpdate(sourceYear, setLastRun);
    hasTransitionSnapshot(sourceYear).then(setLastHasSnapshot).catch(() => setLastHasSnapshot(false));
    return unsub;
  }, [sourceYear]);

  const run = useCallback(async (input: Omit<RunInput, 'onProgress' | 'userEmail'>) => {
    setBusy('run');
    setError(null);
    setProgress('실행 준비');
    try {
      await runYearTransition({ ...input, userEmail, onProgress: setProgress });
      return true;
    } catch (e: any) {
      console.error('[yearTransition] 전환 실패:', e);
      setError(e?.message || String(e));
      return false;
    } finally {
      setBusy(null);
    }
  }, [userEmail]);

  const restore = useCallback(async (year: number) => {
    setBusy('restore');
    setError(null);
    setProgress('복원 준비');
    try {
      await restoreYearTransition(year, userEmail, setProgress);
      return true;
    } catch (e: any) {
      console.error('[yearTransition] 복원 실패:', e);
      setError(e?.message || String(e));
      return false;
    } finally {
      setBusy(null);
    }
  }, [userEmail]);

  return { nextRun, lastRun, lastHasSnapshot, busy, progress, error, setError, run, restore };
}
