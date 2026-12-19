'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { GraduationCap, Loader2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import {
  createStaffDevGroup,
  currentSchoolYear,
  joinStaffDevGroup,
  subscribeStaffDevGroups,
  updateStaffDevGroup,
} from '@/lib/services/staffDevelopmentService';
import type { StaffDevGroup, StaffDevGroupInput, StaffDevKind } from '@/lib/types/staffDevelopment';
import { GroupDetailDialog } from '@/components/teacher/development/GroupDetailDialog';
import { GroupFormDialog } from '@/components/teacher/development/GroupFormDialog';
import { GroupList } from '@/components/teacher/development/GroupList';
import { MyDevelopmentSummary } from '@/components/teacher/development/MyDevelopmentSummary';
import { KIND_META } from '@/components/teacher/development/constants';

type TabKey = StaffDevKind | 'mine';
const TABS: TabKey[] = ['training', 'club', 'research', 'mine'];
const TAB_LABEL: Record<TabKey, string> = { training: '연수', club: '동아리', research: '연구회', mine: '나의 이력' };

/** 교원 서비스 > 연수/자기계발 : 교직원 연수 · 교직원 동아리 · 연구회 조직과 활동 관리 */
function DevelopmentContent() {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryId = searchParams.get('id');
  const queryTab = searchParams.get('tab') as TabKey | null;

  const thisYear = currentSchoolYear();
  const [schoolYear, setSchoolYear] = useState(thisYear);
  const [tab, setTab] = useState<TabKey>(queryTab && TABS.includes(queryTab) ? queryTab : 'training');
  const [groups, setGroups] = useState<StaffDevGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailId, setDetailId] = useState<string | null>(queryId);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffDevGroup | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const myEmail = (profile?.email || user?.email || '').toLowerCase();
  const me = useMemo(
    () => ({
      email: myEmail,
      name: profile?.name || user?.displayName || myEmail,
      dept: String((profile as any)?.dept || (profile as any)?.department || '') || undefined,
      isAdmin: !!profile?.isAdmin,
    }),
    [myEmail, profile, user?.displayName]
  );

  useEffect(() => {
    if (!myEmail) return;
    setLoading(true);
    return subscribeStaffDevGroups(
      schoolYear,
      (list) => {
        setGroups(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
        toast({ variant: 'destructive', title: '목록을 불러오지 못했습니다', description: '새로고침 후 다시 시도해 주세요.' });
      }
    );
  }, [schoolYear, myEmail, toast]);

  // ?id= 로 들어온 경우(메신저 바로가기) 해당 모임의 탭으로 이동
  useEffect(() => {
    if (!queryId) return;
    const g = groups.find((x) => x.id === queryId);
    if (g) setTab(g.kind);
  }, [queryId, groups]);

  const detailGroup = useMemo(() => groups.find((g) => g.id === detailId) || null, [groups, detailId]);

  const openDetail = (g: StaffDevGroup | null) => {
    setDetailId(g?.id || null);
    if (!g && queryId) router.replace('/teacher/development');
  };

  const handleJoin = async (g: StaffDevGroup) => {
    setJoiningId(g.id);
    try {
      await joinStaffDevGroup(g.id, me);
      toast({ title: '참여 신청이 완료되었습니다.', description: g.title });
    } catch (e) {
      toast({ variant: 'destructive', title: '참여하지 못했습니다', description: e instanceof Error ? e.message : '잠시 후 다시 시도해 주세요.' });
    } finally {
      setJoiningId(null);
    }
  };

  const handleSubmit = async (input: StaffDevGroupInput) => {
    try {
      if (editing) {
        await updateStaffDevGroup(editing.id, input);
        toast({ title: '수정했습니다.' });
      } else {
        const id = await createStaffDevGroup(input, me);
        toast({ title: `${KIND_META[input.kind].label}을(를) 만들었습니다.`, description: '회원 추가와 활동 기록은 상세 화면에서 할 수 있습니다.' });
        if (input.schoolYear === schoolYear) setDetailId(id);
      }
    } catch (e) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: e instanceof Error ? e.message : '잠시 후 다시 시도해 주세요.' });
      throw e;
    }
  };

  if (!myEmail) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const yearOptions = [thisYear + 1, thisYear, thisYear - 1, thisYear - 2];

  return (
    <div className="flex-1 w-full h-full min-h-0 overflow-y-auto overscroll-contain">
      <div className="w-full max-w-6xl mx-auto overflow-x-hidden px-3 sm:px-6 py-4 space-y-4 pb-28 sm:pb-32">
        <div className="flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
          <div className="shrink-0 rounded-xl bg-primary p-2 text-primary-foreground">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black tracking-tight text-slate-900 sm:text-xl">연수/자기계발</h1>
            <p className="mt-0.5 break-keep text-xs text-slate-600">
              교직원 연수 · 교직원 동아리 · 연구회를 만들고 회원과 활동 기록을 관리합니다.
            </p>
          </div>
          <Select value={String(schoolYear)} onValueChange={(v) => setSchoolYear(Number(v))}>
            <SelectTrigger className="h-11 w-[92px] shrink-0 bg-background sm:w-[120px] [&_svg]:hidden sm:[&_svg]:block" aria-label="학년도">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}학년도
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} className="flex flex-col gap-4">
          <TabsList className="grid h-11 w-full grid-cols-4 sm:w-[480px]">
            {TABS.map((k) => (
              <TabsTrigger key={k} value={k} className="h-9 px-1 font-bold">
                {TAB_LABEL[k]}
              </TabsTrigger>
            ))}
          </TabsList>

          {(['training', 'club', 'research'] as StaffDevKind[]).map((k) => (
            <TabsContent key={k} value={k} className="m-0 data-[state=inactive]:hidden">
              <GroupList
                kind={k}
                groups={groups.filter((g) => g.kind === k)}
                loading={loading}
                myEmail={myEmail}
                joiningId={joiningId}
                canCreate={profile?.role !== '강사'}
                onCreate={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
                onOpen={openDetail}
                onJoin={handleJoin}
              />
            </TabsContent>
          ))}

          <TabsContent value="mine" className="m-0 data-[state=inactive]:hidden">
            <MyDevelopmentSummary groups={groups} myEmail={myEmail} schoolYear={schoolYear} onOpen={openDetail} />
          </TabsContent>
        </Tabs>
      </div>

      <GroupFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        kind={tab === 'mine' ? 'training' : tab}
        schoolYear={schoolYear}
        editing={editing}
        onSubmit={handleSubmit}
      />

      <GroupDetailDialog
        group={detailGroup}
        onOpenChange={(o) => !o && openDetail(null)}
        me={me}
        onEdit={(g) => {
          setEditing(g);
          setFormOpen(true);
        }}
      />
    </div>
  );
}

export default function TeacherDevelopmentPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <DevelopmentContent />
    </Suspense>
  );
}
