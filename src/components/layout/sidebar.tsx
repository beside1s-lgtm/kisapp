'use client';

import { Button } from '@/components/ui/button';
import { 
  FileClock, 
  Inbox, 
  ListFilter, 
  Plus, 
  Send, 
  Undo2, 
  Users, 
  CalendarOff, 
  Backpack, 
  Briefcase, 
  Clock, 
  UserPlus, 
  CalendarCheck, 
  BookOpen, 
  Bus, 
  FileText, 
  XCircle, 
  Eye,
  ChevronDown,
  FileSignature,
  GraduationCap,
  Layers,
  Calendar,
  Download,
  Smartphone,
  Activity,
  Stethoscope,
  Users2,
  HeartHandshake,
  ShieldAlert,
  Settings2,
  Pin,
  Sparkles,
  ArrowRightLeft,
  CalendarRange,
  ClipboardCheck,
  Languages,
  Lightbulb,
  UserCheck,
  Award,
  Flag,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useEffect, useState, useMemo } from 'react';
import { 
  getInboxDocuments, 
  getPendingDocuments, 
  getMyTeacherDocuments, 
  getParentServiceDocuments 
} from '@/lib/services/documentService';
import { onAfterschoolCoursesUpdate, onOrgStructureUpdate } from '@/lib/services/settingsService';
import { 
  checkPeAccessPermission, 
  checkHealthAccessPermission, 
  checkHomeroomAccessPermission, 
  checkSafetyAccessPermission, 
  checkKoreanSchoolAccessPermission,
  checkHandoverAdminPermission,
  checkGraduationAccessPermission,
  checkAfterschoolAccessPermission,
  checkBusAccessPermission,
  checkVolunteerAccessPermission,
  checkAdmissionsAccessPermission,
  checkScholarshipAccessPermission,
  checkStudentCouncilAccessPermission,
} from '@/lib/services/permissionService';
import { useKoreanSchoolMembership } from '@/hooks/use-korean-school';
import { KOREAN_SCHOOL_INSTRUCTOR_ROLE } from '@/lib/korean-school/constants';
import type { Course } from '@/lib/afterschool/types';
import type { OrgStructure } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Card } from '../ui/card';
import { useSidebar } from './sidebar-context';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { SidebarShortcutsModal } from '@/components/sidebar-shortcuts-modal';
import { SidebarFeatureSearch } from '@/components/layout/feature-search';
import {
  ALL_SHORTCUT_ITEMS,
  getSavedShortcutIds,
  ShortcutItem
} from '@/lib/sidebarShortcuts';
import {
  resolveAssignedCustomDuties,
  onAllCustomDutyWorkspacesUpdate,
  getCustomDutyHref,
} from '@/lib/services/customDutyService';
import type { CustomDutyWorkspace } from '@/lib/types/customDuty';
import { useTranslation } from '@/hooks/use-translation';

type NavItemProps = {
  href: string;
  label: string;
  icon: React.ReactNode;
  count?: number;
  isSubItem?: boolean;
  badgeColor?: string;
};

