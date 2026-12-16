'use client';

import { useEffect, useState } from 'react';
import {
  getKoreanSchoolMembership,
  onKoreanSchoolClassesUpdate,
  onKoreanSchoolInstructorsUpdate,
  onKoreanSchoolStudentsUpdate,
  onKoreanSchoolTermsUpdate,
  type KoreanSchoolMembership,
} from '@/lib/services/koreanSchoolService';
import { loadKoreanSchoolHistory, type KsHistoryEntry } from '@/lib/services/koreanSchoolRecordService';
import type { KoreanSchoolClass, KoreanSchoolInstructor, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';

/** 한글학교 학기 목록 실시간 구독 */
export function useKoreanSchoolTerms(enabled = true) {
  const [terms, setTerms] = useState<KoreanSchoolTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    setLoading(true);
    const unsub = onKoreanSchoolTermsUpdate(
      (rows) => {
        setTerms(rows);
        setLoading(false);
      },
      (err) => setError(err.message || String(err)),
    );
    return () => unsub();
  }, [enabled]);
  return { terms, loading, error };
}

/** 선택한 학기의 학급·학생 (관리자 화면이면 강사 신청까지) */
export function useKoreanSchoolTermData(termId: string | null, withInstructors = false) {
  const [classes, setClasses] = useState<KoreanSchoolClass[]>([]);
  const [students, setStudents] = useState<KoreanSchoolStudent[]>([]);
  const [instructors, setInstructors] = useState<KoreanSchoolInstructor[]>([]);
  const [loaded, setLoaded] = useState({ classes: false, students: false });

  useEffect(() => {
    setLoaded({ classes: false, students: false });
    const u1 = onKoreanSchoolClassesUpdate(termId, (rows) => {
      setClasses(rows);
      setLoaded((p) => ({ ...p, classes: true }));
    });
    const u2 = onKoreanSchoolStudentsUpdate(termId, (rows) => {
      setStudents(rows);
      setLoaded((p) => ({ ...p, students: true }));
    });
    return () => {
      u1();
      u2();
    };
  }, [termId]);

  useEffect(() => {
    if (!withInstructors) {
      setInstructors([]);
      return;
    }
    return onKoreanSchoolInstructorsUpdate(termId, setInstructors);
  }, [termId, withInstructors]);

  return { classes, students, instructors, loading: !loaded.classes || !loaded.students };
}

const membershipCache = new Map<string, { at: number; value: KoreanSchoolMembership }>();

/** 내가 담임으로 배정된 한글학교 학급 (사이드바 메뉴 노출용, 5분 캐시) */
export function useKoreanSchoolMembership(email: string | null | undefined, enabled = true) {
  const key = String(email || '').trim().toLowerCase();
  const cached = key ? membershipCache.get(key) : undefined;
  const [membership, setMembership] = useState<KoreanSchoolMembership>(cached?.value || { termId: null, classIds: [] });
  useEffect(() => {
    if (!enabled || !key) return;
    const hit = membershipCache.get(key);
    if (hit && Date.now() - hit.at < 5 * 60 * 1000) {
      setMembership(hit.value);
      return;
    }
    let alive = true;
    getKoreanSchoolMembership(key)
      .then((value) => {
        membershipCache.set(key, { at: Date.now(), value });
        if (alive) setMembership(value);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key, enabled]);
  return { ...membership, isTeacher: membership.classIds.length > 0 };
}

const historyCache = new Map<string, { at: number; value: Map<string, KsHistoryEntry[]> }>();

/** 다른 학기의 학생 기록 (수료 이력·지난 메모). 2분 캐시, 필요할 때만 불러온다 */
export function useKoreanSchoolHistory(termId: string | null, enabled = true) {
  const key = termId || '';
  const [history, setHistory] = useState<Map<string, KsHistoryEntry[]>>(() => historyCache.get(key)?.value || new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!enabled || !termId) return;
    const hit = historyCache.get(key);
    if (hit && nonce === 0 && Date.now() - hit.at < 2 * 60 * 1000) {
      setHistory(hit.value);
      return;
    }
    let alive = true;
    setLoading(true);
    loadKoreanSchoolHistory(termId)
      .then((value) => {
        historyCache.set(key, { at: Date.now(), value });
        if (alive) {
          setHistory(value);
          setError(null);
        }
      })
      .catch((err) => alive && setError(err?.message || String(err)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [key, termId, enabled, nonce]);
  return { history, loading, error, reload: () => setNonce((n) => n + 1) };
}
