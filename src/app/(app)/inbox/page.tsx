'use client';

import {
  getInboxDocuments,
  getPendingDocuments,
  getMyTeacherDocuments,
  getParentServiceDocuments,
  getTeacherDutyStats,
  getOvertimeStatsByYear,
} from "@/lib/services/documentService";
import { saveUserProfile, getUsersDirectory } from "@/lib/services/userService";
import {
  getOrgStructure, 
  onAfterschoolCoursesUpdate, 
  onAfterschoolEnrollmentsUpdate, 
  onAfterschoolTimerUpdate,
  onDocConfigUpdate
} from "@/lib/services/settingsService";
import {
  onDepartmentTasksUpdate,
  markDepartmentTaskRead,
  isDepartmentTaskUnreadFor
} from "@/lib/services/departmentTaskService";
import { OPEN_DEPT_TASK_EVENT } from "@/components/tasks/DepartmentTaskRequestWatcher";
import { AssignedTaskRow, isTaskDoneForMe, isRequesterDone, isTaskHiddenFor, TaskHideButton } from "@/components/tasks/AssignedTaskRow";
import { DoneTasksControls } from "@/components/tasks/DoneTasksControls";
import { setDepartmentTasksHidden } from "@/lib/services/departmentTaskService";
import {
  onDepartmentWeeklySchedulesUpdate,
  deleteDepartmentWeeklySchedule,
  onWeeklyProposalsUpdate,
  deleteWeeklyProposal
} from "@/lib/services/departmentWeeklyScheduleService";
import { formatToDateStr, DEFAULT_ACADEMIC_CALENDAR_CONFIG } from "@/lib/services/academicCalendarService";
import { DocumentList } from "@/components/document-list";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { ApprovalDoc, DepartmentTask, DepartmentWeeklySchedule, DepartmentWeeklyProposal, AcademicEvent } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Inbox, Send, Briefcase, Users, Loader2, Clock, BookOpen, Bus, 
  ShieldAlert, Navigation, Calendar, CalendarDays, CalendarPlus, CalendarCheck, ClipboardList, CheckCircle2, 
  Plus, Trash2, CheckSquare, Sparkles, Building2, School, FileUp, 
  FileText, FolderOpen, ArrowRight, ArrowLeft, AlertCircle, CheckCircle, UserCheck, Lock, Eye, MessageSquare,
  SlidersHorizontal, Repeat, BellRing
} from "lucide-react";
import { calculateCurrentRoutineCycle, formatDateToYYYYMMDD } from "@/lib/routineTaskUtils";
import { useEffect, useState, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CreateDepartmentTaskDialog } from "@/components/tasks/create-department-task-dialog";
import { CreateWeeklyScheduleDialog } from "@/components/tasks/create-weekly-schedule-dialog";
import { CreateWeeklyProposalDialog } from "@/components/tasks/create-weekly-proposal-dialog";
import { ReviewWeeklyProposalDialog } from "@/components/tasks/review-weekly-proposal-dialog";
import { SubmitDepartmentTaskDialog } from "@/components/tasks/submit-department-task-dialog";
import { TaskSubmissionsDialog } from "@/components/tasks/task-submissions-dialog";
import { 
  MajorTasksModal, 
  ALL_MAJOR_TASKS, 
  getSavedMajorTaskIds, 
  saveMajorTaskIds,
  MajorTaskDefinition,
  TaskAssignmentContext
} from "@/components/dashboard/major-tasks-modal";
import { checkPeAccessPermission, checkHealthAccessPermission, checkHomeroomAccessPermission, checkSafetyAccessPermission } from "@/lib/services/permissionService";
import { MainLayout } from "@/components/layout/main-layout";
import { WeeklyEducationPlanModal } from "@/components/tasks/weekly-education-plan-modal";
import { MonthlyEducationPlanModal } from "@/components/tasks/monthly-education-plan-modal";
import { ScheduleCalendarSyncModal } from "@/components/tasks/schedule-calendar-sync-modal";
import { 
  generateAssignedTasksIcs, 
  downloadIcsFile, 
  buildAssignedTaskGoogleCalendarUrl, 
  buildGoogleCalendarUrl 
} from "@/lib/services/calendarExportService";
import { OvertimeBarChart } from "@/components/inbox/OvertimeBarChart";
import {
  resolveAssignedCustomDuties,
  onAllCustomDutyWorkspacesUpdate,
  getCustomDutyHref,
} from "@/lib/services/customDutyService";
import type { CustomDutyWorkspace } from "@/lib/types/customDuty";
import { useTranslation } from '@/hooks/use-translation';

