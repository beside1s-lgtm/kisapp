'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { getDocConfig, getOrgStructure, onOrgStructureUpdate } from '@/lib/services/settingsService';
import { getUsersDirectory, isFacultyMember } from '@/lib/services/userService';
import { getAllMasterStudents } from '@/lib/services/masterStudentService';
import {
  emptyTransitionDraft,
  getPlacementDraft,
  onTransitionDraftUpdate,
  savePlacementDraft,
} from '@/lib/services/yearTransitionService';
import { systemAcademicYearOf } from '@/lib/academicYear';
import { buildPlacementRows, rowsToPlacementMap } from '@/lib/year-transition/placement';
import type { PlacementRow, YearTransitionDraft } from '@/lib/year-transition/types';
import type { OrgStructure, UserProfile } from '@/lib/types';

const lc = (e?: string | null) => (e || '').trim().toLowerCase();

/** 학년도 전환 준비 화면 데이터 조율 (현재 학년도 데이터는 읽기 전용) */
export function useYearTransition() {
  const { user, profile, loading: authLoading } = useAuth();

  const [sourceYear, setSourceYear] = useState<number | null>(null);
  const [org, setOrg] = useState<Partial<OrgStructure> | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [draft, setDraft] = useState<YearTransitionDraft | null>(null);
  const [draftExists, setDraftExists] = useState(false);

  const [rows, setRowsState] = useState<PlacementRow[]>([]);
  const [rowsDirty, setRowsDirty] = useState(false);
  const [placementUpdatedAt, setPlacementUpdatedAt] = useState<string | undefined>();
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [baseLoading, setBaseLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const targetYear = sourceYear ? sourceYear + 1 : null;

  // 1) 현재 학년도·조직도·교직원
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [cfg, orgData, users] = await Promise.all([getDocConfig(), getOrgStructure(), getUsersDirectory()]);
        if (!alive) return;
        setSourceYear(systemAcademicYearOf(cfg as any));
        setOrg(orgData);
        setUsers(users);
      } catch (e: any) {
        console.error('[yearTransition] 기본 데이터 로드 실패:', e);
        if (alive) setLoadError(e?.message || '기본 데이터를 불러오지 못했습니다.');
      } finally {
        if (alive) setBaseLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // 1-1) 올해 조직도는 처음 불러온 뒤 실시간 구독 (귀임 교원 추가·해제, 설정 화면에서 고친 조직도를 바로 반영)
  useEffect(() => {
    if (baseLoading || loadError) return;
    return onOrgStructureUpdate(setOrg);
  }, [baseLoading, loadError]);

  /** 신임 교원 계정을 등록·삭제한 뒤 교직원 목록을 다시 읽는다 */
  const reloadUsers = useCallback(async () => {
    setUsers(await getUsersDirectory(true));
  }, []);

  const departments = org?.departments;
  const faculty = useMemo(() => {
    const deptSet = new Set<string>();
    (departments || []).forEach((d) => {
      (d.memberEmails || []).forEach((em) => deptSet.add(lc(em)));
      if (d.headEmail) deptSet.add(lc(d.headEmail));
    });
    return users
      .filter((u) => isFacultyMember(u, deptSet) && u.name)
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
  }, [users, departments]);

  // 2) 학급·담임 초안 실시간 구독
  useEffect(() => {
    if (!sourceYear || !targetYear) return;
    return onTransitionDraftUpdate(sourceYear, targetYear, (d, exists) => {
      setDraft(d);
      setDraftExists(exists);
    });
  }, [sourceYear, targetYear]);

  // 3) 학생 명단 + 진급·반편성 초안
  const loadStudents = useCallback(async () => {
    if (!targetYear) return;
    setStudentsLoading(true);
    try {
      const [students, placement] = await Promise.all([getAllMasterStudents(), getPlacementDraft(targetYear)]);
      setRowsState(buildPlacementRows(students, placement.placements));
      setPlacementUpdatedAt(placement.updatedAt);
      setRowsDirty(false);
    } catch (e: any) {
      console.error('[yearTransition] 학생 명단 로드 실패:', e);
      setLoadError(e?.message || '학생 명단을 불러오지 못했습니다.');
    } finally {
      setStudentsLoading(false);
    }
  }, [targetYear]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const setRows = useCallback((updater: (prev: PlacementRow[]) => PlacementRow[]) => {
    setRowsState((prev) => updater(prev));
    setRowsDirty(true);
  }, []);

  const saveRows = useCallback(async () => {
    if (!targetYear || !user?.email) return;
    const updatedAt = await savePlacementDraft(targetYear, rowsToPlacementMap(rows), user.email);
    setRowsState((prev) => prev.map((r) => (r.isUnsaved ? { ...r, isUnsaved: false } : r)));
    setPlacementUpdatedAt(updatedAt);
    setRowsDirty(false);
  }, [rows, targetYear, user?.email]);

  const canManage = useMemo(() => {
    if (!user?.email) return false;
    if (profile?.isAdmin) return true;
    const me = lc(user.email);
    if ((org?.systemManagers || []).some((m) => lc(m) === me)) return true;
    if (lc(org?.academicHead) === me) return true;
    return false;
  }, [user?.email, profile?.isAdmin, org]);

  /** [학년도 전환] 실행·복원은 관리자와 시스템 설정 담당자만 (교무부장은 준비까지) */
  const canRun = useMemo(() => {
    if (!user?.email) return false;
    if (profile?.isAdmin) return true;
    return (org?.systemManagers || []).some((m) => lc(m) === lc(user.email));
  }, [user?.email, profile?.isAdmin, org]);

  const nameOf = useCallback(
    (email: string) => faculty.find((u) => lc(u.email) === lc(email))?.name || email,
    [faculty],
  );

  const draftOrEmpty = useMemo(
    () => draft || (sourceYear && targetYear ? emptyTransitionDraft(sourceYear, targetYear) : null),
    [draft, sourceYear, targetYear],
  );

  return {
    loading: authLoading || baseLoading || (!!sourceYear && !draft),
    loadError,
    canManage,
    canRun,
    userEmail: user?.email || '',
    sourceYear,
    targetYear,
    org,
    faculty,
    reloadUsers,
    draft: draftOrEmpty,
    draftExists,
    rows,
    setRows,
    rowsDirty,
    saveRows,
    reloadStudents: loadStudents,
    studentsLoading,
    placementUpdatedAt,
    nameOf,
  };
}
