'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import * as xlsx from 'xlsx';
import { getKisbusDb as db } from '@/lib/kisbus/firebase';
import { getDoc, doc, onSnapshot, DocumentSnapshot } from 'firebase/firestore';
import { 
    onBusesUpdate, onStudentsUpdate, onRoutesUpdate, onDestinationsUpdate, 
    onSuggestedDestinationsUpdate, onTeachersUpdate, onAfterSchoolTeachersUpdate,
    onSaturdayTeachersUpdate,
    onAfterSchoolClassesUpdate,
    getBuses, getStudents, getRoutes, getDestinations, getTeachers, getAfterSchoolTeachers,
    getSaturdayTeachers,
    getAfterSchoolClasses,
    updateStudentsInBatch, updateStudent, deleteStudentsInBatch,
    getGlobalSettings, updateGlobalSettings, updateBus, onGlobalSettingsUpdate,
    getAllGroupLeaderRecords
} from '@/lib/kisbus';
import type { Bus, Student, Route, Destination, Teacher, DayOfWeek, RouteType, AfterSchoolClass } from '@/lib/kisbus/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Trash2, Check, CheckCheck, Bell, ChevronDown, ChevronsUpDown, UserCog, Bus as BusIcon, Users, GraduationCap, Activity, Settings, Download, Send, Upload, Database, FileText, FilePlus, ShieldCheck, CheckCircle2, ChevronRight, PlusCircle, ArrowRightLeft, Loader2, Search, Users2 } from 'lucide-react';
import { executeTransferAfterschoolStudentsToBus, executeRevertTransferFromAfterschoolToBus } from '@/lib/kisbus/assignments';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MainLayout } from '@/components/layout/main-layout';
import { onDocConfigUpdate, saveDocConfig } from '@/lib/services/settingsService';
import { AcademicCalendarConfig } from '@/lib/types';
import { getRealtimeSemesterInfo, checkIsSchoolHoliday } from '@/lib/services/academicCalendarService';
import { Switch } from '@/components/ui/switch';
import type { DocConfig } from '@/lib/types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { useAuth } from '@/hooks/use-auth';
import { useTranslation } from '@/hooks/use-translation';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { cn, normalizeString, getStudentName } from '@/lib/kisbus/utils';
import { getOrgStructure, onAfterschoolCoursesUpdate, onAfterschoolEnrollmentsUpdate, onTeacherApplySettingsUpdate } from '@/lib/services/settingsService';
import { onMasterStudentsUpdate } from '@/lib/services/masterStudentService';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { getUsersDirectory, getTeacherSignaturesDirectory } from '@/lib/services/userService';
import { getTeacherStampSignature, isActualSignature } from '@/lib/safety/stampHelper';

/** 등록 서명 이미지를 근무 내역서용 소형 PNG(최대 180×60)로 축소한다. 실패 시 원본 반환. */
async function shrinkSignatureImage(src: string): Promise<string> {
    if (typeof window === 'undefined') return src;
    try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('signature load failed'));
            img.src = src;
        });
        const scale = Math.min(1, 180 / (img.naturalWidth || 180), 60 / (img.naturalHeight || 60));
        const w = Math.max(1, Math.round((img.naturalWidth || 240) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 80) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return src;
        ctx.drawImage(img, 0, 0, w, h);
        const out = canvas.toDataURL('image/png');
        return out.length < src.length ? out : src;
    } catch {
        return src;
    }
}
import type { OrgStructure, UserProfile } from '@/lib/types';

import { BusRegistrationTab } from './components/bus-registration-tab';
import { TeacherManagementTab } from './components/teacher-management-tab';
import { BusConfigurationTab } from './components/bus-configuration-tab';
import { StudentManagementTab } from './components/student-management-tab';
import { AdminPageFilter } from './components/admin-page-filter';
import { NotificationManagementTab } from './components/notification-management-tab';
import { BusFareManagementTab } from './components/bus-fare-tab';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const sortBuses = (buses: Bus[]): Bus[] => {
  return [...buses].sort((a, b) => {
    const numA = parseInt((a.name || '').replace(/\D/g, ''), 10);
    const numB = parseInt((b.name || '').replace(/\D/g, ''), 10);
    if (!isNaN(numA) && !isNaN(numB)) {
      return numA - numB;
    }
    return (a.name || '').localeCompare(b.name || '', 'ko');
  });
};

const sortDestinations = (destinations: Destination[]): Destination[] => {
    return destinations.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
};

import { AfterSchoolManagementTab } from './components/after-school-management-tab';
import { DEFAULT_GATE_DUTY_ALLOWANCE_VND, resolveGateDutyAllowance, resolveLedgerAutoSignature } from './components/morning-gate-duty-tab';

