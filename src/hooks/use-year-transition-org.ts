'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  getFacilitiesLite,
  getRosterRolesLite,
  onOrgDraftUpdate,
  saveOrgDraft,
} from '@/lib/services/yearTransitionService';
import type { FacilityLite, OrgDraftDoc, RosterRoleLite } from '@/lib/year-transition/types';
import type { OrgStructure } from '@/lib/types';

/** 학년도 전환 준비 — 조직도 초안 + 업무분장표·시설 연결 데이터 */
export function useYearTransitionOrg(sourceYear: number | null, targetYear: number | null, userEmail: string) {
  const [orgDraft, setOrgDraft] = useState<OrgDraftDoc | null>(null);
  const [orgDraftLoaded, setOrgDraftLoaded] = useState(false);
  const [roster, setRoster] = useState<{ exists: boolean; roles: RosterRoleLite[]; updatedAt?: string } | null>(null);
  const [facilities, setFacilities] = useState<FacilityLite[] | null>(null);

  useEffect(() => {
    if (!targetYear) return;
    return onOrgDraftUpdate(targetYear, (d) => {
      setOrgDraft(d);
      setOrgDraftLoaded(true);
    });
  }, [targetYear]);

  const reloadLinks = useCallback(async () => {
    if (!sourceYear) return;
    setRoster(null);
    setFacilities(null);
    const [r, f] = await Promise.allSettled([getRosterRolesLite(sourceYear), getFacilitiesLite()]);
    setRoster(r.status === 'fulfilled' ? r.value : { exists: false, roles: [] });
    setFacilities(f.status === 'fulfilled' ? f.value : []);
    if (r.status === 'rejected') console.error('[yearTransition] 업무분장표 로드 실패:', r.reason);
    if (f.status === 'rejected') console.error('[yearTransition] 시설 로드 실패:', f.reason);
  }, [sourceYear]);

  useEffect(() => {
    reloadLinks();
  }, [reloadLinks]);

  const saveOrg = useCallback(
    async (org: Partial<OrgStructure>, seededFrom?: OrgDraftDoc['seededFrom']) => {
      if (!targetYear) return;
      await saveOrgDraft(targetYear, org, userEmail, seededFrom ?? orgDraft?.seededFrom);
    },
    [targetYear, userEmail, orgDraft?.seededFrom],
  );

  return { orgDraft, orgDraftLoaded, roster, facilities, reloadLinks, saveOrg };
}
