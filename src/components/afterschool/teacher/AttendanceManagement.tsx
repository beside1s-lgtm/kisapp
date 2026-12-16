import React, { useState, useRef, useEffect } from 'react';
import type { Course, Enrollment, AttendanceRecord, Student, SyllabusSession, SubmittedApprovalDoc, SubstituteRecord } from '@/lib/afterschool/types';
import { generateCalendarSchedule, generateCalendarScheduleByDateRange, ScheduleDay, getCourseSessionsPerClass, extractHolidayDatesFromEvents } from '@/lib/afterschool/schedule';
import {
  Printer, Calendar, X, FileSpreadsheet,
  Send, FileText,
  Users, Package, AlertCircle, ChevronLeft, ChevronRight,
  Phone, CheckCircle2, CheckCheck, UserPlus, UserMinus, Edit3, Trash2, Share2, XCircle
} from 'lucide-react';
import { exportAttendanceToExcel } from '@/lib/afterschool/excel';
import { getTeacherApplySettings, saveTeacherApplySettings, onTeacherApplySettingsUpdate, submitAfterschoolApprovalDoc, deleteAfterschoolApprovalDoc, onSubstituteRecordsUpdate, saveSubstituteRecord, deleteSubstituteRecord, onDocConfigUpdate, getDocConfig } from '@/lib/services/settingsService';
import { onAllHomeroomAttendanceByDateUpdate, type HomeroomAttendanceRecord } from '@/lib/services/homeroomAttendanceSync';
import { DEFAULT_ACADEMIC_CALENDAR_CONFIG } from '@/lib/services/academicCalendarService';
import type { DocConfig, UserProfile } from '@/lib/types';
import { collectCourseSignatures, findTeacherSignature, findSignatureFromRecords, getTeacherSignatureBook, instructorSealEmail, type TeacherSignatureBook } from '@/lib/teachers/teacherRegistry';
import { SignatureRegisterModal } from './SignatureRegisterModal';
import { SubstituteModal } from './SubstituteModal';
import { afterschoolDayMark, afterschoolTermHeader } from '@/lib/afterschool/attendanceMarks';
import { EVIDENCE_STAGE_LABEL, canTeacherRecall, evidenceStage } from '@/lib/afterschool/evidenceApproval';
import { isActualSignature } from '@/lib/safety/stampHelper';
import { OfficialAttendanceSheet } from './OfficialAttendanceSheet';
import { OfficialWorkRegister } from './OfficialWorkRegister';
import { useTranslation } from '@/hooks/use-translation';
import { useLanguage } from '@/contexts/language-context';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { extractEnglishNameFromEmail } from '@/lib/services/masterStudentService';

import type { MasterStudent } from '@/lib/types/masterStudent';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { formatStandardBusNo } from '@/lib/utils';
import { formatBusNo } from '@/lib/afterschool/excel';

interface AttendanceManagementProps {
  courses: Course[];
  selectedCourseId?: string;
  setSelectedCourseId?: (id: string) => void;
  activeSubTab?: 'studentSheet' | 'teacherAttendance' | 'batchApproval';
  setActiveSubTab?: (tab: 'studentSheet' | 'teacherAttendance' | 'batchApproval') => void;
  enrollments: Enrollment[];
  attendanceRecords: AttendanceRecord[];
  setAttendanceRecords: React.Dispatch<React.SetStateAction<AttendanceRecord[]>>;
  studentsList?: Student[];
  masterStudents?: MasterStudent[];
  routes?: any[];
  buses?: any[];
  approvalDocs: SubmittedApprovalDoc[];
  setApprovalDocs: React.Dispatch<React.SetStateAction<SubmittedApprovalDoc[]>>;
}

type MarkSymbol = 'O' | 'V' | 'X' | '';

// 대한민국 학교 공식 붉은색 원형 직인/서명 컴포넌트
// [사용자 요구사항]: 인쇄 시 도장은 지름 1.5cm의 원, 서명(사인)은 가로 2.0cm, 세로 1.5cm 이내 실물 규격 적용
export const OfficialSeal: React.FC<{ name: string; signatureUrl?: string; size?: 'sm' | 'md' }> = ({
  name,
  signatureUrl,
  size = 'sm',
}) => {
  const { t } = useTranslation();
  if (isActualSignature(signatureUrl)) {
    return (
      <img
        src={signatureUrl}
        alt={t('c.afterschool.teacher.AttendanceManagement.1', { name })}
        className="object-contain inline-block shrink-0 max-w-[20mm] max-h-[15mm] w-auto h-auto print:max-w-[20mm] print:max-h-[15mm]"
        style={{
          maxWidth: '20mm',
          maxHeight: '15mm',
        }}
      />
    );
  }
  // 등록된 서명이 없으면 효력 없는 가짜 직인 대신, 직접 서명할 점선 원만 남김
  return (
    <span
      className="inline-block rounded-full select-none shrink-0"
      style={{ width: '15mm', height: '15mm', minWidth: '15mm', minHeight: '15mm', border: '1px dashed #94a3b8' }}
      title={t('c.afterschool.teacher.AttendanceManagement.2', { name })}
      aria-label={t('c.afterschool.teacher.AttendanceManagement.3', { name })}
    >
    </span>
  );
};