const AdminPageContent: React.FC<{
    buses: Bus[];
    students: Student[];
    routes: Route[];
    destinations: Destination[];
    suggestedDestinations: Destination[];
    teachers: Teacher[];
    afterSchoolTeachers: Teacher[];
    saturdayTeachers: Teacher[];
    afterSchoolClasses: AfterSchoolClass[];
    pendingStudents: Student[];
    semesterMode: 'regular' | 'vacation';
    activeSystemMode: 'regular' | 'vacation';
    onSemesterModeChange: (mode: 'regular' | 'vacation') => void;
    onApplySystemMode: () => Promise<void>;
    onOpenBusDocModal?: () => void;
    transferState?: { isTransferred?: boolean; lastDualAssignedAt?: string; transferredAt?: string; affectedCount?: number } | null;
    /** 방과후학교 운영 종료 상태: 방과후 노선·방과후 조회를 숨김 (다음 학기 운영 준비를 시작하면 다시 보임) */
    afterschoolClosed?: boolean;
}> = ({
    buses,
    students,
    routes,
    destinations,
    suggestedDestinations,
    teachers,
    afterSchoolTeachers,
    saturdayTeachers,
    afterSchoolClasses,
    pendingStudents,
    semesterMode,
    activeSystemMode,
    onSemesterModeChange,
    onApplySystemMode,
    onOpenBusDocModal,
    transferState,
    afterschoolClosed = false,
}) => {
    const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
    const [selectedDay, setSelectedDay] = useState<DayOfWeek>('Monday');
    const [selectedRouteType, setSelectedRouteType] = useState<RouteType>('Morning');
    const [activeTab, setActiveTab] = useState('student-management');
    const [selectedGlobalStudent, setSelectedGlobalStudent] = useState<Student | null>(null);
    const [globalSearchQuery, setGlobalSearchQuery] = useState('');
    const [isStudentRosterOpen, setIsStudentRosterOpen] = useState(false);
    const [docConfig, setDocConfig] = useState<Partial<DocConfig>>({});
    const { toast } = useToast();
    const { t } = useTranslation();
    const router = useRouter();
    const [isClient, setIsClient] = useState(false);

    useEffect(() => {
        setIsClient(true);
        const unsub = onDocConfigUpdate((cfg) => {
            setDocConfig(cfg);
        });
        return () => unsub();
    }, []);

    useEffect(() => {
        if (selectedGlobalStudent) {
            const updated = students.find(s => s.id === selectedGlobalStudent.id);
            if (updated && (updated.number !== selectedGlobalStudent.number || updated.siblingGroupId !== selectedGlobalStudent.siblingGroupId)) {
                setSelectedGlobalStudent(updated);
            }
        }
    }, [students]);

    const filteredBuses = useMemo(() => {
        return buses.filter(b => (b.semesterMode || 'regular') === semesterMode);
    }, [buses, semesterMode]);

    const filteredRoutes = useMemo(() => {
        return routes.filter(r => (r.semesterMode || 'regular') === semesterMode);
    }, [routes, semesterMode]);

    const globalSearchResults = useMemo(() => {
        if (!globalSearchQuery.trim()) return [];
        const q = normalizeString(globalSearchQuery);
        return students.map(student => {
            const grade = (student.grade || '').toLowerCase();
            const cls = (student.class || '').toLowerCase();
            const gradeClass = normalizeString(grade + cls);
            const nameKo = normalizeString(student.nameKo || '');
            const nameEn = normalizeString(student.nameEn || '');
            const nameLegacy = normalizeString(student.name || '');
            const contact = student.contact?.replace(/\D/g, '') || '';
            let score = 0;
            if (gradeClass === q) score += 1000; else if (gradeClass.startsWith(q)) score += 800;
            if (nameKo.startsWith(q) || nameEn.startsWith(q) || nameLegacy.startsWith(q)) score += 500;
            else if (nameKo.includes(q) || nameEn.includes(q) || nameLegacy.includes(q)) score += 300;
            if (contact.startsWith(q)) score += 100; else if (contact.includes(q)) score += 50;
            return { student, score };
        }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).map(x => x.student).slice(0, 10);
    }, [students, globalSearchQuery]);
    
    useEffect(() => {
        if (semesterMode === 'vacation' && selectedRouteType === 'AfterSchool') {
            setSelectedRouteType('Morning');
        }
    }, [semesterMode, selectedRouteType]);

    // 방과후 운영 종료: 방과후 노선·방과후 조회 화면을 쓰지 않음
    useEffect(() => {
        if (!afterschoolClosed) return;
        if (selectedRouteType === 'AfterSchool') setSelectedRouteType('Afternoon');
        if (activeTab === 'after-school-management') setActiveTab('student-management');
    }, [afterschoolClosed, selectedRouteType, activeTab]);

    useEffect(() => {
        setIsClient(true);
        
        const now = new Date();
        const vTime = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
        const h = vTime.getHours();
        const d = vTime.getDay();

        let tDate = new Date(vTime);
        let tType: RouteType = 'Morning';

        if (d >= 1 && d <= 5) {
            if (h < 9) {
                tType = 'Morning';
            } else if (h < 16) {
                tType = 'Afternoon';
            } else if (h < 19) {
                tType = 'AfterSchool';
            } else {
                tDate.setDate(tDate.getDate() + (d === 5 ? 1 : 1));
                tType = 'Morning';
            }
        } else if (d === 6) {
            if (h < 9) {
                tType = 'Morning';
            } else if (h < 14) {
                tType = 'Afternoon';
            } else {
                tDate.setDate(tDate.getDate() + 2);
                tType = 'Morning';
            }
        } else {
            tDate.setDate(tDate.getDate() + 1);
            tType = 'Morning';
        }

        const dayIdx = (tDate.getDay() + 6) % 7;
        setSelectedDay(DAYS[dayIdx < 6 ? dayIdx : 0]);
        setSelectedRouteType(tType);
    }, []);

    const handleAcknowledgeAll = async () => {
        const pendingStudentIds = pendingStudents.map(s => s.id);
        if (pendingStudentIds.length === 0) return;

        try {
            await updateStudentsInBatch(pendingStudentIds.map(id => ({ id, data: { applicationStatus: 'reviewed' } })));
            toast({ title: t('success'), description: t('admin.new_applications.acknowledge_success') });
        } catch (error) {
            toast({ title: t('error'), description: t('admin.new_applications.acknowledge_error'), variant: "destructive" });
        }
    };
    
    const handleAcknowledgeSingle = async (studentId: string) => {
        try {
            await updateStudent(studentId, { applicationStatus: 'reviewed' });
            toast({ title: t('success'), description: t('p.admin.bus.288') });
        } catch (error) {
            toast({ title: t('error'), description: t('admin.new_applications.acknowledge_error'), variant: "destructive" });
        }
    };

    const handleDeleteSingle = async (studentId: string) => {
        try {
            await deleteStudentsInBatch([studentId]);
            toast({ title: t('success'), description: t('p.admin.bus.289') });
        } catch (error) {
            toast({ title: t('error'), description: t('p.admin.bus.290'), variant: "destructive" });
        }
    }

    const getDestinationName = (destId: string | null | undefined) => {
        if (!destId) return null;
        return destinations.find(d => d.id === destId)?.name || null;
    }

    const hasNewSuggestion = (student: Student) => {
        return student.suggestedMorningDestination || 
               student.suggestedAfternoonDestination || 
               student.suggestedSatMorningDestination || 
               student.suggestedSatAfternoonDestination;
    };

    const handleManageStudent = (student: Student) => {
        setActiveTab('student-management');
        setSelectedGlobalStudent(student);
        
        setTimeout(() => {
            const el = document.getElementById('student-management-panel');
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }, 150);
    };
    
    const activeBuses = (buses || []).filter(b => b.isActive !== false);
    const departedBuses = activeBuses.filter(b => b.status === 'departed');

    return (
        <div className="w-full min-w-0">
            <Tabs value={activeTab} onValueChange={setActiveTab} defaultValue="student-management" id="admin-tabs-root" className="w-full">
                {/* 스크롤 시 탭 및 필터 고정 - MainLayout의 <main> 스크롤 컨테이너 기준 top-0에 밀착하여 헤더 바로 아래 유격 원천 차단 */}
                <div className="sticky top-0 z-20 bg-background px-2.5 sm:px-4 md:px-6 py-2 space-y-2 border-b border-slate-200/50 shadow-xs">
                    {/* 데스크톱 전용 탭바 (모바일에서는 AdminPageFilter 내 기능 선택 드롭다운으로 대체) */}
                    <TabsList className={`hidden sm:grid ${afterschoolClosed ? 'grid-cols-5' : 'grid-cols-6'} h-auto w-full bg-slate-100 p-1 sm:p-1.5 rounded-2xl gap-1 border border-slate-200/80`}>
                        <TabsTrigger value="bus-registration" className="w-full text-[11px] sm:text-xs md:text-sm font-bold px-1 sm:px-2 py-1.5 sm:py-2 h-auto whitespace-nowrap rounded-xl transition-all shadow-none data-[state=active]:bg-white data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-slate-200/60">{t('admin.tabs.bus_registration')}</TabsTrigger>
                        <TabsTrigger value="teacher-management" className="w-full text-[11px] sm:text-xs md:text-sm font-bold px-1 sm:px-2 py-1.5 sm:py-2 h-auto whitespace-nowrap rounded-xl transition-all shadow-none data-[state=active]:bg-white data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-slate-200/60">{t('admin.tabs.teacher_management')}</TabsTrigger>
                        <TabsTrigger value="bus-configuration" className="w-full text-[11px] sm:text-xs md:text-sm font-bold px-1 sm:px-2 py-1.5 sm:py-2 h-auto whitespace-nowrap rounded-xl transition-all shadow-none data-[state=active]:bg-white data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-slate-200/60">{t('admin.tabs.bus_configuration')}</TabsTrigger>
                        <TabsTrigger value="student-management" className="w-full text-[11px] sm:text-xs md:text-sm font-bold px-1 sm:px-2 py-1.5 sm:py-2 h-auto whitespace-nowrap rounded-xl transition-all shadow-none data-[state=active]:bg-white data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-slate-200/60">{t('admin.tabs.student_management')}</TabsTrigger>
                        {!afterschoolClosed && (
                        <TabsTrigger value="after-school-management" className="w-full text-[11px] sm:text-xs md:text-sm font-bold px-1 sm:px-2 py-1.5 sm:py-2 h-auto whitespace-nowrap rounded-xl transition-all shadow-none data-[state=active]:bg-white data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-slate-200/60">
                            <span className="hidden sm:inline">{t('p.admin.bus.291')}</span>
                            <span className="inline sm:hidden">{t('p.admin.bus.components.admin_page_filter.9')}</span>
                        </TabsTrigger>
                        )}
                        <TabsTrigger value="fare-management" className="w-full text-[11px] sm:text-xs md:text-sm font-bold px-1 sm:px-2 py-1.5 sm:py-2 h-auto whitespace-nowrap rounded-xl transition-all shadow-none data-[state=active]:bg-white data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-slate-200/60">
                            <span className="hidden sm:inline">{t('p.admin.bus.components.admin_page_filter.10')}</span>
                            <span className="inline sm:hidden">{t('p.admin.bus.292')}</span>
                        </TabsTrigger>
                    </TabsList>

                    {/* 버스 설정 및 탑승 학생 관리 탭일 때 버스 요일 경로 필터가 함께 sticky로 고정됨 */}
                    {(activeTab === 'bus-configuration' || activeTab === 'student-management') ? (
                        <div className="animate-in fade-in duration-150">
                            <AdminPageFilter
                                buses={filteredBuses}
                                routes={filteredRoutes}
                                selectedBusId={selectedBusId}
                                setSelectedBusId={setSelectedBusId}
                                selectedDay={selectedDay}
                                setSelectedDay={setSelectedDay}
                                selectedRouteType={selectedRouteType}
                                setSelectedRouteType={setSelectedRouteType}
                                days={DAYS}
                                filterConfiguredBusesOnly={activeTab === 'student-management'}
                                showRouteStops={activeTab === 'student-management'}
                                destinations={destinations}
                                semesterMode={semesterMode}
                                hideAfterSchool={afterschoolClosed}
                                activeTab={activeTab}
                                onTabChange={setActiveTab}
                                rightContent={activeTab === 'student-management' ? (
                                    <div className="flex items-center gap-2 w-full sm:w-auto">
                                        {/* 전체 학생 검색창 */}
                                        <div className="relative flex-1 sm:w-52">
                                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                                            <Input
                                                type="search"
                                                placeholder={t('admin.student_management.search.placeholder')}
                                                className="pl-8 h-9 sm:h-10 text-xs sm:text-sm w-full"
                                                value={globalSearchQuery}
                                                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                                            />
                                            {globalSearchResults.length > 0 && globalSearchQuery && (
                                                <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-card border rounded-xl shadow-lg max-h-60 overflow-y-auto overscroll-contain">
                                                    {globalSearchResults.map(student => (
                                                        <div
                                                            key={student.id}
                                                            className="px-3 py-2 text-sm hover:bg-accent rounded-lg cursor-pointer flex justify-between items-center gap-2"
                                                            onClick={() => {
                                                                setSelectedGlobalStudent(student);
                                                                setGlobalSearchQuery('');
                                                            }}
                                                        >
                                                            <span className="font-medium">{student.nameKo || student.nameEn || student.name}</span>
                                                            <span className="text-xs text-muted-foreground shrink-0">{student.grade} {student.class}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        {/* 학생명단 관리 버튼 */}
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-9 sm:h-10 shrink-0 text-xs sm:text-sm font-semibold"
                                            onClick={() => setIsStudentRosterOpen(true)}
                                        >
                                            <Users2 className="w-3.5 h-3.5 sm:mr-1.5" />
                                            <span className="hidden sm:inline">{t('p.admin.bus.components.student_management_tab.126')}</span>
                                        </Button>
                                    </div>
                                ) : undefined}
                            />
                        </div>
                    ) : (
                        /* 모바일 전용: 필터가 없는 탭(버스 등록, 교사 관리, 방과후 조회, 요금)에서도 다른 기능으로 즉시 이동할 수 있도록 기능 선택 드롭다운 제공 */
                        <div className="sm:hidden w-full">
                            <Select value={activeTab} onValueChange={setActiveTab}>
                                <SelectTrigger className="w-full h-9 px-3 text-xs font-semibold bg-slate-50 border-slate-200">
                                    <SelectValue placeholder={t('p.admin.bus.components.admin_page_filter.7')} />
                                </SelectTrigger>
                                <SelectContent position="popper" side="bottom" sideOffset={4}>
                                    <SelectItem value="bus-registration">{t('admin.tabs.bus_registration')}</SelectItem>
                                    <SelectItem value="teacher-management">{t('admin.tabs.teacher_management')}</SelectItem>
                                    <SelectItem value="bus-configuration">{t('admin.tabs.bus_configuration')}</SelectItem>
                                    <SelectItem value="student-management">{t('p.admin.bus.components.admin_page_filter.8')}</SelectItem>
                                    {!afterschoolClosed && <SelectItem value="after-school-management">{t('p.admin.bus.components.admin_page_filter.9')}</SelectItem>}
                                    <SelectItem value="fare-management">{t('p.admin.bus.components.admin_page_filter.10')}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                </div>

                {/* 🌟 본문 영역 패딩 */}
                <div className="px-2.5 sm:px-4 md:px-6 pt-2 sm:pt-3 pb-8">
                    {pendingStudents.length > 0 && (
                        <Collapsible defaultOpen={true} className="mb-6">
                            <Alert>
                                <Bell className="h-4 w-4" />
                                <div className="flex justify-between items-center w-full">
                                    <div className="flex items-center gap-2">
                                        <AlertTitle>{t('admin.new_applications.title')}</AlertTitle>
                                        <Badge variant="destructive">{t('c.teacher.homeroom.seating.StudentDetailModal.62', { length: pendingStudents.length })}</Badge>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button size="sm" onClick={handleAcknowledgeAll}>
                                            <CheckCheck className="mr-2 h-4 w-4" /> {t('admin.new_applications.acknowledge_all')}
                                        </Button>
                                        <CollapsibleTrigger asChild>
                                            <Button variant="ghost" size="sm">
                                                <ChevronsUpDown className="h-4 w-4" />
                                            </Button>
                                        </CollapsibleTrigger>
                                    </div>
                                </div>
                                <AlertDescription>{t('admin.new_applications.description', { count: pendingStudents.length })}</AlertDescription>
                            </Alert>
                            <CollapsibleContent className="mt-2 space-y-2">
                                {pendingStudents.map(student => (
                                    <Card key={student.id} className="p-4">
                                        <div className="flex justify-between items-center">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-lg">{student.name}</span>
                                                    <Badge variant="outline">{t('p.parents.bus.student.student_page_content.4', { grade: student.grade, class: student.class })}</Badge>
                                                    <span className="text-xs text-muted-foreground">({student.contact})</span>
                                                </div>
                                                <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                                                    {student.morningDestinationId && <div>{t('p.admin.bus.293', { v: getDestinationName(student.morningDestinationId) })}</div>}
                                                    {student.afternoonDestinationId && <div>{t('p.admin.bus.294', { v: getDestinationName(student.afternoonDestinationId) })}</div>}
                                                    {student.satMorningDestinationId && <div>{t('p.admin.bus.295', { v: getDestinationName(student.satMorningDestinationId) })}</div>}
                                                    {student.satAfternoonDestinationId && <div>{t('p.admin.bus.296', { v: getDestinationName(student.satAfternoonDestinationId) })}</div>}
                                                    {hasNewSuggestion(student) && (
                                                        <div className="text-primary font-medium flex items-center gap-1 mt-1">
                                                            <Badge variant="secondary" className="text-[10px] bg-primary/10 text-primary border-primary/20">{t('p.admin.bus.297')}</Badge>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex gap-2">
                                                <Button size="sm" variant="secondary" onClick={() => handleManageStudent(student)}>
                                                    <UserCog className="mr-1 h-3 w-3" /> {' '}{t('c.document_form.155')}
                                                </Button>
                                                <Button size="sm" variant="outline" onClick={() => handleAcknowledgeSingle(student.id)}>
                                                    <Check className="mr-1 h-3 w-3" /> {' '}{t('confirm')}
                                                </Button>
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <Button size="sm" variant="destructive">
                                                            <Trash2 className="mr-1 h-3 w-3" /> {' '}{t('delete')}
                                                        </Button>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>{t('p.admin.bus.298')}</AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                {t('p.admin.bus.299', { name: student.name })}
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                                                            <AlertDialogAction onClick={() => handleDeleteSingle(student.id)}>{t('delete')}</AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            </div>
                                        </div>
                                    </Card>
                                ))}
                            </CollapsibleContent>
                        </Collapsible>
                    )}

                    <TabsContent value="bus-registration" className="mt-0">
                        <BusRegistrationTab buses={filteredBuses} routes={filteredRoutes} destinations={destinations} semesterMode={semesterMode} />
                    </TabsContent>
                    <TabsContent value="teacher-management" className="mt-0">
                        <TeacherManagementTab teachers={teachers} afterSchoolTeachers={afterSchoolTeachers} saturdayTeachers={saturdayTeachers} buses={filteredBuses} routes={filteredRoutes} destinations={destinations} semesterMode={semesterMode} />
                    </TabsContent>
                    <TabsContent value="bus-configuration" className="mt-0">
                        <BusConfigurationTab
                            buses={filteredBuses}
                            routes={filteredRoutes}
                            destinations={destinations}
                            suggestedDestinations={suggestedDestinations}
                            selectedDay={selectedDay}
                            selectedRouteType={selectedRouteType}
                            selectedBusId={selectedBusId}
                            students={students}
                            semesterMode={semesterMode}
                        />
                    </TabsContent>

                <TabsContent value="student-management" className="mt-0">
                    <div id="student-management-panel" className="scroll-mt-20">
                        <StudentManagementTab 
                            students={students} 
                            buses={filteredBuses}
                            routes={filteredRoutes} 
                            destinations={destinations}
                            selectedBusId={selectedBusId}
                            onSelectBusId={setSelectedBusId}
                            selectedDay={selectedDay}
                            selectedRouteType={selectedRouteType}
                            days={DAYS}
                            selectedGlobalStudent={selectedGlobalStudent}
                            setSelectedGlobalStudent={setSelectedGlobalStudent}
                            afterSchoolClasses={afterSchoolClasses}
                            teachers={teachers}
                            afterSchoolTeachers={afterSchoolTeachers}
                            saturdayTeachers={saturdayTeachers}
                            semesterMode={semesterMode}
                            isTransferred={transferState?.isTransferred === true}
                            globalSearchQuery={globalSearchQuery}
                            setGlobalSearchQuery={setGlobalSearchQuery}
                            globalSearchResults={globalSearchResults}
                            isStudentRosterOpen={isStudentRosterOpen}
                            setIsStudentRosterOpen={setIsStudentRosterOpen}
                        />
                    </div>
                </TabsContent>

                <TabsContent value="after-school-management" className="mt-6">
                    <AfterSchoolManagementTab
                        afterSchoolClasses={afterSchoolClasses}
                        students={students}
                        buses={filteredBuses}
                        routes={filteredRoutes}
                        teachers={teachers}
                        afterSchoolTeachers={afterSchoolTeachers}
                        destinations={destinations}
                        semesterMode={semesterMode}
                    />
                </TabsContent>
                <TabsContent value="fare-management" className="mt-6">
                    <BusFareManagementTab
                        students={students}
                        destinations={destinations}
                        academicCalendar={docConfig?.academicCalendar}
                    />
                </TabsContent>
                </div>
            </Tabs>
        </div>
    );
};

const AdminSettingsDialogContent: React.FC<{
    buses: Bus[];
    students: Student[];
    routes: Route[];
    destinations: Destination[];
    teachers: Teacher[];
    afterSchoolClasses: AfterSchoolClass[];
    onClose: () => void;
}> = ({ buses, students, routes, destinations, teachers, afterSchoolClasses, onClose }) => {
    const { toast } = useToast();
    const { t } = useTranslation();
    const [announcement, setAnnouncement] = useState('');
    const [contactPhone, setContactPhone] = useState('');
    const [settingsLoading, setSettingsLoading] = useState(false);
    const [XLSXLib, setXLSXLib] = useState<any>(null);
    
    // Zalo refs & upload states
    const zaloFileRef = useRef<HTMLInputElement>(null);
    const [zaloUploading, setZaloUploading] = useState(false);

    // Restore refs & restore states
    const restoreFileRef = useRef<HTMLInputElement>(null);
    const [restoring, setRestoring] = useState(false);

    // Lazy load XLSX on component mount to prevent SSR and runtime ChunkLoadErrors
    useEffect(() => {
        import('xlsx').then(mod => {
            setXLSXLib(mod);
        }).catch(err => {
            console.error("XLSX loading error:", err);
        });
    }, []);

    const [enableCumulativeStats, setEnableCumulativeStats] = useState<boolean>(true);
    const [statsToggleLoading, setStatsToggleLoading] = useState(false);

    // Load global settings & docConfig
    useEffect(() => {
        const loadSettings = async () => {
            try {
                const settings = await getGlobalSettings();
                if (settings?.contactPhone) {
                    setContactPhone(settings.contactPhone);
                }
                const cfg = await import('@/lib/services/settingsService').then(m => m.getDocConfig());
                if (cfg && typeof cfg.enableCumulativeStats === 'boolean') {
                    setEnableCumulativeStats(cfg.enableCumulativeStats);
                } else {
                    setEnableCumulativeStats(true); // 기본값 true
                }
            } catch (e) {
                console.error("Error loading settings:", e);
            }
        };
        loadSettings();
    }, []);

    const handleToggleCumulativeStats = async (checked: boolean) => {
        setStatsToggleLoading(true);
        try {
            const { saveDocConfig } = await import('@/lib/services/settingsService');
            await saveDocConfig({ enableCumulativeStats: checked });
            setEnableCumulativeStats(checked);
            toast({
                title: t('p.admin.bus.300'),
                description: checked 
                    ? t('p.admin.bus.301') 
                    : t('p.admin.bus.302')
            });
        } catch (e) {
            toast({ title: t('c.teacher.homeroom.ParentConsultationTab.11'), description: t('c.teacher.homeroom.ParentConsultationTab.18'), variant: "destructive" });
        } finally {
            setStatsToggleLoading(false);
        }
    };

    const handleSaveSettings = async () => {
        setSettingsLoading(true);
        try {
            await updateGlobalSettings({ contactPhone });
            toast({ title: t('c.sidebar_shortcuts_modal.3'), description: t('p.admin.bus.303') });
        } catch (e) {
            toast({ title: t('c.teacher.homeroom.ParentConsultationTab.11'), description: t('c.batch_document_print_modal.13'), variant: "destructive" });
        } finally {
            setSettingsLoading(false);
        }
    };

    const handleExportBackup = () => {
        try {
            const backupData = {
                buses,
                students,
                routes,
                destinations,
                teachers,
                afterSchoolClasses,
                exportedAt: new Date().toISOString(),
                version: '1.0'
            };
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
            const downloadAnchor = document.createElement('a');
            downloadAnchor.setAttribute("href", dataStr);
            downloadAnchor.setAttribute("download", `kis_schoolbus_backup_${format(new Date(), 'yyyyMMdd_HHmmss')}.json`);
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
            toast({ title: t('p.admin.bus.304'), description: t('p.admin.bus.305') });
        } catch (e) {
            toast({ title: t('p.admin.bus.306'), description: t('p.admin.bus.307'), variant: "destructive" });
        }
    };

    const handleSendBroadcast = () => {
        if (!announcement.trim()) return;
        toast({
            title: t('p.admin.bus.308'),
            description: `"${announcement.slice(0, 20)}${announcement.length > 20 ? '...' : ''}" 공지 알림이 전송되었습니다.`
        });
        setAnnouncement('');
        onClose();
    };

    const handleDownloadZaloTemplate = () => {
        if (!XLSXLib) {
            toast({ title: t('error'), description: t('p.admin.bus.309'), variant: 'destructive' });
            return;
        }
        try {
            const headers = ["버스 번호", "ZALO LINK"];
            const examples = [
                ["1", "https://zalo.me/g/ftegsz645"],
                ["2", "https://zalo.me/g/vjluda415"],
                ["15A", "https://zalo.me/g/cuponj551"]
            ];
            const wsData = [headers, ...examples];
            const ws = XLSXLib.utils.aoa_to_sheet(wsData);
            const wb = XLSXLib.utils.book_new();
            XLSXLib.utils.book_append_sheet(wb, ws, "ZALO_등록_템플릿");
            XLSXLib.writeFile(wb, "zalo_template.xlsx");
        } catch (err) {
            console.error(err);
            toast({ title: t('error'), description: t('p.admin.bus.311'), variant: 'destructive' });
        }
    };

    const handleZaloUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (!XLSXLib) {
            toast({ title: t('error'), description: t('p.admin.bus.312'), variant: 'destructive' });
            return;
        }
        const file = event.target.files?.[0];
        if (!file) return;
        setZaloUploading(true);
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = new Uint8Array(e.target?.result as ArrayBuffer);
                const workbook = XLSXLib.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const results: any[] = XLSXLib.utils.sheet_to_json(worksheet, { defval: "" });

                let successCount = 0;
                let errorCount = 0;

                for (const row of results) {
                    const rawBusNum = (row['버스 번호'] || row['Bus Number'] || row['번호'] || '').toString().trim();
                    const zaloLink = (row['ZALO LINK'] || row['Zalo Link'] || row['링크'] || '').toString().trim();

                    if (!rawBusNum || !zaloLink) continue;

                    const cleanRowBusNum = rawBusNum.replace(/bus[-_\s]?/i, '').trim().toLowerCase();
                    const cleanRowDigits = rawBusNum.replace(/\D/g, '');

                    const foundBus = buses.find(b => {
                        const cleanBusName = b.name.replace(/bus[-_\s]?/i, '').trim().toLowerCase();
                        
                        // 1. 접두어 제거 후 문자열 완전 일치 비교 (예: "15A" === "15a")
                        if (cleanBusName === cleanRowBusNum || b.name.toLowerCase() === rawBusNum.toLowerCase()) {
                            return true;
                        }
                        
                        // 2. 패딩된 숫자 비교 지원 (예: "06"과 "6", "Bus-08"과 "8" 매칭)
                        const cleanBusDigits = b.name.replace(/\D/g, '');
                        if (cleanRowDigits && cleanBusDigits && parseInt(cleanRowDigits, 10) === parseInt(cleanBusDigits, 10)) {
                            return true;
                        }
                        
                        return false;
                    });

                    if (foundBus) {
                        await updateBus(foundBus.id, { zaloLink });
                        successCount++;
                    } else {
                        errorCount++;
                    }
                }

                toast({
                    title: t('p.admin.bus.313'),
                    description: t('p.admin.bus.314', { successCount, errorCount })
                });
            } catch (err: any) {
                toast({ title: t('p.admin.bus.315'), description: err.message, variant: "destructive" });
            } finally {
                setZaloUploading(false);
                if (zaloFileRef.current) zaloFileRef.current.value = "";
            }
        };
        reader.readAsArrayBuffer(file);
    };

    const handleRestoreBackup = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!window.confirm(t('p.admin.bus.316'))) {
            if (restoreFileRef.current) restoreFileRef.current.value = "";
            return;
        }

        setRestoring(true);
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const json = JSON.parse(e.target?.result as string);
                const { doc, setDoc } = await import('firebase/firestore');

                const keys = ['buses', 'students', 'routes', 'destinations', 'teachers', 'afterSchoolClasses'];
                const missingKeys = keys.filter(k => !json[k] || !Array.isArray(json[k]));
                if (missingKeys.length > 0) {
                    throw new Error(`백업 파일 형식이 올바르지 않습니다. (누락된 키: ${missingKeys.join(', ')})`);
                }

                const { dismiss } = toast({ title: t('p.admin.bus.318'), description: t('p.admin.bus.319') });

                let totalRestored = 0;
                for (const colName of keys) {
                    const list = json[colName];
                    await Promise.all(list.map(async (item: any) => {
                        if (!item.id) return;
                        const { id, ...data } = item;
                        const docRef = doc(db(), colName, id);
                        await setDoc(docRef, data);
                        totalRestored++;
                    }));
                }

                dismiss();
                toast({ title: t('p.admin.bus.320'), description: t('p.admin.bus.321', { totalRestored }) });
            } catch (err: any) {
                toast({ title: t('p.admin.bus.322'), description: err.message, variant: "destructive" });
            } finally {
                setRestoring(false);
                if (restoreFileRef.current) restoreFileRef.current.value = "";
            }
        };
        reader.readAsText(file);
    };

    return (
        <DialogContent className="max-w-lg font-sans">
            <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-xl font-bold">
                    <Settings className="w-5 h-5 text-slate-700 animate-spin-slow" />
                    {t('p.admin.bus.323')}
                </DialogTitle>
                <DialogDescription>
                    {t('p.admin.bus.324')}
                </DialogDescription>
            </DialogHeader>

            <Tabs defaultValue="general" className="w-full mt-2">
                <TabsList className="grid grid-cols-3 w-full bg-slate-100 p-1 rounded-lg">
                    <TabsTrigger value="general" className="text-xs font-semibold py-2">{t('p.admin.bus.325')}</TabsTrigger>
                    <TabsTrigger value="zalo" className="text-xs font-semibold py-2">{t('p.admin.bus.326')}</TabsTrigger>
                    <TabsTrigger value="backup" className="text-xs font-semibold py-2">{t('p.admin.bus.327')}</TabsTrigger>
                </TabsList>

                {/* 1. 일반 설정 탭 */}
                <TabsContent value="general" className="space-y-4 py-3">
                    <div className="space-y-2 bg-slate-50/50 p-4 rounded-xl border border-slate-100">
                        <Label className="text-sm font-bold text-slate-800">{t('p.admin.bus.328')}</Label>
                        <p className="text-xs text-muted-foreground mb-2">{t('p.admin.bus.329')}</p>
                        <div className="flex gap-2">
                            <Input 
                                placeholder={t('p.admin.bus.330')} 
                                value={contactPhone}
                                onChange={(e) => setContactPhone(e.target.value)}
                                className="flex-1 text-sm h-9 bg-white"
                            />
                            <Button 
                                onClick={handleSaveSettings} 
                                size="sm" 
                                className="h-9 px-4 bg-slate-800 hover:bg-slate-700 text-white font-medium"
                                disabled={settingsLoading}
                            >
                                {settingsLoading ? t('c.teacher.inspection.InspectionForm.26') : t('save')}
                            </Button>
                        </div>
                    </div>

                    <div className="space-y-2 bg-slate-50/50 p-4 rounded-xl border border-slate-100">
                        <Label className="text-sm font-bold text-slate-800">{t('p.admin.bus.331')}</Label>
                        <p className="text-xs text-muted-foreground mb-2">{t('p.admin.bus.332')}</p>
                        <div className="flex gap-2">
                            <Input 
                                placeholder={t('p.admin.bus.333')} 
                                value={announcement}
                                onChange={(e) => setAnnouncement(e.target.value)}
                                className="flex-1 text-sm h-9 bg-white"
                            />
                            <Button onClick={handleSendBroadcast} size="sm" className="h-9 gap-1 bg-primary hover:bg-primary/95 text-white">
                                <Send className="w-3.5 h-3.5" />
                                {t('c.parents_apply.ConfirmSubmitModal.6')}
                            </Button>
                        </div>
                    </div>

                    {/* 연간 누계 자동 계산 기능 토글 */}
                    <div className="flex items-center justify-between bg-slate-50/50 p-4 rounded-xl border border-slate-100 gap-4">
                        <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                                <Label className="text-sm font-bold text-slate-800 cursor-pointer" htmlFor="cumulative-stats-toggle">
                                    {t('p.admin.bus.334')}
                                </Label>
                                <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0 font-bold", enableCumulativeStats ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-300")}>
                                    {enableCumulativeStats ? t('p.admin.bus.335') : t('p.admin.bus.336')}
                                </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                {t('p.admin.bus.337')}
                            </p>
                        </div>
                        <Switch
                            id="cumulative-stats-toggle"
                            checked={enableCumulativeStats}
                            onCheckedChange={handleToggleCumulativeStats}
                            disabled={statsToggleLoading}
                        />
                    </div>
                </TabsContent>

                {/* 2. ZALO 관리 탭 */}
                <TabsContent value="zalo" className="space-y-4 py-3">
                    <div className="space-y-3 bg-slate-50/50 p-4 rounded-xl border border-slate-100">
                        <Label className="text-sm font-bold text-slate-800">{t('p.admin.bus.338')}</Label>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            {t('p.admin.bus.339')}
                        </p>
                        
                        <div className="flex flex-col sm:flex-row gap-2 pt-2">
                            <Button onClick={handleDownloadZaloTemplate} variant="outline" size="sm" className="flex-1 text-xs gap-1.5 border-slate-200 bg-white">
                                <Download className="w-3.5 h-3.5 text-slate-600" />
                                {t('c.afterschool.teacher.AdminPanel.188')}
                            </Button>
                            
                            <Button 
                                onClick={() => zaloFileRef.current?.click()} 
                                size="sm" 
                                className="flex-1 text-xs gap-1.5 bg-blue-600 hover:bg-blue-750 text-white"
                                disabled={zaloUploading}
                            >
                                <Upload className="w-3.5 h-3.5" />
                                {zaloUploading ? t('c.document_form.187') : t('p.admin.bus.340')}
                            </Button>
                            <input 
                                type="file" 
                                ref={zaloFileRef} 
                                onChange={handleZaloUpload} 
                                accept=".xlsx" 
                                className="hidden" 
                            />
                        </div>
                    </div>

                    <div className="text-[11px] text-slate-500 bg-blue-50/30 p-3 rounded-lg border border-blue-100/50 leading-relaxed">
                        <strong>{t('p.admin.bus.343')}</strong><br />
                        - <strong>{t('afterschool.th_bus')}</strong> {' '}{t('p.admin.bus.341')}<br />
                        - <strong>ZALO LINK</strong> {' '}{t('p.admin.bus.342')}
                    </div>
                </TabsContent>

                {/* 3. 백업 & 복구 탭 */}
                <TabsContent value="backup" className="space-y-4 py-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2 bg-slate-50/50 p-4 rounded-xl border border-slate-100 flex flex-col justify-between">
                            <div>
                                <Label className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                                    <Download className="w-4 h-4 text-slate-600" />
                                    {t('p.admin.bus.344')}
                                </Label>
                                <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                                    {t('p.admin.bus.345')}
                                </p>
                            </div>
                            <Button onClick={handleExportBackup} variant="outline" size="sm" className="w-full mt-4 border-slate-200 bg-white">
                                {t('p.admin.bus.346')}
                            </Button>
                        </div>

                        <div className="space-y-2 bg-slate-50/50 p-4 rounded-xl border border-slate-100 flex flex-col justify-between">
                            <div>
                                <Label className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                                    <Upload className="w-4 h-4 text-slate-600" />
                                    {t('p.admin.bus.347')}
                                </Label>
                                <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                                    {t('p.admin.bus.348')}
                                </p>
                            </div>
                            <Button 
                                onClick={() => restoreFileRef.current?.click()} 
                                variant="destructive" 
                                size="sm" 
                                className="w-full mt-4"
                                disabled={restoring}
                            >
                                {restoring ? t('p.admin.bus.349') : t('p.admin.bus.350')}
                            </Button>
                            <input 
                                type="file" 
                                ref={restoreFileRef} 
                                onChange={handleRestoreBackup} 
                                accept=".json" 
                                className="hidden" 
                            />
                        </div>
                    </div>
                </TabsContent>
            </Tabs>

            <DialogFooter className="pt-2 border-t border-slate-100 mt-4">
                <Button variant="outline" onClick={onClose}>{t('close')}</Button>
            </DialogFooter>
        </DialogContent>
    );
};

