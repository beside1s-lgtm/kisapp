'use client';
import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { getDb } from '@/lib/firebase';
import { useAuth } from '@/hooks/use-auth';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { FileText, LifeBuoy, LogOut, Loader2, Settings, User as UserIcon, PanelLeftClose, PanelLeftOpen, Bell, BellRing, Pin } from 'lucide-react';
import { SettingsModal } from '../settings-modal';
import { ProfileModal } from '../profile-modal';
import { NotificationSettingsModal } from '../notification-settings-modal';
import { subscribePendingApprovals, checkAndScheduleDutyNotification } from '@/lib/services/notificationService';
import { DropdownMenuTriggerItem } from '../ui/dropdown-menu-trigger-item';
import { useSidebar } from './sidebar-context';
import { LanguageSwitcher } from './language-switcher';
import { resolveAssignedCustomDuties } from '@/lib/services/customDutyService';
import { useApprovalActivityBeacon } from '@/hooks/use-approval-activity-beacon';
import { useTranslation } from '@/hooks/use-translation';

export function AppHeader() {
  const { user, profile, logout, profileLoading } = useAuth();
  const { t } = useTranslation();
  const roleLabel = (r?: string) => (r ? t(`ui.role.${r}`, { defaultValue: r }) : '');
  const [orgData, setOrgData] = useState<any>(null);
  const [isSystemManager, setIsSystemManager] = useState(false);
  const { isSidebarOpen, toggleSidebar } = useSidebar();
  const [pendingApprovalCount, setPendingApprovalCount] = useState<number>(0);
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);

  // 결재 화면에서 작업하는 동안 '결재 중' 표시 → KIS 메신저가 결재·업무 알림 팝업을 보류한다
  useApprovalActivityBeacon(user?.email || profile?.email);

  // 미확인/대기 결재문서 실시간 구독 및 작업표시줄 배지/알림 연동
  useEffect(() => {
    if (!profile?.email) return;
    const unsub = subscribePendingApprovals(profile.email, profile.name, (count) => {
      setPendingApprovalCount(count);
    });
    return () => unsub();
  }, [profile?.email, profile?.name]);

  // 등교지도 근무일 전일 오전 11:40 사전 알림 스케줄링
  useEffect(() => {
    if (!profile?.email || !profile?.name) return;
    let cleanup: (() => void) | undefined;
    checkAndScheduleDutyNotification(profile.email, profile.name).then((fn) => {
      cleanup = fn;
    });
    return () => {
      if (cleanup) cleanup();
    };
  }, [profile?.email, profile?.name]);

  useEffect(() => {
    if (!profile?.email) return;
    const fetchOrg = async () => {
      try {
        const docRef = doc(getDb(), 'settings', 'orgStructure');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          setOrgData(data);
          const systemManagers = data.systemManagers || [];
          setIsSystemManager(systemManagers.map((m: string) => m.toLowerCase()).includes(profile.email.toLowerCase()));
        }
      } catch (err) {
        console.error('Error fetching org structure for header:', err);
      }
    };
    fetchOrg();
  }, [profile?.email]);

  // 사용자의 소속(학년/반 담임, 부서 등) 및 담당 업무를 파싱하는 헬퍼 함수
  const getUserInfoDetails = () => {
    if (!profile?.email || !orgData) return { belongs: t('ui.header.no_affiliation'), managers: t('ui.header.general_staff') };
    const emailLower = profile.email.toLowerCase();
    
    const belongsList: string[] = [];
    const managerList: string[] = [];

    // 1. 소속 정보 파싱 (담임, 부서, 보직 등)
    if (orgData.principal?.toLowerCase() === emailLower) belongsList.push(t('ui.role.교장'));
    if (orgData.vicePrincipal?.toLowerCase() === emailLower) belongsList.push(t('ui.role.교감'));

    if (orgData.gradeHeads) {
      for (const [grade, headEmail] of Object.entries(orgData.gradeHeads)) {
        if ((headEmail as string)?.toLowerCase() === emailLower) {
          belongsList.push(t('ui.header.grade_head', { grade }));
        }
      }
    }

    if (orgData.homerooms) {
      for (const [gradeClass, teacherEmail] of Object.entries(orgData.homerooms)) {
        if ((teacherEmail as string)?.toLowerCase() === emailLower) {
          belongsList.push(t('ui.header.homeroom_of', { cls: gradeClass }));
        }
      }
    }

    if (orgData.departments) {
      for (const dept of orgData.departments) {
        if (dept.headEmail?.toLowerCase() === emailLower) {
          belongsList.push(`${dept.name} (${t('ui.header.dept_head')})`);
        }
        if (dept.memberEmails?.some((m: string) => m?.toLowerCase() === emailLower)) {
          belongsList.push(`${dept.name} (${t('ui.header.dept_member')})`);
        }
      }
    }

    // 2. 업무 담당 정보 파싱 (방과후학교, 스쿨버스, 시스템 등)
    if (orgData.systemManagers?.map((m: string) => m.toLowerCase()).includes(emailLower)) {
      managerList.push(t('ui.header.duty_system'));
    }
    if (orgData.afterschoolManagers?.map((m: string) => m.toLowerCase()).includes(emailLower)) {
      managerList.push(t('ui.header.duty_afterschool'));
    }
    if (orgData.busManagers?.map((m: string) => m.toLowerCase()).includes(emailLower)) {
      managerList.push(t('ui.header.duty_bus'));
    }

    const customDuties = resolveAssignedCustomDuties(profile.email, orgData, profile);
    customDuties.forEach((cd) => {
      if (!managerList.includes(cd.dutyName)) {
        managerList.push(cd.dutyName);
      }
    });

    return {
      belongs: belongsList.length > 0 ? belongsList.join(', ') : (profile.dept || t('ui.header.unassigned_affiliation')),
      managers: managerList.length > 0 ? managerList.join(', ') : t('ui.header.no_duty')
    };
  };

  const info = getUserInfoDetails();

  return (
    <>
      <header className="flex h-14 sm:h-16 items-center justify-between border-b border-border/80 border-t-2 border-t-primary bg-card px-2.5 sm:px-4 lg:px-6 w-full max-w-full overflow-hidden min-w-0 shadow-2xs">
        {/* 좌측: 로고 및 사이드바 토글 버튼 (절대 찌그러지거나 우측 요소와 겹치지 않도록 shrink-0) */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <Link 
            href={profile?.role === '강사' ? "/teacher/afterschool" : "/inbox"} 
            className="hidden sm:flex items-center gap-2 sm:gap-4 cursor-pointer hover:opacity-80 transition-opacity shrink-0"
          >
            <div className="bg-primary p-1.5 sm:p-2 rounded-lg text-primary-foreground shadow-xs shadow-primary/20">
              <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <h1 className="font-headline text-sm sm:text-lg font-bold tracking-tight text-foreground uppercase hidden sm:block whitespace-nowrap">
              KSHCM ADMIN
            </h1>
          </Link>
          {profile?.role !== '담당' && (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              title={isSidebarOpen ? t('ui.header.hide_sidebar') : t('ui.header.show_sidebar')}
              className="hidden lg:flex h-9 w-9 text-slate-600 hover:bg-muted shrink-0"
            >
              {isSidebarOpen ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
            </Button>
          )}
        </div>

        {/* 중앙 및 우측: 사용자 정보 및 프로필/액션 영역 */}
        <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1 justify-end">
          {/* 사용자 정보: 15.6인치 화면(1280px~1440px 등)에서 로고와 겹치지 않도록 xl 이상에서만 확장 표시하고 안전하게 축약 */}
          {!profileLoading && profile && (
            <div className="hidden xl:flex items-center gap-3 text-xs sm:text-sm text-slate-500 font-medium min-w-0 max-w-xl truncate mr-2">
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-slate-400 whitespace-nowrap">{t('ui.header.affiliation')}:</span>
                <span className="text-slate-800 font-semibold">{info.belongs}</span>
              </div>
              <span className="text-slate-300 shrink-0">|</span>
              <div className="flex items-center gap-1 min-w-0 truncate">
                <span className="text-slate-400 shrink-0 whitespace-nowrap">{t('ui.header.duties')}:</span>
                <span className="text-primary font-semibold truncate">{info.managers}</span>
              </div>
              <span className="text-slate-300 shrink-0">|</span>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-slate-400 whitespace-nowrap">{t('ui.header.position')}:</span>
                <span className="text-slate-800 font-semibold">{roleLabel(profile.role) || t('ui.header.staff')}</span>
              </div>
            </div>
          )}

          {(profile?.isAdmin || isSystemManager) && <SettingsModal />}

          {/* 알림 종 아이콘 및 미결재 배지 */}
          {user && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsNotifModalOpen(true)}
              className="relative h-9 w-9 text-slate-600 hover:bg-muted shrink-0"
              title={t('ui.header.notif_settings_title')}
            >
              <Bell className="h-5 w-5" />
              {pendingApprovalCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-destructive text-[10px] font-extrabold text-white animate-pulse shadow-xs">
                  {pendingApprovalCount > 99 ? '99+' : pendingApprovalCount}
                </span>
              )}
            </Button>
          )}

          {profileLoading ? (
             <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-10 flex items-center gap-2.5 rounded-full px-2 hover:bg-muted">
                  <Avatar className="h-9 w-9 shrink-0">
                    <AvatarImage src={user?.photoURL || ''} alt={profile?.name || ''} />
                    <AvatarFallback>
                        {profile?.name?.charAt(0).toUpperCase() || <UserIcon />}
                    </AvatarFallback>
                  </Avatar>
                  <div className="hidden md:flex flex-col items-start leading-tight">
                    <span className="text-sm font-semibold text-foreground">{profile?.name || t('ui.header.user')}</span>
                    <span className="text-[11px] text-muted-foreground">{roleLabel(profile?.role) || t('ui.header.no_position')}</span>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="end" forceMount>
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">{profile?.name}</p>
                    <p className="text-xs leading-none text-muted-foreground">
                      {profile?.email}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                
                <ProfileModal>
                  <DropdownMenuTriggerItem>
                    <UserIcon className="mr-2 h-4 w-4" />
                    <span>{t('ui.header.my_profile')}</span>
                  </DropdownMenuTriggerItem>
                </ProfileModal>

                <DropdownMenuItem onSelect={() => setIsNotifModalOpen(true)}>
                  <BellRing className="mr-2 h-4 w-4 text-primary" />
                  <span>{t('ui.header.notif_badge_settings')}</span>
                  {pendingApprovalCount > 0 && (
                    <Badge className="ml-auto bg-destructive text-white text-[10px] h-4 px-1.5 font-bold">
                      {pendingApprovalCount}
                    </Badge>
                  )}
                </DropdownMenuItem>

                <DropdownMenuItem onSelect={() => window.dispatchEvent(new CustomEvent('openSidebarShortcutsModal'))}>
                  <Pin className="mr-2 h-4 w-4 text-primary" />
                  <span>{t('ui.header.sidebar_shortcuts')}</span>
                </DropdownMenuItem>

                <DropdownMenuItem disabled>
                  <LifeBuoy className="mr-2 h-4 w-4" />
                  <span>{t('ui.header.support')}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={logout}>
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>{t('logout.button')}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* 데스크톱 전용: 언어 선택기 및 로그아웃 버튼을 헤더 맨 오른쪽 구석에 전역 고정 */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <LanguageSwitcher />
            {user && (
              <Button
                variant="outline"
                size="sm"
                onClick={logout}
                className="h-8 px-2.5 text-xs text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 font-bold flex items-center gap-1.5 shrink-0 shadow-2xs cursor-pointer"
                title={t('logout.button')}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('logout.button')}</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* 개인 알림 & 작업표시줄 배지 설정 모달 */}
      <NotificationSettingsModal open={isNotifModalOpen} onOpenChange={setIsNotifModalOpen} />
    </>
  );
}