// =========================================================
// AttendMarkCell: 데스크탑 드롭다운 셀
// =========================================================
const AttendMarkCell: React.FC<{
  mark: string;
  onSelect: (val: MarkSymbol) => void;
  isActiveSession: boolean;
}> = ({ mark, onSelect, isActiveSession }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const ref = useRef<HTMLTableCellElement>(null);

  const handleToggleOpen = () => {
    if (!open && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropUp(spaceBelow < 190);
    }
    setOpen((v) => !v);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  // 해당 요일 미수강 학생 (주 1회 선택 학생)인 경우 비활성화 셀 렌더링
  if (mark === '―') {
    return (
      <td
        className="border-r text-center select-none bg-slate-100/70 text-slate-300 font-bold"
        style={{ minWidth: '36px', padding: '4px 2px' }}
        title={t('c.afterschool.teacher.AttendanceManagement.4')}
      >
        <span className="text-sm">―</span>
      </td>
    );
  }

  let display = '·';
  let colorClass = 'text-slate-300';
  if (mark === 'O' || mark === '○') { display = '○'; colorClass = 'text-emerald-600 font-black'; }
  else if (mark === 'V' || mark === '△') { display = '△'; colorClass = 'text-purple-600 font-black'; }
  else if (mark === 'X' || mark === '×') { display = '×'; colorClass = 'text-rose-600 font-black'; }

  const options: { val: MarkSymbol; label: string; color: string }[] = [
    { val: 'O', label: `○ ${t('teacher_afterschool.mark_attend', '출석')}`, color: 'text-emerald-700 hover:bg-emerald-50' },
    { val: 'V', label: `△ ${t('teacher_afterschool.mark_late', '지각/개별하교')}`, color: 'text-purple-700 hover:bg-purple-50' },
    { val: 'X', label: `× ${t('teacher_afterschool.mark_absent', '결석')}`, color: 'text-rose-700 hover:bg-rose-50' },
    { val: '', label: `· ${t('teacher_afterschool.mark_none', '미체크')}`, color: 'text-slate-500 hover:bg-slate-50' },
  ];

  return (
    <td
      ref={ref}
      className={`relative border-r text-center select-none cursor-pointer transition
        ${isActiveSession ? 'bg-indigo-50/50' : ''}`}
      style={{ minWidth: '36px', padding: '4px 2px' }}
      onClick={handleToggleOpen}
    >
      <span className={`text-sm ${colorClass}`}>{display}</span>
      {open && (
        <div className={`absolute z-50 left-1/2 -translate-x-1/2 ${
          dropUp ? 'bottom-full mb-1' : 'top-full mt-1'
        } bg-white border border-slate-200 rounded-xl shadow-2xl min-w-max overflow-hidden ring-1 ring-black/5`}>
          {options.map((opt) => (
            <button
              key={opt.val}
              className={`w-full text-left px-4 py-2 text-xs font-bold ${opt.color} transition`}
              onMouseDown={(e) => {
                e.stopPropagation();
                onSelect(opt.val);
                setOpen(false);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </td>
  );
};

// =========================================================
// MobileMarkButton: 모바일 단일 차시 출결 버튼 (1터치 즉시 순환 토글)
// 미체크(·) -> 출석(○) -> 지각/개별(△) -> 결석(×) -> 미체크 순환
// =========================================================
const MobileMarkButton: React.FC<{
  studentId: string;
  sessionNo: number;
  mark: string;
  onSelect: (val: MarkSymbol) => void;
  dropUp?: boolean;
}> = ({ mark, onSelect, dropUp = false }) => {
  const { t } = useTranslation();

  // 해당 요일 미수강 학생인 경우 비활성화 버튼 렌더링
  if (mark === '―') {
    return (
      <div
        className="flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs bg-slate-100 text-slate-400 min-w-[78px] justify-center select-none border border-slate-200"
        title={t('c.afterschool.teacher.AttendanceManagement.4')}
      >
        <span>{t('teacher_afterschool.mark_not_enrolled', '미수강 (―)')}</span>
      </div>
    );
  }

  // 1터치 순환 토글 핸들러: 미체크('') -> 출석('O') -> 지각('V') -> 결석('X') -> 미체크('')
  const handleCycleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!mark || mark === '' || mark === '―') {
      onSelect('O');
    } else if (mark === 'O' || mark === '○') {
      onSelect('V');
    } else if (mark === 'V' || mark === '△') {
      onSelect('X');
    } else {
      onSelect('');
    }
  };

  const getDisplay = () => {
    if (mark === 'O' || mark === '○') {
      return { symbol: '○', bg: 'bg-emerald-500 hover:bg-emerald-600', text: 'text-white border-emerald-600', label: t('teacher_afterschool.mark_attend', '출석') };
    }
    if (mark === 'V' || mark === '△') {
      return { symbol: '△', bg: 'bg-purple-600 hover:bg-purple-700', text: 'text-white border-purple-700', label: t('teacher_afterschool.mark_late', '지각/개별') };
    }
    if (mark === 'X' || mark === '×') {
      return { symbol: '×', bg: 'bg-rose-500 hover:bg-rose-600', text: 'text-white border-rose-600', label: t('teacher_afterschool.mark_absent', '결석') };
    }
    return { symbol: '·', bg: 'bg-slate-100 hover:bg-slate-200', text: 'text-slate-500 border-slate-300', label: t('teacher_afterschool.mark_none', '미체크') };
  };

  const { symbol, bg, text, label } = getDisplay();

  return (
    <button
      type="button"
      onClick={handleCycleClick}
      className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-sm transition-all active:scale-95 shadow-2xs border min-w-[78px] justify-center cursor-pointer select-none ${bg} ${text}`}
      title={t('c.afterschool.teacher.AttendanceManagement.5')}
    >
      <span className="text-base leading-none font-black">{symbol}</span>
      <span className="text-xs font-extrabold">{label}</span>
    </button>
  );
};

// =========================================================
// Main Component
// =========================================================
export const AttendanceManagement: React.FC<AttendanceManagementProps> = ({
  courses,
  selectedCourseId: externalSelectedCourseId,
  setSelectedCourseId: externalSetSelectedCourseId,
  activeSubTab: externalActiveSubTab,
  setActiveSubTab: externalSetActiveSubTab,
  enrollments,
  attendanceRecords,
  setAttendanceRecords,
  studentsList = [],
  masterStudents = [],
  routes = [],
  buses = [],
  approvalDocs,
  setApprovalDocs,
}) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const isEnglish = language === 'en';
  const [internalSelectedCourseId, setInternalSelectedCourseId] = useState<string>(courses?.[0]?.id || 'c1');
  const selectedCourseId = externalSelectedCourseId || internalSelectedCourseId;
  const setSelectedCourseId = externalSetSelectedCourseId || setInternalSelectedCourseId;

  const [internalActiveSubTab, setInternalActiveSubTab] = useState<'studentSheet' | 'teacherAttendance' | 'batchApproval'>('studentSheet');
  const activeSubTab = externalActiveSubTab || internalActiveSubTab;
  const setActiveSubTab = externalSetActiveSubTab || setInternalActiveSubTab;
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isWorkRegisterPrintModalOpen, setIsWorkRegisterPrintModalOpen] = useState(false);
  const [activeSessionNo, setActiveSessionNo] = useState<number>(1);

  // 학생 카드 모달 팝업 상태 (요청 6: 학생 이름 클릭 시 사진/학년/반/이름/버스번호/학부모연락처 팝업)
  const [modalStudent, setModalStudent] = useState<{
    photoUrl: string;
    name: string;
    rawName?: string;
    nameEn?: string;
    grade: string;
    classNum: string;
    studentNum: string;
    busNo: string;
    contact: string;
    busesByDay?: Record<string, string>;
    targetDayKo?: string;
    targetDayEn?: string;
  } | null>(null);

  const [stageStatus, setStageStatus] = useState<string>('RECRUITING');
  const [substituteRecords, setSubstituteRecords] = useState<SubstituteRecord[]>([]);
  const [isSubModalOpen, setIsSubModalOpen] = useState<boolean>(false);
  const [subTargetDay, setSubTargetDay] = useState<ScheduleDay | null>(null);
  const [subTargetInstructor, setSubTargetInstructor] = useState<string>('');
  const [sigBook, setSigBook] = useState<TeacherSignatureBook | null>(null);
  const [sigModalTarget, setSigModalTarget] = useState<{ teacherName: string; teacherEmail?: string; courseId?: string } | null>(null);

  useEffect(() => {
    getTeacherSignatureBook().then(setSigBook).catch(console.error);

    getTeacherApplySettings().then(settings => {
      if (settings?.afterschoolStageStatus) {
        setStageStatus(settings.afterschoolStageStatus);
      }
    });
    const unsubSubs = onSubstituteRecordsUpdate((data) => {
      setSubstituteRecords(data);
    });
    return () => unsubSubs();
  }, []);

  const handleActivateOperating = async () => {
    await saveTeacherApplySettings({ afterschoolStageStatus: 'OPERATING' });
    setStageStatus('OPERATING');
    alert(t('c.afterschool.teacher.AttendanceManagement.6'));
  };

  const { profile } = useAuth();
  const { toast } = useToast();
  const currentCourse = courses.find((c) => c.id === selectedCourseId) || courses[0];

  // 외부 강사용 공유 출석부 링크 복사 핸들러
  const handleCopyShareLink = () => {
    if (!currentCourse?.id) return;
    const shareUrl = `${window.location.origin}/attendance/share/${currentCourse.id}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      toast({
        title: t('teacher_afterschool.toast_share_copied', '공유 링크 복사 완료'),
        description: t('teacher_afterschool.toast_share_desc', '외부 강사용 출석부 링크가 클립보드에 복사되었습니다.'),
      });
    }).catch(() => {
      // clipboard API 실패 시 fallback
      const el = document.createElement('textarea');
      el.value = shareUrl;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      toast({ title: t('teacher_afterschool.toast_share_copied', '공유 링크 복사 완료'), description: shareUrl });
    });
  };

  // 보결/결근 등록 및 수정 핸들러
  // 결근·대강 등록 창: 강사 칸에서 열면 그 강사, 날짜 칸에서 열면 결근 강사를 직접 고른다 (자동으로 주강사를 결근 처리하지 않음)
  const handleOpenSubstituteModal = (day: ScheduleDay, targetInst?: string) => {
    setSubTargetDay(day);
    setSubTargetInstructor(targetInst || '');
    setIsSubModalOpen(true);
  };

  
  // 부장/교감 결재 문서 승인 상태 연동
  const targetApprovalDoc = approvalDocs.find((d) => d.courseId === currentCourse?.id);
  const isManagerApproved = targetApprovalDoc?.status === 'APPROVED' || (targetApprovalDoc as any)?.managerApproved;
  const isVicePrincipalApproved = targetApprovalDoc?.status === 'APPROVED' && (targetApprovalDoc as any)?.vicePrincipalApproved;

  // 강사별 서명(도장) 조회 (타 강사에게 관리자/로그인유저 도장 fallback 오출력 방지)
  const getInstructorSeal = (instName: string): string => {
    if (!instName) return '';
    const cleanName = instName.trim();
    // 1) 상신 때 서류에 담긴 강사별 서명  2) 시스템 설정(사용자 관리)에 등록된 그 강사 본인의 서명
    //    (상신한 사람·로그인한 사람의 도장을 다른 강사 칸에 넣지 않는다)
    const docSigs = (targetApprovalDoc as any)?.instructorSignatures;
    // 서류에 담긴 값이 빈 이미지·가상 도장이면 계정에 등록된 실제 서명을 가리지 않도록 건너뜀
    if (docSigs && isActualSignature(docSigs[cleanName])) return docSigs[cleanName];
    // 3) 보결 강사 등: 다른 강좌에 연결된 그 강사 계정·다른 강좌 증빙서류에 담긴 서명
    return (
      findTeacherSignature(sigBook, cleanName, instructorSealEmail(currentCourse, cleanName, substituteRecords)) ||
      findSignatureFromRecords(sigBook, cleanName, approvalDocs as any, courses)
    );
  };

  const instructorSignature = getInstructorSeal(currentCourse?.instructorName || '');
  const managerSignature = isManagerApproved ? ((targetApprovalDoc as any)?.managerSignature || '') : '';
  const vicePrincipalSignature = isVicePrincipalApproved ? ((targetApprovalDoc as any)?.vicePrincipalSignature || '') : '';

  // 확정 수강생만 필터링 (대기자 WAITING 제외)
  const courseStudents = enrollments.filter(
    (e) => e.courseId === currentCourse?.id && e.status === 'ENROLLED'
  );

  const tableContainerRef = useRef<HTMLDivElement>(null);
  const sessionScrollRef = useRef<HTMLDivElement>(null);
  // 최신 attendanceRecords를 타이머 콜백에서 읽기 위한 ref (stale closure 방지)
  const attendanceRecordsRef = useRef(attendanceRecords);
  // 자동 출석 초기화가 완료된 dayKey 추적 (중복 초기화 방지)
  const autoInitializedDaysRef = useRef<Set<string>>(new Set());

  // 오늘 날짜("YYYY-MM-DD")와 가장 가까운 회차 자동 탐색
  const findInitialDayIndex = (days: ScheduleDay[]): number => {
    if (!days || days.length === 0) return 1;
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;

    // 1) 오늘 날짜와 정확히 일치하는 회차 탐색
    const exactMatch = days.find(d => d.fullDate === todayStr);
    if (exactMatch) return exactMatch.dayIndex;

    // 2) 오늘 이후 가장 빠른 다음 수업일 탐색
    const upcoming = days.find(d => d.fullDate >= todayStr);
    if (upcoming) return upcoming.dayIndex;

    // 3) 모든 수업이 지난 경우 마지막 회차, 아직 개강 전이면 1회차
    const past = [...days].reverse().find(d => d.fullDate <= todayStr);
    if (past) return past.dayIndex;

    return 1;
  };

  // 기본 학기 시작일 fallback (현재 연도 및 학기에 자동 맞춤: 8~1월은 2학기, 2~7월은 1학기)
  const defaultSemesterStartDate = React.useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    return (m >= 8 || m === 1) ? `${y}-08-24` : `${y}-03-02`;
  }, []);

  // 마스터 설정 구독 (operatingStartDate, operatingEndDate, allowedDays)
  // 로컬 캐시를 초기 상태로 사용하여 첫 렌더링 시 3월 출석부 깜빡임(지연)을 원천 차단
  const [masterSettings, setMasterSettings] = useState<any>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('kis_afterschool_master_settings');
        if (cached) return JSON.parse(cached);
      } catch {}
    }
    return null;
  });
  const [docConfig, setDocConfig] = useState<DocConfig | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('kis_doc_config');
        if (cached) return JSON.parse(cached);
      } catch {}
    }
    return null;
  });

  // 강좌 설정 기반 달력 스케줄 자동 산출 ([이슈 4] 운영기간 연동)
  const sessionsPerClass = currentCourse?.sessionsPerClass || 2;
  const operatingWeeks = currentCourse?.operatingWeeks || 20;
  const classDays = currentCourse?.classDays || ['월'];
  const startDateStr = currentCourse?.startDate || masterSettings?.operatingStartDate || defaultSemesterStartDate;

  useEffect(() => {
    getTeacherApplySettings().then(s => {
      if (s) {
        setMasterSettings(s);
        try { localStorage.setItem('kis_afterschool_master_settings', JSON.stringify(s)); } catch {}
      }
    });
    getDocConfig().then(c => {
      if (c) {
        setDocConfig(c as DocConfig);
        try { localStorage.setItem('kis_doc_config', JSON.stringify(c)); } catch {}
      }
    });

    const unsub = onTeacherApplySettingsUpdate((s) => {
      if (s) {
        setMasterSettings(s);
        try { localStorage.setItem('kis_afterschool_master_settings', JSON.stringify(s)); } catch {}
      }
    });
    const unsubDoc = onDocConfigUpdate((c) => {
      if (c) {
        setDocConfig(c as DocConfig);
        try { localStorage.setItem('kis_doc_config', JSON.stringify(c)); } catch {}
      }
    });
    return () => {
      unsub();
      unsubDoc();
    };
  }, []);

  const holidayDates = React.useMemo(() => {
    return extractHolidayDatesFromEvents(docConfig?.academicCalendar?.events || DEFAULT_ACADEMIC_CALENDAR_CONFIG.events || []);
  }, [docConfig]);

  // 운영기간 기반 달력 생성 (마스터 설정 우선, fallback: operatingWeeks 기반)
  const scheduleDays: ScheduleDay[] = React.useMemo(() => {
    const opStart = masterSettings?.operatingStartDate || '';
    const opEnd = masterSettings?.operatingEndDate || '';
    // 강좌의 classDays 우선, 없으면 마스터 allowedDays fallback
    const effectiveDays = (classDays && classDays.length > 0) ? classDays : (masterSettings?.allowedDays || ['월']);
    const effectiveSessions = getCourseSessionsPerClass(currentCourse, masterSettings?.sessionsPerClass || 2);

    if (opStart && opEnd) {
      // 운영기간 내의 날짜 범위를 달력에 사용 (학사일정 공휴일/휴업일 전개 반영)
      return generateCalendarScheduleByDateRange(opStart, opEnd, effectiveDays, effectiveSessions, holidayDates);
    }
    // fallback: 기존 operatingWeeks 기반 방식 (기본 학기 시작일 반영)
    return generateCalendarSchedule(startDateStr, operatingWeeks, effectiveDays, effectiveSessions, holidayDates);
  }, [masterSettings?.operatingStartDate, masterSettings?.operatingEndDate, masterSettings?.allowedDays, masterSettings?.sessionsPerClass, classDays, currentCourse, holidayDates, startDateStr, operatingWeeks]);

  // 최초 로드 및 강좌 변경 시 오늘 날짜 수업 회차로 자동 이동
  useEffect(() => {
    if (scheduleDays.length > 0) {
      const targetIdx = findInitialDayIndex(scheduleDays);
      setActiveSessionNo(targetIdx);
      setTimeout(() => {
        const btn = document.getElementById(`session-btn-${targetIdx}`);
        if (btn) {
          btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
        if (tableContainerRef.current) {
          const thElem = document.getElementById(`day-th-${targetIdx}`);
          if (thElem) {
            thElem.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
          }
        }
      }, 150);
    }
  }, [selectedCourseId, scheduleDays.length]);

  // attendanceRecords prop 변경 시 ref 동기화 (타이머 콜백에서 stale closure 방지)
  useEffect(() => {
    attendanceRecordsRef.current = attendanceRecords;
  }, [attendanceRecords]);

  // 강좌 변경 시 자동 초기화 완료 목록 리셋
  useEffect(() => {
    autoInitializedDaysRef.current = new Set();
  }, [currentCourse?.id]);

  const activeDay = scheduleDays.find((d) => d.dayIndex === activeSessionNo) || scheduleDays[0];

  // 활성 회차(activeDay)의 담임 일일 출석 데이터 실시간 구독 (단방향 상속용)
  const [homeroomAttendanceRecords, setHomeroomAttendanceRecords] = useState<HomeroomAttendanceRecord[]>([]);

  useEffect(() => {
    const targetDate = activeDay?.fullDate;
    if (!targetDate) {
      setHomeroomAttendanceRecords([]);
      return;
    }

    const unsub = onAllHomeroomAttendanceByDateUpdate(targetDate, (records) => {
      setHomeroomAttendanceRecords(records || []);
    });
    return () => unsub();
  }, [activeDay?.fullDate]);

  // 엑셀 내보내기 및 호환용 sessions 맵핑
  const sessions: SyllabusSession[] = scheduleDays.flatMap((day) =>
    day.sessionNos.map((sNo) => ({
      sessionNo: sNo,
      dateStr: day.dateStr,
    }))
  );

  // 회차 클릭 시 자동 스크롤 핸들러
  const handleSelectDay = (dayIndex: number) => {
    setActiveSessionNo(dayIndex);
    setTimeout(() => {
      const btn = document.getElementById(`session-btn-${dayIndex}`);
      if (btn) {
        btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
      if (!tableContainerRef.current) return;
      const thElem = document.getElementById(`day-th-${dayIndex}`);
      if (thElem) {
        const container = tableContainerRef.current;
        const thLeft = thElem.offsetLeft;
        const thWidth = thElem.offsetWidth;
        const containerWidth = container.clientWidth;
        const scrollTarget = Math.max(0, thLeft - (containerWidth / 2) + (thWidth / 2));
        container.scrollTo({ left: scrollTarget, behavior: 'smooth' });
      }
    }, 50);
  };

  // 한글 요일 파싱 헬퍼 (예: "09/09(월)" -> "월")
  const getDayKor = (day: ScheduleDay): string => {
    if (!day) return '';
    const match = day.dateStr?.match(/\(([월화수목금토일])\)/);
    if (match) return match[1];
    if (day.fullDate) {
      const koreanDays = ['일', '월', '화', '수', '목', '금', '토'];
      const d = new Date(day.fullDate + 'T12:00:00');
      return koreanDays[d.getDay()];
    }
    return '';
  };

  // 학생별 담임 출석 상태 조회 및 방과후 마크 기호 매핑 헬퍼 (단방향 상속)
  const getHomeroomInheritedMark = (studentId: string): string => {
    if (!homeroomAttendanceRecords || homeroomAttendanceRecords.length === 0) return '';
    const cleanStr = (v: any) => String(v || '').replace(/\s+/g, '').toLowerCase();

    // 1. studentId 직접 일치
    let matched = homeroomAttendanceRecords.find(r => r.studentId === studentId);

    // 2. 불일치 시 학생 프로필(마스터 학생 및 이름/학년/반) 매칭
    if (!matched) {
      const student = courseStudents.find(s => s.studentId === studentId);
      if (student) {
        const cName = cleanStr(student.name);
        const tGrade = Number(student.grade);
        const tClass = Number(student.classNum);
        matched = homeroomAttendanceRecords.find(r => {
          if (cleanStr(r.studentName) !== cName) return false;
          if (r.gradeClass) {
            const [g, c] = r.gradeClass.split('-');
            if (tGrade && Number(g) !== tGrade) return false;
            if (tClass && Number(c) !== tClass) return false;
          }
          return true;
        });
      }
    }

    if (!matched) return '';
    if (matched.status === 'ABSENT') return 'X';
    if (matched.status === 'EARLY_LEAVE' || matched.status === 'INDIVIDUAL_DISMISSAL') return 'V';
    // 담임 출석부에서 정상 출석(ATTEND)인 경우 빈값('')을 반환하여 미체크로 두거나 필요 시 기본값 처리
    return '';
  };

  const getDayMark = (studentId: string, dayIndex: number): string => {
    const day = scheduleDays.find((d) => d.dayIndex === dayIndex);
    if (!day) return '';

    // 미수강 요일('―')·출결 기록 기호 — 부장·교감 증빙서류 출력과 같은 함수 (lib/afterschool/attendanceMarks)
    const student = courseStudents.find((s) => s.studentId === studentId);
    const recordMark = afterschoolDayMark(currentCourse.id, student, studentId, day, attendanceRecords);
    if (recordMark !== null) return recordMark;

    // [단방향 상속]: 해당 날짜의 방과후 출결 레코드가 없는 경우 당일 담임 출석부 출결 상태를 기본값으로 상속
    if (activeDay && day.dayIndex === activeDay.dayIndex) {
      const inherited = getHomeroomInheritedMark(studentId);
      if (inherited) return inherited;
    }

    return '';
  };

  // 버스 시스템 결석/개별하교 연동 헬퍼 (날짜 단위)
  // - 'X' (결석), 'V' (개별하교) → kisbus routes/{routeId}/attendance/{fullDate} notBoarding 추가
  // - 'O' (출석), '' (미체크) → notBoarding 해제
  const syncBusAbsenceForDay = async (studentId: string, dayIndex: number, mark: MarkSymbol) => {
    const day = scheduleDays.find((d) => d.dayIndex === dayIndex);
    if (!day) return;
    const student = courseStudents.find((s) => s.studentId === studentId);
    const studentName = student ? student.name : '학생';

    // 주 1회 선택 학생 중 해당 요일 미수강생은 버스 연동 제외
    if (student?.selectedDays && student.selectedDays.length > 0) {
      const dayKor = getDayKor(day);
      if (dayKor && !student.selectedDays.includes(dayKor)) {
        return;
      }
    }

    // 정확한 YYYY-MM-DD 날짜 문자열 사용
    const targetDateStr = day.fullDate || (day.dateStr?.includes('-') ? day.dateStr : new Date().toISOString().split('T')[0]);

    const isAbsent = mark === 'X' || mark === 'V'; // 결석 or 개별하교 모두 버스 미탑승 ('오늘 안 탐')

    try {
      const { doc, setDoc, collection, getDocs, arrayUnion, arrayRemove } = await import('firebase/firestore');
      const { getKisbusDb } = await import('@/lib/kisbus/firebase');
      const kisbusDb = getKisbusDb();

      // 한글 요일 파싱 및 타임존 오차 없는 요일 매핑
      const koreanDayMap: Record<string, string> = {
        '일': 'Sunday', '월': 'Monday', '화': 'Tuesday', '수': 'Wednesday',
        '목': 'Thursday', '금': 'Friday', '토': 'Saturday'
      };
      const dayOfWeekMap: Record<number, string> = {
        0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday'
      };
      const match = day.dateStr.match(/\(([월화수목금토일])\)/);
      const korDay = match ? match[1] : '';
      const targetDayOfWeek = korDay ? koreanDayMap[korDay] : dayOfWeekMap[new Date(day.fullDate + 'T12:00:00').getDay()];
      if (!targetDayOfWeek) return;

      const clean = (str: any) => String(str || '').replace(/\s+/g, '').toLowerCase();
      const targetCleanName = clean(studentName);
      const studentObj = courseStudents.find((s) => s.studentId === studentId);
      const sGrade = Number(studentObj?.grade);
      const sClass = Number(studentObj?.classNum);

      // 스쿨버스 시스템 내 학생 ID 다각도 매핑 (studentId 및 kisbus student.id)
      const matchedBusStudent = (studentsList || []).find((st: any) => {
        if (st.id === studentId) return true;
        const nameMatch = clean(st.name) === targetCleanName || clean(st.nameKo) === targetCleanName || clean(st.nameEn) === targetCleanName;
        const gradeMatch = !sGrade || Number(st.grade) === sGrade;
        const classMatch = !sClass || Number(st.class) === sClass;
        return nameMatch && gradeMatch && classMatch;
      });

      const targetBusStudentIds = Array.from(new Set([
        studentId,
        matchedBusStudent ? matchedBusStudent.id : null,
      ].filter(Boolean) as string[]));

      const routesSnap = await getDocs(collection(kisbusDb, 'routes'));
      let matchedCount = 0;

      for (const routeDoc of routesSnap.docs) {
        const routeData = routeDoc.data();
        if (routeData.dayOfWeek !== targetDayOfWeek) continue;
        const seating: any[] = routeData.seating || [];
        if (!seating.some((s: any) => targetBusStudentIds.includes(s.studentId))) continue;

        const attendanceRef = doc(kisbusDb, 'routes', routeDoc.id, 'attendance', targetDateStr);
        await setDoc(attendanceRef, {
          notBoarding: isAbsent ? arrayUnion(...targetBusStudentIds) : arrayRemove(...targetBusStudentIds),
          ...(isAbsent ? { boarded: arrayRemove(...targetBusStudentIds), disembarked: arrayRemove(...targetBusStudentIds) } : {}),
        }, { merge: true });
        matchedCount++;
      }

      if (matchedCount > 0) {
        const label = mark === 'V' ? t('c.afterschool.teacher.AttendanceManagement.7') : mark === 'X' ? t('c.afterschool.teacher.AttendanceManagement.8') : t('c.afterschool.teacher.AttendanceManagement.9');
        console.log(`[BusSync] ${studentName} ${targetDateStr} [${label}] → kisbus ${matchedCount}개 노선 동기화 완료`);
      }
    } catch (err) {
      console.error('[BusSync] 버스 연동 오류:', err);
    }
  };

  // 날짜(회차) 단위 1회 출결 체크 저장 핸들러
  const handleSetDayMark = (studentId: string, dayIndex: number, nextMark: MarkSymbol) => {
    const day = scheduleDays.find((d) => d.dayIndex === dayIndex);
    if (!day) return;

    // 미수강 요일 학생인 경우 출결 체크 방지
    const student = courseStudents.find((s) => s.studentId === studentId);
    if (student?.selectedDays && student.selectedDays.length > 0) {
      const dayKor = getDayKor(day);
      if (dayKor && !student.selectedDays.includes(dayKor)) {
        return;
      }
    }

    // 버스 결석 연동 전송
    syncBusAbsenceForDay(studentId, dayIndex, nextMark);

    setAttendanceRecords((prev) => {
      // 해당 회차의 모든 차시 레코드 필터 제거
      const filtered = prev.filter(
        (r) => !(r.courseId === currentCourse.id && r.studentId === studentId && day.sessionNos.includes(r.sessionNo || 0))
      );
      if (!nextMark) return filtered;

      // 해당 회차의 모든 차시에 동일한 출결 마크 생성
      const newRecords: AttendanceRecord[] = day.sessionNos.map((sNo) => ({
        id: `att_${currentCourse.id}_${studentId}_s${sNo}`,
        courseId: currentCourse.id,
        studentId,
        sessionNo: sNo,
        date: day.fullDate || day.dateStr, // yyyy-MM-dd 우선 저장 (버스 selectedDate와 형식 통일)
        status: nextMark === 'X' ? 'ABSENT' : 'ATTEND',
        markSymbol: nextMark,
        isIndividualDismissal: nextMark === 'V',
      }));

      return [...filtered, ...newRecords];
    });
  };

  // 현재 활성 회차의 모든 확정 수강생 전원 출석 처리
  // 단, 담임이 결석(ABSENT)/조퇴(EARLY_LEAVE/INDIVIDUAL_DISMISSAL)로 처리한 학생은 출석(O)으로 덮어쓰지 않고 기존 결석/조퇴 상태를 엄격히 보존
  const handleBulkAttendDay = (dayIndex: number) => {
    const day = scheduleDays.find((d) => d.dayIndex === dayIndex);
    if (!day) return;
    const dayKor = getDayKor(day);

    // 해당 요일에 수강하는 학생만 대상 (주 1회 선택 학생 중 미수강 요일 제외)
    const attendingStudents = courseStudents.filter((st) => {
      if (st.selectedDays && st.selectedDays.length > 0 && dayKor) {
        return st.selectedDays.includes(dayKor);
      }
      return true;
    });

    attendingStudents.forEach((st) => {
      const inheritedMark = getHomeroomInheritedMark(st.studentId);
      const isHomeroomAbsent = inheritedMark === 'X';
      const isHomeroomEarlyLeave = inheritedMark === 'V';

      if (isHomeroomAbsent) {
        // 담임 결석 학생: 방과후 결석(X) 및 버스 미탑승 상태 유지
        syncBusAbsenceForDay(st.studentId, dayIndex, 'X');
        setAttendanceRecords((prev) => {
          const filtered = prev.filter(
            (r) => !(r.courseId === currentCourse.id && r.studentId === st.studentId && day.sessionNos.includes(r.sessionNo || 0))
          );
          const newRecords: AttendanceRecord[] = day.sessionNos.map((sNo) => ({
            id: `att_${currentCourse.id}_${st.studentId}_s${sNo}`,
            courseId: currentCourse.id,
            studentId: st.studentId,
            sessionNo: sNo,
            date: day.fullDate || day.dateStr,
            status: 'ABSENT',
            markSymbol: 'X',
            isIndividualDismissal: false,
          }));
          return [...filtered, ...newRecords];
        });
      } else if (isHomeroomEarlyLeave) {
        // 담임 조퇴/개별하교 학생: 방과후 지각/개별(V) 및 버스 미탑승 상태 유지
        syncBusAbsenceForDay(st.studentId, dayIndex, 'V');
        setAttendanceRecords((prev) => {
          const filtered = prev.filter(
            (r) => !(r.courseId === currentCourse.id && r.studentId === st.studentId && day.sessionNos.includes(r.sessionNo || 0))
          );
          const newRecords: AttendanceRecord[] = day.sessionNos.map((sNo) => ({
            id: `att_${currentCourse.id}_${st.studentId}_s${sNo}`,
            courseId: currentCourse.id,
            studentId: st.studentId,
            sessionNo: sNo,
            date: day.fullDate || day.dateStr,
            status: 'ATTEND',
            markSymbol: 'V',
            isIndividualDismissal: true,
          }));
          return [...filtered, ...newRecords];
        });
      } else {
        // 정상 출석 학생: 출석(O) 처리 및 버스 탑승 복구
        syncBusAbsenceForDay(st.studentId, dayIndex, 'O');
        setAttendanceRecords((prev) => {
          const filtered = prev.filter(
            (r) => !(r.courseId === currentCourse.id && r.studentId === st.studentId && day.sessionNos.includes(r.sessionNo || 0))
          );
          const newRecords: AttendanceRecord[] = day.sessionNos.map((sNo) => ({
            id: `att_${currentCourse.id}_${st.studentId}_s${sNo}`,
            courseId: currentCourse.id,
            studentId: st.studentId,
            sessionNo: sNo,
            date: day.fullDate || day.dateStr,
            status: 'ATTEND',
            markSymbol: 'O',
            isIndividualDismissal: false,
          }));
          return [...filtered, ...newRecords];
        });
      }
    });
  };

  // 부장에게 서류 전송
  const handleSendToDeptHead = async () => {
    const already = approvalDocs.find((d) => d.courseId === currentCourse.id && d.status !== 'REJECTED');
    if (already) {
      alert(evidenceStage(already) === 'APPROVED'
        ? t('c.afterschool.teacher.AttendanceManagement.10')
        : t('c.afterschool.teacher.AttendanceManagement.11', { EVIDENCE_STAGE_LABEL: EVIDENCE_STAGE_LABEL[evidenceStage(already)] }));
      return;
    }
    // 강좌의 모든 강사·보결 강사 서명을 각자 시스템 계정에서 가져와 서류에 담는다
    const instructorSignatures = await collectCourseSignatures(currentCourse, substituteRecords).catch((err) => {
      console.warn('[ApprovalDoc] 강사 서명 조회 실패:', err);
      return {} as Record<string, string>;
    });
    const newDoc: SubmittedApprovalDoc = {
      id: `doc_${Date.now()}`,
      courseId: currentCourse.id,
      courseTitle: currentCourse.title,
      instructorName: currentCourse.instructorName || '김강사',
      instructorSignature: instructorSignatures[(currentCourse.instructorName || '').trim()] || '',
      instructorSignatures,
      submittedAt: new Date().toLocaleString('ko-KR'),
      selected: true,
      status: 'PENDING',
      type: 'ATTENDANCE_AND_WORK' as any,
      docType: 'ATTENDANCE' as any,
      title: `${currentCourse.title} 출석부 및 출근부`,
    };
    setApprovalDocs((prev) => [...prev, newDoc]);
    await submitAfterschoolApprovalDoc(newDoc).catch(err => console.error('[ApprovalDoc] Firestore 저장 실패:', err));
    alert(t('c.afterschool.teacher.AttendanceManagement.14', { title: currentCourse.title }));
  };

  const teacherPeriods = [
    { periodRange: '1-2', sessionNos: [1, 2] }, { periodRange: '3-4', sessionNos: [3, 4] },
    { periodRange: '5-6', sessionNos: [5, 6] }, { periodRange: '7-8', sessionNos: [7, 8] },
    { periodRange: '9-10', sessionNos: [9, 10] },
  ];

const getTeacherAttendanceRow = (sNos: number[]) => {
    const records = attendanceRecords.filter(
      (r) => r.courseId === currentCourse.id && sNos.includes(r.sessionNo || 0)
    );
    const hasChecked = records.length > 0;
    const sessionObj = sessions.find((s) => sNos.includes(s.sessionNo));
    const dateStr = hasChecked ? records[0]?.date || sessionObj?.dateStr || '' : sessionObj?.dateStr || '';
    return { hasChecked, dateStr: hasChecked ? `2026/${dateStr}` : '', signed: hasChecked };
  };

  // 요일 한글 <-> 영문 매핑
  const DAY_KO_TO_EN: Record<string, string> = {
    '월': 'Monday', '화': 'Tuesday', '수': 'Wednesday',
    '목': 'Thursday', '금': 'Friday', '토': 'Saturday',
    '일': 'Sunday'
  };

  // 학생 프로필 사진 & 스쿨버스 번호 & 학부모 연락처 통합 연동 헬퍼
  const getStudentInfo = (studentId: string, studentName: string, grade?: any, classNum?: any, enrollment?: Enrollment, targetDay?: any) => {
    const cleanStr = (v: any) => String(v || '').replace(/\s+/g, '').toLowerCase();
    const cName = cleanStr(studentName);
    const tGrade = Number(grade);
    const tClass = Number(classNum);
    const targetEmail = cleanStr(enrollment?.studentEmail || (enrollment as any)?.email);

    // 1. 마스터 학생 매칭 (동명이인 방지: ID/이메일 우선, 이름+학년+반 일치)
    const m = (masterStudents || []).find(ms =>
      (studentId && ms.studentId === studentId) ||
      (targetEmail && ms.studentEmail && cleanStr(ms.studentEmail) === targetEmail) ||
      ((cleanStr(ms.name) === cName || cleanStr(ms.nameKo) === cName || cleanStr(ms.nameEn) === cName) && 
       Number(ms.grade) === tGrade && Number(ms.classNum) === tClass)
    ) || (masterStudents || []).find(ms => {
      // 반 정보 불일치 시 학년 내 고유 학생 구제
      const matchName = cleanStr(ms.name) === cName || cleanStr(ms.nameKo) === cName || cleanStr(ms.nameEn) === cName;
      if (!matchName || Number(ms.grade) !== tGrade) return false;
      const sameNameInGrade = (masterStudents || []).filter(item => 
        (cleanStr(item.name) === cName || cleanStr(item.nameKo) === cName || cleanStr(item.nameEn) === cName) && 
        Number(item.grade) === tGrade
      );
      return sameNameInGrade.length === 1;
    });

    const mEmail = cleanStr(m?.studentEmail);

    // 2. 스쿨버스 학생(studentsList) 매칭 (ID, 이메일, 한글/영문 이름+학년+반 다각도 매칭)
    const s = (studentsList || []).find(st =>
      (studentId && st.id === studentId) ||
      (targetEmail && st.studentEmail && cleanStr(st.studentEmail) === targetEmail) ||
      (mEmail && st.studentEmail && cleanStr(st.studentEmail) === mEmail) ||
      ((cleanStr(st.name) === cName || cleanStr(st.nameKo) === cName || cleanStr(st.nameEn) === cName) && 
       Number(st.grade) === tGrade && Number(st.class) === tClass)
    ) || (studentsList || []).find(st => {
      // 반 정보 불일치 시 학년 내 고유 학생 구제
      const matchName = cleanStr(st.name) === cName || cleanStr(st.nameKo) === cName || cleanStr(st.nameEn) === cName;
      if (!matchName || Number(st.grade) !== tGrade) return false;
      const sameNameInGrade = (studentsList || []).filter(item => 
        (cleanStr(item.name) === cName || cleanStr(item.nameKo) === cName || cleanStr(item.nameEn) === cName) && 
        Number(item.grade) === tGrade
      );
      return sameNameInGrade.length === 1;
    });

    const photoUrl = m?.photoUrl || (s as any)?.photoUrl || (s as any)?.photo || '';

    // [수강 명단 기준 버스 탑승 여부 검증]
    // 사용자의 핵심 워크플로우 원칙: "출석부는 수강 명단에서 정보를 받아 그대로 보여준다"
    // enrollment가 명시적으로 미신청('-' 또는 '미신청' 또는 needsBus === false)이거나,
    // 버스를 신청하지 않은 학생은 스쿨버스 노선(routes)에 다른 노선 배정 데이터가 있더라도 방과후 버스 미탑승으로 처리
    const isExplicitlyNoBus = Boolean(
      (enrollment?.kisbusNo && (enrollment.kisbusNo === '-' || enrollment.kisbusNo === '미신청')) ||
      (enrollment?.afterSchoolBusNo && (enrollment.afterSchoolBusNo === '-' || enrollment.afterSchoolBusNo === '미신청')) ||
      enrollment?.needsBus === false
    );
    const hasBusApplication = Boolean(
      enrollment?.needsBus === true ||
      (enrollment?.kisbusNo && enrollment.kisbusNo !== '-' && enrollment.kisbusNo !== '미신청') ||
      (enrollment?.afterSchoolBusNo && enrollment.afterSchoolBusNo !== '-' && enrollment.afterSchoolBusNo !== '미신청') ||
      (s as any)?.afterSchoolBusNo ||
      (m as any)?.busSummary?.afterSchoolBusNo
    );

    // [방과후 버스 번호 요일별 매핑 로직]
    // 1. routes에서 해당 학생의 요일별 AfterSchool 버스 노선 조회 (단, 수강명단에서 버스를 신청한 학생만 적용)
    const targetId = s?.id || m?.studentId || studentId;
    const busesByDay: Record<string, string> = {}; // { 'Monday': '1호차', 'Wednesday': '37호차' }

    if (!isExplicitlyNoBus && hasBusApplication && routes && routes.length > 0) {
      const assignedRoutes = routes.filter((r) =>
        r.type === 'AfterSchool' &&
        (r.seating || []).some((seat: any) => 
          seat.studentId === targetId || 
          (s?.id && seat.studentId === s.id) || 
          (studentId && seat.studentId === studentId) ||
          (m?.studentId && seat.studentId === m.studentId)
        )
      );
      assignedRoutes.forEach((r) => {
        const foundBus = (buses || []).find((b: any) => b.id === r.busId);
        const bName = foundBus?.name || formatBusNo(r.busId);
        if (bName && r.dayOfWeek) {
          const rawDay = String(r.dayOfWeek).replace('요일', '').trim();
          const normDayEn = DAY_KO_TO_EN[rawDay] || r.dayOfWeek;
          busesByDay[normDayEn] = formatStandardBusNo(bName);
        }
      });
    }

    // targetDay를 영문/한글 요일명으로 정규화
    let targetDayEn = '';
    let targetDayKo = '';
    if (targetDay) {
      if (typeof targetDay === 'object') {
        if (targetDay.dateStr) {
          const match = targetDay.dateStr.match(/\(([월화수목금토일])\)/);
          if (match) {
            targetDayKo = match[1];
            targetDayEn = DAY_KO_TO_EN[match[1]] || '';
          }
        }
        if (!targetDayEn && targetDay.fullDate) {
          const dayIdx = new Date(targetDay.fullDate + 'T12:00:00').getDay();
          const enList = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          const koList = ['일', '월', '화', '수', '목', '금', '토'];
          targetDayEn = enList[dayIdx];
          targetDayKo = koList[dayIdx];
        }
      } else if (typeof targetDay === 'string') {
        const cleanDay = targetDay.replace('요일', '').trim();
        if (DAY_KO_TO_EN[cleanDay]) {
          targetDayKo = cleanDay;
          targetDayEn = DAY_KO_TO_EN[cleanDay];
        } else {
          targetDayEn = targetDay;
        }
      }
    }

    // 2. 현재 요청된 요일의 버스 번호 엄격 결정
    // [규칙 1] 수강 신청 시 버스 미신청(needsBus === false, kisbusNo === '-') 학생은 무조건 '미탑승'
    // [규칙 2] 특정 회차(targetDayEn)가 지정된 경우:
    //         - 해당 요일의 routes 배정(busesByDay[targetDayEn])이 있으면 해당 버스 번호 표출
    //         - 해당 요일의 routes 배정이 없으면 무조건 '미배정' 표출! (타 요일 배정 버스 fallback 100% 차단)
    // [규칙 3] 요일이 특정되지 않은 경우에만 단일 요일 버스 또는 '요일별' 표출
    let busNo = '';
    if (isExplicitlyNoBus || !hasBusApplication) {
      busNo = '미탑승';
    } else if (targetDayEn) {
      if (busesByDay[targetDayEn]) {
        busNo = formatStandardBusNo(busesByDay[targetDayEn]);
      } else {
        busNo = '미배정';
      }
    } else {
      const assignedBusList = Object.values(busesByDay);
      if (assignedBusList.length === 1) {
        busNo = formatStandardBusNo(assignedBusList[0]);
      } else if (assignedBusList.length > 1) {
        busNo = '요일별';
      } else {
        busNo = '미배정';
      }
    }

    const contact = m?.contact || (s as any)?.parentPhone || (s as any)?.phone || (s as any)?.contact || enrollment?.parentPhone || '';

    // 학생 영문 이름 계산 (우선순위: masterStudent.nameEn -> student.nameEn -> enrollment.nameEn -> 이메일 추출)
    const sEmail = m?.studentEmail || enrollment?.studentEmail || (s as any)?.studentEmail || (s as any)?.email || '';
    const rawEn = m?.nameEn || (s as any)?.nameEn || (enrollment as any)?.nameEn || extractEnglishNameFromEmail(sEmail);
    const nameEn = rawEn ? rawEn.trim() : '';

    // 언어 설정이 영문('en')일 경우 영문 이름을 표시
    const displayName = isEnglish && nameEn ? nameEn : studentName;
    const initialChars = isEnglish && nameEn ? nameEn.slice(0, 2).toUpperCase() : studentName.slice(0, 2);

    return {
      photoUrl,
      busNo,
      busesByDay, // 요일별 배정 정보 맵 제공
      targetDayKo,
      targetDayEn,
      contact: contact ? contact.trim() : '',
      grade: String(m?.grade || grade || '1'),
      classNum: String(m?.classNum || classNum || '1'),
      studentNum: String(m?.studentNum || (s as any)?.number || enrollment?.studentNum || ''),
      name: displayName,
      rawName: studentName,
      nameEn,
      initials: initialChars
    };
  };

  const markDisplay = (mark: string) => {
    if (mark === 'O' || mark === '○') return { symbol: '○', color: 'text-emerald-600 font-black' };
    if (mark === 'V' || mark === '△') return { symbol: '△', color: 'text-purple-600 font-black' };
    if (mark === 'X' || mark === '×') return { symbol: '×', color: 'text-rose-600 font-black' };
    return { symbol: '·', color: 'text-slate-300' };
  };

  // 폐강(CANCELLED)되거나 삭제된 강좌의 서류는 제외하고 유효한 서류만 필터링
  const validCourseIds = new Set(courses.filter((c) => c.status !== 'CANCELLED').map((c) => c.id));
  const validApprovalDocs = approvalDocs.filter((d) => validCourseIds.has(d.courseId));
  const pendingApprovals = validApprovalDocs.filter((d) => d.status === 'PENDING').length;

  // 서류 회수/삭제 핸들러
  const handleDeleteApprovalDoc = async (docId: string, courseTitle: string) => {
    const target = approvalDocs.find((d) => d.id === docId);
    if (target && !canTeacherRecall(target)) {
      alert(t('c.afterschool.teacher.AttendanceManagement.16', { courseTitle }));
      return;
    }
    if (!window.confirm(t('c.afterschool.teacher.AttendanceManagement.17', { courseTitle }))) {
      return;
    }
    const res = await deleteAfterschoolApprovalDoc(docId);
    if (res.success) {
      setApprovalDocs((prev) => prev.filter((d) => d.id !== docId));
      alert(t('c.afterschool.teacher.AttendanceManagement.18'));
    } else {
      alert(t('c.afterschool.teacher.AttendanceManagement.19', { error: res.error }));
    }
  };

  if (!courses || courses.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-300">
        <div className="p-3 bg-slate-100 rounded-full text-slate-400 mb-3">
          <Users className="h-8 w-8" />
        </div>
        <p className="text-sm font-bold text-slate-800">{t('c.afterschool.teacher.AttendanceManagement.20')}</p>
        <p className="text-xs text-slate-500 mt-1">{t('c.afterschool.teacher.AttendanceManagement.21')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">

      {/* ===== TAB 1: STUDENT ATTENDANCE ===== */}
      {activeSubTab === 'studentSheet' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Session header / controls */}
          <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2">
            {/* Active session / Day display (반응형: 모바일은 2줄로 분리하여 줄바꿈 찌그러짐 원천 방지) */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="font-bold text-slate-800 text-sm whitespace-nowrap">
                    {activeDay?.dateStr || ''}
                    <span className="text-slate-500 font-normal text-xs ml-1.5 whitespace-nowrap">
                      ({activeDay?.dayIndex || 1}{t('teacher_afterschool.round_suffix', '회차')} / {activeDay?.startSessionNo}~{activeDay?.endSessionNo}{t('teacher_afterschool.session_suffix', '차시')})
                    </span>
                  </span>
                </div>
                {/* 모바일 화면에서 우측에 회차 네비게이션 배치 */}
                <div className="flex items-center gap-1 shrink-0 sm:hidden">
                  <button
                    onClick={() => handleSelectDay(Math.max(1, activeSessionNo - 1))}
                    disabled={activeSessionNo <= 1}
                    className="p-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 transition cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs text-slate-500 font-mono px-1 whitespace-nowrap">
                    {activeSessionNo}/{scheduleDays.length}
                    <span className="text-[10px] ml-0.5">{t('teacher_afterschool.round_suffix', '회차')}</span>
                  </span>
                  <button
                    onClick={() => handleSelectDay(Math.min(scheduleDays.length, activeSessionNo + 1))}
                    disabled={activeSessionNo >= scheduleDays.length}
                    className="p-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 transition cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 데스크톱용 회차 네비게이션 및 수강 확정생 배지 */}
              <div className="hidden sm:flex items-center gap-1">
                <span className="bg-emerald-100 text-emerald-800 font-extrabold text-[11px] px-2 py-0.5 rounded-full mr-1 whitespace-nowrap">
                  {t('teacher_afterschool.enrolled_count', { count: courseStudents.length, defaultValue: t('c.afterschool.teacher.AttendanceManagement.22', { length: courseStudents.length }) })}
                </span>
                <button
                  onClick={() => handleSelectDay(Math.max(1, activeSessionNo - 1))}
                  disabled={activeSessionNo <= 1}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 transition cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs text-slate-500 font-mono px-1 whitespace-nowrap">
                  {activeSessionNo}/{scheduleDays.length}{t('teacher_afterschool.round_suffix', '회차')}
                </span>
                <button
                  onClick={() => handleSelectDay(Math.min(scheduleDays.length, activeSessionNo + 1))}
                  disabled={activeSessionNo >= scheduleDays.length}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 transition cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 모바일 전용: 확정생 배지와 액션 버튼들을 한 줄로 시원하게 배치 */}
            <div className="flex sm:hidden items-center justify-between gap-1.5 w-full pt-0.5">
              <span className="bg-emerald-100 text-emerald-800 font-extrabold text-[11px] px-2 py-1 rounded-full whitespace-nowrap shrink-0">
                {t('teacher_afterschool.enrolled_count', { count: courseStudents.length, defaultValue: t('c.afterschool.teacher.AttendanceManagement.22', { length: courseStudents.length }) })}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => activeDay && handleBulkAttendDay(activeDay.dayIndex)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white p-1.5 rounded-lg transition shadow-xs shrink-0 flex items-center gap-1 cursor-pointer active:scale-95"
                  title={t('teacher_afterschool.all_present')}
                  aria-label={t('teacher_afterschool.all_present')}
                >
                  <CheckCheck className="w-4 h-4 shrink-0" />
                  <span className="text-[11px] font-bold whitespace-nowrap">{t('teacher_afterschool.all_present')}</span>
                </button>
                <button
                  onClick={handleCopyShareLink}
                  className="bg-sky-600 hover:bg-sky-700 text-white p-1.5 rounded-lg transition shadow-xs shrink-0 flex items-center justify-center cursor-pointer active:scale-95"
                  title={t('teacher_afterschool.share_sheet', '출석부 공유')}
                  aria-label={t('teacher_afterschool.share_sheet', '출석부 공유')}
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                </button>
                <button
                  onClick={() => setIsPrintModalOpen(true)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white p-1.5 rounded-lg transition shadow-xs shrink-0 flex items-center justify-center cursor-pointer active:scale-95"
                  title={t('teacher_afterschool.print_sheet', '출석부 인쇄')}
                  aria-label={t('teacher_afterschool.print_sheet', '출석부 인쇄')}
                >
                  <Printer className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>

            {/* 날짜(회차) 스크롤 영역 (모바일은 가로 100% 온전히 스크롤에 활용) */}
            <div className="flex items-center gap-1.5 sm:gap-2 w-full min-w-0">
              {/* 데스크톱 전용 좌측 고정 액션 버튼 그룹 */}
              <div className="hidden sm:flex items-center gap-1.5 shrink-0 z-10 bg-white pr-1.5 border-r border-slate-200">
                <button
                  onClick={() => activeDay && handleBulkAttendDay(activeDay.dayIndex)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg transition shadow-xs shrink-0 flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
                  title={t('c.afterschool.teacher.AttendanceManagement.23')}
                >
                  <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('teacher_afterschool.all_present')}</span>
                </button>
                <button
                  onClick={handleCopyShareLink}
                  className="bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg transition shadow-xs shrink-0 flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
                  title={t('c.afterschool.teacher.AttendanceManagement.24')}
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('teacher_afterschool.share_sheet', '출석부 공유')}</span>
                </button>
                <button
                  onClick={() => setIsPrintModalOpen(true)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg transition shadow-xs shrink-0 flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
                  title={t('c.afterschool.teacher.AttendanceManagement.25')}
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('teacher_afterschool.print_sheet', '출석부 인쇄')}</span>
                </button>
              </div>

              {/* 날짜(회차) 중심 버튼 스크롤 */}
              <div ref={sessionScrollRef} className="flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2 overflow-x-auto overscroll-x-contain pb-0.5 scroll-smooth">
                {scheduleDays.map((day) => {
                  const isSelected = day.dayIndex === activeSessionNo;
                  const now = new Date();
                  const todayFormatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                  const isToday = day.fullDate === todayFormatted;

                  return (
                    <button
                      key={day.dayIndex}
                      id={`session-btn-${day.dayIndex}`}
                      onClick={() => handleSelectDay(day.dayIndex)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition shrink-0 flex flex-col items-center cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-300'
                          : isToday
                          ? 'bg-amber-50/80 border-2 border-amber-400 text-slate-800 hover:bg-amber-100'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isToday && (
                        <span className={`text-[8.5px] font-black px-1 rounded-xs mb-0.5 ${isSelected ? 'bg-amber-300 text-amber-950' : 'bg-amber-500 text-white'}`}>
                          {t('teacher_afterschool.today', '오늘')}
                        </span>
                      )}
                      <span className="text-xs leading-none font-extrabold">{day.dateStr}</span>
                      <span className="text-[9px] opacity-90 font-normal mt-0.5">
                        {day.dayIndex}{t('teacher_afterschool.round_suffix', '회차')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ===== MOBILE VIEW: Today-session-only list ===== */}
          <div className="block md:hidden divide-y divide-slate-100">
            {courseStudents.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-sm">{t('teacher_afterschool.no_students', '수강 등록된 학생이 없습니다.')}</div>
            ) : (
              courseStudents.map((enrollment, index) => {
                const sInfo = getStudentInfo(enrollment.studentId, enrollment.name, enrollment.grade, enrollment.classNum, enrollment, activeDay);
                const mark = getDayMark(enrollment.studentId, activeSessionNo);
                const isLastTwo = index >= courseStudents.length - 2;

                return (
                  <div key={enrollment.id} className="w-full px-3.5 py-3 flex items-center justify-between gap-3 bg-white hover:bg-slate-50 transition">
                    <button
                      type="button"
                      onClick={() => setModalStudent(sInfo)}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer group overflow-hidden"
                    >
                      <Avatar className="w-10 h-10 rounded-xl border border-slate-200 shrink-0 shadow-2xs">
                        {sInfo.photoUrl ? (
                          <AvatarImage src={sInfo.photoUrl} alt={sInfo.name} className="object-cover rounded-xl" />
                        ) : (
                          <AvatarFallback className="bg-indigo-100 text-indigo-700 font-extrabold text-xs rounded-xl">
                            {sInfo.initials || sInfo.name.slice(0, 2)}
                          </AvatarFallback>
                        )}
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-extrabold text-slate-900 text-sm group-hover:text-indigo-600 transition">
                            {sInfo.name}
                          </span>
                          {isEnglish && sInfo.nameEn && sInfo.rawName && sInfo.name !== sInfo.rawName && (
                            <span className="text-[11px] text-slate-400 font-normal">
                              ({sInfo.rawName})
                            </span>
                          )}
                          {enrollment.selectedDays && enrollment.selectedDays.length > 0 && (
                            <span className="text-[10px] bg-amber-100 text-amber-900 font-black px-1.5 py-0.5 rounded border border-amber-300">
                              {t('c.afterschool.teacher.AttendanceManagement.26', { v: enrollment.selectedDays.join(',') })}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 font-semibold">
                            {sInfo.grade}-{sInfo.classNum}
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                            sInfo.busNo === '미배정'
                              ? 'bg-rose-100 text-rose-800 border border-rose-300 font-extrabold'
                              : sInfo.busNo === '미탑승'
                              ? 'bg-slate-100 text-slate-600 border border-slate-200'
                              : 'bg-sky-100 text-sky-800 border border-sky-200 font-extrabold'
                          }`}>
                            {sInfo.busNo}
                          </span>
                        </div>
                        {sInfo.contact ? (
                          <span className="text-[11px] text-indigo-600 flex items-center gap-0.5 mt-0.5 font-bold">
                            <Phone className="w-3 h-3 shrink-0" />
                            {sInfo.contact}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 block mt-0.5 whitespace-nowrap truncate">
                            {t('teacher_afterschool.no_contact', '연락처 없음 (클릭 시 상세보기)')}
                          </span>
                        )}
                      </div>
                    </button>
                    <div className="shrink-0">
                      <MobileMarkButton
                        studentId={enrollment.studentId}
                        sessionNo={activeSessionNo}
                        mark={mark}
                        onSelect={(val) => handleSetDayMark(enrollment.studentId, activeSessionNo, val)}
                        dropUp={isLastTwo}
                      />
                    </div>
                  </div>
                );
              })
            )}


            {/* Summary footer */}
            {courseStudents.length > 0 && (
              <div className="px-4 py-3 bg-slate-50 flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-bold border-t border-slate-200">
                <span className="text-emerald-700">
                  {t('teacher_afterschool.mark_attend', '출석')} {courseStudents.filter(e => {
                    const m = getDayMark(e.studentId, activeSessionNo);
                    return m === 'O' || m === '○';
                  }).length}
                </span>
                <span className="text-purple-700">
                  {t('teacher_afterschool.mark_late', '지각/개별')} {courseStudents.filter(e => {
                    const m = getDayMark(e.studentId, activeSessionNo);
                    return m === 'V' || m === '△';
                  }).length}
                </span>
                <span className="text-rose-700">
                  {t('teacher_afterschool.mark_absent', '결석')} {courseStudents.filter(e => {
                    const m = getDayMark(e.studentId, activeSessionNo);
                    return m === 'X' || m === '×';
                  }).length}
                </span>
                {courseStudents.some(e => getDayMark(e.studentId, activeSessionNo) === '―') && (
                  <span className="text-slate-500 bg-slate-200/80 px-1.5 py-0.5 rounded text-[11px]">
                    {t('teacher_afterschool.mark_not_enrolled', '미수강')} {courseStudents.filter(e => getDayMark(e.studentId, activeSessionNo) === '―').length}
                  </span>
                )}
                <span className="text-slate-400 ml-auto">
                  {t('teacher_afterschool.mark_none', '미체크')} {courseStudents.filter(e => !getDayMark(e.studentId, activeSessionNo)).length}
                </span>
              </div>
            )}
          </div>

          {/* ===== DESKTOP VIEW: Full grid table ===== */}
          <div ref={tableContainerRef} className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs text-center border-collapse">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b">
                <tr>
                  <th className="p-2 border-r w-8">{t('teacher_afterschool.th_num', '순')}</th>
                  <th className="p-2 border-r w-8">{t('teacher_afterschool.th_grade', '학년')}</th>
                  <th className="p-2 border-r w-8">{t('teacher_afterschool.th_class', '반')}</th>
                  <th className="p-2 border-r w-8">{t('teacher_afterschool.th_student_num', '번')}</th>
                  <th className="p-2 border-r text-center whitespace-nowrap px-3 min-w-[120px]">{t('teacher_afterschool.th_student_info', '학생 (사진/성명)')}</th>
                  {scheduleDays.map((day) => (
                    <th
                      key={day.dayIndex}
                      id={`day-th-${day.dayIndex}`}
                      className={`p-2 border-r min-w-[50px] font-bold cursor-pointer transition hover:bg-indigo-100 ${
                        activeSessionNo === day.dayIndex ? 'bg-indigo-100 text-indigo-900 ring-2 ring-indigo-400 inset-0' : ''
                      }`}
                      onClick={() => handleSelectDay(day.dayIndex)}
                    >
                      <div className="font-extrabold text-[11px]">{day.dateStr}</div>
                      <div className="text-[9px] text-slate-500 font-normal mt-0.5">{day.dayIndex}{t('teacher_afterschool.round_suffix', '회차')}</div>
                    </th>
                  ))}
                  <th className="p-2 border-r w-16">{t('teacher_afterschool.th_bus', '탑승 버스')}</th>
                  <th className="p-2 w-24">{t('teacher_afterschool.th_parent_contact', '학부모 연락처')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {courseStudents.length === 0 ? (
                  <tr><td colSpan={scheduleDays.length + 7} className="py-8 text-center text-slate-400">{t('teacher_afterschool.no_students', '수강 등록된 학생이 없습니다.')}</td></tr>
                ) : (
                  courseStudents.map((enrollment, enrollIdx) => {
                    const sInfo = getStudentInfo(enrollment.studentId, enrollment.name, enrollment.grade, enrollment.classNum, enrollment, activeDay);
                    const dayKeys = Object.keys(sInfo.busesByDay || {});
                    const hasDifferentBuses = dayKeys.length >= 2;

                    return (
                      <tr key={enrollment.id} className="hover:bg-slate-50/80">
                        <td className="p-2 border-r font-mono text-slate-400">{enrollIdx + 1}</td>
                        <td className="p-2 border-r font-bold">{sInfo.grade}</td>
                        <td className="p-2 border-r">{sInfo.classNum}</td>
                        <td className="p-2 border-r">{sInfo.studentNum || '-'}</td>
                        <td className="p-2 border-r text-center whitespace-nowrap px-3 min-w-[140px]">
                          <button
                            type="button"
                            onClick={() => setModalStudent(sInfo)}
                            className="inline-flex items-center gap-2.5 hover:bg-indigo-50/80 p-1.5 rounded-xl transition cursor-pointer group"
                            title={t('c.afterschool.teacher.AttendanceManagement.27')}
                          >
                            <Avatar className="w-9 h-9 rounded-xl border border-slate-200 shrink-0 shadow-2xs">
                              {sInfo.photoUrl ? (
                                <AvatarImage src={sInfo.photoUrl} alt={sInfo.name} className="object-cover rounded-xl" />
                              ) : (
                                <AvatarFallback className="bg-indigo-100 text-indigo-700 font-black text-xs rounded-xl">
                                  {sInfo.initials || sInfo.name.slice(0, 2)}
                                </AvatarFallback>
                              )}
                            </Avatar>
                            <div className="flex flex-col items-start leading-tight">
                              <div className="flex items-center gap-1">
                                <span className="font-extrabold text-slate-900 text-xs group-hover:text-indigo-600 transition">
                                  {sInfo.name}
                                </span>
                                {isEnglish && sInfo.nameEn && sInfo.rawName && sInfo.name !== sInfo.rawName && (
                                  <span className="text-[10px] text-slate-400 font-normal">
                                    ({sInfo.rawName})
                                  </span>
                                )}
                                {enrollment.selectedDays && enrollment.selectedDays.length > 0 && (
                                  <span className="text-[9px] bg-amber-100 text-amber-900 font-black px-1 py-0.2 rounded border border-amber-300 whitespace-nowrap" title={t('c.afterschool.teacher.AttendanceManagement.28', { v: enrollment.selectedDays.join(', ') })}>
                                    {t('c.afterschool.teacher.AttendanceManagement.26', { v: enrollment.selectedDays.join(',') })}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md border ${
                                  sInfo.busNo === '미배정'
                                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                                    : sInfo.busNo === '미탑승'
                                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                                    : 'bg-sky-100 text-sky-800 border-sky-200'
                                }`}>
                                  {sInfo.busNo}
                                </span>
                                {hasDifferentBuses && (
                                  <div className="flex items-center gap-0.5 flex-wrap">
                                    {dayKeys.map(dEn => {
                                      const dKo = { 'Monday': '월', 'Tuesday': '화', 'Wednesday': '수', 'Thursday': '목', 'Friday': '금', 'Saturday': '토' }[dEn] || dEn;
                                      const bNo = sInfo.busesByDay[dEn];
                                      return (
                                        <span key={dEn} className="text-[8.5px] bg-slate-100 text-slate-600 font-medium px-1 py-0.2 rounded border border-slate-200" title={t('c.afterschool.teacher.AttendanceManagement.29', { dKo })}>
                                          {dKo}:{bNo}
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          </button>
                        </td>
                        {scheduleDays.map((day) => (
                          <AttendMarkCell
                            key={day.dayIndex}
                            mark={getDayMark(enrollment.studentId, day.dayIndex)}
                            onSelect={(val) => handleSetDayMark(enrollment.studentId, day.dayIndex, val)}
                            isActiveSession={activeSessionNo === day.dayIndex}
                          />
                        ))}
                        <td className="p-2 border-r font-bold text-[11px]">
                          <div className="flex flex-col gap-0.5 items-center justify-center">
                            <span className={`px-2 py-0.5 rounded border inline-block font-extrabold ${
                              sInfo.busNo === '미배정'
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : sInfo.busNo === '미탑승'
                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                : 'bg-sky-50 text-sky-900 border-sky-200'
                            }`}>
                              {sInfo.busNo}
                            </span>
                            {hasDifferentBuses && (
                              <div className="flex items-center gap-0.5 flex-wrap justify-center">
                                {dayKeys.map(dEn => {
                                  const dKo = { 'Monday': '월', 'Tuesday': '화', 'Wednesday': '수', 'Thursday': '목', 'Friday': '금', 'Saturday': '토' }[dEn] || dEn;
                                  const bNo = sInfo.busesByDay[dEn];
                                  return (
                                    <span key={dEn} className="text-[8.5px] bg-slate-100 text-slate-600 px-1 rounded border border-slate-200" title={t('c.afterschool.teacher.AttendanceManagement.29', { dKo })}>
                                      {dKo}:{bNo}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="p-2 text-[11px]">
                          {sInfo.contact ? (
                            <a href={`tel:${sInfo.contact.replace(/\D/g, '')}`} className="text-indigo-600 hover:underline font-bold">
                              {sInfo.contact}
                            </a>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===== TAB 2: TEACHER ATTENDANCE SHEET ===== */}
      {activeSubTab === 'teacherAttendance' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-4">
          <div className="bg-indigo-50 border border-indigo-200 p-3.5 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs">
            <div>
              <span className="font-bold text-indigo-900">{t('teacher_afterschool.work_register_title', '방과후학교 강사 출근부')}</span>
              <p className="text-indigo-700 mt-0.5">{t('c.afterschool.teacher.AttendanceManagement.30')}</p>
            </div>
            <button
              type="button"
              onClick={() => setIsWorkRegisterPrintModalOpen(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition shadow cursor-pointer shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>{t('teacher_afterschool.work_register_print', '강사출근부 인쇄')}</span>
            </button>
          </div>

          <div className="max-w-4xl mx-auto w-full overflow-hidden">
            <OfficialWorkRegister
              course={currentCourse}
              scheduleDays={scheduleDays}
              attendanceRecords={attendanceRecords}
              substituteRecords={substituteRecords}
              getInstructorSeal={getInstructorSeal}
              managerSignature={managerSignature}
              vicePrincipalSignature={vicePrincipalSignature}
              isManagerApproved={isManagerApproved}
              isVicePrincipalApproved={isVicePrincipalApproved}
              onRequestSignature={(teacherName, courseId) => {
                setSigModalTarget({ teacherName, courseId, teacherEmail: instructorSealEmail(currentCourse, teacherName, substituteRecords) });
              }}
              onManageSubstitute={(day, targetInst) => {
                handleOpenSubstituteModal(day as ScheduleDay, targetInst);
              }}
              isModal={false}
            />
          </div>
        </div>
      )}

      {/* ===== TAB 3: BATCH APPROVAL / DOCUMENT MANAGEMENT (요청 3: 일괄결재 -> 증빙 문서 관리 및 3개 버튼 통합) ===== */}
      {activeSubTab === 'batchApproval' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-600" />{t('teacher_afterschool.tab_docs', '증빙 문서 관리')}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {t('c.afterschool.teacher.AttendanceManagement.31')}
              </p>
            </div>

            {/* 증빙 서류 바로가기 버튼 3종 (요청 3: 일괄결재 탭으로 옮김) */}
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <button
                onClick={handleSendToDeptHead}
                className="bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-2xs transition flex items-center gap-1.5 cursor-pointer"
                title={t('c.afterschool.teacher.AttendanceManagement.32')}
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t('teacher_afterschool.docs_submit', '증빙 서류 부장 전송')}</span>
              </button>

              <button
                onClick={() => exportAttendanceToExcel(currentCourse, enrollments, sessions, attendanceRecords)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-2xs transition flex items-center gap-1.5 cursor-pointer"
                title={t('teacher_afterschool.btn_save_excel')}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{t('teacher_afterschool.btn_save_excel', '엑셀 다운로드')}</span>
              </button>

              <button
                onClick={() => setIsPrintModalOpen(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-2xs transition flex items-center gap-1.5 cursor-pointer"
                title={t('p.parents.volunteer.82')}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t('teacher_afterschool.print_sheet', '공식 출석부 인쇄')}</span>
              </button>
            </div>
          </div>

          {validApprovalDocs.length === 0 ? (
            <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <AlertCircle className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-slate-500 font-bold text-sm">{t('c.afterschool.teacher.AttendanceManagement.33')}</p>
              <p className="text-xs text-slate-400">{t('c.afterschool.teacher.AttendanceManagement.34')}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {validApprovalDocs.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-900 text-sm truncate">{doc.courseTitle}</div>
                    <div className="text-[11px] text-slate-500">{t('c.afterschool.teacher.AttendanceManagement.35', { instructorName: doc.instructorName, submittedAt: doc.submittedAt })}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      evidenceStage(doc) === 'APPROVED' ? 'bg-emerald-100 text-emerald-800'
                        : evidenceStage(doc) === 'VP_PENDING' ? 'bg-blue-100 text-blue-800'
                        : evidenceStage(doc) === 'RETURNED' ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`} title={doc.vpRejectReason ? t('c.afterschool.teacher.AttendanceManagement.36', { vpRejectReason: doc.vpRejectReason }) : undefined}>
                      {EVIDENCE_STAGE_LABEL[evidenceStage(doc)]}
                    </span>
                    {canTeacherRecall(doc) && <button
                      type="button"
                      onClick={() => handleDeleteApprovalDoc(doc.id, doc.courseTitle)}
                      className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 px-2 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                      title={t('c.afterschool.teacher.AttendanceManagement.37')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t('c.afterschool.teacher.AttendanceManagement.38')}</span>
                    </button>}
                  </div>
                </div>
              ))}

              <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl text-xs text-blue-800">
                <div className="font-bold flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />{t('c.afterschool.teacher.AttendanceManagement.39')}</div>
                <p className="mt-0.5">{t('c.afterschool.teacher.AttendanceManagement.40')}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== STUDENT CARD POPUP MODAL (요청 6: 학생 카드 팝업 모달) ===== */}
      {modalStudent && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full border border-slate-200 p-5 space-y-4 relative animate-in zoom-in-95">
            <button
              type="button"
              onClick={() => setModalStudent(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-3 pt-2">
              {/* 대형 프로필 사진 (모서리 둥근 사각형 프레임) */}
              <Avatar className="w-28 h-28 mx-auto rounded-2xl border-2 border-indigo-200 shadow-md">
                {modalStudent.photoUrl ? (
                  <AvatarImage src={modalStudent.photoUrl} alt={modalStudent.name} className="object-cover rounded-2xl" />
                ) : (
                  <AvatarFallback className="bg-indigo-100 text-indigo-800 font-black text-2xl rounded-2xl">
                    {modalStudent.name.slice(0, 2)}
                  </AvatarFallback>
                )}
              </Avatar>

              <div>
                <h3 className="text-xl font-extrabold text-slate-900">{modalStudent.name}</h3>
                {modalStudent.nameEn && modalStudent.rawName && modalStudent.name !== modalStudent.rawName && (
                  <p className="text-xs text-slate-400 font-semibold mt-0.5">({modalStudent.rawName})</p>
                )}
                <p className="text-xs font-bold text-slate-500 mt-0.5">
                  {t('c.teacher.homeroom.transfer.TransferChecklistDialog.4', { grade: modalStudent.grade, classNum: modalStudent.classNum })}{' '} {modalStudent.studentNum ? t('c.teacher.homeroom.seating.StudentDetailModal.45', { studentNum: modalStudent.studentNum }) : ''}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              {/* 버스 정보 */}
              <div className="bg-sky-50/70 p-3 rounded-2xl border border-sky-100 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                    {t('teacher_afterschool.student_card_bus', '스쿨버스')}
                    {modalStudent.targetDayKo && (
                      <span className="text-[10.5px] text-sky-700 font-bold">{t('c.afterschool.teacher.AttendanceManagement.41', { targetDayKo: modalStudent.targetDayKo })}</span>
                    )}
                  </span>
                  <span className={`text-xs font-extrabold px-2.5 py-1 rounded-xl border shadow-2xs ${
                    modalStudent.busNo === '미배정'
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : modalStudent.busNo === '미탑승'
                      ? 'bg-slate-100 text-slate-600 border-slate-200'
                      : 'bg-white text-sky-800 border-sky-200'
                  }`}>
                    {modalStudent.busNo}
                  </span>
                </div>
                {modalStudent.busesByDay && Object.keys(modalStudent.busesByDay).length > 0 && (
                  <div className="pt-1.5 border-t border-sky-200/60 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-sky-700 font-bold">{t('c.afterschool.teacher.AttendanceManagement.42')}</span>
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((dEn) => {
                      const dKo = { 'Monday': '월', 'Tuesday': '화', 'Wednesday': '수', 'Thursday': '목', 'Friday': '금' }[dEn];
                      const bNo = modalStudent.busesByDay?.[dEn];
                      if (!bNo) return null;
                      return (
                        <span key={dEn} className="text-[11px] bg-white text-sky-900 font-extrabold px-2 py-0.5 rounded-lg border border-sky-300 shadow-2xs">
                          {t('c.afterschool.teacher.AttendanceManagement.43', { dKo, v: String(bNo) })}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 학부모 연락처 & 클릭 시 모바일 전화 연결 */}
              <div className="bg-indigo-50/70 p-3 rounded-2xl border border-indigo-100 space-y-1.5">
                <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-indigo-600" /> {t('teacher_afterschool.student_card_parent_contact', '학부모 연락처')}
                </span>
                {modalStudent.contact ? (
                  <a
                    href={`tel:${modalStudent.contact.replace(/\D/g, '')}`}
                    className="flex items-center justify-center gap-2 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm rounded-xl transition shadow-sm cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{modalStudent.contact} ({t('teacher_afterschool.student_card_call', '통화하기')})</span>
                  </a>
                ) : (
                  <p className="text-xs text-slate-400 text-center py-1 font-semibold">{t('c.afterschool.teacher.AttendanceManagement.44')}</p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setModalStudent(null)}
              className="w-full py-2.5 font-bold text-xs rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer transition"
            >
              {t('close', '닫기')}
            </button>
          </div>
        </div>
      )}

      {/* ===== A4 세로 공식 출석부 모달 (OfficialAttendanceSheet) ===== */}
      {isPrintModalOpen && currentCourse && (
        <OfficialAttendanceSheet
          course={currentCourse}
          students={courseStudents.map((enrollment) => {
            const matched = studentsList.find((s) => s.id === enrollment.studentId);
            const rawAfterSchoolBus = (enrollment as any)?.afterSchoolBusNo || (matched as any)?.afterSchoolBusNo || '';
            let resolvedBus = rawAfterSchoolBus;
            if (!resolvedBus && routes && routes.length > 0) {
              const targetId = matched?.id || enrollment.studentId;
              const assignedRoute = routes.find((r) =>
                r.type === 'AfterSchool' &&
                (r.seating || []).some((seat: any) => seat.studentId === targetId)
              );
              if (assignedRoute) {
                const foundBus = (buses || []).find((b: any) => b.id === assignedRoute.busId);
                resolvedBus = foundBus?.name || formatBusNo(assignedRoute.busId);
              }
            }
            return {
              id: enrollment.id,
              studentId: enrollment.studentId,
              name: enrollment.name,
              grade: enrollment.grade,
              classNum: enrollment.classNum,
              studentNum: enrollment.studentNum,
              kisbusNo: resolvedBus ? formatStandardBusNo(resolvedBus) : (enrollment.kisbusNo || matched?.kisbusNo),
              parentPhone: enrollment.parentPhone || matched?.parentPhone,
            };
          })}
          scheduleDays={scheduleDays}
          getDayMark={(studentId, dayIndex) => {
            const mark = getDayMark(studentId, dayIndex);
            return markDisplay(mark);
          }}
          getInstructorSeal={getInstructorSeal}
          onRequestSignature={(teacherName, courseId) => {
            setSigModalTarget({ teacherName, courseId, teacherEmail: instructorSealEmail(currentCourse, teacherName, substituteRecords) });
          }}
          onClose={() => setIsPrintModalOpen(false)}
        />
      )}

      {/* ===== A4 세로 공식 강사출근부 인쇄 모달 (OfficialWorkRegister) ===== */}
      {isWorkRegisterPrintModalOpen && currentCourse && (
        <OfficialWorkRegister
          course={currentCourse}
          scheduleDays={scheduleDays}
          attendanceRecords={attendanceRecords}
          substituteRecords={substituteRecords}
          getInstructorSeal={getInstructorSeal}
          managerSignature={managerSignature}
          vicePrincipalSignature={vicePrincipalSignature}
          isManagerApproved={isManagerApproved}
          isVicePrincipalApproved={isVicePrincipalApproved}
          onRequestSignature={(teacherName, courseId) => {
            setSigModalTarget({ teacherName, courseId, teacherEmail: instructorSealEmail(currentCourse, teacherName, substituteRecords) });
          }}
          onManageSubstitute={(day, targetInst) => {
            handleOpenSubstituteModal(day as ScheduleDay, targetInst);
          }}
          onClose={() => setIsWorkRegisterPrintModalOpen(false)}
          isModal={true}
          yearSemesterText={afterschoolTermHeader(masterSettings)}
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
            getTeacherSignatureBook().then(setSigBook).catch(console.error);
          }}
        />
      )}

      {/* ===== 강사 결근·대강(보결) 등록 창 ===== */}
      {isSubModalOpen && subTargetDay && currentCourse && (
        <SubstituteModal
          course={currentCourse}
          day={subTargetDay}
          substituteRecords={substituteRecords}
          initialTarget={subTargetInstructor}
          onClose={() => setIsSubModalOpen(false)}
        />
      )}
    </div>
  );
};