export default function AdminPage() {
    const { user, profile, loading: authLoading } = useAuth();
    const router = useRouter();
    const [buses, setBuses] = useState<Bus[]>([]);
    const [students, setStudents] = useState<Student[]>([]);
    const [routes, setRoutes] = useState<Route[]>([]);
    const [destinations, setDestinations] = useState<Destination[]>([]);
    const [suggestedDestinations, setSuggestedDestinations] = useState<Destination[]>([]);
    const [afterSchoolClasses, setAfterSchoolClasses] = useState<AfterSchoolClass[]>([]);
    const [teachers, setTeachers] = useState<Teacher[]>([]);
    const [afterSchoolTeachers, setAfterSchoolTeachers] = useState<Teacher[]>([]);
    const [saturdayTeachers, setSaturdayTeachers] = useState<Teacher[]>([]);
    const [rawStudents, setRawStudents] = useState<Student[]>([]);
    const [masterStudents, setMasterStudents] = useState<MasterStudent[]>([]);
    const [afterschoolCourses, setAfterschoolCourses] = useState<any[]>([]);
    const [afterschoolEnrollments, setAfterschoolEnrollments] = useState<any[]>([]);
    const [dataLoading, setDataLoading] = useState(true);
    const [pendingStudents, setPendingStudents] = useState<Student[]>([]);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [activeSystemMode, setActiveSystemMode] = useState<'regular' | 'vacation'>('regular');
    const [adminViewMode, setAdminViewMode] = useState<'regular' | 'vacation'>('regular');
    const [hasLoadedInitialMode, setHasLoadedInitialMode] = useState(false);
    const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
    const { toast } = useToast();
    const { t } = useTranslation();
    
    const [docConfig, setDocConfig] = useState<Partial<DocConfig>>({});
    const [isBusDocModalOpen, setIsBusDocModalOpen] = useState(false);
    const [selectedBusDocType, setSelectedBusDocType] = useState<number | null>(null);
    const [docAcademicYear, setDocAcademicYear] = useState('2026');
    const [docSemesterName, setDocSemesterName] = useState('1학기');
    const [gateDutyAllowance, setGateDutyAllowance] = useState<number>(DEFAULT_GATE_DUTY_ALLOWANCE_VND);

    const [isLeaderModalOpen, setIsLeaderModalOpen] = useState(false);
    const [editableLeaders, setEditableLeaders] = useState<Array<{ id: string; busNo: string; grade: string; class: string; name: string; gender: string; hours: string }>>([]);
    const [newLeaderForm, setNewLeaderForm] = useState({ busNo: '', grade: '6', class: '1', name: '', gender: '여', hours: '8시간' });

    // 시스템 학사일정에 등록된 일정과 실시간 날짜를 기반으로 학년도/학기 자동 인식
    useEffect(() => {
        const unsub = onDocConfigUpdate((cfg) => {
            setDocConfig(cfg);
            if (cfg?.academicCalendar) {
                const realtimeSem = getRealtimeSemesterInfo(new Date(), cfg.academicCalendar);
                setDocAcademicYear(realtimeSem.yearStr);
                // 학사일정 학기명이 '2026학년도 2학기'처럼 학년도를 포함하면 제목에 학년도가 중복되므로 접두어 제거
                setDocSemesterName((realtimeSem.name || '').replace(/^\s*\d{4}\s*학년도\s*/, '').trim() || realtimeSem.name);
            }
        });
        return () => unsub();
    }, []);

    // 시스템에 설정된 활성 학년도/학기로 자동 동기화 (1학기 -> 2학기 자동 변경)
    useEffect(() => {
        const unsubDuty = onSnapshot(doc(db(), 'config', 'morningGateDutyMulti'), (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                setGateDutyAllowance(resolveGateDutyAllowance(data));
                const activeSemId = data?.activeSemesterId;
                if (activeSemId && data?.semesters?.[activeSemId]) {
                    const semInfo = data.semesters[activeSemId];
                    const yearMatch = semInfo.name.match(/\d{4}/);
                    if (yearMatch) setDocAcademicYear(yearMatch[0]);
                    if (semInfo.name.includes('2학기') || semInfo.id?.includes('_2')) {
                        setDocSemesterName('2학기');
                    } else if (semInfo.name.includes('여름') || semInfo.id?.includes('summer')) {
                        setDocSemesterName('여름방학');
                    } else if (semInfo.name.includes('겨울') || semInfo.id?.includes('winter')) {
                        setDocSemesterName('겨울방학');
                    } else {
                        setDocSemesterName('1학기');
                    }
                }
            }
        }, (err) => {
            console.warn('Morning gate duty config snapshot error:', err);
        });
        return () => unsubDuty();
    }, []);

    // 방과후학교 운영 단계 (운영 종료면 방과후 노선 관련 화면을 숨김)
    const [afterschoolClosed, setAfterschoolClosed] = useState(false);
    useEffect(() => {
        const unsub = onTeacherApplySettingsUpdate((s: any) => setAfterschoolClosed(s?.afterschoolStageStatus === 'CLOSED'));
        return () => unsub();
    }, []);
    const [transferState, setTransferState] = useState<{ isTransferred?: boolean; lastDualAssignedAt?: string; transferredAt?: string; affectedCount?: number } | null>(null);
    const [isTransferring, setIsTransferring] = useState(false);

    // 방과후 버스 노선 이동 상태 실시간 구독
    useEffect(() => {
        const unsubTransfer = onSnapshot(doc(db(), 'config', 'afterschool_bus_transfer_state'), (docSnap) => {
            if (docSnap.exists()) {
                setTransferState(docSnap.data() as any);
            } else {
                setTransferState(null);
            }
        }, (err) => {
            console.warn('Afterschool bus transfer state snapshot error:', err);
        });
        return () => unsubTransfer();
    }, []);

    const handleExecuteTransfer = async () => {
        if (!window.confirm(t('p.admin.bus.352'))) {
            return;
        }
        setIsTransferring(true);
        try {
            const res = await executeTransferAfterschoolStudentsToBus();
            if (res.success) {
                toast({
                    title: t('p.admin.bus.353'),
                    description: res.message
                });
            } else {
                toast({
                    title: t('notice'),
                    description: res.message,
                    variant: "destructive"
                });
            }
        } catch (e: any) {
            toast({
                title: t('p.admin.bus.354'),
                description: e.message || t('p.admin.bus.355'),
                variant: "destructive"
            });
        } finally {
            setIsTransferring(false);
        }
    };

    const handleRevertTransfer = async () => {
        if (!window.confirm(t('p.admin.bus.356'))) {
            return;
        }
        setIsTransferring(true);
        try {
            const res = await executeRevertTransferFromAfterschoolToBus();
            if (res.success) {
                toast({
                    title: t('p.admin.bus.357'),
                    description: res.message
                });
            } else {
                toast({
                    title: t('p.admin.bus.358'),
                    description: res.message,
                    variant: "destructive"
                });
            }
        } catch (e: any) {
            toast({
                title: t('p.admin.bus.358'),
                description: e.message || t('p.admin.bus.355'),
                variant: "destructive"
            });
        } finally {
            setIsTransferring(false);
        }
    };

    const handleToggleBusApply = async (checked: boolean) => {
        try {
            await saveDocConfig({ isBusApplyActive: checked });
            toast({
                title: checked ? t('p.admin.bus.359') : t('p.admin.bus.360'),
                description: checked ? t('p.admin.bus.361') : t('p.admin.bus.362')
            });
        } catch (err) {
            toast({ title: t('error'), description: t('p.admin.bus.363'), variant: "destructive" });
        }
    };
    
    useEffect(() => {
        if (!authLoading) {
            if (!user) {
                router.push('/login');
                return;
            }
            
            getOrgStructure().then(orgData => {
                const emailLower = (profile?.email || user?.email || '').toLowerCase();
                const busManagers = orgData?.busManagers || (orgData?.busManager ? [orgData.busManager] : []);
                const isBusManager = busManagers.some((m: string) => m.toLowerCase() === emailLower) || emailLower === 'bus@kshcm.net';
                const isSystemAdmin = profile?.isAdmin === true || emailLower === 'beside1s@kshcm.net';
                
                if (isSystemAdmin || isBusManager) {
                    setIsAuthorized(true);
                } else {
                    setIsAuthorized(false);
                    toast({
                        variant: 'destructive',
                        title: t('ui.layout.access_denied'),
                        description: t('p.admin.bus.364')
                    });
                    router.replace('/inbox');
                }
            }).catch(() => {
                if (profile?.isAdmin === true) {
                    setIsAuthorized(true);
                } else {
                    setIsAuthorized(false);
                    router.replace('/inbox');
                }
            });
        }
    }, [user, authLoading, profile, router, toast]);

    useEffect(() => {
        if (!user || authLoading || isAuthorized !== true) return;
        
        setDataLoading(true);
        const unsubscribers = [
            onBusesUpdate(data => setBuses(sortBuses(data))),
            onStudentsUpdate(data => {
                setRawStudents(data);
            }),
            onRoutesUpdate(setRoutes),
            onDestinationsUpdate(data => setDestinations(sortDestinations(data))),
            onSuggestedDestinationsUpdate(setSuggestedDestinations),
            onTeachersUpdate(data => setTeachers([...data].sort((a, b) => a.name.localeCompare(b.name, 'ko')))),
            onAfterSchoolTeachersUpdate(data => setAfterSchoolTeachers([...data].sort((a, b) => a.name.localeCompare(b.name, 'ko')))),
            onSaturdayTeachersUpdate(data => setSaturdayTeachers([...data].sort((a, b) => a.name.localeCompare(b.name, 'ko')))),
            onAfterschoolCoursesUpdate(setAfterschoolCourses),
            onAfterschoolEnrollmentsUpdate(setAfterschoolEnrollments),
            onMasterStudentsUpdate(setMasterStudents),
            onGlobalSettingsUpdate(data => {
                const mode = data?.semesterMode || 'regular';
                setActiveSystemMode(mode);
                setHasLoadedInitialMode(prev => {
                    if (!prev) {
                        setAdminViewMode(mode);
                    }
                    return true;
                });
            }),
        ];

        Promise.all([
            getBuses(),
            getStudents(),
            getRoutes(),
            getDestinations(),
            getTeachers(),
            getAfterSchoolTeachers(),
            getSaturdayTeachers(),
        ]).then(() => {
            setDataLoading(false);
        }).catch(error => {
            console.error("Error fetching initial data:", error);
            setDataLoading(false);
        });

        return () => {
            unsubscribers.forEach(unsubscribe => unsubscribe());
        };
    }, [user, authLoading, isAuthorized]);

    // 방과후학교 관리 콘솔 데이터와 스쿨버스 시스템 데이터 실시간 병합
    useEffect(() => {
        if (rawStudents.length === 0) return;

        // 1. 강좌 목록 연동
        const dayMap: Record<string, DayOfWeek> = {
            '월': 'Monday', '화': 'Tuesday', '수': 'Wednesday',
            '목': 'Thursday', '금': 'Friday', '토': 'Saturday'
        };

        const extractCourseDays = (course: any): string[] => {
            if (Array.isArray(course.classDays) && course.classDays.length > 0) return course.classDays;
            if (Array.isArray(course.days) && course.days.length > 0) return course.days;
            const text = `${course.period || ''} ${course.title || ''} ${course.schedule || ''} ${course.day || ''} ${course.classTime || ''}`;
            if (text.includes('토')) return ['토'];
            const days: string[] = [];
            if (text.includes('월')) days.push('월');
            if (text.includes('화')) days.push('화');
            if (text.includes('수')) days.push('수');
            if (text.includes('목')) days.push('목');
            if (text.includes('금')) days.push('금');
            return days;
        };

        const isVacationCourse = (course: any) => {
            if (course.semesterMode === 'vacation') return true;
            if (course.semesterMode === 'regular') return false;
            const text = `${course.period || ''} ${course.title || ''} ${course.semester || ''}`.toLowerCase();
            return text.includes('방학');
        };

        const convertedClasses: AfterSchoolClass[] = [];
        afterschoolCourses.forEach(course => {
            const isVac = isVacationCourse(course);
            const days = extractCourseDays(course);
            const targetDays = days.length > 0 ? (days.map(d => dayMap[d]).filter(Boolean) as DayOfWeek[]) : ['Monday' as DayOfWeek];
            targetDays.forEach(dayOfWeek => {
                convertedClasses.push({
                    id: course.id,
                    name: course.title,
                    dayOfWeek,
                    teacherId: null,
                    teacherName: course.instructorName || '',
                    semesterMode: isVac ? 'vacation' : 'regular'
                });
            });
        });
        setAfterSchoolClasses(convertedClasses);

        // 2. 학생 및 수강신청/버스 신청 정보 연동
        const clean = (str: any) => String(str || '').replace(/\s+/g, '').toLowerCase();
        const isCurrentVacation = adminViewMode === 'vacation';

        const merged = rawStudents.map(student => {
            const studentName = clean(student.nameKo || student.name || student.nameEn);
            const studentGrade = Number(student.grade);
            const studentClass = Number(student.class || student.classNum);

            const studentEmail = (student.studentEmail || '').toLowerCase().trim();

            // 유효한 수강신청만 필터링: CANCELLED 및 미확정(ENROLLED 외) 제외
            const studentEnrollments = afterschoolEnrollments.filter(e => {
                if (e.status === 'CANCELLED') return false;
                if (e.status && e.status !== 'ENROLLED' && e.status !== 'enrolled') return false;

                // 1. 고유 ID 우선 일치
                if (e.studentId && e.studentId === student.id) return true;

                // 2. 학생 이메일 고유 일치
                const eEmail = (e.studentEmail || (e as any).email || '').toLowerCase().trim();
                if (studentEmail && eEmail && studentEmail === eEmail) return true;

                // 3. 이름 + 학년 + 반 복합 일치 (grade/classNum 미기재 시 매칭 불가 처리)
                const eName = clean(e.name || e.studentName);
                const matchName = eName === studentName;
                const eGrade = e.grade ? Number(e.grade) : null;
                const eClass = e.classNum ? Number(e.classNum) : null;
                const matchGrade = eGrade !== null && eGrade === studentGrade;
                const matchClass = eClass !== null && eClass === studentClass;
                if (matchName && matchGrade && matchClass) return true;

                // 4. 반 정보 불일치 시: 이름+학년 일치 + 동일 학년 내 동명이인이 없는 경우만 허용
                if (matchName && matchGrade && eClass === null) {
                    const sameNameInGrade = rawStudents.filter(rs =>
                        clean(rs.nameKo || rs.name || rs.nameEn) === studentName &&
                        Number(rs.grade) === studentGrade
                    );
                    if (sameNameInGrade.length === 1) return true;
                }

                return false;
            });

            if (studentEnrollments.length === 0) {
                // 수강신청 없어도 마스터 학생 연동(출석번호, 형제자매 그룹) 적용
                const matchedMasterEarly = masterStudents.find(ms => {
                    if (studentEmail && ms.studentEmail && ms.studentEmail.toLowerCase().trim() === studentEmail) return true;
                    if (student.id && (ms.studentId === student.id || ms.id === student.id)) return true;
                    const mName = clean(ms.name || ms.nameKo || ms.nameEn);
                    return mName === studentName && Number(ms.grade) === studentGrade && Number(ms.classNum) === studentClass;
                });
                const earlyNumber = matchedMasterEarly?.studentNum
                    ? String(matchedMasterEarly.studentNum)
                    : (student.number ? String(student.number) : ((student as any).studentNum ? String((student as any).studentNum) : ''));
                const earlySiblingGroupId = matchedMasterEarly?.siblingGroupId || student.siblingGroupId || null;
                return {
                    ...student,
                    number: earlyNumber,
                    siblingGroupId: earlySiblingGroupId,
                    afterSchoolCourseTitle: '',
                    afterSchoolCourseTitles: [],
                    enrolledCourseTitles: [],
                    afterSchoolCoursesByDay: {},
                    afterSchoolClassIds: {},
                    afterSchoolDestinations: {},
                    vacationAfterSchoolClassIds: isCurrentVacation ? {} : (student.vacationAfterSchoolClassIds || {}),
                    vacationAfterSchoolDestinations: isCurrentVacation ? {} : (student.vacationAfterSchoolDestinations || {})
                };
            }

            const afterSchoolClassIds: Partial<Record<DayOfWeek, string | null>> = {};
            const afterSchoolDestinations: Partial<Record<DayOfWeek, string | null>> = {};
            const vacationAfterSchoolClassIds: Partial<Record<DayOfWeek, string | null>> = isCurrentVacation ? {} : { ...(student.vacationAfterSchoolClassIds || {}) };
            const vacationAfterSchoolDestinations: Partial<Record<DayOfWeek, string | null>> = isCurrentVacation ? {} : { ...(student.vacationAfterSchoolDestinations || {}) };
            const afterSchoolCoursesByDay: Partial<Record<DayOfWeek, { title: string; instructorName?: string; teachersText?: string }>> = {};
            const enrolledCourseTitles: string[] = [];

            studentEnrollments.forEach(enrollment => {
                const course = afterschoolCourses.find(c => c.id === enrollment.courseId);
                if (!course) return;

                const isVac = isVacationCourse(course);
                const cTitle = course?.title || enrollment.courseTitle || '';

                // 현재 화면의 semesterMode와 일치하는 학기의 강좌만 수강 목록에 포함
                if (isCurrentVacation === isVac) {
                    if (cTitle && !enrolledCourseTitles.includes(cTitle)) {
                        enrolledCourseTitles.push(cTitle);
                    }
                }

                const classDays = extractCourseDays(course);
                if (classDays.length === 0) return;

                const isSat = classDays.includes('토') || Boolean(
                    course.period?.includes('토') ||
                    course.title?.includes('토요') ||
                    course.title?.includes('토요일')
                );

                const targetDays = classDays.map((d: string) => dayMap[d]).filter(Boolean) as DayOfWeek[];

                if (isCurrentVacation === isVac) {
                    const teachers: string[] = [];
                    if (course.instructorName) teachers.push(course.instructorName.slice(0, 3));
                    if (course.assistantTeachers && course.assistantTeachers.length > 0) {
                        course.assistantTeachers.forEach((t: string) => teachers.push(t.slice(0, 3)));
                    }
                    const teachersText = teachers.length > 0 ? `(${teachers.join(',')})` : '';

                    targetDays.forEach(day => {
                        if (!afterSchoolCoursesByDay[day] && cTitle) {
                            afterSchoolCoursesByDay[day] = {
                                title: cTitle,
                                instructorName: course.instructorName,
                                teachersText
                            };
                        }
                    });
                }

                // 신청 여부 판별: 명시적 미신청('-' 또는 '미신청' 또는 needsBus === false)이면 제외
                if (enrollment.kisbusNo === '-' || enrollment.kisbusNo === '미신청' || enrollment.needsBus === false) {
                    return;
                }
                if (isSat && (!enrollment.kisbusNo || enrollment.kisbusNo === '-' || enrollment.kisbusNo === '미신청')) {
                    return;
                }

                // 학생의 실제 정규 목적지 ID
                let realDestId = (
                    (isSat ? (student.satAfternoonDestinationId || student.satMorningDestinationId) : null) ||
                    student.afternoonDestinationId ||
                    student.suggestedAfternoonDestination ||
                    student.morningDestinationId ||
                    'UNSPECIFIED'
                );

                if (realDestId && (realDestId.includes('호차') || realDestId === '미배정' || realDestId === '방과후 미배정')) {
                    realDestId = student.afternoonDestinationId || student.morningDestinationId || 'UNSPECIFIED';
                }

                targetDays.forEach(day => {
                    if (isVac) {
                        if (!vacationAfterSchoolClassIds[day]) vacationAfterSchoolClassIds[day] = course.id;
                        if (!vacationAfterSchoolDestinations[day]) vacationAfterSchoolDestinations[day] = realDestId;
                    } else {
                        if (!afterSchoolClassIds[day]) afterSchoolClassIds[day] = course.id;
                        if (!afterSchoolDestinations[day]) afterSchoolDestinations[day] = realDestId;
                    }
                });
            });

            // 통합 마스터 학생의 형제·자매 그룹 및 출석번호 연동 (MasterStudent의 siblingGroupId, studentNum 우선)
            const matchedMaster = masterStudents.find(ms => {
                if (studentEmail && ms.studentEmail && ms.studentEmail.toLowerCase().trim() === studentEmail) return true;
                if (student.id && (ms.studentId === student.id || ms.id === student.id)) return true;
                const mName = clean(ms.name || ms.nameKo || ms.nameEn);
                return mName === studentName && Number(ms.grade) === studentGrade && Number(ms.classNum) === studentClass;
            });

            const effectiveSiblingGroupId = matchedMaster?.siblingGroupId || student.siblingGroupId || null;
            const effectiveNumber = matchedMaster?.studentNum ? String(matchedMaster.studentNum) : (student.number ? String(student.number) : ((student as any).studentNum ? String((student as any).studentNum) : ''));

            return {
                ...student,
                number: effectiveNumber,
                siblingGroupId: effectiveSiblingGroupId,
                afterSchoolCourseTitle: enrolledCourseTitles.join(', '),
                afterSchoolCourseTitles: enrolledCourseTitles,
                enrolledCourseTitles,
                afterSchoolCoursesByDay,
                afterSchoolClassIds,
                afterSchoolDestinations,
                vacationAfterSchoolClassIds,
                vacationAfterSchoolDestinations
            };
        });

        setStudents(merged);
        setPendingStudents(merged.filter(s => s.applicationStatus === 'pending'));

        // 스쿨버스 DB(kisbusDb.students)에 출석번호(number) 및 학생 이메일(studentEmail) 누락 자동 백필 (Self-Healing Sync)
        if (masterStudents.length > 0 && rawStudents.length > 0) {
            const needBackfill = rawStudents.filter(rs => {
                if (rs.number && rs.studentEmail) return false;
                const rName = clean(rs.nameKo || rs.name || rs.nameEn);
                const rGrade = Number(rs.grade);
                const rClass = Number(rs.class || rs.classNum);
                const rEmail = (rs.studentEmail || '').toLowerCase().trim();
                const matched = masterStudents.find(ms => {
                    if (rEmail && ms.studentEmail && ms.studentEmail.toLowerCase().trim() === rEmail) return true;
                    if (rs.id && (ms.studentId === rs.id || ms.id === rs.id)) return true;
                    const mName = clean(ms.name || ms.nameKo || ms.nameEn);
                    return mName === rName && Number(ms.grade) === rGrade && Number(ms.classNum) === rClass;
                });
                return Boolean(matched && (matched.studentNum || matched.studentEmail));
            });

            if (needBackfill.length > 0) {
                const chunk = needBackfill.slice(0, 50);
                import('@/lib/kisbus/students').then(({ updateStudentsInBatch }) => {
                    const updates = chunk.map(rs => {
                        const rName = clean(rs.nameKo || rs.name || rs.nameEn);
                        const rGrade = Number(rs.grade);
                        const rClass = Number(rs.class || rs.classNum);
                        const rEmail = (rs.studentEmail || '').toLowerCase().trim();
                        const matched = masterStudents.find(ms => {
                            if (rEmail && ms.studentEmail && ms.studentEmail.toLowerCase().trim() === rEmail) return true;
                            if (rs.id && (ms.studentId === rs.id || ms.id === rs.id)) return true;
                            const mName = clean(ms.name || ms.nameKo || ms.nameEn);
                            return mName === rName && Number(ms.grade) === rGrade && Number(ms.classNum) === rClass;
                        });
                        const updateData: any = {};
                        if (!rs.number && matched?.studentNum) {
                            updateData.number = String(matched.studentNum);
                            updateData.studentNum = String(matched.studentNum);
                        }
                        if (!rs.studentEmail && matched?.studentEmail) {
                            updateData.studentEmail = matched.studentEmail;
                        }
                        return { id: rs.id, data: updateData };
                    }).filter(u => Object.keys(u.data).length > 0);

                    if (updates.length > 0) {
                        updateStudentsInBatch(updates).catch(err => {
                            console.warn('Auto backfill student numbers to kisbus failed:', err);
                        });
                    }
                });
            }
        }
    }, [rawStudents, masterStudents, afterschoolCourses, afterschoolEnrollments, adminViewMode]);

    const getOperatingPeriodString = (yearStr: string, semStr: string, calConfig?: AcademicCalendarConfig) => {
        const yearNum = parseInt(yearStr, 10) || 2026;
        const formatDateWithDay = (dateStr?: string, defaultFallback = '') => {
            if (!dateStr) return defaultFallback;
            try {
                const d = new Date(dateStr);
                if (isNaN(d.getTime())) return defaultFallback;
                const days = ['일', '월', '화', '수', '목', '금', '토'];
                const yyyy = d.getFullYear();
                const mm = String(d.getMonth() + 1).padStart(2, '0');
                const dd = String(d.getDate()).padStart(2, '0');
                const dayName = days[d.getDay()];
                return `${yyyy}.${mm}.${dd}.(${dayName})`;
            } catch {
                return defaultFallback;
            }
        };

        const isSecondSemester = semStr.includes('2학기');
        const semStart = isSecondSemester ? calConfig?.semesters?.sem2?.startDate : calConfig?.semesters?.sem1?.startDate;
        const semEnd = isSecondSemester ? calConfig?.semesters?.sem2?.endDate : calConfig?.semesters?.sem1?.endDate;

        const defaultStart = isSecondSemester ? `${yearNum}.08.17.(월)` : `${yearNum}.03.02.(월)`;
        const defaultEnd = isSecondSemester ? `${yearNum + 1}.01.07.(목)` : `${yearNum}.07.13.(월)`;

        const startFormatted = formatDateWithDay(semStart, defaultStart);
        const endFormatted = formatDateWithDay(semEnd, defaultEnd);
        return `${startFormatted}~${endFormatted}`;
    };

    const getFullYearPeriodString = (yearStr: string, calConfig?: AcademicCalendarConfig) => {
        const yearNum = parseInt(yearStr, 10) || 2026;
        const formatDateWithDay = (dateStr?: string, defaultFallback = '') => {
            if (!dateStr) return defaultFallback;
            try {
                const d = new Date(dateStr);
                if (isNaN(d.getTime())) return defaultFallback;
                const days = ['일', '월', '화', '수', '목', '금', '토'];
                const yyyy = d.getFullYear();
                const mm = String(d.getMonth() + 1).padStart(2, '0');
                const dd = String(d.getDate()).padStart(2, '0');
                const dayName = days[d.getDay()];
                return `${yyyy}.${mm}.${dd}.(${dayName})`;
            } catch {
                return defaultFallback;
            }
        };

        const sem1Start = calConfig?.semesters?.sem1?.startDate;
        const sem2End = calConfig?.semesters?.sem2?.endDate;
        const startFormatted = formatDateWithDay(sem1Start, `${yearNum}.03.02.(월)`);
        const endFormatted = formatDateWithDay(sem2End, `${yearNum + 1}.01.07.(목)`);
        return `${startFormatted}~${endFormatted}`;
    };

    const BUS_DOCUMENT_TYPES = [
        {
            id: 1,
            title: '00학년도 0학기 유・초등 등하교 차량 지도 계획 수립',
            displayTitle: (year: string, sem: string) => `${year}학년도 ${sem} 유・초등 등하교 차량 지도 계획 수립`,
            category: '차량 운행 및 안전지도 기본 계획안',
            description: '유치원 및 초등학생 스쿨버스 등하교 차량 안전 운행, 동승 도우미(차장) 배치 및 종합 등하교 수송 지도 계획수립 건',
            badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
            templateContent: (year: string, sem: string, calConfig?: AcademicCalendarConfig) => {
                const opPeriodStr = getOperatingPeriodString(year, sem, calConfig);
                const isSecondSemester = sem.includes('2학기');

                const attachmentHtml = isSecondSemester
                    ? `<table style="width: 100%; border-collapse: collapse; border: none; margin-top: 24px; margin-bottom: 6px; line-height: 1.8;" class="attachment-table">` +
                      `<tbody>` +
                      `<tr><td style="vertical-align: top; width: 36px; border: none; padding: 0 8px 3px 0; white-space: nowrap; font-weight: normal;">붙임</td><td style="vertical-align: top; border: none; padding: 0 0 3px 0; font-weight: normal;">1. &nbsp;${year}학년도 ${sem} 등교 지도교사 배정표 1부.</td></tr>` +
                      `<tr><td style="border: none; padding: 0 8px 3px 0;"></td><td style="vertical-align: top; border: none; padding: 0 0 3px 0; font-weight: normal;">2. &nbsp;${year}학년도 ${sem} 등하교 차량 지도교사 배정표 1부. &nbsp;&nbsp;끝.</td></tr>` +
                      `</tbody></table>`
                    : `<table style="width: 100%; border-collapse: collapse; border: none; margin-top: 24px; margin-bottom: 6px; line-height: 1.8;" class="attachment-table">` +
                      `<tbody>` +
                      `<tr><td style="vertical-align: top; width: 36px; border: none; padding: 0 8px 3px 0; white-space: nowrap; font-weight: normal;">붙임</td><td style="vertical-align: top; border: none; padding: 0 0 3px 0; font-weight: normal;">1. &nbsp;${year}학년도 유·초등 등하교 차량 지도 계획 1부.</td></tr>` +
                      `<tr><td style="border: none; padding: 0 8px 3px 0;"></td><td style="vertical-align: top; border: none; padding: 0 0 3px 0; font-weight: normal;">2. &nbsp;${year}학년도 ${sem} 등교 지도교사 배정표 1부.</td></tr>` +
                      `<tr><td style="border: none; padding: 0 8px 3px 0;"></td><td style="vertical-align: top; border: none; padding: 0 0 3px 0; font-weight: normal;">3. &nbsp;${year}학년도 ${sem} 등하교 차량 지도교사 배정표 1부. &nbsp;&nbsp;끝.</td></tr>` +
                      `</tbody></table>`;

                return `<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 0px;">1. &nbsp;${year}학년도 ${sem} 유·초등 등하교 차량 지도 계획을 붙임과 같이 실시하고자 합니다.</p>` +
`<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 16px;">가. &nbsp;운영 기간: ${opPeriodStr}</p>` +
`<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 16px;">나. &nbsp;주요 내용</p>` +
`<p style="line-height: 1.8; margin-bottom: 6px; font-weight: normal; margin-left: 32px;">1) &nbsp;등교 지도: 학교 정문 앞 학생 맞이 및 등교 질서 유지</p>` +
`<p style="line-height: 1.8; margin-bottom: 6px; font-weight: normal; margin-left: 32px;">2) &nbsp;하교 차량 안전 지도: 학생 차량 안전 지도(안전벨트 착용, 교우 관계 등)</p>` +
`${attachmentHtml}`;
            },
            attachmentsGenerator: (year: string, sem: string, calConfig?: AcademicCalendarConfig, busesList?: Bus[], routesList?: Route[], destsList?: Destination[], teachersList?: Teacher[], orgStructure?: OrgStructure | Partial<OrgStructure>, usersList?: UserProfile[], dutyScheduleRows?: any[]) => {
                const fullYearPeriodStr = getFullYearPeriodString(year, calConfig);
                const isSecondSemester = sem.includes('2학기');

                let busManagerName = '업무담당교사';
                if (orgStructure?.busManagers && orgStructure.busManagers.length > 0) {
                    const matchedNames = (usersList || [])
                        .filter(u => orgStructure.busManagers?.includes(u.email))
                        .map(u => u.name);
                    if (matchedNames.length > 0) {
                        busManagerName = matchedNames.join(', ');
                    }
                }

                let healthTeacherName = '보건교사';
                if (orgStructure?.healthTeachers && orgStructure.healthTeachers.length > 0) {
                    const matchedHealthNames = (usersList || [])
                        .filter(u => orgStructure.healthTeachers?.includes(u.email))
                        .map(u => u.name);
                    if (matchedHealthNames.length > 0) {
                        healthTeacherName = matchedHealthNames.join(', ');
                    }
                }

                const planHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${year}학년도 유·초등 등하교 차량 지도 계획</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800;900&display=swap');
  body {
    font-family: 'Noto Sans KR', sans-serif;
    color: #1e293b;
    background-color: #f8fafc;
    margin: 0;
    padding: 30px 15px;
  }
  .page {
    max-width: 800px;
    margin: 0 auto 25px auto;
    background: #ffffff;
    padding: 50px 60px;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.06);
    box-sizing: border-box;
    position: relative;
  }
  .header-title {
    font-size: 24px;
    font-weight: 800;
    text-align: center;
    color: #0f172a;
    letter-spacing: -0.5px;
    margin-bottom: 8px;
  }
  .header-decor {
    height: 4px;
    width: 100%;
    background: linear-gradient(to right, #2563eb 70%, #f97316 30%);
    border-radius: 2px;
    margin-bottom: 12px;
  }
  .school-name {
    text-align: right;
    font-size: 13px;
    font-weight: 700;
    color: #475569;
    margin-bottom: 30px;
  }
  .section-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background-color: #475569;
    color: #ffffff;
    font-weight: 800;
    font-size: 14px;
    padding: 4px 14px;
    border-radius: 20px;
    margin-top: 25px;
    margin-bottom: 14px;
  }
  p, li {
    font-size: 13.5px;
    line-height: 1.8;
    color: #334155;
    margin: 4px 0;
  }
  .indent-1 { margin-left: 12px; }
  .indent-2 { margin-left: 24px; }
  
  table.custom-table {
    width: 100%;
    border-collapse: collapse;
    margin: 16px 0;
    font-size: 13px;
  }
  table.custom-table th, table.custom-table td {
    border: 1px solid #cbd5e1;
    padding: 10px 12px;
    text-align: center;
  }
  table.custom-table th {
    background-color: #f1f5f9;
    font-weight: 700;
    color: #0f172a;
  }
  .notice-box {
    background-color: #fefce8;
    border-left: 4px solid #eab308;
    padding: 10px 14px;
    margin: 8px 0;
    border-radius: 4px;
    font-size: 12.5px;
  }
  .flow-diagram {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    background-color: #f8fafc;
    border: 1px solid #e2e8f0;
    padding: 14px;
    border-radius: 8px;
    margin: 12px 0;
    flex-wrap: wrap;
  }
  .flow-box {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 8px 12px;
    font-size: 12px;
    font-weight: 700;
    text-align: center;
    box-shadow: 0 1px 3px rgba(0,0,0,0.04);
  }
  .flow-arrow {
    color: #64748b;
    font-weight: bold;
  }
  .print-btn-container {
    text-align: center;
    margin-bottom: 20px;
  }
  .print-btn {
    background: #2563eb;
    color: white;
    border: none;
    padding: 10px 20px;
    font-size: 14px;
    font-weight: 700;
    border-radius: 8px;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(37,99,235,0.3);
    transition: all 0.2s;
  }
  .print-btn:hover {
    background: #1d4ed8;
  }
  @media print {
    body { background: white; padding: 0; }
    .page { box-shadow: none; padding: 20px 30px; margin: 0; max-width: 100%; }
    .print-btn-container { display: none; }
  }
</style>
</head>
<body>
  <div class="print-btn-container">
    <button class="print-btn" onclick="window.print()">PDF 다운로드 / 인쇄하기</button>
  </div>
  
  <div class="page">
    <div class="header-title">${year}학년도 유·초등 등하교 차량 지도 계획</div>
    <div class="header-decor"></div>
    <div class="school-name">호치민시한국국제학교(초등)</div>
    
    <div class="section-badge">1 &nbsp;목 적</div>
    <p class="indent-1">등·하교 시 스쿨버스를 이용하여 통학하는 본교 학생들의 안전과 질서를 확보하기 위하여 등교 지도 교사 및 하교 차량 담당 교사를 배치하고 문제 상황 발생 시 효과적으로 대처할 수 있는 시스템을 구축한다.</p>

    <div class="section-badge">2 &nbsp;방 침</div>
    <p class="indent-1">가. 모든 교사는 등하교 차량 안전교육을 지속적으로 실시하여 스쿨버스 운영에 따른 각종 안전사고를 사전에 예방하는 데에 힘쓴다.</p>
    <p class="indent-1">나. 등교 지도 교사는 본교에 재직 중인 유·초등 교사(전임강사 포함)로 구성하며 지도 순서는 [붙임2]에 따른다.</p>
    <p class="indent-1">다. 하교 지도는 유·초등 교사 전원이 각 배정된 담당 차량별로 실시하며, 차량별 지도교사 배정은 [붙임3]에 따른다.</p>
    <p class="indent-1">라. 하교 지도는 통학 차량이 모두 출발할 때까지 지도하며, 하교 시간 이후 학교에 남는 학생(방과후, 개별 귀가 등)의 경우 인원수를 사전에 파악하고 해당 학생의 안전을 위해 생활 교육을 실시한다.</p>
    <p class="indent-1">마. 차량별 지도교사 배치는 1, 2학기로 나누어 실시하며, 지도교사는 차량 탑승 규칙 위반 학생을 파악하고 관리한다.</p>
    <p class="indent-1">바. 차량별 지도교사는 학생 안전 도우미(차장)를 선발하며 학생 차장 운영계획은 [별도 계획]에 따른다.</p>
    <p class="indent-1">사. 특별히 차량 탑승 지도가 필요한 아동의 경우에는 차량 담당 교사가 우선 지도하며 필요시 담임교사, 생활교육부와 연계하여 해당 학생 관리를 실시할 수 있다.</p>
    <p class="indent-1">아. 행정실은 차량별 차량 안전 도우미 1인(베트남 보조 스텝)을 고용 배치하여 차량 운행 안전 및 학생 탑승 보조 역할을 할 수 있도록 한다.</p>
    <p class="indent-1">자. KIS 스쿨버스 매니저(앱)을 활용하여 탑승 신청 및 승하차 관리, 담당 교사 배정 등 스쿨버스 관련 제반 업무를 한다.</p>

    <div class="section-badge">3 &nbsp;세부추진계획</div>
    <p class="indent-1">가. 기간: <strong>${fullYearPeriodStr}</strong></p>
    <p class="indent-1">나. 등하교 차량 지도교사 배정 및 운영 총괄: 교사 강지욱</p>
    <p class="indent-1">다. 세부 추진 내용</p>

    <table class="custom-table">
      <thead>
        <tr>
          <th>구 분</th>
          <th>등교 시</th>
          <th>하교 시</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="font-weight:700;">시 간</td>
          <td>07:40~08:20</td>
          <td>14:50~15:00 (차량 출발 시)</td>
        </tr>
        <tr>
          <td style="font-weight:700;">장 소</td>
          <td>학교 정문 앞</td>
          <td>각 차량 배차 장소</td>
        </tr>
        <tr>
          <td style="font-weight:700;">활 동</td>
          <td>학생 맞이 및 등교 질서 유지</td>
          <td>학생 차량 탑승 확인 및 안전 귀가 지도</td>
        </tr>
        <tr>
          <td style="font-weight:700;">수 당</td>
          <td>${gateDutyAllowance.toLocaleString('ko-KR')}vnd (40분, 1회)</td>
          <td>없음</td>
        </tr>
        <tr>
          <td style="font-weight:700;">비 고</td>
          <td style="text-align:left; font-size:12px; color:#b91c1c;">
            ※ 개인 사정으로 인하여 일정 변경 시 개인별 일정 교환 후 운영 교사에게 반드시 사전 통지함.
          </td>
          <td>유·초등 교사 전체 실시</td>
        </tr>
      </tbody>
    </table>

    <p class="indent-1" style="font-weight:700; margin-top:16px;">라. 안전 지도 내용</p>
    <p class="indent-2">1) 차량 승차 시 차례를 지켜서 안전하게 탑승한다.(이동 시 뛰지 않기)</p>
    <p class="indent-2">2) 탑승 후 지정된 좌석에 앉는다.(차량 안전 도우미가 좌석 지정)</p>
    <p class="indent-2">3) 좌석에 앉은 후 즉시 안전벨트를 착용한다.</p>
    <p class="indent-2">4) 차량이 운행하는 동안 절대 자리에서 일어나거나 돌아다니지 않는다.</p>
    <p class="indent-2">5) 차량 밖으로 손을 내밀거나 물건을 차량 밖으로 던지지 않는다.</p>
    <p class="indent-2">6) 타인에게 불쾌감을 주는 행동이나 언어적·신체적 폭력을 행사하지 않는다.</p>
    <p class="indent-2">7) 차량이 정차하기 전에 미리 안전벨트를 풀고 자리에서 일어나지 않는다.</p>
    <p class="indent-2">8) 차량 하차 시 차례를 지켜서 안전하게 하차한다.</p>
    <p class="indent-2">9) 차량 탑승자는 차량 지도교사 및 차량 안전 도우미의 지시를 따른다.</p>

    <p class="indent-1" style="font-weight:700; margin-top:16px;">마. 도보 통학 학생 지도 계획</p>
    <p class="indent-2">1) 반드시 인도 및 횡단보도를 이용하여 등하교 하도록 한다.</p>
    <p class="indent-2">2) 도로를 건널 때에는 ‘선다 → 좌우를 살핀다 → 운전자와 눈을 맞춘다 → 손을 들고 천천히 건넌다’를 인지 시켜 횡단하도록 지도한다.</p>

    <p class="indent-1" style="font-weight:700; margin-top:16px;">바. 위급상황 발생 시 대처 계획</p>
    <p class="indent-2">1) 차량 안에서 위급 상황 발생 시</p>
    <p class="indent-2">가) 다음의 연락 체계에 따라 연락하고 조치를 취한다.</p>

    <div class="flow-diagram">
      <div class="flow-box">차량 안전 도우미 / 지도교사</div>
      <div class="flow-arrow">➔</div>
      <div class="flow-box" style="text-align:left;">
        ① 차량 담당교사<br/>
        ② 초등 교무실
      </div>
      <div class="flow-arrow">➔</div>
      <div class="flow-box">교감 / 행정실장</div>
      <div class="flow-arrow">➔</div>
      <div class="flow-box">학교장</div>
    </div>
    <div style="font-size:12px; color:#64748b; margin-left:24px;">
      ※ (상시 확인: 업무담당 교사, 행정실 업무담당자)<br/>
      ※ (문제 상황의 판단이 어렵거나 그 밖의 문의 사항은 업무담당 교사에게 알림)
    </div>

    <p class="indent-2" style="margin-top:10px;">나) 동일 상황이 재발하지 않도록 사후 조치를 철저히 한다.</p>
    <p class="indent-2">다) 학생 안전 도우미(차장) 교육과 관련하여서는 담당 교사의 [별도 계획]에 따른다.</p>

    <p class="indent-2" style="margin-top:10px;">2) 등하교 지도 중 위급 상황 발생 시</p>
    <p class="indent-2">가) 위급 상황을 발견한 교사는 즉시 조치를 취한 후 다음의 체계에 따라 연락한다.</p>
    
    <div class="flow-diagram">
      <div class="flow-box">위급 상황 발견 교사</div>
      <div class="flow-arrow">➔</div>
      <div class="flow-box">담임교사 / 업무담당 교사 / 보건교사</div>
      <div class="flow-arrow">➔</div>
      <div class="flow-box">교감 / 행정실장</div>
      <div class="flow-arrow">➔</div>
      <div class="flow-box">학교장</div>
    </div>
    <p class="indent-2">나) 동일 상황이 재발하지 않도록 사후 조치를 철저히 한다.</p>

    <p class="indent-1" style="font-weight:700; margin-top:16px;">사. 위기상황 발생 시 비상 연락처</p>
    <p class="indent-2">1) 호치민시한국국제학교: 028-5417-9021 (행정실530, 초등교무실301)</p>
    <p class="indent-2">2) 베트남 현지 응급구조대: 115</p>
    <p class="indent-2">3) FV병원 (7군 푸미흥): 096-262-7804 (한국어 가능한 베트남 직원) / 028-5411-3500 (응급실, 영어사용)</p>
    <p class="indent-2">4) 삼성하늘병원 (7군 푸미흥): 028-5410-7831</p>
    <p class="indent-2">5) Family Medical Practice (1군 Le Duan St): 028-3744-9000 *9999 (응급실)</p>
    <div class="notice-box">
      ※ 응급 후송 중 학부모님께 연락을 취하고, 우선 응급 병원에서 치료 후 학부모님이 원하실 경우 다른 병원으로 이송함.
    </div>

    <p class="indent-1" style="font-weight:700; margin-top:16px;">아. 기타 참고 사항</p>
    <p class="indent-2">1) 차량이 교통 사정 등으로 늦게 도착할 경우</p>
    <div class="flow-diagram" style="justify-content:flex-start; gap:12px;">
      <div class="flow-box">행정실 보고 (행정3실)</div>
      <div class="flow-arrow">➔</div>
      <div class="flow-box">행정실 업무담당자 확인</div>
      <div class="flow-arrow">➔</div>
      <div class="flow-box">차량 조치</div>
      <div class="flow-arrow">➔</div>
      <div class="flow-box">업무담당 교사 / 각반 담임 통지</div>
    </div>
  </div>
