import React, { useState, useEffect } from 'react';
import type { GlobalTimerConfig, Course, Enrollment, MaterialRequest, ExpenseProof } from '@/lib/afterschool/types';
import {
  Lock,
  Unlock,
  Pause,
  Timer,
  Activity,
  Zap,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Calendar,
  X,
  Check,
  Play,
  AlertCircle,
  Plus,
  Trash2,
  Save,
  FileText,
  Settings,
  Package,
  DollarSign,
  ThumbsUp,
  ThumbsDown,
  ChevronDown,
  ChevronUp,
  Printer,
  FileCheck,
  RotateCw,
  Bus
} from 'lucide-react';
import { safeParseDate } from '../student/StudentView';
import { formatSchoolDateTime, parseSchoolDateMs } from '@/lib/afterschool/enrollmentRules';
import { getServerNowMs, syncServerClock } from '@/lib/afterschool/serverClock';
import {
  updateAfterschoolCourse,
  onTeacherApplySettingsUpdate,
  defaultTeacherApplySettings,
  deleteAfterschoolEnrollment,
  saveTeacherApplySettings,
  onMaterialRequestsUpdate,
  updateMaterialRequestStatus,
  deleteMaterialRequest,
  getMaterialBudgetSettings,
  saveMaterialBudgetSettings,
  onExpenseProofsUpdate,
  updateExpenseProofStatus,
  deleteExpenseProof
} from '@/lib/services/settingsService';
import { PrintExpenseProofModal } from './PrintExpenseProofModal';
import { ELEMENTARY_PERIOD_TIMES } from '@/lib/afterschool/excel';
import { onDocConfigUpdate, saveDocConfig } from '@/lib/services/settingsService';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/kisbus/utils';
import type { DocConfig } from '@/lib/types';
import { generateCalendarSchedule, calculateRealOperatingWeeksAndDays, extractHolidayDatesFromEvents } from '@/lib/afterschool/schedule';
import { DEFAULT_ACADEMIC_CALENDAR_CONFIG } from '@/lib/services/academicCalendarService';
import { WaitingLimitCard } from './WaitingLimitCard';
import { useTranslation } from '@/hooks/use-translation';

interface AdminControlRoomProps {
  timerConfig: GlobalTimerConfig;
  setTimerConfig: React.Dispatch<React.SetStateAction<GlobalTimerConfig>>;
  courses: Course[];
  setCourses: React.Dispatch<React.SetStateAction<Course[]>>;
  enrollments: Enrollment[];
  setEnrollments: React.Dispatch<React.SetStateAction<Enrollment[]>>;
}

