'use client';

import { useCallback, useEffect, useState } from 'react';
import type { KsPublicTermInfo } from '@/lib/types/koreanSchool';

/** 공개 신청 화면: 현재 운영 학기와 신청 기간 상태 (서버 시각 기준) */
export function usePublicTerm(endpoint: string) {
  const [term, setTerm] = useState<KsPublicTermInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(endpoint, { cache: 'no-store' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || '신청 정보를 불러오지 못했습니다.');
      setTerm(json.term || null);
    } catch (err: any) {
      setError(err?.message || '신청 정보를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => { load(); }, [load]);
  return { term, loading, error, reload: load };
}

/** 서버가 준 상태 → 화면 안내 */
export function publicStateMessage(term: KsPublicTermInfo | null, what: string): string | null {
  if (!term) return `지금은 진행 중인 ${what}이 없습니다.`;
  if (term.state === 'unset') return `${what} 기간이 아직 정해지지 않았습니다.`;
  if (term.state === 'before') return `아직 ${what} 기간이 아닙니다.`;
  if (term.state === 'closed') return `${what} 기간이 끝났습니다.`;
  return null;
}
