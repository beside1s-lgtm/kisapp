'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MasterStudent } from '@/lib/types/masterStudent';
import type { AssessmentRules } from '@/lib/graduation/assessment/types';
import { PAPS_RULE_EVENTS } from '@/lib/graduation/assessment/defaultRules';
import {
  buildIdentity,
  vietLevelFor,
  volunteerSuggestionFor,
  type PapsSuggestion,
  type VolunteerSuggestion,
} from '@/lib/graduation/assessment/autofill';
import { loadPapsSuggestions, loadVolunteerEntries } from '@/lib/services/graduationAssessmentSourceService';
import { getLevelGroups, type LevelGroup } from '@/lib/services/levelGroupService';
import { onStudentCouncilTermsUpdate } from '@/lib/services/studentCouncilService';
import { officerCountsByStudent } from '@/lib/student-council/logic';
import type { CouncilTerm } from '@/lib/student-council/types';
import type { OfficerRoleKey } from '@/lib/graduation/assessment/types';

export interface StudentSourceSuggestion {
  paps?: PapsSuggestion;
  papsNoGender?: boolean;
  volunteer?: VolunteerSuggestion;
  vietLevel?: string | null;
  /** 학생 자치(전교어린이회)에 기록된 학기만 센 임원 횟수 — 시스템 도입 전 학년은 들어 있지 않다 */
  officer?: { counts: Partial<Record<OfficerRoleKey, number>>; terms: string[] };
}

export interface AssessmentSources {
  loading: boolean;
  loadedAt: string | null;
  error: string | null;
  suggestions: Record<string, StudentSourceSuggestion>;
  load: () => Promise<void>;
}

/** 6학년 베트남어 수준별 그룹 (규정 화면의 레벨 대응표용) — 문서 1개라 바로 읽는다 */
export function useGrade6VietGroups() {
  const [groups, setGroups] = useState<LevelGroup[]>([]);
  useEffect(() => {
    let alive = true;
    getLevelGroups()
      .then((all) => {
        if (alive) setGroups(all.filter((g) => g.subject === 'vietnamese' && String(g.grade).replace(/[^0-9]/g, '') === '6'));
      })
      .catch((err) => console.error('[useGrade6VietGroups] load failed:', err));
    return () => {
      alive = false;
    };
  }, []);
  return groups;
}

/**
 * [시스템 자료 불러오기] — 누를 때만 체육 기록·봉사 문서를 읽는다 (학생 200명 분량이라 자동 구독하지 않음)
 */
export function useAssessmentSources(
  students: MasterStudent[],
  academicYear: number,
  deadline: string,
  rules: AssessmentRules,
  vietGroups: LevelGroup[]
): AssessmentSources {
  const [state, setState] = useState<Omit<AssessmentSources, 'load'>>({ loading: false, loadedAt: null, error: null, suggestions: {} });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const events = rules.evaluation.paps.events?.length ? rules.evaluation.paps.events : [...PAPS_RULE_EVENTS];
      const [paps, volunteerEntries] = await Promise.all([
        loadPapsSuggestions(students, academicYear, events),
        loadVolunteerEntries(),
      ]);
      const noGender = new Set(paps.noGender);
      const suggestions: Record<string, StudentSourceSuggestion> = {};
      students.forEach((s) => {
        const id = s.studentId || s.id || '';
        if (!id) return;
        suggestions[id] = {
          paps: paps.map[id],
          papsNoGender: noGender.has(id),
          volunteer: volunteerSuggestionFor(buildIdentity(s, academicYear), volunteerEntries, {
            deadline,
            minGrade: rules.volunteer.minGrade ?? 3,
          }),
        };
      });
      setState({ loading: false, loadedAt: new Date().toISOString(), error: null, suggestions });
    } catch (err) {
      console.error('[useAssessmentSources] load failed:', err);
      setState((s) => ({ ...s, loading: false, error: '시스템 자료를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' }));
    }
  }, [students, academicYear, deadline, rules]);

  // 학생 자치 임원 이력 — 학기 문서가 몇 개뿐이라 늘 구독한다
  const [councilTerms, setCouncilTerms] = useState<CouncilTerm[]>([]);
  useEffect(() => onStudentCouncilTermsUpdate(setCouncilTerms), []);
  const officerMap = useMemo(() => officerCountsByStudent(councilTerms), [councilTerms]);

  // 베트남어 레벨은 읽을 자료가 없어(그룹 문서는 이미 있음) 대응표가 바뀌면 바로 다시 계산한다
  const groupLevels = rules.evaluation.vietGroupLevels;
  const suggestions = useMemo(() => {
    const out: Record<string, StudentSourceSuggestion> = {};
    students.forEach((s) => {
      const id = s.studentId || s.id || '';
      if (!id) return;
      out[id] = { ...state.suggestions[id], vietLevel: vietLevelFor(id, vietGroups, groupLevels || {}), officer: officerMap[id] };
    });
    return out;
  }, [students, state.suggestions, vietGroups, groupLevels, officerMap]);

  return { ...state, suggestions, load };
}