const NavItem = ({ href, label, icon, count, isSubItem = false, badgeColor = "bg-destructive text-destructive-foreground" }: NavItemProps) => {
  const pathname = usePathname();
  const isActive = pathname === href;

  return (
    <Link
      href={href}
      className={cn(
        'flex items-center justify-between rounded-lg font-medium transition-all text-sm group',
        isSubItem ? 'py-2 px-2.5 text-xs sm:text-sm pl-3' : 'p-2.5',
        isActive
          ? 'bg-primary/10 text-primary font-bold shadow-xs'
          : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={cn(
          "transition-colors shrink-0", 
          isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
        )}>
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </div>
      {count != null && count > 0 && (
        <span className={cn(
          "text-[11px] font-black px-1.5 py-0.5 min-w-5 h-5 flex items-center justify-center rounded-full shrink-0 shadow-xs animate-pulse",
          badgeColor
        )}>
          {count}
        </span>
      )}
    </Link>
  );
};

interface DropdownSectionProps {
  id: string;
  title: string;
  icon: React.ReactNode;
  badge?: number;
  showNewBadge?: boolean;
  isOpen: boolean;
  onToggle: () => void;
  hasActiveChild: boolean;
  children: React.ReactNode;
}

const DropdownSection = ({
  title,
  icon,
  badge,
  showNewBadge,
  isOpen,
  onToggle,
  hasActiveChild,
  children,
}: DropdownSectionProps) => {
  return (
    <Collapsible open={isOpen} onOpenChange={onToggle} className="w-full">
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex items-center justify-between w-full p-2.5 rounded-lg text-sm font-semibold transition-all select-none',
            hasActiveChild 
              ? 'text-primary bg-primary/5 hover:bg-primary/10' 
              : 'text-foreground/80 hover:bg-muted/70 hover:text-foreground'
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={cn(
              "shrink-0",
              hasActiveChild ? "text-primary" : "text-muted-foreground"
            )}>
              {icon}
            </span>
            <span className="font-bold text-sm truncate">{title}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {/* 드롭다운이 닫혀 있을 때 빨간색 동그라미 안의 'N' 배지 표시 */}
            {!isOpen && showNewBadge && (
              <span className="w-5 h-5 rounded-full bg-[#c30d23] text-white font-black text-[11px] flex items-center justify-center shadow-xs animate-pulse">
                N
              </span>
            )}
            {!isOpen && !showNewBadge && badge != null && badge > 0 && (
              <span className="bg-destructive text-destructive-foreground text-[10px] font-black px-1.5 py-0.5 rounded-full">
                {badge}
              </span>
            )}
            <ChevronDown
              size={16}
              className={cn(
                'text-muted-foreground transition-transform duration-200 ease-in-out',
                isOpen && 'rotate-180 text-foreground'
              )}
            />
          </div>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="data-[state=open]:animate-accordion-down data-[state=closed]:animate-accordion-up overflow-hidden">
        <div className="pl-3.5 pr-1 py-1 my-0.5 ml-2.5 border-l-2 border-border/60 space-y-0.5">
          {children}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};

export default function AppSidebar() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const { user, profile, isParent } = useAuth();
  const isInstructor = profile?.role === '강사';
  
  // 카운트 상태들
  const [inboxCount, setInboxCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [teacherDutyCount, setTeacherDutyCount] = useState(0);
  const [parentAbsenceCount, setParentAbsenceCount] = useState(0);
  const [parentFieldTripCount, setParentFieldTripCount] = useState(0);
  
  // N 배지 확인 여부 관리 (드롭다운 열면 지워짐)
  const [hasApprovalNew, setHasApprovalNew] = useState(false);
  const [hasTeacherNew, setHasTeacherNew] = useState(false);

  // 방과후 강좌 목록 & 본인 강좌 상태
  const [myAfterschoolCourses, setMyAfterschoolCourses] = useState<Course[]>([]);
  // 조직도 및 담당 업무 상태
  const [orgStructure, setOrgStructure] = useState<Partial<OrgStructure> | null>(null);

  useEffect(() => {
    if (!user || isParent) return;
    const unsubOrg = onOrgStructureUpdate((org) => setOrgStructure(org));
    return () => unsubOrg();
  }, [user, isParent]);

  // 학교 체육 & 학생 건강 업무 접근 권한 판별
  const canAccessPe = useMemo(() => {
    return checkPeAccessPermission(user?.email, profile, orgStructure);
  }, [user?.email, profile, orgStructure]);

  const canAccessHealth = useMemo(() => {
    return checkHealthAccessPermission(user?.email, profile, orgStructure);
  }, [user?.email, profile, orgStructure]);

  const canAccessSafety = useMemo(() => {
    return checkSafetyAccessPermission(user?.email, profile, orgStructure);
  }, [user?.email, profile, orgStructure]);

  // 한글학교: 담당자 권한 또는 운영 학기 학급 담임 배정
  const isKoreanSchoolInstructor = profile?.role === KOREAN_SCHOOL_INSTRUCTOR_ROLE;
  const koreanSchoolMembership = useKoreanSchoolMembership(user?.email, !!user && !isParent && !isInstructor && !isKoreanSchoolInstructor);
  const canAccessKoreanSchool = useMemo(() => {
    return checkKoreanSchoolAccessPermission(user?.email, profile, orgStructure) || koreanSchoolMembership.isTeacher;
  }, [user?.email, profile, orgStructure, koreanSchoolMembership.isTeacher]);

  // 학년 말 인수인계 총괄 업무 담당자 권한 (담당자, 교무부장, 관리자 전용)
  const canAccessHandover = useMemo(() => {
    return checkHandoverAdminPermission(profile, orgStructure).canAccess;
  }, [profile, orgStructure]);

  // 졸업 업무 담당자 권한 (졸업 담당자, 6학년 부장/담임, 교무부장/교감/교장, 관리자)
  const canAccessGraduation = useMemo(() => {
    return checkGraduationAccessPermission(profile, orgStructure).canAccess;
  }, [profile, orgStructure]);

  // 담임 업무 바로가기 노출 조건: 학급 담임, 학생출결 담당자, 시스템 설정 담당자만 노출
  const canAccessHomeroom = useMemo(() => {
    if (!user?.email || isParent) return false;
    const { canAccess } = checkHomeroomAccessPermission(user.email, profile, orgStructure);
    return canAccess;
  }, [user?.email, isParent, profile, orgStructure]);

  // 학생출결/전출 업무: 학생출결·학적 담당자 또는 시스템 설정 담당자 (담임 단독은 제외)
  const canAccessStudentRecords = useMemo(() => {
    if (!user?.email || isParent) return false;
    return checkHomeroomAccessPermission(user.email, profile, orgStructure).canAccessAllClasses;
  }, [user?.email, isParent, profile, orgStructure]);

  // 통합 학생 계정 관리 바로가기 표출 조건: isAdmin 또는 systemManagers 등록자 전용
  const canAccessStudentAdmin = useMemo(() => {
    if (!user?.email || isParent) return false;
    if (profile?.isAdmin) return true;
    const emailLower = user.email.trim().toLowerCase();
    if (orgStructure?.systemManagers?.some((m) => m.toLowerCase() === emailLower)) return true;
    return false;
  }, [user?.email, isParent, profile, orgStructure]);

  // 방과후학교 접근 권한 판별
  const canAccessAfterschool = useMemo(() => {
    if (!user?.email || isParent) return false;
    return checkAfterschoolAccessPermission(user.email, profile, orgStructure, myAfterschoolCourses.length);
  }, [user?.email, isParent, profile, orgStructure, myAfterschoolCourses.length]);

  // 스쿨버스 접근 권한 판별
  const canAccessBus = useMemo(() => {
    if (!user?.email || isParent) return false;
    return checkBusAccessPermission(user.email, profile, orgStructure);
  }, [user?.email, isParent, profile, orgStructure]);

  // 학생 봉사활동 접근 권한 판별
  const canAccessVolunteer = useMemo(() => {
    if (!user?.email || isParent) return false;
    return checkVolunteerAccessPermission(user.email, profile, orgStructure);
  }, [user?.email, isParent, profile, orgStructure]);

  // 신입생 인터뷰 접근 권한 판별
  const canAccessAdmissions = useMemo(() => {
    if (!user?.email || isParent) return false;
    return checkAdmissionsAccessPermission(user.email, profile, orgStructure);
  }, [user?.email, isParent, profile, orgStructure]);

  // 학생 자치(전교어린이회) 접근 권한 판별
  const canAccessStudentCouncil = useMemo(() => {
    if (!user?.email || isParent) return false;
    return checkStudentCouncilAccessPermission(user.email, profile, orgStructure);
  }, [user?.email, isParent, profile, orgStructure]);

  // 장학금 관리 접근 권한 판별
  const canAccessScholarship = useMemo(() => {
    if (!user?.email || isParent) return false;
    return checkScholarshipAccessPermission(user.email, profile, orgStructure);
  }, [user?.email, isParent, profile, orgStructure]);

  const [customWorkspacesMap, setCustomWorkspacesMap] = useState<Record<string, CustomDutyWorkspace>>({});
  useEffect(() => {
    if (!user || isParent) return;
    const unsub = onAllCustomDutyWorkspacesUpdate((map) => setCustomWorkspacesMap(map));
    return () => unsub();
  }, [user, isParent]);

  const myCustomDuties = useMemo(() => {
    if (!user?.email || isParent) return [];
    return resolveAssignedCustomDuties(user.email, orgStructure, profile);
  }, [user?.email, isParent, orgStructure, profile]);

  useEffect(() => {
    if (!user || isParent) return;

    const unsub = onAfterschoolCoursesUpdate((allCourses) => {
      const currentTeacherName = (profile?.name || user?.displayName || '').trim();
      const currentTeacherId = user?.uid || '';

      const myCourses = (allCourses || []).filter((course) => {
        if (!course) return false;
        if (course.teacherId && course.teacherId === currentTeacherId) return true;
        if (currentTeacherName) {
          if (course.instructorName === currentTeacherName) return true;
          if (course.teacherName === currentTeacherName) return true;
          if (course.instructor2 === currentTeacherName || course.instructor3 === currentTeacherName || course.instructor4 === currentTeacherName || course.instructor5 === currentTeacherName || course.instructor6 === currentTeacherName) return true;
          if (Array.isArray(course.assistantTeachers) && course.assistantTeachers.includes(currentTeacherName)) return true;
        }
        return false;
      });
      setMyAfterschoolCourses(myCourses);
    });

    return () => unsub();
  }, [user, profile, isParent]);

  // 전용 앱(PWA Standalone 모드) 실행 여부 감지 (앱 실행 중에는 설치 버튼 자동 숨김)
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const checkStandalone = () => {
      const isStandaloneMode = 
        typeof window !== 'undefined' && 
        (window.matchMedia('(display-mode: standalone)').matches || 
         (window.navigator as any).standalone === true ||
          /Electron\//.test(window.navigator.userAgent)); // KIS 메신저(PC)에서 연 웹앱 창도 앱처럼 쓰므로 설치 안내 숨김
      setIsStandalone(isStandaloneMode);
    };

    checkStandalone();

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      setIsStandalone(e.matches);
    };
    mediaQuery.addEventListener?.('change', handleDisplayModeChange);
    return () => mediaQuery.removeEventListener?.('change', handleDisplayModeChange);
  }, []);

  const handleInstallPwa = async () => {
    const globalPrompt = typeof window !== 'undefined' ? (window as any).__deferredPwaPrompt : null;
    if (globalPrompt) {
      globalPrompt.prompt();
      const { outcome } = await globalPrompt.userChoice;
      if (outcome === 'accepted') {
        (window as any).__deferredPwaPrompt = null;
        setIsStandalone(true);
      }
      return;
    }
    // 전역 PWA 이벤트 발송 (가이드 모달 오픈)
    window.dispatchEvent(new CustomEvent('trigger-pwa-install'));
  };

  const { isSidebarOpen } = useSidebar();
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [userShortcutIds, setUserShortcutIds] = useState<string[]>([]);

  // 사용자 바로가기 목록 로드 및 브라우저 이벤트 동기화
  useEffect(() => {
    setUserShortcutIds(getSavedShortcutIds(user?.email));

    const handleShortcutsUpdate = (e: any) => {
      if (e?.detail?.ids) {
        setUserShortcutIds(e.detail.ids);
      } else {
        setUserShortcutIds(getSavedShortcutIds(user?.email));
      }
    };

    const handleOpenModal = () => setIsShortcutsModalOpen(true);

    window.addEventListener('sidebar-shortcuts-updated', handleShortcutsUpdate);
    window.addEventListener('openSidebarShortcutsModal', handleOpenModal);

    return () => {
      window.removeEventListener('sidebar-shortcuts-updated', handleShortcutsUpdate);
      window.removeEventListener('openSidebarShortcutsModal', handleOpenModal);
    };
  }, [user?.email]);

  // 섹션별 열림/닫힘 상태 관리 (기본적으로 닫힘 상태 유지)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    approval: false,
    teacher: false,
    education: false,
    parents: false,
  });

  const toggleSection = (key: string) => {
    setOpenSections((prev) => {
      const nextState = !prev[key];
      // 사용자가 드롭다운을 열어 확인하면 'N' 배지 해제
      if (nextState) {
        if (key === 'approval') setHasApprovalNew(false);
        if (key === 'teacher') setHasTeacherNew(false);
      }
      return {
        ...prev,
        [key]: nextState,
      };
    });
  };

  // 하위 상세 문서함(상신함, 진행문서함 등)에 직접 진입했을 때만 열고, 대시보드(/inbox) 및 일반 진입 시에는 기본 닫힘 유지
  useEffect(() => {
    const isSpecificApprovalSubPath = [
      '/sent',
      '/pending',
      '/circular',
      '/recalled',
      '/rejected',
      '/registry',
      '/attendance-registry',
      '/field-trip-registry',
    ].some((p) => pathname === p || pathname?.startsWith(p + '/'));

    const isSpecificTeacherSubPath = [
      '/teacher/duty',
      '/teacher/overtime',
      '/teacher/substitution',
      '/teacher/disease',
      '/teacher/inspection',
      '/teacher/development',
      '/teacher/handover',
      '/admin/year-transition',
      '/teacher/registry',
    ].some((p) => pathname === p || pathname?.startsWith(p + '/'));

    const isSpecificEducationSubPath = [
      '/teacher/homeroom',
      '/teacher/afterschool',
      '/teacher/bus',
      '/teacher/pe',
      '/teacher/health',
      '/teacher/safety',
      '/teacher/korean-school',
      '/volunteer',
      '/admin/students',
    ].some((p) => pathname === p || pathname?.startsWith(p + '/'));

    if (isSpecificApprovalSubPath) {
      setHasApprovalNew(false);
      setOpenSections((prev) => ({ ...prev, approval: true }));
    }
    if (isSpecificTeacherSubPath) {
      setHasTeacherNew(false);
      setOpenSections((prev) => ({ ...prev, teacher: true }));
    }
    if (isSpecificEducationSubPath) {
      setOpenSections((prev) => ({ ...prev, education: true }));
    }
  }, [pathname]);

  // 대시보드 문서 데이터 실시간 동기화하여 뱃지 수치 반영
  useEffect(() => {
    if (user?.email && user?.uid && !isParent) {
      const fetchCounts = async () => {
        try {
          const [inboxItems, pendingItems, teacherItems, parentItems] = await Promise.all([
            getInboxDocuments(user.email!, profile?.name),
            getPendingDocuments(user.uid, user.email!, profile?.name),
            getMyTeacherDocuments(user.email!),
            getParentServiceDocuments(user.email!, profile?.name),
          ]);

          const inboxLen = inboxItems?.length || 0;
          const pendingLen = pendingItems?.length || 0;
          const teacherLen = teacherItems?.length || 0;
          
          const absenceLen = (parentItems || []).filter(d => d.parentFormData?.type === 'absence').length;
          const tripLen = (parentItems || []).filter(d => d.parentFormData?.type !== 'absence').length;

          setInboxCount(inboxLen);
          setPendingCount(pendingLen);
          setTeacherDutyCount(teacherLen);
          setParentAbsenceCount(absenceLen);
          setParentFieldTripCount(tripLen);

          // 미결재 문서나 대기 문서가 있으면 'N' 배지 활성화 (현재 닫혀있는 경우)
          if (inboxLen > 0 || pendingLen > 0 || absenceLen > 0 || tripLen > 0) {
            setHasApprovalNew(true);
          }
          if (teacherLen > 0) {
            setHasTeacherNew(true);
          }
        } catch {
          setInboxCount(0);
        }
      };

      fetchCounts();
      const interval = setInterval(fetchCounts, 30000);
      return () => clearInterval(interval);
    }
  }, [user, profile, isParent]);

  // 방과후 바로가기 라벨 (본인의 강좌명 8자 제한 + 수업 관리, 강좌가 있는 경우만 노출)
  const afterschoolShortcutLabel = useMemo(() => {
    if (myAfterschoolCourses.length === 0) return null;
    const rawTitle = (myAfterschoolCourses[0].title || t('ui.sidebar.afterschool_default')).trim();
    const shortTitle = rawTitle.length > 8 ? `${rawTitle.slice(0, 8)}...` : rawTitle;
    return t('ui.sidebar.afterschool_class', { title: shortTitle });
  }, [myAfterschoolCourses, t]);

  // 사용자가 선택한 바로가기 항목 필터링 (Hooks 규칙: early return 이전에 선언)
  const selectedShortcutItems = useMemo(() => {
    return ALL_SHORTCUT_ITEMS.filter((item) => userShortcutIds.includes(item.id));
  }, [userShortcutIds]);

  if (!isSidebarOpen) {
    return null;
  }

  // 각 섹션 활성 자식 유무 판별
  const isApprovalActive = [
    '/inbox',
    '/sent',
    '/pending',
    '/circular',
    '/recalled',
    '/rejected',
    '/registry',
    '/attendance-registry',
    '/field-trip-registry',
  ].some((p) => pathname === p || pathname?.startsWith(p + '/'));

  const isTeacherActive = [
    '/teacher/duty',
    '/teacher/overtime',
    '/teacher/substitution',
    '/teacher/disease',
    '/teacher/inspection',
    '/teacher/development',
    '/teacher/handover',
    '/admin/year-transition',
    '/teacher/registry',
  ].some((p) => pathname === p || pathname?.startsWith(p + '/'));

  const isEducationActive = [
    '/teacher/homeroom',
    '/teacher/student-records',
    '/teacher/graduation',
    '/teacher/level-groups',
    '/teacher/afterschool',
    '/teacher/bus',
    '/teacher/pe',
    '/teacher/health',
    '/teacher/safety',
    '/teacher/korean-school',
    '/teacher/admissions',
    '/teacher/scholarship',
    '/teacher/student-council',
    '/volunteer',
    '/admin/students',
  ].some((p) => pathname === p || pathname?.startsWith(p + '/'));

  const isParentsActive = pathname?.startsWith('/parents');

  const getShortcutBadge = (badgeKey?: string) => {
    switch (badgeKey) {
      case 'inbox':
        return inboxCount > 0 ? { count: inboxCount, color: 'bg-red-500 text-white' } : null;
      case 'pending':
        return pendingCount > 0 ? { count: pendingCount, color: 'bg-amber-500 text-white' } : null;
      case 'teacher':
        return teacherDutyCount > 0 ? { count: teacherDutyCount, color: 'bg-emerald-600 text-white' } : null;
      case 'absence':
        return parentAbsenceCount > 0 ? { count: parentAbsenceCount, color: 'bg-purple-600 text-white' } : null;
      case 'trip':
        return parentFieldTripCount > 0 ? { count: parentFieldTripCount, color: 'bg-purple-600 text-white' } : null;
      default:
        return null;
    }
  };

  const renderShortcutIcon = (iconName: string, className = "w-3.5 h-3.5") => {
    switch (iconName) {
      case 'Users2': return <Users2 className={className} />;
      case 'BookOpen': return <BookOpen className={className} />;
      case 'Bus': return <Bus className={className} />;
      case 'Activity': return <Activity className={className} />;
      case 'Stethoscope': return <Stethoscope className={className} />;
      case 'HeartHandshake': return <HeartHandshake className={className} />;
      case 'Users': return <Users className={className} />;
      case 'Plus': return <Plus className={className} />;
      case 'Inbox': return <Inbox className={className} />;
      case 'Send': return <Send className={className} />;
      case 'FileClock': return <FileClock className={className} />;
      case 'Eye': return <Eye className={className} />;
      case 'ListFilter': return <ListFilter className={className} />;
      case 'CalendarCheck': return <CalendarCheck className={className} />;
      case 'FileText': return <FileText className={className} />;
      case 'Briefcase': return <Briefcase className={className} />;
      case 'Clock': return <Clock className={className} />;
      case 'UserPlus': return <UserPlus className={className} />;
      case 'Calendar': return <Calendar className={className} />;
      case 'ClipboardCheck': return <ClipboardCheck className={className} />;
      case 'Languages': return <Languages className={className} />;
      default: return <Sparkles className={className} />;
    }
  };

  // 전자결재 총 대기 합계
  const totalApprovalBadge = inboxCount + pendingCount + parentAbsenceCount + parentFieldTripCount;

  // 한글학교 전용 강사 계정: 한글학교 담임 화면만 사용
  if (isKoreanSchoolInstructor) {
    return (
      <aside className="w-64 space-y-2.5 shrink-0 p-3 h-full max-h-full hidden lg:block overflow-y-auto pb-6 transition-all scrollbar-thin">
        <Card className="p-2 bg-card shadow-xs space-y-1.5 border-border/80">
          <NavItem href="/teacher/korean-school" label={t('ui.sidebar.korean_school')} icon={<Languages size={16} />} />
        </Card>
      </aside>
    );
  }

  return (
    <aside className="w-64 space-y-2.5 shrink-0 p-3 h-full max-h-full hidden lg:block overflow-y-auto pb-6 transition-all scrollbar-thin">
      {!isParent && !isInstructor && (
        <Button
          asChild
          size="lg"
          className="w-full font-bold text-base h-11 rounded-xl shadow-md shadow-primary/20 hover:shadow-primary/30 transition-shadow"
        >
          <Link href="/new">
            <Plus className="mr-2 h-5 w-5" />
            {t('ui.sidebar.new_draft')}
          </Link>
        </Button>
      )}

      <Card className="p-2 bg-card shadow-xs space-y-1.5 border-border/80">
        {!isParent ? (
          <>
            {/* 강사가 아닌 경우에만 전자결재 및 교원 서비스 표시 */}
            {!isInstructor && (
              <>
                {/* 1. 전자결재 서비스 드롭다운 */}
                <DropdownSection
                  id="approval"
                  title={t('ui.sidebar.approval_service')}
                  icon={<FileSignature size={18} />}
                  badge={totalApprovalBadge}
                  showNewBadge={hasApprovalNew && !openSections.approval}
                  isOpen={openSections.approval}
                  onToggle={() => toggleSection('approval')}
                  hasActiveChild={isApprovalActive}
                >
                  <NavItem href="/inbox" label={t('ui.feature.inbox')} icon={<Inbox size={16} />} count={inboxCount} isSubItem badgeColor="bg-[#c30d23] text-white" />
                  <NavItem href="/sent" label={t('ui.feature.sent')} icon={<Send size={16} />} isSubItem />
                  <NavItem href="/pending" label={t('ui.feature.pending')} icon={<FileClock size={16} />} count={pendingCount} isSubItem badgeColor="bg-[#cea320] text-white" />
                  <NavItem href="/circular" label={t('ui.feature.circular')} icon={<Eye size={16} />} isSubItem />
                  <NavItem href="/recalled" label={t('ui.feature.recalled')} icon={<Undo2 size={16} />} isSubItem />
                  <NavItem href="/rejected" label={t('ui.feature.rejected')} icon={<XCircle size={16} className="text-[#c30d23]" />} isSubItem />
                  <div className="h-px bg-border/60 my-1"></div>
                  <NavItem href="/registry" label={t('ui.feature.registry')} icon={<ListFilter size={16} />} isSubItem />
                  <NavItem href="/attendance-registry" label={t('ui.feature.absence-registry')} icon={<CalendarCheck size={16} />} count={parentAbsenceCount} isSubItem badgeColor="bg-primary text-primary-foreground" />
                  <NavItem href="/field-trip-registry" label={t('ui.feature.field-trip-registry')} icon={<FileText size={16} />} count={parentFieldTripCount} isSubItem badgeColor="bg-primary text-primary-foreground" />
                  {canAccessVolunteer && (
                    <NavItem href="/volunteer?tab=registry" label={t('ui.feature.volunteer-registry')} icon={<HeartHandshake size={16} />} isSubItem />
                  )}
                </DropdownSection>

                <div className="h-px bg-border/60 my-1 mx-1"></div>

                {/* 2. 교원 서비스 드롭다운 */}
                <DropdownSection
                  id="teacher"
                  title={t('ui.sidebar.teacher_service')}
                  icon={<GraduationCap size={18} />}
                  badge={teacherDutyCount}
                  showNewBadge={hasTeacherNew && !openSections.teacher}
                  isOpen={openSections.teacher}
                  onToggle={() => toggleSection('teacher')}
                  hasActiveChild={isTeacherActive}
                >
                  <NavItem href="/teacher/duty" label={t('ui.feature.teacher-duty')} icon={<Briefcase size={16} />} count={teacherDutyCount} isSubItem badgeColor="bg-emerald-600 text-white" />
                  <NavItem href="/teacher/overtime" label={t('ui.feature.teacher-overtime')} icon={<Clock size={16} />} isSubItem />
                  <NavItem href="/teacher/substitution" label={t('ui.feature.teacher-substitution')} icon={<UserPlus size={16} />} isSubItem />
                  <NavItem href="/teacher/disease" label={t('ui.feature.teacher-disease')} icon={<Activity size={16} />} isSubItem />
                  <NavItem href="/teacher/inspection" label={t('ui.feature.teacher-inspection')} icon={<ClipboardCheck size={16} />} isSubItem />
                  <NavItem href="/teacher/development" label={t('ui.feature.teacher-development')} icon={<Lightbulb size={16} />} isSubItem />
                  {canAccessHandover && (
                    <NavItem href="/teacher/handover" label={t('ui.feature.teacher-handover')} icon={<ArrowRightLeft size={16} />} isSubItem />
                  )}
                  {canAccessStudentAdmin && (
                    <NavItem href="/admin/year-transition" label={t('ui.sidebar.year_transition')} icon={<CalendarRange size={16} />} isSubItem />
                  )}
                  <NavItem href="/teacher/registry" label={t('ui.feature.teacher-registry')} icon={<ListFilter size={16} />} isSubItem />
                </DropdownSection>

                <div className="h-px bg-border/60 my-1 mx-1"></div>

                {/* 3. 교육활동 드롭다운 */}
                <DropdownSection
                  id="education"
                  title={t('ui.sidebar.education')}
                  icon={<BookOpen size={18} />}
                  isOpen={openSections.education}
                  onToggle={() => toggleSection('education')}
                  hasActiveChild={isEducationActive}
                >
                  {canAccessHomeroom && (
                    <NavItem href="/teacher/homeroom" label={t('ui.sidebar.homeroom')} icon={<Users2 size={16} />} isSubItem />
                  )}
                  {canAccessStudentRecords && (
                    <NavItem href="/teacher/student-records" label={t('ui.sidebar.student_records')} icon={<ClipboardCheck size={16} />} isSubItem />
                  )}
                  {canAccessGraduation && (
                    <NavItem href="/teacher/graduation" label={t('ui.sidebar.graduation')} icon={<GraduationCap size={16} />} isSubItem />
                  )}
                  {/* 수준별 수업 그룹: 교직원 누구나 조회 (편집 권한은 화면에서 판정) */}
                  {!isInstructor && profile?.role !== '담당' && (
                    <NavItem href="/teacher/level-groups" label={t('ui.sidebar.level_groups')} icon={<Layers size={16} />} isSubItem />
                  )}
                  {canAccessAfterschool && (
                    <NavItem 
                      href={myAfterschoolCourses[0]?.id ? `/teacher/afterschool?courseId=${myAfterschoolCourses[0].id}` : '/teacher/afterschool'} 
                      label={afterschoolShortcutLabel || t('ui.feature.afterschool')} 
                      icon={<BookOpen size={16} />} 
                      isSubItem 
                    />
                  )}
                  {canAccessBus && (
                    <NavItem href="/teacher/bus" label={t('ui.feature.bus')} icon={<Bus size={16} />} isSubItem />
                  )}
                  {canAccessPe && (
                    <NavItem href="/teacher/pe" label={t('ui.feature.pe')} icon={<Activity size={16} />} isSubItem />
                  )}
                  {canAccessHealth && (
                    <NavItem href="/teacher/health" label={t('ui.feature.health')} icon={<Stethoscope size={16} />} isSubItem />
                  )}
                  {canAccessSafety && (
                    <NavItem href="/teacher/safety" label={t('ui.feature.safety')} icon={<ShieldAlert size={16} />} isSubItem />
                  )}
                  {canAccessKoreanSchool && (
                    <NavItem href="/teacher/korean-school" label={t('ui.sidebar.korean_school')} icon={<Languages size={16} />} isSubItem />
                  )}
                  {canAccessAdmissions && (
                    <NavItem href="/teacher/admissions" label={t('ui.sidebar.admissions')} icon={<UserCheck size={16} />} isSubItem />
                  )}
                  {canAccessScholarship && (
                    <NavItem href="/teacher/scholarship" label={t('ui.sidebar.scholarship')} icon={<Award size={16} />} isSubItem />
                  )}
                  {canAccessStudentCouncil && (
                    <NavItem href="/teacher/student-council" label={t('ui.sidebar.student_council')} icon={<Flag size={16} />} isSubItem />
                  )}
                  {canAccessVolunteer && (
                    <NavItem href="/volunteer" label={t('ui.feature.volunteer')} icon={<HeartHandshake size={16} />} isSubItem />
                  )}
                  {canAccessStudentAdmin && (
                    <NavItem href="/admin/students" label={t('ui.feature.students')} icon={<Users size={16} />} isSubItem />
                  )}
                  {myCustomDuties.map((cd) => {
                    const ws = customWorkspacesMap[cd.workspaceId];
                    const href = getCustomDutyHref(cd.dutyName, ws?.upgradedRoute);
                    return (
                      <NavItem
                        key={cd.workspaceId}
                        href={href}
                        label={cd.dutyName}
                        icon={<FileText size={16} />}
                        isSubItem
                      />
                    );
                  })}
                </DropdownSection>

                <div className="h-px bg-border/60 my-1 mx-1"></div>
              </>
            )}

            {/* 4. 바로가기 (개인설정 연동) */}
            <div className="pt-1.5 pb-1">
              <div className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider px-2.5 mb-1.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Pin size={12} className="text-primary rotate-45" />
                  <span>{isInstructor ? t('ui.sidebar.my_shortcuts') : t('ui.sidebar.shortcuts')}</span>
                </div>
                {!isInstructor && (
                  <button
                    type="button"
                    onClick={() => setIsShortcutsModalOpen(true)}
                    className="text-[10px] text-muted-foreground hover:text-primary flex items-center gap-0.5 px-1.5 py-0.5 rounded-md hover:bg-muted font-bold transition-colors cursor-pointer"
                    title={t('ui.sidebar.shortcut_settings_title')}
                  >
                    <Settings2 size={11} />
                    <span>{t('ui.sidebar.settings')}</span>
                  </button>
                )}
              </div>

              <div className="space-y-1">
                {isInstructor ? (
                  <>
                    {/* 강사용: 방과후 출석부 관리 바로가기 */}
                    <Link
                      href={myAfterschoolCourses[0]?.id ? `/teacher/afterschool?courseId=${myAfterschoolCourses[0].id}` : '/teacher/afterschool'}
                      className={cn(
                        "flex items-center justify-between p-2 rounded-xl text-xs font-bold transition-all group",
                        pathname?.startsWith('/teacher/afterschool')
                          ? "bg-teal-500/15 text-teal-800 font-black shadow-xs"
                          : "text-slate-700 hover:bg-teal-50 hover:text-teal-800"
                      )}
                      title={t('ui.sidebar.afterschool_attendance_title')}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="p-1 rounded-lg bg-teal-500/10 text-teal-600 group-hover:bg-teal-600 group-hover:text-white transition-colors">
                          <BookOpen size={14} />
                        </div>
                        <span className="truncate">{afterschoolShortcutLabel || t('ui.sidebar.afterschool_attendance')}</span>
                      </div>
                      <span className="text-[10px] text-teal-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                        →
                      </span>
                    </Link>

                    {/* 강사용: 스쿨버스 탑승 관리 바로가기 */}
                    <Link
                      href="/teacher/bus"
                      className={cn(
                        "flex items-center justify-between p-2 rounded-xl text-xs font-bold transition-all group",
                        pathname?.startsWith('/teacher/bus')
                          ? "bg-blue-500/15 text-blue-800 font-black shadow-xs"
                          : "text-slate-700 hover:bg-blue-50 hover:text-blue-800"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="p-1 rounded-lg bg-blue-500/10 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                          <Bus size={14} />
                        </div>
                        <span className="truncate">{t('ui.feature.bus')}</span>
                      </div>
                      <span className="text-[10px] text-blue-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                        →
                      </span>
                    </Link>
                  </>
                ) : (
                  <>
                    {selectedShortcutItems.length === 0 ? (
                      <div className="p-2.5 text-center border border-dashed rounded-xl bg-muted/20">
                        <p className="text-[11px] text-muted-foreground mb-1.5">{t('ui.sidebar.no_shortcuts')}</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setIsShortcutsModalOpen(true)}
                          className="h-7 text-xs font-bold w-full"
                        >
                          <Plus className="w-3 h-3 mr-1" />
                          {t('ui.sidebar.shortcut_setup')}
                        </Button>
                      </div>
                    ) : (
                      selectedShortcutItems.map((item) => {
                        const badge = getShortcutBadge(item.badgeKey);
                        const isActive = item.href ? (pathname === item.href || (item.href !== '/' && pathname?.startsWith(item.href))) : false;

                        if (item.actionType === 'calendar-sync') {
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => window.dispatchEvent(new CustomEvent('openAcademicCalendarSyncModal'))}
                              className="w-full flex items-center justify-between p-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-800 transition-all group select-none text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="p-1 rounded-lg bg-indigo-500/10 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                                  {renderShortcutIcon(item.iconName)}
                                </div>
                                <span className="truncate">{t(`ui.feature.${item.id}`, { defaultValue: item.label })}</span>
                              </div>
                              <span className="text-[10px] text-indigo-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                                {t('ui.sidebar.sync')}
                              </span>
                            </button>
                          );
                        }

                        return (
                          <Link
                            key={item.id}
                            href={item.href || '#'}
                            className={cn(
                              "flex items-center justify-between p-2 rounded-xl text-xs font-bold transition-all group",
                              isActive
                                ? "bg-primary/10 text-primary font-black shadow-xs"
                                : "text-slate-700 hover:bg-muted/70 hover:text-foreground"
                            )}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className={cn(
                                "p-1 rounded-lg transition-colors",
                                isActive ? "bg-primary text-white" : "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white"
                              )}>
                                {renderShortcutIcon(item.iconName)}
                              </div>
                              <span className="truncate">{t(`ui.feature.${item.id}`, { defaultValue: item.label })}</span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {badge && (
                                <span className={cn(
                                  "text-[10px] font-black px-1.5 py-0.5 min-w-4 h-4 flex items-center justify-center rounded-full shrink-0 shadow-xs",
                                  badge.color
                                )}>
                                  {badge.count}
                                </span>
                              )}
                              <span className="text-[10px] text-muted-foreground font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                                →
                              </span>
                            </div>
                          </Link>
                        );
                      })
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        ) : (
          /* 학부모 서비스 드롭다운 */
          <DropdownSection
            id="parents"
            title={t('ui.sidebar.parent_service')}
            icon={<Users size={18} />}
            isOpen={openSections.parents}
            onToggle={() => toggleSection('parents')}
            hasActiveChild={isParentsActive}
          >
            <NavItem href="/parents-absence" label={t('ui.sidebar.parents_absence')} icon={<CalendarOff size={16} />} isSubItem />
            <NavItem href="/parents-fieldtrip" label={t('ui.sidebar.parents_fieldtrip')} icon={<Backpack size={16} />} isSubItem />
            <NavItem href="/parents/volunteer" label={t('ui.sidebar.parents_volunteer')} icon={<HeartHandshake size={16} />} isSubItem />
            <NavItem href="/parents/registry" label={t('ui.sidebar.parents_registry')} icon={<ListFilter size={16} />} isSubItem />
            <NavItem href="/parents/afterschool" label={t('ui.sidebar.afterschool')} icon={<BookOpen size={16} />} isSubItem />
            <NavItem href="/parents/bus" label={t('ui.sidebar.bus')} icon={<Bus size={16} />} isSubItem />
          </DropdownSection>
        )}

        {/* 4. 빠른 도구 (캘린더 동기화 & 전용 앱 설치 - 앱 실행 시 설치 버튼 자동 숨김) */}
        <div className="h-px bg-border/60 my-1 mx-1"></div>
        <div className="pt-1 pb-1">
          <div className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider px-2.5 mb-1">
            <span>{t('ui.sidebar.quick_tools')}</span>
          </div>
          <div className="px-0.5 mb-1.5">
            <SidebarFeatureSearch />
          </div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('openAcademicCalendarSyncModal'))}
              className="w-full flex items-center justify-between p-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-800 transition-all group select-none text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="p-1 rounded-lg bg-indigo-500/10 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                  <Calendar size={14} />
                </div>
                <span className="truncate">{t('ui.sidebar.open_calendar_sync')}</span>
              </div>
              <span className="text-[10px] text-indigo-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                {t('ui.sidebar.sync')}
              </span>
            </button>

            {!isStandalone && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="w-full flex items-center justify-between p-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-amber-50 hover:text-amber-900 transition-all group select-none text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1 rounded-lg bg-amber-500/10 text-amber-600 group-hover:bg-amber-500 group-hover:text-white transition-colors">
                    <Download size={14} />
                  </div>
                  <span className="truncate">{t('ui.sidebar.install_app')}</span>
                </div>
                <span className="text-[9px] bg-amber-100 text-amber-800 font-black px-1.5 py-0.5 rounded-full">
                  {t('ui.sidebar.install')}
                </span>
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* 사이드바 바로가기 개인 설정 모달 */}
      <SidebarShortcutsModal
        open={isShortcutsModalOpen}
        onOpenChange={setIsShortcutsModalOpen}
      />
    </aside>
  );
}

