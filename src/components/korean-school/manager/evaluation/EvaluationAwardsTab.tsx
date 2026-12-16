'use client';

import { useEffect, useState } from 'react';
import type { KsSender } from '@/lib/korean-school/notify';
import { onKoreanSchoolAttendanceUpdate, onKoreanSchoolAwardsUpdate, onKoreanSchoolEvaluationsUpdate } from '@/lib/services/koreanSchoolClassService';
import type { KoreanSchoolAttendance, KoreanSchoolAward, KoreanSchoolClass, KoreanSchoolEvaluation, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { AwardsCard } from './AwardsCard';
import { EvaluationAreasCard } from './EvaluationAreasCard';
import { EvaluationStatusCard } from './EvaluationStatusCard';

/** 관리자 [평가·수상] 탭: 평가 영역 · 입력 현황 · 수상 */
export function EvaluationAwardsTab({ term, classes, students, me }: { term: KoreanSchoolTerm; classes: KoreanSchoolClass[]; students: KoreanSchoolStudent[]; me: KsSender }) {
  const [evaluations, setEvaluations] = useState<KoreanSchoolEvaluation[]>([]);
  const [attendance, setAttendance] = useState<KoreanSchoolAttendance[]>([]);
  const [awards, setAwards] = useState<KoreanSchoolAward[]>([]);

  useEffect(() => {
    const u1 = onKoreanSchoolEvaluationsUpdate(term.id, setEvaluations);
    const u2 = onKoreanSchoolAttendanceUpdate(term.id, null, setAttendance);
    const u3 = onKoreanSchoolAwardsUpdate(term.id, setAwards);
    return () => { u1(); u2(); u3(); };
  }, [term.id]);

  return (
    <div className="space-y-3">
      <EvaluationAreasCard term={term} />
      <EvaluationStatusCard term={term} classes={classes} students={students} evaluations={evaluations} me={me} />
      <AwardsCard term={term} classes={classes} students={students} attendance={attendance} awards={awards} />
    </div>
  );
}
