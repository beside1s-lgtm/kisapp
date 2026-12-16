import React, { useState } from 'react';
import type { Course, Enrollment, Student } from '@/lib/afterschool/types';
import {
  UserPlus,
  FileSpreadsheet,
  Trash2,
  DollarSign,
  Download,
  Search,
  CheckSquare,
  Square,
  Save,
  Upload,
  Send,
  BookOpen,
  Bus,
  RotateCcw,
  RefreshCw,
  X,
  Receipt,
} from 'lucide-react';
import { AfterschoolBillingModal } from './AfterschoolBillingModal';

import {
  exportEnrollmentsToExcel,
  downloadSampleExcel,
  downloadSchoolBankingExcel,
  downloadAddCancelExcel,
  exportEnrollmentEditTemplateExcel,
  parseEnrollmentEditExcel,
  parseEnrollmentExcel,
  exportAfterSchoolBusRostersToExcel,
  formatBusNo,
  findMatchingCourse,
} from '@/lib/afterschool/excel';
import { getGlobalSettings } from '@/lib/kisbus/settings';
import { hideAfternoonBusForStudent, restoreAfternoonBusForStudent } from '@/lib/kisbus/students';
import { useTranslation } from '@/hooks/use-translation';
import { useLanguage } from '@/contexts/language-context';
import { extractEnglishNameFromEmail } from '@/lib/services/masterStudentService';
import {
  saveAfterschoolEnrollment,
  saveAfterschoolEnrollmentsBatch,
  deleteAfterschoolEnrollment,
  deleteAfterschoolEnrollmentsBatch,
  purgeAllAfterschoolEnrollments,
  syncCourseStudentCounts,
} from '@/lib/services/settingsService';
import i18n from '@/lib/i18n';

const BUS_OPTIONS = Array.from({ length: 50 }, (_, i) => `${i + 1}호차`);

interface StudentManagementProps {
  courses: Course[];
  selectedCourseId: string;
  setSelectedCourseId: (id: string) => void;
  enrollments: Enrollment[];
  setEnrollments: React.Dispatch<React.SetStateAction<Enrollment[]>>;
  studentsList: Student[];
  destinations?: any[];
  routes?: any[];
  buses?: any[];
  teacherApplySettings?: any;
}

