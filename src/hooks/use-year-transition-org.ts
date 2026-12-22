'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  getFacilitiesLite,
  getRosterRolesLite,
  onOrgDraftUpdate,
  saveOrgDraft,
} from '@/lib/services/yearTransitionService';
import { getRoomLayout, onRoomLayoutUpdate } from '@/lib/services/roomLayoutService';
import type { RoomLayoutDoc } from '@/lib/year-transition/roomLayout';
import type { FacilityLite, OrgDraftDoc, RosterRoleLite } from '@/lib/year-transition/types';
import type { OrgStructure } from '@/lib/types';

/** 학년도 전환 준비 — 조직도 초안 + 업무분장표·시설 연결 데이터 */
export function useYearTransitionOrg(sourceYear: number | null, targetYear: number | null, userEmail: string) {
  const [orgDraft, setOrgDraft] = useState<OrgDraftDoc | null>(null);
  const [orgDraftLoaded, setOrgDraftLoaded] = useState(false);
  const [roster, setRoster] = useState<{ exists: boolean; roles: RosterRoleLite[]; updatedAt?: string } | null>(null);
  const [facilities, setFacilities] = useState<FacilityLite[] | null>(null);

  // 차년도 교실 배치 (prevRooms: 지난 전환 때 정한 배치 = 올해 배치의 시작값)
  const [roomLayout, setRoomLayout] = useState<RoomLayoutDoc | null>(null);
  const [roomLayoutState, setRoomLayoutState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [prevRooms, setPrevRooms] = useState<RoomLayoutDoc['next'] | null>(null);
  useEffect(() => {
    if (!sourceYear || !targetYear) return;
    let unsub = () => {};
    let alive = true;
    getRoomLayout(sourceYear)
      .then((prev) => {
        if (!alive) return;
        setPrevRooms(prev?.next || null);
        unsub = onRoomLayoutUpdate(
          targetYear,
          (l) => {
            setRoomLayout(l);
            setRoomLayoutState('ready');
          },
          () => setRoomLayoutState('error'),
        );
      })
      .catch((err) => {
        console.error('[yearTransition] 교실 배치 로드 실패:', err);
        if (alive) setRoomLayoutState('error');
      });
    return () => {
      alive = false;
      unsub();
    };
  }, [sourceYear, targetYear]);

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

  return { orgDraft, orgDraftLoaded, roster, facilities, reloadLinks, saveOrg, roomLayout, roomLayoutState, prevRooms };
}
