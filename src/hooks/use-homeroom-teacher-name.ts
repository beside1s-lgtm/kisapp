'use client';

import { useEffect, useMemo, useState } from 'react';
import { getUserProfileByEmail } from '@/lib/services/userService';
import type { OrgStructure, UserProfile } from '@/lib/types';

const num = (v: string) => String(parseInt(v, 10) || v).trim();

/**
 * 학부모 화면의 자녀 담임 이름. 조직도의 담임 이메일로 그 교사 계정 한 건만 읽는다.
 * (학부모는 전체 계정 목록을 조회하지 않는다)
 */
export function useHomeroomTeacherName(profile: UserProfile | null, org: Partial<OrgStructure> | null): string {
  const teacherEmail = useMemo(() => {
    if (!profile?.studentGrade || !profile?.studentClass) return '';
    const g = num(profile.studentGrade);
    const c = num(profile.studentClass);
    const rooms = org?.homerooms || {};
    const found = rooms[`${g}-${c}`] || rooms[`${profile.studentGrade}-${profile.studentClass}`] ||
      Object.entries(rooms).find(([k]) => {
        const [kg, kc] = k.split('-').map((s) => num(s));
        return kg === g && kc === c;
      })?.[1];
    return (found || '').trim().toLowerCase();
  }, [profile?.studentGrade, profile?.studentClass, org]);

  const [found, setFound] = useState<{ email: string; name: string } | null>(null);
  useEffect(() => {
    if (!teacherEmail) return;
    let alive = true;
    getUserProfileByEmail(teacherEmail).then((u) => {
      if (alive) setFound({ email: teacherEmail, name: u?.name || '' });
    });
    return () => { alive = false; };
  }, [teacherEmail]);

  if (!teacherEmail) return '';
  return (found?.email === teacherEmail && found.name) || teacherEmail.split('@')[0];
}