export const StudentManagement: React.FC<StudentManagementProps> = ({
  courses,
  selectedCourseId,
  setSelectedCourseId,
  enrollments,
  setEnrollments,
  studentsList,
  destinations = [],
  routes = [],
  buses = [],
  teacherApplySettings,
}) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const isEnglish = language === 'en';

  const getDisplayName = (item: Enrollment) => {
    if (!isEnglish) return item.name;
    const rawEn = item.nameEn || (item as any)?.studentEmail ? extractEnglishNameFromEmail((item as any).studentEmail) : '';
    const s = studentsList.find(st => st.id === item.studentId || (st.name === item.name && Number(st.grade) === Number(item.grade) && Number(st.class) === Number(item.classNum)));
    const finalEn = rawEn || s?.nameEn || extractEnglishNameFromEmail((s as any)?.studentEmail || (s as any)?.email);
    return finalEn ? `${finalEn} (${item.name})` : item.name;
  };

  const [busFareSettings, setBusFareSettings] = React.useState<Record<string, number>>({
    'Zone A (근거리)': 50000,
    'Zone B (중거리)': 80000,
    'Zone C (원거리)': 100000
  });
  const [saturdayBusFareSettings, setSaturdayBusFareSettings] = React.useState<Record<string, number>>({
    'Zone A (근거리)': 30000,
    'Zone B (중거리)': 50000,
    'Zone C (원거리)': 70000
  });
  const [busFareCurrency, setBusFareCurrency] = React.useState<string>('VND');

  React.useEffect(() => {
    getGlobalSettings().then(cfg => {
      if (cfg?.busFareSettings) {
        setBusFareSettings(cfg.busFareSettings);
      }
      if (cfg?.saturdayBusFareSettings) {
        setSaturdayBusFareSettings(cfg.saturdayBusFareSettings);
      }
      if (cfg?.busFareCurrency) {
        setBusFareCurrency(cfg.busFareCurrency);
      }
    });
  }, []);

  const getFareLabel = (amount: number) => {
    const symbol = busFareCurrency === 'KRW' ? '원' : busFareCurrency === 'USD' ? '$' : 'VND';
    if (symbol === '$') {
      return `$${amount.toLocaleString()}`;
    }
    return `${amount.toLocaleString()} ${symbol}`;
  };

  // 강좌 목록 가나다-ABC 순 정렬 (한글 localeCompare)
  const sortedCourses = React.useMemo(() => {
    return [...(courses || [])].sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ko'));
  }, [courses]);

  const isCourseSelected = Boolean(selectedCourseId && selectedCourseId !== 'none');

  const currentCourse = selectedCourseId === 'all'
    ? { id: 'all', title: '전체 강좌 수강생', tuition: 0, textbookFee: 0, materialFee: 0, period: '전체 학기' } as any
    : isCourseSelected
    ? (sortedCourses.find((c) => c.id === selectedCourseId) || null)
    : null;

  // 수강생 데이터와 강좌 목록을 유연하게 매칭하는 헬퍼 함수
  const getMatchedCourse = (courseIdOrEnrollment: string | Enrollment | undefined): Course | undefined => {
    if (!courseIdOrEnrollment) return undefined;
    const cId = typeof courseIdOrEnrollment === 'string' ? courseIdOrEnrollment : courseIdOrEnrollment.courseId;
    const extraTitle = typeof courseIdOrEnrollment === 'object' ? ((courseIdOrEnrollment as any).courseTitle || (courseIdOrEnrollment as any).courseName || '') : '';

    if (!cId && !extraTitle) return undefined;

    // 1단계: 정확한 ID 일치
    let matched = courses.find((c) => c.id === cId || String(c.id) === String(cId));
    if (matched) return matched;

    // 2단계: cId가 강좌명 문자열로 저장된 경우
    if (cId) {
      matched = courses.find((c) => c.title === cId || (c as any).name === cId);
      if (matched) return matched;
      matched = findMatchingCourse(cId, courses);
      if (matched) return matched;
    }

    // 3단계: 별도 강좌명 필드가 있는 경우
    if (extraTitle) {
      matched = findMatchingCourse(extraTitle, courses);
      if (matched) return matched;
    }

    return undefined;
  };

  const getStudentBusFareDetails = (enrollment: Enrollment) => {
    const course = getMatchedCourse(enrollment);
    const isSaturdayCourse = Boolean(course && (
      course.classDays?.includes('토') || 
      course.period?.includes('토') || 
      course.title?.includes('토요') || 
      course.title?.includes('토요일') || 
      course.title?.includes('오케스트라') || 
      course.title?.includes('basketball')
    ));

    const busInfo = resolveStudentBusInfo(enrollment);

    // 1. 명시적으로 미신청('-' 또는 '미신청' 또는 needsBus === false)된 경우
    const isExplicitlyNoBus = enrollment.kisbusNo === '-' || enrollment.kisbusNo === '미신청' || enrollment.needsBus === false;
    if (isExplicitlyNoBus) {
      return { isBusApplied: false, zone: '미신청', fare: 0, destinationName: '미신청', isSaturday: isSaturdayCourse };
    }

    // 2. 토요일 방과후 강좌: needsBus === true 이거나 유효한 신청 표시가 있어야 함
    const isSatApplied = Boolean(
      enrollment.needsBus === true || 
      (enrollment.kisbusNo && enrollment.kisbusNo !== '-' && enrollment.kisbusNo !== '미신청' && enrollment.kisbusNo !== 'X')
    );

    if (isSaturdayCourse && !isSatApplied) {
      return { isBusApplied: false, zone: '미신청', fare: 0, destinationName: '미신청', isSaturday: true };
    }

    // 3. 평일 방과후 강좌: 명시적 버스 신청(needsBus, kisbusNo, afterSchoolBusNo) 또는
    //    실제 AfterSchool 노선 좌석 배정 여부로만 판단.
    //    등하교 버스(isRegularRider)는 방과후 버스 신청 여부와 무관하므로 단독 판단 기준에서 제외.
    const hasAfterSchoolRouteAssignment = Boolean(
      busInfo && Object.keys(busInfo.afterSchoolBusesByDay || {}).length > 0
    );
    const isWeekdayApplied =
      enrollment.needsBus === true ||
      (enrollment.kisbusNo && enrollment.kisbusNo !== '-' && enrollment.kisbusNo !== '미신청') ||
      (enrollment.afterSchoolBusNo && enrollment.afterSchoolBusNo !== '-' && enrollment.afterSchoolBusNo !== '미신청') ||
      hasAfterSchoolRouteAssignment;

    if (!isSaturdayCourse && !isWeekdayApplied) {
      return { isBusApplied: false, zone: '미신청', fare: 0, destinationName: '미신청', isSaturday: false };
    }

    const targetEmail = (enrollment.studentEmail || (enrollment as any).email || '').toLowerCase().trim();
    const student = busInfo?.student || 
      (targetEmail ? studentsList.find(s => (s.studentEmail || '').toLowerCase().trim() === targetEmail) : null) ||
      (enrollment.studentId ? studentsList.find(s => s.id === enrollment.studentId) : null) ||
      studentsList.find(s => 
        (s.name === enrollment.name || s.nameKo === enrollment.name) && 
        Number(s.grade) === Number(enrollment.grade) && 
        Number(s.class) === Number(enrollment.classNum)
      ) ||
      studentsList.find(s => {
        const nameMatches = s.name === enrollment.name || s.nameKo === enrollment.name;
        const gradeMatches = Number(s.grade) === Number(enrollment.grade);
        if (!nameMatches || !gradeMatches) return false;
        // 반 정보가 수강신청에 있다면 반드시 반이 일치해야 함 (다른 반 학생 오매칭 원천 차단)
        if (enrollment.classNum) {
          return Number(s.class) === Number(enrollment.classNum);
        }
        // 반 정보가 누락된 경우에 한해서만 동일 학년 내 동명이인 부재 시 허용
        const sameNameCount = studentsList.filter(o => 
          (o.name === enrollment.name || o.nameKo === enrollment.name) && Number(o.grade) === Number(enrollment.grade)
        ).length;
        return sameNameCount === 1;
      });

    // 목적지 및 Zone 판별
    let destinationName = '목적지 미지정';
    let zone = '7군';

    if (student) {
      const dayMap: Record<string, string> = {
        '월': 'Monday', '화': 'Tuesday', '수': 'Wednesday',
        '목': 'Thursday', '금': 'Friday', '토': 'Saturday'
      };
      const firstDay = course?.classDays?.[0];
      const dayOfWeek = isSaturdayCourse ? 'Saturday' : (firstDay ? (dayMap[firstDay] || 'Monday') : 'Monday');
      
      let destId = isSaturdayCourse
        ? (student.satAfternoonDestinationId || student.satMorningDestinationId || student.afternoonDestinationId || student.morningDestinationId)
        : (student.afternoonDestinationId || student.morningDestinationId || student.afterSchoolDestinations?.[dayOfWeek as any]);

      // 만약 destId에 호차 문자열('1호차' 등)이 들어가 있다면 학생의 실제 정규 목적지로 복구
      if (destId && (destId.includes('호차') || destId === '미배정' || destId === '방과후 미배정')) {
        destId = student.afternoonDestinationId || student.morningDestinationId;
      }

      if (destId) {
        const destObj = destinations.find(d => d.id === destId || d.name === destId);
        destinationName = destObj ? destObj.name : destId;
        zone = (destObj && destObj.zone) ? destObj.zone : '';
      }
    }

    // 버스비 산정:
    // - 평일 방과후: 기존 등/하교 버스 대상자이므로 정규 분기 요금에 포함되어 방과후 청구 버스비는 0원 (미징수)
    if (!isSaturdayCourse) {
      return { isBusApplied: true, zone: zone || '평일 연동', fare: 0, destinationName, isSaturday: false };
    }

    // - 토요 방과후: 토요일 전용 거리별 요금제 적용
    let saturdayFare = 900000;
    const keys = Object.keys(saturdayBusFareSettings || {});

    if (keys.length > 0) {
      if (zone && saturdayBusFareSettings[zone] !== undefined) {
        saturdayFare = saturdayBusFareSettings[zone];
      } else if (destinationName && saturdayBusFareSettings[destinationName] !== undefined) {
        saturdayFare = saturdayBusFareSettings[destinationName];
      } else {
        const isDistrict7 = (
          (destinationName && destinationName.includes('7군') && !destinationName.includes('7군 외')) ||
          (zone && zone.includes('7군') && !zone.includes('7군 외')) ||
          (zone && zone.includes('Zone A')) ||
          (destinationName && (destinationName.includes('Midtown') || destinationName.includes('Scenic') || destinationName.includes('Happy') || destinationName.includes('Sky') || destinationName.includes('Parkview') || destinationName.includes('Green') || destinationName.includes('Riverpark') || destinationName.includes('Grand View') || destinationName.includes('Panorama') || destinationName.includes('Star Hill') || destinationName.includes('Hung Vang') || destinationName.includes('My Khanh') || destinationName.includes('My Phuc') || destinationName.includes('Garden Court') || destinationName.includes('Garden Plaza') || destinationName.includes('Oakwood') || destinationName.includes('Sunrise') || destinationName.includes('Eco Green') || destinationName.includes('Richlane')))
        );

        const d7Key = keys.find(k => k.includes('7군') && !k.includes('7군 외') && !k.includes('기타'));
        const nonD7Key = keys.find(k => k.includes('7군 외') || k.includes('기타') || k.includes('원거리') || k.includes('Zone B') || k.includes('Zone C'));

        if (isDistrict7 && d7Key && saturdayBusFareSettings[d7Key]) {
          saturdayFare = saturdayBusFareSettings[d7Key];
          zone = d7Key;
        } else if (!isDistrict7 && nonD7Key && saturdayBusFareSettings[nonD7Key]) {
          saturdayFare = saturdayBusFareSettings[nonD7Key];
          zone = nonD7Key;
        } else if (isDistrict7) {
          saturdayFare = saturdayBusFareSettings[keys[0]] || 900000;
          zone = keys[0] || '7군';
        } else {
          saturdayFare = saturdayBusFareSettings[keys[1]] || saturdayBusFareSettings[keys[0]] || 1600000;
          zone = keys[1] || '7군 외, 기타 지역';
        }
      }
    }

    return {
      isBusApplied: true,
      zone: zone || '7군',
      fare: saturdayFare,
      destinationName,
      isSaturday: true,
    };
  };

  // 학생 1인당 실제 총 납부 강의료(수강료) 산정 헬퍼 함수
  const getStudentTuitionFee = (enrollment: Enrollment, course?: Course): number => {
    const c = course || getMatchedCourse(enrollment);
    if (c?.isFree || (teacherApplySettings as any)?.tuitionType === '학교예산') return 0;

    // 관리자 마스터 설정 기준 공식: (차시당 단가 80,000) × (강좌별 총 차시: 20차시/40차시)
    const unitPrice = (teacherApplySettings as any)?.tuitionPerSession || 80000;
    const weeks = (teacherApplySettings as any)?.operatingWeeks || 10;
    const perSession = c?.sessionsPerClass || 2;
    const totalSessions = c?.totalSessions || (c?.operatingWeeks ? c.operatingWeeks * perSession : weeks * perSession);
    const standardTotalTuition = unitPrice * totalSessions; // 80,000 × 20 = 1,600,000 VND (4차시는 3,200,000 VND)

    let baseTuition = standardTotalTuition;
    // 강좌 또는 학생 데이터에 500,000 VND 이상의 정상 총액이 지정되어 있다면 해당 금액 사용
    if (c?.tuition && c.tuition >= 500000) {
      baseTuition = c.tuition;
    } else if (enrollment.tuition && enrollment.tuition >= 500000) {
      baseTuition = enrollment.tuition;
    }

    // 주 2회 이상 강좌에서 주 1회만 선택 수강하는 경우 50% 감액 (절반 적용)
    const classDays = c?.classDays || [];
    if (classDays.length >= 2 && enrollment.selectedDays && enrollment.selectedDays.length === 1) {
      return Math.round(baseTuition / 2);
    }

    return baseTuition;
  };

  const handleSendBusDataToBusAdmin = async () => {
    const busStudents = enrollments.filter((e) => e.kisbusNo && e.kisbusNo !== '-');
    if (busStudents.length === 0) {
      alert(t('c.afterschool.teacher.StudentManagement.7'));
      return;
    }

    try {
      const isVacation = (teacherApplySettings as any)?.semester?.includes('방학') || false;
      const modeLabel = isVacation ? t('c.afterschool.teacher.StudentManagement.8') : t('p.parents.bus.student.student_page_content.3');

      await saveAfterschoolEnrollmentsBatch(enrollments);

      alert(
        t('c.afterschool.teacher.StudentManagement.189', { modeLabel, length: busStudents.length, modeLabel2: modeLabel })
      );
    } catch (err: any) {
      alert(t('c.afterschool.teacher.StudentManagement.10', { message: err.message }));
    }
  };

  // Filtering / Search (키 입력 시 딜레이 방지를 위해 입력값과 확정 검색어 분리)
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [nameSearchInput, setNameSearchInput] = useState<string>('');
  const [activeSearchKeyword, setActiveSearchKeyword] = useState<string>('');

  // Selected Checkboxes for Bulk operations
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals state
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [isBulkImportModalOpen, setIsBulkImportModalOpen] = useState(false);
  const [isFeeEditMode, setIsFeeEditMode] = useState(false);
  const [isAddCancelModalOpen, setIsAddCancelModalOpen] = useState(false);
  const [isSchoolBankingModalOpen, setIsSchoolBankingModalOpen] = useState(false);
  const [isAfterschoolBillingModalOpen, setIsAfterschoolBillingModalOpen] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);


  // 방과후 버스 배정 모달 state
  const [busTransferModalEnrollmentId, setBusTransferModalEnrollmentId] = useState<string | null>(null);
  const [afterSchoolBusInputNo, setAfterSchoolBusInputNo] = useState<string>('-');
  const [isBusTransferLoading, setIsBusTransferLoading] = useState(false);

  // 엑셀 일괄 등록 모드 (replace: 전체 교체/덮어쓰기, append: 기존 명단에 추가)
  const [bulkUploadMode, setBulkUploadMode] = useState<'replace' | 'append'>('replace');
  const [isPurging, setIsPurging] = useState(false);
  const [isBatchTransferring, setIsBatchTransferring] = useState(false);

  // ─── 스쿨버스 방과후 노선 일괄 이동 핸들러 ───
  const handleBatchTransferToAfterschoolBus = async () => {
    const busStudents = enrollments.filter(
      (e) => e.status === 'ENROLLED' && e.kisbusNo && e.kisbusNo !== '-' && e.kisbusNo !== '미신청'
    );

    if (busStudents.length === 0) {
      alert(t('c.afterschool.teacher.StudentManagement.11'));
      return;
    }

    const isVacation = (teacherApplySettings as any)?.semester?.includes('방학') || false;
    const confirmMsg = t('c.afterschool.teacher.StudentManagement.190', { length: busStudents.length });

    if (!confirm(confirmMsg)) return;

    setIsBatchTransferring(true);
    try {
      const { transferAllAfterschoolStudentsToBus } = await import('@/lib/kisbus/assignments');
      const res = await transferAllAfterschoolStudentsToBus(enrollments, courses, isVacation);
      
      // 로컬 state 업데이트 (하교 숨김 상태 반영)
      setEnrollments((prev) =>
        prev.map((e) => {
          if (e.status === 'ENROLLED' && e.kisbusNo && e.kisbusNo !== '-' && e.kisbusNo !== '미신청') {
            return { ...e, afternoonBusHidden: true };
          }
          return e;
        })
      );

      alert(res.message);
    } catch (err: any) {
      alert(t('c.afterschool.teacher.StudentManagement.13', { message: err.message }));
    } finally {
      setIsBatchTransferring(false);
    }
  };

  const handleEnrollmentEditUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsedData = await parseEnrollmentEditExcel(file);
      if (parsedData.length === 0) {
        alert(t('c.afterschool.teacher.StudentManagement.14'));
        return;
      }
      
      setEnrollments(prev => {
        let updatedCount = 0;
        const next = prev.map(item => {
          const matched = parsedData.find(p => p.id === item.id);
          if (matched) {
            updatedCount++;
            return {
              ...item,
              grade: matched.grade,
              classNum: matched.classNum,
              studentNum: matched.studentNum,
              kisbusNo: matched.kisbusNo,
              tuition: matched.tuition,
              textbookFee: matched.textbookFee,
              materialFee: matched.materialFee,
            };
          }
          return item;
        });
        alert(t('c.afterschool.teacher.StudentManagement.191', { updatedCount }));
        return next;
      });
    } catch (err) {
      console.error(err);
      alert(t('c.afterschool.teacher.StudentManagement.16'));
    } finally {
      e.target.value = '';
    }
  };

  // Single Student Registration State
  const [searchStudentName, setSearchStudentName] = useState('');
  const [foundStudents, setFoundStudents] = useState<Student[]>([]);
  const [selectedStudentToRegister, setSelectedStudentToRegister] = useState<Student | null>(null);

  // Bulk Fee Inputs
  const [bulkTuition, setBulkTuition] = useState<number | ''>('');
  const [bulkTextbook, setBulkTextbook] = useState<number | ''>('');
  const [bulkMaterial, setBulkMaterial] = useState<number | ''>('');

  // Local Editable Fees state
  const [editableEnrollments, setEditableEnrollments] = useState<Enrollment[]>([]);

  // School Banking options
  const [bankingOptions, setBankingOptions] = useState({
    tuition: true,
    textbook: true,
    material: true,
  });

  // 서브 탭 상태 (확정 수강생 / 신청 대기자)
  const [studentViewTab, setStudentViewTab] = useState<'enrolled' | 'waiting'>('enrolled');
  const [registerStatusTarget, setRegisterStatusTarget] = useState<'ENROLLED' | 'WAITING'>('ENROLLED');

  const isAllCourseSearching = selectedCourseId === 'all' && Boolean(activeSearchKeyword.trim());

  const courseEnrollments = !isCourseSelected
    ? []
    : selectedCourseId === 'all'
    ? (activeSearchKeyword.trim() ? enrollments.filter((e) => e.status === 'ENROLLED') : [])
    : enrollments.filter((e) => e.courseId === currentCourse?.id && e.status === 'ENROLLED');

  // 대기자 목록 (신청 접수 일시 순서대로 선착순 정렬)
  const courseWaitingList = !isCourseSelected
    ? []
    : selectedCourseId === 'all'
    ? (activeSearchKeyword.trim() ? enrollments.filter((e) => e.status === 'WAITING') : [])
    : enrollments.filter((e) => e.courseId === currentCourse?.id && e.status === 'WAITING');

  const sortedWaitingList = [...courseWaitingList].sort((a, b) => {
    const timeA = new Date(a.registrationDate || '').getTime();
    const timeB = new Date(b.registrationDate || '').getTime();
    return timeA - timeB;
  });

  // 대기자 확정 승격 처리
  const handlePromoteWaitingStudent = async (enrollmentId: string) => {
    const target = enrollments.find((e) => e.id === enrollmentId);
    if (!target) return;
    if (confirm(t('c.afterschool.teacher.StudentManagement.17', { name: target.name }))) {
      const updatedTarget: Enrollment = { ...target, status: 'ENROLLED' };
      const nextEnrollments = enrollments.map((e) => (e.id === enrollmentId ? updatedTarget : e));
      setEnrollments(nextEnrollments);
      await saveAfterschoolEnrollment(updatedTarget);
      await syncCourseStudentCounts(target.courseId, nextEnrollments);
      alert(t('c.afterschool.teacher.StudentManagement.18', { name: target.name }));
    }
  };

  // 주 2회 이상 강좌 중 특정 요일만 수강(주 1회 선택) 또는 전체 수강 변경 핸들러
  const handleSelectedDaysChange = async (enrollmentId: string, dayValue: string) => {
    const target = enrollments.find((e) => e.id === enrollmentId);
    if (!target) return;

    const newSelectedDays = dayValue ? [dayValue] : undefined;
    const updated: Enrollment = { ...target, selectedDays: newSelectedDays };

    const nextEnrollments = enrollments.map((e) => (e.id === enrollmentId ? updated : e));
    setEnrollments(nextEnrollments);

    try {
      await saveAfterschoolEnrollment(updated);
    } catch (err) {
      console.error('수강 요일 업데이트 실패:', err);
    }
  };

  // 수강 취소 및 대기자 승격 연동 처리
  const handleCancelEnrollmentWithPromotion = async (enrollmentId: string) => {
    const target = enrollments.find((e) => e.id === enrollmentId);
    if (!target) return;

    const firstWaiting = sortedWaitingList[0];

    if (confirm(t('c.afterschool.teacher.StudentManagement.19', { name: target.name }))) {
      const updatedTarget: Enrollment = { ...target, status: 'CANCELLED' };
      let nextEnrollments = enrollments.map((e) => (e.id === enrollmentId ? updatedTarget : e));
      setEnrollments(nextEnrollments);
      await saveAfterschoolEnrollment(updatedTarget);
      await syncCourseStudentCounts(target.courseId, nextEnrollments);

      // 🌟 방과후 수강 취소 시 즉시 스쿨버스 정규 하교 버스로 복귀
      try {
        const { revertCancelledStudentToAfternoonBus } = await import('@/lib/kisbus/assignments');
        await revertCancelledStudentToAfternoonBus({
          studentId: target.studentId,
          studentEmail: target.studentEmail || (target as any).email,
          name: target.name || target.studentName,
          grade: target.grade,
          classNum: target.classNum
        });
      } catch (busErr) {
        console.warn('스쿨버스 하교 복귀 처리 실패:', busErr);
      }

      if (firstWaiting) {
        setTimeout(async () => {
          if (confirm(t('c.afterschool.teacher.StudentManagement.20', { name: firstWaiting.name }))) {
            const updatedFirstWaiting: Enrollment = { ...firstWaiting, status: 'ENROLLED' };
            nextEnrollments = nextEnrollments.map((e) => (e.id === firstWaiting.id ? updatedFirstWaiting : e));
            setEnrollments(nextEnrollments);
            await saveAfterschoolEnrollment(updatedFirstWaiting);
            await syncCourseStudentCounts(target.courseId, nextEnrollments);
            alert(t('c.afterschool.teacher.StudentManagement.21', { name: firstWaiting.name }));
          }
        }, 100);
      } else {
        alert(t('c.afterschool.teacher.StudentManagement.22', { name: target.name }));
      }
    }
  };

  const filteredEnrollments = courseEnrollments.filter((e) => {
    if (gradeFilter !== 'all' && e.grade !== Number(gradeFilter)) return false;
    if (classFilter !== 'all' && e.classNum !== Number(classFilter)) return false;
    if (activeSearchKeyword && !e.name.toLowerCase().includes(activeSearchKeyword.toLowerCase().trim())) return false;
    return true;
  });

  const filteredWaitingEnrollments = sortedWaitingList.filter((e) => {
    if (gradeFilter !== 'all' && e.grade !== Number(gradeFilter)) return false;
    if (classFilter !== 'all' && e.classNum !== Number(classFilter)) return false;
    if (activeSearchKeyword && !e.name.toLowerCase().includes(activeSearchKeyword.toLowerCase().trim())) return false;
    return true;
  });

  const currentTargetList = studentViewTab === 'enrolled' ? filteredEnrollments : filteredWaitingEnrollments;

  const handleTabChange = (tab: 'enrolled' | 'waiting') => {
    setStudentViewTab(tab);
    setSelectedIds([]);
  };

  // Checkbox handlers
  const handleSelectAll = () => {
    if (selectedIds.length === currentTargetList.length && currentTargetList.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(currentTargetList.map((e) => e.id));
    }
  };

  const handleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Delete handlers
  const handleDeleteSingle = async (id: string) => {
    const target = enrollments.find((e) => e.id === id);
    const nextEnrollments = enrollments.filter((e) => e.id !== id);
    setEnrollments(nextEnrollments);
    await deleteAfterschoolEnrollment(id);
    if (target) {
      await syncCourseStudentCounts(target.courseId, nextEnrollments);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) {
      alert(t('c.afterschool.teacher.StudentManagement.23'));
      return;
    }
    const label = studentViewTab === 'enrolled' ? t('afterschool.teacher.tab_enrolled') : t('c.afterschool.teacher.StudentManagement.24');
    if (confirm(t('c.afterschool.teacher.StudentManagement.25', { length: selectedIds.length, label }))) {
      const affectedTargets = enrollments.filter((e) => selectedIds.includes(e.id));
      const affectedCourseIds = Array.from(new Set(affectedTargets.map((e) => e.courseId)));
      const nextEnrollments = enrollments.filter((e) => !selectedIds.includes(e.id));
      setEnrollments(nextEnrollments);
      await deleteAfterschoolEnrollmentsBatch(selectedIds);
      
      for (const cId of affectedCourseIds) {
        await syncCourseStudentCounts(cId, nextEnrollments);
      }

      // 🌟 일괄 삭제된 학생들 스쿨버스 정규 하교 버스 복귀 연동
      try {
        const { revertCancelledStudentToAfternoonBus } = await import('@/lib/kisbus/assignments');
        for (const target of affectedTargets) {
          await revertCancelledStudentToAfternoonBus({
            studentId: target.studentId,
            studentEmail: target.studentEmail || (target as any).email,
            name: target.name || target.studentName,
            grade: target.grade,
            classNum: target.classNum
          });
        }
      } catch (busErr) {
        console.warn('일괄 삭제 학생 스쿨버스 복귀 처리 실패:', busErr);
      }
      setSelectedIds([]);
      alert(t('c.afterschool.teacher.StudentManagement.26', { length: selectedIds.length }));
    }
  };

  // Search student for registration modal
  const handleSearchStudent = () => {
    const res = studentsList.filter((s) => s.name.includes(searchStudentName));
    setFoundStudents(res);
  };

  // ─── 방과후 버스 배정 핸들러 ───
  // 하교 버스를 숨기고 방과후 버스 번호를 enrollment에 저장합니다.
  // 단, 토요일 강좌(토요방과후) 학생은 토요일 노선을 그대로 사용하므로 하교 버스 숨김 안 함.
  const handleAssignAfterSchoolBus = async (enrollmentId: string, afterSchoolBusNo: string) => {
    if (!afterSchoolBusNo || afterSchoolBusNo === '-') {
      alert(t('c.afterschool.teacher.StudentManagement.27'));
      return;
    }
    const target = enrollments.find((e) => e.id === enrollmentId);
    if (!target) return;

    // 토요일 강좌 여부 판별: classDays에 '토'가 포함되어 있거나, 토요만 운영되는 강좌
    const targetCourse = courses.find((c) => c.id === target.courseId);
    const isSaturdayCourse = targetCourse?.classDays?.includes('토') ?? false;

    setIsBusTransferLoading(true);
    try {
      // 1. enrollment 업데이트: 방과후 버스 번호 저장
      //    토요일 강좌는 하교 버스 숨김 플래그를 설정하지 않음
      const updatedEnrollment: Enrollment = {
        ...target,
        afterSchoolBusNo,
        afternoonBusHidden: isSaturdayCourse ? false : true,
      };
      setEnrollments((prev) =>
        prev.map((en) => (en.id === enrollmentId ? updatedEnrollment : en))
      );
      await saveAfterschoolEnrollment(updatedEnrollment);

      // 2. kisbus students DB 업데이트
      //    토요일 강좌는 하교 목적지를 숨길 필요 없음 (토요일 노선 유지)
      const kisbusStudentId = target.studentId;
      if (!isSaturdayCourse && kisbusStudentId && kisbusStudentId.startsWith('e_') === false) {
        await hideAfternoonBusForStudent(kisbusStudentId).catch((err) => {
          console.warn('kisbus 하교 숨김 처리 실패 (수강생 데이터는 저장됨):', err);
        });
      }

      setBusTransferModalEnrollmentId(null);
      setAfterSchoolBusInputNo('-');
      if (isSaturdayCourse) {
        alert(t('c.afterschool.teacher.StudentManagement.28', { name: target.name, afterSchoolBusNo }));
      } else {
        alert(t('c.afterschool.teacher.StudentManagement.29', { name: target.name, afterSchoolBusNo }));
      }
    } catch (err: any) {
      alert(t('c.afterschool.teacher.StudentManagement.30', { message: err.message }));
    } finally {
      setIsBusTransferLoading(false);
    }
  };

  // 하교 버스 복원 핸들러: 방과후 버스 배정을 해제하고 하교 버스를 복원합니다.
  const handleRestoreAfternoonBus = async (enrollmentId: string) => {
    const target = enrollments.find((e) => e.id === enrollmentId);
    if (!target) return;
    if (!confirm(t('c.afterschool.teacher.StudentManagement.31', { name: target.name }))) return;

    setIsBusTransferLoading(true);
    try {
      // 1. enrollment 업데이트: 방과후 버스 정보 제거 + 하교 숨김 해제
      const updatedEnrollment: Enrollment = {
        ...target,
        afterSchoolBusNo: '',
        afternoonBusHidden: false,
      };
      setEnrollments((prev) =>
        prev.map((en) => (en.id === enrollmentId ? updatedEnrollment : en))
      );
      await saveAfterschoolEnrollment(updatedEnrollment);

      // 2. kisbus students DB에서 하교 목적지 복원
      const kisbusStudentId = target.studentId;
      if (kisbusStudentId && kisbusStudentId.startsWith('e_') === false) {
        await restoreAfternoonBusForStudent(kisbusStudentId).catch((err) => {
          console.warn('kisbus 하교 복원 처리 실패 (수강생 데이터는 저장됨):', err);
        });
      }

      alert(t('c.afterschool.teacher.StudentManagement.32', { name: target.name }));
    } catch (err: any) {
      alert(t('c.afterschool.teacher.StudentManagement.33', { message: err.message }));
    } finally {
      setIsBusTransferLoading(false);
    }
  };

  // 개별 등록 폼 state
  const [regModalCourseId, setRegModalCourseId] = useState<string>('');
  const [regGrade, setRegGrade] = useState<string>('1');
  const [regClassNum, setRegClassNum] = useState<string>('1');
  const [regStudentNum, setRegStudentNum] = useState<string>('');
  const [regName, setRegName] = useState<string>('');
  const [regParentPhone, setRegParentPhone] = useState<string>('');
  const [regNeedsBus, setRegNeedsBus] = useState<boolean>(false);

  const handleCompleteRegisterStudent = async () => {
    const targetCourse = courses.find((c) => c.id === regModalCourseId) || courses[0];
    if (!targetCourse) {
      alert(t('c.afterschool.teacher.StudentManagement.34'));
      return;
    }
    if (!regName.trim()) {
      alert(t('p.parents.setup.4'));
      return;
    }

    const courseEnrollmentsList = enrollments.filter(e => e.courseId === targetCourse.id);

    // 채우기 버튼 미사용 시에도 이름(한글/영문)+학년+반으로 kisbus students에서 ID 자동 매칭
    const cleanStr = (s: any) => String(s || '').replace(/\s+/g, '').toLowerCase();
    const cRegName = cleanStr(regName.trim());
    const tRegGrade = Number(regGrade);
    const tRegClass = Number(regClassNum);
    const tRegNum = regStudentNum ? Number(regStudentNum) : undefined;

    const autoMatchedStudent = selectedStudentToRegister || (studentsList && studentsList.length > 0
      ? (studentsList.find(s => {
          const matchName = cleanStr(s.name) === cRegName || cleanStr(s.nameKo) === cRegName || cleanStr(s.nameEn) === cRegName;
          const matchGrade = Number(s.grade) === tRegGrade;
          const matchClass = Number(s.class || s.classNum) === tRegClass;
          const sNum = Number((s as any).studentNum || s.number || 0);
          const matchNum = tRegNum ? sNum === tRegNum : true;
          return matchName && matchGrade && matchClass && matchNum;
        }) || studentsList.find(s => {
          const matchName = cleanStr(s.name) === cRegName || cleanStr(s.nameKo) === cRegName || cleanStr(s.nameEn) === cRegName;
          const matchGrade = Number(s.grade) === tRegGrade;
          const matchClass = Number(s.class || s.classNum) === tRegClass;
          return matchName && matchGrade && matchClass;
        }) || studentsList.find(s => {
          // 반 불일치 시 학년 내 동명이인 없는 고유 학생 구제
          const matchName = cleanStr(s.name) === cRegName || cleanStr(s.nameKo) === cRegName || cleanStr(s.nameEn) === cRegName;
          if (!matchName || Number(s.grade) !== tRegGrade) return false;
          const sameName = studentsList.filter(item => 
            (cleanStr(item.name) === cRegName || cleanStr(item.nameKo) === cRegName || cleanStr(item.nameEn) === cRegName) && 
            Number(item.grade) === tRegGrade
          );
          return sameName.length === 1;
        }))
      : null);

    const autoEmail = autoMatchedStudent?.studentEmail || (autoMatchedStudent as any)?.email || '';

    const newEnrollment: Enrollment = {
      id: `e_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      courseId: targetCourse.id,
      studentId: autoMatchedStudent?.id || `st_${Date.now()}`,
      studentEmail: autoEmail,
      nameEn: autoMatchedStudent?.nameEn || '',
      yearNo: courseEnrollmentsList.length + 1,
      grade: Number(regGrade) || 1,
      classNum: Number(regClassNum) || 1,
      studentNum: Number(regStudentNum) || 0,
      name: regName.trim(),
      phone: '',
      parentPhone: regParentPhone.trim() || (autoMatchedStudent as any)?.contact || (autoMatchedStudent as any)?.parentPhone || '',
      needsBus: regNeedsBus,
      kisbusNo: regNeedsBus ? ((autoMatchedStudent as any)?.kisbusNo || (autoMatchedStudent as any)?.morningBusNo || '신청') : '-',
      tuition: targetCourse.tuition,
      textbookFee: targetCourse.textbookFee,
      materialFee: targetCourse.materialFee,
      registrationDate: new Date().toISOString().replace('T', ' ').slice(0, 19),
      status: registerStatusTarget,
    };

    const nextEnrollments = [newEnrollment, ...enrollments];
    setEnrollments(nextEnrollments);
    await saveAfterschoolEnrollment(newEnrollment);
    await syncCourseStudentCounts(targetCourse.id, nextEnrollments);

    // 스쿨버스 학생 문서에 방과후 강좌 정보 실시간 동기화
    if (autoMatchedStudent?.id) {
      try {
        const { getKisbusDb } = await import('@/lib/kisbus/firebase');
        const { doc, getDoc, updateDoc } = await import('firebase/firestore');
        const kDb = getKisbusDb();
        const stRef = doc(kDb, 'students', autoMatchedStudent.id);
        const stSnap = await getDoc(stRef);
        if (stSnap.exists()) {
          const stData = stSnap.data();
          const enrolledTitles: string[] = Array.isArray(stData.enrolledCourseTitles) ? [...stData.enrolledCourseTitles] : [];
          if (targetCourse.title && !enrolledTitles.includes(targetCourse.title)) {
            enrolledTitles.push(targetCourse.title);
          }
          await updateDoc(stRef, {
            enrolledCourseTitles: enrolledTitles,
            afterSchoolCourseTitles: enrolledTitles
          });
        }
      } catch (stErr) {
        console.warn('Failed to sync course title to kisbus student:', stErr);
      }
    }

    setIsRegisterModalOpen(false);
    setSelectedStudentToRegister(null);
    alert(`[${newEnrollment.name}] 학생이 '${targetCourse.title}' 강좌에 ${registerStatusTarget === 'ENROLLED' ? t('afterschool.teacher.tab_enrolled') : t('c.afterschool.teacher.StudentManagement.24')}로 성공적으로 등록되었습니다.`);
  };

  const DAY_KO_TO_EN_MAP: Record<string, string> = {
    '월': 'Monday', '화': 'Tuesday', '수': 'Wednesday',
    '목': 'Thursday', '금': 'Friday', '토': 'Saturday',
    '일': 'Sunday',
    'Monday': 'Monday', 'Tuesday': 'Tuesday', 'Wednesday': 'Wednesday',
    'Thursday': 'Thursday', 'Friday': 'Friday', 'Saturday': 'Saturday'
  };

  // 기존 스쿨버스 명단과 대조하여 스쿨버스 번호 및 연락처를 자동 참조하는 헬퍼 함수
  const resolveStudentBusInfo = (nameOrEnroll: string | any, grade?: number, classNum?: number, studentNum?: number, dayOfWeek?: string) => {
    if (!studentsList || studentsList.length === 0) return null;
    let targetName = '';
    let tGrade = 0;
    let tClass = 0;
    let tNum: number | undefined = undefined;
    let tStudentId: string | undefined = undefined;
    let targetEmail = '';

    if (typeof nameOrEnroll === 'object' && nameOrEnroll !== null) {
      targetName = String(nameOrEnroll.name || nameOrEnroll.studentName || '').trim();
      tGrade = Number(nameOrEnroll.grade);
      tClass = Number(nameOrEnroll.classNum);
      tNum = nameOrEnroll.studentNum ? Number(nameOrEnroll.studentNum) : undefined;
      tStudentId = nameOrEnroll.studentId;
      targetEmail = (nameOrEnroll.studentEmail || nameOrEnroll.email || '').toLowerCase().trim();
      if (!dayOfWeek && nameOrEnroll.dayOfWeek) dayOfWeek = nameOrEnroll.dayOfWeek;
    } else {
      targetName = String(nameOrEnroll || '').trim();
      tGrade = Number(grade);
      tClass = Number(classNum);
      tNum = studentNum ? Number(studentNum) : undefined;
    }

    if (!tStudentId && targetEmail) {
      const byEmail = studentsList.find(s => (s.studentEmail || '').toLowerCase().trim() === targetEmail);
      if (byEmail) tStudentId = byEmail.id;
    }

    if (tStudentId) {
      const byId = studentsList.find(s => s.id === tStudentId);
      if (byId) {
        let regularBusNo = (byId as any).kisbusNo || (byId as any).morningBusNo || (byId as any).afternoonBusNo || (byId as any).busNo || '';
        if (!regularBusNo && routes && routes.length > 0) {
          const assignedRoute = routes.find((r) => 
            (r.type === 'Morning' || r.type === 'Afternoon') &&
            (r.seating || []).some((seat: any) => seat.studentId === byId.id)
          );
          if (assignedRoute) {
            const foundBus = (buses || []).find((b: any) => b.id === assignedRoute.busId);
            regularBusNo = foundBus?.name || formatBusNo(assignedRoute.busId);
          }
        }
        if (regularBusNo && regularBusNo !== '-' && regularBusNo !== '미신청') {
          regularBusNo = formatBusNo(regularBusNo);
        } else {
          regularBusNo = '';
        }
        let afterSchoolAssignedBusNo = (byId as any).afterSchoolBusNo || '';
        const afterSchoolBusesByDay: Record<string, string> = {};

        if (routes && routes.length > 0) {
          const assignedAfterSchoolRoutes = routes.filter((r) => 
            r.type === 'AfterSchool' &&
            (r.seating || []).some((seat: any) => seat.studentId === byId.id)
          );

          assignedAfterSchoolRoutes.forEach((r) => {
            const foundBus = (buses || []).find((b: any) => b.id === r.busId);
            const bNo = foundBus?.name || formatBusNo(r.busId);
            if (bNo && r.dayOfWeek) {
              afterSchoolBusesByDay[r.dayOfWeek] = formatBusNo(bNo);
            }
          });

          if (dayOfWeek) {
            const dayEn = (DAY_KO_TO_EN_MAP as any)[dayOfWeek] || dayOfWeek;
            if (afterSchoolBusesByDay[dayEn]) {
              afterSchoolAssignedBusNo = afterSchoolBusesByDay[dayEn];
            }
          } else if (Object.keys(afterSchoolBusesByDay).length > 0) {
            afterSchoolAssignedBusNo = Object.values(afterSchoolBusesByDay)[0];
          }
        }
        return {
          student: byId,
          busNo: regularBusNo,
          afterSchoolBusNo: afterSchoolAssignedBusNo,
          afterSchoolBusesByDay,
          phone: (byId as any).phone || (byId as any).contact || '',
          parentPhone: (byId as any).parentPhone || (byId as any).contact || (byId as any).emergencyContact || (byId as any).phone || '',
        };
      }
    }

    if (!targetName) return null;
    const clean = (str: any) => String(str || '').replace(/\s+/g, '').toLowerCase();
    const cleanTarget = clean(targetName);

    // 1단계: 이름 + 학년 + 반 + 번호 정확 매칭
    let matched = studentsList.find((s) => {
      const matchName = clean(s.name) === cleanTarget || clean(s.nameKo) === cleanTarget || clean(s.nameEn) === cleanTarget;
      const matchGrade = Number(s.grade) === tGrade;
      const matchClass = Number(s.class) === tClass;
      const sNum = Number((s as any).studentNum || s.number || 0);
      const matchNum = tNum ? sNum === tNum : true;
      return matchName && matchGrade && matchClass && matchNum;
    });

    // 2단계: 이름 + 학년 + 반 매칭 (번호 불일치 허용, 동일 학년/반 엄격 유지)
    if (!matched && tGrade && tClass) {
      matched = studentsList.find((s) => {
        const matchName = clean(s.name) === cleanTarget || clean(s.nameKo) === cleanTarget || clean(s.nameEn) === cleanTarget;
        const matchGrade = Number(s.grade) === tGrade;
        const matchClass = Number(s.class) === tClass;
        return matchName && matchGrade && matchClass;
      });
    }

    // 3단계: targetEmail 일치 학생 매칭
    if (!matched && targetEmail) {
      matched = studentsList.find(s => (s.studentEmail || '').toLowerCase().trim() === targetEmail);
    }

    // 4단계: 반 불일치 시 동일 학년 내 동명이인이 없는 고유 학생인 경우 구제
    if (!matched && tGrade) {
      const sameNameInGrade = studentsList.filter(s => {
        const matchName = clean(s.name) === cleanTarget || clean(s.nameKo) === cleanTarget || clean(s.nameEn) === cleanTarget;
        return matchName && Number(s.grade) === tGrade;
      });
      if (sameNameInGrade.length === 1) {
        matched = sameNameInGrade[0];
      }
    }

    if (!matched) return null;

    // 1. routes에서 실제 정규 등/하교 버스(Morning / Afternoon) 배정 호차 조회
    let regularBusNo = (matched as any).kisbusNo || (matched as any).morningBusNo || (matched as any).afternoonBusNo || (matched as any).busNo || '';
    if (!regularBusNo && routes && routes.length > 0) {
      const assignedRoute = routes.find((r) => 
        (r.type === 'Morning' || r.type === 'Afternoon') &&
        (r.seating || []).some((seat: any) => seat.studentId === matched.id)
      );
      if (assignedRoute) {
        const foundBus = (buses || []).find((b: any) => b.id === assignedRoute.busId);
        regularBusNo = foundBus?.name || formatBusNo(assignedRoute.busId);
      }
    }

    if (regularBusNo && regularBusNo !== '-' && regularBusNo !== '미신청') {
      regularBusNo = formatBusNo(regularBusNo);
    } else {
      regularBusNo = '';
    }

    // 2. routes에서 실제 방과후 버스(AfterSchool) 배정 호차 조회 (요일별 각각 매칭)
    let afterSchoolAssignedBusNo = (matched as any).afterSchoolBusNo || '';
    const afterSchoolBusesByDay: Record<string, string> = {};

    if (routes && routes.length > 0) {
      const assignedAfterSchoolRoutes = routes.filter((r) => 
        r.type === 'AfterSchool' &&
        (r.seating || []).some((seat: any) => seat.studentId === matched.id)
      );

      assignedAfterSchoolRoutes.forEach((r) => {
        const foundBus = (buses || []).find((b: any) => b.id === r.busId);
        const bNo = foundBus?.name || formatBusNo(r.busId);
        if (bNo && r.dayOfWeek) {
          afterSchoolBusesByDay[r.dayOfWeek] = formatBusNo(bNo);
        }
      });

      // 특정 요일 요청 시 해당 요일 우선
      if (dayOfWeek) {
        const dayEn = (DAY_KO_TO_EN_MAP as any)[dayOfWeek] || dayOfWeek;
        if (afterSchoolBusesByDay[dayEn]) {
          afterSchoolAssignedBusNo = afterSchoolBusesByDay[dayEn];
        }
      } else if (Object.keys(afterSchoolBusesByDay).length > 0) {
        // 특정 요일 미지정 시, 등록된 첫 번째 또는 통합
        afterSchoolAssignedBusNo = Object.values(afterSchoolBusesByDay)[0];
      }
    }

    const phone = (matched as any).phone || (matched as any).contact || '';
    const parentPhone = (matched as any).parentPhone || (matched as any).contact || (matched as any).emergencyContact || (matched as any).phone || '';

    return {
      student: matched,
      busNo: regularBusNo,
      afterSchoolBusNo: afterSchoolAssignedBusNo,
      afterSchoolBusesByDay,
      phone,
      parentPhone,
    };
  };

  // ─── 스쿨버스 명단과 상호 대조하여 빈 정보(버스번호/연락처) 일괄 동기화 ───
  const [isSyncingBusInfo, setIsSyncingBusInfo] = useState(false);

  const handleSyncBusAndPhoneInfo = async () => {
    if (enrollments.length === 0) {
      alert(t('c.afterschool.teacher.StudentManagement.35'));
      return;
    }
    if (!studentsList || studentsList.length === 0) {
      alert(t('c.afterschool.teacher.StudentManagement.36'));
      return;
    }

    setIsSyncingBusInfo(true);
    try {
      let updatedCount = 0;
      const updatedEnrollments = enrollments.map((item) => {
        const busInfo = resolveStudentBusInfo(item);
        if (!busInfo) return item;

        let hasChange = false;
        let newBusNo = item.kisbusNo;
        let newParentPhone = item.parentPhone;
        let newStudentId = item.studentId;

        const matchedCourse = getMatchedCourse(item);
        const isSat = Boolean(matchedCourse && (
          matchedCourse.classDays?.includes('토') || 
          matchedCourse.period?.includes('토') || 
          matchedCourse.title?.includes('토요') || 
          matchedCourse.title?.includes('토요일') || 
          matchedCourse.title?.includes('오케스트라') || 
          matchedCourse.title?.includes('basketball')
        ));

        // 스쿨버스 번호 채우기 (평일 강좌일 때만 평일 등하교 버스 자동 채움, 토요일은 사용자 선택값 100% 보존)
        if (!isSat && (!newBusNo || newBusNo === '-' || newBusNo === '미신청') && busInfo.busNo) {
          newBusNo = busInfo.busNo;
          hasChange = true;
        }
        // 학부모 연락처 채우기
        if ((!newParentPhone || newParentPhone === '-') && busInfo.parentPhone) {
          newParentPhone = busInfo.parentPhone;
          hasChange = true;
        }
        // 학생 ID 매칭
        if ((!newStudentId || newStudentId.startsWith('s_bulk') || newStudentId.startsWith('excel')) && busInfo.student.id) {
          newStudentId = busInfo.student.id;
          hasChange = true;
        }

        if (hasChange) {
          updatedCount++;
          return {
            ...item,
            kisbusNo: newBusNo,
            parentPhone: newParentPhone,
            studentId: newStudentId,
          };
        }
        return item;
      });

      if (updatedCount > 0) {
        setEnrollments(updatedEnrollments);
        await saveAfterschoolEnrollmentsBatch(updatedEnrollments);
        alert(t('c.afterschool.teacher.StudentManagement.192', { updatedCount }));
      } else {
        alert(t('c.afterschool.teacher.StudentManagement.38'));
      }
    } catch (err: any) {
      alert(t('c.afterschool.teacher.StudentManagement.39', { message: err.message }));
    } finally {
      setIsSyncingBusInfo(false);
    }
  };

  // ─── 수강생 전체 비우기 (초기화) 핸들러 ───
  const handlePurgeAllEnrollments = async () => {
    if (enrollments.length === 0) {
      alert(t('c.afterschool.teacher.StudentManagement.40'));
      return;
    }
    const confirmMsg = t('c.afterschool.teacher.StudentManagement.193', { length: enrollments.length });
    if (!confirm(confirmMsg)) return;

    setIsPurging(true);
    try {
      const res = await purgeAllAfterschoolEnrollments();
      setEnrollments([]);
      setSelectedIds([]);
      alert(t('c.afterschool.teacher.StudentManagement.194', { count: res.count }));
    } catch (err: any) {
      alert(t('c.afterschool.teacher.StudentManagement.43', { message: err.message }));
    } finally {
      setIsPurging(false);
    }
  };

  // Bulk Excel Upload Handler (다중 강좌 일괄 등록 & 스쿨버스 명단 자동 대조)
  const handleBulkFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const parsedStudents = await parseEnrollmentExcel(file);
      if (parsedStudents.length === 0) {
        alert(t('c.afterschool.teacher.StudentManagement.44'));
        return;
      }

      // 전체 덮어쓰기 모드인 경우 기존 DB 및 상태 먼저 비우기
      if (bulkUploadMode === 'replace') {
        await purgeAllAfterschoolEnrollments();
      }

      let addedCount = 0;
      let busMatchedCount = 0;
      let courseMatchedCount = 0;
      let courseUnmatchedCount = 0;
      const newItems: Enrollment[] = [];
      const courseCountMap = new Map<string, number>();

      parsedStudents.forEach((st, idx) => {
        // 1. 엑셀에 강좌명이 명시되어 있으면 스마트 유연 매칭 적용
        let targetCourse = findMatchingCourse(st.courseTitle, courses);

        // 2. 일치하는 강좌가 없는데 특정 강좌가 선택되어 있는 경우 해당 강좌 사용
        if (!targetCourse && selectedCourseId !== 'all') {
          targetCourse = currentCourse;
        }

        if (targetCourse) {
          courseMatchedCount++;
          const courseTitleName = targetCourse.title || '미지정';
          courseCountMap.set(courseTitleName, (courseCountMap.get(courseTitleName) || 0) + 1);
        } else {
          courseUnmatchedCount++;
          const rawTitle = st.courseTitle || '강좌 미확인';
          courseCountMap.set(`[미매칭] ${rawTitle}`, (courseCountMap.get(`[미매칭] ${rawTitle}`) || 0) + 1);
        }

        // 3. 기존 스쿨버스 명단과 대조하여 스쿨버스 번호 및 연락처 자동 참조
        const busInfo = resolveStudentBusInfo(st.name, st.grade, st.classNum, st.studentNum);
        let finalBusNo = st.kisbusNo;
        if (!finalBusNo || finalBusNo === '-' || finalBusNo === '미신청') {
          if (busInfo?.busNo) {
            finalBusNo = busInfo.busNo;
            busMatchedCount++;
          }
        }

        const newEnrollment: Enrollment = {
          id: `e_bulk_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
          courseId: targetCourse?.id || '',
          courseTitle: targetCourse?.title || st.courseTitle || '',
          studentId: busInfo?.student?.id || `s_bulk_${Date.now()}_${idx}`,
          yearNo: bulkUploadMode === 'replace' ? idx + 1 : (courseEnrollments.length + addedCount + 1),
          grade: st.grade,
          classNum: st.classNum,
          studentNum: st.studentNum,
          name: st.name,
          phone: st.phone || busInfo?.phone || '',
          parentPhone: st.parentPhone || busInfo?.parentPhone || '',
          kisbusNo: finalBusNo ? formatBusNo(finalBusNo) : '-',
          tuition: targetCourse?.tuition || 0,
          textbookFee: targetCourse?.textbookFee || 0,
          materialFee: targetCourse?.materialFee || 0,
          registrationDate: new Date().toISOString().replace('T', ' ').slice(0, 19),
          status: 'ENROLLED',
        };
        newItems.push(newEnrollment);
        addedCount++;
      });

      const nextEnrollments = bulkUploadMode === 'replace' ? newItems : [...newItems, ...enrollments];
      setEnrollments(nextEnrollments);

      // Firestore DB에 영구 일괄 저장
      await saveAfterschoolEnrollmentsBatch(newItems);

      // 개별 강좌 수강인원 동기화
      const affectedCourseIds = Array.from(new Set(newItems.map((item) => item.courseId).filter(Boolean)));
      for (const cId of affectedCourseIds) {
        await syncCourseStudentCounts(cId, nextEnrollments);
      }
      
      const courseSummaryText = Array.from(courseCountMap.entries())
        .slice(0, 4)
        .map(([t, count]) => i18n.t('c.afterschool.teacher.StudentManagement.47', { v: t.split(' (')[0], count }))
        .join(', ');
      const moreText = courseCountMap.size > 4 ? t('c.afterschool.teacher.StudentManagement.48', { v: courseCountMap.size - 4 }) : '';

      const modeText = bulkUploadMode === 'replace' ? t('c.afterschool.teacher.StudentManagement.49') : t('c.afterschool.teacher.StudentManagement.50');

      alert(
        t('c.afterschool.teacher.StudentManagement.51') +
        t('c.afterschool.teacher.StudentManagement.52', { modeText }) +
        t('c.afterschool.teacher.StudentManagement.53', { addedCount }) +
        t('c.afterschool.teacher.StudentManagement.54', { courseMatchedCount, courseUnmatchedCount }) +
        t('c.afterschool.teacher.StudentManagement.55', { busMatchedCount }) +
        t('c.afterschool.teacher.StudentManagement.56', { courseSummaryText, moreText })
      );
      setIsBulkImportModalOpen(false);
    } catch (err: any) {
      alert(t('c.afterschool.teacher.StudentManagement.57', { message: err.message }));
    } finally {
      e.target.value = '';
    }
  };

  // Enable Fee Edit mode
  const handleStartFeeEdit = () => {
    setEditableEnrollments(JSON.parse(JSON.stringify(courseEnrollments)));
    setIsFeeEditMode(true);
  };

  const handleApplyFeeBulkToAll = (type: 'tuition' | 'textbook' | 'material') => {
    const val =
      type === 'tuition'
        ? Number(bulkTuition)
        : type === 'textbook'
        ? Number(bulkTextbook)
        : Number(bulkMaterial);

    setEditableEnrollments((prev) =>
      prev.map((item) => {
        if (selectedIds.length > 0 && !selectedIds.includes(item.id)) return item;
        return {
          ...item,
          tuition: type === 'tuition' && val !== 0 ? val : item.tuition,
          textbookFee: type === 'textbook' && val !== 0 ? val : item.textbookFee,
          materialFee: type === 'material' && val !== 0 ? val : item.materialFee,
        };
      })
    );
  };

  const handleSaveFeeEdits = async () => {
    const nextEnrollments = enrollments.map((e) => {
      const found = editableEnrollments.find((item) => item.id === e.id);
      return found ? found : e;
    });
    setEnrollments(nextEnrollments);
    await saveAfterschoolEnrollmentsBatch(editableEnrollments);
    setIsFeeEditMode(false);
    alert(t('c.afterschool.teacher.StudentManagement.58'));
  };

  // 수강생 명단 엑셀 다운로드
  const handleDownloadStudentRoster = () => {
    const listToExport = selectedCourseId === 'all'
      ? enrollments
      : enrollments.filter((e) => e.courseId === selectedCourseId);

    if (listToExport.length === 0) {
      alert(t('c.afterschool.teacher.StudentManagement.59'));
      return;
    }

    const courseObj = courses.find((c) => c.id === selectedCourseId);
    const title = courseObj ? `${courseObj.title}` : '2026학년도_전체방과후';

    const enrichedList = listToExport.map((item) => {
      const fareDetails = getStudentBusFareDetails(item);
      const matched = getMatchedCourse(item);
      const effTuition = getStudentTuitionFee(item, matched);
      return {
        ...item,
        busFee: fareDetails.fare,
        tuition: effTuition,
        destinationName: fareDetails.destinationName,
      };
    });

    exportEnrollmentsToExcel(enrichedList, title, courses);
  };

  return (
    <div className="space-y-1.5 sm:space-y-2 min-w-0 w-full">
      {/* Course Selector Header & Action Buttons Toolbar */}
      <div className="bg-white p-1.5 sm:p-2.5 rounded-xl border border-slate-200/80 shadow-2xs min-w-0 w-full">
        <div className="flex items-center justify-between gap-1 sm:gap-2 min-w-0 w-full">
          {/* 개체 1: 강좌 선택 드롭다운 (모바일에서는 '강좌 선택' 라벨과 아이콘 숨김, 약 6자 너비 컴팩트) */}
          <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-1">
            <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 shrink-0 hidden md:block" />
            <label className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight shrink-0 whitespace-nowrap hidden md:block">
              {t('teacher_afterschool.select_course')}
            </label>
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-[105px] sm:w-[130px] md:w-auto md:flex-1 min-w-0 text-xs sm:text-sm font-bold text-slate-800 border-2 border-blue-500 rounded-lg sm:rounded-xl px-1.5 py-1 sm:px-2.5 sm:py-1.5 bg-blue-50/50 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer transition truncate shrink-0 md:shrink"
            >
              <option value="">{t('afterschool.teacher.select_course_placeholder')}</option>
              <option value="all">{t('afterschool.teacher.all_courses_select')}</option>
              {sortedCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.period})
                </option>
              ))}
            </select>
          </div>

          {/* 주요 수강생 액션 버튼 바: 모바일에서는 '버스 연동', '개별 등록' 2개만 남겨 드롭다운과 함께 총 3개 개체 1줄 배치 */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* 수강료 알림 관리 버튼 (모바일 숨김) */}
            <button
              type="button"
              onClick={() => setIsAfterschoolBillingModalOpen(true)}
              disabled={enrollments.length === 0}
              className="hidden md:inline-flex bg-purple-600 hover:bg-purple-700 text-white px-2.5 py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition items-center justify-center shadow-sm whitespace-nowrap disabled:opacity-50 cursor-pointer"
              title={t('c.afterschool.teacher.StudentManagement.61')}
            >
              <span>{t('c.afterschool.teacher.StudentManagement.62')}</span>
            </button>

            {/* 개체 2: 버스 연동 버튼 (모바일 노출) */}
            <button
              type="button"
              onClick={handleSyncBusAndPhoneInfo}
              disabled={isSyncingBusInfo || enrollments.length === 0}
              className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-300 px-2 py-1 sm:px-2 sm:py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap disabled:opacity-50"
              title={t('c.afterschool.teacher.StudentManagement.63')}
            >
              <RefreshCw className={`w-3 h-3 text-blue-600 shrink-0 ${isSyncingBusInfo ? 'animate-spin' : ''}`} />
              <span className="md:hidden whitespace-nowrap">{isSyncingBusInfo ? t('c.afterschool.teacher.StudentManagement.64') : t('c.afterschool.teacher.StudentManagement.65')}</span>
              <span className="hidden md:inline whitespace-nowrap">{isSyncingBusInfo ? t('c.afterschool.teacher.StudentManagement.66') : t('c.afterschool.teacher.StudentManagement.67')}</span>
            </button>

            {/* 수강생 명단 엑셀 다운로드 버튼 (모바일 숨김) */}
            <button
              type="button"
              onClick={handleDownloadStudentRoster}
              disabled={enrollments.length === 0}
              className="hidden md:inline-flex bg-teal-600 hover:bg-teal-700 text-white px-2 py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition items-center justify-center gap-1 shadow-xs whitespace-nowrap disabled:opacity-50"
              title={t('c.afterschool.teacher.StudentManagement.68')}
            >
              <Download className="w-3 h-3 shrink-0" />
              <span className="whitespace-nowrap">{t('c.afterschool.teacher.StudentManagement.69')}</span>
            </button>

            {/* 일괄등록 양식 다운로드 (모바일 숨김) */}
            <button
              type="button"
              onClick={downloadSampleExcel}
              className="hidden md:inline-flex bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition items-center justify-center gap-1 shadow-2xs whitespace-nowrap"
              title={t('c.afterschool.teacher.StudentManagement.70')}
            >
              <Download className="w-3 h-3 text-emerald-600 shrink-0" />
              <span className="whitespace-nowrap">{t('c.afterschool.teacher.StudentManagement.71')}</span>
            </button>

            {/* 일괄 등록 (모바일 숨김) */}
            <button
              type="button"
              onClick={() => setIsBulkImportModalOpen(true)}
              className="hidden md:inline-flex bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition items-center justify-center gap-1 shadow-xs whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3 h-3 shrink-0" />
              <span className="whitespace-nowrap">{t('c.afterschool.teacher.StudentManagement.72')}</span>
            </button>

            {/* 개체 3: 개별 등록 버튼 (모바일 노출) */}
            <button
              type="button"
              onClick={() => {
                setSearchStudentName('');
                setFoundStudents([]);
                setSelectedStudentToRegister(null);
                setRegModalCourseId(selectedCourseId !== 'all' ? selectedCourseId : (sortedCourses[0]?.id || ''));
                setRegGrade('1');
                setRegClassNum('1');
                setRegStudentNum('');
                setRegName('');
                setRegParentPhone('');
                setRegNeedsBus(false);
                setIsRegisterModalOpen(true);
              }}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 px-2 py-1 sm:px-2 sm:py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 whitespace-nowrap"
              title={t('c.afterschool.teacher.StudentManagement.73')}
            >
              <UserPlus className="w-3 h-3 text-slate-600 shrink-0" />
              <span className="whitespace-nowrap">{t('c.afterschool.teacher.StudentManagement.73')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ===== 서브 탭 (수강 확정생 vs 신청 대기자) ===== */}
      <div className="grid grid-cols-2 border-b border-slate-200 bg-white rounded-t-xl p-1 gap-1 min-w-0 w-full">
        <button
          onClick={() => handleTabChange('enrolled')}
          className={`py-2 px-1.5 sm:px-4 text-xs font-bold border-b-2 transition flex items-center justify-center gap-1 sm:gap-2 rounded-t-lg min-w-0 ${
            studentViewTab === 'enrolled'
              ? 'border-blue-600 text-blue-600 bg-blue-50/70'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <span className="truncate">{t('afterschool.teacher.tab_enrolled')}</span>
          <span className="bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black shrink-0">
            {courseEnrollments.length}{t('afterschool.teacher.person_count')}
          </span>
        </button>
        <button
          onClick={() => handleTabChange('waiting')}
          className={`py-2 px-1.5 sm:px-4 text-xs font-bold border-b-2 transition flex items-center justify-center gap-1 sm:gap-2 rounded-t-lg min-w-0 ${
            studentViewTab === 'waiting'
              ? 'border-amber-600 text-amber-700 bg-amber-50/70 ring-1 sm:ring-2 ring-amber-300'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <span className="truncate">{t('afterschool.teacher.tab_waiting')}</span>
          <span className="bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black shrink-0">
            {sortedWaitingList.length}{t('afterschool.teacher.person_count')}
          </span>
        </button>
      </div>

      {/* Filters & Bulk Operations Toolbar */}
      <div className="bg-slate-100 p-2 sm:p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 text-xs min-w-0 w-full overflow-hidden">
        <div className="grid grid-cols-3 sm:flex sm:items-center gap-1.5 sm:gap-2 min-w-0 w-full sm:w-auto">
          <div className="flex items-center gap-1 bg-white px-1.5 sm:px-2 py-1 rounded-lg border border-slate-300 min-w-0">
            <span className="font-semibold text-slate-600 text-[10px] sm:text-xs shrink-0">{t('c.afterschool.teacher.StudentManagement.74')}</span>
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="bg-transparent font-bold focus:outline-none text-[10px] sm:text-xs w-full cursor-pointer"
            >
              <option value="all">{t('teacher_page.all_buses')}</option>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
              <option value="4">4</option>
              <option value="5">5</option>
              <option value="6">6</option>
            </select>
          </div>

          <div className="flex items-center gap-1 bg-white px-1.5 sm:px-2 py-1 rounded-lg border border-slate-300 min-w-0">
            <span className="font-semibold text-slate-600 text-[10px] sm:text-xs shrink-0">{t('c.afterschool.teacher.StudentManagement.75')}</span>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="bg-transparent font-bold focus:outline-none text-[10px] sm:text-xs w-full cursor-pointer"
            >
              <option value="all">{t('teacher_page.all_buses')}</option>
              <option value="1">{t('c.afterschool.teacher.StudentManagement.76')}</option>
              <option value="2">{t('c.afterschool.teacher.StudentManagement.77')}</option>
              <option value="3">{t('c.afterschool.teacher.StudentManagement.78')}</option>
            </select>
          </div>

          <div className="relative min-w-0 flex items-center">
            <input
              type="text"
              placeholder={t('c.afterschool.teacher.StudentManagement.79')}
              value={nameSearchInput}
              onChange={(e) => {
                setNameSearchInput(e.target.value);
                if (!e.target.value) setActiveSearchKeyword('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setActiveSearchKeyword(nameSearchInput);
                }
              }}
              className="bg-white pl-5 sm:pl-6 pr-12 py-1 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 text-[10px] sm:text-xs w-full"
            />
            <Search className="w-3 h-3 absolute left-1.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
              {nameSearchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setNameSearchInput('');
                    setActiveSearchKeyword('');
                  }}
                  className="p-0.5 text-slate-400 hover:text-slate-600 rounded focus:outline-none"
                  title={t('ui.search.clear')}
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveSearchKeyword(nameSearchInput)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded transition shadow-2xs"
                title={t('c.afterschool.teacher.StudentManagement.80')}
              >
                {t('p.parents.bus.student.student_page_content.1')}
              </button>
            </div>
          </div>
        </div>

        {/* Bulk delete / purge actions */}
        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-200">
          <span className="text-slate-500 font-medium text-[11px]">
            {t('c.afterschool.teacher.StudentManagement.81')}{' '} <b className="text-blue-600">{selectedIds.length}</b>{t('afterschool.teacher.person_count')}
          </span>
          <button
            type="button"
            onClick={handleBulkDelete}
            className="bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold px-2.5 py-1 rounded-lg transition flex items-center gap-1 text-[11px]"
          >
            <Trash2 className="w-3 h-3" />
            {t('c.afterschool.teacher.StudentManagement.82')}
          </button>
          <button
            type="button"
            onClick={handlePurgeAllEnrollments}
            disabled={isPurging || enrollments.length === 0}
            className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-bold px-2 py-1 rounded-lg transition flex items-center gap-1 text-[11px] disabled:opacity-40"
            title={t('c.afterschool.teacher.StudentManagement.83')}
          >
            <RotateCcw className="w-3 h-3 text-red-500" />
            {isPurging ? t('c.afterschool.teacher.StudentManagement.84') : t('c.afterschool.teacher.StudentManagement.85')}
          </button>
        </div>
      </div>

      {/* ===== TAB 1: 수강 확정생 목록 ===== */}
      {studentViewTab === 'enrolled' && (!isFeeEditMode ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left text-slate-600 border-collapse">
              <thead className="text-slate-700 uppercase bg-slate-100 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-2 text-center w-8">
                    <button onClick={handleSelectAll} className="focus:outline-none">
                      {selectedIds.length === filteredEnrollments.length &&
                      filteredEnrollments.length > 0 ? (
                        <CheckSquare className="w-4 h-4 text-blue-600" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-center w-10">{t('c.afterschool.teacher.RefundManagement.9')}</th>
                  <th className="py-2.5 px-2 text-center w-10">{t('student.grade')}</th>
                  <th className="py-2.5 px-2 text-center w-10">{t('student.class')}</th>
                  <th className="py-2.5 px-2 text-center w-10">{t('student.number')}</th>
                  <th className="py-2.5 px-2 font-bold text-slate-900 w-24">{t('student.name')}</th>
                  {selectedCourseId === 'all' && <th className="py-2.5 px-2 w-32">{t('afterschool.th_course_name')}</th>}
                  <th className="py-2.5 px-2 w-28">{t('c.afterschool.teacher.StudentManagement.86')}</th>
                  <th className="py-2.5 px-2 text-center w-24">{t('p.parents.bus.apply.11')}</th>
                  <th className="py-2.5 px-2 text-center w-24">{t('c.afterschool.teacher.StudentManagement.87')}</th>
                  <th className="py-2.5 px-2 text-center w-28">{t('c.afterschool.teacher.StudentManagement.88')}</th>
                  <th className="py-2.5 px-2 text-center w-28 bg-emerald-50 text-emerald-800">{t('c.afterschool.teacher.StudentManagement.89')}</th>
                  <th className="py-2.5 px-2 text-right w-24">{t('c.afterschool.teacher.StudentManagement.90')}</th>
                  <th className="py-2.5 px-2 text-right w-24">{t('c.afterschool.teacher.StudentManagement.91')}</th>
                  <th className="py-2.5 px-2 text-center w-36">{t('c.afterschool.teacher.StudentManagement.92')}</th>
                  <th className="py-2.5 px-2 text-center w-24">{t('c.afterschool.teacher.StudentManagement.93')}</th>
                  <th className="py-2.5 px-2 text-center w-20">{t('c.document_form.155')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEnrollments.length === 0 ? (
                  <tr>
                    <td colSpan={selectedCourseId === 'all' ? 17 : 16} className="py-12 text-center text-slate-400">
                      {!isCourseSelected ? (
                        <div className="flex flex-col items-center justify-center gap-1.5 text-slate-500">
                          <p className="font-semibold text-sm">{t('c.afterschool.teacher.StudentManagement.94')}</p>
                          <p className="text-xs text-slate-400">{t('c.afterschool.teacher.StudentManagement.95')}</p>
                        </div>
                      ) : selectedCourseId === 'all' && !activeSearchKeyword ? (
                        <div className="flex flex-col items-center justify-center gap-1.5 text-slate-500">
                          <p className="font-semibold text-sm text-indigo-700">{t('c.afterschool.teacher.StudentManagement.96')}</p>
                          <p className="text-xs text-slate-400">{t('c.afterschool.teacher.StudentManagement.97')}</p>
                        </div>
                      ) : (
                        t('c.afterschool.teacher.StudentManagement.98')
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredEnrollments.map((item, idx) => {
                    const matchedCourse = getMatchedCourse(item);
                    const fareDetails = getStudentBusFareDetails(item);
                    const destText = fareDetails.destinationName === '목적지 미지정' ? '미지정' : fareDetails.destinationName;
                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-blue-50/50 transition ${
                          selectedIds.includes(item.id) ? 'bg-blue-50/70' : ''
                        }`}
                      >
                        <td className="py-2 px-2 text-center">
                          <button
                            onClick={() => handleSelectOne(item.id)}
                            className="focus:outline-none"
                          >
                            {selectedIds.includes(item.id) ? (
                              <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                        </td>
                        <td className="py-2 px-2 text-center text-slate-400 font-mono text-[11px]">
                          {item.yearNo || idx + 1}
                        </td>
                        <td className="py-2 px-2 text-center font-bold text-slate-700 text-[11px]">{item.grade}</td>
                        <td className="py-2 px-2 text-center text-[11px]">{item.classNum}</td>
                        <td className="py-2 px-2 text-center text-[11px]">{item.studentNum}</td>
                        <td className="py-2 px-2 font-bold text-slate-900 text-xs whitespace-nowrap">{getDisplayName(item)}</td>
                        {(() => {
                          const matchedCourse = getMatchedCourse(item);
                          const courseTitle = matchedCourse
                            ? ((matchedCourse.title || (matchedCourse as any).name || '').split(' (')[0])
                            : '강좌 미확인';

                          const busInfo = resolveStudentBusInfo(item);
                          const displayParentPhone = item.parentPhone || busInfo?.parentPhone || '-';

                          return (
                            <>
                              {selectedCourseId === 'all' && (
                                <td className="py-2 px-2 text-slate-800 font-semibold text-[11px] max-w-[120px] truncate" title={matchedCourse?.title || '강좌 미확인'}>
                                  {matchedCourse ? (
                                    <span className="text-slate-800">{courseTitle}</span>
                                  ) : (
                                    <span className="text-rose-500 font-bold bg-rose-50 px-1.5 py-0.5 rounded text-[10px]">강좌 미확인</span>
                                  )}
                                </td>
                              )}
                              <td className="py-2 px-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                {displayParentPhone}
                              </td>
                              <td className="py-2 px-2 text-center">
                                <select
                                  value={fareDetails.isBusApplied ? '신청' : '미신청'}
                                  onChange={(e) => {
                                    const isApply = e.target.value === '신청';
                                    const updatedItem = {
                                      ...item,
                                      needsBus: isApply,
                                      kisbusNo: isApply ? '신청' : '-',
                                    };
                                    setEnrollments((prev) =>
                                      prev.map((en) => (en.id === item.id ? updatedItem : en))
                                    );
                                    saveAfterschoolEnrollment(updatedItem).catch(console.error);
                                  }}
                                  className={`border px-2 py-0.5 rounded text-[11px] cursor-pointer font-bold focus:outline-none transition ${
                                    fareDetails.isBusApplied
                                      ? 'bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100'
                                      : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  <option value="신청">{t('parents.apply.applied_label')}</option>
                                  <option value="미신청">{t('p.parents.2')}</option>
                                </select>
                              </td>
                              <td className="py-2 px-2 text-center">
                                <select
                                  value={matchedCourse ? matchedCourse.id : ''}
                                  onChange={(e) => {
                                    const nextCourseId = e.target.value;
                                    if (!nextCourseId) return;
                                    const nextCourse = courses.find((c) => c.id === nextCourseId);
                                    if (!nextCourse) return;
                                    if (
                                      confirm(
                                        t('c.afterschool.teacher.StudentManagement.99', { name: item.name, title: nextCourse.title })
                                      )
                                    ) {
                                      const updated = {
                                        ...item,
                                        courseId: nextCourseId,
                                        tuition: nextCourse.tuition,
                                        textbookFee: nextCourse.textbookFee,
                                        materialFee: nextCourse.materialFee,
                                      };
                                      setEnrollments((prev) =>
                                        prev.map((en) => (en.id === item.id ? updated : en))
                                      );
                                      saveAfterschoolEnrollment(updated).catch(console.error);
                                      alert(t('c.afterschool.teacher.StudentManagement.100'));
                                    }
                                  }}
                                  className={`border p-0.5 rounded text-[11px] cursor-pointer max-w-[110px] focus:outline-none ${
                                    matchedCourse
                                      ? 'bg-white text-slate-700 font-medium border-slate-200'
                                      : 'bg-amber-50 text-amber-800 font-bold border-amber-300'
                                  }`}
                                >
                                  {!matchedCourse && (
                                    <option value="">{t('c.afterschool.teacher.StudentManagement.101')}</option>
                                  )}
                                  {courses.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {((c as any).title || (c as any).name || '').split(' (')[0]}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </>
                          );
                        })()}
                        <td className="py-2 px-2 text-center">
                          {fareDetails.isBusApplied ? (
                            <>
                              <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-800 font-bold block whitespace-nowrap text-[10px]" title={fareDetails.destinationName}>
                                {destText}
                              </span>
                              {fareDetails.isSaturday && (
                                <span className="text-[9px] text-slate-400 block mt-0.5 whitespace-nowrap">
                                  ({(fareDetails.zone || '').split(' (')[0]})
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400 font-medium text-[10px]">-</span>
                          )}
                        </td>

                        {/* ─── 방과후버스 배정 셀 ─── */}
                        <td className="py-2 px-2 text-center bg-emerald-50/40">
                          {(() => {
                            if (!fareDetails.isBusApplied) {
                              return <span className="text-slate-400 text-[11px] font-medium">{t('p.parents.2')}</span>;
                            }

                            const busInfo = resolveStudentBusInfo(item, item.grade, item.classNum, item.studentNum);
                            const dayBuses = busInfo?.afterSchoolBusesByDay || {};
                            const dayKeys = Object.keys(dayBuses);

                            if (dayKeys.length >= 2) {
                              return (
                                <div className="flex flex-col items-center gap-0.5">
                                  {dayKeys.map(dEn => {
                                    const dKo = { 'Monday': '월', 'Tuesday': '화', 'Wednesday': '수', 'Thursday': '목', 'Friday': '금', 'Saturday': '토' }[dEn] || dEn;
                                    const bNo = dayBuses[dEn];
                                    return (
                                      <span key={dEn} className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full text-[10px] whitespace-nowrap inline-flex items-center gap-1 border border-emerald-300 shadow-2xs">
                                        <span className="font-black text-emerald-950">{dKo}:</span> {bNo}
                                      </span>
                                    );
                                  })}
                                </div>
                              );
                            }

                            const afterSchoolBus = item.afterSchoolBusNo || busInfo?.afterSchoolBusNo;

                            if (afterSchoolBus && afterSchoolBus !== '-' && afterSchoolBus !== '미신청' && afterSchoolBus !== '미배정') {
                              return (
                                <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full text-[10px] whitespace-nowrap inline-flex items-center gap-1 border border-emerald-300 shadow-2xs">
                                  <Bus className="w-3 h-3 text-emerald-600 shrink-0" />
                                  {afterSchoolBus}
                                </span>
                              );
                            }

                            return (
                              <span className="bg-amber-50 text-amber-700 font-bold px-2 py-0.5 rounded-full text-[10px] whitespace-nowrap inline-flex items-center border border-amber-200" title={t('c.afterschool.teacher.StudentManagement.102')}>
                                {t('unassigned')}
                              </span>
                            );
                          })()}
                        </td>

                        <td className="py-2 px-2 text-right font-bold text-indigo-700 font-mono text-[11px] whitespace-nowrap">
                          {getFareLabel(fareDetails.fare)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono font-bold text-slate-800 text-[11px] whitespace-nowrap">
                          {getFareLabel(getStudentTuitionFee(item, matchedCourse))}
                        </td>
                        <td className="py-1.5 px-2 text-center whitespace-nowrap">
                          {(() => {
                            let days = matchedCourse?.classDays || [];
                            if (days.length === 0 && matchedCourse?.title) {
                              const match = matchedCourse.title.match(/\(([월화수목금토일, ]+)\)/);
                              if (match) {
                                days = match[1].split(',').map(d => d.trim()).filter(Boolean);
                              }
                            }

                            if (days.length >= 2) {
                              const currentVal = item.selectedDays && item.selectedDays.length === 1 ? item.selectedDays[0] : 'all';
                              return (
                                <select
                                  value={currentVal}
                                  onChange={(e) => {
                                    const val = e.target.value === 'all' ? '' : e.target.value;
                                    handleSelectedDaysChange(item.id, val);
                                  }}
                                  className={`text-[11px] font-bold px-1.5 py-0.5 rounded border ${
                                    currentVal !== 'all'
                                      ? 'bg-amber-50 text-amber-800 border-amber-300 font-black'
                                      : 'bg-white text-slate-700 border-slate-300'
                                  } focus:outline-none cursor-pointer`}
                                  title={t('c.afterschool.teacher.StudentManagement.103')}
                                >
                                  <option value="all">{t('c.afterschool.teacher.StudentManagement.104', { length: days.length })}</option>
                                  {days.map((d) => (
                                    <option key={d} value={d}>
                                      {t('c.afterschool.teacher.StudentManagement.105', { d })}
                                    </option>
                                  ))}
                                </select>
                              );
                            }

                            const singleDay = days[0] || (matchedCourse?.period ? matchedCourse.period.slice(0, 1) : '');
                            return (
                              <span className="text-[11px] text-slate-400 font-medium">
                                {singleDay ? t('c.afterschool.teacher.StudentManagement.106', { singleDay }) : t('c.afterschool.teacher.StudentManagement.107')}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-2 px-2 text-center font-mono text-[10px] text-slate-400 whitespace-nowrap" title={item.registrationDate}>
                          {item.registrationDate ? item.registrationDate.split(' ')[0] : '-'}
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            onClick={() => handleCancelEnrollmentWithPromotion(item.id)}
                            className="bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 font-bold px-2 py-0.5 rounded text-[11px] transition shrink-0"
                            title={t('c.afterschool.teacher.StudentManagement.108')}
                          >
                            {t('cancel')}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Fee Batch Edit Screen (매뉴얼 2.4 페이지 5~6) */
        <div className="bg-white rounded-xl border-2 border-emerald-500 shadow-lg p-6 space-y-4">
          <div className="flex justify-between items-center bg-emerald-50 p-4 rounded-lg border border-emerald-200">
            <div>
              <h3 className="font-bold text-emerald-900 text-base">
                {t('c.afterschool.teacher.StudentManagement.109')}
              </h3>
              <p className="text-xs text-emerald-700 mt-0.5">
                {t('c.afterschool.teacher.StudentManagement.110')}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setIsFeeEditMode(false)}
                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-md text-xs font-bold"
              >
                {t('cancel')}
              </button>
              <button
                onClick={handleSaveFeeEdits}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-bold shadow flex items-center gap-1"
              >
                <Save className="w-4 h-4" />
                {t('c.afterschool.teacher.StudentManagement.111')}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left text-slate-600">
              <thead className="text-slate-700 uppercase bg-slate-100 font-bold border-b">
                <tr>
                  <th className="py-3 px-3 text-center">{t('c.document_form.159')}</th>
                  <th className="py-3 px-3 text-center">{t('student.grade')}</th>
                  <th className="py-3 px-3 text-center">{t('student.class')}</th>
                  <th className="py-3 px-3 text-center">{t('student.number')}</th>
                  <th className="py-3 px-3">{t('student.name')}</th>
                  <th className="py-3 px-3 text-center">{t('c.afterschool.teacher.StudentManagement.112')}</th>
                  <th className="py-3 px-3 text-center">{t('c.afterschool.teacher.StudentManagement.113')}</th>
                  <th className="py-3 px-3 text-center">{t('c.afterschool.teacher.StudentManagement.114')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {editableEnrollments.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 text-center">
                      <button onClick={() => handleSelectOne(item.id)}>
                        {selectedIds.includes(item.id) ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-center">{item.grade}</td>
                    <td className="py-2 px-3 text-center">{item.classNum}</td>
                    <td className="py-2 px-3 text-center">{item.studentNum}</td>
                    <td className="py-2 px-3 font-bold text-slate-800">{getDisplayName(item)}</td>
                    <td className="py-2 px-3 text-center">
                      <input
                        type="number"
                        value={item.tuition}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setEditableEnrollments((prev) =>
                            prev.map((p) => (p.id === item.id ? { ...p, tuition: val } : p))
                          );
                        }}
                        className="w-24 text-right p-1 border border-slate-300 rounded font-mono font-bold"
                      />
                    </td>
                    <td className="py-2 px-3 text-center">
                      <input
                        type="number"
                        value={item.textbookFee}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setEditableEnrollments((prev) =>
                            prev.map((p) => (p.id === item.id ? { ...p, textbookFee: val } : p))
                          );
                        }}
                        className="w-24 text-right p-1 border border-slate-300 rounded font-mono"
                      />
                    </td>
                    <td className="py-2 px-3 text-center">
                      <input
                        type="number"
                        value={item.materialFee}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setEditableEnrollments((prev) =>
                            prev.map((p) => (p.id === item.id ? { ...p, materialFee: val } : p))
                          );
                        }}
                        className="w-24 text-right p-1 border border-slate-300 rounded font-mono"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Convenient Bulk Inputs Toolbar (매뉴얼 6페이지 핵심) */}
          <div className="bg-slate-100 p-4 rounded-xl border border-slate-300 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={handleSelectAll}
                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 rounded text-xs font-bold text-slate-700"
              >
                {selectedIds.length === editableEnrollments.length ? t('deselect_all') : t('c.afterschool.teacher.StudentManagement.115')}
              </button>
              <span className="text-slate-500 font-medium">
                {t('c.afterschool.teacher.StudentManagement.116')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-1">
                <span className="font-bold text-slate-700">{t('c.afterschool.teacher.StudentManagement.117')}</span>
                <input
                  type="number"
                  placeholder={t('c.afterschool.teacher.StudentManagement.118')}
                  value={bulkTuition}
                  onChange={(e) => setBulkTuition(e.target.value ? Number(e.target.value) : '')}
                  className="w-24 p-1 text-right border rounded font-mono text-xs"
                />
                <button
                  onClick={() => handleApplyFeeBulkToAll('tuition')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-2 py-1 rounded"
                >
                  {t('c.afterschool.teacher.StudentManagement.119')}
                </button>
              </div>

              <div className="flex items-center gap-1">
                <span className="font-bold text-slate-700">{t('c.afterschool.teacher.StudentManagement.120')}</span>
                <input
                  type="number"
                  placeholder={t('c.afterschool.teacher.StudentManagement.121')}
                  value={bulkTextbook}
                  onChange={(e) => setBulkTextbook(e.target.value ? Number(e.target.value) : '')}
                  className="w-24 p-1 text-right border rounded font-mono text-xs"
                />
                <button
                  onClick={() => handleApplyFeeBulkToAll('textbook')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-2 py-1 rounded"
                >
                  {t('c.afterschool.teacher.StudentManagement.119')}
                </button>
              </div>

              <div className="flex items-center gap-1">
                <span className="font-bold text-slate-700">{t('c.afterschool.teacher.StudentManagement.122')}</span>
                <input
                  type="number"
                  placeholder={t('c.afterschool.teacher.StudentManagement.123')}
                  value={bulkMaterial}
                  onChange={(e) => setBulkMaterial(e.target.value ? Number(e.target.value) : '')}
                  className="w-24 p-1 text-right border rounded font-mono text-xs"
                />
                <button
                  onClick={() => handleApplyFeeBulkToAll('material')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-2 py-1 rounded"
                >
                  {t('c.afterschool.teacher.StudentManagement.119')}
                </button>
              </div>
            </div>
          </div>
        </div>
      ))}

      {/* ===== TAB 2: 신청 대기자 목록 ===== */}
      {studentViewTab === 'waiting' && (
        <div className="bg-white rounded-xl border border-amber-200 shadow-sm overflow-hidden">
          <div className="p-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
            <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
              <span>{t('c.afterschool.teacher.StudentManagement.124')}</span>
            </div>
            {sortedWaitingList.length > 0 && (
              <button
                onClick={() => handlePromoteWaitingStudent(sortedWaitingList[0].id)}
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg shadow-sm transition flex items-center gap-1"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {t('c.afterschool.teacher.StudentManagement.125', { name: sortedWaitingList[0].name })}
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left text-slate-600">
              <thead className="text-slate-700 uppercase bg-amber-100/60 font-bold border-b border-amber-200">
                <tr>
                  <th className="py-3 px-2 text-center w-8">
                    <button onClick={handleSelectAll} className="focus:outline-none">
                      {selectedIds.length === filteredWaitingEnrollments.length &&
                      filteredWaitingEnrollments.length > 0 ? (
                        <CheckSquare className="w-4 h-4 text-amber-700" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-3 text-center w-16">{t('c.afterschool.teacher.StudentManagement.126')}</th>
                  <th className="py-3 px-3">{t('c.afterschool.teacher.StudentManagement.127')}</th>
                  <th className="py-3 px-3">{t('c.afterschool.teacher.StudentManagement.128')}</th>
                  {selectedCourseId === 'all' && <th className="py-3 px-3">{t('c.afterschool.teacher.StudentManagement.129')}</th>}
                  <th className="py-3 px-3 font-bold text-slate-900">{t('c.afterschool.teacher.StudentManagement.130')}</th>
                  <th className="py-3 px-3">{t('teacher_afterschool.th_parent_contact')}</th>
                  <th className="py-3 px-3">{t('afterschool.th_status')}</th>
                  <th className="py-3 px-3 text-center">{t('c.afterschool.teacher.StudentManagement.131')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredWaitingEnrollments.length === 0 ? (
                  <tr>
                    <td colSpan={selectedCourseId === 'all' ? 9 : 8} className="py-12 text-center text-slate-400">
                      {!isCourseSelected ? (
                        <div className="flex flex-col items-center justify-center gap-1.5 text-slate-500">
                          <p className="font-semibold text-sm">{t('c.afterschool.teacher.StudentManagement.94')}</p>
                          <p className="text-xs text-slate-400">{t('c.afterschool.teacher.StudentManagement.132')}</p>
                        </div>
                      ) : selectedCourseId === 'all' && !activeSearchKeyword ? (
                        <div className="flex flex-col items-center justify-center gap-1.5 text-slate-500">
                          <p className="font-semibold text-sm text-amber-800">{t('c.afterschool.teacher.StudentManagement.133')}</p>
                          <p className="text-xs text-slate-400">{t('c.afterschool.teacher.StudentManagement.134')}</p>
                        </div>
                      ) : (
                        t('c.afterschool.teacher.StudentManagement.135')
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredWaitingEnrollments.map((item, idx) => {
                    const isFirstRank = idx === 0;
                    return (
                      <tr key={item.id} className={`hover:bg-amber-50/50 transition ${isFirstRank ? 'bg-amber-50/80 font-semibold' : ''} ${selectedIds.includes(item.id) ? 'bg-amber-100/60' : ''}`}>
                        <td className="py-3 px-2 text-center">
                          <button
                            onClick={() => handleSelectOne(item.id)}
                            className="focus:outline-none"
                          >
                            {selectedIds.includes(item.id) ? (
                              <CheckSquare className="w-3.5 h-3.5 text-amber-700" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                            isFirstRank ? 'bg-amber-500 text-white shadow-sm' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {t('c.afterschool.teacher.StudentManagement.136', { v: idx + 1 })}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-500">
                          {item.registrationDate || '-'}
                        </td>
                        <td className="py-3 px-3 font-medium">
                          {t('c.afterschool.teacher.WaitingManagement.19', { grade: item.grade, classNum: item.classNum, studentNum: item.studentNum })}
                        </td>
                        {selectedCourseId === 'all' && (() => {
                          const matchedCourse = getMatchedCourse(item);
                          const courseTitle = matchedCourse
                            ? ((matchedCourse.title || (matchedCourse as any).name || '').split(' (')[0])
                            : '강좌 미확인';
                          return (
                            <td className="py-3 px-3 text-slate-800 font-semibold max-w-[120px] truncate" title={matchedCourse?.title || '강좌 미확인'}>
                              {matchedCourse ? (
                                <span className="text-slate-800">{courseTitle}</span>
                              ) : (
                                <span className="text-rose-500 font-bold bg-rose-50 px-1.5 py-0.5 rounded text-[10px]">강좌 미확인</span>
                              )}
                            </td>
                          );
                        })()}
                        <td className="py-3 px-3 font-bold text-slate-900 whitespace-nowrap">
                          {getDisplayName(item)}
                        </td>
                        <td className="py-3 px-3 font-mono">{item.parentPhone}</td>
                        <td className="py-3 px-3">
                          <span className="bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded text-[11px]">
                            {t('c.afterschool.teacher.StudentManagement.137')}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center flex items-center justify-center gap-2">
                          <button
                            onClick={() => handlePromoteWaitingStudent(item.id)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                          >
                            {t('c.afterschool.teacher.StudentManagement.138')}
                          </button>
                          <button
                            onClick={() => handleDeleteSingle(item.id)}
                            className="bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 font-bold px-2.5 py-1 rounded text-[11px] transition"
                          >
                            {t('c.afterschool.teacher.StudentManagement.139')}
                          </button>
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

      {/* Modal 1: Single Student Register */}
      {isRegisterModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-blue-600 text-white px-5 py-3.5 flex justify-between items-center">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <UserPlus className="w-4 h-4" />
                {t('c.afterschool.teacher.StudentManagement.140')}
              </h3>
              <button onClick={() => setIsRegisterModalOpen(false)} className="text-white hover:text-slate-200 font-bold text-lg">
                &times;
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[85vh] overflow-y-auto">
              {/* 등록 대상 강좌 선택 */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  {t('c.afterschool.teacher.StudentManagement.141')}{' '} <span className="text-rose-500">*</span>
                </label>
                <select
                  value={regModalCourseId}
                  onChange={(e) => setRegModalCourseId(e.target.value)}
                  className="w-full text-xs font-bold text-slate-800 border-2 border-blue-400 rounded-lg p-2 bg-blue-50/40 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.period}) - {c.instructorName || t('ui.role.강사')}
                    </option>
                  ))}
                </select>
              </div>

              {/* 등록 구분 (수강 확정 vs 대기자) */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  {t('c.afterschool.teacher.StudentManagement.142')}{' '} <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold">
                  <label className="flex items-center gap-2 cursor-pointer text-blue-700 p-1 rounded hover:bg-blue-50">
                    <input
                      type="radio"
                      name="regStatus"
                      checked={registerStatusTarget === 'ENROLLED'}
                      onChange={() => setRegisterStatusTarget('ENROLLED')}
                    />
                    <span>{t('afterschool.teacher.tab_enrolled')}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-amber-700 p-1 rounded hover:bg-amber-50">
                    <input
                      type="radio"
                      name="regStatus"
                      checked={registerStatusTarget === 'WAITING'}
                      onChange={() => setRegisterStatusTarget('WAITING')}
                    />
                    <span>{t('c.afterschool.teacher.StudentManagement.24')}</span>
                  </label>
                </div>
              </div>

              {/* 학생 마스터 검색으로 자동 채우기 */}
              <div className="border-t pt-3">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t('c.afterschool.teacher.StudentManagement.143')}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={t('c.afterschool.teacher.StudentManagement.144')}
                    value={searchStudentName}
                    onChange={(e) => setSearchStudentName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleSearchStudent(); }}
                    className="flex-1 border p-1.5 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSearchStudent}
                    className="bg-slate-700 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition"
                  >
                    {t('p.parents.bus.student.student_page_content.1')}
                  </button>
                </div>

                {foundStudents.length > 0 && (
                  <div className="border rounded-lg overflow-hidden max-h-32 overflow-y-auto mt-2 text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-100 text-[11px]">
                        <tr>
                          <th className="p-1.5">{t('c.afterschool.teacher.WaitingManagement.18')}</th>
                          <th className="p-1.5">{t('student.name')}</th>
                          <th className="p-1.5 text-center">{t('c.document_form.159')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {foundStudents.map((st) => (
                          <tr key={st.id} className="hover:bg-blue-50/50">
                            <td className="p-1.5">{t('c.afterschool.teacher.WaitingManagement.19', { grade: st.grade, classNum: st.classNum, studentNum: st.studentNum })}</td>
                            <td className="p-1.5 font-bold">{st.name}</td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStudentToRegister(st);
                                  setRegGrade(String(st.grade));
                                  setRegClassNum(String(st.classNum));
                                  setRegStudentNum(String(st.studentNum || ''));
                                  setRegName(st.name);
                                  setRegParentPhone(st.parentPhone || '');
                                }}
                                className="bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 px-2 py-0.5 rounded font-bold text-[11px]"
                              >
                                {t('c.afterschool.teacher.StudentManagement.145')}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* 학생 정보 직접 입력 폼 */}
              <div className="border-t pt-3 space-y-2.5">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1">
                  <span>{t('c.afterschool.teacher.StudentManagement.146')}</span>
                  <span className="text-slate-400 font-normal">{t('c.afterschool.teacher.StudentManagement.147')}</span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-0.5">{t('student.grade')}{' '} <span className="text-rose-500">*</span></label>
                    <select
                      value={regGrade}
                      onChange={(e) => setRegGrade(e.target.value)}
                      className="w-full border p-1.5 rounded-lg text-xs font-bold"
                    >
                      {[1, 2, 3, 4, 5, 6].map(g => (
                        <option key={g} value={g}>{t('p.field_trip_registry.10', { g })}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-0.5">{t('student.class')}{' '} <span className="text-rose-500">*</span></label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={regClassNum}
                      onChange={(e) => setRegClassNum(e.target.value)}
                      className="w-full border p-1.5 rounded-lg text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-0.5">{t('student.number')}</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      placeholder={t('student.number')}
                      value={regStudentNum}
                      onChange={(e) => setRegStudentNum(e.target.value)}
                      className="w-full border p-1.5 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-0.5">{t('student.name')}{' '} <span className="text-rose-500">*</span></label>
                    <input
                      type="text"
                      placeholder={t('p.parents.setup.23')}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full border p-1.5 rounded-lg text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-0.5">{t('teacher_afterschool.th_parent_contact')}</label>
                    <input
                      type="text"
                      placeholder="010-0000-0000"
                      value={regParentPhone}
                      onChange={(e) => setRegParentPhone(e.target.value)}
                      className="w-full border p-1.5 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">{t('c.afterschool.teacher.StudentManagement.148')}</span>
                  <select
                    value={regNeedsBus ? '신청' : '미신청'}
                    onChange={(e) => setRegNeedsBus(e.target.value === '신청')}
                    className="border px-2 py-1 rounded text-xs font-bold bg-white"
                  >
                    <option value="신청">{t('parents.apply.applied_label')}</option>
                    <option value="미신청">{t('p.parents.2')}</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setIsRegisterModalOpen(false)}
                  className="px-4 py-2 border rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  disabled={!regName.trim()}
                  onClick={handleCompleteRegisterStudent}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow transition"
                >
                  {t('p.parents.setup.9')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Bulk Excel Import */}
      {isBulkImportModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 text-white px-5 py-4 flex justify-between items-center">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-indigo-200" />
                <span>{t('c.afterschool.teacher.StudentManagement.149')}</span>
              </h3>
              <button 
                onClick={() => setIsBulkImportModalOpen(false)} 
                className="text-white/80 hover:text-white bg-white/10 hover:bg-white/20 w-7 h-7 rounded-lg flex items-center justify-center font-bold transition"
              >
                &times;
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-indigo-50/80 p-4 rounded-xl border border-indigo-200 text-xs text-indigo-950 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-indigo-900 flex items-center gap-1.5">
                    <Download className="w-4 h-4 text-indigo-600" />
                    <span>{t('c.afterschool.teacher.StudentManagement.150')}</span>
                  </span>
                  <button
                    onClick={downloadSampleExcel}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition flex items-center gap-1.5 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('c.afterschool.teacher.CourseManagement.61')}
                  </button>
                </div>
                
                <div className="space-y-1.5 pt-1 text-[11px] text-slate-700 border-t border-indigo-200/60">
                  <p className="font-bold text-indigo-900 flex items-center gap-1">
                    <span>{t('c.afterschool.teacher.StudentManagement.151')}</span>
                    <span className="bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded font-mono text-[11px]">
                      {t('c.afterschool.teacher.StudentManagement.152')}
                    </span>
                  </p>
                  <p className="text-slate-600 leading-relaxed">
                    • <b>{t('c.afterschool.teacher.StudentManagement.154')}</b>{t('c.afterschool.teacher.StudentManagement.153')}
                  </p>
                  <p className="text-slate-600 leading-relaxed">
                    • <b>{t('c.afterschool.teacher.StudentManagement.156')}</b>{t('c.afterschool.teacher.StudentManagement.155')}
                  </p>
                </div>
              </div>

              {/* ─── 업로드 등록 모드 선택 ─── */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span>{t('c.afterschool.teacher.StudentManagement.157')}</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition ${
                    bulkUploadMode === 'replace' 
                      ? 'bg-indigo-50/80 border-indigo-300 text-indigo-900 font-bold shadow-2xs' 
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}>
                    <input
                      type="radio"
                      name="bulkUploadMode"
                      value="replace"
                      checked={bulkUploadMode === 'replace'}
                      onChange={() => setBulkUploadMode('replace')}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-bold text-indigo-700">{t('c.afterschool.teacher.StudentManagement.158')}</div>
                      <div className="text-[10px] text-slate-500 font-normal mt-0.5">
                        {t('c.afterschool.teacher.StudentManagement.159')}
                      </div>
                    </div>
                  </label>

                  <label className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition ${
                    bulkUploadMode === 'append' 
                      ? 'bg-blue-50/80 border-blue-300 text-blue-900 font-bold shadow-2xs' 
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}>
                    <input
                      type="radio"
                      name="bulkUploadMode"
                      value="append"
                      checked={bulkUploadMode === 'append'}
                      onChange={() => setBulkUploadMode('append')}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-bold text-blue-700">{t('c.afterschool.teacher.StudentManagement.50')}</div>
                      <div className="text-[10px] text-slate-500 font-normal mt-0.5">
                        {t('c.afterschool.teacher.StudentManagement.160')}
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              <div className="border-2 border-dashed border-indigo-200 hover:border-indigo-500 bg-slate-50 hover:bg-indigo-50/30 p-6 rounded-2xl text-center transition cursor-pointer">
                <Upload className="w-8 h-8 text-indigo-500 mx-auto mb-2" />
                <p className="text-xs text-slate-700 font-bold mb-1">
                  {t('c.afterschool.teacher.StudentManagement.161')}
                </p>
                <p className="text-[11px] text-slate-400 mb-3">
                  {bulkUploadMode === 'replace' ? t('c.afterschool.teacher.StudentManagement.162') : t('c.afterschool.teacher.StudentManagement.163')}
                </p>
                <input
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={handleBulkFileUpload}
                  className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 file:cursor-pointer cursor-pointer"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setIsBulkImportModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition"
                >
                  {t('close')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Additional/Cancelled View (매뉴얼 2.5) */}
      {isAddCancelModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden">
            <div className="bg-indigo-600 text-white px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-base">{t('c.afterschool.teacher.StudentManagement.164')}</h3>
              <button onClick={() => setIsAddCancelModalOpen(false)} className="text-white font-bold">
                &times;
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                {t('c.afterschool.teacher.StudentManagement.165')}<b>{currentCourse.title}</b>{t('c.afterschool.teacher.StudentManagement.166')}
              </p>
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    const enrollmentsWithBusFare = courseEnrollments.map(item => {
                      const fareDetails = getStudentBusFareDetails(item);
                      return {
                        ...item,
                        busFee: fareDetails.fare,
                        destinationName: fareDetails.destinationName,
                        zone: fareDetails.zone,
                        currency: busFareCurrency
                      };
                    });
                    downloadAddCancelExcel(enrollmentsWithBusFare, [], currentCourse.title);
                  }}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <Download className="w-4 h-4" />
                  {t('c.afterschool.teacher.StudentManagement.167')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 4: School Banking Export Options (매뉴얼 2.6) */}
      {isSchoolBankingModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div className="bg-purple-600 text-white px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-base">{t('c.afterschool.teacher.StudentManagement.168')}</h3>
              <button
                onClick={() => setIsSchoolBankingModalOpen(false)}
                className="text-white font-bold"
              >
                &times;
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                {t('c.afterschool.teacher.StudentManagement.169')}
              </p>
              <div className="space-y-2 border p-3 rounded-lg">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={bankingOptions.tuition}
                    onChange={(e) =>
                      setBankingOptions({ ...bankingOptions, tuition: e.target.checked })
                    }
                  />
                  {t('c.afterschool.teacher.StudentManagement.170')}
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={bankingOptions.textbook}
                    onChange={(e) =>
                      setBankingOptions({ ...bankingOptions, textbook: e.target.checked })
                    }
                  />
                  {t('c.afterschool.teacher.StudentManagement.171')}
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={bankingOptions.material}
                    onChange={(e) =>
                      setBankingOptions({ ...bankingOptions, material: e.target.checked })
                    }
                  />
                  {t('c.afterschool.teacher.StudentManagement.172')}
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setIsSchoolBankingModalOpen(false)}
                  className="px-4 py-2 border rounded text-xs"
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={() => {
                    const enrollmentsWithBusFare = courseEnrollments.map(item => {
                      const fareDetails = getStudentBusFareDetails(item);
                      return {
                        ...item,
                        busFee: fareDetails.fare,
                        destinationName: fareDetails.destinationName,
                        zone: fareDetails.zone,
                        currency: busFareCurrency
                      };
                    });
                    downloadSchoolBankingExcel(
                      enrollmentsWithBusFare,
                      currentCourse.title,
                      bankingOptions
                    );
                    setIsSchoolBankingModalOpen(false);
                  }}
                  className="px-4 py-2 bg-purple-600 text-white font-bold rounded text-xs shadow"
                >
                  {t('c.afterschool.teacher.StudentManagement.173')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── 방과후 버스 배정 모달 ─── */}
      {busTransferModalEnrollmentId && (() => {
        const targetEnrollment = enrollments.find((e) => e.id === busTransferModalEnrollmentId);
        if (!targetEnrollment) return null;
        return (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-5">
              {/* 헤더 */}
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Bus className="w-5 h-5 text-emerald-600" />
                    {t('c.afterschool.teacher.StudentManagement.174')}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t('c.afterschool.teacher.StudentManagement.175')}
                  </p>
                </div>
                <button
                  onClick={() => setBusTransferModalEnrollmentId(null)}
                  className="p-1 hover:bg-slate-100 rounded-lg transition"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              {/* 학생 정보 */}
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                <div className="text-xs text-slate-500">{t('c.afterschool.teacher.StudentManagement.176')}</div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {t('c.afterschool.teacher.RefundManagement.25', { grade: targetEnrollment.grade, classNum: targetEnrollment.classNum, studentNum: targetEnrollment.studentNum, name: targetEnrollment.name })}
                </div>
                <div className="flex items-center gap-2 mt-1.5 text-xs">
                  <span className="text-slate-500">{t('c.afterschool.teacher.StudentManagement.177')}</span>
                  <span className="font-bold text-slate-700">{targetEnrollment.kisbusNo || t('p.parents.2')}</span>
                  <span className="text-[10px] text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">{t('c.afterschool.teacher.StudentManagement.178')}</span>
                </div>
              </div>

              {/* 방과후 버스 번호 선택 */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700">
                  {t('c.afterschool.teacher.StudentManagement.179')}{' '} <span className="text-rose-500">*</span>
                </label>
                <select
                  value={afterSchoolBusInputNo}
                  onChange={(e) => setAfterSchoolBusInputNo(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                >
                  <option value="-">{t('c.afterschool.teacher.StudentManagement.180')}</option>
                  {BUS_OPTIONS.map((busNo) => (
                    <option key={busNo} value={busNo}>{busNo}</option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400">
                  {t('c.afterschool.teacher.StudentManagement.181')}
                </p>
              </div>

              {/* 버튼 */}
              <div className="flex gap-2">
                <button
                  onClick={() => setBusTransferModalEnrollmentId(null)}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg text-sm transition"
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={() => handleAssignAfterSchoolBus(busTransferModalEnrollmentId, afterSchoolBusInputNo)}
                  disabled={isBusTransferLoading || afterSchoolBusInputNo === '-'}
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-sm transition flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Bus className="w-4 h-4" />
                  {isBusTransferLoading ? t('processing') : t('c.afterschool.teacher.StudentManagement.182')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 📋 방과후 수강료 & 버스비 청구서 모달 */}
      <AfterschoolBillingModal
        isOpen={isAfterschoolBillingModalOpen}
        onClose={() => setIsAfterschoolBillingModalOpen(false)}
        enrollments={enrollments}
        courses={courses}
        studentsList={studentsList}
        destinations={destinations}
        saturdayBusFareSettings={saturdayBusFareSettings}
        busFareSettings={busFareSettings}
        busFareCurrency={busFareCurrency}
        teacherApplySettings={teacherApplySettings}
      />
    </div>
  );
};