export default function InboxPage() {
  const { t } = useTranslation();
    const { user, profile, isParent, updateProfile } = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    
    // 학생/학부모 계정 접근 차단 가드 (학생/학부모는 /parents 포털로 자동 안내)
    useEffect(() => {
        if (profile || user) {
            const isStudentOrParent = isParent || profile?.role === '학부모' || profile?.role === '학생';
            if (isStudentOrParent) {
                router.replace('/parents');
            }
        }
    }, [user, profile, isParent, router]);
    
    const [inboxDocs, setInboxDocs] = useState<ApprovalDoc[]>([]);
    const [pendingDocs, setPendingDocs] = useState<ApprovalDoc[]>([]);
    const [teacherDocs, setTeacherDocs] = useState<ApprovalDoc[]>([]);
    const [parentDocs, setParentDocs] = useState<ApprovalDoc[]>([]);
    const [dutyStats, setDutyStats] = useState<any>(null);
    const [overtimeChart, setOvertimeChart] = useState<{ month: string; hours: number }[]>([]);
    
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("inbox");

    // 조직 및 권한 분기용 상태
    const [orgData, setOrgData] = useState<any>(null);
    const [isBusManager, setIsBusManager] = useState(false);
    const [isAfterschoolManager, setIsAfterschoolManager] = useState(false);
    const [isBusDialogOpen, setIsBusDialogOpen] = useState(false);
    const [isAfterschoolDialogOpen, setIsAfterschoolDialogOpen] = useState(false);

    // 부서 및 학년 업무 할당/제출 워크플로우 상태
    const [deptTasks, setDeptTasks] = useState<DepartmentTask[]>([]);
    const [allFaculty, setAllFaculty] = useState<Array<{ email: string; name: string; dept?: string }>>([]);
    const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
    const [submittingTask, setSubmittingTask] = useState<DepartmentTask | null>(null);
    const [viewingSubmissionsTask, setViewingSubmissionsTask] = useState<DepartmentTask | null>(null);
    const [activeTaskSubTab, setActiveTaskSubTab] = useState<'assigned' | 'completed' | 'created'>('assigned');
    // 요청 업무: 진행 중 / 완료(요청자가 확인 완료·마감한 업무)
    const [createdTaskFilter, setCreatedTaskFilter] = useState<'active' | 'done'>('active');
    // 완료 업무 '내 목록에서 숨기기': 숨긴 업무 보기 토글 / 처리 중
    const [showHiddenDone, setShowHiddenDone] = useState(false);
    const [hidingTasks, setHidingTasks] = useState(false);
    const setTasksHidden = async (ids: string[], hidden: boolean) => {
        const me = profile?.email?.toLowerCase() || '';
        if (!me || ids.length === 0) return;
        setHidingTasks(true);
        const res = await setDepartmentTasksHidden(ids, me, hidden);
        setHidingTasks(false);
        if (!res.success) {
            toast({ variant: 'destructive', title: t('p.inbox.1'), description: res.error });
            return;
        }
        toast({
            title: hidden ? t('p.inbox.2', { length: ids.length }) : t('p.inbox.3'),
            description: hidden ? t('p.inbox.4') : undefined,
        });
    };

    // 부서 주간 일정 및 학사 일정 연동 상태
    const [weeklySchedules, setWeeklySchedules] = useState<DepartmentWeeklySchedule[]>([]);
    const [academicEvents, setAcademicEvents] = useState<AcademicEvent[]>([]);
    const [isCreateWeeklyScheduleOpen, setIsCreateWeeklyScheduleOpen] = useState(false);
    const [isWeeklyPlanModalOpen, setIsWeeklyPlanModalOpen] = useState(false);
    const [isMonthlyPlanModalOpen, setIsMonthlyPlanModalOpen] = useState(false);
    const [isScheduleSyncModalOpen, setIsScheduleSyncModalOpen] = useState(false);

    // 부서원 주간 일정 제안 상태
    const [weeklyProposals, setWeeklyProposals] = useState<DepartmentWeeklyProposal[]>([]);
    const [isCreateProposalOpen, setIsCreateProposalOpen] = useState(false);
    const [reviewingProposal, setReviewingProposal] = useState<DepartmentWeeklyProposal | null>(null);

    // 방과후학교 실시간 단계 연동 상태
    const [afterschoolCourses, setAfterschoolCourses] = useState<any[]>([]);
    const [afterschoolEnrollments, setAfterschoolEnrollments] = useState<any[]>([]);
    const [afterschoolTimer, setAfterschoolTimer] = useState<any>(null);

    // 대시보드 주요 업무 바로가기 개인화 설정 상태 (로그인한 사용자의 실제 담당 업무 기반으로 동적 설정)
    const [isMajorTasksModalOpen, setIsMajorTasksModalOpen] = useState(false);
    const [selectedMajorTaskIds, setSelectedMajorTaskIds] = useState<string[]>([]);
    const [customWorkspacesMap, setCustomWorkspacesMap] = useState<Record<string, CustomDutyWorkspace>>({});

    // 0. 커스텀 업무 워크스페이스 상태 실시간 구독
    useEffect(() => {
        const unsub = onAllCustomDutyWorkspacesUpdate((map) => setCustomWorkspacesMap(map));
        return () => unsub();
    }, []);

    // 1. 실시간 부서 업무 구독
    useEffect(() => {
        const unsub = onDepartmentTasksUpdate((tasks) => {
            setDeptTasks(tasks);
        });
        return () => unsub();
    }, []);

    // 1-0. 업무 바로가기 (이메일 링크 /inbox?task=<id>, 오른쪽 하단 '업무 요청' 알림 클릭)
    const [pendingOpenTaskId, setPendingOpenTaskId] = useState<string | null>(null);
    useEffect(() => {
        const param = new URLSearchParams(window.location.search).get('task');
        if (param) setPendingOpenTaskId(param);
        const onOpen = (e: Event) => {
            const id = (e as CustomEvent<{ taskId?: string }>).detail?.taskId;
            setPendingOpenTaskId(id || 'assigned');
        };
        window.addEventListener(OPEN_DEPT_TASK_EVENT, onOpen);
        return () => window.removeEventListener(OPEN_DEPT_TASK_EVENT, onOpen);
    }, []);
    useEffect(() => {
        if (!pendingOpenTaskId || !profile?.email) return;
        const myEmail = profile.email.toLowerCase();
        const clearParam = () => {
            setPendingOpenTaskId(null);
            const url = new URL(window.location.href);
            if (url.searchParams.has('task')) {
                url.searchParams.delete('task');
                window.history.replaceState(null, '', url.pathname + url.search + url.hash);
            }
        };
        if (pendingOpenTaskId === 'assigned') {
            setActiveTaskSubTab('assigned');
            clearParam();
            return;
        }
        if (deptTasks.length === 0) return; // 구독 데이터 도착 대기
        const target = deptTasks.find(t => t.id === pendingOpenTaskId);
        if (!target) {
            toast({ variant: 'destructive', title: t('p.inbox.5'), description: t('p.inbox.6') });
            clearParam();
            return;
        }
        if (target.targetEmails?.some(e => e.toLowerCase() === myEmail)) {
            setActiveTaskSubTab(isTaskDoneForMe(target, myEmail) ? 'completed' : 'assigned');
            setSubmittingTask(target);
        } else if (target.creatorEmail?.toLowerCase() === myEmail || profile?.isAdmin) {
            setActiveTaskSubTab('created');
            setCreatedTaskFilter(isRequesterDone(target) ? 'done' : 'active');
            setViewingSubmissionsTask(target);
        } else {
            toast({ variant: 'destructive', title: t('p.inbox.7'), description: t('p.inbox.8') });
        }
        clearParam();
    }, [pendingOpenTaskId, deptTasks, profile?.email, profile?.isAdmin, toast]);

    // 1-0-1. 수신 교사가 업무 제출 창을 열면 '확인함'으로 기록 → NEW 배지 / 하단 알림 해제
    const markedReadRef = useRef<Set<string>>(new Set());
    useEffect(() => {
        const myEmail = profile?.email?.toLowerCase() || '';
        if (!submittingTask || !myEmail) return;
        if (!isDepartmentTaskUnreadFor(submittingTask, myEmail)) return;
        if (markedReadRef.current.has(submittingTask.id)) return;
        markedReadRef.current.add(submittingTask.id);
        markDepartmentTaskRead(submittingTask.id, myEmail);
    }, [submittingTask, profile?.email]);

    // 1-1. 부서별 주간 일정 및 학사 일정 실시간 구독
    useEffect(() => {
        const unsubSched = onDepartmentWeeklySchedulesUpdate((list) => {
            setWeeklySchedules(list);
        });
        const unsubDoc = onDocConfigUpdate((cfg) => {
            if (cfg.academicCalendar?.events && cfg.academicCalendar.events.length > 0) {
                setAcademicEvents(cfg.academicCalendar.events);
            } else {
                setAcademicEvents(DEFAULT_ACADEMIC_CALENDAR_CONFIG.events || []);
            }
        });
        return () => {
            unsubSched();
            unsubDoc();
        };
    }, []);

    // 1-2. 부서원 주간 일정 제안 실시간 구독
    useEffect(() => {
        const unsub = onWeeklyProposalsUpdate((proposals) => {
            setWeeklyProposals(proposals);
        });
        return () => unsub();
    }, []);

    // 2. 전체 교직원 목록 로드 (학생 및 학부모 계정 제외)
    useEffect(() => {
        getUsersDirectory().then(users => {
            const facultyOnly = users.filter(u => {
                const roleLower = (u.role || '').toLowerCase();
                const isStudent = roleLower.includes('student') || roleLower.includes('학생') || !!u.studentGrade || !!u.studentNumber;
                const isParent = roleLower.includes('parent') || roleLower.includes('학부모') || !!u.parentName || !!u.parentPhone;
                return !isStudent && !isParent && !!u.email && !!u.name;
            });
            setAllFaculty(facultyOnly.map(u => ({ email: u.email, name: u.name, dept: u.dept || u.role || t('ui.role.교직원') })));
        }).catch(err => {
            console.warn("Failed to load faculty directory:", err);
        });
    }, []);

    // 3. 방과후학교 실시간 데이터 구독 (운영 단계별 동적 브리핑용)
    useEffect(() => {
        const unsubCourses = onAfterschoolCoursesUpdate((courses) => {
            setAfterschoolCourses(courses);
        });
        const unsubEnroll = onAfterschoolEnrollmentsUpdate((enrollments) => {
            setAfterschoolEnrollments(enrollments);
        });
        const unsubTimer = onAfterschoolTimerUpdate((timer) => {
            setAfterschoolTimer(timer);
        });
        return () => {
            unsubCourses();
            unsubEnroll();
            unsubTimer();
        };
    }, []);

    // 나에게 할당된 업무 캘린더 동기화 (구글 캘린더 바로 등록 & ICS 지원)
    const handleSyncAssignedTasksToCalendar = () => {
        const myEmail = profile?.email?.toLowerCase() || '';
        const myAssignedList = deptTasks.filter(t => t.targetEmails?.some(e => e.toLowerCase() === myEmail));
        const tasksWithDeadline = myAssignedList.filter(t => t.deadline && /^\d{4}-\d{2}-\d{2}$/.test(t.deadline.trim()));

        if (tasksWithDeadline.length === 0) {
            toast({
                title: t('p.inbox.9'),
                description: t('p.inbox.10')
            });
            return;
        }

        try {
            // 마감기한 오름차순(가장 가까운 마감일 순) 정렬 후 1순위 업무의 구글 캘린더 등록 창을 새 탭으로 바로 오픈
            const sortedTasks = [...tasksWithDeadline].sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''));
            const primaryTask = sortedTasks[0];
            const gCalUrl = buildAssignedTaskGoogleCalendarUrl(primaryTask);

            // 구글 캘린더 바로 등록 창 열기
            window.open(gCalUrl, '_blank');

            // 2건 이상인 경우 .ics 파일 다운로드도 함께 제공하여 일괄 동기화 지원
            if (tasksWithDeadline.length > 1) {
                const ics = generateAssignedTasksIcs(tasksWithDeadline);
                const userPrefix = myEmail ? myEmail.split('@')[0] : 'user';
                downloadIcsFile(ics, `kis_assigned_tasks_${userPrefix}.ics`);
                toast({
                    title: t('p.inbox.11'),
                    description: t('p.inbox.12', { title: primaryTask.title, length: tasksWithDeadline.length })
                });
            } else {
                toast({
                    title: t('p.inbox.11'),
                    description: t('p.inbox.13', { title: primaryTask.title })
                });
            }
        } catch (e: any) {
            toast({
                variant: "destructive",
                title: t('p.inbox.14'),
                description: e?.message || t('p.inbox.15')
            });
        }
    };

    useEffect(() => {
        if (profile?.email) {
            getOrgStructure().then(org => {
                setOrgData(org);
                const emailLower = profile.email.toLowerCase();
                const systemAdmin = profile.isAdmin === true;
                
                // 스쿨버스 담당자 여부 확인
                const busManagers = org.busManagers || (org.busManager ? [org.busManager] : []);
                const hasBusAuth = systemAdmin || busManagers.some((m: string) => m.toLowerCase() === emailLower);
                setIsBusManager(hasBusAuth);

                // 방과후학교 담당자 여부 확인
                const afterschoolManagers = org.afterschoolManagers || (org.afterschoolManager ? [org.afterschoolManager] : []);
                const hasAfterschoolAuth = systemAdmin || afterschoolManagers.some((m: string) => m.toLowerCase() === emailLower);
                setIsAfterschoolManager(hasAfterschoolAuth);
            }).catch(err => {
                console.error("Failed to load org structure for auth check in inbox:", err);
            });
        }
    }, [profile]);

    const myBelongingInfo = useMemo(() => {
        if (!profile?.email || !orgData) {
            return {
                belongs: profile?.dept || t('ui.header.no_affiliation'),
                managers: t('ui.header.general_staff'),
                homeroom: null as string | null,
                department: null as string | null,
                isHead: false,
                belongsList: [] as string[],
                managerList: [] as string[]
            };
        }
        const emailLower = profile.email.toLowerCase();
        const belongsList: string[] = [];
        const managerList: string[] = [];
        let homeroom: string | null = null;
        let department: string | null = null;
        let isHead = false;

        if (orgData.principal?.toLowerCase() === emailLower) belongsList.push(t('ui.role.교장'));
        if (orgData.vicePrincipal?.toLowerCase() === emailLower) belongsList.push(t('ui.role.교감'));

        if (orgData.gradeHeads) {
            for (const [grade, headEmail] of Object.entries(orgData.gradeHeads)) {
                if ((headEmail as string)?.toLowerCase() === emailLower) {
                    belongsList.push(t('p.inbox.16', { grade }));
                    isHead = true;
                }
            }
        }

        if (orgData.homerooms) {
            for (const [gradeClass, teacherEmail] of Object.entries(orgData.homerooms)) {
                if ((teacherEmail as string)?.toLowerCase() === emailLower) {
                    belongsList.push(t('p.inbox.17', { gradeClass }));
                    homeroom = gradeClass;
                }
            }
        }

        if (orgData.departments) {
            for (const dept of orgData.departments) {
                if (dept.headEmail?.toLowerCase() === emailLower) {
                    belongsList.push(t('p.inbox.18', { name: dept.name }));
                    department = dept.name;
                    isHead = true;
                }
                if (dept.memberEmails?.some((m: string) => m?.toLowerCase() === emailLower)) {
                    belongsList.push(t('p.inbox.19', { name: dept.name }));
                    if (!department) department = dept.name;
                }
            }
        }

        if (orgData.systemManagers?.map((m: string) => m.toLowerCase()).includes(emailLower) || profile.isAdmin) {
            managerList.push(t('ui.header.duty_system'));
        }
        if (orgData.afterschoolManagers?.map((m: string) => m.toLowerCase()).includes(emailLower)) {
            managerList.push(t('nav.afterschool'));
        }
        if (orgData.busManagers?.map((m: string) => m.toLowerCase()).includes(emailLower)) {
            managerList.push(t('nav.bus'));
        }

        return {
            belongs: belongsList.length > 0 ? belongsList.join(' · ') : (profile?.dept || t('ui.header.general_staff')),
            managers: managerList.length > 0 ? managerList.join(', ') : t('p.inbox.20'),
            homeroom,
            department,
            isHead,
            belongsList,
            managerList
        };
    }, [profile, orgData]);

    // ── 로그인 교사의 실제 담당 업무(주요 업무 바로가기) 판별 ──
    const myAfterschoolCourses = useMemo(() => {
        const currentTeacherName = (profile?.name || user?.displayName || '').trim();
        const currentTeacherId = user?.uid || '';
        if (!currentTeacherName && !currentTeacherId) return [];

        return (afterschoolCourses || []).filter((course) => {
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
    }, [afterschoolCourses, profile, user]);

    const canAccessPe = useMemo(() => {
        return checkPeAccessPermission(profile?.email, profile, orgData);
    }, [profile, orgData]);

    const canAccessHealth = useMemo(() => {
        return checkHealthAccessPermission(profile?.email, profile, orgData);
    }, [profile, orgData]);

    const canAccessSafety = useMemo(() => {
        return checkSafetyAccessPermission(profile?.email, profile, orgData);
    }, [profile, orgData]);

    const isHomeroomTeacher = useMemo(() => {
        if (!profile?.email) return false;
        const { canAccess } = checkHomeroomAccessPermission(profile.email, profile, orgData);
        return canAccess;
    }, [profile, orgData]);

    const hasAssignedBus = useMemo(() => {
        if (isBusManager) return true;
        if ((profile as any)?.assignedBusId) return true;
        return false;
    }, [isBusManager, profile]);

    const taskContext: TaskAssignmentContext = useMemo(() => ({
        email: profile?.email || '',
        profile,
        orgData,
        isAdmin: profile?.isAdmin === true,
        isHead: myBelongingInfo.isHead,
        homeroom: myBelongingInfo.homeroom,
        department: myBelongingInfo.department,
        isAfterschoolManager,
        isBusManager,
        hasAfterschoolCourses: myAfterschoolCourses.length > 0,
        hasAssignedBus,
        canAccessPe,
        canAccessHealth,
        canAccessSafety,
        isHomeroomTeacher,
    }), [profile, orgData, myBelongingInfo, isAfterschoolManager, isBusManager, myAfterschoolCourses, hasAssignedBus, canAccessPe, canAccessHealth, canAccessSafety, isHomeroomTeacher]);

    const myCustomDuties = useMemo(() => {
        return resolveAssignedCustomDuties(profile?.email, orgData, profile);
    }, [profile, orgData]);

    // 사용자의 실제 담당 업무 목록 (기본 구현 업무 + 배정된 커스텀 업무)
    const myAvailableTasks = useMemo(() => {
        if (!profile?.email) return [];
        const baseTasks = ALL_MAJOR_TASKS.filter((task) => task.checkAssigned(taskContext));
        const customTasks: MajorTaskDefinition[] = myCustomDuties.map((cd) => {
            const ws = customWorkspacesMap[cd.workspaceId];
            const isUpgraded = ws?.status === 'upgraded';
            const isRequested = ws?.status === 'requested' || ws?.status === 'in_progress';
            return {
                id: `custom__${cd.workspaceId}`,
                name: cd.dutyName,
                badge: isUpgraded ? t('p.inbox.21') : isRequested ? t('p.inbox.22') : t('p.inbox.23'),
                description: isUpgraded
                    ? ws?.upgradedSummary || t('p.inbox.24', { dutyName: cd.dutyName })
                    : t('p.inbox.25', { dutyName: cd.dutyName }),
                getHref: () => getCustomDutyHref(cd.dutyName, ws?.upgradedRoute),
                themeColor: isUpgraded ? 'emerald' : 'indigo',
                checkAssigned: () => true,
            };
        });
        return [...baseTasks, ...customTasks];
    }, [profile?.email, taskContext, myCustomDuties, customWorkspacesMap]);

    // 사용자별 주요 업무 선택 상태 동기화 (계정 프로필 DB 우선, localStorage 캐시 및 담당 업무 필터링)
    useEffect(() => {
        if (!profile?.email || myAvailableTasks.length === 0) return;
        const availableIds = myAvailableTasks.map((t) => t.id);
        const saved = getSavedMajorTaskIds(profile.email, availableIds, profile.customMajorTaskIds);
        setSelectedMajorTaskIds(saved);
    }, [profile?.email, profile?.customMajorTaskIds, myAvailableTasks]);

    // 실제 화면에 렌더링될 유효한 주요 업무 ID 목록 (담당 업무에 속한 것만)
    const effectiveMajorTaskIds = useMemo(() => {
        const availableIds = new Set(myAvailableTasks.map((t) => t.id));
        return selectedMajorTaskIds.filter((id) => availableIds.has(id));
    }, [selectedMajorTaskIds, myAvailableTasks]);

    // ── 주요 학교 일정 계산 (오늘 D-day ~ 향후 7일간 일정) ──
    const mainSchoolSchedules = useMemo(() => {
        const now = new Date();
        const end = new Date(now);
        end.setDate(end.getDate() + 7); // D-day ~ D+7 (향후 7일간)

        const todayStr = formatToDateStr(now);
        const endDateStr = formatToDateStr(end);

        const emailLower = profile?.email?.toLowerCase() || '';
        const isHeadOrAdmin = myBelongingInfo.isHead || profile?.isAdmin || (profile?.role && (profile.role.includes('부장') || profile.role === '교장' || profile.role === '교감'));
        const myDept = myBelongingInfo.department || profile?.dept || '';

        const results: Array<{
            id: string;
            title: string;
            date: string;
            endDate?: string;
            deptName?: string;
            isAcademic: boolean;
            isMainSchool: boolean;
            isPrivateDept: boolean;
            isToday: boolean;
            isPast: boolean;
            isFuture: boolean;
            diffDays: number;
            canDelete: boolean;
            creatorEmail?: string;
            content?: string;
        }> = [];

        // 1. 학사일정 events (오늘 D-day 시점에 진행 중이거나 향후 7일 이내 시작되는 일정만)
        academicEvents.forEach((ev) => {
            const evEnd = ev.endDate || ev.date;
            if (evEnd >= todayStr && ev.date <= endDateStr) {
                const diffTime = new Date(ev.date).getTime() - new Date(todayStr).getTime();
                const diffDays = Math.round(diffTime / (1000 * 3600 * 24));
                results.push({
                    id: ev.id,
                    title: ev.title,
                    date: ev.date,
                    endDate: ev.endDate,
                    isAcademic: true,
                    isMainSchool: true,
                    isPrivateDept: false,
                    isToday: ev.date <= todayStr && evEnd >= todayStr,
                    isPast: evEnd < todayStr,
                    isFuture: ev.date > todayStr,
                    diffDays,
                    canDelete: false
                });
            }
        });

        // 2. 부서별 주간 일정 (오늘 D-day 시점에 진행 중이거나 향후 7일 이내 시작되는 일정만)
        weeklySchedules.forEach((sch) => {
            if (sch.endDate >= todayStr && sch.startDate <= endDateStr) {
                const isCreator = sch.creatorEmail?.toLowerCase() === emailLower;
                const isMyDept = sch.deptName === myDept || myBelongingInfo.belongsList.some(b => b.includes(sch.deptName));
                const isPrivate = !sch.isMainSchoolSchedule && !sch.sendToAcademicCalendar;

                // 권한 체크: 공개/학사일정은 모두에게 노출, 자체종료는 교장/교감/부장단/해당부서원/작성자에게만 노출
                const canView = !isPrivate || isHeadOrAdmin || isMyDept || isCreator;
                if (!canView) return;

                const diffTime = new Date(sch.startDate).getTime() - new Date(todayStr).getTime();
                const diffDays = Math.round(diffTime / (1000 * 3600 * 24));

                results.push({
                    id: sch.id,
                    title: sch.title,
                    date: sch.startDate,
                    endDate: sch.endDate,
                    deptName: sch.deptName,
                    isAcademic: sch.sendToAcademicCalendar,
                    isMainSchool: sch.isMainSchoolSchedule,
                    isPrivateDept: isPrivate,
                    isToday: sch.startDate <= todayStr && sch.endDate >= todayStr,
                    isPast: sch.endDate < todayStr,
                    isFuture: sch.startDate > todayStr,
                    diffDays,
                    canDelete: isCreator || profile?.isAdmin === true,
                    creatorEmail: sch.creatorEmail,
                    content: sch.content
                });
            }
        });

        // 날짜 오름차순 정렬 (동일 날짜면 학사일정 우선)
        return results.sort((a, b) => {
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            if (a.isAcademic !== b.isAcademic) return a.isAcademic ? -1 : 1;
            return a.title.localeCompare(b.title);
        });
    }, [academicEvents, weeklySchedules, profile, myBelongingInfo]);

    // 내가 부장으로 있는 부서 목록
    const myHeadDepartments = useMemo(() => {
        if (!orgData?.departments || !profile?.email) return [];
        const emailLower = profile.email.toLowerCase();
        return orgData.departments
            .filter((d: any) => d.headEmail?.toLowerCase() === emailLower)
            .map((d: any) => d.name);
    }, [orgData, profile]);

    // 부장 또는 결재권자 권한 여부 (실제 부장 직책/조직도 부장 또는 교장/교감인 경우만 인정)
    const isDepartmentHead = useMemo(() => {
        return !!(
            myHeadDepartments.length > 0 ||
            myBelongingInfo.isHead ||
            (profile?.role && (profile.role.includes('부장') || profile.role === '교장' || profile.role === '교감'))
        );
    }, [myHeadDepartments, myBelongingInfo, profile]);

    // 부장/관리자가 검토해야 할 부서원 제안 목록 (pending)
    const pendingProposalsForHead = useMemo(() => {
        const isSuperAdmin = profile?.isAdmin || profile?.role === '교장' || profile?.role === '교감';
        if (isSuperAdmin) {
            return weeklyProposals.filter(p => p.status === 'pending');
        }
        if (myHeadDepartments.length === 0) return [];
        return weeklyProposals.filter(p => myHeadDepartments.includes(p.deptName) && p.status === 'pending');
    }, [weeklyProposals, myHeadDepartments, profile]);

    // 내가 부원으로서 부장에게 제안한 목록
    const mySubmittedProposals = useMemo(() => {
        if (!profile?.email) return [];
        const emailLower = profile.email.toLowerCase();
        return weeklyProposals.filter(p => p.submitterEmail?.toLowerCase() === emailLower);
    }, [weeklyProposals, profile]);

    // 이번 주/이번 달 주기에 해당하는 '나의 루틴 업무' (알림 대상)
    const activeRoutineTasks = useMemo(() => {
        if (!profile?.email) return [];
        const myEmail = profile.email.toLowerCase();
        const now = new Date();

        return deptTasks.filter(t => {
            if (t.category !== 'routine' || !t.routineConfig || t.status === 'closed') return false;
            // 나에게 할당된 업무인지 확인
            const isAssignedToMe = t.targetEmails?.some(e => e.toLowerCase() === myEmail);
            if (!isAssignedToMe) return false;

            // 이미 제출 완료되었는지 확인
            const sub = t.submissions?.[myEmail];
            if (sub) return false;

            // 현재 주기가 활성화 상태인지 확인
            const cycleInfo = calculateCurrentRoutineCycle(t.routineConfig, now);
            return cycleInfo.isCurrentCycleActive;
        }).map(t => {
            const cycleInfo = calculateCurrentRoutineCycle(t.routineConfig, new Date());
            return {
                task: t,
                cycleInfo
            };
        });
    }, [deptTasks, profile]);

    const handleDeleteProposal = async (proposalId: string, title: string) => {
        if (!window.confirm(t('p.inbox.26', { title }))) {
            return;
        }
        try {
            const res = await deleteWeeklyProposal(proposalId);
            if (res.success) {
                toast({ title: t('p.inbox.27'), description: t('p.inbox.28') });
            } else {
                toast({ title: t('p.inbox.29'), description: res.error || t('admin.bus_config.suggestions.delete_all.error'), variant: "destructive" });
            }
        } catch (e: any) {
            toast({ title: t('p.inbox.29'), description: e.message || t('admin.bus_config.suggestions.delete_all.error'), variant: "destructive" });
        }
    };

    const handleBusClick = (e: React.MouseEvent) => {
        if (!isBusManager) {
            e.preventDefault();
            setIsBusDialogOpen(true);
        }
    };

    const handleAfterschoolClick = (e: React.MouseEvent) => {
        if (!isAfterschoolManager) {
            e.preventDefault();
            setIsAfterschoolDialogOpen(true);
        }
    };

    useEffect(() => {
        if (profile?.email && user?.uid) {
            setLoading(true);
            const currentYear = new Date().getFullYear().toString();
            const isTeacherOrAdmin = profile.role === 'teacher' || !!profile.isAdmin || profile.role === 'admin' || profile.role === '부장' || profile.role === '교감' || profile.role === '교장';
            
            Promise.allSettled([
                getInboxDocuments(profile.email, profile.name),
                getPendingDocuments(user.uid, profile.email, profile?.name),
                getMyTeacherDocuments(profile.email),
                getParentServiceDocuments(profile.email, profile.name),
                isTeacherOrAdmin
                    ? getTeacherDutyStats(profile.email, currentYear, profile.annualLeaveLimit || 21)
                    : Promise.resolve({ annualUsed: 0, sickUsed: 0, otherUsed: 0, earlyUsedHours: 0, earlyConvertedDays: 0, remainingEarlyHours: 0, totalAnnualUsed: 0, annualLimit: 21, annualRemaining: 21 }),
                isTeacherOrAdmin
                    ? getOvertimeStatsByYear(profile.email, currentYear)
                    : Promise.resolve([] as { month: string; hours: number; }[]),
            ]).then((results) => {
                if (results[0].status === 'fulfilled') setInboxDocs(results[0].value || []);
                if (results[1].status === 'fulfilled') setPendingDocs(results[1].value || []);
                if (results[2].status === 'fulfilled') setTeacherDocs(results[2].value || []);
                if (results[3].status === 'fulfilled') setParentDocs(results[3].value || []);
                if (results[4].status === 'fulfilled') setDutyStats(results[4].value as any);
                if (results[5].status === 'fulfilled') setOvertimeChart(results[5].value as any);
                setLoading(false);

                // 읽지 않은 결재 알림 상태가 true일 경우 리셋
                if ((profile as any)?.hasUnreadInboxNotification === true) {
                    saveUserProfile(user.uid, profile.email, { hasUnreadInboxNotification: false })
                        .catch(err => console.error("[InboxPage] Failed to reset notification flag:", err));
                }
            }).catch(err => {
                console.error("Dashboard Load Error:", err);
                setLoading(false);
            });
        } else if (!user || !profile) {
            setLoading(false);
        }
    }, [user, profile]);

    if (loading) {
        return (
            <div className="flex h-full w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <MainLayout 
            title={
                <>
                    <span className="hidden sm:inline">{t('ui.feature_cat.approval')}{' '} </span>{t('ui.common.dashboard')}
                </>
            } 
            contentClassName="p-2 sm:p-3 lg:p-3.5 lg:h-full lg:max-h-full flex flex-col gap-2.5 lg:gap-3 font-body"
        >
            {/* ── 2열 50:50 나란한 배치: [결재 대기 문서 + 주요 학교 일정] (좌) & [나의 업무] (우) ── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 lg:gap-3.5 lg:flex-1 lg:min-h-0 items-stretch overflow-visible lg:overflow-hidden">
                {/* 1. 좌측 (50%): [결재 대기 문서 목록] (상단) + [주요 학교 일정] (하단) */}
                <div className="flex flex-col gap-2.5 lg:gap-3 lg:flex-1 lg:min-h-0 lg:h-full">
                    {/* 1-1. 상단: 결재 대기 문서 목록 카드 (높이를 절반으로 줄여 콤팩트화) */}
                    <Card className="rounded-2xl border bg-card shadow-xs flex flex-col shrink-0 overflow-hidden">
                        <div className="p-2.5 sm:p-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50/70 rounded-t-2xl min-h-[46px]">
                            <div className="flex items-center gap-2 min-w-[130px] sm:min-w-[185px] flex-1">
                                <div className="p-1.5 bg-blue-500/10 rounded-xl text-blue-600 shrink-0">
                                    <Inbox className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                                        <h2 className="text-sm sm:text-base font-bold text-slate-900 font-headline whitespace-nowrap">
                                            <span className="sm:hidden">{t('teacher_afterschool.docs_status_pending')}</span>
                                            <span className="hidden sm:inline">{t('p.inbox.30')}</span>
                                        </h2>
                                        <Badge className="bg-blue-600 text-white text-[10px] font-bold px-1.5 py-0 rounded-full shrink-0">
                                            {inboxDocs.length}
                                        </Badge>
                                    </div>
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 shrink-0">
                                <Button asChild variant="outline" size="sm" className="h-7 text-xs font-semibold gap-1 px-2 sm:px-2.5">
                                    <Link href="/sent">
                                        <Send className="w-3 h-3" /> <span className="hidden sm:inline">{t('ui.feature.sent')}</span><span className="sm:hidden">{t('p.inbox.31')}</span>
                                    </Link>
                                </Button>
                                <Button asChild variant="outline" size="sm" className="h-7 text-xs font-semibold gap-1 text-primary border-primary/30 px-2 sm:px-2.5">
                                    <Link href="/registry">
                                        {t('p.inbox.32')}
                                    </Link>
                                </Button>
                            </div>
                        </div>

                        <div className={cn("p-2 sm:p-2.5", inboxDocs.length > 0 ? "max-h-[140px] xl:max-h-[170px] overflow-y-auto scrollbar-thin" : "flex flex-col")}>
                            {inboxDocs.length === 0 ? (
                                <div className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-slate-50/60 rounded-xl border border-dashed text-slate-400">
                                    <Inbox className="w-4 h-4 text-slate-400 shrink-0 stroke-[1.5]" />
                                    <p className="text-xs font-semibold text-slate-600 truncate">{t('p.inbox.33')}</p>
                                </div>
                            ) : (
                                <DocumentList documents={inboxDocs} />
                            )}
                        </div>
                    </Card>

                    {/* 1-2. 하단: 주요 학교 일정 (위로 끌어올려 충분한 세로 공간 확보) */}
                    <Card className="rounded-2xl border bg-card shadow-xs flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden">
                        <div className="p-2.5 sm:p-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 bg-blue-50/50 rounded-t-2xl min-w-0 min-h-[46px]">
                            <div className="flex items-center gap-1.5 sm:gap-2 min-w-[120px] sm:min-w-[165px] flex-1">
                                <div className="p-1.5 bg-blue-600/10 rounded-xl text-blue-600 shrink-0">
                                    <CalendarDays className="h-4 w-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                                        <h2 className="text-sm sm:text-base font-bold text-slate-900 font-headline whitespace-nowrap shrink-0">
                                            <span className="sm:hidden">{t('p.inbox.34')}</span>
                                            <span className="hidden sm:inline">{t('p.inbox.35')}</span>
                                        </h2>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground hidden sm:block truncate">{t('p.inbox.36')}</p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 shrink-0">
                                <Button 
                                    size="sm" 
                                    variant="outline"
                                    onClick={() => setIsScheduleSyncModalOpen(true)}
                                    className="h-7 px-1.5 sm:px-2.5 border-blue-200 text-blue-700 hover:bg-blue-50 text-[11px] font-bold rounded-lg shadow-2xs flex items-center gap-1 shrink-0 whitespace-nowrap"
                                    title={t('p.inbox.37')}
                                >
                                    <CalendarCheck className="w-3 h-3 text-blue-600 shrink-0" />
                                    <span className="sm:hidden">{t('p.inbox.38')}</span>
                                    <span className="hidden sm:inline">{t('p.inbox.39')}</span>
                                </Button>
                                <Button 
                                    size="sm" 
                                    variant="outline"
                                    onClick={() => setIsWeeklyPlanModalOpen(true)}
                                    className="h-7 px-1.5 sm:px-2.5 border-blue-200 text-blue-700 hover:bg-blue-50 text-[11px] font-bold rounded-lg shadow-2xs flex items-center gap-1 shrink-0 whitespace-nowrap"
                                    title={t('p.inbox.40')}
                                >
                                    <CalendarDays className="w-3 h-3 text-blue-600 shrink-0" />
                                    <span className="sm:hidden">{t('p.inbox.41')}</span>
                                    <span className="hidden sm:inline">{t('p.inbox.42')}</span>
                                </Button>
                                <Button 
                                    size="sm" 
                                    variant="outline"
                                    onClick={() => setIsMonthlyPlanModalOpen(true)}
                                    className="h-7 px-1.5 sm:px-2.5 border-blue-200 text-blue-700 hover:bg-blue-50 text-[11px] font-bold rounded-lg shadow-2xs flex items-center gap-1 shrink-0 whitespace-nowrap"
                                    title={t('p.inbox.43')}
                                >
                                    <Calendar className="w-3 h-3 text-blue-600 shrink-0" />
                                    <span className="sm:hidden">{t('p.inbox.44')}</span>
                                    <span className="hidden sm:inline">{t('p.inbox.45')}</span>
                                </Button>
                            </div>
                        </div>

                        <div className="p-2 sm:p-2.5 space-y-1.5 flex-1 min-h-0 flex flex-col overflow-y-auto scrollbar-thin">
                            {mainSchoolSchedules.length === 0 ? (
                                <div className="w-full flex items-center justify-center gap-2 py-3 px-3 bg-slate-50/60 rounded-xl border border-dashed text-slate-400 my-auto">
                                    <Calendar className="w-4 h-4 text-slate-400 shrink-0 stroke-[1.5]" />
                                    <p className="text-xs font-semibold text-slate-600">{t('p.inbox.46')}</p>
                                </div>
                            ) : (
                                mainSchoolSchedules.map((item) => {
                                    const dateObj = new Date(item.date);
                                    const month = dateObj.getMonth() + 1;
                                    const day = dateObj.getDate();
                                    const dayOfWeekNames = [t('day_short.sunday'), t('day_short.monday'), t('day_short.tuesday'), t('day_short.wednesday'), t('day_short.thursday'), t('day_short.friday'), t('day_short.saturday')];
                                    const dayName = dayOfWeekNames[dateObj.getDay()];

                                    return (
                                        <div 
                                            key={item.id}
                                            className={cn(
                                                "p-2 sm:p-2.5 rounded-xl border text-xs transition-all flex items-center justify-between gap-2.5",
                                                item.isToday 
                                                    ? "bg-blue-50/80 border-blue-300 shadow-2xs ring-1 ring-blue-400/50" 
                                                    : item.isPast 
                                                        ? "bg-slate-50/80 border-slate-200 text-slate-500 opacity-80" 
                                                        : "bg-white border-slate-200 hover:border-blue-200"
                                            )}
                                        >
                                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                                {/* 날짜 배지 */}
                                                <div className={cn(
                                                    "px-2 py-1 rounded-lg text-center shrink-0 flex flex-col items-center justify-center min-w-[52px]",
                                                    item.isToday 
                                                        ? "bg-blue-600 text-white font-black" 
                                                        : "bg-slate-100 text-slate-700 font-bold"
                                                )}>
                                                    <span className="text-[11px] leading-none">{month}.{day}({dayName})</span>
                                                    {item.isToday ? (
                                                        <span className="text-[9px] text-amber-300 leading-none mt-0.5">{t('teacher_afterschool.today')}</span>
                                                    ) : item.diffDays > 0 ? (
                                                        <span className="text-[9px] text-slate-400 leading-none mt-0.5">D-{item.diffDays}</span>
                                                    ) : (
                                                        <span className="text-[9px] text-slate-400 leading-none mt-0.5">D+{Math.abs(item.diffDays)}</span>
                                                    )}
                                                </div>

                                                {/* 일정 내용 및 태그 */}
                                                <div className="space-y-0.5 min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        {item.isAcademic && (
                                                            <Badge className="bg-indigo-600 text-white text-[9px] px-1 py-0 font-bold">
                                                                {t('p.inbox.47')}
                                                            </Badge>
                                                        )}
                                                        {item.deptName && (
                                                            <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-300 text-[9px] px-1 py-0 font-semibold">
                                                                {item.deptName}
                                                            </Badge>
                                                        )}
                                                        {item.isPrivateDept && (
                                                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 text-[9px] px-1 py-0 font-semibold flex items-center gap-0.5">
                                                                <Lock className="w-2.5 h-2.5" /> {' '}{t('p.inbox.48')}
                                                            </Badge>
                                                        )}
                                                        {item.endDate && item.endDate !== item.date && (
                                                            <span className="text-[10px] text-slate-400">
                                                                (~{item.endDate.split('-').slice(1).join('.')})
                                                            </span>
                                                        )}
                                                    </div>
                                                    <h4 className={cn("font-bold text-xs truncate", item.isToday ? "text-blue-950 font-black" : "text-slate-900")}>
                                                        {item.title}
                                                    </h4>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1 shrink-0">
                                                {/* 구글 캘린더 바로 등록 버튼 */}
                                                <a
                                                    href={buildGoogleCalendarUrl({
                                                        title: item.isAcademic ? t('p.inbox.50', { title: item.title }) : `[${item.deptName || t('p.inbox.51')}] ${item.title}`,
                                                        startDateStr: item.date,
                                                        endDateStr: item.endDate,
                                                        description: item.content || (item.isAcademic ? t('p.inbox.52') : t('p.inbox.53'))
                                                    })}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-[9px] font-bold text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-1.5 py-0.5 rounded transition-colors whitespace-nowrap"
                                                    title={t('p.inbox.54')}
                                                >
                                                    {t('p.inbox.49')}
                                                </a>

                                                {/* 삭제 버튼 (부서 일정 작성자/관리자) */}
                                                {item.canDelete && (
                                                    <button
                                                        onClick={async () => {
                                                            if (confirm(t('p.inbox.55', { title: item.title }))) {
                                                                await deleteDepartmentWeeklySchedule(item.id);
                                                            }
                                                        }}
                                                        className="text-slate-300 hover:text-rose-500 p-1 transition-colors shrink-0"
                                                        title={t('p.inbox.56')}
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </Card>
                </div>

                {/* 2. 우측 (50%): 나의 업무 (부서/학급 현행 업무 + 워크플로우 + Todo) 카드 */}
                <Card className="rounded-2xl border bg-card shadow-xs flex flex-col lg:flex-1 lg:min-h-0 lg:h-full overflow-hidden">
                    <div className="p-2.5 sm:p-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 bg-indigo-50/50 rounded-t-2xl min-w-0 min-h-[46px]">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-[100px] sm:min-w-[125px] flex-1">
                            <div className="p-1.5 bg-indigo-500/10 rounded-xl text-indigo-600 shrink-0">
                                <ClipboardList className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-sm sm:text-base font-bold text-slate-900 font-headline whitespace-nowrap">
                                    {t('p.inbox.57')}
                                </h2>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 shrink-0 max-w-full">
                            {/* 주요 업무 바로가기 설정 버튼 (일정 건의 왼쪽) */}
                            <Button 
                                size="sm" 
                                variant="outline"
                                onClick={() => setIsMajorTasksModalOpen(true)}
                                className="h-7 px-1.5 sm:px-2.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-[11px] font-bold rounded-lg shadow-2xs flex items-center gap-1 shrink-0 whitespace-nowrap"
                                title={t('p.inbox.58')}
                            >
                                <SlidersHorizontal className="w-3 h-3 text-indigo-600 shrink-0" />
                                <span className="hidden sm:inline">{t('p.inbox.59')}</span>
                                <span className="sm:hidden">{t('ui.sidebar.settings')}</span>
                            </Button>

                            {isDepartmentHead ? (
                                <Button 
                                    size="sm" 
                                    variant="outline"
                                    onClick={() => {
                                        if (pendingProposalsForHead.length > 0) {
                                            setReviewingProposal(pendingProposalsForHead[0]);
                                        } else {
                                            setIsCreateWeeklyScheduleOpen(true);
                                        }
                                    }}
                                    className="relative h-7 px-1.5 sm:px-2.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-[11px] font-bold rounded-lg shadow-2xs flex items-center gap-1 shrink-0 whitespace-nowrap"
                                    title={pendingProposalsForHead.length > 0 ? t('p.inbox.60', { length: pendingProposalsForHead.length }) : t('p.inbox.61')}
                                >
                                    <CalendarDays className="w-3 h-3 text-indigo-600 shrink-0" />
                                    <span className="hidden sm:inline">{t('p.inbox.62')}</span>
                                    <span className="sm:hidden">{t('p.inbox.63')}</span>
                                    {pendingProposalsForHead.length > 0 && (
                                        <span className="min-w-4 h-4 px-1 rounded-full bg-red-500 text-white font-black text-[9px] flex items-center justify-center shadow-xs animate-pulse ml-0.5">
                                            {pendingProposalsForHead.length}
                                        </span>
                                    )}
                                </Button>
                            ) : (
                                <Button 
                                    size="sm" 
                                    variant="outline"
                                    onClick={() => setIsCreateProposalOpen(true)}
                                    className="h-7 px-1.5 sm:px-2.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-[11px] font-bold rounded-lg shadow-2xs flex items-center gap-1 shrink-0 whitespace-nowrap"
                                    title={t('p.inbox.64')}
                                >
                                    <CalendarPlus className="w-3 h-3 text-blue-600 shrink-0" />
                                    <span className="hidden sm:inline">{t('p.inbox.65')}</span>
                                    <span className="sm:hidden">{t('p.inbox.66')}</span>
                                </Button>
                            )}

                            <Button 
                                size="sm" 
                                onClick={() => setIsCreateTaskOpen(true)}
                                className="h-7 px-1.5 sm:px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg shadow-xs flex items-center gap-1 shrink-0 whitespace-nowrap"
                                title={t('p.inbox.67')}
                            >
                                <Plus className="w-3 h-3 text-amber-300 shrink-0" />
                                <span className="hidden sm:inline">{t('p.inbox.67')}</span>
                                <span className="sm:hidden">{t('p.inbox.68')}</span>
                            </Button>
                        </div>
                    </div>

                    <div className="p-2.5 sm:p-3 flex-1 min-h-0 flex flex-col justify-start overflow-hidden gap-2.5">
                        {/* 2-0-0. 정기 루틴 업무 알림 배너 (주초/월초 활성 주기 리마인드) */}
                        {activeRoutineTasks.length > 0 && (
                            <div className="p-2.5 sm:p-3 rounded-xl bg-purple-50/90 border border-purple-200 shadow-2xs space-y-2 shrink-0">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5">
                                        <div className="p-1 bg-purple-500/10 rounded-lg text-purple-700">
                                            <BellRing className="w-3.5 h-3.5" />
                                        </div>
                                        <span className="font-bold text-xs text-purple-950">
                                            {t('p.inbox.69', { length: activeRoutineTasks.length })}
                                        </span>
                                        <Badge className="bg-purple-600 text-white text-[9px] px-1.5 py-0 font-bold animate-pulse">
                                            {t('p.inbox.70')}
                                        </Badge>
                                    </div>
                                    <span className="text-[10px] text-purple-700 font-medium">{t('p.inbox.71')}</span>
                                </div>
                                <div className="grid grid-cols-1 gap-1.5 max-h-28 overflow-y-auto scrollbar-thin">
                                    {activeRoutineTasks.map(({ task, cycleInfo }) => (
                                        <div 
                                            key={task.id}
                                            onClick={() => setSubmittingTask(task)}
                                            className="p-2 bg-white rounded-lg border border-purple-200 hover:border-purple-400 hover:shadow-2xs cursor-pointer flex items-center justify-between gap-2 transition-all"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5">
                                                    <Badge className="text-[9px] px-1 py-0 bg-purple-100 text-purple-800 font-bold border-0">
                                                        {task.routineConfig?.cycle === 'weekly' ? t('p.inbox.72') : t('p.inbox.73')}
                                                    </Badge>
                                                    <span className="text-xs font-bold text-slate-900 truncate">
                                                        {task.title}
                                                    </span>
                                                </div>
                                                <p className="text-[10.5px] text-purple-700 truncate mt-0.5">
                                                    {t('p.inbox.74', { reminderText: cycleInfo.reminderText })}{' '} <strong>{formatDateToYYYYMMDD(cycleInfo.cycleDeadline)}</strong>
                                                </p>
                                            </div>
                                            <Button size="sm" className="h-6 text-[10px] px-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold shrink-0 shadow-2xs">
                                                {t('p.inbox.75')}
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* 2-0. 부장 전용: 부서원 주간 일정 제안 검토 대기 알림 배너 */}
                        {pendingProposalsForHead.length > 0 && (
                            <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200 shadow-2xs space-y-2 shrink-0">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5">
                                        <div className="p-1 bg-amber-500/10 rounded-lg text-amber-700">
                                            <MessageSquare className="w-3.5 h-3.5" />
                                        </div>
                                        <span className="font-bold text-xs text-amber-950">
                                            {t('p.inbox.76')}
                                        </span>
                                        <Badge className="bg-amber-600 text-white text-[9px] px-1.5 py-0 font-bold">
                                            {t('p.inbox.77', { length: pendingProposalsForHead.length })}
                                        </Badge>
                                    </div>
                                    <span className="text-[10px] text-amber-700 font-medium">{t('p.inbox.78')}</span>
                                </div>
                                <div className="grid grid-cols-1 gap-1.5 max-h-28 overflow-y-auto scrollbar-thin">
                                    {pendingProposalsForHead.map((p) => (
                                        <div 
                                            key={p.id}
                                            onClick={() => setReviewingProposal(p)}
                                            className="p-2 bg-white rounded-lg border border-amber-200 hover:border-amber-400 hover:shadow-2xs cursor-pointer flex items-center justify-between gap-2 transition-all"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5">
                                                    <Badge variant="outline" className="text-[9px] px-1 py-0 bg-slate-50 text-slate-700 font-semibold">
                                                        {p.deptName}
                                                    </Badge>
                                                    <span className="text-xs font-bold text-slate-900 truncate">
                                                        {p.title}
                                                    </span>
                                                </div>
                                                <p className="text-[10px] text-slate-500 truncate mt-0.5">
                                                    {t('p.inbox.79')}{' '} <strong>{p.submitterName}</strong> {' '}{t('p.inbox.80', { startDate: p.startDate, endDate: p.endDate })}
                                                </p>
                                            </div>
                                            <Button size="sm" variant="outline" className="h-6 text-[10px] px-2 text-indigo-700 border-indigo-200 font-bold shrink-0">
                                                {t('p.inbox.81')}
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* 2-0-1. 일반 교사 전용: 내가 제안한 주간 일정 현황 (최근 제안이 있을 때) */}
                        {mySubmittedProposals.length > 0 && !myBelongingInfo.isHead && (
                            <div className="p-2.5 rounded-xl bg-indigo-50/50 border border-indigo-100 text-xs space-y-1.5 shrink-0">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-indigo-950 flex items-center gap-1 text-[11px]">
                                        <MessageSquare className="w-3 h-3 text-indigo-600" />
                                        {t('p.inbox.82', { length: mySubmittedProposals.length })}
                                    </span>
                                    <button 
                                        onClick={() => setIsCreateProposalOpen(true)}
                                        className="text-[10px] text-indigo-600 font-bold hover:underline"
                                    >
                                        {t('p.inbox.83')}
                                    </button>
                                </div>
                                <div className="space-y-1">
                                    {mySubmittedProposals.slice(0, 3).map((p) => (
                                        <div key={p.id} className="p-1.5 bg-white rounded-lg border border-indigo-100 text-[11px] flex items-center justify-between gap-1.5 group/item">
                                            <span className="font-medium text-slate-800 truncate flex-1" title={p.title}>{p.title}</span>
                                            <div className="flex items-center gap-1 shrink-0">
                                                <Badge variant="outline" className={cn(
                                                    "text-[9px] px-1 py-0 shrink-0 font-bold",
                                                    p.status === 'approved' ? "bg-emerald-50 text-emerald-700 border-emerald-300" :
                                                    p.status === 'closed_internal' ? "bg-amber-50 text-amber-700 border-amber-300" :
                                                    p.status === 'rejected' ? "bg-rose-50 text-rose-700 border-rose-300" :
                                                    "bg-blue-50 text-blue-700 border-blue-300"
                                                )}>
                                                    {p.status === 'approved' ? t('p.inbox.84') : p.status === 'closed_internal' ? t('p.inbox.85') : p.status === 'rejected' ? t('teacher_afterschool.docs_status_rejected') : t('p.inbox.86')}
                                                </Badge>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteProposal(p.id, p.title)}
                                                    className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors"
                                                    title={t('p.inbox.87')}
                                                >
                                                    <Trash2 className="w-3 h-3" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* 2-1. 개인화 주요 업무 바로가기 (본인 담당 업무 중 최대 3개 나란히 배치) */}
                        {effectiveMajorTaskIds.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                {effectiveMajorTaskIds.map((taskId) => {
                                    if (taskId === 'afterschool') {
                                        const pendingCourses = afterschoolCourses.filter(c => c.status === 'PENDING');
                                        const openCourses = afterschoolCourses.filter(c => c.status === 'OPEN');
                                        const isTimerOpen = afterschoolTimer?.masterStatus === 'OPEN';

                                        let stageBadge = t('p.inbox.88');
                                        let stageTitle = t('nav.afterschool');
                                        let stageDesc = t('p.inbox.89', { length: pendingCourses.length });

                                        if (isTimerOpen) {
                                            stageBadge = t('p.inbox.90');
                                            stageDesc = t('p.inbox.91', { length: afterschoolEnrollments.length });
                                        } else if (pendingCourses.length > 0) {
                                            stageBadge = t('p.inbox.92');
                                            stageDesc = t('p.inbox.93', { length: pendingCourses.length });
                                        } else if (openCourses.length > 0) {
                                            stageBadge = t('p.inbox.94');
                                            stageDesc = t('p.inbox.95', { length: openCourses.length });
                                        } else {
                                            stageBadge = t('p.inbox.96');
                                            stageDesc = t('p.inbox.97');
                                        }

                                        return (
                                            <Link 
                                                key={taskId}
                                                href={isAfterschoolManager ? "/admin/afterschool" : "/teacher/afterschool"} 
                                                className="group block" 
                                                onClick={handleAfterschoolClick}
                                            >
                                                <div className="p-2 sm:p-2.5 rounded-xl border border-teal-200 bg-linear-to-br from-teal-50/70 via-white to-white hover:border-teal-400 hover:shadow-2xs transition-all h-full flex flex-col justify-between">
                                                    <div className="space-y-0.5 min-w-0">
                                                        <div className="flex items-center justify-between">
                                                            <Badge className="bg-teal-600 text-white text-[9px] px-1.5 py-0 font-bold leading-tight">
                                                                {stageBadge}
                                                            </Badge>
                                                            <span className="text-[10px] text-teal-600 font-bold group-hover:translate-x-0.5 transition-transform">
                                                                →
                                                            </span>
                                                        </div>
                                                        <h4 className="font-bold text-slate-900 text-xs truncate mt-0.5">{stageTitle}</h4>
                                                        <p className="text-[10.5px] text-slate-500 truncate">
                                                            {stageDesc}
                                                        </p>
                                                    </div>
                                                </div>
                                            </Link>
                                        );
                                    }

                                    if (taskId === 'bus') {
                                        return (
                                            <Link 
                                                key={taskId}
                                                href={isBusManager ? "/admin/bus" : "/teacher/bus"} 
                                                className="group block" 
                                                onClick={handleBusClick}
                                            >
                                                <div className="p-2 sm:p-2.5 rounded-xl border border-blue-200 bg-linear-to-br from-blue-50/70 via-white to-white hover:border-blue-400 hover:shadow-2xs transition-all h-full flex flex-col justify-between">
                                                    <div className="space-y-0.5 min-w-0">
                                                        <div className="flex items-center justify-between">
                                                            <Badge className="bg-blue-600 text-white text-[9px] px-1.5 py-0 font-bold leading-tight">
                                                                {isBusManager ? t('p.inbox.98') : t('ui.mnav.bus_boarding')}
                                                            </Badge>
                                                            <span className="text-[10px] text-blue-600 font-bold group-hover:translate-x-0.5 transition-transform">
                                                                →
                                                            </span>
                                                        </div>
                                                        <h4 className="font-bold text-slate-900 text-xs truncate mt-0.5">
                                                            {t('nav.bus')}
                                                        </h4>
                                                        <p className="text-[10.5px] text-slate-500 truncate">
                                                            {isBusManager ? t('p.inbox.99') : t('p.inbox.100')}
                                                        </p>
                                                    </div>
                                                </div>
                                            </Link>
                                        );
                                    }

                                    const def = myAvailableTasks.find(t => t.id === taskId) || ALL_MAJOR_TASKS.find(t => t.id === taskId);
                                    if (!def) return null;

                                    let title = t(`ui.major.${def.id}.name`, { defaultValue: def.name });
                                    let desc = t(`ui.major.${def.id}.desc`, { defaultValue: def.description });

                                    if (taskId === 'homeroom' && myBelongingInfo.homeroom) {
                                        title = t('p.inbox.101', { homeroom: myBelongingInfo.homeroom });
                                    } else if (taskId === 'duty') {
                                        desc = t('p.inbox.102', { v: dutyStats?.annualRemaining ?? 21, v2: dutyStats?.annualUsed ?? 0 });
                                    } else if (taskId === 'overtime') {
                                        const totalOt = Array.isArray(overtimeChart) ? overtimeChart.reduce((acc: number, cur: any) => acc + (cur.hours || 0), 0) : 0;
                                        desc = t('p.inbox.103', { totalOt: totalOt.toFixed(1) });
                                    }

                                    const href = def.getHref(profile?.isAdmin, myBelongingInfo.isHead);
                                    const colorStyles: Record<string, { border: string; bg: string; badge: string; text: string }> = {
                                        emerald: { border: 'border-emerald-200 hover:border-emerald-400', bg: 'from-emerald-50/70 via-white to-white', badge: 'bg-emerald-600', text: 'text-emerald-600' },
                                        amber: { border: 'border-amber-200 hover:border-amber-400', bg: 'from-amber-50/70 via-white to-white', badge: 'bg-amber-600', text: 'text-amber-600' },
                                        violet: { border: 'border-violet-200 hover:border-violet-400', bg: 'from-violet-50/70 via-white to-white', badge: 'bg-violet-600', text: 'text-violet-600' },
                                        rose: { border: 'border-rose-200 hover:border-rose-400', bg: 'from-rose-50/70 via-white to-white', badge: 'bg-rose-600', text: 'text-rose-600' },
                                        indigo: { border: 'border-indigo-200 hover:border-indigo-400', bg: 'from-indigo-50/70 via-white to-white', badge: 'bg-indigo-600', text: 'text-indigo-600' },
                                        teal: { border: 'border-teal-200 hover:border-teal-400', bg: 'from-teal-50/70 via-white to-white', badge: 'bg-teal-600', text: 'text-teal-600' },
                                        blue: { border: 'border-blue-200 hover:border-blue-400', bg: 'from-blue-50/70 via-white to-white', badge: 'bg-blue-600', text: 'text-blue-600' },
                                        sky: { border: 'border-sky-200 hover:border-sky-400', bg: 'from-sky-50/70 via-white to-white', badge: 'bg-sky-600', text: 'text-sky-600' },
                                    };
                                    const cStyle = colorStyles[def.themeColor] || colorStyles.indigo;

                                    return (
                                        <Link key={taskId} href={href} className="group block">
                                            <div className={cn("p-2 sm:p-2.5 rounded-xl border bg-linear-to-br transition-all h-full flex flex-col justify-between shadow-2xs", cStyle.border, cStyle.bg)}>
                                                <div className="space-y-0.5 min-w-0">
                                                    <div className="flex items-center justify-between">
                                                        <Badge className={cn("text-white text-[9px] px-1.5 py-0 font-bold leading-tight", cStyle.badge)}>
                                                            {t(`ui.major.${def.id}.badge`, { defaultValue: def.badge })}
                                                        </Badge>
                                                        <span className={cn("text-[10px] font-bold group-hover:translate-x-0.5 transition-transform", cStyle.text)}>
                                                            →
                                                        </span>
                                                    </div>
                                                    <h4 className="font-bold text-slate-900 text-xs truncate mt-0.5">
                                                        {title}
                                                    </h4>
                                                    <p className="text-[10.5px] text-slate-500 truncate">
                                                        {desc}
                                                    </p>
                                                </div>
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        ) : myAvailableTasks.length > 0 ? (
                            <div className="p-2.5 rounded-xl border border-dashed border-indigo-200 bg-indigo-50/30 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                                <span className="font-medium text-[11px] text-slate-600">{t('p.inbox.104')}</span>
                                <Button 
                                    size="sm" 
                                    variant="outline" 
                                    className="h-6.5 px-2 text-[11px] font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-100 shrink-0" 
                                    onClick={() => setIsMajorTasksModalOpen(true)}
                                >
                                    {t('p.inbox.105')}
                                </Button>
                            </div>
                        ) : null}

                        {/* 2-1-b. 배정된 커스텀(업무기능 구축/요청 가능) 업무 바로가기 스트립 */}
                        {(() => {
                            const unpinnedCustomDuties = myCustomDuties.filter(
                                (cd) => !effectiveMajorTaskIds.includes(`custom__${cd.workspaceId}`)
                            );
                            if (unpinnedCustomDuties.length === 0) return null;
                            return (
                                <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 rounded-xl bg-indigo-50/50 border border-indigo-100">
                                    <span className="text-[10.5px] font-extrabold text-indigo-900 shrink-0 mr-1">
                                        {t('p.inbox.106')}
                                    </span>
                                    {unpinnedCustomDuties.map((cd) => {
                                        const ws = customWorkspacesMap[cd.workspaceId];
                                        const isUpgraded = ws?.status === 'upgraded';
                                        const isRequested = ws?.status === 'requested' || ws?.status === 'in_progress';
                                        return (
                                            <Link
                                                key={cd.workspaceId}
                                                href={getCustomDutyHref(cd.dutyName, ws?.upgradedRoute)}
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white hover:bg-indigo-100/60 border border-indigo-200 text-[11px] font-bold text-indigo-900 transition-colors shadow-2xs"
                                            >
                                                <span>{cd.dutyName}</span>
                                                <span
                                                    className={cn(
                                                        "text-[9px] px-1 py-0 rounded font-extrabold",
                                                        isUpgraded
                                                            ? "bg-emerald-100 text-emerald-800"
                                                            : isRequested
                                                              ? "bg-amber-100 text-amber-800"
                                                              : "bg-slate-100 text-slate-600"
                                                    )}
                                                >
                                                    {isUpgraded ? t('p.inbox.107') : isRequested ? t('p.inbox.108') : t('p.inbox.109')}
                                                </span>
                                            </Link>
                                        );
                                    })}
                                </div>
                            );
                        })()}

                        {/* 2-2. 부서·학년 업무 할당/제출 워크플로우 탭 */}
                        <div className="space-y-1.5 pt-1 border-t border-slate-100 lg:flex-1 flex flex-col lg:min-h-0">
                            <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
                                {(() => {
                                    const myEmail = profile?.email?.toLowerCase() || '';
                                    // 내가 대상자(targetEmails)에 포함되어 있는 모든 업무를 '나에게 할당된 업무'로 표시 (본인이 직접 할당한 경우도 포함)
                                    const myAllAssigned = deptTasks.filter(t => t.targetEmails?.some(e => e.toLowerCase() === myEmail));
                                    // 제출(확인 완료 포함)한 업무는 '완료한 업무' 탭으로 이동 (반복 업무 제외)
                                    const assignedCount = myAllAssigned.filter(t => !isTaskDoneForMe(t, myEmail)).length;
                                    const completedCount = myAllAssigned.filter(t => isTaskDoneForMe(t, myEmail) && !isTaskHiddenFor(t, myEmail)).length;
                                    const unreadAssignedCount = deptTasks.filter(t => isDepartmentTaskUnreadFor(t, myEmail)).length;
                                    // 요청 업무 배지: 요청자가 아직 확인 완료하지 않은(진행 중) 업무 수
                                    const createdCount = deptTasks.filter(t => (t.creatorEmail?.toLowerCase() === myEmail || myBelongingInfo.isHead || profile?.isAdmin) && !isRequesterDone(t)).length;

                                    return (
                                        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => setActiveTaskSubTab('assigned')}
                                                className={cn(
                                                    "px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 whitespace-nowrap shrink-0",
                                                    activeTaskSubTab === 'assigned'
                                                        ? "bg-indigo-600 text-white shadow-xs"
                                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                                )}
                                            >
                                                <Inbox className="w-3 h-3 shrink-0" />
                                                <span className="hidden sm:inline">{t('p.inbox.110')}</span>
                                                <span className="sm:hidden">{t('p.inbox.111')}</span>
                                                <Badge className={cn("px-1 py-0 text-[9px] h-3.5 leading-none font-bold shrink-0", activeTaskSubTab === 'assigned' ? "bg-white text-indigo-700" : "bg-slate-300 text-slate-800")}>
                                                    {assignedCount}
                                                </Badge>
                                                {unreadAssignedCount > 0 && (
                                                    <Badge className="px-1 py-0 text-[9px] h-3.5 leading-none font-black shrink-0 bg-rose-500 text-white animate-pulse" title={t('p.inbox.112')}>
                                                        NEW {unreadAssignedCount}
                                                    </Badge>
                                                )}
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => setActiveTaskSubTab('completed')}
                                                className={cn(
                                                    "px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 whitespace-nowrap shrink-0",
                                                    activeTaskSubTab === 'completed'
                                                        ? "bg-indigo-600 text-white shadow-xs"
                                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                                )}
                                                title={t('p.inbox.113')}
                                            >
                                                <CheckCircle2 className="w-3 h-3 shrink-0" />
                                                <span className="hidden sm:inline">{t('p.inbox.114')}</span>
                                                <span className="sm:hidden">{t('teacher_page.bus_status_completed')}</span>
                                                <Badge className={cn("px-1 py-0 text-[9px] h-3.5 leading-none font-bold shrink-0", activeTaskSubTab === 'completed' ? "bg-white text-indigo-700" : "bg-slate-300 text-slate-800")}>
                                                    {completedCount}
                                                </Badge>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => setActiveTaskSubTab('created')}
                                                className={cn(
                                                    "px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 whitespace-nowrap shrink-0",
                                                    activeTaskSubTab === 'created'
                                                        ? "bg-indigo-600 text-white shadow-xs"
                                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                                )}
                                            >
                                                <Send className="w-3 h-3 shrink-0" />
                                                <span>{t('p.inbox.115')}</span>
                                                <Badge className={cn("px-1 py-0 text-[9px] h-3.5 leading-none font-bold shrink-0", activeTaskSubTab === 'created' ? "bg-white text-indigo-700" : "bg-slate-300 text-slate-800")}>
                                                    {createdCount}
                                                </Badge>
                                            </button>
                                        </div>
                                    );
                                })()}

                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={handleSyncAssignedTasksToCalendar}
                                    className="h-7 px-2 sm:px-2.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-[11px] font-bold rounded-lg shadow-2xs flex items-center gap-1 shrink-0 whitespace-nowrap"
                                    title={t('p.inbox.116')}
                                >
                                    <CalendarCheck className="w-3 h-3 text-indigo-600 shrink-0" />
                                    <span className="sm:hidden">{t('p.inbox.38')}</span>
                                    <span className="hidden sm:inline">{t('p.inbox.39')}</span>
                                </Button>
                            </div>

                            {/* 업무 목록 뷰 (컴팩트 높이) */}
                            {activeTaskSubTab === 'assigned' && (() => {
                                const myEmail = profile?.email?.toLowerCase() || '';
                                // 아직 제출하지 않은 업무만 (제출한 업무는 '완료한 업무' 탭, 반복 업무는 항상 여기)
                                const myAssignedList = deptTasks.filter(t =>
                                    t.targetEmails?.some(e => e.toLowerCase() === myEmail) && !isTaskDoneForMe(t, myEmail)
                                );

                                if (myAssignedList.length === 0) {
                                    return (
                                        <div className="bg-slate-50/60 border border-dashed border-slate-200 rounded-xl py-2.5 px-3 text-center text-slate-400 flex items-center justify-center gap-2">
                                            <ClipboardList className="w-4 h-4 text-slate-300 shrink-0" />
                                            <span className="text-xs font-medium">{t('p.inbox.117')}</span>
                                        </div>
                                    );
                                }

                                return (
                                    <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-1 scrollbar-thin">
                                        {myAssignedList.map((task) => (
                                            <AssignedTaskRow key={task.id} task={task} myEmail={myEmail} onOpen={setSubmittingTask} />
                                        ))}
                                    </div>
                                );
                            })()}

                            {activeTaskSubTab === 'completed' && (() => {
                                const myEmail = profile?.email?.toLowerCase() || '';
                                // 제출한 업무: 최근 제출 순
                                const allDone = deptTasks
                                    .filter(t => t.targetEmails?.some(e => e.toLowerCase() === myEmail) && isTaskDoneForMe(t, myEmail))
                                    .sort((a, b) => (b.submissions?.[myEmail]?.submittedAt || '').localeCompare(a.submissions?.[myEmail]?.submittedAt || ''));
                                const visibleDone = allDone.filter(t => !isTaskHiddenFor(t, myEmail));
                                const hiddenDone = allDone.filter(t => isTaskHiddenFor(t, myEmail));
                                const myCompletedList = showHiddenDone && hiddenDone.length > 0 ? hiddenDone : visibleDone;
                                const controls = (
                                    <DoneTasksControls
                                        visibleCount={visibleDone.length}
                                        hiddenCount={hiddenDone.length}
                                        showHidden={showHiddenDone && hiddenDone.length > 0}
                                        onToggleShowHidden={() => setShowHiddenDone(v => !v)}
                                        onHideAll={() => setTasksHidden(visibleDone.map(t => t.id), true)}
                                        busy={hidingTasks}
                                    />
                                );

                                if (myCompletedList.length === 0) {
                                    return (
                                        <div className="space-y-1.5">
                                            {controls}
                                            <div className="bg-slate-50/60 border border-dashed border-slate-200 rounded-xl py-2.5 px-3 text-center text-slate-400 flex items-center justify-center gap-2">
                                                <CheckCircle2 className="w-4 h-4 text-slate-300 shrink-0" />
                                                <span className="text-xs font-medium">{hiddenDone.length > 0 ? t('p.inbox.118') : t('p.inbox.119')}</span>
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                    <div className="space-y-1.5 flex-1 min-h-0 flex flex-col">
                                    {controls}
                                    <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-1 scrollbar-thin">
                                        {myCompletedList.map((task) => (
                                            <AssignedTaskRow
                                                key={task.id}
                                                task={task}
                                                myEmail={myEmail}
                                                variant="completed"
                                                onOpen={setSubmittingTask}
                                                onToggleHidden={(t) => setTasksHidden([t.id], !isTaskHiddenFor(t, myEmail))}
                                            />
                                        ))}
                                    </div>
                                    </div>
                                );
                            })()}

                            {activeTaskSubTab === 'created' && (() => {
                                const myEmail = profile?.email?.toLowerCase() || '';
                                const myAllCreated = deptTasks.filter(t => 
                                    t.creatorEmail?.toLowerCase() === myEmail || 
                                    myBelongingInfo.isHead || 
                                    profile?.isAdmin
                                );
                                const activeCreated = myAllCreated.filter(t => !isRequesterDone(t));
                                const allDoneCreated = myAllCreated
                                    .filter(t => isRequesterDone(t))
                                    .sort((a, b) => (b.requesterConfirmedAt || b.updatedAt || '').localeCompare(a.requesterConfirmedAt || a.updatedAt || ''));
                                // 완료 목록은 내가 숨긴 업무 제외 (숨긴 업무 보기 시 숨긴 것만)
                                const doneCreated = allDoneCreated.filter(t => !isTaskHiddenFor(t, myEmail));
                                const hiddenCreated = allDoneCreated.filter(t => isTaskHiddenFor(t, myEmail));
                                const viewingHiddenCreated = createdTaskFilter === 'done' && showHiddenDone && hiddenCreated.length > 0;
                                const myCreatedList = createdTaskFilter === 'done' ? (viewingHiddenCreated ? hiddenCreated : doneCreated) : activeCreated;
                                const doneControls = createdTaskFilter === 'done' ? (
                                    <DoneTasksControls
                                        visibleCount={doneCreated.length}
                                        hiddenCount={hiddenCreated.length}
                                        showHidden={viewingHiddenCreated}
                                        onToggleShowHidden={() => setShowHiddenDone(v => !v)}
                                        onHideAll={() => setTasksHidden(doneCreated.map(t => t.id), true)}
                                        busy={hidingTasks}
                                    />
                                ) : null;

                                const filterBar = (
                                    <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label={t('p.inbox.120')}>
                                        {([['active', t('p.inbox.121'), activeCreated.length], ['done', t('teacher_page.bus_status_completed'), doneCreated.length]] as const).map(([key, label, cnt]) => (
                                            <button
                                                key={key}
                                                type="button"
                                                role="tab"
                                                aria-selected={createdTaskFilter === key}
                                                onClick={() => setCreatedTaskFilter(key)}
                                                className={cn(
                                                    "px-2 py-0.5 rounded-md text-[11px] font-bold border transition-all whitespace-nowrap",
                                                    createdTaskFilter === key
                                                        ? "bg-white text-indigo-700 border-indigo-300 shadow-2xs"
                                                        : "bg-slate-50 text-slate-500 border-transparent hover:text-slate-700"
                                                )}
                                            >
                                                {label} {cnt}
                                            </button>
                                        ))}
                                        <span className="text-[10px] text-slate-400 ml-1 truncate">
                                            {createdTaskFilter === 'active' ? t('p.inbox.122') : t('p.inbox.123')}
                                        </span>
                                    </div>
                                );

                                if (myCreatedList.length === 0) {
                                    return (
                                        <div className="space-y-1.5">
                                            {filterBar}
                                            {doneControls}
                                            <div className="bg-slate-50/60 border border-dashed border-slate-200 rounded-xl py-2.5 px-3 text-center text-slate-400 flex items-center justify-center gap-2">
                                                <Send className="w-4 h-4 text-slate-300 shrink-0" />
                                                <span className="text-xs font-medium">{createdTaskFilter === 'done' ? (hiddenCreated.length > 0 ? t('p.inbox.124') : t('p.inbox.125')) : t('p.inbox.126')}</span>
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                    <div className="space-y-1.5 flex-1 min-h-0 flex flex-col">
                                    {filterBar}
                                    {doneControls}
                                    <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-1 scrollbar-thin">
                                        {myCreatedList.map((task) => {
                                            const emails = task.targetEmails || [];
                                            const targetNames = task.targetNames || {};
                                            const submissions = task.submissions || {};

                                            // 학년별 배정 업무인 경우
                                            const seenGrades = new Set<string>();
                                            Object.entries(targetNames).forEach(([email, name]) => {
                                                const match = name.match(/([1-6])학년/);
                                                if (match) seenGrades.add(match[1]);
                                            });

                                            let total = 0;
                                            let submittedCount = 0;

                                            if (seenGrades.size > 0) {
                                                total = seenGrades.size;
                                                seenGrades.forEach(g => {
                                                    const isSub = Object.entries(submissions).some(([k, s]) => String(s.grade) === g || k.endsWith(`_${g}`));
                                                    if (isSub) submittedCount++;
                                                });
                                            } else {
                                                const uniqueEmails = [...new Set(emails.map(e => e.toLowerCase()))];
                                                total = uniqueEmails.length;
                                                uniqueEmails.forEach(email => {
                                                    const isSub = !!submissions[email] || Object.values(submissions).some(s => s.submitterEmail?.toLowerCase() === email);
                                                    if (isSub) submittedCount++;
                                                });
                                            }

                                            total = Math.max(total, 1);
                                            submittedCount = Math.min(submittedCount, total);
                                            const pct = Math.min(100, Math.round((submittedCount / total) * 100));

                                            return (
                                                <div 
                                                    key={task.id} 
                                                    className="p-2 rounded-xl border border-slate-200 bg-white shadow-xs hover:border-indigo-300 transition-all flex items-center justify-between gap-2"
                                                >
                                                    <div className="space-y-0.5 min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5">
                                                            {task.category === 'routine' && (
                                                                <Badge className="bg-purple-600 text-white text-[9px] px-1 py-0 font-bold flex items-center gap-0.5">
                                                                    <Repeat className="w-2.5 h-2.5" />
                                                                    <span>{task.routineConfig?.cycle === 'weekly' ? t('p.inbox.127') : t('p.inbox.128')}</span>
                                                                </Badge>
                                                            )}
                                                            <span className="text-[10px] text-slate-500 font-semibold">
                                                                {t('p.inbox.129', { submittedCount, total, pct })}
                                                            </span>
                                                            {task.status === 'completed' && (
                                                                <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0 font-bold">
                                                                    {t('p.inbox.130')}
                                                                </Badge>
                                                            )}
                                                            {task.status === 'closed' && (
                                                                <Badge variant="outline" className="bg-slate-100 text-slate-600 border-slate-300 text-[9px] px-1.5 py-0 font-semibold">
                                                                    {t('p.inbox.131')}
                                                                </Badge>
                                                            )}
                                                            <span className="text-[10px] text-rose-600">
                                                                {t('p.inbox.132', { deadline: task.deadline })}
                                                            </span>
                                                        </div>
                                                        <h4 className="font-bold text-slate-900 text-xs truncate">{task.title}</h4>
                                                    </div>

                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                    {createdTaskFilter === 'done' && (
                                                        <TaskHideButton
                                                            hidden={isTaskHiddenFor(task, myEmail)}
                                                            onClick={() => setTasksHidden([task.id], !isTaskHiddenFor(task, myEmail))}
                                                        />
                                                    )}
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setViewingSubmissionsTask(task)}
                                                        className="h-6 px-2 text-[10px] font-bold rounded-lg border-indigo-200 text-indigo-700 hover:bg-indigo-50 shrink-0"
                                                    >
                                                        {t('p.inbox.133')}
                                                    </Button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    </div>
                                );
                            })()}
                        </div>
                    </div>
                </Card>
            </div>

            {/* ── 부서 업무 생성 / 제출 / 현황 다이얼로그 모달 ── */}
            {isCreateTaskOpen && (
                <CreateDepartmentTaskDialog 
                    open={isCreateTaskOpen}
                    onOpenChange={setIsCreateTaskOpen}
                    orgData={orgData}
                    allTeachers={allFaculty}
                />
            )}

            {isCreateWeeklyScheduleOpen && (
                <CreateWeeklyScheduleDialog 
                    open={isCreateWeeklyScheduleOpen}
                    onOpenChange={setIsCreateWeeklyScheduleOpen}
                    orgData={orgData}
                    userDept={myBelongingInfo.department || profile?.dept}
                />
            )}

            {isCreateProposalOpen && (
                <CreateWeeklyProposalDialog 
                    open={isCreateProposalOpen}
                    onOpenChange={setIsCreateProposalOpen}
                    orgData={orgData}
                    userDept={myBelongingInfo.department || profile?.dept}
                />
            )}

            {reviewingProposal && (
                <ReviewWeeklyProposalDialog 
                    open={!!reviewingProposal}
                    proposal={reviewingProposal}
                    onOpenChange={(open) => !open && setReviewingProposal(null)}
                />
            )}

            <SubmitDepartmentTaskDialog 
                task={submittingTask}
                open={!!submittingTask}
                onOpenChange={(open) => !open && setSubmittingTask(null)}
            />

            <TaskSubmissionsDialog 
                task={viewingSubmissionsTask ? (deptTasks.find(t => t.id === viewingSubmissionsTask.id) || viewingSubmissionsTask) : null}
                open={!!viewingSubmissionsTask}
                onOpenChange={(open) => !open && setViewingSubmissionsTask(null)}
            />

            {/* 스쿨버스 이동 분기 선택 다이얼로그 */}
            <Dialog open={isBusDialogOpen} onOpenChange={setIsBusDialogOpen}>
              <DialogContent className="sm:max-w-md p-6">
                <DialogHeader className="text-center">
                  <DialogTitle className="text-lg font-bold flex items-center justify-center gap-2">
                    <Bus className="h-5 w-5 text-blue-500" />{t('p.inbox.134')}
                  </DialogTitle>
                  <DialogDescription className="text-xs pt-1">
                    {t('p.inbox.135')}
                  </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col gap-3 py-4">
                  <Button 
                    className="h-12 justify-start px-4 text-left font-semibold text-sm border-blue-100 hover:bg-blue-50/50" 
                    variant="outline"
                    onClick={() => {
                      setIsBusDialogOpen(false);
                      router.push("/admin/bus");
                    }}
                  >
                    <ShieldAlert className="mr-3 h-5 w-5 text-blue-600 shrink-0" />
                    <div className="flex flex-col">
                      <span>{t('p.inbox.136')}</span>
                      <span className="text-[11px] text-muted-foreground font-normal">{t('p.inbox.137')}</span>
                    </div>
                  </Button>
                  <Button 
                    className="h-12 justify-start px-4 text-left font-semibold text-sm border-slate-100 hover:bg-slate-50" 
                    variant="outline"
                    onClick={() => {
                      setIsBusDialogOpen(false);
                      router.push("/teacher/bus");
                    }}
                  >
                    <Navigation className="mr-3 h-5 w-5 text-slate-500 shrink-0" />
                    <div className="flex flex-col">
                      <span>{t('p.inbox.138')}</span>
                      <span className="text-[11px] text-muted-foreground font-normal">{t('p.inbox.139')}</span>
                    </div>
                  </Button>
                </div>
              </DialogContent>
            </Dialog>

            {/* 방과후학교 이동 분기 선택 다이얼로그 */}
            <Dialog open={isAfterschoolDialogOpen} onOpenChange={setIsAfterschoolDialogOpen}>
              <DialogContent className="sm:max-w-md p-6">
                <DialogHeader className="text-center">
                  <DialogTitle className="text-lg font-bold flex items-center justify-center gap-2">
                    <BookOpen className="h-5 w-5 text-teal-500" />{t('p.inbox.140')}
                  </DialogTitle>
                  <DialogDescription className="text-xs pt-1">
                    {t('p.inbox.141')}
                  </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col gap-3 py-4">
                  <Button 
                    className="h-12 justify-start px-4 text-left font-semibold text-sm border-teal-100 hover:bg-teal-50/50" 
                    variant="outline"
                    onClick={() => {
                      setIsAfterschoolDialogOpen(false);
                      router.push("/admin/afterschool");
                    }}
                  >
                    <ShieldAlert className="mr-3 h-5 w-5 text-teal-600 shrink-0" />
                    <div className="flex flex-col">
                      <span>{t('p.inbox.142')}</span>
                      <span className="text-[11px] text-muted-foreground font-normal">{t('p.inbox.143')}</span>
                    </div>
                  </Button>
                  <Button 
                    className="h-12 justify-start px-4 text-left font-semibold text-sm border-slate-100 hover:bg-slate-50" 
                    variant="outline"
                    onClick={() => {
                      setIsAfterschoolDialogOpen(false);
                      router.push("/teacher/afterschool");
                    }}
                  >
                    <Navigation className="mr-3 h-5 w-5 text-slate-500 shrink-0" />
                    <div className="flex flex-col">
                      <span>{t('p.inbox.144')}</span>
                      <span className="text-[11px] text-muted-foreground font-normal">{t('p.inbox.145')}</span>
                    </div>
                  </Button>
                </div>
              </DialogContent>
            </Dialog>

            {/* 6. 유초등 주간교육계획 모달 다이얼로그 */}
            <WeeklyEducationPlanModal 
              open={isWeeklyPlanModalOpen}
              onOpenChange={setIsWeeklyPlanModalOpen}
              academicEvents={academicEvents}
              weeklySchedules={weeklySchedules}
              orgData={orgData}
            />

            {/* 7. 유초등 월간 교육활동 계획 모달 다이얼로그 */}
            <MonthlyEducationPlanModal 
              open={isMonthlyPlanModalOpen}
              onOpenChange={setIsMonthlyPlanModalOpen}
              academicEvents={academicEvents}
              weeklySchedules={weeklySchedules}
              orgData={orgData}
            />

            {/* 8. 대시보드 주요 업무 바로가기 개인화 설정 모달 */}
            <MajorTasksModal
              open={isMajorTasksModalOpen}
              onOpenChange={setIsMajorTasksModalOpen}
              selectedIds={effectiveMajorTaskIds}
              availableTasks={myAvailableTasks}
              userEmail={profile?.email}
              onSave={async (newIds) => {
                setSelectedMajorTaskIds(newIds);
                if (profile?.email) {
                  if (typeof updateProfile === 'function') {
                    updateProfile({ customMajorTaskIds: newIds });
                  }
                  await saveMajorTaskIds(newIds, profile.email);
                  toast({
                    title: t('p.inbox.146'),
                    description: t('p.inbox.147'),
                  });
                }
              }}
            />

            {/* 9. 주간 및 월간 교육일정 캘린더 동기화 모달 */}
            <ScheduleCalendarSyncModal
              open={isScheduleSyncModalOpen}
              onOpenChange={setIsScheduleSyncModalOpen}
              weeklySchedules={weeklySchedules}
              academicEvents={academicEvents}
            />
        </MainLayout>
    );
}
