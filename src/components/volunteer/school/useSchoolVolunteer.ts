'use client';

import { useEffect, useState } from 'react';
import { onSchoolRostersUpdate, syncAllConductors, type ConductorSyncResult } from '@/lib/services/schoolVolunteerService';
import { getDocConfig } from '@/lib/services/settingsService';
import { systemAcademicYearOf } from '@/lib/academicYear';
import type { AcademicCalendarConfig } from '@/lib/types';
import type { SchoolRoster } from '@/lib/volunteer/schoolRoster';

/** 교내 봉사 명단 구독 + (담당자·관리자가 들어오면) 버스 차장 명단 맞추기 */
export function useSchoolVolunteer(signedIn: boolean, isManager: boolean) {
  const [rosters, setRosters] = useState<SchoolRoster[] | null>(null);
  const [error, setError] = useState(false);
  const [calendar, setCalendar] = useState<AcademicCalendarConfig | undefined>();
  const [currentYear, setCurrentYear] = useState<number | null>(null);
  const [sync, setSync] = useState<{ result: ConductorSyncResult | null; error: boolean }>({ result: null, error: false });

  useEffect(() => {
    getDocConfig().then((cfg) => {
      setCalendar(cfg.academicCalendar);
      setCurrentYear(systemAcademicYearOf(cfg));
    });
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    return onSchoolRostersUpdate(
      (list) => {
        setRosters(list);
        setError(false);
      },
      () => {
        setRosters([]);
        setError(true);
      }
    );
  }, [signedIn]);

  useEffect(() => {
    if (!isManager) return;
    let alive = true;
    syncAllConductors()
      .then((result) => alive && setSync({ result, error: false }))
      .catch((err) => {
        console.error('[useSchoolVolunteer] conductor sync failed:', err);
        if (alive) setSync({ result: null, error: true });
      });
    return () => {
      alive = false;
    };
  }, [isManager]);

  return { rosters, error, calendar, currentYear, sync };
}