export const AdminControlRoom: React.FC<AdminControlRoomProps> = ({
  timerConfig,
  setTimerConfig,
  courses,
  setCourses,
  setEnrollments,
}) => {
  const { t } = useTranslation();
  // Real-time calculation state
  // 관리자 화면의 남은 시간 표시도 서버(인터넷 표준) 시각 기준
  const [nowTime, setNowTime] = useState<Date>(new Date(getServerNowMs()));
  useEffect(() => {
    syncServerClock();
    const timer = setInterval(() => {
      setNowTime(new Date(getServerNowMs()));
      syncServerClock();
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const [controlTab, setControlTab] = useState<'enroll' | 'teacher' | 'material'>('enroll');
  const [docConfig, setDocConfig] = useState<Partial<DocConfig>>({});

  useEffect(() => {
    const unsub = onDocConfigUpdate((cfg) => {
      setDocConfig(cfg);
    });
    return () => unsub();
  }, []);

  const handleToggleAfterschoolApply = async (checked: boolean) => {
    try {
      await saveDocConfig({ isAfterschoolApplyActive: checked });
    } catch (err) {
      console.error(err);
    }
  };

  // ─── 학습준비물 신청 제어 상태 ───────────────────────────────────────────────
  const [materialRequests, setMaterialRequests] = useState<MaterialRequest[]>([]);
  const [totalBudget, setTotalBudget] = useState(500000);
  const [maxPerCourse, setMaxPerCourse] = useState(50000);
  const [materialCurrency, setMaterialCurrency] = useState<'KRW' | 'VND' | 'USD'>('KRW');
  const [draftTotalBudget, setDraftTotalBudget] = useState(500000);
  const [draftMaxPerCourse, setDraftMaxPerCourse] = useState(50000);
  const [draftMaterialCurrency, setDraftMaterialCurrency] = useState<'KRW' | 'VND' | 'USD'>('KRW');
  const [isSavingBudget, setIsSavingBudget] = useState(false);
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);

  const formatMoney = (amount: number, cur: 'KRW' | 'VND' | 'USD' = materialCurrency) => {
    const formatted = amount.toLocaleString();
    if (cur === 'VND') return `${formatted} VND`;
    if (cur === 'USD') return `$${formatted}`;
    return `${formatted}원`;
  };

  const [expenseProofs, setExpenseProofs] = useState<ExpenseProof[]>([]);
  const [previewProofAdmin, setPreviewProofAdmin] = useState<ExpenseProof | null>(null);

  useEffect(() => {
    getMaterialBudgetSettings().then((s) => {
      setTotalBudget(s.totalBudget);
      setMaxPerCourse(s.maxPerCourse);
      setMaterialCurrency(s.currency || 'KRW');
      setDraftTotalBudget(s.totalBudget);
      setDraftMaxPerCourse(s.maxPerCourse);
      setDraftMaterialCurrency(s.currency || 'KRW');
    });
    const unsubReq = onMaterialRequestsUpdate((list) => setMaterialRequests(list));
    const unsubProof = onExpenseProofsUpdate((list) => setExpenseProofs(list));
    return () => {
      unsubReq();
      unsubProof();
    };
  }, []);

  const handleSaveBudgetSettings = async () => {
    setIsSavingBudget(true);
    const res = await saveMaterialBudgetSettings({
      totalBudget: draftTotalBudget,
      maxPerCourse: draftMaxPerCourse,
      currency: draftMaterialCurrency,
    });
    setIsSavingBudget(false);
    if (res.success) {
      setTotalBudget(draftTotalBudget);
      setMaxPerCourse(draftMaxPerCourse);
      setMaterialCurrency(draftMaterialCurrency);
      alert(t('c.afterschool.teacher.AdminControlRoom.2'));
    } else {
      alert(t('c.afterschool.teacher.AdminControlRoom.3', { error: res.error }));
    }
  };

  const handleApprove = async (requestId: string) => {
    const res = await updateMaterialRequestStatus(requestId, 'APPROVED');
    if (!res.success) alert(t('c.afterschool.teacher.AdminControlRoom.4', { error: res.error }));
  };

  const handleReject = async (requestId: string) => {
    if (!rejectReason.trim()) { alert(t('c.afterschool.teacher.AdminControlRoom.5')); return; }
    const res = await updateMaterialRequestStatus(requestId, 'REJECTED', rejectReason);
    if (res.success) { setRejectingId(null); setRejectReason(''); }
    else alert(t('c.afterschool.teacher.AdminControlRoom.6', { error: res.error }));
  };

  const handleDeleteRequest = async (requestId: string) => {
    if (!confirm(t('c.afterschool.teacher.AdminControlRoom.7'))) return;
    await deleteMaterialRequest(requestId);
  };

  const approvedTotal = materialRequests
    .filter(r => r.status === 'APPROVED')
    .reduce((s, r) => s + r.totalAmount, 0);
  const pendingTotal = materialRequests
    .filter(r => r.status === 'PENDING')
    .reduce((s, r) => s + r.totalAmount, 0);

  const [teacherApplySettings, setTeacherApplySettings] = useState(defaultTeacherApplySettings);
  const [draftTeacherApply, setDraftTeacherApply] = useState(defaultTeacherApplySettings);
  const [isSavingTeacherApply, setIsSavingTeacherApply] = useState(false);

  useEffect(() => {
    const unsub = onTeacherApplySettingsUpdate((cfg) => {
      setTeacherApplySettings(cfg);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setDraftTeacherApply(teacherApplySettings);
  }, [teacherApplySettings]);

  const handleSaveTeacherApplySettings = async () => {
    setIsSavingTeacherApply(true);
    const res = await saveTeacherApplySettings(draftTeacherApply);
    setIsSavingTeacherApply(false);
    if (res.success) {
      alert(t('c.afterschool.teacher.AdminControlRoom.8'));
    } else {
      alert(t('c.afterschool.teacher.AdminControlRoom.9', { error: res.error }));
    }
  };

  const handleApplyDateChange = (field: 'applyStartDate' | 'applyEndDate', datetimeLocalVal: string) => {
    if (!datetimeLocalVal) return;
    const formatted = datetimeLocalVal.replace('T', ' ') + ':00';
    setDraftTeacherApply(prev => ({ ...prev, [field]: formatted }));
  };

  // 학사일정 기반 학기별 시작일/종료일 및 휴업일 자동 연동
  const getSemesterDatesFromAcademicCalendar = (semName: string) => {
    const cal = docConfig?.academicCalendar || DEFAULT_ACADEMIC_CALENDAR_CONFIG;
    const { sem1, vacationSummer, sem2, vacationWinter } = cal.semesters || DEFAULT_ACADEMIC_CALENDAR_CONFIG.semesters;
    
    if (semName === '1학기' && sem1) {
      return { startDate: sem1.startDate || '2026-03-02', endDate: sem1.endDate || '2026-07-17', year: String(cal.year || 2026) };
    }
    if (semName === '여름방학' && vacationSummer) {
      return { startDate: vacationSummer.startDate || '2026-07-18', endDate: vacationSummer.endDate || '2026-08-16', year: String(cal.year || 2026) };
    }
    if (semName === '2학기' && sem2) {
      return { startDate: sem2.startDate || '2026-08-17', endDate: sem2.endDate || '2027-01-08', year: String(cal.year || 2026) };
    }
    if (semName === '겨울방학' && vacationWinter) {
      return { startDate: vacationWinter.startDate || '2027-01-09', endDate: vacationWinter.endDate || '2027-02-28', year: String(cal.year || 2026) };
    }
    return { startDate: draftTeacherApply.operatingStartDate, endDate: draftTeacherApply.operatingEndDate, year: String(cal.year || 2026) };
  };

  const handleSemesterChange = (newSem: string) => {
    const { startDate, endDate, year } = getSemesterDatesFromAcademicCalendar(newSem);
    const holidayDates = extractHolidayDatesFromEvents(docConfig?.academicCalendar?.events || DEFAULT_ACADEMIC_CALENDAR_CONFIG.events || []);
    const allowedDays = draftTeacherApply.allowedDays || ['월', '화', '수', '목', '금'];
    const { operatingWeeks } = calculateRealOperatingWeeksAndDays(startDate, endDate, allowedDays, holidayDates);

    setDraftTeacherApply(prev => ({
      ...prev,
      semester: newSem as any,
      year: year || prev.year,
      operatingStartDate: startDate,
      operatingEndDate: endDate,
      operatingWeeks: operatingWeeks > 0 ? operatingWeeks : prev.operatingWeeks
    }));
  };

  const handleOperatingDateChange = (field: 'operatingStartDate' | 'operatingEndDate', val: string) => {
    const nextStart = field === 'operatingStartDate' ? val : draftTeacherApply.operatingStartDate;
    const nextEnd = field === 'operatingEndDate' ? val : draftTeacherApply.operatingEndDate;
    const holidayDates = extractHolidayDatesFromEvents(docConfig?.academicCalendar?.events || DEFAULT_ACADEMIC_CALENDAR_CONFIG.events || []);
    const allowedDays = draftTeacherApply.allowedDays || ['월', '화', '수', '목', '금'];
    const { operatingWeeks } = calculateRealOperatingWeeksAndDays(nextStart, nextEnd, allowedDays, holidayDates);

    setDraftTeacherApply(prev => ({
      ...prev,
      [field]: val,
      operatingWeeks: operatingWeeks > 0 ? operatingWeeks : prev.operatingWeeks
    }));
  };

  const handleSyncWithAcademicCalendar = () => {
    const currentSem = draftTeacherApply.semester || '2학기';
    handleSemesterChange(currentSem);
  };

  // 실시간 운영 통계 (휴업일 제외 실제 수업일수 및 요일별 횟수)
  const realtimeOperatingStats = React.useMemo(() => {
    const holidayDates = extractHolidayDatesFromEvents(docConfig?.academicCalendar?.events || DEFAULT_ACADEMIC_CALENDAR_CONFIG.events || []);
    const allowedDays = draftTeacherApply.allowedDays || ['월', '화', '수', '목', '금'];
    return calculateRealOperatingWeeksAndDays(
      draftTeacherApply.operatingStartDate || '2026-08-17',
      draftTeacherApply.operatingEndDate || '2027-01-08',
      allowedDays,
      holidayDates
    );
  }, [draftTeacherApply.operatingStartDate, draftTeacherApply.operatingEndDate, draftTeacherApply.allowedDays, docConfig?.academicCalendar]);

  // 수업 시간대 템플릿 관리용 임시 상태
  const [newSlotLabel, setNewSlotLabel] = useState('');
  const [newSlotStart, setNewSlotStart] = useState('15:00');
  const [newSlotEnd, setNewSlotEnd] = useState('16:40');
  const [newSlotType, setNewSlotType] = useState<'SEMESTER' | 'VACATION_OR_SAT'>('SEMESTER');

  const handleAddClockSlot = () => {
    if (!newSlotLabel.trim()) return;
    const newSlot = {
      id: `ts_${Date.now()}`,
      label: `${newSlotLabel.trim()} (${newSlotStart}~${newSlotEnd})`,
      startTime: newSlotStart,
      endTime: newSlotEnd,
      type: newSlotType,
    };
    setDraftTeacherApply((prev: any) => ({
      ...prev,
      timeSlots: [...(prev.timeSlots || []), newSlot]
    }));
    setNewSlotLabel('');
  };

  const handleRemoveClockSlot = (id: string) => {
    setDraftTeacherApply((prev: any) => ({
      ...prev,
      timeSlots: (prev.timeSlots || []).filter((s: any) => s.id !== id)
    }));
  };

  // 개시/마감 시각은 학교 현지 시간대로 해석 (학생 화면·서버 API와 동일 기준)
  const _parsedStart = parseSchoolDateMs(timerConfig.startTime);
  const _parsedEnd = parseSchoolDateMs(timerConfig.endTime);
  const startTime = isNaN(_parsedStart) ? nowTime.getTime() : _parsedStart;
  const endTime = isNaN(_parsedEnd) ? nowTime.getTime() : _parsedEnd;
  const nowMs = nowTime.getTime();

  const isBeforeStart = nowMs < startTime;
  const isAfterEnd = nowMs > endTime;

  const isApplyEnabled = () => {
    if (timerConfig.masterStatus === 'FORCE_LOCK' || timerConfig.masterStatus === 'PAUSED') return false;
    if (timerConfig.masterStatus === 'FORCE_OPEN') return true;
    return !isBeforeStart && !isAfterEnd;
  };

  const getStatusText = () => {
    if (timerConfig.masterStatus === 'FORCE_LOCK') return t('c.afterschool.teacher.AdminControlRoom.10');
    if (timerConfig.masterStatus === 'PAUSED') return t('c.afterschool.teacher.AdminControlRoom.11');
    if (timerConfig.masterStatus === 'FORCE_OPEN') return t('c.afterschool.teacher.AdminControlRoom.12');
    
    if (isBeforeStart) return t('c.afterschool.teacher.AdminControlRoom.13');
    if (isAfterEnd) return t('c.afterschool.teacher.AdminControlRoom.14');
    return t('c.afterschool.teacher.AdminControlRoom.15');
  };

  const getDetailedStatusText = () => {
    if (!teacherApplySettings) return getStatusText();

    const y = teacherApplySettings.year || '2026';
    const sem = teacherApplySettings.semester || '1학기';
    const programName = sem.includes('학기') ? t('c.afterschool.teacher.CourseManagement.2', { y, sem }) : t('c.afterschool.teacher.CourseManagement.3', { y, sem });

    // 마스터 설정 상태가 직접 지정되어 있는 경우 최우선 반영
    const stageStatus = (teacherApplySettings as any).afterschoolStageStatus;
    if (stageStatus === 'RECRUITING') return t('c.afterschool.teacher.CourseManagement.8', { programName });
    if (stageStatus === 'APPLYING') return t('c.afterschool.teacher.AdminControlRoom.16', { programName });
    if (stageStatus === 'CONFIRMED') return t('c.afterschool.teacher.AdminControlRoom.17', { programName });
    if (stageStatus === 'OPERATING') return t('c.afterschool.teacher.AdminControlRoom.18', { programName });
    if (stageStatus === 'CLOSED') return t('c.afterschool.teacher.CourseManagement.4', { programName });

    const nowMs = nowTime.getTime();

    // 1. 강사 강좌 개설 신청 접수 일정 체크
    const isTeacherApplyActive = (() => {
      const status = (teacherApplySettings as any).masterStatus || 'AUTO';
      if (status === 'FORCE_LOCK' || status === 'PAUSED') return false;
      if (status === 'FORCE_OPEN') return true;

      const applyStart = safeParseDate(teacherApplySettings.applyStartDate).getTime();
      const applyEnd = safeParseDate(teacherApplySettings.applyEndDate).getTime();
      return !isNaN(applyStart) && !isNaN(applyEnd) && nowMs >= applyStart && nowMs <= applyEnd;
    })();

    if (isTeacherApplyActive) {
      return t('c.afterschool.teacher.CourseManagement.8', { programName });
    }

    // 2. 수강 신청 중 체크
    const isApplyOn = isApplyEnabled();
    if (isApplyOn) {
      return t('c.afterschool.teacher.CourseManagement.7', { programName });
    }

    // 3. 운영 시작일 ~ 운영 종료일 체크
    const opStart = new Date(teacherApplySettings.operatingStartDate || '').getTime();
    const opEnd = new Date(teacherApplySettings.operatingEndDate || '').getTime();
    if (!isNaN(opStart) && !isNaN(opEnd)) {
      if (nowMs >= opStart && nowMs <= opEnd) {
        return t('c.afterschool.teacher.AdminControlRoom.18', { programName });
      }
      if (nowMs > opEnd) {
        return t('c.afterschool.teacher.CourseManagement.4', { programName });
      }
    }

    // 4. 수강 신청 대기 중
    if (nowMs < startTime) {
      return t('c.afterschool.teacher.CourseManagement.9', { programName });
    }

    return t('c.afterschool.teacher.CourseManagement.10', { programName });
  };

  // Draft Datetime States (사용자가 확인 버튼을 누를 때까지 임시 보관)
  const [draftStartTime, setDraftStartTime] = useState<string>(timerConfig.startTime);
  const [draftEndTime, setDraftEndTime] = useState<string>(timerConfig.endTime);
  const [isSaveNoticeVisible, setIsSaveNoticeVisible] = useState(false);

  // Convert Date String <-> datetime-local input string (YYYY-MM-DDTHH:mm)
  const formatForDatetimeInput = (dateStr: string) => {
    try {
      const d = new Date(dateStr.replace(' ', 'T'));
      if (isNaN(d.getTime())) return '';
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch {
      return '';
    }
  };

  const handleDatetimeDraftChange = (field: 'startTime' | 'endTime', datetimeLocalVal: string) => {
    if (!datetimeLocalVal) return;
    const formatted = datetimeLocalVal.replace('T', ' ') + ':00';
    if (field === 'startTime') {
      setDraftStartTime(formatted);
    } else {
      setDraftEndTime(formatted);
    }
  };

  // [✓ 타이머 설정 확인 및 적용] 버튼 클릭 핸들러
  const handleConfirmAndApplyTimer = () => {
    setTimerConfig((prev) => ({
      ...prev,
      startTime: draftStartTime,
      endTime: draftEndTime,
    }));
    setIsSaveNoticeVisible(true);
    setTimeout(() => setIsSaveNoticeVisible(false), 2500);
  };

  // Change master lock status
  const handleSetMasterStatus = (status: GlobalTimerConfig['masterStatus']) => {
    setTimerConfig((prev) => ({ ...prev, masterStatus: status }));
  };

  // 마스터 운영 단계 (강사모집 / 수강신청 / 운영중 / 종료) 상태 변경
  const handleUpdateStageStatus = async (status: 'RECRUITING' | 'APPLYING' | 'OPERATING' | 'CLOSED') => {
    if (!teacherApplySettings) return;
    const updated = { ...teacherApplySettings, afterschoolStageStatus: status };
    setTeacherApplySettings(updated as any);
    await saveTeacherApplySettings({ afterschoolStageStatus: status });
    const labelMap = {
      RECRUITING: t('afterschool.admin.stage_recruiting'),
      APPLYING: t('afterschool.admin.stage_applying'),
      OPERATING: t('c.afterschool.teacher.AdminControlRoom.19'),
      CLOSED: t('afterschool.admin.stage_closed'),
    };
    alert(t('c.afterschool.teacher.AdminControlRoom.20', { labelMap: labelMap[status] }));
  };

  // Quick timer preset: "10초 후 시작"
  const handleSetQuickTimer = (secondsFromNow: number) => {
    const serverNow = getServerNowMs(); // 관리자 PC 시계가 아닌 서버 시각 기준
    const start = new Date(serverNow + secondsFromNow * 1000);
    const end = new Date(serverNow + 1000 * 60 * 60 * 24 * 7);
    // 타이머는 학교 현지 시각(벽시계) 문자열로 저장되므로 UTC(toISOString)가 아닌 학교 시간대로 변환
    const startStr = formatSchoolDateTime(start.getTime());
    const endStr = formatSchoolDateTime(end.getTime());

    setDraftStartTime(startStr);
    setDraftEndTime(endStr);
    setTimerConfig((prev) => ({
      ...prev,
      startTime: startStr,
      endTime: endStr,
      masterStatus: 'AUTO',
    }));
    setIsSaveNoticeVisible(true);
    setTimeout(() => setIsSaveNoticeVisible(false), 2500);
  };

  // Toggle single course lock
  const handleToggleCourseLock = async (courseId: string) => {
    const course = courses.find((c) => c.id === courseId);
    if (course) {
      await updateAfterschoolCourse(courseId, { isForceLocked: !course.isForceLocked });
    }
  };

  // Toggle single course bus option
  const handleToggleCourseBusOption = async (courseId: string) => {
    const course = courses.find((c) => c.id === courseId);
    if (course) {
      const nextVal = !course.hasBusOption;
      setCourses((prev) => prev.map((c) => (c.id === courseId ? { ...c, hasBusOption: nextVal } : c)));
      await updateAfterschoolCourse(courseId, { hasBusOption: nextVal });
    }
  };

  // Bulk set all courses bus option
  const handleBulkSetCourseBusOption = async (enable: boolean) => {
    const updatedList = courses.map((c) => ({ ...c, hasBusOption: enable }));
    setCourses(updatedList);
    try {
      const { saveAfterschoolCoursesBatch } = await import('@/lib/services/settingsService');
      await saveAfterschoolCoursesBatch(updatedList);
      alert(
        enable
          ? t('c.afterschool.teacher.AdminControlRoom.21')
          : t('c.afterschool.teacher.AdminControlRoom.22')
      );
    } catch (err: any) {
      alert(t('c.afterschool.teacher.AdminControlRoom.23', { message: err.message }));
    }
  };


  return (
    <div className="space-y-4 sm:space-y-6 min-w-0 w-full overflow-x-hidden">
      {/* 하위 서브 탭리스트 */}
      <div className="flex border-b border-slate-200 bg-slate-50/50 rounded-t-xl shrink-0 p-1">
        <button
          type="button"
          onClick={() => setControlTab('enroll')}
          className={`flex-1 py-2.5 rounded-lg text-xs font-bold border-b-2 transition flex items-center justify-center gap-1.5 ${
            controlTab === 'enroll'
              ? 'border-indigo-600 bg-white text-indigo-700 shadow-sm'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Zap size={14} /> {' '}{t('c.afterschool.teacher.AdminControlRoom.24')}
        </button>
        <button
          type="button"
          onClick={() => setControlTab('teacher')}
          className={`flex-1 py-2.5 rounded-lg text-xs font-bold border-b-2 transition flex items-center justify-center gap-1.5 ${
            controlTab === 'teacher'
              ? 'border-indigo-600 bg-white text-indigo-700 shadow-sm'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Settings size={14} /> {' '}{t('c.afterschool.teacher.AdminControlRoom.25')}
        </button>
        <button
          type="button"
          onClick={() => setControlTab('material')}
          className={`flex-1 py-2.5 rounded-lg text-xs font-bold border-b-2 transition flex items-center justify-center gap-1.5 ${
            controlTab === 'material'
              ? 'border-emerald-600 bg-white text-emerald-700 shadow-sm'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Package size={14} /> {' '}{t('c.afterschool.teacher.AdminControlRoom.26')}
          {materialRequests.filter(r => r.status === 'PENDING').length > 0 && (
            <span className="bg-rose-500 text-white text-[10px] font-black rounded-full px-1.5 py-0.5 leading-none">
              {materialRequests.filter(r => r.status === 'PENDING').length}
            </span>
          )}
        </button>
      </div>

      {controlTab === 'enroll' && (
        <div className="space-y-3">
          {/* 상단: 수강신청 진행 상태 */}
          <div className="grid grid-cols-1 gap-2.5">
            {/* 좌측: 수강신청 진행 상태 */}
            <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between gap-2.5 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`p-2 rounded-lg shrink-0 ${
                  isApplyEnabled() 
                    ? 'bg-emerald-50 text-emerald-600' 
                    : timerConfig.masterStatus === 'FORCE_LOCK' || timerConfig.masterStatus === 'PAUSED'
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-amber-50 text-amber-600'
                }`}>
                  <Activity className="h-4 w-4 sm:h-5 sm:w-5 animate-pulse" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-slate-800 text-xs sm:text-sm whitespace-nowrap">
                    {t('c.afterschool.teacher.AdminControlRoom.27', { v: teacherApplySettings?.year || '2026' })}{' '} {teacherApplySettings?.semester || '2학기'}
                  </h4>
                </div>
              </div>

              <div className="shrink-0">
                {isApplyEnabled() ? (
                  <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs flex items-center gap-1 whitespace-nowrap shadow-2xs">
                    <Play className="w-3 h-3 fill-current text-emerald-600 shrink-0" />
                    <span>{t('c.afterschool.teacher.AdminControlRoom.28')}</span>
                  </span>
                ) : (
                  <span className="bg-rose-50 text-rose-800 border border-rose-200 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs flex items-center gap-1 whitespace-nowrap shadow-2xs">
                    <Lock className="w-3 h-3 text-rose-600 shrink-0" />
                    <span>{t('c.afterschool.teacher.AdminControlRoom.29')}</span>
                  </span>
                )}
              </div>
            </div>

          </div>
          {/* Main Grid: Clean & Spaced */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Card 1: Master Lock Control */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 text-sm flex items-center justify-between">
            <span>{t('c.afterschool.teacher.AdminControlRoom.30')}</span>
            <span className="text-xs font-mono font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
              {timerConfig.masterStatus}
            </span>
          </h3>

          <div className="grid grid-cols-2 gap-3 text-xs font-bold">
            <button
              onClick={() => handleSetMasterStatus('AUTO')}
              className={`p-3 rounded-xl border transition flex items-center justify-center gap-2 ${
                timerConfig.masterStatus === 'AUTO'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Clock className="w-4 h-4 text-emerald-600" />
              {t('c.afterschool.teacher.AdminControlRoom.31')}
            </button>

            <button
              onClick={() => handleSetMasterStatus('FORCE_LOCK')}
              className={`p-3 rounded-xl border transition flex items-center justify-center gap-2 ${
                timerConfig.masterStatus === 'FORCE_LOCK'
                  ? 'border-rose-600 bg-rose-50 text-rose-800 shadow-sm'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Lock className="w-4 h-4 text-rose-600" />
              {t('c.afterschool.teacher.AdminControlRoom.32')}
            </button>

            <button
              onClick={() => handleSetMasterStatus('FORCE_OPEN')}
              className={`p-3 rounded-xl border transition flex items-center justify-center gap-2 ${
                timerConfig.masterStatus === 'FORCE_OPEN'
                  ? 'border-blue-600 bg-blue-50 text-blue-800 shadow-sm'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Unlock className="w-4 h-4 text-blue-600" />
              {t('c.afterschool.teacher.AdminControlRoom.33')}
            </button>

            <button
              onClick={() => handleSetMasterStatus('PAUSED')}
              className={`p-3 rounded-xl border transition flex items-center justify-center gap-2 ${
                timerConfig.masterStatus === 'PAUSED'
                  ? 'border-amber-600 bg-amber-50 text-amber-800 shadow-sm'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Pause className="w-4 h-4 text-amber-600" />
              {t('c.afterschool.teacher.AdminControlRoom.34')}
            </button>
          </div>
        </div>

        {/* Card 2: Timer Datetime Picker with Confirm Button */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Timer className="w-4 h-4 text-indigo-600" />
              {t('c.afterschool.teacher.AdminControlRoom.35')}
            </h3>
            {isSaveNoticeVisible && (
              <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full animate-fade-in flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> {' '}{t('c.afterschool.teacher.AdminControlRoom.36')}
              </span>
            )}
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1 text-[11px] sm:text-xs">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>{t('c.afterschool.teacher.AdminControlRoom.37')}</span>
                </label>
                <input
                  type="datetime-local"
                  value={formatForDatetimeInput(draftStartTime)}
                  onChange={(e) => handleDatetimeDraftChange('startTime', e.target.value)}
                  className="w-full border border-slate-300 p-2 rounded-xl font-mono text-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 hover:bg-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1 text-[11px] sm:text-xs">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>{t('c.afterschool.teacher.AdminControlRoom.38')}</span>
                </label>
                <input
                  type="datetime-local"
                  value={formatForDatetimeInput(draftEndTime)}
                  onChange={(e) => handleDatetimeDraftChange('endTime', e.target.value)}
                  className="w-full border border-slate-300 p-2 rounded-xl font-mono text-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 hover:bg-slate-100"
                />
              </div>
            </div>

            {/* Confirm & Apply Button */}
            <div className="pt-1">
              <button
                onClick={handleConfirmAndApplyTimer}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl transition shadow flex items-center justify-center gap-1.5 text-xs cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {t('c.afterschool.teacher.AdminControlRoom.39')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 정원 외 대기 인원 한도 */}
      <WaitingLimitCard timerConfig={timerConfig} setTimerConfig={setTimerConfig} courses={courses} />

      {/* Individual Course Lock Switch Table */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">{t('c.afterschool.teacher.AdminControlRoom.40')}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {t('c.afterschool.teacher.AdminControlRoom.41')}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => handleBulkSetCourseBusOption(true)}
              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 shadow-2xs"
              title={t('c.afterschool.teacher.AdminControlRoom.42')}
            >
              <Bus className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{t('c.afterschool.teacher.AdminControlRoom.43')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleBulkSetCourseBusOption(false)}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1"
              title={t('c.afterschool.teacher.AdminControlRoom.44')}
            >
              <span>{t('c.afterschool.teacher.AdminControlRoom.45')}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {courses.map((course) => (
            <div
              key={course.id}
              className="flex justify-between items-center bg-slate-50 p-3 rounded-xl border border-slate-200 gap-2"
            >
              <div className="min-w-0 flex-1">
                <span className="font-bold text-slate-800 block truncate" title={course.title}>
                  {course.title}
                </span>
                <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1 mt-0.5">
                  <span>{t('c.afterschool.teacher.AdminControlRoom.46', { currentStudents: course.currentStudents, maxStudents: course.maxStudents })}</span>
                  {course.hasBusOption && (
                    <span className="bg-emerald-100 text-emerald-700 font-bold px-1 rounded text-[9px]">
                      {t('c.afterschool.teacher.AdminControlRoom.47')}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* 버스 신청 옵션 개별 토글 버튼 */}
                <button
                  type="button"
                  onClick={() => handleToggleCourseBusOption(course.id)}
                  className={`px-2 py-1.5 rounded-lg font-bold text-[10px] sm:text-[11px] border transition flex items-center gap-0.5 ${
                    course.hasBusOption
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-2xs'
                      : 'bg-white hover:bg-slate-100 text-slate-500 border-slate-300'
                  }`}
                  title={course.hasBusOption ? t('c.afterschool.teacher.AdminControlRoom.48') : t('c.afterschool.teacher.AdminControlRoom.49')}
                >
                  <Bus className="w-3 h-3 shrink-0" />
                  <span>{course.hasBusOption ? t('c.afterschool.teacher.AdminControlRoom.50') : t('c.afterschool.teacher.AdminControlRoom.51')}</span>
                </button>

                {/* 수강신청 잠금/열림 개별 토글 버튼 */}
                {(() => {
                  const isCurrentlyLocked = course.isForceLocked || !isApplyEnabled();
                  let statusLabel = t('c.afterschool.teacher.AdminControlRoom.52');
                  let btnClass = 'bg-emerald-600 hover:bg-emerald-700 text-white';

                  if (course.isForceLocked) {
                    statusLabel = t('c.afterschool.teacher.AdminControlRoom.53');
                    btnClass = 'bg-rose-600 hover:bg-rose-700 text-white';
                  } else if (!isApplyEnabled()) {
                    statusLabel = t('c.afterschool.teacher.AdminControlRoom.54');
                    btnClass = 'bg-slate-400 hover:bg-slate-500 text-white';
                  }

                  return (
                    <button
                      onClick={() => handleToggleCourseLock(course.id)}
                      className={`px-2.5 py-1.5 rounded-lg font-bold text-[10px] sm:text-[11px] shadow-sm transition ${btnClass}`}
                    >
                      {statusLabel}
                    </button>
                  );
                })()}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )}

  {controlTab === 'teacher' && (
        <div className="space-y-6 text-left animate-in fade-in duration-200">
          <div className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-5 space-y-3">
            <div className="text-sm font-bold text-indigo-900 flex items-center gap-1.5">
              <Settings className="w-5 h-5 text-indigo-600" />
              {t('c.afterschool.teacher.AdminControlRoom.55')}
            </div>
            <p className="text-xs text-indigo-700/80 leading-relaxed">
              {t('c.afterschool.teacher.AdminControlRoom.56')}{' '} <b>{t('c.afterschool.teacher.AdminControlRoom.58')}</b>{t('c.afterschool.teacher.AdminControlRoom.57')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            {/* 1. 신청 기간 설정 */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
              <h4 className="font-bold text-slate-800 text-[13px] border-b pb-2 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-500" />
                {t('c.afterschool.teacher.AdminControlRoom.59')}
              </h4>
              
              <div className="space-y-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-2 flex items-center gap-1">
                    <Settings className="w-3.5 h-3.5 text-indigo-500" />
                    {t('c.afterschool.teacher.AdminControlRoom.60')}
                  </label>
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    <button
                      type="button"
                      onClick={() => setDraftTeacherApply(prev => ({ ...prev, masterStatus: 'AUTO' }))}
                      className={`p-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                        (draftTeacherApply.masterStatus || 'AUTO') === 'AUTO'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 text-emerald-600" />
                      {t('c.afterschool.teacher.AdminControlRoom.31')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftTeacherApply(prev => ({ ...prev, masterStatus: 'FORCE_LOCK' }))}
                      className={`p-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                        draftTeacherApply.masterStatus === 'FORCE_LOCK'
                          ? 'border-rose-600 bg-rose-50 text-rose-800 shadow-sm'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5 text-rose-600" />
                      {t('c.afterschool.teacher.AdminControlRoom.32')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftTeacherApply(prev => ({ ...prev, masterStatus: 'FORCE_OPEN' }))}
                      className={`p-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                        draftTeacherApply.masterStatus === 'FORCE_OPEN'
                          ? 'border-blue-600 bg-blue-50 text-blue-800 shadow-sm'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Unlock className="w-3.5 h-3.5 text-blue-600" />
                      {t('c.afterschool.teacher.AdminControlRoom.33')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftTeacherApply(prev => ({ ...prev, masterStatus: 'PAUSED' }))}
                      className={`p-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                        draftTeacherApply.masterStatus === 'PAUSED'
                          ? 'border-amber-600 bg-amber-50 text-amber-800 shadow-sm'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Pause className="w-3.5 h-3.5 text-amber-600" />
                      {t('c.afterschool.teacher.AdminControlRoom.34')}
                    </button>
                  </div>
                  
                  {/* 현재 작동 모드 배지 */}
                  <div className="bg-slate-50 p-2 rounded-xl border border-slate-100 flex justify-between items-center text-[10px] mb-4">
                    <span className="text-slate-500 font-medium">{t('c.afterschool.teacher.AdminControlRoom.61')}</span>
                    <span className={`font-black uppercase px-2 py-0.5 rounded text-[9px] ${
                      (draftTeacherApply.masterStatus || 'AUTO') === 'AUTO' ? 'bg-emerald-100 text-emerald-800' :
                      draftTeacherApply.masterStatus === 'FORCE_LOCK' ? 'bg-rose-100 text-rose-800' :
                      draftTeacherApply.masterStatus === 'FORCE_OPEN' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {(draftTeacherApply.masterStatus || 'AUTO')}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.62')}</label>
                    <input
                      type="datetime-local"
                      value={formatForDatetimeInput(draftTeacherApply.applyStartDate)}
                      onChange={(e) => handleApplyDateChange('applyStartDate', e.target.value)}
                      className="w-full border border-slate-300 p-2.5 rounded-xl font-mono text-xs focus:ring-2 focus:ring-indigo-500 bg-slate-50 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.63')}</label>
                    <input
                      type="datetime-local"
                      value={formatForDatetimeInput(draftTeacherApply.applyEndDate)}
                      onChange={(e) => handleApplyDateChange('applyEndDate', e.target.value)}
                      className="w-full border border-slate-300 p-2.5 rounded-xl font-mono text-xs focus:ring-2 focus:ring-indigo-500 bg-slate-50 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100">
                  <label className="block text-slate-600 font-semibold mb-1.5">{t('c.afterschool.teacher.AdminControlRoom.64')}</label>
                  <div className="flex flex-wrap gap-2">
                    {['월', '화', '수', '목', '금', '토', '일'].map((day) => {
                      const currentDays = draftTeacherApply.allowedDays || ['월', '화', '수', '목', '금'];
                      const isChecked = currentDays.includes(day);
                      return (
                        <label key={day} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${isChecked ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'}`}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              let nextDays = [...currentDays];
                              if (isChecked) {
                                nextDays = nextDays.filter(d => d !== day);
                              } else {
                                nextDays.push(day);
                                const dayOrder = ['월', '화', '수', '목', '금', '토', '일'];
                                nextDays.sort((a, b) => dayOrder.indexOf(a) - dayOrder.indexOf(b));
                              }
                              setDraftTeacherApply(prev => ({ ...prev, allowedDays: nextDays }));
                            }}
                            className="w-3.5 h-3.5 text-indigo-600 rounded cursor-pointer"
                          />
                          {day}
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 space-y-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1 flex items-center justify-between">
                        <span>{t('c.afterschool.teacher.AdminControlRoom.65')}</span>
                        <span className="text-[10px] text-indigo-600 font-normal">{t('c.afterschool.teacher.AdminControlRoom.66')}</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="1"
                          max="52"
                          value={draftTeacherApply.operatingWeeks || 10}
                          onChange={(e) => setDraftTeacherApply(prev => ({ ...prev, operatingWeeks: parseInt(e.target.value, 10) || 10 }))}
                          className="w-20 border border-slate-300 p-2 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 font-mono text-center font-bold text-indigo-700 bg-indigo-50/40"
                        />
                        <span className="text-xs text-slate-600 font-semibold">{t('c.afterschool.teacher.AdminControlRoom.67')}</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-600 font-semibold mb-1 flex items-center justify-between">
                        <span>{t('c.afterschool.teacher.AdminControlRoom.68')}</span>
                        <span className="text-[10px] text-slate-400 font-normal">{t('c.afterschool.teacher.AdminControlRoom.69')}</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="1"
                          max="10"
                          value={draftTeacherApply.sessionsPerClass || 2}
                          onChange={(e) => setDraftTeacherApply(prev => ({ ...prev, sessionsPerClass: parseInt(e.target.value, 10) || 2 }))}
                          className="w-20 border border-slate-300 p-2 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 font-mono text-center font-bold text-indigo-700 bg-indigo-50/40"
                        />
                        <span className="text-xs text-slate-600 font-semibold">{t('c.afterschool.teacher.AdminControlRoom.70')}</span>
                      </div>
                    </div>
                  </div>

                  {/* 실시간 휴업일 제외 수업일수 및 요일별 현황 뱃지 */}
                  <div className="p-2.5 bg-indigo-50/70 border border-indigo-200/80 rounded-xl space-y-1 text-[11px] text-indigo-900">
                    <div className="font-bold flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                        {t('c.afterschool.teacher.AdminControlRoom.71')}
                      </span>
                      <span className="bg-indigo-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                        {t('c.afterschool.teacher.AdminControlRoom.72', { totalDays: realtimeOperatingStats.totalDays, operatingWeeks: realtimeOperatingStats.operatingWeeks })}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-indigo-700 flex flex-wrap gap-x-2.5 gap-y-0.5 pt-0.5">
                      {draftTeacherApply.allowedDays?.map((d) => (
                        <span key={d} className="font-medium">
                          {t('c.afterschool.teacher.AdminControlRoom.73', { d })}{' '} <b className="text-indigo-950 font-bold">{t('c.afterschool.teacher.AdminControlRoom.74', { v: realtimeOperatingStats.daysByWeekday[d] || 0 })}</b>
                        </span>
                      ))}
                    </div>
                    <p className="text-[10px] text-indigo-600/80 pt-0.5 border-t border-indigo-200/50">
                      💡 <b>{t('c.afterschool.teacher.AdminControlRoom.78')}</b> {' '}{t('c.afterschool.teacher.AdminControlRoom.75')}{' '} <b>{t('c.afterschool.teacher.AdminControlRoom.79')}</b>{t('c.afterschool.teacher.AdminControlRoom.76')}{' '} <b>{t('c.afterschool.teacher.AdminControlRoom.80')}</b>{t('c.afterschool.teacher.AdminControlRoom.77')}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. 수업 표준 요건 및 재원 구분 */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b pb-2">
                <h4 className="font-bold text-slate-800 text-[13px] flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-indigo-500" />
                  {t('c.afterschool.teacher.AdminControlRoom.81')}
                </h4>
                <button
                  type="button"
                  onClick={handleSyncWithAcademicCalendar}
                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] px-2.5 py-1 rounded-lg border border-indigo-200 flex items-center gap-1 transition shadow-2xs cursor-pointer"
                  title={t('c.afterschool.teacher.AdminControlRoom.83')}
                >
                  <RotateCw className="w-3 h-3 text-indigo-600" />
                  {t('c.afterschool.teacher.AdminControlRoom.82')}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.84')}</label>
                  <input
                    type="text"
                    value={draftTeacherApply.year}
                    onChange={(e) => setDraftTeacherApply(prev => ({ ...prev, year: e.target.value }))}
                    placeholder={t('c.afterschool.teacher.AdminControlRoom.85')}
                    className="w-full border border-slate-300 p-2.5 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.86')}</label>
                  <select
                    value={draftTeacherApply.semester}
                    onChange={(e) => handleSemesterChange(e.target.value)}
                    className="w-full border border-slate-300 p-2.5 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 cursor-pointer bg-white font-bold text-slate-800"
                  >
                    <option value="1학기">{t('c.document_form.17')}</option>
                    <option value="여름방학">{t('c.document_form.129')}</option>
                    <option value="2학기">{t('c.document_form.130')}</option>
                    <option value="겨울방학">{t('c.document_form.131')}</option>
                    <option value="특별강좌">{t('c.document_form.132')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.87')}</label>
                  <input
                    type="date"
                    value={draftTeacherApply.operatingStartDate}
                    onChange={(e) => handleOperatingDateChange('operatingStartDate', e.target.value)}
                    className="w-full border border-slate-300 p-2.5 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.88')}</label>
                  <input
                    type="date"
                    value={draftTeacherApply.operatingEndDate}
                    onChange={(e) => handleOperatingDateChange('operatingEndDate', e.target.value)}
                    className="w-full border border-slate-300 p-2.5 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1.5 flex items-center justify-between text-xs">
                  <span>{t('c.afterschool.teacher.AdminControlRoom.89')}</span>
                  <span className="text-[11px] text-indigo-600 font-normal">
                    {t('c.afterschool.teacher.AdminControlRoom.90', { length: (draftTeacherApply.allowedPeriods || [1, 2, 3, 4, 5, 6, 7, 8, 9]).length })}
                  </span>
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-3 gap-1.5 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((periodNum) => {
                    const currentPeriods = draftTeacherApply.allowedPeriods || [1, 2, 3, 4, 5, 6, 7, 8, 9];
                    const isChecked = currentPeriods.includes(periodNum);
                    const timeInfo = ELEMENTARY_PERIOD_TIMES[periodNum]?.display || '';

                    return (
                      <label
                        key={periodNum}
                        className={`flex items-center gap-1.5 p-1.5 rounded-lg border text-xs cursor-pointer select-none transition ${
                          isChecked
                            ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-bold'
                            : 'bg-white border-slate-200 text-slate-400 opacity-60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            let updated: number[];
                            if (e.target.checked) {
                              updated = [...currentPeriods, periodNum].sort((a, b) => a - b);
                            } else {
                              updated = currentPeriods.filter((p) => p !== periodNum);
                            }
                            setDraftTeacherApply((prev) => ({
                              ...prev,
                              allowedPeriods: updated,
                            }));
                          }}
                          className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                        />
                        <div className="flex flex-col leading-tight">
                          <span>{t('c.afterschool.teacher.AdminControlRoom.91', { periodNum })}</span>
                          <span className="text-[9px] font-mono text-slate-500">{timeInfo}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div className="col-span-2">
                  <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.92')}</label>
                  <input
                    type="number"
                    value={draftTeacherApply.teacherFee}
                    onChange={(e) => setDraftTeacherApply(prev => ({ ...prev, teacherFee: parseInt(e.target.value, 10) || 0 }))}
                    className="w-full border border-slate-300 p-2.5 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.93')}</label>
                  <select
                    value={draftTeacherApply.teacherFeeCurrency || 'KRW'}
                    onChange={(e) => setDraftTeacherApply(prev => ({ ...prev, teacherFeeCurrency: e.target.value as any }))}
                    className="w-full border border-slate-300 p-2.5 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 bg-white cursor-pointer"
                  >
                    <option value="KRW">{t('c.afterschool.teacher.AdminControlRoom.94')}</option>
                    <option value="VND">{t('c.afterschool.teacher.AdminControlRoom.95')}</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.96')}</label>
                  <select
                    value={draftTeacherApply.teacherFeeType}
                    onChange={(e) => setDraftTeacherApply(prev => ({ ...prev, teacherFeeType: e.target.value as any }))}
                    className="w-full border border-slate-300 p-2.5 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 bg-white cursor-pointer"
                  >
                    <option value="시간당">{t('c.afterschool.teacher.AdminControlRoom.97')}</option>
                    <option value="차시당">{t('c.afterschool.teacher.AdminControlRoom.98')}</option>
                    <option value="정액제">{t('c.afterschool.teacher.AdminControlRoom.99')}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3 pt-2.5 border-t border-slate-100">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.100')}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      disabled={draftTeacherApply.tuitionType === '학교예산'}
                      value={draftTeacherApply.tuitionType === '학교예산' ? 0 : (draftTeacherApply.tuitionPerSession || 0)}
                      onChange={(e) => setDraftTeacherApply(prev => ({ ...prev, tuitionPerSession: parseInt(e.target.value, 10) || 0 }))}
                      className="w-full border border-slate-300 p-2.5 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-400 font-mono"
                    />
                    <select
                      disabled={draftTeacherApply.tuitionType === '학교예산'}
                      value={draftTeacherApply.tuitionCurrency || 'KRW'}
                      onChange={(e) => setDraftTeacherApply(prev => ({ ...prev, tuitionCurrency: e.target.value as any }))}
                      className="border border-slate-300 p-2.5 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 bg-white cursor-pointer shrink-0 disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      <option value="KRW">{t('c.afterschool.teacher.AdminControlRoom.94')}</option>
                      <option value="VND">{t('c.afterschool.teacher.AdminControlRoom.95')}</option>
                      <option value="USD">USD ($)</option>
                    </select>
                    <span className="font-bold text-slate-600 shrink-0">{t('c.afterschool.teacher.AdminControlRoom.101')}</span>
                  </div>
                  {draftTeacherApply.tuitionType === '학교예산' && (
                    <p className="text-[10px] text-emerald-600 mt-1 font-semibold">{t('c.afterschool.teacher.AdminControlRoom.102')}</p>
                  )}
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.103')}</label>
                  <div className="flex gap-4 mt-1 font-bold">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="tuitionType"
                        checked={draftTeacherApply.tuitionType === '수익자부담'}
                        onChange={() => setDraftTeacherApply(prev => ({ ...prev, tuitionType: '수익자부담' }))}
                        className="w-3.5 h-3.5 text-indigo-600"
                      />
                      {t('c.afterschool.teacher.AdminControlRoom.104')}
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="tuitionType"
                        checked={draftTeacherApply.tuitionType === '학교예산'}
                        onChange={() => setDraftTeacherApply(prev => ({ ...prev, tuitionType: '학교예산' }))}
                        className="w-3.5 h-3.5 text-indigo-600"
                      />
                      {t('c.afterschool.teacher.AdminControlRoom.106')}
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">{t('c.afterschool.teacher.AdminControlRoom.108')}</label>
                  <div className="flex flex-wrap gap-4 mt-1 font-bold">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="fundingSource"
                        checked={draftTeacherApply.fundingSource === '수익자부담'}
                        onChange={() => setDraftTeacherApply(prev => ({ ...prev, fundingSource: '수익자부담' }))}
                        className="w-3.5 h-3.5 text-indigo-600"
                      />
                      {t('c.afterschool.teacher.AdminControlRoom.104')}
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="fundingSource"
                        checked={draftTeacherApply.fundingSource === '학교예산'}
                        onChange={() => setDraftTeacherApply(prev => ({ ...prev, fundingSource: '학교예산' }))}
                        className="w-3.5 h-3.5 text-indigo-600"
                      />
                      {t('c.afterschool.teacher.AdminControlRoom.109')}
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="fundingSource"
                        checked={draftTeacherApply.fundingSource === '혼용'}
                        onChange={() => setDraftTeacherApply(prev => ({ ...prev, fundingSource: '혼용' }))}
                        className="w-3.5 h-3.5 text-indigo-600"
                      />
                      {t('c.afterschool.teacher.AdminControlRoom.110')}
                    </label>
                  </div>
                </div>

                {/* 실시간 총 산정 차시 및 수강료/강사료 정산 요약 안내 박스 */}
                {(() => {
                  const weeks = draftTeacherApply.operatingWeeks || 10;
                  const perSession = draftTeacherApply.sessionsPerClass || 2;
                  const totalSessions = weeks * perSession;
                  const totalTuition = (draftTeacherApply.tuitionPerSession || 0) * totalSessions;
                  const totalTeacherFee = (draftTeacherApply.teacherFee || 0) * totalSessions;

                  return (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs text-slate-700 font-sans mt-3">
                      <div className="flex items-center justify-between font-bold text-slate-800 border-b border-slate-200/80 pb-1.5">
                        <span className="flex items-center gap-1 text-indigo-600">
                          <Settings className="w-3.5 h-3.5" />
                          {t('c.afterschool.teacher.AdminControlRoom.112')}
                        </span>
                        <span className="bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded text-[11px]">
                          {t('p.attendance_registry.3')}{' '} <b>{totalSessions}</b> {' '}{t('c.afterschool.teacher.AdminControlRoom.113')}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px] pt-0.5">
                        <div className="bg-white p-2 rounded-lg border border-slate-200/80 space-y-0.5">
                          <div className="text-slate-400 text-[10px]">{t('c.afterschool.teacher.AdminControlRoom.114')}</div>
                          <div className="font-mono font-bold text-slate-900 text-xs">
                            {draftTeacherApply.tuitionType === '학교예산' ? (
                              <span className="text-emerald-600">{t('c.afterschool.teacher.AdminControlRoom.115')}</span>
                            ) : (
                              `${totalTuition.toLocaleString()} ${draftTeacherApply.tuitionCurrency || 'KRW'}`
                            )}
                          </div>
                          <div className="text-[9px] text-slate-400">{t('c.afterschool.teacher.AdminControlRoom.116', { v: (draftTeacherApply.tuitionPerSession || 0).toLocaleString(), totalSessions })}</div>
                        </div>

                        <div className="bg-white p-2 rounded-lg border border-slate-200/80 space-y-0.5">
                          <div className="text-slate-400 text-[10px]">{t('c.afterschool.teacher.AdminControlRoom.117')}</div>
                          <div className="font-mono font-bold text-slate-900 text-xs">
                            {totalTeacherFee.toLocaleString()} {draftTeacherApply.teacherFeeCurrency || 'KRW'}
                          </div>
                          <div className="text-[9px] text-slate-400">{t('c.afterschool.teacher.AdminControlRoom.116', { v: (draftTeacherApply.teacherFee || 0).toLocaleString(), totalSessions })}</div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* 수업 시간대 템플릿 관리 */}
          <div className="pt-3 border-t border-slate-100 space-y-3 font-xs">
            <div>
              <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-indigo-600" />
                {t('c.afterschool.teacher.AdminControlRoom.118')}
              </h4>
              <p className="text-[10px] text-slate-500 mt-0.5">{t('c.afterschool.teacher.AdminControlRoom.119')}</p>
            </div>

            {/* 시간대 목록 */}
            <div className="space-y-2">
              {(draftTeacherApply.timeSlots || []).map((slot: any) => (
                <div key={slot.id} className="flex justify-between items-center bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs">
                  <div>
                    <span className="font-bold text-slate-800">{slot.label}</span>
                    <span className={`ml-2 text-[9px] px-1.5 py-0.5 rounded-full font-bold ${
                      slot.type === 'SEMESTER' ? 'bg-indigo-50 text-indigo-700' : 'bg-amber-50 text-amber-700'
                    }`}>
                      {slot.type === 'SEMESTER' ? t('c.document_form.18') : t('c.afterschool.teacher.AdminControlRoom.120')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveClockSlot(slot.id)}
                    className="text-rose-500 hover:text-rose-700 font-bold px-1"
                  >
                    &times;
                  </button>
                </div>
              ))}
              {(draftTeacherApply.timeSlots || []).length === 0 && (
                <p className="text-center text-slate-400 py-4 text-xs">{t('c.afterschool.teacher.AdminControlRoom.121')}</p>
              )}
            </div>

            {/* 추가 폼 */}
            <div className="bg-slate-50 p-3 rounded-xl border border-dashed border-slate-300 space-y-2.5">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5 font-bold">{t('c.afterschool.teacher.AdminControlRoom.122')}</label>
                  <input
                    type="text"
                    placeholder={t('c.afterschool.teacher.AdminControlRoom.123')}
                    value={newSlotLabel}
                    onChange={(e) => setNewSlotLabel(e.target.value)}
                    className="w-full border p-2 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5 font-bold">{t('c.afterschool.teacher.AdminControlRoom.124')}</label>
                  <select
                    value={newSlotType}
                    onChange={(e) => setNewSlotType(e.target.value as any)}
                    className="w-full border p-2 rounded-lg bg-white cursor-pointer"
                  >
                    <option value="SEMESTER">{t('p.parents.bus.student.student_page_content.3')}</option>
                    <option value="VACATION_OR_SAT">{t('c.afterschool.teacher.AdminControlRoom.125')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs items-end">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5 font-bold">{t('p.parents.volunteer.52')}</label>
                  <input
                    type="time"
                    value={newSlotStart}
                    onChange={(e) => setNewSlotStart(e.target.value)}
                    className="w-full border p-2 rounded-lg bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5 font-bold">{t('p.parents.volunteer.53')}</label>
                  <input
                    type="time"
                    value={newSlotEnd}
                    onChange={(e) => setNewSlotEnd(e.target.value)}
                    className="w-full border p-2 rounded-lg bg-white font-mono"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddClockSlot}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 rounded-lg transition"
                >
                  {t('c.afterschool.teacher.AdminControlRoom.126')}
                </button>
              </div>
            </div>
          </div>

          {/* 저장 버튼 */}
          <div className="pt-2">
            <button
              onClick={handleSaveTeacherApplySettings}
              disabled={isSavingTeacherApply}
              className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-3 rounded-2xl transition shadow flex items-center justify-center gap-2 text-xs"
            >
              <Save className="w-4 h-4 text-emerald-400" />
              {isSavingTeacherApply ? t('c.afterschool.teacher.AdminControlRoom.127') : t('c.afterschool.teacher.AdminControlRoom.128')}
            </button>
          </div>
        </div>
      )}

      {/* ─── 학습준비물 신청 제어 탭 ────────────────────────────────────────── */}
      {controlTab === 'material' && (
        <div className="space-y-5 animate-in fade-in duration-200">

          {/* 예산 설정 카드 */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-emerald-100 rounded-xl text-emerald-700"><DollarSign className="w-5 h-5" /></div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">{t('c.afterschool.teacher.AdminControlRoom.129')}</h3>
                <p className="text-[11px] text-slate-500">{t('c.afterschool.teacher.AdminControlRoom.130')}</p>
              </div>
            </div>

            {/* 예산 현황 바 */}
            <div className="bg-slate-50 rounded-xl p-3 space-y-2">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-slate-600">{t('c.afterschool.teacher.AdminControlRoom.131')}</span>
                <span className="text-emerald-700">{formatMoney(approvedTotal, materialCurrency)}</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2">
                <div
                  className="bg-emerald-500 h-2 rounded-full transition-all"
                  style={{ width: `${Math.min(100, totalBudget > 0 ? (approvedTotal / totalBudget) * 100 : 0)}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>{t('c.afterschool.teacher.AdminControlRoom.132')}{' '} <b className="text-amber-600">{formatMoney(pendingTotal, materialCurrency)}</b></span>
                <span>{t('c.afterschool.teacher.AdminControlRoom.133')}{' '} <b>{formatMoney(totalBudget, materialCurrency)}</b></span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">{t('c.afterschool.teacher.AdminControlRoom.134')}</label>
                <input
                  type="number"
                  value={draftTotalBudget}
                  onChange={(e) => setDraftTotalBudget(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:border-emerald-400 outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">{t('c.afterschool.teacher.AdminControlRoom.135')}</label>
                <input
                  type="number"
                  value={draftMaxPerCourse}
                  onChange={(e) => setDraftMaxPerCourse(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:border-emerald-400 outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">{t('c.afterschool.teacher.AdminControlRoom.93')}</label>
                <select
                  value={draftMaterialCurrency}
                  onChange={(e) => setDraftMaterialCurrency(e.target.value as any)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-400 outline-none cursor-pointer"
                >
                  <option value="KRW">{t('c.afterschool.teacher.AdminControlRoom.94')}</option>
                  <option value="VND">{t('c.afterschool.teacher.AdminControlRoom.95')}</option>
                  <option value="USD">USD ($)</option>
                </select>
              </div>
            </div>
            <button
              onClick={handleSaveBudgetSettings}
              disabled={isSavingBudget}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl transition text-xs flex items-center justify-center gap-2 shadow-sm"
            >
              <Save className="w-4 h-4" />
              {isSavingBudget ? t('c.teacher.inspection.InspectionForm.26') : t('c.afterschool.teacher.AdminControlRoom.136')}
            </button>
          </div>

          {/* 신청 목록 */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-slate-600" />
                <h3 className="font-bold text-slate-900 text-sm">{t('c.afterschool.teacher.AdminControlRoom.137')}</h3>
                <span className="bg-slate-100 text-slate-600 text-[11px] font-bold px-2 py-0.5 rounded-full">{t('c.teacher.homeroom.seating.StudentDetailModal.62', { length: materialRequests.length })}</span>
              </div>
              <div className="flex gap-2 text-[11px] font-bold">
                <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">{t('c.afterschool.teacher.AdminControlRoom.138')}{' '} {materialRequests.filter(r => r.status === 'PENDING').length}</span>
                <span className="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">{t('c.afterschool.teacher.AdminControlRoom.139')}{' '} {materialRequests.filter(r => r.status === 'APPROVED').length}</span>
                <span className="bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">{t('teacher_afterschool.docs_status_rejected')}{' '} {materialRequests.filter(r => r.status === 'REJECTED').length}</span>
              </div>
            </div>

            {materialRequests.length === 0 ? (
              <div className="py-12 flex flex-col items-center gap-2 text-slate-400">
                <Package className="w-8 h-8" />
                <p className="text-sm font-bold">{t('c.afterschool.teacher.AdminControlRoom.140')}</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {materialRequests.map((req) => {
                  const isExpanded = expandedRequestId === req.id;
                  const isOverLimit = req.totalAmount > maxPerCourse;
                  const statusColors = {
                    PENDING: 'bg-amber-100 text-amber-700',
                    APPROVED: 'bg-emerald-100 text-emerald-700',
                    REJECTED: 'bg-rose-100 text-rose-700',
                  };
                  const statusLabels = { PENDING: t('c.afterschool.teacher.AdminControlRoom.141'), APPROVED: t('c.afterschool.teacher.AdminControlRoom.142'), REJECTED: t('ui.docstatus.rejected') };

                  return (
                    <div key={req.id} className={`${req.status === 'PENDING' ? 'bg-amber-50/30' : ''}` }>
                      <div
                        className="px-5 py-3.5 flex items-center gap-3 cursor-pointer hover:bg-slate-50 transition"
                        onClick={() => setExpandedRequestId(isExpanded ? null : req.id)}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-800 text-sm truncate">{req.courseTitle}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${statusColors[req.status]}`}>
                              {statusLabels[req.status]}
                            </span>
                            {isOverLimit && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">{t('c.afterschool.teacher.AdminControlRoom.143')}</span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {t('c.afterschool.teacher.AdminControlRoom.144', { instructorName: req.instructorName, v: req.submittedAt.slice(0, 10) })}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`font-black text-sm ${isOverLimit ? 'text-rose-600' : 'text-slate-800'}`}>
                            {formatMoney(req.totalAmount, materialCurrency)}
                          </p>
                          <p className="text-[10px] text-slate-400">{t('c.afterschool.teacher.AdminControlRoom.145', { length: req.items.length })}</p>
                        </div>
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
                      </div>

                      {isExpanded && (
                        <div className="px-5 pb-4 space-y-3 border-t border-slate-100">
                          {/* 품목 상세 테이블 */}
                          <div className="mt-3 rounded-xl overflow-hidden border border-slate-200">
                            <table className="w-full text-xs">
                              <thead className="bg-slate-100">
                                <tr>
                                  <th className="px-3 py-2 text-left font-bold text-slate-600">{t('c.afterschool.teacher.CourseManagement.97')}</th>
                                  <th className="px-3 py-2 text-right font-bold text-slate-600">{t('c.afterschool.teacher.CourseManagement.98')}</th>
                                  <th className="px-3 py-2 text-right font-bold text-slate-600">{t('c.afterschool.teacher.AdminControlRoom.146')}</th>
                                  <th className="px-3 py-2 text-right font-bold text-slate-600">{t('c.afterschool.teacher.CourseManagement.100')}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {req.items.map((item, idx) => (
                                  <tr key={idx} className="bg-white">
                                    <td className="px-3 py-2 text-slate-700">{item.name}</td>
                                    <td className="px-3 py-2 text-right text-slate-600">{item.quantity}</td>
                                    <td className="px-3 py-2 text-right text-slate-600">{formatMoney(item.unitPrice, materialCurrency)}</td>
                                    <td className="px-3 py-2 text-right font-bold text-slate-800">{formatMoney(item.amount, materialCurrency)}</td>
                                  </tr>
                                ))}
                                <tr className="bg-slate-50">
                                  <td colSpan={3} className="px-3 py-2 text-right font-bold text-slate-700">{t('c.teacher.inspection.InspectionItemsSection.21')}</td>
                                  <td className="px-3 py-2 text-right font-black text-slate-900">{formatMoney(req.totalAmount, materialCurrency)}</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          {isOverLimit && (
                            <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-[11px] text-rose-700 font-bold">
                              {t('c.afterschool.teacher.AdminControlRoom.147', { v: formatMoney(maxPerCourse, materialCurrency), v2: formatMoney(req.totalAmount - maxPerCourse, materialCurrency) })}
                            </div>
                          )}

                          {req.status === 'REJECTED' && req.rejectReason && (
                            <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-[11px] text-rose-700">
                              <b>{t('parents.history.reject_reason')}</b> {req.rejectReason}
                            </div>
                          )}

                          {/* 반려 사유 입력 박스 */}
                          {rejectingId === req.id && (
                            <div className="space-y-2">
                              <textarea
                                value={rejectReason}
                                onChange={(e) => setRejectReason(e.target.value)}
                                placeholder={t('c.afterschool.teacher.AdminControlRoom.148')}
                                className="w-full border border-rose-300 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-rose-400 outline-none resize-none"
                                rows={2}
                              />
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handleReject(req.id)}
                                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold py-2 rounded-xl text-xs transition"
                                >
                                  {t('c.afterschool.teacher.AdminControlRoom.149')}
                                </button>
                                <button
                                  onClick={() => { setRejectingId(null); setRejectReason(''); }}
                                  className="px-4 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                                >
                                  {t('cancel')}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* 액션 버튼 */}
                          {req.status === 'PENDING' && rejectingId !== req.id && (
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleApprove(req.id)}
                                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-sm"
                              >
                                <ThumbsUp className="w-3.5 h-3.5" /> {' '}{t('c.afterschool.teacher.AdminControlRoom.139')}
                              </button>
                              <button
                                onClick={() => { setRejectingId(req.id); setRejectReason(''); }}
                                className="flex-1 bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold py-2 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                              >
                                <ThumbsDown className="w-3.5 h-3.5" /> {' '}{t('teacher_afterschool.docs_status_rejected')}
                              </button>
                              <button
                                onClick={() => handleDeleteRequest(req.id)}
                                className="px-3 border border-slate-200 rounded-xl text-xs text-slate-500 hover:bg-slate-100 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                          {req.status !== 'PENDING' && (
                            <button
                              onClick={() => handleDeleteRequest(req.id)}
                              className="text-xs text-slate-400 hover:text-rose-500 transition flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> {' '}{t('delete')}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ─── 강사 제출 지출증빙서류 (영수증·검수조서) 관리 ─────────────────────── */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mt-6">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-sm">{t('c.afterschool.teacher.AdminControlRoom.150')}</h3>
                <span className="bg-indigo-50 text-indigo-700 text-[11px] font-bold px-2 py-0.5 rounded-full">{t('c.teacher.homeroom.seating.StudentDetailModal.62', { length: expenseProofs.length })}</span>
              </div>
            </div>

            {expenseProofs.length === 0 ? (
              <div className="py-10 flex flex-col items-center gap-2 text-slate-400">
                <FileText className="w-8 h-8 text-slate-300" />
                <p className="text-xs font-bold">{t('c.afterschool.teacher.AdminControlRoom.151')}</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {expenseProofs.map((proof) => (
                  <div key={proof.id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-sm truncate">{proof.businessName || proof.courseTitle}</span>
                        <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full">{t('c.afterschool.teacher.AdminControlRoom.152')}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {t('c.afterschool.teacher.AdminControlRoom.153', { instructorName: proof.instructorName })}{' '} {proof.cardType === 'PERSONAL' ? t('c.afterschool.teacher.AdminControlRoom.155') : t('p.inbox.51')} {' '}{t('c.afterschool.teacher.AdminControlRoom.154', { cardOwnerName: proof.cardOwnerName, inspectionDate: proof.inspectionDate })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-black text-xs text-slate-800 mr-2">{formatMoney(proof.spentAmount, materialCurrency)}</span>
                      <button
                        onClick={() => setPreviewProofAdmin(proof)}
                        className="bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 transition shadow-2xs cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-emerald-400" />
                        {t('c.afterschool.teacher.AdminControlRoom.156')}
                      </button>
                      <button
                        onClick={async () => {
                          if (window.confirm(t('c.afterschool.teacher.AdminControlRoom.157'))) {
                            await deleteExpenseProof(proof.id);
                          }
                        }}
                        className="text-slate-400 hover:text-rose-600 transition p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 관리자 지출증빙 A4 인쇄 미리보기 모달 */}
          {previewProofAdmin && (
            <PrintExpenseProofModal
              proof={previewProofAdmin}
              onClose={() => setPreviewProofAdmin(null)}
              currency={materialCurrency}
            />
          )}
        </div>
      )}
    </div>
  );
};