</body>
</html>`;

                // 동적 등교 지도 교사 배정표 테이블 HTML 생성 (첫 근무 교사 기준 회차별 색상 전환)
                const dayKeys = ['월', '화', '수', '목', '금'];
                let dutyRowsHtml = '';
                if (dutyScheduleRows && dutyScheduleRows.length > 0) {
                    // 1. 첫 번째 근무 교사(장진철 등) 이름 식별
                    let firstTeacherName = '';
                    for (const week of dutyScheduleRows) {
                        for (const k of dayKeys) {
                            const slot = week.days?.[k];
                            if (slot && !slot.isHoliday && slot.teacherName && slot.teacherName.trim() !== '') {
                                firstTeacherName = slot.teacherName.trim();
                                break;
                            }
                        }
                        if (firstTeacherName) break;
                    }

                    let runningCycle = 1;
                    let hasInitializedFirst = false;

                    dutyRowsHtml = dutyScheduleRows.map((week: any) => {
                        const isAllHoliday = dayKeys.every(k => week.days?.[k]?.isHoliday);
                        if (isAllHoliday && week.daysCount === 0) {
                            return `<tr><td>${week.weekNum.toString().padStart(2, '0')}</td><td>${week.periodStr}</td><td>0</td><td colspan="5" class="cell-gray">개교기념일 및 재량휴업일 (휴무)</td></tr>`;
                        }
                        const dayCells = dayKeys.map(k => {
                            const slot = week.days?.[k];
                            if (!slot || slot.isHoliday) {
                                return `<td class="cell-gray">${slot?.holidayName || '휴업일'}</td>`;
                            }
                            
                            const teacherName = slot.teacherName?.trim() || '';

                            // slot에 명시된 roundNumber가 있으면 최우선 반영
                            if (slot.roundNumber && Number(slot.roundNumber) >= 1) {
                                runningCycle = Number(slot.roundNumber);
                            } else if (teacherName && firstTeacherName && teacherName === firstTeacherName) {
                                if (hasInitializedFirst) {
                                    runningCycle += 1;
                                } else {
                                    hasInitializedFirst = true;
                                }
                            } else if (teacherName) {
                                hasInitializedFirst = true;
                            }

                            // 회차별 색상: 1회차=연보라, 2회차=연노랑, 3회차=연녹색, 4회차 이상=연하늘
                            let colorCls = 'cell-purple';
                            if (runningCycle === 2) colorCls = 'cell-yellow';
                            else if (runningCycle === 3) colorCls = 'cell-green';
                            else if (runningCycle >= 4) colorCls = 'cell-blue';

                            const roundPrefix = slot.roundNumber 
                                ? `(${slot.roundNumber}회차)<br/>` 
                                : ((slot.isCycleStart || (teacherName === firstTeacherName && (runningCycle > 1 || !hasInitializedFirst))) ? `(${runningCycle}회차)<br/>` : '');

                            return `<td class="${colorCls}">${roundPrefix}${teacherName}</td>`;
                        }).join('');

                        return `<tr><td>${week.weekNum}</td><td>${week.periodStr}</td><td>${week.daysCount}</td>${dayCells}</tr>`;
                    }).join('\n');
                }

                const morningDutyHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${year}학년도 ${sem} 등교 지도 교사 배정표</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800;900&display=swap');
  @page { size: A4 portrait; margin: 4mm 6mm; }
  body { font-family: 'Noto Sans KR', sans-serif; color: #0f172a; background-color: #f8fafc; margin: 0; padding: 15px 10px; }
  .page { max-width: 820px; margin: 0 auto; background: #ffffff; padding: 25px 30px; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); box-sizing: border-box; }
  .double-title-container { border-top: 2.5px double #000; border-bottom: 2.5px double #000; padding: 5px 0; text-align: center; margin-bottom: 10px; }
  .double-title { font-size: 19px; font-weight: 900; letter-spacing: -0.5px; }
  ol.rules-list { margin: 0 0 10px 0; padding-left: 18px; font-size: 11px; line-height: 1.45; color: #1e293b; font-weight: 500; }
  ol.rules-list li { margin-bottom: 1.5px; }
  .contact-sub { font-size: 10.5px; color: #475569; margin-left: 8px; margin-top: 1px; }
  table.duty-table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10.5px; }
  table.duty-table th, table.duty-table td { border: 1px solid #334155; padding: 3px 2px; text-align: center; height: 21px; }
  table.duty-table th { background-color: #f1f5f9; font-weight: 800; color: #0f172a; }
  /* 회차별 근무 색상 정의: 1회차(연보라), 2회차(연노랑), 3회차(연녹색), 4회차(연하늘) */
  .cell-purple { background-color: #d9ebf8; }
  .cell-yellow { background-color: #fef9c3; }
  .cell-green { background-color: #dcfce7; }
  .cell-blue { background-color: #e0f2fe; }
  .cell-gray { background-color: #e2e8f0; color: #64748b; }
  .print-btn-container { text-align: center; margin-bottom: 12px; }
  .print-btn { background: #2563eb; color: white; border: none; padding: 8px 16px; font-size: 13px; font-weight: 700; border-radius: 8px; cursor: pointer; }
  @media print {
    @page { size: A4 portrait; margin: 4mm 6mm; }
    html, body { background: white; margin: 0; padding: 0; width: 100%; }
    .page { box-shadow: none; padding: 0 !important; margin: 0 !important; max-width: 100% !important; border-radius: 0; }
    .print-btn-container { display: none !important; }
  }
</style>
</head>
<body>
  <div class="print-btn-container">
    <button class="print-btn" onclick="window.print()">PDF 다운로드 / 인쇄하기</button>
  </div>
  <div class="page">
    <div class="double-title-container">
      <div class="double-title">≪ ${year}학년도 ${sem} ≫ 등교 지도 교사 배정표</div>
    </div>
    <ol class="rules-list">
      <li>등교 지도는 한국인 교사 1명으로 운영</li>
      <li>등교 지도 시간: 7시 40분 ~ 8시 20분 (※시간 엄수: 수당 지급 근거)</li>
      <li>등교 지도 시 할 일: 학교 건물 바깥 중앙 출입문에서 학생 맞이 및 차량 하차 후 안전한 학교 진입 유도</li>
      <li>개인 사정으로 등교 지도일 변경 시 일대일 교환(개별적으로) 후 반드시 담당 교사에게 사전 연락
        <div class="contact-sub">
          ☆ 등교 지도 시 위급 상황 발생 시<br/>
          ➔ ${busManagerName === '업무담당교사' ? '업무담당교사(학생 관련 문제)' : `담당교사(${busManagerName}: 학생 관련 문제)`}에게 우선 연락 [☎ 0784207093]<br/>
          ➔ ${healthTeacherName === '보건교사' ? '보건교사(학생 건강 문제)' : `보건교사(${healthTeacherName}: 학생 건강 문제)`}에게 우선 연락 [☎ 0902421953]
        </div>
      </li>
      <li>순번 배정은 교과(전임강사 포함)/고학년/저학년 순으로 순환 배치함</li>
      <li>담당 학급의 특성상 유치원, 도움반, 보건교사는 배정하지 않음</li>
      <li>지도교사 배정표 (${sem})</li>
    </ol>

    <table class="duty-table">
      <thead>
        <tr>
          <th style="width:5%;">주</th>
          <th style="width:14%;">기간</th>
          <th style="width:8%;">등교일</th>
          <th style="width:14.6%;">월</th>
          <th style="width:14.6%;">화</th>
          <th style="width:14.6%;">수</th>
          <th style="width:14.6%;">목</th>
          <th style="width:14.6%;">금</th>
        </tr>
      </thead>
      <tbody>
        ${dutyRowsHtml || '<tr><td colspan="8" style="padding:20px; color:#94a3b8; text-align:center;">배정표 데이터를 불러오는 중이거나 등록된 근무 기록이 없습니다.</td></tr>'}
      </tbody>
    </table>
  </div>
</body>
</html>`;

                // 1. 교사 ID -> 교사 이름 맵
                const teacherMap = new Map((teachersList || []).map((t: Teacher) => [t.id, t.name]));

                // 2. 버스 번호 자연어 정렬용 파서 (1호, 2호, 4호, 5호, 15A호, 16호 ...)
                const parseBusNum = (name: string) => {
                    const clean = name.replace(/^0+/, '').trim();
                    const match = clean.match(/(\d+)([a-zA-Z가-힣]*)/);
                    if (!match) return { num: 9999, suffix: clean };
                    return { num: parseInt(match[1], 10), suffix: match[2] || '' };
                };

                // 3. 버스별 실제 배정 교사 및 운행 노선 추출
                const destMap = new Map((destsList || []).map((d: Destination) => [d.id, d.name]));
                const processedBusesMap = new Map<string, {
                    bus: Bus;
                    busName: string;
                    capacity: string;
                    teacherNames: string[];
                    routeStr: string;
                }>();

                if (busesList && busesList.length > 0) {
                    (busesList || []).forEach((b: Bus) => {
                        // 비활성 버스 제외
                        if (b.isActive === false) return;

                        const rawName = b.name.replace(/^0+/, '').trim();
                        const normalizedName = rawName.endsWith('호') || rawName.endsWith('번') ? rawName : `${rawName}호`;

                        // 해당 버스의 평일 하교 노선
                        const bRoutes = (routesList || []).filter((r: Route) => 
                            r.busId === b.id && 
                            ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].includes(r.dayOfWeek) && 
                            r.type === 'Afternoon'
                        );

                        // 노선이 없으면 운행 없음으로 간주하여 제외
                        if (bRoutes.length === 0) return;

                        // 1) 교사 관리 탭과 100% 동일하게 routesList의 teacherIds에서만 실제 배정된 교사 추출
                        const routeTeacherIds = Array.from(new Set(bRoutes.flatMap(r => r.teacherIds || []))).filter(Boolean);
                        let assignedNames = routeTeacherIds
                            .map(id => teacherMap.get(id) || (teachersList || []).find(t => t.id === id)?.name)
                            .filter(Boolean) as string[];

                        // 중복 교사명 제거
                        assignedNames = Array.from(new Set(assignedNames));

                        // 2) 미배정 버스는 배정표에 출력하지 않음!
                        if (assignedNames.length === 0) {
                            return;
                        }

                        // 정류장 목록 추출 (중복 제거)
                        const stopNames: string[] = [];
                        bRoutes.forEach((r: Route) => {
                            (r.stops || []).forEach((stId: string) => {
                                const dName = destMap.get(stId);
                                if (dName && !stopNames.includes(dName)) {
                                    stopNames.push(dName);
                                }
                            });
                        });

                        let routeStr = '운행 노선 정보 참조';
                        if (stopNames.length > 0) {
                            if (stopNames.length > 7) {
                                // 너무 길면 2줄 이내로 축약 (앞 4개 + ... + 뒤 2개)
                                const head = stopNames.slice(0, 4).join(' -> ');
                                const tail = stopNames.slice(-2).join(' -> ');
                                routeStr = `${head} -> ... -> ${tail}`;
                            } else {
                                routeStr = stopNames.join(' -> ');
                            }
                        }

                        // 중복 버스 병합
                        if (!processedBusesMap.has(normalizedName) || processedBusesMap.get(normalizedName)!.teacherNames.length < assignedNames.length) {
                            processedBusesMap.set(normalizedName, {
                                bus: b,
                                busName: normalizedName,
                                capacity: b.capacity ? `${b.capacity}인승` : '45인승',
                                teacherNames: assignedNames,
                                routeStr,
                            });
                        }
                    });
                }

                // 4. 자연어 숫자 오름차순 정렬 (1호, 2호, 4호, 5호, 6호 ...)
                const sortedBusItems = Array.from(processedBusesMap.values()).sort((a, b) => {
                    const pa = parseBusNum(a.busName);
                    const pb = parseBusNum(b.busName);
                    if (pa.num !== pb.num) return pa.num - pb.num;
                    return pa.suffix.localeCompare(pb.suffix, 'ko');
                });

                // 5. 인승별 색상 구분 함수 (45인승: 진한 핑크, 29인승: 연초록, 16인승: 옅은 연하늘)
                const getCapacityClass = (capacityStr: string) => {
                    const num = parseInt(capacityStr.replace(/[^0-9]/g, ''), 10) || 45;
                    if (num >= 40) return 'row-45'; // 45인승 (학생 수가 가장 많은 대형 버스)
                    if (num >= 25) return 'row-29'; // 29인승 (중간 규모 버스)
                    return 'row-16'; // 16인승 (학생 수가 적은 소형 버스)
                };

                const dynamicRowsHtml = sortedBusItems.length > 0 
                    ? sortedBusItems.map((item, idx) => {
                        const cls = getCapacityClass(item.capacity);
                        const teacherStr = item.teacherNames.join(', ');
                        return `<tr class="${cls}"><td>${idx + 1}</td><td>${item.busName}</td><td>${item.capacity}</td><td style="font-weight:700;">${teacherStr}</td><td class="route-cell">${item.routeStr}</td></tr>`;
                    }).join('\n')
                    : '<tr><td colspan="5" style="padding:20px; color:#94a3b8; text-align:center;">배정된 운행 버스가 없습니다.</td></tr>';

                const busTeacherHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${year}학년도 ${sem} 등하교 차량 지도 교사 배정표</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800;900&display=swap');
  @page { size: A4 portrait; margin: 4mm 5mm; }
  body { font-family: 'Noto Sans KR', sans-serif; color: #0f172a; background-color: #f8fafc; margin: 0; padding: 4px 2px; }
  .page { max-width: 820px; margin: 0 auto; background: #ffffff; padding: 12px 16px; border-radius: 8px; box-sizing: border-box; }
  .double-title-container { border-top: 2.5px double #000; border-bottom: 2.5px double #000; padding: 3px 0; text-align: center; margin-bottom: 5px; }
  .double-title { font-size: 16.5px; font-weight: 900; letter-spacing: -0.5px; }
  ol.rules-list { margin: 0 0 5px 0; padding-left: 15px; font-size: 9.3px; line-height: 1.3; color: #1e293b; font-weight: 600; }
  ol.rules-list li { margin-bottom: 0.5px; }
  table.bus-table { width: 100%; border-collapse: collapse; font-size: 8.8px; }
  table.bus-table th, table.bus-table td { border: 1px solid #475569; padding: 1.5px 2px; text-align: center; height: 18px; }
  table.bus-table th { background-color: #f1f5f9; font-weight: 800; color: #0f172a; font-size: 9.2px; }
  /* 인승별 색상 구분: 학생 수가 많은 대형 버스는 진한 색, 소형 버스는 옅은 색 */
  .row-45 { background-color: #fce7f3; } /* 45인승: 핑크 */
  .row-29 { background-color: #dcfce7; } /* 29인승: 연초록 */
  .row-16 { background-color: #f0f9ff; } /* 16인승: 옅은 연하늘 */
  .route-cell { text-align: left; font-family: sans-serif; font-size: 8.4px; padding: 1px 3px; color: #1e293b; line-height: 1.25; max-height: 2.5em; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-word; }
  .footer-note { margin-top: 4px; font-size: 9px; font-weight: 700; color: #0f172a; }
  .print-btn-container { text-align: center; margin-bottom: 6px; }
  .print-btn { background: #2563eb; color: white; border: none; padding: 6px 14px; font-size: 12px; font-weight: 700; border-radius: 6px; cursor: pointer; }
  @media print {
    @page { size: A4 portrait; margin: 4mm 5mm; }
    html, body { background: white; margin: 0; padding: 0; width: 100%; }
    .page { box-shadow: none; padding: 0 !important; margin: 0 !important; max-width: 100% !important; border-radius: 0; }
    .print-btn-container { display: none !important; }
  }
</style>
</head>
<body>
  <div class="print-btn-container">
    <button class="print-btn" onclick="window.print()">PDF 다운로드 / 인쇄하기</button>
  </div>
  <div class="page">
    <div class="double-title-container">
      <div class="double-title">≪ ${year}학년도 ${sem} ≫ 등하교 차량 지도 교사 배정표</div>
    </div>
    <ol class="rules-list">
      <li>★차량 번호로 담당 버스 확인 (노선은 학기초 임시 운영 노선으로 변동 가능)</li>
      <li>전 차량 15시 정각 학교 출발(지도 교사 시간 준수)</li>
      <li>담당교사는 탑승 인원 및 학생 안전을 고려하여 배정되었습니다.</li>
      <li>노선 최종 확정 후 차장(학생도우미) 선출 후 명단 제출(차장 활동 업무 담당: ${busManagerName} )</li>
      <li>배정제외인원: 학급 및 업무 특성(도움반, 보건교사), 상지도 및 대기 교사( ${busManagerName} )</li>
    </ol>

    <table class="bus-table">
      <thead>
        <tr>
          <th style="width:4%;">순</th>
          <th style="width:8%;">차량번호</th>
          <th style="width:7%;">인승</th>
          <th style="width:14%;">담당교사</th>
          <th>${year}학년도 ${sem} 운행 노선</th>
        </tr>
      </thead>
      <tbody>
${dynamicRowsHtml}
      </tbody>
    </table>
    <div class="footer-note">*행정실(버스업체) 사정 등으로 노선 및 담당교사가 일부 변경될 수 있음</div>
  </div>
</body>
</html>`;

                if (isSecondSemester) {
                    // 2학기에는 붙임 1 (차량 지도 계획 1부) 생략
                    return [
                        {
                            name: `붙임 1. ${year}학년도 ${sem} 등교 지도교사 배정표.html`,
                            size: morningDutyHtml.length * 2,
                            data: 'data:text/html;charset=utf-8,' + encodeURIComponent(morningDutyHtml)
                        },
                        {
                            name: `붙임 2. ${year}학년도 ${sem} 등하교 차량 지도교사 배정표.html`,
                            size: busTeacherHtml.length * 2,
                            data: 'data:text/html;charset=utf-8,' + encodeURIComponent(busTeacherHtml)
                        }
                    ];
                }

                // 1학기 및 기타 학기: 붙임 1, 2, 3 전체 첨부
                return [
                    {
                        name: `붙임 1. ${year}학년도 유·초등 등하교 차량 지도 계획.html`,
                        size: planHtml.length * 2,
                        data: 'data:text/html;charset=utf-8,' + encodeURIComponent(planHtml)
                    },
                    {
                        name: `붙임 2. ${year}학년도 ${sem} 등교 지도교사 배정표.html`,
                        size: morningDutyHtml.length * 2,
                        data: 'data:text/html;charset=utf-8,' + encodeURIComponent(morningDutyHtml)
                    },
                    {
                        name: `붙임 3. ${year}학년도 ${sem} 등하교 차량 지도교사 배정표.html`,
                        size: busTeacherHtml.length * 2,
                        data: 'data:text/html;charset=utf-8,' + encodeURIComponent(busTeacherHtml)
                    }
                ];
            }
        },
        {
            id: 2,
            title: '00학년도 0학기 학생 차량 안전 도우미(차장) 봉사활동 시간 인정',
            displayTitle: (year: string, sem: string) => `${year}학년도 ${sem} 학생 차량 안전 도우미(차장) 봉사활동 시간 인정`,
            category: '학생 봉사활동 실적 인정 결재',
            description: '동승 학생 안전 도우미(학생 차장) 봉사활동 실적 승인 및 생활기록부 기록 기안문',
            badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            templateContent: (year: string, sem: string, calConfig?: AcademicCalendarConfig) => {
                const isSecondSemester = sem.includes('2학기');
                const semesterObj = isSecondSemester ? calConfig?.semesters?.sem2 : calConfig?.semesters?.sem1;

                const formatDotDate = (dateStr?: string, defaultFallback = '') => {
                    if (!dateStr) return defaultFallback;
                    try {
                        const d = new Date(dateStr);
                        if (isNaN(d.getTime())) return defaultFallback;
                        return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}.`;
                    } catch {
                        return defaultFallback;
                    }
                };

                const yearNum = parseInt(year, 10) || 2026;
                const defaultStart = isSecondSemester ? `${yearNum}.8.24.` : `${yearNum}.4.6.`;
                const defaultEnd = isSecondSemester ? `${yearNum}.12.31.` : `${yearNum}.7.13.`;

                const startFormatted = formatDotDate(semesterObj?.startDate, defaultStart);
                const endFormatted = formatDotDate(semesterObj?.endDate, defaultEnd);

                return `<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 0px;">1. &nbsp;관련: ${year}학년도 ${sem} 유·초등 등하교 차량 지도 계획 수립(kish-초등-47[${year}. 3. 10.])</p>` +
`<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 0px;">2. &nbsp;위 호에 의거하여 ${year}학년도 ${sem} 학생 차량 안전 도우미(차장)의 봉사활동 시간을 다음과 같이 인정하고 학교생활기록부에 기록하고자 합니다.</p>` +
`<p style="line-height: 1.8; margin-bottom: 6px; font-weight: normal; margin-left: 20px;">가. &nbsp;대상: 1호차 차장 6-6 김안나 등 42명</p>` +
`<p style="line-height: 1.8; margin-bottom: 6px; font-weight: normal; margin-left: 20px;">나. &nbsp;봉사활동 인정 시간: 8시간 [${startFormatted}~ ${endFormatted}]</p>` +
`<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 20px;">다. &nbsp;활동영역: 이웃돕기활동</p>` +
`<div style="margin-top: 24px; line-height: 1.8; font-weight: normal;">` +
`<p style="margin-bottom: 4px; margin-left: 0px;">붙임 &nbsp;&nbsp;${year}학년도 ${sem} 학생 차량 안전 도우미(차장) 명단 1부. &nbsp;&nbsp;끝.</p>` +
`</div>`;
            },
            attachmentsGenerator: (year: string, sem: string, calConfig?: AcademicCalendarConfig) => {
                const isSecondSemester = sem.includes('2학기');
                const semesterObj = isSecondSemester ? calConfig?.semesters?.sem2 : calConfig?.semesters?.sem1;

                const formatDotDate = (dateStr?: string, defaultFallback = '') => {
                    if (!dateStr) return defaultFallback;
                    try {
                        const d = new Date(dateStr);
                        if (isNaN(d.getTime())) return defaultFallback;
                        return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}.`;
                    } catch {
                        return defaultFallback;
                    }
                };

                const yearNum = parseInt(year, 10) || 2026;
                const defaultStart = isSecondSemester ? `${yearNum}.8.24.` : `${yearNum}.4.6.`;
                const defaultEnd = isSecondSemester ? `${yearNum}.12.31.` : `${yearNum}.7.13.`;

                const startFormatted = formatDotDate(semesterObj?.startDate, defaultStart);
                const endFormatted = formatDotDate(semesterObj?.endDate, defaultEnd);
                const periodStr = `${startFormatted} ~ ${endFormatted}`;

                const groupLeaders = [
                    { busNo: '1호차', grade: '6', class: '6', name: '김안나', gender: '여' },
                    { busNo: '1호차', grade: '6', class: '6', name: '박현영', gender: '여' },
                    { busNo: '2호차', grade: '6', class: '4', name: '권순흰', gender: '여' },
                    { busNo: '2호차', grade: '6', class: '5', name: '이은채', gender: '여' },
                    { busNo: '4호차', grade: '6', class: '1', name: '문지유', gender: '여' },
                    { busNo: '4호차', grade: '6', class: '1', name: '곽서후', gender: '남' },
                    { busNo: '5호차', grade: '6', class: '4', name: '황윤허', gender: '남' },
                    { busNo: '5호차', grade: '6', class: '4', name: '김서율', gender: '여' },
                    { busNo: '6호차', grade: '6', class: '2', name: '박준호', gender: '남' },
                    { busNo: '6호차', grade: '6', class: '3', name: '최지우', gender: '여' },
                    { busNo: '8호차', grade: '6', class: '5', name: '이민준', gender: '남' },
                    { busNo: '8호차', grade: '6', class: '5', name: '정유나', gender: '여' },
                    { busNo: '9호차', grade: '6', class: '1', name: '강동현', gender: '남' },
                    { busNo: '9호차', grade: '6', class: '2', name: '윤하은', gender: '여' },
                    { busNo: '10호차', grade: '6', class: '3', name: '임도윤', gender: '남' },
                    { busNo: '10호차', grade: '6', class: '6', name: '한서연', gender: '여' },
                    { busNo: '11호차', grade: '6', class: '4', name: '송지호', gender: '남' },
                    { busNo: '11호차', grade: '6', class: '4', name: '신아린', gender: '여' },
                    { busNo: '12호차', grade: '6', class: '5', name: '오건우', gender: '남' },
                    { busNo: '12호차', grade: '6', class: '5', name: '장예원', gender: '여' },
                    { busNo: '14호차', grade: '6', class: '1', name: '조유준', gender: '남' },
                    { busNo: '14호차', grade: '6', class: '2', name: '배수아', gender: '여' },
                    { busNo: '15호차', grade: '6', class: '3', name: '백시우', gender: '남' },
                    { busNo: '15호차', grade: '6', class: '6', name: '서다인', gender: '여' },
                    { busNo: '15A호차', grade: '6', class: '4', name: '권태윤', gender: '남' },
                    { busNo: '16호차', grade: '6', class: '5', name: '유하준', gender: '남' },
                    { busNo: '17호차', grade: '6', class: '1', name: '황지후', gender: '남' },
                    { busNo: '18호차', grade: '6', class: '2', name: '안소율', gender: '여' },
                    { busNo: '19호차', grade: '6', class: '3', name: '홍주원', gender: '남' },
                    { busNo: '20호차', grade: '6', class: '4', name: '고은서', gender: '여' },
                    { busNo: '22호차', grade: '6', class: '5', name: '문예준', gender: '남' },
                    { busNo: '23호차', grade: '6', class: '6', name: '양채원', gender: '여' },
                    { busNo: '24호차', grade: '6', class: '1', name: '손현우', gender: '남' },
                    { busNo: '25호차', grade: '6', class: '2', name: '노지아', gender: '여' },
                    { busNo: '27호차', grade: '6', class: '3', name: '허도현', gender: '남' },
                    { busNo: '28호차', grade: '6', class: '4', name: '남윤아', gender: '여' },
                    { busNo: '30호차', grade: '6', class: '5', name: '심우진', gender: '남' },
                    { busNo: '34호차', grade: '6', class: '6', name: '하민서', gender: '여' },
                    { busNo: '35호차', grade: '6', class: '1', name: '곽준서', gender: '남' },
                    { busNo: '37호차', grade: '6', class: '2', name: '임예은', gender: '여' },
                    { busNo: '38호차', grade: '6', class: '3', name: '정시우', gender: '남' },
                    { busNo: '40호차', grade: '6', class: '4', name: '채아린', gender: '여' }
                ];

                const leaderRowsHtml = groupLeaders.map((r, idx) => 
                    `<tr><td>${idx + 1}</td><td>${r.busNo}</td><td>${r.grade}학년 ${r.class}반</td><td>${r.name}</td><td>${r.gender}</td><td>8시간</td><td>${periodStr}</td></tr>`
                ).join('\n');

                const volunteerListHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${year}학년도 ${sem} 학생 차량 안전 도우미(차장) 명단</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800;900&display=swap');
  @page { size: A4 portrait; margin: 4mm 6mm; }
  body { font-family: 'Noto Sans KR', sans-serif; color: #0f172a; background-color: #f8fafc; margin: 0; padding: 12px 8px; }
  .page { max-width: 820px; margin: 0 auto; background: #ffffff; padding: 20px 25px; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); box-sizing: border-box; }
  .double-title-container { border-top: 2.5px double #000; border-bottom: 2.5px double #000; padding: 6px 0; text-align: center; margin-bottom: 12px; }
  .double-title { font-size: 19px; font-weight: 900; letter-spacing: -0.5px; }
  table.v-table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10px; }
  table.v-table th, table.v-table td { border: 1px solid #334155; padding: 3px 4px; text-align: center; }
  table.v-table th { background-color: #ecfdf5; font-weight: 800; color: #065f46; font-size: 10.5px; }
  .footer-note { margin-top: 10px; font-size: 10.5px; color: #334155; font-weight: 500; text-align: left; }
  .print-btn-container { text-align: center; margin-bottom: 10px; }
  .print-btn { background: #059669; color: white; border: none; padding: 8px 16px; font-size: 13px; font-weight: 700; border-radius: 8px; cursor: pointer; }
  @media print {
    @page { size: A4 portrait; margin: 4mm 6mm; }
    html, body { background: white; margin: 0; padding: 0; width: 100%; }
    .page { box-shadow: none; padding: 0 !important; margin: 0 !important; max-width: 100% !important; border-radius: 0; }
    .print-btn-container { display: none !important; }
  }
</style>
</head>
<body>
  <div class="print-btn-container">
    <button class="print-btn" onclick="window.print()">PDF 다운로드 / 인쇄하기</button>
  </div>
  <div class="page">
    <div class="double-title-container">
      <div class="double-title">≪ ${year}학년도 ${sem} ≫ 학생 차량 안전 도우미(차장) 명단</div>
    </div>

    <table class="v-table">
      <thead>
        <tr>
          <th style="width:7%;">순번</th>
          <th style="width:12%;">차량번호</th>
          <th style="width:14%;">소속 학급</th>
          <th style="width:15%;">학생 성명</th>
          <th style="width:10%;">성별</th>
          <th style="width:16%;">봉사 인정시간</th>
          <th>봉사활동 인정기간</th>
        </tr>
      </thead>
      <tbody>
${leaderRowsHtml}
      </tbody>
    </table>
    <div class="footer-note">*특이사항 없는 차장의 경우 8시간 봉사 시간(봉사 내용: 학생 차량 안전 도우미, 영역: 이웃돕기활동) 부여</div>
  </div>
</body>
</html>`;

                return [
                    {
                        name: `${year}학년도 ${sem} 학생 차량 안전 도우미(차장) 명단.html`,
                        size: volunteerListHtml.length * 2,
                        data: 'data:text/html;charset=utf-8,' + encodeURIComponent(volunteerListHtml)
                    }
                ];
            }
        },
        {
            id: 3,
            title: '00학년도 0학기 및 00방학 등교 지도(교문) 교사 활동 수당 지급 근거',
            displayTitle: (year: string, sem: string) => `${year}학년도 ${sem} 등교 지도(교문) 교사 활동 수당 지급 근거`,
            category: '교원 등교 지도 활동 수당 지급 결재',
            description: '아침 07:40 ~ 08:20 교문 등교 지도를 전담 수행한 교원에 대한 활동 실적 확인 및 수당 지급 예산 집행 결재',
            badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
            templateContent: (year: string, sem: string, calConfig?: AcademicCalendarConfig) => {
                const opPeriodStr = getOperatingPeriodString(year, sem, calConfig);
                const isFirstSem = sem.includes('1학기');
                const vacationLabel = isFirstSem ? '여름방학' : '겨울방학';
                return `<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 0px;">1. &nbsp;${year}학년도 ${sem} 및 ${vacationLabel} 아침 정문 등교 지도를 수행하는 담당 교원의 활동 수당 지급 집행 계획을 붙임과 같이 제출하고자 합니다.</p>` +
`<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 20px;">가. &nbsp;근무 시간: 매주 월요일~금요일 07:40~08:20 (40분간)</p>` +
`<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 20px;">나. &nbsp;근무 기간: ${opPeriodStr} (${sem} 및 ${vacationLabel})</p>` +
`<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 20px;">다. &nbsp;근무 장소: 학교 정문 및 승하차 지도 구역</p>` +
`<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 20px;">라. &nbsp;예산 과목: 스쿨버스 운영비 - 교원 학생 지도 수당</p>` +
`<div style="margin-top: 24px; line-height: 1.8; font-weight: normal;">` +
`<p style="margin-bottom: 4px; margin-left: 0px;">붙임 &nbsp;&nbsp;1. &nbsp;${year}학년도 ${sem} 및 ${vacationLabel} 등교 지도(교문) 교사 수당 지급 집행 계획 1부.</p>` +
`<p style="margin-bottom: 4px; margin-left: 56px;">2. &nbsp;${year}학년도 ${sem} 등교 지도 교사 일자별 근무 내역서 1부.</p>` +
`<p style="margin-bottom: 4px; margin-left: 56px;">3. &nbsp;${year}학년도 ${vacationLabel} 등교 지도 교사 일자별 근무 내역서 1부. &nbsp;&nbsp;끝.</p>` +
`</div>`;
            },
            // typeId 3: attachments are generated dynamically in handleCreateBusDocDraft (no static generator)
        }
    ];

    const handleCreateBusDocDraft = async (typeId: number) => {
        if (typeId === 2) {
            setIsBusDocModalOpen(false);
            try {
                toast({ title: t('p.admin.bus.500'), description: t('p.admin.bus.501') });
                const latestBuses = buses && buses.length > 0 ? buses : await getBuses();
                const latestStudents = students && students.length > 0 ? students : await getStudents();
                const dbLeaders = await getAllGroupLeaderRecords(latestBuses, latestStudents);
                if (dbLeaders && dbLeaders.length > 0) {
                    setEditableLeaders(dbLeaders);
                } else {
                    setEditableLeaders([]);
                    toast({ title: t('p.admin.bus.502'), description: t('p.admin.bus.503') });
                }
            } catch (err) {
                console.error("Failed to load group leaders from DB:", err);
                setEditableLeaders([]);
            }
            setIsLeaderModalOpen(true);
            return;
        }

        // ─── typeId 3: 등교지도 수당 지급 기안 — 실제 배정표 기반 근무 내역서 생성 ────────
        if (typeId === 3) {
            setIsBusDocModalOpen(false);
            toast({ title: t('p.admin.bus.504'), description: t('p.admin.bus.505') });

            const isSecond = docSemesterName.includes('2학기') || docSemesterName.includes('2');
            const isSummer = docSemesterName.includes('여름');
            const isWinter = docSemesterName.includes('겨울');
            const vacationLabel = isSecond || isWinter ? '겨울방학' : '여름방학';
            const semId = isSecond ? `${docAcademicYear}_2` : isSummer ? `${docAcademicYear}_summer` : isWinter ? `${docAcademicYear}_winter` : `${docAcademicYear}_1`;
            const vacId = isSecond || isWinter ? `${docAcademicYear}_winter` : `${docAcademicYear}_summer`;

            // HTML 공통 스타일
            const commonStyle = `
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800;900&display=swap');
  body { font-family: 'Noto Sans KR', sans-serif; color: #0f172a; background-color: #f8fafc; margin: 0; padding: 25px 15px; }
  .page { max-width: 820px; margin: 0 auto; background: #ffffff; padding: 36px 45px; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); box-sizing: border-box; }
  .double-title-container { border-top: 3px double #000; border-bottom: 3px double #000; padding: 8px 0; text-align: center; margin-bottom: 16px; }
  .double-title { font-size: 19px; font-weight: 900; }
  .summary-box { display: flex; gap: 24px; background: #eef6fc; border: 1px solid #b6d8f1; border-radius: 8px; padding: 10px 16px; margin-bottom: 14px; font-size: 12px; color: #0b5a97; font-weight: 700; }
  table.s-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
  table.s-table th, table.s-table td { border: 1px solid #475569; padding: 6px 8px; text-align: center; }
  table.s-table th { background-color: #d9ebf8; font-weight: 800; color: #0b5a97; }
  table.s-table tr:nth-child(even) td { background-color: #faf9ff; }
  .total-row td { font-weight: 800; background-color: #f0fdf4 !important; color: #166534; }
  .print-btn-container { text-align: center; margin-bottom: 14px; }
  .print-btn { background: #0e6eb8; color: white; border: none; padding: 9px 18px; font-size: 13px; font-weight: 700; border-radius: 8px; cursor: pointer; }
  @media print { body { background: white; padding: 0; } .page { box-shadow: none; padding: 10px; } .print-btn-container { display: none; } }`;

            // 등교지도 수당 단가 (회당, VND) — 배정표 로드 시 Firestore 최신값으로 갱신
            let dutyAllowance = gateDutyAllowance;
            let ledgerAutoSignature = true;
            let allowanceStr = dutyAllowance.toLocaleString('ko-KR');

            // 서명란 자동 날인: 교사별 등록 서명을 CSS 클래스로 1회만 정의해 첨부 HTML 용량을 최소화
            let sigClassByName: Record<string, string> = {};
            let sigCssByClass: Record<string, string> = {};

            // WeekDutyRow[] → 근무 내역서 HTML 행 생성 함수
            const buildLedgerRowsHtml = (rows: any[]): { html: string; totalCount: number } => {
                const dayKeys = ['월', '화', '수', '목', '금'];
                let rowsHtml = '';
                let totalCount = 0;
                let rowIndex = 1;

                for (const week of rows) {
                    for (const dayKey of dayKeys) {
                        const slot = week.days?.[dayKey];
                        if (!slot || slot.isHoliday || !slot.teacherName) continue;

                        const dateObj = new Date(slot.dateStr);
                        const dateFmt = `${dateObj.getFullYear()}. ${dateObj.getMonth() + 1}. ${dateObj.getDate()}.`;
                        rowsHtml += `<tr>
                            <td>${rowIndex}</td>
                            <td>${dateFmt}</td>
                            <td>(${dayKey})</td>
                            <td>${slot.teacherName} 교사</td>
                            <td>07:40~08:20</td>
                            <td>${allowanceStr} VND</td>
                            <td class="sig-cell">${sigClassByName[slot.teacherName.trim()] ? `<span class="sig ${sigClassByName[slot.teacherName.trim()]}" role="img" aria-label="${slot.teacherName} 서명"></span>` : ''}</td>
                        </tr>`;
                        totalCount++;
                        rowIndex++;
                    }
                }
                return { html: rowsHtml, totalCount };
            };

            // 근무 내역서 HTML 빌더
            const buildLedgerHtml = (titleLabel: string, rows: any[], semName: string) => {
                const { html: rowsHtml, totalCount } = buildLedgerRowsHtml(rows);
                // 이 근무 내역서에 실제 등장하는 교사의 서명만 정의 (근무 0회 근무 내역서는 서명 데이터 미포함)
                const usedClasses = Array.from(new Set((rowsHtml.match(/class="sig (sig-\d+)"/g) || []).map(m => m.replace(/^class="sig /, '').replace(/"$/, ''))));
                const sigCss = usedClasses.map(c => sigCssByClass[c] || '').join(' ');
                const totalAmt = (totalCount * dutyAllowance).toLocaleString('ko-KR');
                return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${titleLabel}</title>
<style>${commonStyle}
  td.sig-cell { padding: 2px 6px; height: 30px; }
  .sig { display: inline-block; width: 84px; height: 28px; vertical-align: middle; background-repeat: no-repeat; background-position: center; background-size: contain; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
${sigCss}</style>
</head>
<body>
  <div class="print-btn-container">
    <button class="print-btn" onclick="window.print()">PDF 다운로드 / 인쇄하기</button>
  </div>
  <div class="page">
    <div class="double-title-container">
      <div class="double-title">≪ ${docAcademicYear}학년도 ${semName} ≫ 등교 지도 교사 일자별 근무 내역서</div>
    </div>
    <div class="summary-box">
      <span>· 근무 시간: 07:40~08:20 (40분)</span>
      <span>· 총 근무 횟수: ${totalCount}회</span>
      <span>· 총 지급 예정 금액: ${totalAmt} VND</span>
    </div>
    <table class="s-table">
      <thead>
        <tr>
          <th style="width:5%">번호</th>
          <th style="width:16%">일 자</th>
          <th style="width:7%">요일</th>
          <th style="width:20%">담당 교사</th>
          <th style="width:15%">근무 시간</th>
          <th style="width:17%">지급 예정 금액</th>
          <th>서 명</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml || '<tr><td colspan="7" style="text-align:center; color:#999; padding:20px;">배정표 데이터를 불러오는 중 오류가 발생했거나 근무 기록이 없습니다.</td></tr>'}
        <tr class="total-row">
          <td colspan="5" style="text-align:right; padding-right:16px;">합 계</td>
          <td>${totalAmt} VND</td>
          <td></td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>`;
            };

            // Firestore에서 배정표 로드
            let semRows: any[] = [];
            let vacRows: any[] = [];
            let semPeriodStr = '';
            let vacPeriodStr = '';
            try {
                const dutySnap = await getDoc(doc(db(), 'config', 'morningGateDutyMulti'));
                if (dutySnap.exists()) {
                    const dutyData = dutySnap.data() as any;
                    dutyAllowance = resolveGateDutyAllowance(dutyData);
                    ledgerAutoSignature = resolveLedgerAutoSignature(dutyData);
                    allowanceStr = dutyAllowance.toLocaleString('ko-KR');
                    semRows = dutyData?.schedules?.[semId] || [];
                    vacRows = dutyData?.schedules?.[vacId] || [];

                    const semInfo = dutyData?.semesters?.[semId];
                    const vacInfo = dutyData?.semesters?.[vacId];
                    if (semInfo?.startDate && semInfo?.endDate) {
                        const s = new Date(semInfo.startDate);
                        const e = new Date(semInfo.endDate);
                        semPeriodStr = `${s.getFullYear()}.${s.getMonth()+1}.${s.getDate()}. ~ ${e.getFullYear()}.${e.getMonth()+1}.${e.getDate()}.`;
                    }
                    if (vacInfo?.startDate && vacInfo?.endDate) {
                        const s = new Date(vacInfo.startDate);
                        const e = new Date(vacInfo.endDate);
                        vacPeriodStr = `${s.getFullYear()}.${s.getMonth()+1}.${s.getDate()}. ~ ${e.getFullYear()}.${e.getMonth()+1}.${e.getDate()}.`;
                    }
                } else {
                    toast({ variant: 'destructive', title: t('p.admin.bus.508'), description: t('p.admin.bus.509') });
                }
            } catch (err) {
                console.error('Failed to load duty schedule from Firestore:', err);
                toast({ variant: 'destructive', title: t('p.admin.bus.510'), description: t('p.admin.bus.511') });
            }

            // 근무 내역서 서명란: 프로필 등록 서명(없으면 성명 직인)을 교사별로 축소·1회 정의
            // [등교지도 설정]에서 자동 넣기를 해제하면 서명란을 비워 직접 서명용으로 출력
            if (ledgerAutoSignature) try {
                const sigMap = await getTeacherSignaturesDirectory();
                const names = new Set<string>();
                for (const week of [...semRows, ...vacRows]) {
                    for (const dayKey of ['월', '화', '수', '목', '금']) {
                        const slot = week?.days?.[dayKey];
                        if (slot && !slot.isHoliday && slot.teacherName) names.add(String(slot.teacherName).trim());
                    }
                }
                let idx = 0;
                for (const name of names) {
                    const registered = sigMap[name];
                    const raw = getTeacherStampSignature(name, registered);
                    const img = isActualSignature(raw) ? await shrinkSignatureImage(raw) : raw;
                    const cls = `sig-${idx++}`;
                    sigClassByName[name] = cls;
                    sigCssByClass[cls] = `.${cls} { background-image: url("${img.replace(/"/g, '%22')}"); }`;
                }
            } catch (err) {
                console.warn('근무 내역서 서명 조회 경고:', err);
            }

            // 집행 계획서 HTML
            const opPeriodStr = semPeriodStr && vacPeriodStr 
                ? `${semPeriodStr} (${docSemesterName}), ${vacPeriodStr} (${vacationLabel})`
                : getOperatingPeriodString(docAcademicYear, docSemesterName, docConfig.academicCalendar);

            const stipendPlanHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${docAcademicYear}학년도 ${docSemesterName} 및 ${vacationLabel} 등교 지도(교문) 교사 수당 지급 집행 계획</title>
<style>${commonStyle}
  .header-title { font-size: 21px; font-weight: 800; text-align: center; color: #0f172a; margin-bottom: 4px; }
  .section-badge { display: inline-flex; align-items: center; background-color: #0e6eb8; color: #fff; font-weight: 800; font-size: 13px; padding: 3px 12px; border-radius: 20px; margin-top: 18px; margin-bottom: 8px; }
  p { font-size: 13px; line-height: 1.7; color: #334155; margin: 4px 0 4px 12px; }
</style>
</head>
<body>
  <div class="print-btn-container">
    <button class="print-btn" onclick="window.print()">PDF 다운로드 / 인쇄하기</button>
  </div>
  <div class="page">
    <div class="header-title">${docAcademicYear}학년도 ${docSemesterName} 및 ${vacationLabel} 등교 지도(교문) 교사 수당 지급 집행 계획</div>
    <hr style="border-top:2px solid #0e6eb8; margin: 10px 0 20px;">
    <div class="section-badge">1. 목 적</div>
    <p>아침 정문 등교 지도 교사의 노고 격려 및 규정에 따른 활동 수당 지급 집행.</p>
    <div class="section-badge">2. 집행 내용</div>
    <p>가. 근무 시간: 매주 월요일~금요일 07:40~08:20 (40분간)</p>
    <p>나. 근무 기간: <strong>${opPeriodStr}</strong></p>
    <p>다. 지급 단가: 1회 등교 지도당 ${allowanceStr}VND</p>
    <p>라. 지급 대상: 배정표에 따라 실제 등교 지도를 수행한 교사</p>
  </div>
</body>
</html>`;

            const semLedgerHtml = buildLedgerHtml(
                `${docAcademicYear}학년도 ${docSemesterName} 등교 지도 교사 일자별 근무 내역서`,
                semRows,
                docSemesterName
            );
            const vacLedgerHtml = buildLedgerHtml(
                `${docAcademicYear}학년도 ${vacationLabel} 등교 지도 교사 일자별 근무 내역서`,
                vacRows,
                vacationLabel
            );

            const docType3 = BUS_DOCUMENT_TYPES.find(d => d.id === 3)!;
            const title = docType3.displayTitle(docAcademicYear, docSemesterName);
            const content = docType3.templateContent(docAcademicYear, docSemesterName, docConfig.academicCalendar);
            const attachments = [
                {
                    name: `붙임 1. ${docAcademicYear}학년도 ${docSemesterName} 및 ${vacationLabel} 등교 지도(교문) 교사 수당 지급 집행 계획.html`,
                    size: stipendPlanHtml.length * 2,
                    data: 'data:text/html;charset=utf-8,' + encodeURIComponent(stipendPlanHtml)
                },
                {
                    name: `붙임 2. ${docAcademicYear}학년도 ${docSemesterName} 등교 지도 교사 일자별 근무 내역서.html`,
                    size: semLedgerHtml.length * 2,
                    data: 'data:text/html;charset=utf-8,' + encodeURIComponent(semLedgerHtml)
                },
                {
                    name: `붙임 3. ${docAcademicYear}학년도 ${vacationLabel} 등교 지도 교사 일자별 근무 내역서.html`,
                    size: vacLedgerHtml.length * 2,
                    data: 'data:text/html;charset=utf-8,' + encodeURIComponent(vacLedgerHtml)
                }
            ];

            sessionStorage.setItem('pending_doc_draft', JSON.stringify({ templateKey: 'bus_doc_3', templateName: docType3.category, title, content, attachments }));
            setIsBusDocModalOpen(false);
            router.push('/new?busTemplate=true&templateKey=bus_doc_3');
            toast({ title: t('p.admin.bus.518'), description: t('p.admin.bus.519', { title, docSemesterName, vacationLabel }) });
            return;
        }


        const docType = BUS_DOCUMENT_TYPES.find(d => d.id === typeId);
        if (!docType) return;

        let loadedOrgStructure: OrgStructure | Partial<OrgStructure> | undefined = undefined;
        let loadedUsers: UserProfile[] | undefined = undefined;
        let dutyScheduleRows: any[] = [];
        try {
            loadedOrgStructure = await getOrgStructure();
            loadedUsers = await getUsersDirectory();

            const dutySnap = await getDoc(doc(db(), 'config', 'morningGateDutyMulti'));
            if (dutySnap.exists()) {
                const dutyData = dutySnap.data() as any;
                const isSecond = docSemesterName.includes('2학기') || docSemesterName.includes('2');
                const isSummer = docSemesterName.includes('여름');
                const isWinter = docSemesterName.includes('겨울');
                const semId = isSecond ? `${docAcademicYear}_2` : isSummer ? `${docAcademicYear}_summer` : isWinter ? `${docAcademicYear}_winter` : `${docAcademicYear}_1`;
                dutyScheduleRows = dutyData?.schedules?.[semId] || dutyData?.schedules?.[`${docAcademicYear}_1`] || [];
            }
        } catch (err) {
            console.error("Failed to load duty schedules for doc generation:", err);
        }

        const title = docType.displayTitle(docAcademicYear, docSemesterName);
        const content = docType.templateContent(docAcademicYear, docSemesterName, docConfig.academicCalendar);
        const attachments = docType.attachmentsGenerator 
            ? docType.attachmentsGenerator(docAcademicYear, docSemesterName, docConfig.academicCalendar, buses, routes, destinations, teachers, loadedOrgStructure, loadedUsers, dutyScheduleRows) 
            : [];
        
        sessionStorage.setItem('pending_doc_draft', JSON.stringify({ templateKey: `bus_doc_${typeId}`, templateName: docType.category, title, content, attachments }));
        setIsBusDocModalOpen(false);
        router.push(`/new?busTemplate=true&templateKey=bus_doc_${typeId}`);
        toast({ title: t('p.admin.bus.520'), description: t('p.admin.bus.521', { title }) });
    };

    const handleConfirmAndCreateVolunteerDoc = () => {
        if (editableLeaders.length === 0) {
            toast({ variant: 'destructive', title: t('p.admin.bus.522'), description: t('p.admin.bus.523') });
            return;
        }

        const docType = BUS_DOCUMENT_TYPES.find(d => d.id === 2);
        if (!docType) return;

        const isSecondSemester = docSemesterName.includes('2학기');
        const calConfig = docConfig.academicCalendar;
        const semesterObj = isSecondSemester ? calConfig?.semesters?.sem2 : calConfig?.semesters?.sem1;

        const formatDotDate = (dateStr?: string, defaultFallback = '') => {
            if (!dateStr) return defaultFallback;
            try {
                const d = new Date(dateStr);
                if (isNaN(d.getTime())) return defaultFallback;
                return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}.`;
            } catch {
                return defaultFallback;
            }
        };

        const yearNum = parseInt(docAcademicYear, 10) || 2026;
        const defaultStart = isSecondSemester ? `${yearNum}.8.24.` : `${yearNum}.4.6.`;
        const defaultEnd = isSecondSemester ? `${yearNum}.12.31.` : `${yearNum}.7.13.`;

        const startFormatted = formatDotDate(semesterObj?.startDate, defaultStart);
        const endFormatted = formatDotDate(semesterObj?.endDate, defaultEnd);
        const periodStr = `${startFormatted} ~ ${endFormatted}`;

        const firstStudent = editableLeaders[0];
        const firstLeaderDisplay = `${firstStudent.busNo} 차장 ${firstStudent.grade}-${firstStudent.class} ${firstStudent.name}`;

        const title = docType.displayTitle(docAcademicYear, docSemesterName);
        
        const content = `<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 0px;">1. &nbsp;관련: ${docAcademicYear}학년도 ${docSemesterName} 유·초등 등하교 차량 지도 계획 수립(kish-초등-47[${docAcademicYear}. 3. 10.])</p>` +
`<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 0px;">2. &nbsp;위 호에 의거하여 ${docAcademicYear}학년도 ${docSemesterName} 학생 차량 안전 도우미(차장)의 봉사활동 시간을 다음과 같이 인정하고 학교생활기록부에 기록하고자 합니다.</p>` +
`<p style="line-height: 1.8; margin-bottom: 6px; font-weight: normal; margin-left: 20px;">가. &nbsp;대상: ${firstLeaderDisplay} 등 ${editableLeaders.length}명</p>` +
`<p style="line-height: 1.8; margin-bottom: 6px; font-weight: normal; margin-left: 20px;">나. &nbsp;봉사활동 인정 시간: 8시간 [${startFormatted}~ ${endFormatted}]</p>` +
`<p style="line-height: 1.8; margin-bottom: 8px; font-weight: normal; margin-left: 20px;">다. &nbsp;활동영역: 이웃돕기활동</p>` +
`<div style="margin-top: 24px; line-height: 1.8; font-weight: normal;">` +
`<p style="margin-bottom: 4px; margin-left: 0px;">붙임 &nbsp;&nbsp;${docAcademicYear}학년도 ${docSemesterName} 학생 차량 안전 도우미(차장) 명단 1부. &nbsp;&nbsp;끝.</p>` +
`</div>`;

        const leaderRowsHtml = editableLeaders.map((r, idx) => 
            `<tr><td>${idx + 1}</td><td>${r.busNo}</td><td>${r.grade}학년 ${r.class}반</td><td>${r.name}</td><td>${r.gender}</td><td>${r.hours}</td><td>${periodStr}</td></tr>`
        ).join('\n');

        const volunteerListHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${docAcademicYear}학년도 ${docSemesterName} 학생 차량 안전 도우미(차장) 명단</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800;900&display=swap');
  @page { size: A4 portrait; margin: 4mm 6mm; }
  body { font-family: 'Noto Sans KR', sans-serif; color: #0f172a; background-color: #f8fafc; margin: 0; padding: 12px 8px; }
  .page { max-width: 820px; margin: 0 auto; background: #ffffff; padding: 20px 25px; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); box-sizing: border-box; }
  .double-title-container { border-top: 2.5px double #000; border-bottom: 2.5px double #000; padding: 6px 0; text-align: center; margin-bottom: 12px; }
  .double-title { font-size: 19px; font-weight: 900; letter-spacing: -0.5px; }
  table.v-table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10px; }
  table.v-table th, table.v-table td { border: 1px solid #334155; padding: 3px 4px; text-align: center; }
  table.v-table th { background-color: #ecfdf5; font-weight: 800; color: #065f46; font-size: 10.5px; }
  .footer-note { margin-top: 10px; font-size: 10.5px; color: #334155; font-weight: 500; text-align: left; }
  .print-btn-container { text-align: center; margin-bottom: 10px; }
  .print-btn { background: #059669; color: white; border: none; padding: 8px 16px; font-size: 13px; font-weight: 700; border-radius: 8px; cursor: pointer; }
  @media print {
    @page { size: A4 portrait; margin: 4mm 6mm; }
    html, body { background: white; margin: 0; padding: 0; width: 100%; }
    .page { box-shadow: none; padding: 0 !important; margin: 0 !important; max-width: 100% !important; border-radius: 0; }
    .print-btn-container { display: none !important; }
  }
</style>
</head>
<body>
  <div class="print-btn-container">
    <button class="print-btn" onclick="window.print()">PDF 다운로드 / 인쇄하기</button>
  </div>
  <div class="page">
    <div class="double-title-container">
      <div class="double-title">≪ ${docAcademicYear}학년도 ${docSemesterName} ≫ 학생 차량 안전 도우미(차장) 명단</div>
    </div>

    <table class="v-table">
      <thead>
        <tr>
          <th style="width:7%;">순번</th>
          <th style="width:12%;">차량번호</th>
          <th style="width:14%;">소속 학급</th>
          <th style="width:15%;">학생 성명</th>
          <th style="width:10%;">성별</th>
          <th style="width:16%;">봉사 인정시간</th>
          <th>봉사활동 인정기간</th>
        </tr>
      </thead>
      <tbody>
${leaderRowsHtml}
      </tbody>
    </table>
    <div class="footer-note">*특이사항 없는 차장의 경우 8시간 봉사 시간(봉사 내용: 학생 차량 안전 도우미, 영역: 이웃돕기활동) 부여</div>
  </div>
</body>
</html>`;

        const attachments = [
            {
                name: `${docAcademicYear}학년도 ${docSemesterName} 학생 차량 안전 도우미(차장) 명단.html`,
                size: volunteerListHtml.length * 2,
                data: 'data:text/html;charset=utf-8,' + encodeURIComponent(volunteerListHtml)
            }
        ];

        sessionStorage.setItem('pending_doc_draft', JSON.stringify({ templateKey: 'bus_doc_2', templateName: docType.category, title, content, attachments }));
        setIsLeaderModalOpen(false);
        router.push('/new?busTemplate=true&templateKey=bus_doc_2');
        toast({ title: t('p.admin.bus.532'), description: t('p.admin.bus.533', { length: editableLeaders.length }) });
    };

    const [isNotificationsModalOpen, setIsNotificationsModalOpen] = useState(false);

    const titleActions = (
        <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
            {/* 0. 뷰 모드 (학기 중 / 방학 중) */}
            <div className="bg-slate-100/90 border border-slate-200/90 rounded-lg px-2 py-1 flex items-center gap-1 h-8 shrink-0">
                <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap hidden md:inline">{t('p.admin.bus.534')}</span>
                <div className="flex items-center gap-0.5 bg-white rounded-md border border-slate-200/60 p-0.5">
                    <Button
                        variant={adminViewMode === 'regular' ? 'default' : 'ghost'}
                        size="sm"
                        className="text-[11px] h-6 px-2 font-bold rounded whitespace-nowrap"
                        onClick={() => setAdminViewMode('regular')}
                    >
                        {t('regular')}
                    </Button>
                    <Button
                        variant={adminViewMode === 'vacation' ? 'default' : 'ghost'}
                        size="sm"
                        className="text-[11px] h-6 px-2 font-bold rounded whitespace-nowrap"
                        onClick={() => setAdminViewMode('vacation')}
                    >
                        {t('vacation')}
                    </Button>
                </div>
            </div>

            {/* 0b. 적용 모드 */}
            <div className="bg-slate-100/90 border border-slate-200/90 rounded-lg px-2 py-1 flex items-center gap-1.5 h-8 shrink-0">
                <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap hidden md:inline">{t('p.admin.bus.535')}</span>
                <Badge
                    variant={activeSystemMode === 'vacation' ? 'destructive' : 'secondary'}
                    className="text-[10px] font-bold px-1.5 py-0.5 whitespace-nowrap shrink-0"
                >
                    {activeSystemMode === 'vacation' ? t('vacation') : t('regular')}
                </Badge>
                {adminViewMode !== activeSystemMode && (
                    <Button
                        variant="destructive"
                        size="sm"
                        className="text-[11px] h-6 px-1.5 font-bold cursor-pointer animate-pulse shrink-0 whitespace-nowrap rounded"
                        onClick={async () => {
                            try {
                                await updateGlobalSettings({ semesterMode: adminViewMode });
                                toast({
                                    title: t('p.admin.bus.536'),
                                    description: `[${adminViewMode === 'vacation' ? '방학 중 (방과후)' : t('p.admin.bus.537')}] 모드가 정상 반영되었습니다.`
                                });
                            } catch (e) {
                                toast({ title: t('p.admin.bus.538'), description: t('p.admin.bus.539'), variant: 'destructive' });
                            }
                        }}
                    >
                        {t('c.teacher.homeroom.seating.PraiseGaugeBar.17')}
                    </Button>
                )}
            </div>

            {/* 🌟 방과후 노선 이동 및 하교 복귀 액션 버튼 (방과후 운영 종료 시 숨김) */}
            {!afterschoolClosed && (
            <Button
                type="button"
                variant="ghost"
                onClick={transferState?.isTransferred ? handleRevertTransfer : handleExecuteTransfer}
                disabled={isTransferring}
                className={cn(
                    "h-8 px-2 sm:px-2.5 font-bold text-xs rounded-lg shadow-none flex items-center gap-1 cursor-pointer transition whitespace-nowrap border",
                    transferState?.isTransferred
                        ? "bg-indigo-50 hover:bg-indigo-100/80 border-indigo-300 text-indigo-900"
                        : "bg-amber-50 hover:bg-amber-100/80 border-amber-300 text-amber-900 animate-pulse"
                )}
                title={transferState?.isTransferred ? t('p.admin.bus.540') : t('p.admin.bus.541')}
            >
                {isTransferring ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-700 shrink-0" />
                ) : (
                    <ArrowRightLeft className={cn("w-3.5 h-3.5 shrink-0", transferState?.isTransferred ? "text-indigo-700" : "text-amber-700")} />
                )}
                <span className="hidden sm:inline">
                    {transferState?.isTransferred ? t('p.admin.bus.542') : t('c.afterschool.teacher.StudentManagement.182')}
                </span>
                <span className="inline sm:hidden text-[11px]">
                    {transferState?.isTransferred ? t('p.admin.bus.543') : t('p.admin.bus.544')}
                </span>
                {transferState?.isTransferred ? (
                    <Badge className="bg-indigo-600 text-white text-[9px] px-1 py-0 font-bold ml-0.5">
                        {t('p.admin.bus.545')}
                    </Badge>
                ) : (
                    <Badge className="bg-amber-600 text-white text-[9px] px-1 py-0 font-bold ml-0.5">
                        {t('p.admin.bus.546')}
                    </Badge>
                )}
            </Button>
            )}

            {/* 0. 푸시 알림 관리 팝업 버튼 (모바일 숨김) */}
            <Dialog open={isNotificationsModalOpen} onOpenChange={setIsNotificationsModalOpen}>
                <DialogTrigger asChild>
                    <Button
                        type="button"
                        variant="ghost"
                        className="h-8 px-2 sm:px-2.5 bg-slate-100/90 hover:bg-slate-200/80 border border-slate-200/90 text-slate-700 font-bold text-xs rounded-lg shadow-none hidden sm:inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                        title={t('p.admin.bus.547')}
                    >
                        <Bell className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>{t('admin.tabs.notifications')}</span>
                    </Button>
                </DialogTrigger>
                <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0">
                    <DialogHeader className="p-5 pb-3 border-b bg-slate-50/80 shrink-0">
                        <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <Bell className="w-5 h-5 text-indigo-600" />
                            {t('p.admin.bus.548')}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 mt-0.5">
                            {t('p.admin.bus.549')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-5 overflow-y-auto flex-1">
                        <NotificationManagementTab teachers={teachers} />
                    </div>
                </DialogContent>
            </Dialog>

            {/* 1. 스쿨버스 관련 공문서 작성 버튼 (모바일 숨김) */}
            <Button
                type="button"
                variant="ghost"
                onClick={() => setIsBusDocModalOpen(true)}
                className="h-8 px-2 sm:px-2.5 bg-slate-100/90 hover:bg-slate-200/80 border border-slate-200/90 text-slate-700 font-bold text-xs rounded-lg shadow-none hidden sm:inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                title={t('p.admin.bus.550')}
            >
                <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>{t('p.admin.bus.551')}</span>
                <Badge variant="outline" className="bg-white text-slate-600 border-slate-200/90 text-[10px] px-1 py-0 font-bold whitespace-nowrap hidden md:inline-flex">
                    {t('p.admin.bus.552')}
                </Badge>
            </Button>

            {/* 2. 학부모 탑승 신청 제어 카드 (모바일 숨김) */}
            <div className="bg-slate-100/90 border border-slate-200/90 rounded-lg px-2 sm:px-2.5 py-1 hidden sm:flex items-center gap-1.5 sm:gap-2 h-8 shadow-none shrink-0" title={t('p.admin.bus.553')}>
                <span className="text-[11px] sm:text-xs font-bold text-slate-700 whitespace-nowrap">{t('p.admin.bus.554')}</span>
                <Badge 
                    variant="outline"
                    className={cn(
                        "text-[9px] sm:text-[10px] font-bold px-1 sm:px-1.5 py-0 whitespace-nowrap shrink-0", 
                        docConfig.isBusApplyActive 
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200" 
                            : "bg-white text-slate-500 border-slate-200"
                    )}
                >
                    {docConfig.isBusApplyActive ? t('p.admin.bus.555') : t('afterschool.teacher.status_closed')}
                </Badge>
                <Switch 
                    checked={docConfig.isBusApplyActive ?? false}
                    onCheckedChange={handleToggleBusApply}
                    className="data-[state=checked]:bg-indigo-600 h-4 w-7 shrink-0 ml-0.5"
                />
            </div>

            {/* 3. 시스템 설정 버튼 */}
            <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
                <DialogTrigger asChild>
                    <Button variant="outline" size="icon" className="h-8 w-8 p-0 cursor-pointer border-slate-200 hover:bg-slate-50 shrink-0" title={t('ui.header.duty_system')}>
                        <Settings className="h-4 w-4 text-slate-600" />
                    </Button>
                </DialogTrigger>
                <AdminSettingsDialogContent 
                    buses={buses}
                    students={students}
                    routes={routes}
                    destinations={destinations}
                    teachers={teachers}
                    afterSchoolClasses={afterSchoolClasses}
                    onClose={() => setIsSettingsOpen(false)}
                />
            </Dialog>
        </div>
    );

    return (
        <MainLayout titleActions={titleActions} contentClassName="p-0">
            <AdminPageContent
                buses={buses}
                students={students}
                routes={routes}
                destinations={destinations}
                suggestedDestinations={suggestedDestinations}
                teachers={teachers}
                afterSchoolTeachers={afterSchoolTeachers}
                saturdayTeachers={saturdayTeachers}
                pendingStudents={pendingStudents}
                afterSchoolClasses={afterSchoolClasses}
                semesterMode={adminViewMode}
                activeSystemMode={activeSystemMode}
                transferState={transferState}
                afterschoolClosed={afterschoolClosed}
                onSemesterModeChange={(mode) => setAdminViewMode(mode)}
                onApplySystemMode={async () => {
                    try {
                        await updateGlobalSettings({ semesterMode: adminViewMode });
                        toast({ 
                            title: t('p.admin.bus.536'), 
                            description: `교사 및 학부모 앱에 [${adminViewMode === 'vacation' ? '방학 중 (방과후)' : '학기 중 (일반)'}] 모드가 정상 반영되었습니다.` 
                        });
                    } catch (e) {
                        toast({ title: t('p.admin.bus.538'), description: t('p.admin.bus.539'), variant: 'destructive' });
                    }
                }}
                onOpenBusDocModal={async () => {
                    try {
                        const dutySnap = await getDoc(doc(db(), 'config', 'morningGateDutyMulti'));
                        if (dutySnap.exists()) {
                            const data = dutySnap.data();
                            const activeSemId = data?.activeSemesterId || '2026_1';
                            const semInfo = data?.semesters?.[activeSemId];
                            if (semInfo) {
                                const yearMatch = semInfo.name.match(/\d{4}/);
                                if (yearMatch) setDocAcademicYear(yearMatch[0]);
                                if (semInfo.name.includes('2학기') || semInfo.id?.includes('_2')) setDocSemesterName('2학기');
                                else if (semInfo.name.includes('여름') || semInfo.id?.includes('summer')) setDocSemesterName('여름방학');
                                else if (semInfo.name.includes('겨울') || semInfo.id?.includes('winter')) setDocSemesterName('겨울방학');
                                else setDocSemesterName('1학기');
                            }
                        }
                    } catch (e) {
                        console.error("Failed to sync active semester for doc modal:", e);
                    }
                    setIsBusDocModalOpen(true);
                }}
            />

            {/* 📝 스쿨버스 관련 공문서 작성 선택 모달 */}
            <Dialog open={isBusDocModalOpen} onOpenChange={setIsBusDocModalOpen}>
                <DialogContent className="sm:max-w-[620px] max-h-[85vh] overflow-y-auto rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                            <FileText className="w-5 h-5 text-indigo-600 shrink-0" />
                            <span>{t('p.admin.bus.556')}</span>
                            <Badge variant="outline" className="text-[10px] bg-indigo-50 text-indigo-700 border-indigo-200 font-bold shrink-0">
                                {t('p.admin.bus.557')}
                            </Badge>
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500">
                            {t('c.safety.education.SafetyDocModal.17')}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2 text-xs">
                        {/* 학년도 / 학기 선택 바 */}
                        <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                            <div className="flex items-center gap-1.5 flex-1">
                                <Label className="text-xs font-bold text-slate-700 whitespace-nowrap">{t('c.safety.education.SafetyDocModal.18')}</Label>
                                <Input 
                                    value={docAcademicYear} 
                                    onChange={e => setDocAcademicYear(e.target.value)} 
                                    className="h-8 text-xs font-bold w-24 bg-white"
                                    placeholder="2026"
                                />
                            </div>
                            <div className="flex items-center gap-1.5 flex-1">
                                <Label className="text-xs font-bold text-slate-700 whitespace-nowrap">{t('c.safety.education.SafetyDocModal.19')}</Label>
                                <Select value={docSemesterName} onValueChange={setDocSemesterName}>
                                    <SelectTrigger className="h-8 text-xs font-bold w-32 bg-white border-slate-200">
                                        <SelectValue placeholder={t('c.bus.morning_gate_duty_dialog.9')} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="1학기" className="text-xs font-semibold">{t('c.document_form.17')}</SelectItem>
                                        <SelectItem value="2학기" className="text-xs font-semibold">{t('c.document_form.130')}</SelectItem>
                                        <SelectItem value="여름방학" className="text-xs font-semibold">{t('c.document_form.129')}</SelectItem>
                                        <SelectItem value="겨울방학" className="text-xs font-semibold">{t('c.document_form.131')}</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* 공문서 3종 선택 목록 카드 */}
                        <div className="space-y-2.5">
                            <Label className="font-bold text-slate-800 text-xs">
                                {t('c.safety.education.SafetyDocModal.26')}
                            </Label>
                            <div className="grid grid-cols-1 gap-2.5">
                                {BUS_DOCUMENT_TYPES.map(docType => {
                                    const isSelected = selectedBusDocType === docType.id;
                                    return (
                                        <div
                                            key={docType.id}
                                            onClick={() => setSelectedBusDocType(docType.id)}
                                            className={cn(
                                                "p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col gap-1.5 relative",
                                                isSelected 
                                                    ? "bg-indigo-50/80 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs" 
                                                    : "bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50/50"
                                            )}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-md border", docType.badgeColor)}>
                                                    {docType.category}
                                                </span>
                                                {isSelected && (
                                                    <Badge className="bg-indigo-600 text-white text-[10px] px-2 py-0.5 font-bold flex items-center gap-1">
                                                        <Check className="w-3 h-3" /> {' '}{t('p.teacher.homeroom.67')}
                                                    </Badge>
                                                )}
                                            </div>

                                            <h5 className="font-bold text-slate-900 text-xs sm:text-sm mt-0.5 leading-snug">
                                                {docType.displayTitle(docAcademicYear, docSemesterName)}
                                            </h5>

                                            <p className="text-[11px] text-slate-500 leading-relaxed">
                                                {docType.description}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    <DialogFooter className="flex-col sm:flex-row gap-2 pt-2 border-t">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setIsBusDocModalOpen(false)}
                            className="h-9 text-xs font-semibold text-slate-600 border-slate-300 rounded-xl"
                        >
                            {t('cancel')}
                        </Button>

                        <Button
                            type="button"
                            disabled={!selectedBusDocType}
                            onClick={() => selectedBusDocType && handleCreateBusDocDraft(selectedBusDocType)}
                            className="h-9 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs disabled:opacity-50"
                        >
                            <FilePlus className="w-3.5 h-3.5 mr-1.5" />
                            {t('c.safety.education.SafetyDocModal.27')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* 학생 차량 안전 도우미(차장) 명단 점검 및 봉사시간 편집 모달 */}
            <Dialog open={isLeaderModalOpen} onOpenChange={setIsLeaderModalOpen}>
                <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-6 overflow-hidden">
                    <DialogHeader className="pb-2 border-b">
                        <DialogTitle className="text-lg font-bold flex items-center gap-2 text-emerald-800">
                            <Users className="h-5 w-5 text-emerald-600" />
                            {t('p.admin.bus.558')}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-600">
                            {t('p.admin.bus.559')}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex-1 overflow-y-auto py-3 space-y-4">
                        {/* 차장 명단 편집 테이블 */}
                        <div className="border border-slate-200 rounded-lg overflow-hidden">
                            <table className="w-full text-xs text-left border-collapse">
                                <thead className="bg-emerald-50/80 text-emerald-900 font-bold border-b border-slate-200">
                                    <tr>
                                        <th className="p-2 text-center w-12">{t('c.volunteer.ApplyTabContent.8')}</th>
                                        <th className="p-2 text-center w-24">{t('p.admin.bus.560')}</th>
                                        <th className="p-2 text-center w-24">{t('p.admin.bus.561')}</th>
                                        <th className="p-2 text-center w-28">{t('p.admin.bus.562')}</th>
                                        <th className="p-2 text-center w-16">{t('student.gender')}</th>
                                        <th className="p-2 text-center w-36">{t('p.admin.bus.563')}</th>
                                        <th className="p-2 text-center w-16">{t('delete')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {editableLeaders.map((row, idx) => (
                                        <tr key={row.id || idx} className="hover:bg-slate-50 transition">
                                            <td className="p-2 text-center font-semibold text-slate-500">{idx + 1}</td>
                                            <td className="p-2 text-center font-bold text-slate-800">{row.busNo}</td>
                                            <td className="p-2 text-center text-slate-600">{t('p.parents.bus.student.student_page_content.4', { grade: row.grade, class: row.class })}</td>
                                            <td className="p-2 text-center font-bold text-emerald-900">{row.name}</td>
                                            <td className="p-2 text-center text-slate-600">{row.gender}</td>
                                            <td className="p-2 text-center">
                                                <Input
                                                    value={row.hours}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setEditableLeaders(prev => prev.map((item, i) => i === idx ? { ...item, hours: val } : item));
                                                    }}
                                                    className="h-7 text-xs text-center font-bold border-slate-300 focus:border-emerald-500 w-28 mx-auto"
                                                />
                                            </td>
                                            <td className="p-2 text-center">
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    onClick={() => {
                                                        setEditableLeaders(prev => prev.filter((_, i) => i !== idx));
                                                    }}
                                                    className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* 신규 차장 인라인 추가 양식 */}
                        <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
                            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                <PlusCircle className="h-3.5 w-3.5 text-emerald-600" />
                                {t('p.admin.bus.564')}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap text-xs">
                                <Input 
                                    placeholder={t('p.admin.bus.565')} 
                                    value={newLeaderForm.busNo} 
                                    onChange={e => setNewLeaderForm(p => ({ ...p, busNo: e.target.value }))}
                                    className="h-8 text-xs w-24 bg-white" 
                                />
                                <Input 
                                    placeholder={t('p.admin.bus.566')} 
                                    value={newLeaderForm.grade} 
                                    onChange={e => setNewLeaderForm(p => ({ ...p, grade: e.target.value }))}
                                    className="h-8 text-xs w-16 bg-white" 
                                />
                                <Input 
                                    placeholder={t('p.admin.bus.567')} 
                                    value={newLeaderForm.class} 
                                    onChange={e => setNewLeaderForm(p => ({ ...p, class: e.target.value }))}
                                    className="h-8 text-xs w-16 bg-white" 
                                />
                                <Input 
                                    placeholder={t('p.admin.bus.562')} 
                                    value={newLeaderForm.name} 
                                    onChange={e => setNewLeaderForm(p => ({ ...p, name: e.target.value }))}
                                    className="h-8 text-xs w-28 bg-white" 
                                />
                                <Select value={newLeaderForm.gender} onValueChange={v => setNewLeaderForm(p => ({ ...p, gender: v }))}>
                                    <SelectTrigger className="h-8 text-xs w-20 bg-white">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="여">{t('ui.gender_short.여')}</SelectItem>
                                        <SelectItem value="남">{t('ui.gender_short.남')}</SelectItem>
                                    </SelectContent>
                                </Select>
                                <Input 
                                    placeholder={t('p.admin.bus.568')} 
                                    value={newLeaderForm.hours} 
                                    onChange={e => setNewLeaderForm(p => ({ ...p, hours: e.target.value }))}
                                    className="h-8 text-xs w-24 bg-white" 
                                />
                                <Button 
                                    type="button" 
                                    size="sm" 
                                    className="h-8 text-xs bg-slate-800 hover:bg-slate-900 text-white"
                                    onClick={() => {
                                        if (!newLeaderForm.name.trim() || !newLeaderForm.busNo.trim()) {
                                            toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.admin.bus.569') });
                                            return;
                                        }
                                        setEditableLeaders(prev => [...prev, { id: Date.now().toString(), ...newLeaderForm }]);
                                        setNewLeaderForm({ busNo: '', grade: '6', class: '1', name: '', gender: '여', hours: '8시간' });
                                        toast({ title: t('p.admin.bus.570'), description: t('p.admin.bus.571', { name: newLeaderForm.name }) });
                                    }}
                                >
                                    {t('admin.student_management.add_student.button')}
                                </Button>
                            </div>
                        </div>

                        {/* 하단 공문서 규격 비고 안내 박스 */}
                        <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-900 leading-relaxed">
                            {t('p.admin.bus.572')}
                        </div>
                    </div>

                    <DialogFooter className="pt-3 border-t flex justify-between items-center gap-2">
                        <div className="text-xs text-slate-500 font-medium">
                            {t('p.attendance_registry.3')}{' '} <span className="font-bold text-emerald-700">{t('c.teacher.homeroom.tools.RandomPickerTab.12', { length: editableLeaders.length })}</span>{t('p.admin.bus.573')}
                        </div>
                        <div className="flex items-center gap-2">
                            <Button variant="outline" onClick={() => setIsLeaderModalOpen(false)}>{t('cancel')}</Button>
                            <Button onClick={handleConfirmAndCreateVolunteerDoc} className="bg-emerald-600 hover:bg-emerald-700 font-bold text-white">
                                {t('p.admin.bus.574')}
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </MainLayout>
    );
}
