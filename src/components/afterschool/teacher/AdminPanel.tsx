import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { Course, Classroom, SubmittedApprovalDoc, SessionPeriod, Enrollment, Student, MaterialRequest, ExpenseProof, SubmissionReminder, AttendanceRecord, SubstituteRecord } from '@/lib/afterschool/types';
import {
  X, Plus, Trash2, CheckCircle2, XCircle, Building2,
  ClipboardList, BookOpen, Send, Shield, FileText, Download, Upload, Clock, Edit3, Calendar, Settings, Save, Lock, Unlock, Pause, UserPlus, UserCheck, Filter, Activity, Play, ChevronUp, ChevronDown, DollarSign, Bell, Square, AlertCircle, Loader2, Printer, Eye, ExternalLink, Image as ImageIcon, Search, GraduationCap
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { downloadClassroomTemplateExcel, parseClassroomExcel, downloadCourseTemplateExcel, parseCourseExcel } from '@/lib/afterschool/excel';
import { defaultTeacherApplySettings, getTeacherApplySettings, onTeacherApplySettingsUpdate, saveTeacherApplySettings, updateAfterschoolCourse, deleteAfterschoolCourse, saveAfterschoolCoursesBatch, addAfterschoolClassroom, deleteAfterschoolClassroom, saveAfterschoolClassroomsBatch, onMaterialRequestsUpdate, onExpenseProofsUpdate, sendSubmissionReminder, onAttendanceRecordsUpdate, onSubstituteRecordsUpdate, saveSubstituteRecord, deleteSubstituteRecord, onDocConfigUpdate, deleteAfterschoolApprovalDoc } from '@/lib/services/settingsService';
import { countOperatingDays, getCourseSessionsPerClass, generateCalendarSchedule, generateCalendarScheduleByDateRange, ScheduleDay, extractHolidayDatesFromEvents } from '@/lib/afterschool/schedule';
import { DEFAULT_ACADEMIC_CALENDAR_CONFIG } from '@/lib/services/academicCalendarService';
import type { DocConfig, UserProfile } from '@/lib/types';
import { collectCourseSignatures, findTeacherSignature, findSignatureFromRecords, getTeacherSignatureBook, instructorSealEmail, type TeacherSignatureBook } from '@/lib/teachers/teacherRegistry';
import { isActualSignature } from '@/lib/safety/stampHelper';
import { StudentManagement } from './StudentManagement';
import { OfficialAttendanceSheet, OfficialSeal } from './OfficialAttendanceSheet';
import { OfficialWorkRegister } from './OfficialWorkRegister';
import { SignatureRegisterModal } from './SignatureRegisterModal';
import { SubstituteModal } from './SubstituteModal';
import { TeacherManagementTab } from './TeacherManagementTab';
import { TermArchiveImport } from './TermArchiveImport';
import { useAppDialog } from '@/hooks/use-app-dialog';
import { courseInstructors } from '@/lib/afterschool/settlement';
import { afterschoolDayMark, afterschoolTermHeader, attendanceMarkDisplay } from '@/lib/afterschool/attendanceMarks';
import { EvidenceApprovalCard } from './EvidenceApprovalCard';
import { evidenceStage } from '@/lib/afterschool/evidenceApproval';
import { useAuth } from '@/hooks/use-auth';
import { useTranslation } from '@/hooks/use-translation';

interface AdminPanelProps {
  courses: Course[];
  setCourses: React.Dispatch<React.SetStateAction<Course[]>>;
  classrooms: Classroom[];
  setClassrooms: React.Dispatch<React.SetStateAction<Classroom[]>>;
  approvalDocs: SubmittedApprovalDoc[];
  setApprovalDocs: React.Dispatch<React.SetStateAction<SubmittedApprovalDoc[]>>;
  tuitionPerSession: number;
  setTuitionPerSession: (val: number) => void;
  periods?: SessionPeriod[];
  setPeriods?: React.Dispatch<React.SetStateAction<SessionPeriod[]>>;
  enrollments: Enrollment[];
  setEnrollments: React.Dispatch<React.SetStateAction<Enrollment[]>>;
  studentsList: Student[];
  destinations?: any[];
  routes?: any[];
  buses?: any[];
  onClose: () => void;
  timerConfig?: any;
}

type AdminTab = 'courses' | 'batchCreate' | 'students' | 'classrooms' | 'teachers' | 'approval';

export const AdminPanel: React.FC<AdminPanelProps> = ({
  courses,
  setCourses,
  classrooms,
  setClassrooms,
  approvalDocs,
  setApprovalDocs,
  tuitionPerSession,
  setTuitionPerSession,
  periods = [],
  setPeriods = () => {},
  enrollments,
  setEnrollments,
  studentsList,
  destinations = [],
  routes = [],
  buses = [],
  onClose,
  timerConfig,
}) => {
  const router = useRouter();
  const { profile, user } = useAuth();
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState<AdminTab>('courses');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');

  const [teacherApplySettings, setTeacherApplySettings] = useState<typeof defaultTeacherApplySettings>(defaultTeacherApplySettings);
  const [docConfig, setDocConfig] = useState<Partial<DocConfig>>({});
  const [isStageControlFolded, setIsStageControlFolded] = useState<boolean>(false);
  const [materialRequests, setMaterialRequests] = useState<MaterialRequest[]>([]);
  const [expenseProofs, setExpenseProofs] = useState<ExpenseProof[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [substituteRecords, setSubstituteRecords] = useState<SubstituteRecord[]>([]);
  const [sigBook, setSigBook] = useState<TeacherSignatureBook | null>(null);
  const [sigModalTarget, setSigModalTarget] = useState<{ teacherName: string; teacherEmail?: string; courseId?: string } | null>(null);

  useEffect(() => {
    getTeacherSignatureBook().then(setSigBook).catch(() => {});
  }, []);

  useEffect(() => {
    const unsub = onDocConfigUpdate((cfg) => {
      if (cfg) setDocConfig(cfg);
    });
    return () => unsub();
  }, []);

  const holidayDates = React.useMemo(() => {
    return extractHolidayDatesFromEvents(docConfig?.academicCalendar?.events || DEFAULT_ACADEMIC_CALENDAR_CONFIG.events || []);
  }, [docConfig]);

  // 서류 검토 팝업 모달 상태
  const [viewingDocCourse, setViewingDocCourse] = useState<Course | null>(null);
  const [viewingDocType, setViewingDocType] = useState<'ATTENDANCE' | 'WORK_REGISTER' | 'EXPENSE_PROOF' | null>(null);

  // 관리자 보결 등록 모달 상태
  const [isSubModalOpen, setIsSubModalOpen] = useState<boolean>(false);
  const [subTargetDay, setSubTargetDay] = useState<ScheduleDay | null>(null);
  const [subTargetInstructor, setSubTargetInstructor] = useState<string>('');

  // 결근·대강 등록 창: 강사 칸에서 열면 그 강사, 날짜 칸에서 열면 결근 강사를 직접 고른다 (자동으로 주강사를 결근 처리하지 않음)
  const handleOpenSubstituteModal = (day: ScheduleDay, _course: Course, targetInst?: string) => {
    setSubTargetDay(day);
    setSubTargetInstructor(targetInst || '');
    setIsSubModalOpen(true);
  };

  useEffect(() => {
    getTeacherApplySettings().then(setTeacherApplySettings);
    const unsubSettings = onTeacherApplySettingsUpdate((settings) => {
      setTeacherApplySettings(settings);
    });
    const unsubReq = onMaterialRequestsUpdate((list) => setMaterialRequests(list));
    const unsubProof = onExpenseProofsUpdate((list) => setExpenseProofs(list));
    const unsubAtt = onAttendanceRecordsUpdate((list) => setAttendanceRecords(list));
    const unsubSubs = onSubstituteRecordsUpdate((list) => setSubstituteRecords(list));
    return () => {
      unsubSettings();
      unsubReq();
      unsubProof();
      unsubAtt();
      unsubSubs();
    };
  }, []);

  // 단계 전환 확인·결과 안내는 앱 안 창으로 (브라우저 기본 confirm/alert는 막히는 환경이 있어 버튼이 먹통처럼 보임)
  const { confirm: confirmDialog, notice: noticeDialog, dialog: appDialog } = useAppDialog();
  // 단계 전환 처리 중 표시 (예: '강좌 보관 중…')
  const [stageBusy, setStageBusy] = useState<string | null>(null);

  const handleUpdateStageStatus = async (status: 'RECRUITING' | 'APPLYING' | 'CONFIRMED' | 'OPERATING' | 'CLOSED') => {
    if (!teacherApplySettings || stageBusy) return;

    const isVacationSem = teacherApplySettings.semester === '여름방학' || teacherApplySettings.semester === '겨울방학';
    const prevStage = (teacherApplySettings as any)?.afterschoolStageStatus;
    if (status === prevStage) return;

    if (status === 'CONFIRMED') {
      const ok = await confirmDialog({
        title: t('c.afterschool.teacher.AdminPanel.1'),
        message:
          t('c.afterschool.teacher.AdminPanel.2') +
          t('c.afterschool.teacher.AdminPanel.3') +
          (isVacationSem
            ? t('c.afterschool.teacher.AdminPanel.316')
            : t('c.afterschool.teacher.AdminPanel.317')) +
          t('c.afterschool.teacher.AdminPanel.6'),
        confirmText: t('c.afterschool.teacher.AdminPanel.7'),
      });
      if (!ok) return;
    }

    let closeMessage = '';
    let reopen = false;
    if (status === 'CLOSED') {
      const ok = await confirmDialog({
        title: t('c.afterschool.teacher.AdminPanel.8'),
        message:
          t('c.afterschool.teacher.AdminPanel.9', { v: teacherApplySettings.year || '', v2: teacherApplySettings.semester || '' }) +
          t('c.afterschool.teacher.AdminPanel.10') +
          t('c.afterschool.teacher.AdminPanel.318') +
          t('c.afterschool.teacher.AdminPanel.319') +
          t('c.afterschool.teacher.AdminPanel.320') +
          t('c.afterschool.teacher.AdminPanel.14'),
        confirmText: t('afterschool.admin.stage_closed'),
        destructive: true,
      });
      if (!ok) return;
    } else if (prevStage === 'CLOSED' && status === 'OPERATING') {
      // 운영 종료를 실수로 눌러 [운영 중]으로 돌아가는 경우에만: 폐강된 강좌를 원래 상태로 (수강생은 되돌리지 않음)
      // 다음 학기 준비(강사 모집 등)로 넘어갈 때는 묻지 않고 지난 학기 강좌는 보관본으로 둔다.
      reopen = await confirmDialog({
        title: t('c.afterschool.teacher.AdminPanel.15'),
        message: t('c.afterschool.teacher.AdminPanel.321'),
        confirmText: t('admin.teacher_assignment.undo'),
        cancelText: t('c.afterschool.teacher.AdminPanel.17'),
      });
    }

    try {
      if (status === 'CLOSED') {
        try {
          setStageBusy(t('c.afterschool.teacher.AdminPanel.18'));
          const { closeAfterschoolSemester } = await import('@/lib/afterschool/closeSemester');
          const r = await closeAfterschoolSemester({
            year: String(teacherApplySettings.year || new Date().getFullYear()),
            semester: String(teacherApplySettings.semester || '1학기'),
          });
          closeMessage =
            t('c.afterschool.teacher.AdminPanel.322', { archived: r.archived }) +
            t('c.afterschool.teacher.AdminPanel.20', { courses: r.courses, enrollments: r.enrollments });
        } catch (err: any) {
          console.error('[AdminPanel] 운영 종료 처리 실패:', err);
          await noticeDialog({ title: t('c.afterschool.teacher.AdminPanel.21'), message: t('c.afterschool.teacher.AdminPanel.22') + (err?.message || '') });
          return;
        }
      } else if (reopen) {
        try {
          setStageBusy(t('c.afterschool.teacher.AdminPanel.23'));
          const { reopenAfterschoolSemester } = await import('@/lib/afterschool/closeSemester');
          const r = await reopenAfterschoolSemester();
          closeMessage = t('c.afterschool.teacher.AdminPanel.24', { courses: r.courses });
        } catch (err: any) {
          console.error('[AdminPanel] 운영 종료 되돌리기 실패:', err);
          await noticeDialog({ title: t('c.afterschool.teacher.AdminPanel.25'), message: t('c.afterschool.teacher.AdminPanel.26') + (err?.message || '') });
          return;
        }
      }

      setStageBusy(t('c.afterschool.teacher.AdminPanel.27'));
      const isFinalized = status === 'CONFIRMED' || status === 'OPERATING' || status === 'CLOSED';
      const updated = {
        ...teacherApplySettings,
        afterschoolStageStatus: status,
        isAfterschoolFinalized: isFinalized,
        afterschoolFinalizedAt: status === 'CONFIRMED' ? new Date().toISOString() : teacherApplySettings?.afterschoolFinalizedAt
      };
      setTeacherApplySettings(updated as any);
      await saveTeacherApplySettings({
        afterschoolStageStatus: status,
        isAfterschoolFinalized: isFinalized,
        afterschoolFinalizedAt: status === 'CONFIRMED' ? new Date().toISOString() : teacherApplySettings?.afterschoolFinalizedAt
      });

      let busSyncMessage = '';
      if (status === 'CONFIRMED' || status === 'CLOSED') {
        try {
          setStageBusy(status === 'CLOSED' ? t('c.afterschool.teacher.AdminPanel.28') : t('c.afterschool.teacher.AdminPanel.29'));
          const { syncAfterschoolBusAssignmentsOnStageChange } = await import('@/lib/kisbus/assignments');
          const busRes = await syncAfterschoolBusAssignmentsOnStageChange(status, teacherApplySettings.semester || '1학기');
          if (busRes.message) {
            busSyncMessage = `\n\n${busRes.message}`;
          }
        } catch (busErr: any) {
          console.error('Bus sync error:', busErr);
          busSyncMessage = t('c.afterschool.teacher.AdminPanel.30', { v: busErr?.message || '' });
        }
      }

      const labelMap = {
        RECRUITING: t('afterschool.admin.stage_recruiting'),
        APPLYING: t('afterschool.admin.stage_applying'),
        CONFIRMED: t('c.afterschool.teacher.AdminPanel.31'),
        OPERATING: t('c.afterschool.teacher.AdminControlRoom.19'),
        CLOSED: t('c.afterschool.teacher.AdminPanel.32'),
      };
      setStageBusy(null);
      await noticeDialog({
        title: t('c.afterschool.teacher.AdminPanel.33'),
        message: t('c.afterschool.teacher.AdminPanel.323', { labelMap: labelMap[status], closeMessage, busSyncMessage }),
      });
    } finally {
      setStageBusy(null);
    }
  };

  const getDetailedStatusText = () => {
    if (!teacherApplySettings) return t('c.afterschool.teacher.AdminPanel.35');
    const y = teacherApplySettings.year || '2026';
    const sem = teacherApplySettings.semester || '1학기';
    const programName = sem.includes('학기') ? t('c.afterschool.teacher.CourseManagement.2', { y, sem }) : t('c.afterschool.teacher.CourseManagement.3', { y, sem });

    const stageStatus = (teacherApplySettings as any).afterschoolStageStatus;
    if (stageStatus === 'RECRUITING') return t('c.afterschool.teacher.CourseManagement.8', { programName });
    if (stageStatus === 'APPLYING') return t('c.afterschool.teacher.AdminControlRoom.16', { programName });
    if (stageStatus === 'CONFIRMED') return t('c.afterschool.teacher.AdminPanel.36', { programName });
    if (stageStatus === 'OPERATING') return t('c.afterschool.teacher.AdminControlRoom.18', { programName });
    if (stageStatus === 'CLOSED') return t('c.afterschool.teacher.CourseManagement.4', { programName });

    return t('c.afterschool.teacher.CourseManagement.5', { programName });
  };

  // 일괄 개설을 위한 상태
  const [batchTemplate, setBatchTemplate] = useState<'hangul' | 'history' | 'custom' | 'excel'>('hangul');
  const [batchBaseTitle, setBatchBaseTitle] = useState('한글반');
  const [batchStartGrade, setBatchStartGrade] = useState<number>(0);
  const [batchEndGrade, setBatchEndGrade] = useState<number>(10);
  const [batchDefaultTuition, setBatchDefaultTuition] = useState<number>(150000);
  const [batchDefaultMaxStudents, setBatchDefaultMaxStudents] = useState<number>(20);
  const [batchDefaultClassroomId, setBatchDefaultClassroomId] = useState<string>(classrooms[0]?.id || '');
  const [batchDefaultClassDays, setBatchDefaultClassDays] = useState<string[]>(['토']);
  const [batchPreviewCourses, setBatchPreviewCourses] = useState<any[]>([]);
  const [isSavingBatch, setIsSavingBatch] = useState<boolean>(false);
  const [isExcelUploading, setIsExcelUploading] = useState<boolean>(false);

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsExcelUploading(true);
    try {
      const parsed = await parseCourseExcel(file);

      // 교실명 퍼지 매칭 헬퍼: 숫자/반/교실/공백/특수문자 제거 후 비교
      const normalizeRoom = (s: string) =>
        s.replace(/[\s반교실]/g, '').replace(/[^0-9가-힣a-zA-Z]/g, '').toLowerCase();

      const newClassrooms: typeof classrooms = [];

      const mapped = parsed.map(c => {
        const rawName = (c.classroom || '').trim();
        if (!rawName) return { ...c, classroom: '', classroomId: '' };

        const normRaw = normalizeRoom(rawName);

        // 1단계: 완전 일치 (공백 무시)
        let room = classrooms.find(r =>
          r.name.replace(/\s+/g, '').toLowerCase() === rawName.replace(/\s+/g, '').toLowerCase()
        );

        // 2단계: 퍼지 매칭 (숫자/반/교실 키워드 제거 후 비교)
        if (!room) {
          room = [...classrooms, ...newClassrooms].find(r => normalizeRoom(r.name) === normRaw);
        }

        // 3단계: 숫자만 추출 비교 (예: '2-3' ↔ '2-3반 교실' 모두 '23'으로 정규화)
        if (!room) {
          const numRaw = normRaw.replace(/[^0-9]/g, '');
          if (numRaw) {
            room = [...classrooms, ...newClassrooms].find(r => {
              const numR = normalizeRoom(r.name).replace(/[^0-9]/g, '');
              return numR === numRaw;
            });
          }
        }

        // 4단계: 없으면 새 교실로 자동 추가
        if (!room) {
          const existingNew = newClassrooms.find(r => r.name === rawName);
          if (!existingNew) {
            const newRoom = {
              id: `rm_auto_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
              name: rawName,
              capacity: 30,
              maxSimultaneousCourses: 1,
            };
            newClassrooms.push(newRoom);
            room = newRoom;
          } else {
            room = existingNew;
          }
        }

        return {
          ...c,
          classroom: room.name,
          classroomId: room.id,
        };
      });

      // 신규 교실이 있으면 교실 목록에 추가 및 Firestore 영구 저장
      if (newClassrooms.length > 0) {
        setClassrooms(prev => [...prev, ...newClassrooms]);
        saveAfterschoolClassroomsBatch(newClassrooms).catch(err => {
          console.warn("[AdminPanel] Failed to persist new batch classrooms:", err);
        });
      }

      setBatchTemplate('excel');
      setBatchPreviewCourses(mapped);
      const newRoomMsg = newClassrooms.length > 0
        ? ` (교실 관리에 없는 교실 ${newClassrooms.length}개가 자동 등록되었습니다: ${newClassrooms.map(r => r.name).join(', ')})`
        : '';
      alert(t('c.afterschool.teacher.AdminPanel.325', { length: mapped.length, newRoomMsg }));
    } catch (err: any) {
      alert(t('c.afterschool.teacher.AdminPanel.39', { message: err.message }));
    } finally {
      setIsExcelUploading(false);
      e.target.value = '';
    }
  };

  // 일괄 개설 전체 선택 / 해제
  const handleToggleAllPreviewCourses = (checked: boolean) => {
    setBatchPreviewCourses((prev) => prev.map((c) => ({ ...c, checked })));
  };

  // 개설 예정 강좌 개별 삭제
  const handleDeletePreviewCourse = (id: string) => {
    setBatchPreviewCourses((prev) => prev.filter((c) => c.id !== id));
  };

  // 선택 항목 목록에서 제거
  const handleDeleteSelectedPreviewCourses = () => {
    const selectedCount = batchPreviewCourses.filter((c) => c.checked).length;
    if (selectedCount === 0) {
      alert(t('c.afterschool.teacher.AdminPanel.40'));
      return;
    }
    setBatchPreviewCourses((prev) => prev.filter((c) => !c.checked));
  };

  // 목록 전체 비우기
  const handleClearPreviewCourses = () => {
    if (batchPreviewCourses.length === 0) return;
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.41'))) return;
    setBatchPreviewCourses([]);
  };

  const handleBatchCreateSubmit = async () => {
    const selectedCourses = batchPreviewCourses.filter(c => c.checked);
    if (selectedCourses.length === 0) {
      alert(t('c.afterschool.teacher.AdminPanel.42'));
      return;
    }

    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.43', { length: selectedCourses.length }))) {
      return;
    }

    setIsSavingBatch(true);
    let applySettings: any = null;
    try {
      applySettings = await getTeacherApplySettings();
    } catch (err) {
      console.warn("Failed to fetch teacher apply settings, using fallbacks:", err);
    }

    const currentYear = applySettings?.year || '2026';
    const currentSemester = applySettings?.semester || '1학기';
    const startDate = applySettings?.operatingStartDate || '2026-03-30';
    const endDate = applySettings?.operatingEndDate || '2026-06-20';
    const operatingPeriod = `${startDate} ~ ${endDate}`;

    const tuitionPerSessionMaster = applySettings?.tuitionPerSession ?? 0;
    const teacherFeeMaster = applySettings?.teacherFee ?? 0;
    const tuitionCurrencyMaster = applySettings?.tuitionCurrency || 'KRW';
    const teacherFeeCurrencyMaster = applySettings?.teacherFeeCurrency || 'KRW';
    const teacherFeeTypeMaster = applySettings?.teacherFeeType || '차시당';
    const tuitionTypeMaster = applySettings?.tuitionType || '수익자부담';

    const coursesToSave = selectedCourses.map(({ checked, ...rest }) => {
      // ─── [이슈 3] 전체 운영 기간 반영 수강료 계산식 고도화 ───
      // 공식: (개별 강좌 1회 당 차시 수) × (운영 기간 내 총 수업 일수) × (차시 당 수강료)
      const fallbackSessions = applySettings?.sessionsPerClass ?? 2;
      const sessionsPerClass = getCourseSessionsPerClass(rest, fallbackSessions); // 강좌별 차시 수(1~4차시 등 자동 감지)
      const courseDays = (rest.classDays && rest.classDays.length > 0) ? rest.classDays : (applySettings?.allowedDays || ['월']);
      const totalOperatingDays = countOperatingDays(startDate, endDate, courseDays, holidayDates); // 운영 기간 내 총 수업 일수 (휴업일 제외)
      const totalSessions = sessionsPerClass * totalOperatingDays; // 총 차시 수
      const sessionCount = totalSessions || 1;

      // 마스터 설정 기반 수강료 자동 계산 (무료 강좌이거나 학교예산인 경우 0원)
      const calculatedTuition = (rest.isFree || tuitionTypeMaster === '학교예산')
        ? 0
        : tuitionPerSessionMaster * sessionCount;

      // 마스터 설정 기반 강사료 자동 계산 (차시당 or 정액제)
      const calculatedTeacherFee = teacherFeeTypeMaster === '정액제'
        ? teacherFeeMaster
        : teacherFeeMaster * sessionCount;

      return {
        ...rest,
        id: `c_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        year: rest.year || currentYear,
        semester: rest.semester || currentSemester,
        period: rest.period || operatingPeriod,
        // 수강료: 엑셀에 직접 입력값이 있으면 우선, 없으면 운영기간 기반 자동 계산
        tuition: (rest.tuition !== undefined && rest.tuition > 0) ? rest.tuition : calculatedTuition,
        tuitionCurrency: tuitionCurrencyMaster,
        tuitionPerSession: tuitionPerSessionMaster,
        sessionsPerClass,
        totalOperatingDays,
        sessionCount,
        // 강사료 마스터 설정 저장
        teacherFeePerSession: teacherFeeMaster,
        teacherFeeTotal: calculatedTeacherFee,
        teacherFeeCurrency: teacherFeeCurrencyMaster,
        teacherFeeType: teacherFeeTypeMaster,
      };
    });

    const res = await saveAfterschoolCoursesBatch(coursesToSave);
    setIsSavingBatch(false);

    if (res.success) {
      alert(t('c.afterschool.teacher.AdminPanel.45', { length: coursesToSave.length }));
      setCourses(prev => {
        const map = new Map<string, Course>();
        prev.forEach(c => map.set(c.id, c));
        coursesToSave.forEach(c => map.set(c.id, c));
        return Array.from(map.values()).sort((a, b) => (a.id || '').localeCompare(b.id || ''));
      });
      setTab('courses');
    } else {
      alert(t('c.afterschool.teacher.AdminPanel.46', { error: res.error }));
    }
  };

  const [newClassroomName, setNewClassroomName] = useState('');
  const [newClassroomCap, setNewClassroomCap] = useState('30');
  const [newClassroomSimul, setNewClassroomSimul] = useState('1');
  const [isKisappSubmitting, setIsKisappSubmitting] = useState(false);
  const [isKisappDone, setIsKisappDone] = useState(false);
  // 화폐 단위는 마스터 설정에서 실시간 연동
  const currency = (teacherApplySettings?.tuitionCurrency || 'KRW') as 'KRW' | 'VND' | 'USD';
  const setCurrency = (_: any) => {}; // no-op (마스터 설정에서 제어)
  const [isPlanDrafted, setIsPlanDrafted] = useState(false);
  const [isPlanSubmitting, setIsPlanSubmitting] = useState(false);
  const [isResultDrafted, setIsResultDrafted] = useState(false);
  const [isResultSubmitting, setIsResultSubmitting] = useState(false);
  const [isBatchApplyingTuition, setIsBatchApplyingTuition] = useState(false);

  // ─── 수강료 일괄 자동 적용 핸들러 ───────────────────────────────────
  const handleBatchApplyTuition = async () => {
    const opStart = teacherApplySettings?.operatingStartDate || '';
    const opEnd = teacherApplySettings?.operatingEndDate || '';
    const sessionsPerClass = teacherApplySettings?.sessionsPerClass ?? 2;
    const tuitionPerSession = teacherApplySettings?.tuitionPerSession ?? 0;
    const tuitionType = teacherApplySettings?.tuitionType || '수익자부담';
    const allowedDays = teacherApplySettings?.allowedDays || ['월'];

    if (!opStart || !opEnd) {
      alert(t('c.afterschool.teacher.AdminPanel.47'));
      return;
    }

    const targetCourses = courses.filter(c => c.status !== 'CANCELLED');
    if (targetCourses.length === 0) {
      alert(t('c.afterschool.teacher.AdminPanel.48'));
      return;
    }

    const fallbackSessions = teacherApplySettings?.sessionsPerClass ?? 2;
    // 미리보기: 강좌별 감산된 수강료 표시
    const previewLines = targetCourses.slice(0, 5).map(c => {
      const courseDays = (c.classDays && c.classDays.length > 0) ? c.classDays : allowedDays;
      const totalDays = countOperatingDays(opStart, opEnd, courseDays, holidayDates);
      const courseSessions = getCourseSessionsPerClass(c, fallbackSessions);
      const totalSessions = courseSessions * totalDays;
      const newTuition = (c.isFree || tuitionType === '학교예산') ? 0 : tuitionPerSession * totalSessions;
      return `• ${c.title}: ${c.isFree ? t('c.afterschool.teacher.CourseManagement.55') : newTuition.toLocaleString() + ' ' + currency} (${courseSessions}차시 × ${totalDays}일)`;
    });
    const moreText = targetCourses.length > 5 ? t('c.afterschool.teacher.AdminPanel.49', { v: targetCourses.length - 5 }) : '';

    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.327', { length: targetCourses.length, tuitionPerSession: tuitionPerSession.toLocaleString(), previewLines: previewLines.join('\n'), moreText }))) {
      return;
    }

    setIsBatchApplyingTuition(true);
    try {
      const updatedCourses = targetCourses.map(c => {
        const courseDays = (c.classDays && c.classDays.length > 0) ? c.classDays : allowedDays;
        const totalDays = countOperatingDays(opStart, opEnd, courseDays, holidayDates);
        const courseSessions = getCourseSessionsPerClass(c, fallbackSessions); // 개별 강좌 차시 수 판별 (예: 1~4차시 -> 4)
        const totalSessions = courseSessions * totalDays;
        const newTuition = (c.isFree || tuitionType === '학교예산') ? 0 : tuitionPerSession * totalSessions;
        return { ...c, tuition: newTuition, sessionsPerClass: courseSessions, totalOperatingDays: totalDays, sessionCount: totalSessions };
      });

      // Firestore 일괄 저장
      await saveAfterschoolCoursesBatch(updatedCourses);

      // 로컈 상태 업데이트
      setCourses(prev => prev.map(c => {
        const updated = updatedCourses.find(u => u.id === c.id);
        return updated || c;
      }));

      alert(t('c.afterschool.teacher.AdminPanel.51', { length: updatedCourses.length }));
    } catch (e: any) {
      alert(t('c.afterschool.teacher.AdminPanel.52', { message: e.message }));
    } finally {
      setIsBatchApplyingTuition(false);
    }
  };

  // 교시 관리용 입력 상태
  const [newPeriodName, setNewPeriodName] = useState('');
  const [newPeriodStart, setNewPeriodStart] = useState('13:00');
  const [newPeriodEnd, setNewPeriodEnd] = useState('13:40');
  const [newPeriodType, setNewPeriodType] = useState<'SEMESTER' | 'VACATION'>('SEMESTER');

  const handleAddPeriod = () => {
    if (!newPeriodName.trim()) return;
    const newPeriod: SessionPeriod = {
      id: `p_${Date.now()}`,
      name: newPeriodName.trim(),
      startTime: newPeriodStart,
      endTime: newPeriodEnd,
      type: newPeriodType,
    };
    setPeriods((prev) => {
      const updated = [...prev, newPeriod];
      return updated.sort((a, b) => a.startTime.localeCompare(b.startTime));
    });
    setNewPeriodName('');
  };

  const handleDeletePeriod = (id: string) => {
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.53'))) return;
    setPeriods((prev) => prev.filter((p) => p.id !== id));
  };

  const handleDeleteCourse = (courseId: string) => {
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.54'))) return;
    setCourses((prev) => prev.filter((c) => c.id !== courseId));
    deleteAfterschoolCourse(courseId).catch(e => {
      console.error("[AdminPanel] Failed to delete course from Firestore:", e);
    });
  };

  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [visibleInstructorCount, setVisibleInstructorCount] = useState<number>(2);

  const handleStartEditCourse = (course: Course) => {
    let initialCount = 2;
    if (course.instructor6) initialCount = 6;
    else if (course.instructor5) initialCount = 5;
    else if (course.instructor4) initialCount = 4;
    else if (course.instructor3) initialCount = 3;
    setVisibleInstructorCount(initialCount);
    setEditingCourse(course);
  };

  const handleSaveCourseEdit = () => {
    if (!editingCourse) return;
    setCourses((prev) =>
      prev.map((c) => (c.id === editingCourse.id ? editingCourse : c))
    );
    updateAfterschoolCourse(editingCourse.id, editingCourse).catch(e => {
      console.error("[AdminPanel] Failed to save course edit in Firestore:", e);
    });
    setEditingCourse(null);
    setVisibleInstructorCount(2);
  };

  const pendingDocs = approvalDocs.filter((d) => d.status === 'PENDING');

  // 강좌 승인 (PENDING → OPEN)
  const handleApproveCourse = (courseId: string) => {
    setCourses((prev) => prev.map((c) => c.id === courseId ? { ...c, status: 'OPEN' } : c));
    updateAfterschoolCourse(courseId, { status: 'OPEN' }).catch(e => {
      console.error("[AdminPanel] Failed to approve course:", e);
    });
  };

  // 강좌 폐강 (→ CANCELLED)
  const handleCancelCourse = (courseId: string) => {
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.55'))) return;
    setCourses((prev) => prev.map((c) => c.id === courseId ? { ...c, status: 'CANCELLED' } : c));
    updateAfterschoolCourse(courseId, { status: 'CANCELLED' }).catch(e => {
      console.error("[AdminPanel] Failed to cancel course:", e);
    });
  };

  // 강좌 승인 취소 (OPEN → PENDING)
  const handleRevertToPending = (courseId: string) => {
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.56'))) return;
    setCourses((prev) => prev.map((c) => c.id === courseId ? { ...c, status: 'PENDING' } : c));
    updateAfterschoolCourse(courseId, { status: 'PENDING' }).catch(e => {
      console.error("[AdminPanel] Failed to revert course to pending:", e);
    });
  };

  // 폐강 강좌 복구 (CANCELLED → OPEN)
  const handleRestoreCourse = (courseId: string) => {
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.57'))) return;
    setCourses((prev) => prev.map((c) => c.id === courseId ? { ...c, status: 'OPEN' } : c));
    updateAfterschoolCourse(courseId, { status: 'OPEN' }).catch(e => {
      console.error("[AdminPanel] Failed to restore course:", e);
    });
  };

  // 강좌 일괄 선택 및 필터 상태
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'OPEN' | 'CANCELLED'>('ALL');
  const [dayFilter, setDayFilter] = useState<string>('ALL');
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');

  // 일괄 독촉 메세지 전송 상태
  const [isBatchReminderOpen, setIsBatchReminderOpen] = useState<boolean>(false);
  const [isBatchSending, setIsBatchSending] = useState<boolean>(false);
  type BatchReminderItem = { courseId: string; courseTitle: string; instructorName: string; missingDocs: string[]; };
  const [batchReminderItems, setBatchReminderItems] = useState<BatchReminderItem[]>([]);
  const [checkedReminderIds, setCheckedReminderIds] = useState<Set<string>>(new Set());

  const uniqueCourses = Array.from(new Map(courses.map(c => [c.id, c])).values());

  const filteredCourses = uniqueCourses.filter((c) => {
    // 1. 상태 필터 (전체 / 대기 / 승인운영 / 폐강)
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;

    // 2. 요일 필터 (월, 화, 수, 목, 금, 토)
    if (dayFilter !== 'ALL') {
      const inDaysArray = (Array.isArray(c.classDays) && c.classDays.includes(dayFilter)) || (Array.isArray(c.days) && c.days.includes(dayFilter));
      const inTitle = typeof c.title === 'string' && (c.title.includes(`(${dayFilter})`) || c.title.includes(dayFilter));
      const inSchedule = typeof c.schedule === 'string' && c.schedule.includes(dayFilter);
      if (!inDaysArray && !inTitle && !inSchedule) return false;
    }

    // 3. 강좌 검색 필터 (엔터 입력 후 적용된 검색어)
    if (appliedSearch) {
      const q = appliedSearch.toLowerCase();
      const titleMatch = c.title?.toLowerCase().includes(q);
      const instructors = [c.instructorName, c.instructor2, c.instructor3, c.instructor4, c.instructor5, c.instructor6]
        .filter(Boolean)
        .map(n => String(n).toLowerCase());
      const teacherMatch = instructors.some(name => name.includes(q));
      const roomMatch = c.classroom?.toLowerCase().includes(q);
      if (!titleMatch && !teacherMatch && !roomMatch) return false;
    }

    return true;
  });

  const handleToggleSelectAllCourses = () => {
    const visibleIds = filteredCourses.map((c) => c.id);
    const allVisibleSelected = visibleIds.every((id) => selectedCourseIds.includes(id));

    if (allVisibleSelected) {
      setSelectedCourseIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedCourseIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleToggleSelectCourse = (id: string) => {
    setSelectedCourseIds((prev) =>
      prev.includes(id) ? prev.filter((cId) => cId !== id) : [...prev, id]
    );
  };

  // 강좌 일괄 승인 (OPEN)
  const handleBatchApproveCourses = async () => {
    if (selectedCourseIds.length === 0) {
      alert(t('c.afterschool.teacher.AdminPanel.58'));
      return;
    }
    const targetCourses = courses.filter((c) => selectedCourseIds.includes(c.id));
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.59', { length: targetCourses.length }))) {
      return;
    }

    setCourses((prev) =>
      prev.map((c) => (selectedCourseIds.includes(c.id) ? { ...c, status: 'OPEN' } : c))
    );

    try {
      await Promise.all(selectedCourseIds.map((id) => updateAfterschoolCourse(id, { status: 'OPEN' })));
      alert(t('c.afterschool.teacher.AdminPanel.60', { length: targetCourses.length }));
    } catch (e) {
      console.error('[AdminPanel] Batch approve failed:', e);
      alert(t('c.afterschool.teacher.AdminPanel.61'));
    }
  };

  // 강좌 일괄 승인 취소 (PENDING)
  const handleBatchRevertCourses = async () => {
    if (selectedCourseIds.length === 0) {
      alert(t('c.afterschool.teacher.AdminPanel.62'));
      return;
    }
    const targetCourses = courses.filter((c) => selectedCourseIds.includes(c.id));
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.63', { length: targetCourses.length }))) {
      return;
    }

    setCourses((prev) =>
      prev.map((c) => (selectedCourseIds.includes(c.id) ? { ...c, status: 'PENDING' } : c))
    );

    try {
      await Promise.all(selectedCourseIds.map((id) => updateAfterschoolCourse(id, { status: 'PENDING' })));
      alert(t('c.afterschool.teacher.AdminPanel.64', { length: targetCourses.length }));
    } catch (e) {
      console.error('[AdminPanel] Batch revert failed:', e);
      alert(t('c.afterschool.teacher.AdminPanel.65'));
    }
  };

  // 강좌 일괄 폐강 (CANCELLED)
  const handleBatchCancelCourses = async () => {
    if (selectedCourseIds.length === 0) {
      alert(t('c.afterschool.teacher.AdminPanel.66'));
      return;
    }
    const targetCourses = courses.filter((c) => selectedCourseIds.includes(c.id));
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.67', { length: targetCourses.length }))) {
      return;
    }

    setCourses((prev) =>
      prev.map((c) => (selectedCourseIds.includes(c.id) ? { ...c, status: 'CANCELLED' } : c))
    );

    try {
      await Promise.all(selectedCourseIds.map((id) => updateAfterschoolCourse(id, { status: 'CANCELLED' })));
      alert(t('c.afterschool.teacher.AdminPanel.68', { length: targetCourses.length }));
    } catch (e) {
      console.error('[AdminPanel] Batch cancel failed:', e);
      alert(t('c.afterschool.teacher.AdminPanel.69'));
    }
  };

  // 강좌 일괄 영구 삭제 (Permanent Delete)
  const handleBatchDeleteCourses = async () => {
    if (selectedCourseIds.length === 0) {
      alert(t('c.afterschool.teacher.AdminPanel.70'));
      return;
    }
    const targetCourses = courses.filter((c) => selectedCourseIds.includes(c.id));
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.71', { length: targetCourses.length }))) {
      return;
    }

    setCourses((prev) => prev.filter((c) => !selectedCourseIds.includes(c.id)));

    try {
      await Promise.all(selectedCourseIds.map((id) => deleteAfterschoolCourse(id)));
      setSelectedCourseIds([]);
      alert(t('c.afterschool.teacher.AdminPanel.72', { length: targetCourses.length }));
    } catch (e) {
      console.error('[AdminPanel] Batch delete failed:', e);
      alert(t('c.afterschool.teacher.AdminPanel.73'));
    }
  };

  // ─── 미제출 강좌 일괄 독촉 메세지 전송 ──────────────────────────────────────
  const handleOpenBatchReminder = () => {
    // 승인된(OPEN) 강좌만 대상으로 미제출 서류 계산
    const items: BatchReminderItem[] = courses
      .filter((c) => c.status === 'OPEN')
      .map((c) => {
        const cMaterialRequests = materialRequests.filter((r) => r.courseId === c.id);
        const hasProof = expenseProofs.some((p) => p.courseId === c.id && p.status !== 'REJECTED');
        const courseApprovalDoc = (approvalDocs || []).find((d) => d.courseId === c.id);
        const hasAttendance = Boolean(courseApprovalDoc) || (approvalDocs || []).some(
          (d) => d.courseId === c.id && ((d as any).title?.includes('출석부') || (d as any).type === 'ATTENDANCE' || (d as any).docType === 'ATTENDANCE' || (d as any).type === 'ATTENDANCE_AND_WORK')
        );
        const hasWorkRegister = Boolean(courseApprovalDoc) || (approvalDocs || []).some(
          (d) => d.courseId === c.id && ((d as any).title?.includes('출근부') || (d as any).type === 'TEACHER_ATTENDANCE' || (d as any).docType === 'TEACHER_ATTENDANCE' || (d as any).type === 'ATTENDANCE_AND_WORK')
        );

        const isMaterialNotRequested = cMaterialRequests.length === 0;
        const isMaterialProofMissing = !isMaterialNotRequested && !hasProof;

        const missingDocs: string[] = [];
        if (isMaterialProofMissing) missingDocs.push('준비물 지출증빙');
        if (!hasAttendance) missingDocs.push('출석부');
        if (!hasWorkRegister) missingDocs.push('출근부');

        return {
          courseId: c.id,
          courseTitle: c.title,
          instructorName: c.instructorName || '강사',
          missingDocs,
        };
      })
      .filter((item) => item.missingDocs.length > 0);

    setBatchReminderItems(items);
    // 기본: 전체 선택
    setCheckedReminderIds(new Set(items.map((i) => i.courseId)));
    setIsBatchReminderOpen(true);
  };

  const handleBatchSendReminders = async () => {
    const targetItems = batchReminderItems.filter((item) => checkedReminderIds.has(item.courseId));
    if (targetItems.length === 0) {
      alert(t('c.afterschool.teacher.AdminPanel.75'));
      return;
    }
    setIsBatchSending(true);
    try {
      const results = await Promise.allSettled(
        targetItems.map((item) =>
          sendSubmissionReminder({
            id: `rem_${Date.now()}_${item.courseId}_${Math.random().toString(36).slice(2, 5)}`,
            courseId: item.courseId,
            courseTitle: item.courseTitle,
            instructorName: item.instructorName,
            missingDocs: item.missingDocs,
            message: `[${item.courseTitle}] 강좌의 미제출 서류(${item.missingDocs.join(', ')})가 있습니다. 가급적 기한 내에 제출해 주시기 바랍니다.`,
            createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
          })
        )
      );
      const succeeded = results.filter((r) => r.status === 'fulfilled' && (r.value as any).success).length;
      const failed = results.length - succeeded;
      setIsBatchReminderOpen(false);
      alert(
        t('c.afterschool.teacher.AdminPanel.77', { length: targetItems.length }) +
          (failed > 0 ? t('c.afterschool.teacher.AdminPanel.78', { failed }) : '')
      );
    } catch (e) {
      alert(t('c.afterschool.teacher.AdminPanel.79'));
    } finally {
      setIsBatchSending(false);
    }
  };

  // 교실 추가
  const handleAddClassroom = async () => {
    if (!newClassroomName.trim()) return;
    const newRoom: Classroom = {
      id: `rm_${Date.now()}`,
      name: newClassroomName.trim(),
      capacity: parseInt(newClassroomCap) || 30,
      maxSimultaneousCourses: parseInt(newClassroomSimul) || 1,
    };
    setClassrooms((prev) => [...prev, newRoom]);
    setNewClassroomName('');
    setNewClassroomCap('30');
    setNewClassroomSimul('1');
    // Firestore 영구 저장
    const res = await addAfterschoolClassroom(newRoom);
    if (!res.success) {
      alert(t('c.afterschool.teacher.AdminPanel.80', { error: res.error }));
    }
  };

  // 엑셀 일괄 파일 업로드 처리
  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const parsed = await parseClassroomExcel(file);
      if (parsed.length === 0) {
        alert(t('c.afterschool.teacher.AdminPanel.81'));
        return;
      }

      const importedClassrooms: Classroom[] = parsed.map((item, idx) => ({
        id: `rm_xlsx_${Date.now()}_${idx}`,
        name: item.name || '',
        capacity: item.capacity || 30,
        maxSimultaneousCourses: item.maxSimultaneousCourses || 1,
      }));

      // 기존 장소 이름과 비교해서 중복 제거 후 병합
      let newOnes: Classroom[] = [];
      setClassrooms((prev) => {
        const existingNames = new Set(prev.map(r => r.name));
        newOnes = importedClassrooms.filter(r => !existingNames.has(r.name));
        return [...prev, ...newOnes];
      });

      // Firestore 일괄 저장
      if (newOnes.length > 0) {
        const res = await saveAfterschoolClassroomsBatch(newOnes);
        if (!res.success) {
          alert(t('c.afterschool.teacher.AdminPanel.82', { error: res.error }));
        }
      }

      alert(t('c.afterschool.teacher.AdminPanel.330', { length: importedClassrooms.length, v: importedClassrooms.length - newOnes.length }));
      e.target.value = '';
    } catch (err) {
      console.error(err);
      alert(t('c.afterschool.teacher.AdminPanel.84'));
    }
  };

  // 교실 삭제
  const handleDeleteClassroom = async (id: string) => {
    setClassrooms((prev) => prev.filter((r) => r.id !== id));
    // Firestore에서도 삭제
    const res = await deleteAfterschoolClassroom(id);
    if (!res.success) {
      alert(t('c.afterschool.teacher.AdminPanel.85', { error: res.error }));
    }
  };

  // 방과후학교 운영 계획 일괄 기안 상신 (학기초 1회)
  const handlePlanDraftSubmit = () => {
    const openCourses = courses.filter(c => c.status === 'OPEN');
    if (openCourses.length === 0) {
      alert(t('c.afterschool.teacher.AdminPanel.331'));
      return;
    }
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.332', { length: openCourses.length }))) {
      return;
    }
    router.push('/new?afterschoolMode=plan');
  };

  // 방과후학교 운영 결과 일괄 기안 상신 (학기말 1회)
  const handleResultDraftSubmit = () => {
    const activeCourses = courses.filter(c => c.status === 'OPEN' || c.status === 'CLOSED');
    const totalStudents = activeCourses.reduce((sum, c) => sum + c.currentStudents, 0);
    if (!window.confirm(t('c.afterschool.teacher.AdminPanel.333', { length: activeCourses.length, totalStudents }))) {
      return;
    }
    router.push('/new?afterschoolMode=result');
  };

  const tabs: { key: AdminTab; icon: React.ReactNode; label: string; shortLabel: string; badge?: number }[] = [
    { key: 'courses', icon: <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />, label: t('afterschool.admin.tab_courses') || '강좌 현황 & 승인', shortLabel: t('afterschool.admin.tab_courses_short') || '강좌' },
    { key: 'batchCreate', icon: <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />, label: t('afterschool.admin.tab_batch') || '강좌 일괄 개설', shortLabel: t('afterschool.admin.tab_batch_short') || '일괄개설' },
    { key: 'students', icon: <UserPlus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />, label: t('afterschool.admin.tab_students') || '수강생 관리', shortLabel: t('afterschool.admin.tab_students_short') || '수강생' },
    { key: 'classrooms', icon: <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />, label: t('afterschool.admin.tab_classrooms') || '교실 관리', shortLabel: t('afterschool.admin.tab_classrooms_short') || '교실' },
    { key: 'teachers', icon: <GraduationCap className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />, label: t('afterschool.admin.tab_teachers') || '강사 관리', shortLabel: t('afterschool.admin.tab_teachers_short') || '강사' },
    { key: 'approval', icon: <ClipboardList className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />, label: t('afterschool.admin.tab_approval') || '전자결재 일괄 기안', shortLabel: t('afterschool.admin.tab_approval_short') || '전자결재' },
  ];

  return (
    <div className="w-full h-full max-h-full bg-white flex flex-col rounded-xl overflow-hidden border border-slate-200 min-w-0 min-h-0 flex-1">
        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-white shrink-0 w-full min-w-0 overflow-x-auto no-scrollbar">
          {tabs.map((tItem) => (
            <button
              key={tItem.key}
              onClick={() => setTab(tItem.key)}
              className={`flex-1 min-w-0 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold border-b-2 transition flex items-center justify-center gap-1 relative px-1 sm:px-2 ${
                tab === tItem.key ? 'border-amber-500 text-amber-700 bg-amber-50/30' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tItem.icon}
              <span className="hidden sm:inline truncate">{tItem.label}</span>
              <span className="sm:hidden truncate text-[11px]">{tItem.shortLabel}</span>
              {tItem.badge ? (
                <span className="absolute top-0.5 right-0.5 sm:right-1 w-3.5 h-3.5 bg-rose-500 text-white rounded-full text-[8px] sm:text-[9px] font-black flex items-center justify-center">
                  {tItem.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {/* Panel Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain overflow-x-hidden p-1.5 sm:p-2.5 pb-36 sm:pb-8 space-y-1.5 sm:space-y-2 min-w-0 w-full">

          {/* ===== 방과후학교 운영 단계 마스터 설정 카드 (접기/펼치기 기능 지원) ===== */}
          <div className="bg-white p-2 sm:p-3 rounded-xl border border-blue-200 shadow-2xs space-y-1.5 sm:space-y-2 transition-all min-w-0">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2 border-b border-slate-100 pb-1.5 sm:pb-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="bg-blue-100 text-blue-800 text-[10px] sm:text-xs px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-md font-bold flex items-center gap-1 shrink-0">
                    <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    {t('afterschool.admin.stage_control') || '단계 제어'}
                  </span>
                  <h3 className="text-xs sm:text-base font-bold text-slate-800 truncate">{t('afterschool.admin.stage_title') || '방과후 운영 단계'}</h3>
                </div>
                {!isStageControlFolded && (
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-1 hidden sm:block">
                    {t('c.afterschool.teacher.AdminPanel.334')}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                <span className={`px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold border shrink-0 ${
                  (teacherApplySettings as any)?.afterschoolStageStatus === 'OPERATING'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : (teacherApplySettings as any)?.afterschoolStageStatus === 'APPLYING'
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : (teacherApplySettings as any)?.afterschoolStageStatus === 'CLOSED'
                    ? 'bg-slate-100 text-slate-700 border-slate-300'
                    : 'bg-blue-50 text-blue-700 border-blue-300'
                }`}>
                  {
                    (teacherApplySettings as any)?.afterschoolStageStatus === 'OPERATING' ? (t('afterschool.admin.stage_operating') || '운영 중') :
                    (teacherApplySettings as any)?.afterschoolStageStatus === 'APPLYING' ? (t('afterschool.admin.stage_applying') || '수강 신청') :
                    (teacherApplySettings as any)?.afterschoolStageStatus === 'CLOSED' ? (t('afterschool.admin.stage_closed') || '종료') : (t('afterschool.admin.stage_recruiting') || '강사 모집')
                  }
                </span>

                {/* 접기 / 펼치기 버튼 */}
                <button
                  type="button"
                  onClick={() => setIsStageControlFolded((prev) => !prev)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] sm:text-xs font-bold px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-300 flex items-center gap-1 transition shadow-2xs cursor-pointer shrink-0"
                  title={isStageControlFolded ? t('c.afterschool.teacher.AdminPanel.90') : t('c.afterschool.teacher.AdminPanel.91')}
                >
                  {isStageControlFolded ? (
                    <>
                      <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-600" />
                      <span className="hidden sm:inline">{t('c.afterschool.teacher.AdminPanel.92')}</span>
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-600" />
                      <span className="hidden sm:inline">{t('c.teacher.homeroom.seating.SeatingPraiseWidget.5')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 단계 전환 처리 중 표시 */}
            {stageBusy && (
              <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs sm:text-sm font-bold text-blue-800" role="status" aria-live="polite">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{stageBusy}</span>
                <span className="ml-auto text-[11px] font-medium text-blue-600 hidden sm:inline">{t('c.afterschool.teacher.AdminPanel.93')}</span>
              </div>
            )}

            {/* 5단계 상태 전환 버튼 그룹 (접힘 상태가 아닐 때 표출) */}
            {!isStageControlFolded && (
              <div className="grid grid-cols-5 gap-1 sm:gap-2 animate-in fade-in duration-200">
                <button
                  type="button"
                  onClick={() => handleUpdateStageStatus('RECRUITING')}
                  disabled={!!stageBusy}
                  className={`p-1 sm:p-2.5 md:p-3 rounded-lg sm:rounded-xl border text-center sm:text-left transition flex flex-col justify-center sm:justify-between min-w-0 ${
                    ((teacherApplySettings as any)?.afterschoolStageStatus || 'RECRUITING') === 'RECRUITING'
                      ? 'bg-blue-50 border-2 border-blue-600 ring-1 sm:ring-2 ring-blue-100 text-blue-900 font-bold'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-center sm:justify-between text-xs mb-0 sm:mb-1 min-w-0">
                    <span className="sm:hidden text-[10px] font-bold truncate">{t('c.afterschool.teacher.AdminPanel.94')}</span>
                    <span className="hidden sm:inline truncate text-[11px] sm:text-xs">{t('afterschool.admin.stage_recruiting') || '강사 모집 중'}</span>
                    {((teacherApplySettings as any)?.afterschoolStageStatus || 'RECRUITING') === 'RECRUITING' && <CheckCircle2 className="w-3 h-3 sm:w-4 sm:h-4 text-blue-600 shrink-0 ml-0.5 hidden sm:block" />}
                  </div>
                  <p className="text-[9px] sm:text-[10px] text-slate-500 truncate hidden sm:block">{t('c.afterschool.teacher.AdminPanel.95')}</p>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateStageStatus('APPLYING')}
                  disabled={!!stageBusy}
                  className={`p-1 sm:p-2.5 md:p-3 rounded-lg sm:rounded-xl border text-center sm:text-left transition flex flex-col justify-center sm:justify-between min-w-0 ${
                    (teacherApplySettings as any)?.afterschoolStageStatus === 'APPLYING'
                      ? 'bg-amber-50 border-2 border-amber-600 ring-1 sm:ring-2 ring-amber-100 text-amber-900 font-bold'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-center sm:justify-between text-xs mb-0 sm:mb-1 min-w-0">
                    <span className="sm:hidden text-[10px] font-bold truncate">{t('afterschool.btn_apply_short')}</span>
                    <span className="hidden sm:inline truncate text-[11px] sm:text-xs">{t('afterschool.admin.stage_applying') || '수강 신청 중'}</span>
                    {(teacherApplySettings as any)?.afterschoolStageStatus === 'APPLYING' && <CheckCircle2 className="w-3 h-3 sm:w-4 sm:h-4 text-amber-600 shrink-0 ml-0.5 hidden sm:block" />}
                  </div>
                  <p className="text-[9px] sm:text-[10px] text-slate-500 truncate hidden sm:block">{t('c.afterschool.teacher.AdminPanel.96')}</p>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateStageStatus('CONFIRMED')}
                  disabled={!!stageBusy}
                  className={`p-1 sm:p-2.5 md:p-3 rounded-lg sm:rounded-xl border text-center sm:text-left transition flex flex-col justify-center sm:justify-between min-w-0 ${
                    (teacherApplySettings as any)?.afterschoolStageStatus === 'CONFIRMED'
                      ? 'bg-violet-50 border-2 border-violet-600 ring-1 sm:ring-2 ring-violet-100 text-violet-900 font-bold'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-center sm:justify-between text-xs mb-0 sm:mb-1 min-w-0">
                    <span className="sm:hidden text-[10px] text-violet-800 font-bold truncate">{t('c.afterschool.teacher.AdminPanel.97')}</span>
                    <span className="hidden sm:inline text-violet-800 font-extrabold truncate text-[11px] sm:text-xs">{t('afterschool.admin.stage_confirmed') || '수강신청 완료'}</span>
                    {(teacherApplySettings as any)?.afterschoolStageStatus === 'CONFIRMED' && <CheckCircle2 className="w-3 h-3 sm:w-4 sm:h-4 text-violet-600 shrink-0 ml-0.5 hidden sm:block" />}
                  </div>
                  <p className="text-[9px] sm:text-[10px] text-violet-600 font-medium truncate hidden sm:block">{t('c.afterschool.teacher.AdminPanel.98')}</p>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateStageStatus('OPERATING')}
                  disabled={!!stageBusy}
                  className={`p-1 sm:p-2.5 md:p-3 rounded-lg sm:rounded-xl border text-center sm:text-left transition flex flex-col justify-center sm:justify-between min-w-0 ${
                    (teacherApplySettings as any)?.afterschoolStageStatus === 'OPERATING'
                      ? 'bg-emerald-50 border-2 border-emerald-600 ring-1 sm:ring-2 ring-emerald-100 text-emerald-900 shadow-sm font-bold'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-center sm:justify-between text-xs mb-0 sm:mb-1 min-w-0">
                    <span className="sm:hidden text-[10px] text-emerald-700 font-bold truncate">{t('teacher_afterschool.status_operating')}</span>
                    <span className="hidden sm:inline text-emerald-700 font-extrabold truncate text-[11px] sm:text-xs">{t('afterschool.admin.stage_operating') || '방과후 운영 중'}</span>
                    {(teacherApplySettings as any)?.afterschoolStageStatus === 'OPERATING' && <CheckCircle2 className="w-3 h-3 sm:w-4 sm:h-4 text-emerald-600 shrink-0 ml-0.5 hidden sm:block" />}
                  </div>
                  <p className="text-[9px] sm:text-[10px] text-emerald-600 font-medium truncate hidden sm:block">{t('c.afterschool.teacher.AdminPanel.99')}</p>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateStageStatus('CLOSED')}
                  disabled={!!stageBusy}
                  className={`p-1 sm:p-2.5 md:p-3 rounded-lg sm:rounded-xl border text-center sm:text-left transition flex flex-col justify-center sm:justify-between min-w-0 ${
                    (teacherApplySettings as any)?.afterschoolStageStatus === 'CLOSED'
                      ? 'bg-slate-200 border-2 border-slate-600 ring-1 sm:ring-2 ring-slate-200 text-slate-900 font-bold'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-center sm:justify-between text-xs mb-0 sm:mb-1 min-w-0">
                    <span className="sm:hidden text-[10px] font-bold truncate">{t('teacher_afterschool.status_closed')}</span>
                    <span className="hidden sm:inline truncate text-[11px] sm:text-xs">{t('afterschool.admin.stage_closed') || '운영 종료'}</span>
                    {(teacherApplySettings as any)?.afterschoolStageStatus === 'CLOSED' && <CheckCircle2 className="w-3 h-3 sm:w-4 sm:h-4 text-slate-600 shrink-0 ml-0.5 hidden sm:block" />}
                  </div>
                  <p className="text-[9px] sm:text-[10px] text-slate-500 truncate hidden sm:block">{t('c.afterschool.teacher.AdminPanel.100')}</p>
                </button>
              </div>
            )}
          </div>

          {/* Tab: 강좌 현황 & 승인 */}
          {tab === 'courses' && (
            <div className="space-y-3 text-left">
              <p className="text-xs text-slate-500">{t('c.afterschool.teacher.AdminPanel.335')}</p>

              {/* 수강료 일괄 자동 적용 배너 */}
              <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded-xl p-2.5 sm:p-3.5 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 min-w-0">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-indigo-800 flex items-center gap-1.5 truncate">
                    <DollarSign className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    {t('afterschool.admin.tuition_batch_title')}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-indigo-600 mt-0.5 break-all">
                    {t('c.afterschool.teacher.AdminPanel.102')}{' '} <b>{t('c.afterschool.teacher.AdminPanel.103', { v: teacherApplySettings?.sessionsPerClass ?? 2 })}</b> × <b>{t('c.afterschool.teacher.AdminPanel.104')}</b> × <b>{(teacherApplySettings?.tuitionPerSession ?? 0).toLocaleString()} {currency}</b>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBatchApplyTuition}
                  disabled={isBatchApplyingTuition}
                  className="w-full sm:w-auto shrink-0 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50"
                >
                  <DollarSign className="w-3.5 h-3.5 shrink-0" />
                  <span>{isBatchApplyingTuition ? t('c.afterschool.teacher.AdminPanel.105') : t('afterschool.admin.tuition_batch_btn')}</span>
                </button>
              </div>

              {/* 필터 및 일괄 선택 툴바 */}
              <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-2 bg-slate-100/90 p-2 sm:p-3 rounded-xl border border-slate-200/80 min-w-0">
                {/* 좌측: 상태 필터 버튼 그룹 + 요일 필터 드롭다운 + 검색창 */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                  {/* 상태 필터 버튼 그룹 */}
                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 sm:gap-1.5 text-xs font-semibold shrink-0">
                    <button
                      type="button"
                      onClick={() => setStatusFilter('ALL')}
                      className={`px-2 py-1 rounded-lg text-xs transition-colors truncate text-center ${
                        statusFilter === 'ALL' ? 'bg-slate-800 text-white font-bold shadow-xs' : 'bg-white text-slate-600 border hover:bg-slate-50'
                      }`}
                    >
                      {t('afterschool.admin.filter_all') || '전체'} ({courses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('PENDING')}
                      className={`px-2 py-1 rounded-lg text-xs transition-colors truncate text-center ${
                        statusFilter === 'PENDING' ? 'bg-amber-600 text-white font-bold shadow-xs' : 'bg-white text-amber-800 border border-amber-200 hover:bg-amber-50'
                      }`}
                    >
                      {t('afterschool.admin.filter_pending') || '대기'} ({courses.filter(c => c.status === 'PENDING').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('OPEN')}
                      className={`px-2 py-1 rounded-lg text-xs transition-colors truncate text-center ${
                        statusFilter === 'OPEN' ? 'bg-emerald-600 text-white font-bold shadow-xs' : 'bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-50'
                      }`}
                    >
                      {t('afterschool.admin.filter_open') || '승인/운영'} ({courses.filter(c => c.status === 'OPEN').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('CANCELLED')}
                      className={`px-2 py-1 rounded-lg text-xs transition-colors truncate text-center ${
                        statusFilter === 'CANCELLED' ? 'bg-slate-600 text-white font-bold shadow-xs' : 'bg-white text-slate-600 border hover:bg-slate-50'
                      }`}
                    >
                      {t('afterschool.admin.filter_cancelled') || '폐강'} ({courses.filter(c => c.status === 'CANCELLED').length})
                    </button>
                  </div>

                  {/* 요일 필터 드롭다운 + 검색창 */}
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    {/* 요일 필터 드롭다운 */}
                    <Select value={dayFilter} onValueChange={setDayFilter}>
                      <SelectTrigger className="h-8 text-xs bg-white border-slate-200 font-bold px-2 rounded-lg shadow-2xs text-slate-700 min-w-[88px] max-w-[110px] shrink-0">
                        <SelectValue placeholder={t('select_day')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL" className="text-xs font-bold">{t('c.afterschool.teacher.AdminPanel.106')}</SelectItem>
                        <SelectItem value="월" className="text-xs font-semibold">{t('day.monday')}</SelectItem>
                        <SelectItem value="화" className="text-xs font-semibold">{t('day.tuesday')}</SelectItem>
                        <SelectItem value="수" className="text-xs font-semibold">{t('day.wednesday')}</SelectItem>
                        <SelectItem value="목" className="text-xs font-semibold">{t('day.thursday')}</SelectItem>
                        <SelectItem value="금" className="text-xs font-semibold">{t('day.friday')}</SelectItem>
                        <SelectItem value="토" className="text-xs font-semibold">{t('day.saturday')}</SelectItem>
                      </SelectContent>
                    </Select>

                    {/* 강좌 검색창 (Enter를 누른 후 검색 시작) */}
                    <div className="relative flex items-center flex-1 min-w-[140px] max-w-[260px]">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            setAppliedSearch(searchInput.trim());
                          }
                        }}
                        placeholder={t('c.afterschool.teacher.AdminPanel.107')}
                        className="h-8 pl-8 pr-7 text-xs bg-white border border-slate-200 rounded-lg shadow-2xs focus:outline-none focus:ring-1 focus:ring-indigo-500 w-full text-slate-800 placeholder:text-slate-400 font-medium"
                      />
                      {searchInput && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchInput('');
                            setAppliedSearch('');
                          }}
                          className="absolute right-2 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                          title={t('ui.search.clear')}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* 전체 선택 체크박스 + 강좌 목록 다운로드 */}
                <div className="flex items-center gap-2 w-full lg:w-auto justify-between lg:justify-end shrink-0 pt-1 lg:pt-0 border-t lg:border-t-0 border-slate-200/60">
                  <label htmlFor="select-all-courses-cb" className="flex items-center gap-1.5 sm:gap-2 text-xs font-bold text-slate-700 cursor-pointer bg-white px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition shadow-2xs select-none w-full sm:w-auto justify-center sm:justify-start">
                    <Checkbox
                      id="select-all-courses-cb"
                      checked={filteredCourses.length > 0 && filteredCourses.every(c => selectedCourseIds.includes(c.id))}
                      onCheckedChange={handleToggleSelectAllCourses}
                      className="h-3.5 w-3.5 sm:h-4 sm:w-4 data-[state=checked]:bg-amber-500 data-[state=checked]:border-amber-500"
                    />
                    <span className="text-xs">{t('afterschool.admin.select_all') || '전체 선택'} ({selectedCourseIds.length})</span>
                  </label>

                  {/* 강좌 목록 다운로드 버튼 */}
                  <button
                    type="button"
                    onClick={() => {
                      const targetCourses = filteredCourses.length > 0 ? filteredCourses : courses;
                      if (targetCourses.length === 0) return;
                      import('xlsx').then(XLSX => {
                        const headers = ['강좌명', '지도교사', '장소', '수업요일', '수업시간', '정원', '현재수강생', '수강료', '상태'];
                        const rows = targetCourses.map(c => {
                          const teacherNames = [c.instructorName, c.instructor2, c.instructor3, c.instructor4, c.instructor5, c.instructor6]
                            .filter(Boolean).join(', ');
                          const classDays = (c.classDays || []).join(', ');
                          const statusLabel =
                            c.status === 'OPEN' ? '승인/운영' :
                            c.status === 'PENDING' ? '개설대기' :
                            c.status === 'CLOSED' ? '마감' :
                            c.status === 'CANCELLED' ? '폐강' : c.status;
                          return [
                            c.title || '',
                            teacherNames,
                            c.classroom || '',
                            classDays,
                            c.classTime || '',
                            c.maxStudents ?? '',
                            c.currentStudents ?? '',
                            (c.tuition || 0).toLocaleString(),
                            statusLabel,
                          ];
                        });
                        const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
                        const wb = XLSX.utils.book_new();
                        XLSX.utils.book_append_sheet(wb, ws, '방과후강좌목록');
                        XLSX.writeFile(wb, `방과후강좌목록_${new Date().toISOString().split('T')[0]}.xlsx`);
                      });
                    }}
                    className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1.5 rounded-lg transition shadow-2xs shrink-0 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">{t('c.afterschool.teacher.AdminPanel.115')}</span>
                    <span className="sm:hidden">{t('c.afterschool.teacher.AdminPanel.116')}</span>
                  </button>
                </div>
              </div>

              {/* 필터 활성화 안내 배지 */}
              {(dayFilter !== 'ALL' || appliedSearch) && (
                <div className="flex items-center gap-2 text-xs bg-indigo-50/90 border border-indigo-200/80 text-indigo-900 px-3 py-1.5 rounded-xl shadow-2xs">
                  <Filter className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
                    <span className="font-semibold text-indigo-700">{t('c.afterschool.teacher.AdminPanel.117')}</span>
                    {dayFilter !== 'ALL' && (
                      <span className="bg-white px-2 py-0.5 rounded-md border border-indigo-200 text-indigo-800 font-bold shadow-2xs">
                        {t('c.afterschool.teacher.AdminPanel.118', { dayFilter })}
                      </span>
                    )}
                    {appliedSearch && (
                      <span className="bg-white px-2 py-0.5 rounded-md border border-indigo-200 text-indigo-800 font-bold shadow-2xs">
                        {t('c.afterschool.teacher.AdminPanel.119', { appliedSearch })}
                      </span>
                    )}
                    <span className="text-slate-500 font-normal">
                      {t('c.afterschool.teacher.AdminPanel.120')}{' '} <b className="text-indigo-700 font-extrabold">{filteredCourses.length}</b>{t('c.afterschool.teacher.AdminPanel.121')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDayFilter('ALL');
                      setSearchInput('');
                      setAppliedSearch('');
                    }}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-800 underline shrink-0 cursor-pointer"
                  >
                    {t('c.afterschool.teacher.AdminPanel.122')}
                  </button>
                </div>
              )}

              {/* ─── 미제출 서류 일괄 독촉 배너 + 패널 ─── */}
              {(() => {
                const missingCount = courses
                  .filter((c) => c.status === 'OPEN')
                  .filter((c) => {
                    const cMaterialRequests = materialRequests.filter((r) => r.courseId === c.id);
                    const hasProof = expenseProofs.some((p) => p.courseId === c.id && p.status !== 'REJECTED');
                    const courseApprovalDoc = (approvalDocs || []).find((d) => d.courseId === c.id);
                    const hasAttendance = Boolean(courseApprovalDoc) || (approvalDocs || []).some((d) => d.courseId === c.id && ((d as any).title?.includes('출석부') || (d as any).type === 'ATTENDANCE' || (d as any).docType === 'ATTENDANCE' || (d as any).type === 'ATTENDANCE_AND_WORK'));
                    const hasWorkRegister = Boolean(courseApprovalDoc) || (approvalDocs || []).some((d) => d.courseId === c.id && ((d as any).title?.includes('출근부') || (d as any).type === 'TEACHER_ATTENDANCE' || (d as any).docType === 'TEACHER_ATTENDANCE' || (d as any).type === 'ATTENDANCE_AND_WORK'));
                    const isMaterialProofMissing = cMaterialRequests.length > 0 && !hasProof;
                    return isMaterialProofMissing || !hasAttendance || !hasWorkRegister;
                  }).length;

                if (missingCount === 0 && !isBatchReminderOpen) return null;

                return (
                  <div className="space-y-2">
                    {/* 배너 */}
                    {!isBatchReminderOpen && missingCount > 0 && (
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-rose-50 border border-rose-200 rounded-xl p-3 gap-2.5">
                        <div className="flex items-center gap-2 text-xs flex-wrap min-w-0">
                          <Bell className="w-4 h-4 text-rose-600 shrink-0" />
                          <span className="font-bold text-rose-800 shrink-0">
                            {t('c.afterschool.teacher.AdminPanel.123', { missingCount })}
                          </span>
                          <span className="text-rose-600 text-xs">
                            {t('c.afterschool.teacher.AdminPanel.124')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleOpenBatchReminder}
                          className="shrink-0 w-full sm:w-auto bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer whitespace-nowrap"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          <span>{t('c.afterschool.teacher.AdminPanel.125')}</span>
                        </button>
                      </div>
                    )}

                    {/* 일괄 독촉 패널 */}
                    {isBatchReminderOpen && (
                      <div className="bg-slate-950 text-white rounded-xl border border-rose-400/40 shadow-lg overflow-hidden">
                        {/* 패널 헤더 */}
                        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Bell className="w-4 h-4 text-rose-400" />
                            <span className="font-bold text-sm text-white">{t('c.afterschool.teacher.AdminPanel.126')}</span>
                            <span className="bg-rose-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                              {t('c.afterschool.teacher.AdminPanel.127', { length: batchReminderItems.length })}
                            </span>
                            <span className="bg-amber-500 text-amber-950 text-[10px] font-black px-2 py-0.5 rounded-full">
                              {t('c.afterschool.teacher.AdminPanel.128', { size: checkedReminderIds.size })}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsBatchReminderOpen(false)}
                            className="text-slate-400 hover:text-white p-1 rounded transition cursor-pointer shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {/* 안내 배너 */}
                        <div className="px-4 py-2.5 bg-amber-900/40 border-b border-amber-700/40 text-[11px] text-amber-200">
                          {t('c.afterschool.teacher.AdminPanel.129')}{' '} <strong className="text-amber-100">{t('c.afterschool.teacher.AdminPanel.132')}</strong>{t('c.afterschool.teacher.AdminPanel.130')}{' '} <strong className="text-amber-100">{t('select_all')}</strong> {' '}{t('c.afterschool.teacher.AdminPanel.131')}
                        </div>

                        {/* 전체 선택/해제 */}
                        {batchReminderItems.length > 0 && (
                          <div className="px-4 py-2 border-b border-slate-800 flex items-center gap-2">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-300 cursor-pointer select-none hover:text-white transition">
                              <input
                                type="checkbox"
                                checked={checkedReminderIds.size === batchReminderItems.length}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setCheckedReminderIds(new Set(batchReminderItems.map((i) => i.courseId)));
                                  } else {
                                    setCheckedReminderIds(new Set());
                                  }
                                }}
                                className="w-4 h-4 accent-rose-500 cursor-pointer"
                              />
                              {t('c.afterschool.teacher.AdminPanel.133', { size: checkedReminderIds.size, length: batchReminderItems.length })}
                            </label>
                          </div>
                        )}

                        {/* 미제출 강좌 목록 (체크박스 포함) */}
                        {batchReminderItems.length === 0 ? (
                          <div className="py-8 text-center text-slate-400 text-xs">
                            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                            <p className="font-bold text-emerald-400">{t('c.afterschool.teacher.AdminPanel.134')}</p>
                            <p className="mt-1 text-slate-500">{t('c.afterschool.teacher.AdminPanel.135')}</p>
                          </div>
                        ) : (
                          <>
                            <div className="max-h-64 overflow-y-auto divide-y divide-slate-800">
                              {batchReminderItems.map((item, idx) => {
                                const isChecked = checkedReminderIds.has(item.courseId);
                                return (
                                  <label
                                    key={item.courseId}
                                    className={`flex items-center justify-between px-4 py-2.5 cursor-pointer select-none transition ${
                                      isChecked ? 'hover:bg-slate-900' : 'opacity-50 bg-slate-900/40 hover:opacity-70'
                                    }`}
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => {
                                          setCheckedReminderIds((prev) => {
                                            const next = new Set(prev);
                                            if (next.has(item.courseId)) next.delete(item.courseId);
                                            else next.add(item.courseId);
                                            return next;
                                          });
                                        }}
                                        className="w-4 h-4 accent-rose-500 cursor-pointer shrink-0"
                                      />
                                      <span className="text-slate-400 text-[11px] font-mono shrink-0">{idx + 1}.</span>
                                      <div className="min-w-0">
                                        <p className="font-bold text-white text-xs truncate">{item.courseTitle}</p>
                                        <p className="text-slate-400 text-[11px]">{t('c.afterschool.teacher.AdminPanel.136', { instructorName: item.instructorName })}</p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 flex-wrap justify-end shrink-0 ml-3">
                                      {item.missingDocs.map((doc) => (
                                        <span key={doc} className="bg-rose-900/60 border border-rose-600/60 text-rose-300 text-[10px] font-bold px-1.5 py-0.5 rounded">
                                          {t('c.afterschool.teacher.AdminPanel.137', { doc })}
                                        </span>
                                      ))}
                                    </div>
                                  </label>
                                );
                              })}
                            </div>

                            {/* 전송 안내 및 버튼 */}
                            <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                              <p className="text-[11px] text-slate-400">
                                {t('c.afterschool.teacher.AdminPanel.138')}{' '} <strong className="text-white">{t('c.afterschool.teacher.AdminPanel.141', { size: checkedReminderIds.size })}</strong>{t('c.afterschool.teacher.AdminPanel.139')}{' '} <strong className="text-amber-400">{t('c.afterschool.teacher.AdminPanel.142')}</strong>{t('c.afterschool.teacher.AdminPanel.140')}
                              </p>
                              <button
                                type="button"
                                onClick={handleBatchSendReminders}
                                disabled={isBatchSending || checkedReminderIds.size === 0}
                                className="shrink-0 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-xs px-4 py-2 rounded-lg flex items-center gap-1.5 transition shadow-md cursor-pointer"
                              >
                                {isBatchSending ? (
                                  <>
                                    <Activity className="w-3.5 h-3.5 animate-pulse" />
                                    {t('c.afterschool.teacher.AdminPanel.143')}
                                  </>
                                ) : (
                                  <>
                                    <Send className="w-3.5 h-3.5" />
                                    {t('c.afterschool.teacher.AdminPanel.144', { size: checkedReminderIds.size })}
                                  </>
                                )}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 선택 강좌 일괄 액션바 */}
              {selectedCourseIds.length > 0 && (
                <div className="bg-slate-900 text-white p-3 rounded-xl flex flex-col xl:flex-row items-start xl:items-center justify-between gap-3 shadow-lg border border-amber-500/30 animate-in fade-in duration-200 w-full overflow-hidden">
                  <div className="text-xs font-bold flex items-center gap-2 flex-wrap min-w-0">
                    <span className="bg-amber-400 text-slate-950 font-black px-2.5 py-0.5 rounded-full text-[11px] shrink-0">
                      {t('c.afterschool.teacher.AdminPanel.145', { length: selectedCourseIds.length })}
                    </span>
                    <span className="text-slate-200 text-xs">{t('c.afterschool.teacher.AdminPanel.146')}</span>
                  </div>
                  <div className="flex items-center gap-1.5 w-full xl:w-auto flex-wrap justify-start xl:justify-end shrink-0">
                    <button
                      type="button"
                      onClick={handleBatchApproveCourses}
                      className="flex-1 sm:flex-initial bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-2.5 sm:px-3.5 py-1.5 rounded-lg flex items-center justify-center gap-1 transition shadow-sm whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('c.afterschool.teacher.AdminPanel.147')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleBatchRevertCourses}
                      className="flex-1 sm:flex-initial bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs px-2.5 sm:px-3.5 py-1.5 rounded-lg flex items-center justify-center gap-1 transition shadow-sm whitespace-nowrap"
                      title={t('c.afterschool.teacher.AdminPanel.148')}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden 2xl:inline">{t('c.afterschool.teacher.AdminPanel.148')}</span>
                      <span className="2xl:hidden">{t('c.afterschool.teacher.AdminPanel.149')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleBatchCancelCourses}
                      className="flex-1 sm:flex-initial bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-2.5 sm:px-3.5 py-1.5 rounded-lg flex items-center justify-center gap-1 transition shadow-sm whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('c.afterschool.teacher.AdminPanel.150')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleBatchDeleteCourses}
                      className="flex-1 sm:flex-initial bg-red-700 hover:bg-red-800 text-white font-bold text-xs px-2.5 sm:px-3.5 py-1.5 rounded-lg flex items-center justify-center gap-1 transition shadow-sm border border-red-500/40 whitespace-nowrap"
                      title={t('c.afterschool.teacher.AdminPanel.151')}
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden 2xl:inline">{t('c.afterschool.teacher.AdminPanel.151')}</span>
                      <span className="2xl:hidden">{t('afterschool.admin.delete')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 강좌 카드 목록 (1줄에 2개씩 2열 그리드 배치) */}
              {filteredCourses.length === 0 ? (
                <div className="text-center py-12 bg-slate-50 border border-dashed rounded-xl text-slate-400 text-xs">
                  {t('c.afterschool.teacher.AdminPanel.152')}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3">
                  {filteredCourses.map((c, index) => {
                    const isSelected = selectedCourseIds.includes(c.id);
                    return (
                      <div
                        key={`${c.id}_${index}`}
                        className={`rounded-xl border p-2.5 sm:p-3 space-y-2 transition-all flex flex-col justify-between ${
                          isSelected ? 'bg-amber-50/80 border-amber-300 ring-1 ring-amber-300 shadow-xs' : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                      <div className="flex items-start gap-3">
                        {/* 강좌 선택 체크박스 */}
                        <div className="pt-0.5 shrink-0">
                          <Checkbox
                            id={`cb-course-${c.id}`}
                            checked={isSelected}
                            onCheckedChange={() => handleToggleSelectCourse(c.id)}
                            className="h-4 w-4 border-slate-400 data-[state=checked]:bg-amber-500 data-[state=checked]:border-amber-500"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              c.status === 'CANCELLED' ? 'bg-slate-200 text-slate-600 line-through' :
                              c.status === 'PENDING' ? 'bg-amber-100 text-amber-800' :
                              (teacherApplySettings as any)?.afterschoolStageStatus === 'CLOSED' ? 'bg-slate-200 text-slate-700 font-bold' :
                              (teacherApplySettings as any)?.afterschoolStageStatus === 'OPERATING' ? 'bg-emerald-100 text-emerald-800 font-bold' :
                              (teacherApplySettings as any)?.afterschoolStageStatus === 'CONFIRMED' ? 'bg-violet-100 text-violet-800 font-bold' :
                              (teacherApplySettings as any)?.afterschoolStageStatus === 'APPLYING' ? 'bg-amber-100 text-amber-800 font-bold' :
                              'bg-blue-100 text-blue-800 font-bold'
                            }`}>
                              {c.status === 'CANCELLED' ? t('afterschool.admin.filter_cancelled') :
                               c.status === 'PENDING' ? t('c.afterschool.teacher.AdminPanel.153') :
                               (teacherApplySettings as any)?.afterschoolStageStatus === 'CLOSED' ? t('c.afterschool.teacher.CourseManagement.50') :
                               (teacherApplySettings as any)?.afterschoolStageStatus === 'OPERATING' ? t('teacher_afterschool.status_operating') :
                               (teacherApplySettings as any)?.afterschoolStageStatus === 'CONFIRMED' ? t('c.afterschool.teacher.AdminPanel.154') :
                               (teacherApplySettings as any)?.afterschoolStageStatus === 'APPLYING' ? t('c.afterschool.teacher.AdminPanel.155') :
                               t('afterschool.teacher.status_open')}
                            </span>
                            {(c.isFree || c.tuition === 0) && (
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                                {t('c.afterschool.teacher.AdminPanel.156')}
                              </span>
                            )}
                            <label htmlFor={`cb-course-${c.id}`} className="font-bold text-slate-900 text-sm truncate cursor-pointer hover:underline">
                              {c.title}
                            </label>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1 space-x-2">
                            <span>{t('c.afterschool.teacher.AdminPanel.157', { v: [c.instructorName, c.instructor2, c.instructor3, c.instructor4, c.instructor5, c.instructor6].filter(Boolean).join(' · ') || '-' })}</span>
                            <span>·</span>
                            <span>{t('c.afterschool.teacher.AdminPanel.158', { v: c.classroom || '-' })}</span>
                            <span>·</span>
                            <span>{t('c.afterschool.teacher.AdminPanel.159', { classTime: c.classTime })}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 flex justify-between items-center mt-1">
                            <span>{t('c.afterschool.teacher.AdminPanel.160', { currentStudents: c.currentStudents, maxStudents: c.maxStudents, v: c.minStudentsToOpen || 5 })}</span>
                            {(() => {
                              const now = new Date().getTime();
                              const startTime = timerConfig?.startTime ? new Date(timerConfig.startTime).getTime() : 0;
                              const isBeforeEnrollment = !startTime || now < startTime;
                              const minLimit = c.minStudentsToOpen || 5;

                              if (c.status === 'CANCELLED') return null;

                              if (isBeforeEnrollment) {
                                return (
                                  <span className="text-slate-600 font-bold bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">
                                    {t('c.afterschool.teacher.AdminPanel.161')}
                                  </span>
                                );
                              }
                              if (c.currentStudents >= minLimit) {
                                return (
                                  <span className="text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded text-[10px]">
                                    {t('c.afterschool.teacher.AdminPanel.162')}
                                  </span>
                                );
                              }
                              return (
                                <span className="text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded text-[10px]">
                                  {t('c.afterschool.teacher.AdminPanel.163')}
                                </span>
                              );
                            })()}
                          </div>

                          {/* ─── 강좌별 서류 제출 현황 (준비물 지출증빙, 출석부, 출근부) ─── */}
                          {(() => {
                            const cMaterialRequests = materialRequests.filter(r => r.courseId === c.id);
                            const hasProof = expenseProofs.some(p => p.courseId === c.id && p.status !== 'REJECTED');
                            const courseApprovalDoc = (approvalDocs || []).find(d => d.courseId === c.id);
                            const hasAttendance = Boolean(courseApprovalDoc) || (approvalDocs || []).some(d => d.courseId === c.id && ((d as any).title?.includes('출석부') || (d as any).type === 'ATTENDANCE' || (d as any).docType === 'ATTENDANCE' || (d as any).type === 'ATTENDANCE_AND_WORK'));
                            const hasWorkRegister = Boolean(courseApprovalDoc) || (approvalDocs || []).some(d => d.courseId === c.id && ((d as any).title?.includes('출근부') || (d as any).type === 'TEACHER_ATTENDANCE' || (d as any).docType === 'TEACHER_ATTENDANCE' || (d as any).type === 'ATTENDANCE_AND_WORK'));

                            const missingDocsList: string[] = [];

                            // 준비물 지출증빙 상태 판단:
                            // 1) 준비물 미신청 (cMaterialRequests.length === 0): 회색 처리, 상태표시 없음
                            // 2) 준비물 신청했으나 증빙 미제출: 빨간색 빈상자 미제출
                            // 3) 증빙 제출 완료: 초록색 체크표시
                            const isMaterialNotRequested = cMaterialRequests.length === 0;
                            const isMaterialProofSubmitted = hasProof;
                            const isMaterialProofMissing = !isMaterialNotRequested && !hasProof;

                            if (isMaterialProofMissing) missingDocsList.push('준비물 지출증빙');
                            if (!hasAttendance) missingDocsList.push('출석부');
                            if (!hasWorkRegister) missingDocsList.push('출근부');

                            return (
                              <div className="mt-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-slate-700 text-[11px]">{t('c.afterschool.teacher.AdminPanel.164')}</span>
                                  {missingDocsList.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const res = await sendSubmissionReminder({
                                          id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                          courseId: c.id,
                                          courseTitle: c.title,
                                          instructorName: c.instructorName || '강사',
                                          missingDocs: missingDocsList,
                                          message: `[${c.title}] 강좌의 미제출 서류(${missingDocsList.join(', ')})가 있습니다. 가급적 기한 내에 제출해 주시기 바랍니다.`,
                                          createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
                                        });
                                        if (res.success) {
                                          alert(`강사 [${c.instructorName || '강사'}] 님에게 [${missingDocsList.join(', ')}] 독촉 메세지를 성공적으로 전송했습니다!`);
                                        } else {
                                          alert(t('c.afterschool.teacher.AdminPanel.167', { error: res.error }));
                                        }
                                      }}
                                      className="bg-rose-500 hover:bg-rose-600 text-white font-bold text-[10px] px-2.5 py-1 rounded-lg flex items-center gap-1 transition shadow-2xs cursor-pointer"
                                    >
                                      <Bell className="w-3 h-3" /> {' '}{t('c.afterschool.teacher.AdminPanel.165')}
                                    </button>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {/* 1. 준비물 지출증빙 */}
                                  {isMaterialNotRequested ? (
                                    <span className="bg-slate-200 text-slate-500 text-[10px] font-medium px-2 py-0.5 rounded-md">
                                      {t('c.afterschool.teacher.AdminPanel.168')}
                                    </span>
                                  ) : isMaterialProofSubmitted ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setViewingDocCourse(c);
                                        setViewingDocType('EXPENSE_PROOF');
                                      }}
                                      className="bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition shadow-2xs cursor-pointer hover:shadow-xs"
                                      title={t('c.afterschool.teacher.AdminPanel.170')}
                                    >
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" /> {' '}{t('c.afterschool.teacher.AdminPanel.169')}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setViewingDocCourse(c);
                                        setViewingDocType('EXPENSE_PROOF');
                                      }}
                                      className="bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition shadow-2xs cursor-pointer hover:shadow-xs"
                                      title={t('c.afterschool.teacher.AdminPanel.172')}
                                    >
                                      <Square className="w-3 h-3 text-rose-600" /> {' '}{t('c.afterschool.teacher.AdminPanel.171')}
                                    </button>
                                  )}

                                  {/* 2. 출석부 */}
                                  {hasAttendance ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setViewingDocCourse(c);
                                        setViewingDocType('ATTENDANCE');
                                      }}
                                      className="bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition shadow-2xs cursor-pointer hover:shadow-xs"
                                      title={t('c.afterschool.teacher.AdminPanel.174')}
                                    >
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" /> {' '}{t('c.afterschool.teacher.AdminPanel.173')}
                                    </button>
                                  ) : (
                                    <button
                                    type="button"
                                    onClick={() => {
                                    setViewingDocCourse(c);
                                    setViewingDocType('ATTENDANCE');
                                    }}
                                    className="bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition shadow-2xs cursor-pointer hover:shadow-xs"
                                    title={t('c.afterschool.teacher.AdminPanel.176')}
                                    >
                                    <Square className="w-3 h-3 text-rose-600" /> {' '}{t('c.afterschool.teacher.AdminPanel.175')}
                                    </button>
                                    )}

                                    {/* 관리자 대리 출석체크 바로가기 */}
                                    <button
                                      type="button"
                                      onClick={() => router.push(`/teacher/afterschool?courseId=${c.id}`)}
                                      className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-300 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition shadow-2xs cursor-pointer hover:shadow-xs"
                                      title={t('c.afterschool.teacher.AdminPanel.178')}
                                    >
                                      <UserCheck className="w-3 h-3 text-indigo-600" /> {' '}{t('c.afterschool.teacher.AdminPanel.177')}
                                    </button>

                                  {/* 3. 출근부 */}
                                  {hasWorkRegister ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setViewingDocCourse(c);
                                        setViewingDocType('WORK_REGISTER');
                                      }}
                                      className="bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition shadow-2xs cursor-pointer hover:shadow-xs"
                                      title={t('c.afterschool.teacher.AdminPanel.180')}
                                    >
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" /> {' '}{t('c.afterschool.teacher.AdminPanel.179')}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setViewingDocCourse(c);
                                        setViewingDocType('WORK_REGISTER');
                                      }}
                                      className="bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition shadow-2xs cursor-pointer hover:shadow-xs"
                                      title={t('c.afterschool.teacher.AdminPanel.182')}
                                    >
                                      <Square className="w-3 h-3 text-rose-600" /> {' '}{t('c.afterschool.teacher.AdminPanel.181')}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </div>

                        {/* 정보 수정 단추 */}
                        <button
                          type="button"
                          onClick={() => handleStartEditCourse(c)}
                          className="text-slate-400 hover:text-amber-600 p-1.5 bg-slate-100 hover:bg-amber-50 rounded-lg transition-colors shrink-0"
                          title={t('c.afterschool.teacher.AdminPanel.183')}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* 개별 액션 버튼들 */}
                      <div className="flex gap-1.5 sm:gap-2 pt-1 border-t border-slate-100">
                        {c.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApproveCourse(c.id)}
                              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5 rounded-lg flex items-center justify-center gap-1 transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{t('c.afterschool.teacher.AdminPanel.184')}{' '} </span>{t('c.afterschool.teacher.AdminControlRoom.139')}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelCourse(c.id)}
                              className="flex-1 bg-slate-100 hover:bg-rose-50 text-rose-700 text-xs font-bold py-1.5 rounded-lg flex items-center justify-center gap-1 border border-slate-200 transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{t('afterschool.admin.cancel')}</span><span className="sm:hidden">{t('afterschool.admin.filter_cancelled')}</span>
                            </button>
                          </>
                        )}
                        {c.status === 'OPEN' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleRevertToPending(c.id)}
                              className="flex-1 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold py-1.5 rounded-lg flex items-center justify-center gap-1 transition-colors"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{t('afterschool.admin.revert')}</span><span className="sm:hidden">{t('c.afterschool.teacher.AdminControlRoom.138')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelCourse(c.id)}
                              className="flex-1 bg-slate-100 hover:bg-rose-50 text-rose-700 text-xs font-bold py-1.5 rounded-lg flex items-center justify-center gap-1 border border-slate-200 transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{t('afterschool.admin.cancel')}</span><span className="sm:hidden">{t('afterschool.admin.filter_cancelled')}</span>
                            </button>
                          </>
                        )}
                        {c.status === 'CANCELLED' && (
                          <div className="flex w-full gap-1.5 sm:gap-2">
                            <button
                              type="button"
                              onClick={() => handleRestoreCourse(c.id)}
                              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-1.5 rounded-lg flex items-center justify-center gap-1 transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{t('afterschool.admin.restore')}</span><span className="sm:hidden">{t('c.afterschool.teacher.AdminPanel.185')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCourse(c.id)}
                              className="flex-1 bg-slate-100 hover:bg-rose-50 text-rose-700 text-xs font-bold py-1.5 rounded-lg flex items-center justify-center gap-1 border border-slate-200 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{t('afterschool.admin.delete')}</span><span className="sm:hidden">{t('delete')}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

          {tab === 'batchCreate' && (
            <div className="space-y-6 text-left animate-in fade-in duration-200">
              {/* 상단 엑셀 등록 바 */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-4 shadow-sm">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h4 className="font-bold text-slate-800 text-[14px] flex items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-600" />
                      {t('c.afterschool.teacher.AdminPanel.186')}
                    </h4>
                    <p className="text-xs text-slate-500 mt-1">
                      {t('c.afterschool.teacher.AdminPanel.187')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={downloadCourseTemplateExcel}
                      className="flex-1 sm:flex-none bg-white hover:bg-slate-100 text-slate-700 font-bold py-2.5 px-4 rounded-xl border border-slate-300 flex items-center justify-center gap-1.5 transition text-xs shadow-sm"
                    >
                      <Download className="w-4 h-4 text-slate-600" />
                      {t('c.afterschool.teacher.AdminPanel.188')}
                    </button>
                    <label className="flex-1 sm:flex-none bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-4 rounded-xl cursor-pointer flex items-center justify-center gap-1.5 transition text-xs shadow-sm">
                      <Upload className="w-4 h-4 text-white" />
                      {isExcelUploading ? t('c.afterschool.teacher.AdminPanel.189') : t('c.afterschool.teacher.AdminPanel.190')}
                      <input
                        type="file"
                        accept=".xlsx, .xls"
                        onChange={handleExcelUpload}
                        disabled={isExcelUploading}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* 지난 학기(운영 종료 때 보관) 강좌·강사 불러오기 */}
              <TermArchiveImport
                classrooms={classrooms}
                onLoad={(loaded, label) => {
                  if (batchPreviewCourses.length > 0 && !window.confirm(t('c.afterschool.teacher.AdminPanel.191', { length: batchPreviewCourses.length, label, length2: loaded.length }))) return;
                  setBatchTemplate('excel');
                  setBatchPreviewCourses((prev) => [...prev, ...loaded]);
                  alert(t('c.afterschool.teacher.AdminPanel.192', { label, length: loaded.length }));
                }}
              />

              {/* 개설 예정 강좌 미리보기 및 목록 편집 */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 space-y-4 flex flex-col shadow-sm">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b pb-3 gap-2">
                    <h4 className="font-bold text-slate-800 text-[13px] flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-indigo-500" />
                      {t('c.afterschool.teacher.AdminPanel.193', { length: batchPreviewCourses.length })}
                    </h4>
                    <div className="flex items-center gap-2">
                      {batchPreviewCourses.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={handleDeleteSelectedPreviewCourses}
                            className="bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-600 font-bold px-2.5 py-1 rounded-lg border border-slate-200 transition text-[11px] flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {t('c.afterschool.teacher.AdminPanel.194')}{batchPreviewCourses.filter(c => c.checked).length})
                          </button>
                          <button
                            type="button"
                            onClick={handleClearPreviewCourses}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold px-2.5 py-1 rounded-lg transition text-[11px]"
                          >
                            {t('c.afterschool.teacher.StudentManagement.85')}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {batchPreviewCourses.length === 0 ? (
                    <div className="text-center py-16 bg-slate-50/60 border-2 border-dashed border-slate-200 rounded-xl space-y-3 my-2">
                      <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                      <div className="text-slate-600 font-bold text-xs">
                        {t('c.afterschool.teacher.AdminPanel.195')}
                      </div>
                      <p className="text-[11px] text-slate-400 max-w-sm mx-auto leading-relaxed">
                        {t('c.afterschool.teacher.AdminPanel.196')}{' '} <b>{t('c.afterschool.teacher.AdminPanel.199')}</b> {' '}{t('c.afterschool.teacher.AdminPanel.197')}{' '} <b>{t('c.afterschool.teacher.AdminPanel.200')}</b> {' '}{t('c.afterschool.teacher.AdminPanel.198')}
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto flex-1 max-h-[480px]">
                      <table className="w-full text-xs text-slate-700">
                        <thead>
                          <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                            <th className="p-2.5 text-center font-bold w-12">
                              <input
                                type="checkbox"
                                checked={batchPreviewCourses.length > 0 && batchPreviewCourses.every(c => c.checked)}
                                onChange={(e) => handleToggleAllPreviewCourses(e.target.checked)}
                                className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                                title={t('c.afterschool.teacher.AdminPanel.201')}
                              />
                            </th>
                            <th className="p-2.5 text-left font-bold">{t('afterschool.th_course_name')}</th>
                            <th className="p-2.5 text-left font-bold w-24">{t('c.afterschool.teacher.AdminPanel.202')}</th>
                            <th className="p-2.5 text-left font-bold w-44">{t('c.afterschool.teacher.TeacherManagementTab.46')}</th>
                            <th className="p-2.5 text-left font-bold w-36">{t('c.afterschool.teacher.AdminPanel.203')}</th>
                            <th className="p-2.5 text-center font-bold w-20">{t('c.afterschool.teacher.AdminPanel.204')}</th>
                            <th className="p-2.5 text-center font-bold w-12">{t('delete')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {batchPreviewCourses.map((c, index) => (
                            <tr key={c.id} className={`hover:bg-slate-50/50 ${!c.checked ? 'opacity-40 bg-slate-50/20' : ''}`}>
                              <td className="p-2.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={c.checked}
                                  onChange={(e) => {
                                    const updated = [...batchPreviewCourses];
                                    updated[index].checked = e.target.checked;
                                    setBatchPreviewCourses(updated);
                                  }}
                                  className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                                />
                              </td>
                              <td className="p-2.5 font-bold text-slate-900">{c.title}</td>
                              <td className="p-2">
                                <div className="text-xs text-center font-medium leading-tight">
                                  {[c.instructorName, c.instructor2, c.instructor3, c.instructor4, c.instructor5, c.instructor6].filter(Boolean).join(' · ') || '-'}
                                </div>
                              </td>
                              <td className="p-2 text-slate-700">
                                <div className="flex flex-col">
                                  <span className="font-bold text-indigo-600 text-[11px]">
                                    {c.classDays?.join(', ') || '토'}{t('day')}
                                  </span>
                                  <span className="text-[10px] text-slate-500">
                                    {c.classTime || '08:30 ~ 10:00'}
                                  </span>
                                </div>
                              </td>
                              <td className="p-2">
                                <select
                                  disabled={!c.checked}
                                  value={c.classroomId || (c.classroom ? `custom_${c.classroom}` : '')}
                                  onChange={(e) => {
                                    const updated = [...batchPreviewCourses];
                                    const rId = e.target.value;
                                    const room = classrooms.find(r => r.id === rId);
                                    const selectedText = e.target.selectedOptions[0]?.text || '';
                                    updated[index].classroomId = rId;
                                    updated[index].classroom = room?.name || (selectedText !== '교실 미배정' ? selectedText : '');
                                    setBatchPreviewCourses(updated);
                                  }}
                                  className="w-full border p-1 rounded bg-white disabled:bg-slate-50 text-xs cursor-pointer font-semibold"
                                >
                                  <option value="">{t('c.afterschool.teacher.AdminPanel.205')}</option>
                                  {classrooms.map(r => (
                                    <option key={r.id} value={r.id}>{r.name}</option>
                                  ))}
                                  {c.classroom && !classrooms.some(r => r.id === c.classroomId || r.name.replace(/\s+/g, '').toLowerCase() === c.classroom.replace(/\s+/g, '').toLowerCase()) && (
                                    <option value={c.classroomId || `custom_${c.classroom}`}>{c.classroom}</option>
                                  )}
                                </select>
                              </td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  disabled={!c.checked}
                                  value={c.maxStudents}
                                  onChange={(e) => {
                                    const updated = [...batchPreviewCourses];
                                    updated[index].maxStudents = parseInt(e.target.value, 10) || 0;
                                    setBatchPreviewCourses(updated);
                                  }}
                                  className="w-full border p-1 rounded bg-white disabled:bg-slate-50 text-xs font-mono text-center"
                                />
                              </td>
                              <td className="p-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleDeletePreviewCourse(c.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                                  title={t('c.afterschool.teacher.AdminPanel.206')}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="pt-4 border-t flex justify-end">
                    <button
                      onClick={handleBatchCreateSubmit}
                      disabled={isSavingBatch}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-6 py-3 rounded-xl shadow-lg transition flex items-center gap-1.5 disabled:bg-indigo-400 font-headline"
                    >
                      {isSavingBatch ? (
                        <>{t('c.afterschool.teacher.AdminPanel.207')}</>
                      ) : (
                        <><Save className="w-4 h-4" />{batchPreviewCourses.filter(c => c.checked).length}{t('c.afterschool.teacher.AdminPanel.208')}</>
                      )}
                    </button>
                  </div>
                </div>
            </div>
          )}

          {tab === 'students' && (
            <div className="space-y-4 text-left animate-in fade-in duration-200">
              <StudentManagement
                courses={courses}
                selectedCourseId={selectedCourseId}
                setSelectedCourseId={setSelectedCourseId}
                enrollments={enrollments}
                setEnrollments={setEnrollments}
                studentsList={studentsList}
                destinations={destinations}
                routes={routes}
                buses={buses}
                teacherApplySettings={teacherApplySettings}
              />
            </div>
          )}

          {/* Tab: 교실 관리 */}
          {tab === 'classrooms' && (
            <div className="space-y-4">
              {/* Excel Import & Template Download */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex justify-between items-center gap-2">
                <span className="text-xs font-bold text-slate-700">{t('afterschool.teacher.upload_excel')}</span>
                <div className="flex gap-2">
                  <button
                    onClick={downloadClassroomTemplateExcel}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] px-2.5 py-1.5 rounded-lg flex items-center gap-1 border border-slate-300 transition"
                  >
                    <Download className="w-3 h-3" />{t('c.afterschool.teacher.AdminPanel.188')}
                  </button>
                  <label className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition shadow">
                    <Upload className="w-3 h-3" />{t('c.afterschool.teacher.AdminPanel.209')}
                    <input
                      type="file"
                      accept=".xlsx, .xls"
                      onChange={handleExcelImport}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Add classroom form */}
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 space-y-2">
                <div className="text-xs font-bold text-indigo-900">{t('c.afterschool.teacher.AdminPanel.210')}</div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-3">
                    <input
                      type="text"
                      value={newClassroomName}
                      onChange={(e) => setNewClassroomName(e.target.value)}
                      placeholder={t('c.afterschool.teacher.AdminPanel.211')}
                      className="w-full border rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">{t('c.afterschool.teacher.AdminPanel.204')}</label>
                    <input
                      type="number"
                      value={newClassroomCap}
                      onChange={(e) => setNewClassroomCap(e.target.value)}
                      placeholder="정원"
                      className="w-full border rounded-lg px-2 py-1.5 text-xs focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">{t('c.afterschool.teacher.AdminPanel.212')}</label>
                    <input
                      type="number"
                      value={newClassroomSimul}
                      onChange={(e) => setNewClassroomSimul(e.target.value)}
                      placeholder={t('c.afterschool.teacher.AdminPanel.213')}
                      className="w-full border rounded-lg px-2 py-1.5 text-xs focus:outline-none"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      onClick={handleAddClassroom}
                      className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2 rounded-lg flex items-center justify-center gap-1 shadow"
                    >
                      <Plus className="w-3.5 h-3.5" />{t('add')}
                    </button>
                  </div>
                </div>
              </div>

              {/* Classroom list */}
              <div className="space-y-2">
                {classrooms.map((room) => {
                  // 이 교실을 사용 중인 강좌 찾기
                  const usedBy = courses.filter((c) => c.classroom === room.name && c.status !== 'CANCELLED');
                  const limit = room.maxSimultaneousCourses || 1;
                  return (
                    <div key={room.id} className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-3 gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-sm">{room.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {t('c.afterschool.teacher.AdminPanel.214', { capacity: room.capacity })}{' '} <span className="font-bold text-indigo-600">{t('c.afterschool.teacher.AdminPanel.215', { limit })}</span>
                        </div>
                        {usedBy.length > 0 && (
                          <div className="mt-1">
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                              usedBy.length > limit ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {t('c.afterschool.teacher.AdminPanel.216', { length: usedBy.length })}
                            </span>
                            <div className="text-[10px] text-slate-500 mt-1 truncate">
                              └ {usedBy.map(c => c.title).join(', ')}
                            </div>
                          </div>
                        )}
                      </div>
                      <button
                        onClick={() => handleDeleteClassroom(room.id)}
                        className="text-slate-400 hover:text-rose-600 p-1 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab: 강사 관리 */}
          {tab === 'teachers' && (
            <TeacherManagementTab
              courses={courses}
              attendanceRecords={attendanceRecords}
              substituteRecords={substituteRecords}
              approvalDocs={approvalDocs}
              enrollments={enrollments}
              teacherApplySettings={teacherApplySettings}
              docConfig={docConfig}
              holidayDates={holidayDates}
              sigBook={sigBook}
              onOpenSubstituteModal={handleOpenSubstituteModal}
              onRequestSignature={(teacherName, courseId) => {
                const c =
                  courses.find((crs) => crs.id === courseId) ||
                  courses.find((crs) => courseInstructors(crs).includes(teacherName)) ||
                  courses[0];
                setSigModalTarget({
                  teacherName,
                  courseId: c?.id,
                  teacherEmail: c ? instructorSealEmail(c, teacherName, substituteRecords) : undefined,
                });
              }}
            />
          )}

          {/* Tab: 전자결재 일괄 기안 */}
          {/* Tab: 전자결재 일괄 기안 */}
          {tab === 'approval' && (() => {
            const currentYear = teacherApplySettings?.year || '2026';
            const currentSemester = teacherApplySettings?.semester || '2학기';
            const formattedSemester = currentSemester.endsWith('학기') && !currentSemester.startsWith('제') 
              ? `제${currentSemester}` 
              : currentSemester;
            const planDocTitle = `[계획] ${currentYear}학년도 ${formattedSemester} 방과후학교 운영 계획 승인의 건`;
            const resultDocTitle = `[결과] ${currentYear}학년도 ${formattedSemester} 방과후학교 운영 결과 보고 및 수당 지급 청구의 건`;

            return (
            <div className="space-y-6">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-800 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-amber-900 text-sm">
                  <Shield className="w-4 h-4 text-amber-600" /> {' '}{t('c.afterschool.teacher.AdminPanel.220')}
                </div>
                <p>
                  {t('c.afterschool.teacher.AdminPanel.221')}{' '} <b>{t('c.afterschool.teacher.AdminPanel.224')}</b>{t('c.afterschool.teacher.AdminPanel.222')}{' '} <b>{t('c.afterschool.teacher.AdminPanel.224')}</b> {' '}{t('c.afterschool.teacher.AdminPanel.223')}
                </p>
              </div>

              {/* 1. 운영 계획 기안 카드 */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      {t('c.afterschool.teacher.AdminPanel.225')}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {t('c.afterschool.teacher.AdminPanel.347')}
                    </p>
                  </div>
                  {isPlanDrafted ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                      {t('c.document_form.111')}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                      {t('student_page.status.waiting.title')}
                    </span>
                  )}
                </div>

                <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1 font-mono text-slate-600">
                  <div>{t('c.afterschool.teacher.AdminPanel.227')}{' '} <b>{courses.filter(c => c.status === 'OPEN').length}{t('c.sidebar_shortcuts_modal.6')}</b></div>
                  <div>{t('c.afterschool.teacher.AdminPanel.228', { planDocTitle })}</div>
                  <div>{t('c.afterschool.teacher.AdminPanel.229')}</div>
                </div>

                {isPlanDrafted ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-center text-xs text-emerald-800 font-bold flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    {t('c.afterschool.teacher.AdminPanel.230', { currentYear })}
                  </div>
                ) : (
                  <button
                    onClick={handlePlanDraftSubmit}
                    disabled={isPlanSubmitting}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 shadow"
                  >
                    {isPlanSubmitting ? (
                      <><Loader2 className="w-3.5 h-3.5 animate-spin text-white mr-1" /> {' '}{t('c.teacher.inspection.InspectionForm.28')}</>
                    ) : (
                      <><Send className="w-3.5 h-3.5" />{t('c.afterschool.teacher.AdminPanel.231')}</>
                    )}
                  </button>
                )}
              </div>

              {/* 2. 운영 결과 및 정산 기안 카드 */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                      {t('c.afterschool.teacher.AdminPanel.232')}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {t('c.afterschool.teacher.AdminPanel.348')}
                    </p>
                  </div>
                  {isResultDrafted ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                      {t('c.document_form.111')}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                      {t('student_page.status.waiting.title')}
                    </span>
                  )}
                </div>

                <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1 font-mono text-slate-600">
                  <div>
                    {t('c.afterschool.teacher.AdminPanel.234')}{' '} <b>{teacherApplySettings?.year || '-'}-{teacherApplySettings?.semester || '-'}</b> {' '}{t('c.afterschool.teacher.AdminPanel.235', { v: ' ' })}
                    {teacherApplySettings?.operatingStartDate && teacherApplySettings?.operatingEndDate ? (
                      <b>{teacherApplySettings.operatingStartDate} ~ {teacherApplySettings.operatingEndDate}</b>
                    ) : (
                      <b className="text-rose-600">{t('c.afterschool.teacher.AdminPanel.236')}</b>
                    )}
                  </div>
                  <div>{t('c.afterschool.teacher.AdminPanel.237')}{' '} <b>{courses.filter(c => c.status === 'OPEN' || c.status === 'CLOSED').reduce((sum, c) => sum + c.currentStudents, 0)}{t('afterschool.teacher.person_count')}</b></div>
                  <div>{t('c.afterschool.teacher.AdminPanel.238', { resultDocTitle })}</div>
                  <div>{t('c.afterschool.teacher.AdminPanel.239')}</div>
                  {(() => {
                    const activeIds = new Set(courses.filter(c => c.status === 'OPEN' || c.status === 'CLOSED').map(c => c.id));
                    const approvedCount = new Set((approvalDocs || []).filter(d => activeIds.has(d.courseId) && evidenceStage(d) === 'APPROVED').map(d => d.courseId)).size;
                    return (
                      <div>
                        {t('c.afterschool.teacher.AdminPanel.240')}{' '} <b>{approvedCount}</b> {' '}{t('c.afterschool.teacher.AdminPanel.241', { size: activeIds.size })}
                        {approvedCount > 0 && (
                          <a href="/teacher/afterschool/evidence-print" target="_blank" rel="noopener" className="ml-2 font-sans font-bold text-indigo-600 underline">
                            {t('c.afterschool.teacher.AdminPanel.242')}
                          </a>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {isResultDrafted ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-center text-xs text-emerald-800 font-bold flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    {t('c.afterschool.teacher.AdminPanel.243', { currentYear })}
                  </div>
                ) : (
                  <button
                    onClick={handleResultDraftSubmit}
                    disabled={isResultSubmitting}
                    className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 shadow"
                  >
                    {isResultSubmitting ? (
                      <><Loader2 className="w-3.5 h-3.5 animate-spin text-white mr-1" /> {' '}{t('c.teacher.inspection.InspectionForm.28')}</>
                    ) : (
                      <><Send className="w-3.5 h-3.5" />{t('c.afterschool.teacher.AdminPanel.244')}</>
                    )}
                  </button>
                )}
              </div>

              {/* 3. 방과후 강사료 증빙서류 결재 (기안기와 별도: 부장 결재 → 교감 상신) */}
              <EvidenceApprovalCard
                courses={courses}
                approvalDocs={approvalDocs}
                sigBook={sigBook}
                onViewDoc={(course, type) => {
                  setViewingDocCourse(course);
                  setViewingDocType(type);
                }}
                onRequestSignature={(teacherName, teacherEmail) => setSigModalTarget({ teacherName, teacherEmail })}
              />
            </div>
            );
          })()}



          {/* 강좌 수정 모달 */}
          {editingCourse && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-hidden border border-slate-200 flex flex-col scale-in">
            {/* Modal Header */}
            <div className="bg-slate-800 px-6 py-4 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">{t('c.afterschool.teacher.AdminPanel.245')}</h3>
              </div>
              <button 
                onClick={() => {
                  setEditingCourse(null);
                  setVisibleInstructorCount(2);
                }}
                className="text-white/80 hover:text-white bg-white/10 hover:bg-white/20 p-1.5 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 font-sans text-left">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">{t('afterschool.th_course_name')}</label>
                <input
                  type="text"
                  value={editingCourse.title || ''}
                  onChange={(e) => setEditingCourse({ ...editingCourse, title: e.target.value })}
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-medium"
                />
              </div>

              {/* 강사진 입력 섹션 (기본 2명, 추가 버튼으로 최대 6명까지 확장) */}
              {(() => {
                const instructorSlots = [
                  {
                    num: 1,
                    label: t('c.afterschool.teacher.AdminPanel.246'),
                    placeholder: t('c.afterschool.teacher.AdminPanel.247'),
                    value: editingCourse.instructorName || '',
                    onChange: (val: string) => setEditingCourse({ ...editingCourse, instructorName: val }),
                    canRemove: false,
                  },
                  {
                    num: 2,
                    label: t('c.afterschool.teacher.AdminPanel.248'),
                    placeholder: t('c.afterschool.teacher.AdminPanel.249'),
                    value: editingCourse.instructor2 || '',
                    onChange: (val: string) => setEditingCourse({ ...editingCourse, instructor2: val }),
                    canRemove: false,
                  },
                  {
                    num: 3,
                    label: t('c.afterschool.teacher.AdminPanel.250'),
                    placeholder: t('c.afterschool.teacher.AdminPanel.251'),
                    value: editingCourse.instructor3 || '',
                    onChange: (val: string) => setEditingCourse({ ...editingCourse, instructor3: val }),
                    canRemove: true,
                    onClear: () => {
                      setEditingCourse({ ...editingCourse, instructor3: '' });
                      setVisibleInstructorCount(prev => Math.max(2, Math.min(prev - 1, 5)));
                    }
                  },
                  {
                    num: 4,
                    label: t('c.afterschool.teacher.AdminPanel.252'),
                    placeholder: t('c.afterschool.teacher.AdminPanel.253'),
                    value: editingCourse.instructor4 || '',
                    onChange: (val: string) => setEditingCourse({ ...editingCourse, instructor4: val }),
                    canRemove: true,
                    onClear: () => {
                      setEditingCourse({ ...editingCourse, instructor4: '' });
                      setVisibleInstructorCount(prev => Math.max(2, Math.min(prev - 1, 5)));
                    }
                  },
                  {
                    num: 5,
                    label: t('c.afterschool.teacher.AdminPanel.254'),
                    placeholder: t('c.afterschool.teacher.AdminPanel.255'),
                    value: editingCourse.instructor5 || '',
                    onChange: (val: string) => setEditingCourse({ ...editingCourse, instructor5: val }),
                    canRemove: true,
                    onClear: () => {
                      setEditingCourse({ ...editingCourse, instructor5: '' });
                      setVisibleInstructorCount(prev => Math.max(2, Math.min(prev - 1, 5)));
                    }
                  },
                  {
                    num: 6,
                    label: t('c.afterschool.teacher.AdminPanel.256'),
                    placeholder: t('c.afterschool.teacher.AdminPanel.257'),
                    value: editingCourse.instructor6 || '',
                    onChange: (val: string) => setEditingCourse({ ...editingCourse, instructor6: val }),
                    canRemove: true,
                    onClear: () => {
                      setEditingCourse({ ...editingCourse, instructor6: '' });
                      setVisibleInstructorCount(prev => Math.max(2, Math.min(prev - 1, 5)));
                    }
                  },
                ];

                const visibleCount = Math.max(2, Math.min(6, visibleInstructorCount));
                const currentVisibleSlots = instructorSlots.slice(0, visibleCount);

                return (
                  <div className="space-y-3 bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200/80">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <label className="text-xs font-bold text-slate-800">{t('c.afterschool.teacher.AdminPanel.258')}</label>
                        <span className="text-[10px] text-slate-500 font-medium">{t('c.afterschool.teacher.AdminPanel.259')}</span>
                      </div>
                      {visibleCount < 6 && (
                        <button
                          type="button"
                          onClick={() => setVisibleInstructorCount(Math.min(6, visibleCount + 1))}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-100/80 hover:bg-amber-200/80 px-2.5 py-1 rounded-lg transition-colors shadow-2xs cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          {t('c.afterschool.teacher.AdminPanel.260', { visibleCount })}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {currentVisibleSlots.map((slot) => (
                        <div key={slot.num} className="space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-slate-700">{slot.label}</label>
                            {slot.canRemove && (
                              <button
                                type="button"
                                onClick={slot.onClear}
                                className="text-[10px] text-slate-400 hover:text-rose-500 transition-colors"
                                title={t('c.afterschool.teacher.AdminPanel.261')}
                              >
                                {t('delete')}
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            value={slot.value}
                            onChange={(e) => slot.onChange(e.target.value)}
                            className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                            placeholder={slot.placeholder}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AdminPanel.262')}</label>
                  <select
                    value={editingCourse.classroom || ''}
                    onChange={(e) => setEditingCourse({ ...editingCourse, classroom: e.target.value })}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  >
                    <option value="">{t('c.afterschool.teacher.AdminPanel.263')}</option>
                    {classrooms.map((room) => (
                      <option key={room.id} value={room.name}>{t('c.afterschool.teacher.AdminPanel.264', { name: room.name, capacity: room.capacity })}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AdminPanel.265')}</label>
                  <input
                    type="text"
                    value={editingCourse.classTime || ''}
                    onChange={(e) => setEditingCourse({ ...editingCourse, classTime: e.target.value })}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    placeholder={t('c.afterschool.teacher.AdminPanel.266')}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AdminPanel.267')}</label>
                  <input
                    type="number"
                    value={editingCourse.maxStudents ?? 0}
                    onChange={(e) => setEditingCourse({ ...editingCourse, maxStudents: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AdminPanel.268')}</label>
                  <input
                    type="number"
                    value={editingCourse.minStudentsToOpen ?? 5}
                    onChange={(e) => setEditingCourse({ ...editingCourse, minStudentsToOpen: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AdminPanel.269')}</label>
                  <input
                    type="number"
                    value={editingCourse.currentStudents ?? 0}
                    onChange={(e) => setEditingCourse({ ...editingCourse, currentStudents: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>

              {/* 무료 강좌 지정 체크박스 */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between">
                <label className="flex items-center gap-2 font-bold text-slate-800 text-xs cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={!!editingCourse.isFree}
                    onChange={(e) => {
                      const isChecked = e.target.checked;
                      setEditingCourse({
                        ...editingCourse,
                        isFree: isChecked,
                        tuition: isChecked ? 0 : editingCourse.tuition
                      });
                    }}
                    className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                  />
                  <span>{t('c.afterschool.teacher.AdminPanel.270')}</span>
                </label>
                {editingCourse.isFree && (
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                    {t('c.afterschool.teacher.AdminPanel.271')}
                  </span>
                )}
              </div>

              {/* 마스터 설정 기반 수강료 자동 계산 안내 */}
              {(() => {
                const fallbackSessions = teacherApplySettings?.sessionsPerClass ?? 2;
                const sessionsPerClass = getCourseSessionsPerClass(editingCourse, fallbackSessions);
                const courseDays = (editingCourse.classDays && editingCourse.classDays.length > 0)
                  ? editingCourse.classDays
                  : (teacherApplySettings?.allowedDays || ['월']);
                const opStart = teacherApplySettings?.operatingStartDate || '';
                const opEnd = teacherApplySettings?.operatingEndDate || '';
                const totalOpDays = opStart && opEnd ? countOperatingDays(opStart, opEnd, courseDays, holidayDates) : 0;
                const sessionCount = totalOpDays > 0
                  ? sessionsPerClass * totalOpDays
                  : (editingCourse.sessionCount || sessionsPerClass);
                const perSession = teacherApplySettings?.tuitionPerSession || 0;
                const autoTuition = (editingCourse.isFree || teacherApplySettings?.tuitionType === '학교예산') ? 0 : perSession * sessionCount;
                const teacherFeePerSess = teacherApplySettings?.teacherFee || 0;
                const autoTeacherFee = (teacherApplySettings?.teacherFeeType === '정액제') ? teacherFeePerSess : teacherFeePerSess * sessionCount;
                const cur = currency;
                const tcur = teacherApplySettings?.teacherFeeCurrency || 'KRW';
                return (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-xs text-amber-800 space-y-1">
                    <div className="font-bold text-amber-700 mb-1">{t('c.afterschool.teacher.AdminPanel.272')}</div>
                    <div className="text-[11px] text-amber-600 space-y-0.5">
                      <div>{t('c.afterschool.teacher.AdminPanel.102')}{' '} <b>{t('c.afterschool.teacher.AdminPanel.275', { sessionsPerClass })}</b> × <b>{t('c.afterschool.teacher.AdminPanel.276', { totalOpDays })}</b>{t('c.afterschool.teacher.AdminPanel.273')}{' '} <b>{t('c.afterschool.teacher.AdminPanel.277', { sessionCount })}</b> {' '}{t('c.afterschool.teacher.AdminPanel.274')}</div>
                      <div className="flex gap-4 flex-wrap">
                        <span>{t('teacher_course.th_tuition')}{' '} <b>{editingCourse.isFree ? t('c.afterschool.teacher.AdminPanel.278') : t('c.afterschool.teacher.AdminPanel.279', { perSession: perSession.toLocaleString(), cur, sessionCount, autoTuition: autoTuition.toLocaleString(), cur2: cur })}</b></span>
                        <span>{t('c.afterschool.teacher.AdminPanel.280')}{' '} <b>{t('c.afterschool.teacher.AdminPanel.281', { teacherFeePerSess: teacherFeePerSess.toLocaleString(), tcur, sessionCount, autoTeacherFee: autoTeacherFee.toLocaleString(), tcur2: tcur })}</b></span>
                      </div>
                    </div>
                    <div className="text-amber-600 text-[10px]">{t('c.afterschool.teacher.AdminPanel.282')}{' '} <button type="button" className="underline font-bold" onClick={() => setEditingCourse({ ...editingCourse, tuition: autoTuition, teacherFeeTotal: autoTeacherFee })}>{t('c.afterschool.teacher.AdminPanel.284')}</button> {' '}{t('c.afterschool.teacher.AdminPanel.283')}</div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AdminPanel.285', { currency })}</label>
                  <input
                    type="number"
                    value={editingCourse.tuition ?? 0}
                    onChange={(e) => setEditingCourse({ ...editingCourse, tuition: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AdminPanel.286', { currency })}</label>
                  <input
                    type="number"
                    value={editingCourse.textbookFee ?? 0}
                    onChange={(e) => setEditingCourse({ ...editingCourse, textbookFee: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AdminPanel.287', { currency })}</label>
                  <input
                    type="number"
                    value={editingCourse.materialFee ?? 0}
                    onChange={(e) => setEditingCourse({ ...editingCourse, materialFee: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="border-t border-slate-100 px-6 py-4 flex justify-end gap-2 bg-slate-50 shrink-0">
              <button
                onClick={() => {
                  setEditingCourse(null);
                  setVisibleInstructorCount(2);
                }}
                className="bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold px-4 py-2.5 rounded-xl border transition"
              >
                {t('cancel')}
              </button>
              <button
                onClick={handleSaveCourseEdit}
                className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition shadow"
              >
                {t('c.sidebar_shortcuts_modal.9')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 제출 서류(출석부 / 강사출근부 / 지출증빙) 검토 팝업 모달 ─── */}
      {viewingDocCourse && viewingDocType && (() => {
        const c = viewingDocCourse;
        const targetDoc = (approvalDocs || []).find((d) => d.courseId === c.id);
        const isManagerApproved = targetDoc?.status === 'APPROVED' || (targetDoc as any)?.managerApproved;
        const isVicePrincipalApproved = targetDoc?.status === 'APPROVED' && (targetDoc as any)?.vicePrincipalApproved;
        const managerSignature = (targetDoc as any)?.managerSignature || '';
        const vicePrincipalSignature = (targetDoc as any)?.vicePrincipalSignature || '';

        // 주강사 및 보조강사 목록 추출
        const mainInstructor = c.instructorName || '강사';
        const assistantInstructors = [
          c.instructor2,
          c.instructor3,
          c.instructor4,
          c.instructor5,
          c.instructor6,
          ...(c.assistantTeachers || [])
        ].filter((name): name is string => Boolean(name && name.trim() !== mainInstructor.trim()));
        const allInstructors = [mainInstructor, ...assistantInstructors];

        // 강사별 서명(도장) 조회: 관리자 도장 fallback 절대 금지!
        const getInstructorSeal = (instName: string): string => {
          if (!instName) return '';
          const cleanName = instName.trim();
          // 1) 상신 때 서류에 담긴 강사별 서명  2) 시스템 설정(사용자 관리)에 등록된 그 강사 본인의 서명
          //    (상신한 사람·로그인한 사람의 도장을 다른 강사 칸에 넣지 않는다)
          const docSigs = (targetDoc as any)?.instructorSignatures;
          // 서류에 담긴 값이 빈 이미지·가상 도장이면 계정에 등록된 실제 서명을 가리지 않도록 건너뜀
          if (docSigs && isActualSignature(docSigs[cleanName])) return docSigs[cleanName];
          // 3) 보결 강사 등: 다른 강좌에 연결된 그 강사 계정·다른 강좌 증빙서류에 담긴 서명
          return (
            findTeacherSignature(sigBook, cleanName, instructorSealEmail(c, cleanName, substituteRecords)) ||
            findSignatureFromRecords(sigBook, cleanName, approvalDocs as any, courses)
          );
        };

        // 출석부용 달력 산출
        const sessionsPerClass = c.sessionsPerClass || 2;
        const operatingWeeks = c.operatingWeeks || 20;
        const classDays = c.classDays || ['월'];
        const opStart = teacherApplySettings?.operatingStartDate || '';
        const opEnd = teacherApplySettings?.operatingEndDate || '';
        const effectiveDays = (classDays && classDays.length > 0) ? classDays : (teacherApplySettings?.allowedDays || ['월']);
        const effectiveSessions = getCourseSessionsPerClass(c, teacherApplySettings?.sessionsPerClass || 2);

        const scheduleDays: ScheduleDay[] = (opStart && opEnd)
          ? generateCalendarScheduleByDateRange(opStart, opEnd, effectiveDays, effectiveSessions, holidayDates)
          : generateCalendarSchedule(c.startDate || '2026-03-30', operatingWeeks, effectiveDays, effectiveSessions);

        const courseStudents = enrollments.filter((e) => e.courseId === c.id && e.status === 'ENROLLED');
        const proof = expenseProofs.find((p) => p.courseId === c.id);

        if (viewingDocType === 'ATTENDANCE') {
          return (
            <OfficialAttendanceSheet
              course={c}
              students={courseStudents.map((enr) => {
                const matchedStudent = studentsList.find((s) => s.id === enr.studentId);
                return {
                  id: enr.id,
                  studentId: enr.studentId,
                  name: enr.name,
                  grade: enr.grade,
                  classNum: enr.classNum,
                  studentNum: enr.studentNum,
                  kisbusNo: matchedStudent?.kisbusNo || enr.kisbusNo,
                  parentPhone: enr.parentPhone || matchedStudent?.parentPhone,
                };
              })}
              scheduleDays={scheduleDays}
              getDayMark={(studentId, dayIndex) => {
                // 강사 출석부 출력과 같은 계산·기호 (lib/afterschool/attendanceMarks)
                const dayObj = scheduleDays.find((d) => d.dayIndex === dayIndex);
                const student = enrollments.find((e: any) => e.courseId === c.id && e.studentId === studentId);
                return attendanceMarkDisplay(afterschoolDayMark(c.id, student as any, studentId, dayObj, attendanceRecords) || '');
              }}
              getInstructorSeal={getInstructorSeal}
              onRequestSignature={(teacherName, courseId) => {
                setSigModalTarget({ teacherName, courseId, teacherEmail: instructorSealEmail(c, teacherName, substituteRecords) });
              }}
              onClose={() => {
                setViewingDocCourse(null);
                setViewingDocType(null);
              }}
            />
          );
        }

        if (viewingDocType === 'WORK_REGISTER') {
          return (
            <OfficialWorkRegister
              course={c}
              scheduleDays={scheduleDays}
              attendanceRecords={attendanceRecords}
              substituteRecords={substituteRecords}
              getInstructorSeal={getInstructorSeal}
              managerSignature={managerSignature}
              vicePrincipalSignature={vicePrincipalSignature}
              isManagerApproved={isManagerApproved}
              isVicePrincipalApproved={isVicePrincipalApproved}
              onRequestSignature={(teacherName, courseId) => {
                setSigModalTarget({ teacherName, courseId, teacherEmail: instructorSealEmail(c, teacherName, substituteRecords) });
              }}
              onManageSubstitute={(day, targetInst) => {
                handleOpenSubstituteModal(day as ScheduleDay, c, targetInst);
              }}
              onClose={() => {
                setViewingDocCourse(null);
                setViewingDocType(null);
              }}
              onDeleteApprovalDoc={targetDoc ? async () => {
                if (!window.confirm(t('c.afterschool.teacher.AdminPanel.288', { title: c.title }))) {
                  return;
                }
                const res = await deleteAfterschoolApprovalDoc(targetDoc.id);
                if (res.success) {
                  setApprovalDocs((prev) => prev.filter((d) => d.id !== targetDoc.id));
                  setViewingDocCourse(null);
                  setViewingDocType(null);
                  alert(t('c.afterschool.teacher.AdminPanel.289'));
                } else {
                  alert(t('c.afterschool.teacher.AttendanceManagement.19', { error: res.error }));
                }
              } : undefined}
              deleteDocLabel={t('c.afterschool.teacher.OfficialWorkRegister.2')}
              yearSemesterText={afterschoolTermHeader(teacherApplySettings)}
            />
          );
        }

        const handlePrint = () => {
          if (!getInstructorSeal(mainInstructor)) {
            if (confirm(t('c.afterschool.teacher.OfficialWorkRegister.6', { mainInstructor }))) {
              setSigModalTarget({ teacherName: mainInstructor, courseId: c.id });
              return;
            }
          }
          window.print();
        };

        return (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-2 md:p-4 overflow-y-auto backdrop-blur-xs animate-in fade-in duration-200">
            {/* 인쇄 전용 스타일 태그 (A4 세로 방향 및 서식 외 요소 완전 숨김) */}
            <style>{`
              @media print {
                @page {
                  size: A4 portrait;
                  margin: 15mm 12mm 15mm 12mm;
                }
                html, body {
                  margin: 0 !important;
                  padding: 0 !important;
                  width: 100% !important;
                  height: 100% !important;
                  overflow: hidden !important;
                  background: white !important;
                  -webkit-print-color-adjust: exact !important;
                  print-color-adjust: exact !important;
                }
                body * {
                  visibility: hidden !important;
                }
                .print-container-only,
                .print-container-only * {
                  visibility: visible !important;
                }
                .print-container-only {
                  position: absolute !important;
                  left: 0 !important;
                  top: 0 !important;
                  right: 0 !important;
                  width: 100% !important;
                  max-width: 186mm !important;
                  margin: 0 auto !important;
                  padding: 0 !important;
                  border: none !important;
                  box-shadow: none !important;
                  background: white !important;
                  overflow: visible !important;
                  page-break-after: avoid !important;
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                }
                .no-print {
                  display: none !important;
                }
                table {
                  width: 100% !important;
                  border-collapse: collapse !important;
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                }
                tr {
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                }
              }
            `}</style>

            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden border border-slate-200 flex flex-col my-auto">
              {/* Modal Header (인쇄 시 숨김) */}
              <div className="no-print bg-slate-900 px-6 py-4 flex items-center justify-between text-white shrink-0">
                <div className="flex items-center gap-2.5">
                  <DollarSign className="w-5 h-5 text-blue-400" />
                  <div>
                    <h3 className="font-bold text-sm text-white">
                      {t('c.afterschool.teacher.AdminPanel.290', { title: c.title })}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {t('c.afterschool.teacher.AdminPanel.291', { mainInstructor })}{assistantInstructors.length > 0 ? t('c.afterschool.teacher.AdminPanel.293', { assistantInstructors: assistantInstructors.join(', ') }) : ''} {' '}{t('c.afterschool.teacher.AdminPanel.292', { v: c.classroom || '-', classTime: c.classTime })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-1.5 rounded-xl flex items-center gap-1 transition shadow-xs cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> {' '}{t('teacher_afterschool.print_sheet_short')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setViewingDocCourse(null); setViewingDocType(null); }}
                    className="text-slate-400 hover:text-white p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-4 md:p-6 overflow-y-auto space-y-6 flex-1 bg-slate-50">

                {/* 3. 학습준비물 지출증빙 서식 */}
                {viewingDocType === 'EXPENSE_PROOF' && (
                  <div className="space-y-6">
                    {proof ? (
                      <>
                        {/* 서식 1: 영수증 증빙서 */}
                        <div className="bg-white p-6 border border-slate-300 rounded-2xl font-serif space-y-4 text-slate-900 shadow-sm">
                          <h4 className="font-bold text-base text-slate-900 font-sans border-b pb-2">{t('c.afterschool.teacher.AdminPanel.294')}</h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-sans">
                            <div className="space-y-2">
                              <div><span className="text-slate-500">{t('c.afterschool.teacher.AdminPanel.295')}</span> <b>{proof.cardType === 'SCHOOL' ? t('c.afterschool.teacher.CourseManagement.112') : t('c.afterschool.teacher.AdminPanel.296')}</b></div>
                              <div><span className="text-slate-500">{t('c.afterschool.teacher.AdminPanel.297')}</span> <b>{proof.cardOwnerName}</b></div>
                              <div><span className="text-slate-500">{t('c.afterschool.teacher.AdminPanel.298')}</span> <b>{proof.bankInfo || '-'}</b></div>
                              <div><span className="text-slate-500">{t('c.afterschool.teacher.AdminPanel.299')}</span> <b className="text-emerald-700 text-sm">{(proof.spentAmount || 0).toLocaleString()} VND</b></div>
                            </div>
                            <div>
                              <span className="text-slate-500 text-xs block mb-1">{t('c.afterschool.teacher.AdminPanel.300')}</span>
                              {proof.receiptImageUrl ? (
                                <img src={proof.receiptImageUrl} alt={t('c.teacher.inspection.InspectionForm.18')} className="max-h-48 rounded-xl border object-contain bg-slate-50 p-1" />
                              ) : (
                                <div className="h-32 bg-slate-100 rounded-xl border border-dashed flex items-center justify-center text-slate-400 text-xs">
                                  {t('c.afterschool.teacher.AdminPanel.301')}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* 서식 2: 물품 검수 조서 */}
                        <div className="bg-white p-6 border border-slate-300 rounded-2xl font-serif space-y-4 text-slate-900 shadow-sm">
                          <h4 className="font-bold text-base text-slate-900 font-sans border-b pb-2">{t('c.afterschool.teacher.AdminPanel.302')}</h4>
                          <div className="text-xs text-slate-600 space-y-1 font-sans">
                            <div>{t('c.afterschool.teacher.AdminPanel.303')}{' '} <b>{proof.businessName || '2026 방과후학교'}</b> {' '}{t('c.afterschool.teacher.AdminPanel.304')}{' '} <b>{proof.supplierName || '-'}</b></div>
                            <div>{t('c.afterschool.teacher.AdminPanel.306')}{' '} <b>{proof.deliveryDate || '-'}</b> {' '}{t('c.afterschool.teacher.AdminPanel.307')}{' '} <b>{proof.inspectionDate || '-'}</b></div>
                          </div>
                          <table className="w-full border-collapse border border-slate-800 text-xs text-center font-sans">
                            <thead className="bg-slate-100 font-bold">
                              <tr>
                                <th className="border border-slate-800 p-1.5">{t('c.afterschool.teacher.CourseManagement.136')}</th>
                                <th className="border border-slate-800 p-1.5">{t('c.afterschool.teacher.AdminPanel.308')}</th>
                                <th className="border border-slate-800 p-1.5">{t('c.teacher.inspection.InspectionItemsSection.3')}</th>
                                <th className="border border-slate-800 p-1.5">{t('c.afterschool.teacher.AdminPanel.309')}</th>
                                <th className="border border-slate-800 p-1.5">{t('c.afterschool.teacher.CourseManagement.138')}</th>
                                <th className="border border-slate-800 p-1.5">{t('c.afterschool.teacher.AdminPanel.310')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(proof.items || []).map((it, i) => (
                                <tr key={i} className="h-7">
                                  <td className="border border-slate-800 font-bold">{it.name}</td>
                                  <td className="border border-slate-800">{it.modelName || '-'}</td>
                                  <td className="border border-slate-800">{it.unit || 'EA'}</td>
                                  <td className="border border-slate-800">{it.contractQty}</td>
                                  <td className="border border-slate-800 font-bold text-emerald-700">{it.inspectedQty}</td>
                                  <td className="border border-slate-800 font-mono">{(it.amount || 0).toLocaleString()}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <div className="flex justify-between text-xs pt-2 text-slate-600 font-sans">
                            <div>{t('c.afterschool.teacher.AdminPanel.311')}{' '} <b>{proof.inspectorName || '-'}</b></div>
                            <div>{t('c.afterschool.teacher.AdminPanel.312')}{' '} <b>{proof.witnessName || '-'}</b></div>
                          </div>
                        </div>

                        {/* 서식 3: 검수 사진 */}
                        {proof.inspectionPhotos && proof.inspectionPhotos.length > 0 && (
                          <div className="bg-white p-6 border border-slate-300 rounded-2xl font-serif space-y-4 text-slate-900 shadow-sm">
                            <h4 className="font-bold text-base text-slate-900 font-sans border-b pb-2">{t('c.afterschool.teacher.AdminPanel.313')}</h4>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-sans">
                              {proof.inspectionPhotos.map((url, i) => (
                                <img key={i} src={url} alt={t('c.afterschool.teacher.AdminPanel.314', { v: i+1 })} className="w-full h-32 object-cover rounded-xl border" />
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 text-slate-400 text-xs">
                        <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        {t('c.afterschool.teacher.AdminPanel.315')}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="border-t border-slate-200 px-6 py-4 flex justify-between items-center bg-white shrink-0">
                <div>
                  {targetDoc && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(t('c.afterschool.teacher.AdminPanel.288', { title: c.title }))) {
                          return;
                        }
                        const res = await deleteAfterschoolApprovalDoc(targetDoc.id);
                        if (res.success) {
                          setApprovalDocs((prev) => prev.filter((d) => d.id !== targetDoc.id));
                          setViewingDocCourse(null);
                          setViewingDocType(null);
                          alert(t('c.afterschool.teacher.AdminPanel.289'));
                        } else {
                          alert(t('c.afterschool.teacher.AttendanceManagement.19', { error: res.error }));
                        }
                      }}
                      className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      <span>{t('c.afterschool.teacher.OfficialWorkRegister.2')}</span>
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => { setViewingDocCourse(null); setViewingDocType(null); }}
                    className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition shadow cursor-pointer"
                  >
                    {t('c.afterschool.teacher.OfficialWorkRegister.19')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ─── 관리자 결근·대강(보결) 등록/수정 창 ─── */}
      {isSubModalOpen && subTargetDay && viewingDocCourse && (
        <SubstituteModal
          course={viewingDocCourse}
          day={subTargetDay}
          substituteRecords={substituteRecords}
          initialTarget={subTargetInstructor}
          onClose={() => setIsSubModalOpen(false)}
          zClassName="z-[130]"
        />
      )}

      {/* 강사 서명/도장 등록 모달 */}
      {sigModalTarget && (
        <SignatureRegisterModal
          open={!!sigModalTarget}
          onOpenChange={(open) => !open && setSigModalTarget(null)}
          teacherName={sigModalTarget.teacherName}
          teacherEmail={sigModalTarget.teacherEmail}
          courseId={sigModalTarget.courseId}
          onSuccess={() => {
            getTeacherSignatureBook().then(setSigBook).catch(() => {});
          }}
        />
      )}

      {/* 단계 전환 확인·결과 안내 창 */}
      {appDialog}

      </div>
    </div>
  );
};
